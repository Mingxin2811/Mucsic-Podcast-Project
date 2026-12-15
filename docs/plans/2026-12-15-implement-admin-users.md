# Triển khai quản trị tài khoản Admin (API-22 và API-23)

## Mục tiêu và phạm vi

Hoàn thiện trọn bộ 2 API quản trị tài khoản (`UC10`) trong module `auth` theo kiến trúc Modular Monolith (`DEC-023`) với Prisma 7 và PostgreSQL 18 (`DEC-024`):

- `API-22` (`GET /api/admin/users`): Admin đọc danh sách tài khoản phân trang (`created_at DESC, id DESC`), lọc theo `role` (`listener | creator | admin`), `status` (`active | banned`), tìm kiếm chuẩn hóa tiếng Việt (`BR-009` / `DEC-012`) trên `email` và `username`, ghép `creatorStatus` và `channelName` từ module `creator` theo lô (không N+1).
- `API-23` (`PATCH /api/admin/users/:id/status`): Admin `ban` hoặc `unban` tài khoản không phải chính mình hoặc Admin khác (`DEC-018`); thu hồi toàn bộ phiên đang hoạt động trong cùng giao dịch khi `ban`; đảm bảo thao tác lặp idempotent (`200 OK`); và khi trạng thái hiển thị của Creator thực sự đổi, đồng bộ `playlist_tracks.sort_order` cho các playlist chưa xóa bị ảnh hưởng theo thứ tự khóa `DEC-022`.

Đối chiếu `TC-05` đầy đủ, `TC-15` và nhánh chuẩn hóa tìm kiếm trên `API-22` của `TC-07` trên PostgreSQL 18 thử riêng. [API Admin](../api/admin.md#api-22), [giao dịch hiển thị playlist](../architecture/data-model.md#playlist-visibility-transactions), [nghiệm thu](../testing/acceptance.md#tc-15).

## Tiến độ và mốc kiểm tra

- [x] Bổ sung `acquirePlaylistVisibilityLock` trong `backend/src/shared/postgres.js`, tiện ích chuẩn hóa tìm kiếm tiếng Việt dùng chung `backend/src/shared/search.js` (`BR-009`) và `parsePaginationFields` trong `backend/src/shared/http.js`.
- [x] Mở rộng `modules/creator/index.js` thêm `getProfileSummaries(userIds)` đọc lô `creatorStatus`/`channelName` và tạo khung tối thiểu `modules/playlists/index.js` chỉ export `syncCreatorTrackVisibility(tx, { creatorId, becameVisible })` để giữ đúng quyền sở hữu bảng (`DEC-023`).
- [x] Triển khai đủ ba tầng cho `API-22` và `API-23` trong `modules/auth` (`users.repository.js`, `admin-users.service.js`, `auth.dto.js`, `auth.controller.js`, `auth.routes.js`, `modules/auth/index.js`) và lắp ráp qua `backend/src/app.js` không tạo phụ thuộc vòng.
- [x] Viết bộ kiểm thử tích hợp `backend/test/admin-users.test.js` (5 kịch bản bao phủ `DEC-017`, `BR-009`/`TC-07`, `TC-05` đầy đủ, `TC-15`, khóa advisory + đồng bộ `playlist_tracks` theo `DEC-022`, rollback nguyên tử và lỗi `503` khi mất kết nối DB).
- [x] Chạy `npm.cmd run prisma:generate`, `npm.cmd run lint`, toàn bộ `npm.cmd test` trên cụm PostgreSQL 18.4 thử riêng và đồng bộ tài liệu dự án.

## Quyết định và điều kiện kiểm chứng

Áp dụng các quyết định đã `ACCEPTED`: `DEC-006`, `DEC-012`, `DEC-017`, `DEC-018`, `DEC-022`, `DEC-023` và `DEC-024`. Không phát sinh migration database mới hoặc dependency mới.

`app.js` giữ vai trò composition root tiêm `getCreatorProfiles` (từ `creator`) và `syncCreatorTrackVisibility` (từ `playlists`) vào `auth`, đồng thời tiêm `guards`/`userAccess` (từ `auth`) vào `creator` nên `module-boundaries.test.js` không có phụ thuộc vòng hay truy cập nội bộ trái phép.

## Phát hiện và kết quả

- Lần chạy xác nhận trên cụm PostgreSQL 18.4 thử riêng (cổng loopback `55436`, locale `C`, xác thực SCRAM): **52/52 test `PASS`** (`0` lỗi), gồm 5 test quản trị tài khoản `API-22/23`, 4 test bootstrap/schema, 2 test middleware RBAC, 3 test hồ sơ Creator, 6 test vòng đời Creator/Admin, 4 test ranh giới module, 7 test khôi phục/đổi mật khẩu, 14 test đăng ký/OTP và 7 test phiên/CSRF.
- Số hàng sau dọn fixture của `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks` là `2/0/0/0/0/0/0/0/0`. ESLint thoát mã `0`. Cụm PostgreSQL thử đã dừng và được dọn sạch.
- Giới hạn: 22 API nghiệp vụ còn lại (`Tracks`, `Genres`, `Playlists`, `Admin Tracks`) vẫn `NOT_IMPLEMENTED`; tích hợp UI Frontend cho `API-22/23` giữ `NOT_RUN`; phần chặn audio mới (`API-28/29`) và ẩn track trên `API-05/07` của `TC-15` chờ triển khai module `Tracks`. [Bằng chứng](../project/status.md#admin-users-2026-12-15).
