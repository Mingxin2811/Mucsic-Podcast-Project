# Triển khai Vòng đời Playlist cá nhân — Đợt 1 (`PB27`: `API-15`–`API-19`)

## Mục tiêu và phạm vi

Triển khai đợt 1 của module `playlists` (`UC07` — tương đương thẻ Backlog `PB27`) gồm 5 API quản lý vòng đời playlist cá nhân theo kiến trúc Modular Monolith (`DEC-023`), Prisma 7 + SQL tham số hóa (`DEC-024`), hợp đồng HTTP local (`DEC-017`) và thứ tự khóa giao dịch (`DEC-022`), không phát sinh migration DB hay dependency npm mới:

- `API-15` (`GET /api/playlists`): trả danh sách `PlaylistSummary[]` chưa xóa mềm của chính người gọi (`created_at DESC, id DESC`, không phân trang, `Cache-Control: no-store`), `trackCount` chỉ đếm track hiển thị (`tracks.deleted_at IS NULL AND users.deleted_at IS NULL`).
- `API-16` (`POST /api/playlists`): tạo playlist gắn `user_id` từ phiên (`Origin → Content-Type → Auth → CSRF → JSON/Validation`), `title` 1–100 điểm mã Unicode sau trim, `description` tùy chọn/nullable tối đa 5.000 điểm mã sau trim (rỗng → `null`), trả `201` với `trackCount: 0` và `coverImagePath` mặc định `/uploads/images/default-playlist.png`.
- `API-17` (`GET /api/playlists/:id`): trả `PlaylistDetail` cho chính chủ (kể cả Admin không đọc được playlist người khác → `404 NOT_FOUND`), lọc bỏ track đã gỡ hoặc chủ bị khóa mà không sửa dữ liệu `playlist_tracks`, đánh `sortOrder` liên tục từ `1`, `audioUrl: /api/tracks/:id/audio` (không lộ `audioFilePath`), `Cache-Control: no-store`.
- `API-18` (`PATCH /api/playlists/:id`): cập nhật `title` và/hoặc `description` trên playlist chưa xóa của chính chủ (từ chối PATCH rỗng và `title: null` với `400`, `description` rỗng/`null` → `null`), trả `200` với `PlaylistSummary` kèm `trackCount` hiển thị hiện tại.
- `API-19` (`DELETE /api/playlists/:id`): xóa mềm playlist đúng chủ (`Origin → Auth → CSRF`, không yêu cầu `Content-Type`), lấy khóa advisory chia sẻ hiển thị playlist trước khóa `users` → `playlists`, trả `204` không body kể cả gỡ lặp (giữ nguyên mốc `deleted_at` cũ), giữ nguyên các hàng trong `tracks` và `playlist_tracks`.

Đối chiếu hoàn tất `TC-12` đầy đủ, hoàn tất `TC-16` đầy đủ (nhánh playlist `API-17/19`) và phần CRUD (`API-15`–`API-19`) của `TC-14`. Ba API thành viên & sắp thứ tự (`API-20/21/38`, `PB28`) giữ cho đợt 2. [API Playlists](../api/playlists.md#api-15), [nghiệm thu](../testing/acceptance.md#tc-12).

## Tiến độ và mốc kiểm tra

- [x] Triển khai ba tầng cho module `playlists`: `playlists.repository.js`, `playlists.service.js`, `playlists.dto.js`, `playlists.controller.js`, `playlists.routes.js`, mở rộng `modules/playlists/index.js` và đấu nối vào `backend/src/app.js`.
- [x] Viết bộ kiểm thử tích hợp `backend/test/playlists-crud.test.js` (5 nhóm kịch bản cho vòng đời CRUD/biên Unicode/gỡ lặp, lọc track ẩn/gỡ & `TC-16` phối hợp `API-11/23/27`, quyền sở hữu kể cả Admin & thứ tự `DEC-017`, khóa advisory chia sẻ `DEC-022` và mất kết nối DB `503`).
- [x] Chạy `npm.cmd run prisma:generate`, `npm.cmd run lint` và toàn bộ `npm.cmd test` trên cụm PostgreSQL 18.4 thử riêng biệt lập; đồng bộ tài liệu dự án.

## Quyết định và điều kiện kiểm chứng

Áp dụng các quyết định đã `ACCEPTED`: `DEC-017`, `DEC-018`, `DEC-019`, `DEC-022`, `DEC-023`, `DEC-024`. Không phát sinh quyết định mới hoặc thay đổi các DEC đang `OPEN` (`DEC-015`, `DEC-016`, `DEC-020`).

## Phát hiện và kết quả

- Chạy trên cụm PostgreSQL 18.4 thử riêng biệt lập (Windows/PowerShell, Node.js `v24.14.1`, npm `11.11.0`, FFmpeg `9.1`, loopback cổng động `62849`, locale `C`, xác thực SCRAM và `MEDIA_ROOT` tạm riêng): **72/72 test `PASS`** (`0` lỗi, gồm 5 test mới của `playlists-crud.test.js` và toàn bộ 67 test hồi quy kể cả `module-boundaries.test.js`).
- Sau khi dọn fixture, số hàng của `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. ESLint thoát mã `0`. Cụm PostgreSQL thử và thư mục media tạm đã dừng và được dọn sạch.
- Nâng tổng số lên **36/39 API** backend đã triển khai và kiểm chứng; 3 API nghiệp vụ còn lại là `API-20`, `API-21` và `API-38` (module `playlists` đợt 2 / `PB28`). [Bằng chứng](../project/status.md#playlists-crud-2026-12-17).
