# Tích hợp tab Quản lý người dùng trên Admin Portal (SCR10 / PI12)

## Mục tiêu và phạm vi

Hoàn thiện tab 2 (Quản lý người dùng) trên `frontend/src/pages/SCR10_AdminPortal.jsx` theo `UC10` và hợp đồng HTTP local (`API-22`, `API-23`), đối chiếu với backend đã triển khai (`admin-users.service.js`, `auth.dto.js`, `users.repository.js`, `modules/playlists/index.js`):

- Thay thế danh sách và thao tác khóa/mở khóa mô phỏng (`users` / `adminToggleUserStatus` trong `AuthContext.jsx`) bằng API thực:
  - `GET /api/admin/users` (`API-22`): phân trang (`page`, `limit`), tìm kiếm theo `email`/`username` hỗ trợ chuẩn hóa tiếng Việt (`BR-009`, giới hạn 100 ký tự NFC và tối đa 10 từ), lọc `role` (`listener | creator | admin`) và `status` (`active | banned`), hiển thị `creatorStatus`/`channelName` và trạng thái khóa mềm `deletedAt`, không trả dữ liệu mật khẩu.
  - `PATCH /api/admin/users/:id/status` (`API-23`): xác nhận khóa/mở khóa qua hộp thoại modal, gửi `X-CSRF-Token` qua `authorizedFetch`, bảo vệ không cho tự khóa chính mình hoặc khóa Admin khác, trạng thái chờ/thành công/lỗi và làm mới danh sách sau thao tác.

## Tiến độ và mốc kiểm tra

- [x] Bổ sung `buildAdminUsersPath`, `fetchAdminUsers` và `updateAdminUserStatus` vào `frontend/src/api/services/admin.js`.
- [x] Gỡ bỏ `adminToggleUserStatus` mô phỏng khỏi `frontend/src/contexts/AuthContext.jsx`.
- [x] Cập nhật tab 2 của `frontend/src/pages/SCR10_AdminPortal.jsx` với `API-22`/`API-23`, tìm kiếm `BR-009`, lọc vai trò/trạng thái, phân trang, hộp thoại xác nhận khóa/mở khóa, trạng thái chờ/lỗi và làm mới dữ liệu sau thao tác.
- [x] Kiểm tra `npm.cmd run lint` tại `backend/`, chạy lại toàn bộ `npm.cmd test` trên cơ sở dữ liệu PostgreSQL 18.6 thử riêng (`soundwave_test_pi12`) và `npm.cmd run build` tại `frontend/`.
- [x] Kiểm thử tích hợp trên trình duyệt (Chrome headless qua CDP) với backend `127.0.0.1:3000`, frontend `http://localhost:5173` và PostgreSQL local, đồng thời kiểm tra thu hồi phiên và ảnh hưởng dữ liệu `tracks`/`playlist_tracks`.

## Phát hiện và kết quả

- `backend/` ESLint (`npm.cmd run lint`): `PASS`.
- `backend/` bộ test tích hợp trên PostgreSQL 18.6 thử riêng (`soundwave_test_pi12`, đã dọn sạch sau khi chạy): **52/52 test `PASS`** (`0` lỗi), gồm đủ 5 test `API-22`/`API-23` (`DEC-017`, `BR-009`, `TC-05`, `TC-15`, khóa advisory `DEC-022`, đồng bộ `playlist_tracks`, rollback và `503`).
- `frontend/` build với `vite build`: `PASS` (3.58s, `1633 modules`).
- Kiểm thử trình duyệt 5 kịch bản với tài khoản và dữ liệu thử riêng (đã dọn sạch khỏi DB sau khi chạy):
  - Kịch bản 1 (Phân quyền Listener): Listener đăng nhập và điều hướng `/admin` bị chuyển hướng về `/`, không phát sinh request tới `/api/admin/`.
  - Kịch bản 2 (Danh sách, bảo vệ Admin & phân trang): Admin mở `/admin` → `Tab 2: Quản Lý Người Dùng` nhận `GET /api/admin/users?page=1&limit=10` (`200`), chuyển `Trang 1 / 2` → `Trang 2 / 2`, tài khoản đang đăng nhập hiển thị `Hiện tại` và Admin khác hiển thị `Quản trị viên` (không có nút khóa).
  - Kịch bản 3 (Tìm kiếm `BR-009`, validation & lọc vai trò): Tìm `nguyen van son` khớp `Nguyễn Văn Sơn`; từ khóa `> 100` ký tự bị chặn ở client; nút `Xóa lọc` khôi phục danh sách; lọc `Creator` hiển thị đúng `channelName`.
  - Kịch bản 4 (Khóa Creator, CSRF, thu hồi phiên & ảnh hưởng track/playlist): Khóa Creator qua hộp thoại xác nhận gửi `PATCH /api/admin/users/:id/status` (`{ action: "ban" }`) kèm `X-CSRF-Token` nhận `200`; phiên cũ của Creator trả `401` ngay lập tức và đăng nhập lại bị chặn (`401`); trong DB `tracks.deleted_at` giữ nguyên (không xóa vật lý) và `playlist_tracks` giữ đủ bản ghi với thứ tự đã đồng bộ.
  - Kịch bản 5 (Lọc `Đã khóa`, mở khóa Creator & yêu cầu đăng nhập lại): Lọc `Đã khóa` hiển thị Creator vừa khóa; mở khóa (`{ action: "unban" }`) trả `200`; phiên cũ vẫn trả `401`, đăng nhập mới thành công (`200`); trong DB `playlist_tracks` khôi phục vị trí hiển thị cho track chưa gỡ và giữ track đã xóa mềm riêng ở cuối.
- Giới hạn: Tab 3 (Kiểm duyệt nội dung) trên `SCR10_AdminPortal.jsx` giữ nguyên hiện trạng ngoài phạm vi tác vụ. [Bằng chứng](../project/status.md#frontend-admin-users-2026-12-16).
