# Triển khai Thành viên và Sắp xếp Playlist — Đợt 2 (`PB28`: `API-20`, `API-21`, `API-38`)

## Mục tiêu và phạm vi

Triển khai đợt 2 — 3 API cuối cùng của module `playlists` (`UC07` — tương đương thẻ Backlog `PB28`), hoàn tất trọn bộ **8/8 API** module `playlists` và đưa tổng tiến độ backend đạt **39/39 API MVP** theo kiến trúc Modular Monolith (`DEC-023`), Prisma 7 + SQL tham số hóa (`DEC-024`), hợp đồng HTTP local (`DEC-017`, `DEC-005`, `DEC-019`) và thứ tự khóa giao dịch (`DEC-022`), không phát sinh migration DB hay dependency npm mới:

- `API-20` (`POST /api/playlists/:id/tracks`): kiểm `Origin → Content-Type → Auth → CSRF → JSON/Validation`, khóa advisory chia sẻ hiển thị playlist → `users` → `playlists`, kiểm tra chủ sở hữu (kể cả Admin) và playlist chưa xóa, kiểm tra track khả dụng (`tracks.deleted_at IS NULL AND users.deleted_at IS NULL`, không khả dụng → `404`), thêm mới vào cuối nhóm hiển thị (`201`, đẩy liên kết ẩn xuống phía sau dưới ràng buộc `UNIQUE DEFERRABLE`), thêm lặp track đang hiển thị giữ nguyên liên kết & vị trí (`200`), trả `data: { playlistId, trackId, sortOrder }`.
- `API-21` (`DELETE /api/playlists/:id/tracks/:trackId`): kiểm `Origin → Auth → CSRF` (không cần `Content-Type`), khóa advisory chia sẻ → `users` → `playlists`, kiểm tra playlist chưa xóa đúng chủ (`404` nếu khác chủ/đã xóa), gỡ liên kết và đánh lại `sort_order` liên tục (giữ liên kết ẩn ở cuối và giữ nguyên hàng trong `tracks`), trả `204` không body kể cả khi liên kết đã vắng.
- `API-38` (`PATCH /api/playlists/:id/order`): kiểm `Origin → Content-Type → Auth → CSRF → JSON/Validation` (chuẩn hóa đường dẫn lỗi mảng `body.trackIds[index]` trong `shared/http.js`; sai kiểu hoặc trùng ID → `400 VALIDATION_ERROR`), khóa advisory chia sẻ → `users` → `playlists`, đối chiếu đúng tập ID đang hiển thị (khác tập → `409 CONFLICT`), cho phép mảng rỗng `[]` khi không có track hiển thị (kể cả còn liên kết ẩn), ghi thứ tự hiển thị mới rồi nối liên kết ẩn ở cuối dưới `UNIQUE DEFERRABLE` lúc `COMMIT`, trả `200` với `data: { playlistId, trackIds }`.

Đối chiếu hoàn tất trọn bộ `TC-13` và `TC-14` đầy đủ. [API Playlists](../api/playlists.md#api-20), [nghiệm thu](../testing/acceptance.md#tc-13).

## Tiến độ và mốc kiểm tra

- [x] Chuẩn hóa đường dẫn lỗi phần tử mảng `body.trackIds[index]` trong `backend/src/shared/http.js`.
- [x] Bổ sung các truy vấn/cập nhật `playlist_tracks` trong `playlists.repository.js`, 3 use case `addTrackToPlaylist`/`removeTrackFromPlaylist`/`reorderPlaylistTracks` trong `playlists.service.js`, và tầng HTTP (`playlists.dto.js`, `playlists.controller.js`, `playlists.routes.js`).
- [x] Viết bộ kiểm thử tích hợp `backend/test/playlists-tracks-order.test.js` (5 nhóm kịch bản cho `API-20`/`API-21`, `API-38` + `400`/`409` + liên kết ẩn, khóa đồng thời `DEC-022` & unban không cần reorder, quyền sở hữu kể cả Admin & thứ tự `DEC-017`, và lỗi DB `503`).
- [x] Chạy `npm.cmd run prisma:generate`, `npm.cmd run lint`, toàn bộ `npm.cmd test` trên cụm PostgreSQL 18.4 thử riêng biệt lập và đồng bộ tài liệu dự án lên mốc **39/39 API**.

## Quyết định và điều kiện kiểm chứng

Áp dụng các quyết định đã `ACCEPTED`: `DEC-005`, `DEC-017`, `DEC-018`, `DEC-019`, `DEC-022`, `DEC-023`, `DEC-024`. Không phát sinh quyết định mới hoặc chạm vào 3 DEC còn `OPEN` (`DEC-015`, `DEC-016`, `DEC-020`).

## Phát hiện và kết quả

- Chạy trên cụm PostgreSQL 18.4 thử riêng biệt lập (Windows/PowerShell, Node.js `v24.14.1`, npm `11.11.0`, FFmpeg `9.1`, loopback cổng động `59317`, locale `C`, xác thực SCRAM và `MEDIA_ROOT` tạm riêng): **77/77 test `PASS`** (`0` lỗi, `0` skip, gồm 5 test mới của `playlists-tracks-order.test.js` và toàn bộ 72 test hồi quy kể cả `module-boundaries.test.js`).
- Sau khi dọn fixture, số hàng của `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. ESLint thoát mã `0`. Cụm PostgreSQL thử và thư mục media tạm đã dừng và được dọn sạch.
- Hoàn tất trọn bộ **8/8 API** module `playlists` và **39/39 API** backend MVP; `TC-13` và `TC-14` đạt `PASS` đầy đủ. [Bằng chứng](../project/status.md#playlists-order-2026-12-17).
