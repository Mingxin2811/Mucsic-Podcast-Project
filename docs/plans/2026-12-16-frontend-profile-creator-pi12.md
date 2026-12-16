# Tích hợp trang hồ sơ, theo dõi Creator và đổi mật khẩu (SCR12 / PI12)

## Mục tiêu và phạm vi

Hoàn thiện trang hồ sơ người dùng và không gian Creator (`SCR12_UserProfile.jsx`) theo `UC12`, `UC02` và hợp đồng HTTP local (`API-04`, `API-34`, `API-35`, `API-36`, `API-37`):

- Thay thế dữ liệu mô phỏng (`applyCreator` / `localStorage`) bằng API thực:
  - `GET /api/auth/me` (`API-04`) đồng bộ vai trò/quyền và thông tin người dùng hiện tại.
  - `GET /api/creator-applications/me` (`API-36`) hiển thị `creatorStatus` (`none`/`pending`/`approved`/`rejected`), thông tin kênh hiện tại và lịch sử hồ sơ có phân trang (`page`, `limit`).
  - `POST /api/creator-applications` (`API-35`) nộp hồ sơ mới (kể cả sau khi `rejected` và giữ nguyên lịch sử), chặn sửa/nộp trùng khi `pending`.
  - `PATCH /api/creator/channel` (`API-37`) cho Creator đã duyệt cập nhật `channelName`/`bio` tách biệt với hồ sơ lúc nộp.
  - `POST /api/auth/change-password` (`API-34`) qua `ChangePasswordModal`: gửi `X-CSRF-Token`, khi nhận `204` xóa phiên trong bộ nhớ và mở modal đăng nhập lại, không lưu mật khẩu vào `localStorage`.

## Tiến độ và mốc kiểm tra

- [x] Bổ sung `pagination` vào `requestJson` và helper `changePassword` trong `frontend/src/api/services/auth.js`.
- [x] Tạo `frontend/src/api/services/creator.js` (`fetchMyCreatorApplications`, `submitCreatorApplication`, `updateCreatorChannel`).
- [x] Gỡ bỏ `applyCreator` mô phỏng khỏi `frontend/src/contexts/AuthContext.jsx`.
- [x] Tạo `frontend/src/components/auth/ChangePasswordModal.jsx` và cập nhật `frontend/src/pages/SCR07_LoginModal.jsx` cho thông báo sau đổi mật khẩu.
- [x] Hoàn thiện `frontend/src/pages/SCR12_UserProfile.jsx` với đủ 4 trạng thái `none`/`pending`/`approved`/`rejected`, phân trang lịch sử, phân quyền theo `currentUser.role`, chỉnh sửa kênh Creator và đổi mật khẩu.
- [x] Kiểm tra build production `npm.cmd run build` tại `frontend/`.
- [x] Kiểm thử tích hợp trên trình duyệt với backend & PostgreSQL local (`http://localhost:5173` proxy tới `127.0.0.1:3000`), phối hợp duyệt/từ chối qua `API-24`/`API-25` để kiểm chứng trọn vòng đời Creator và cập nhật quyền.

## Phát hiện và kết quả

- `frontend/` build với `vite build`: `PASS` (3.52s, không lỗi).
- Kiểm thử trình duyệt 3 pha với tài khoản thử riêng (đã dọn sạch khỏi DB sau khi chạy):
  - Pha 1 (`none` → `pending`): Đăng nhập Listener, `GET /api/creator-applications/me` trả `creatorStatus: "none"`, `Tổng: 0 hồ sơ`, Sidebar/Profile ẩn chức năng Creator; nộp `POST /api/creator-applications` (`201`) chuyển sang `pending`, ẩn form nộp, lịch sử có 1 hồ sơ.
  - Pha 2 (`rejected` → nộp hồ sơ mới): Sau khi Admin từ chối qua `API-25` kèm lý do, bấm `Làm mới trạng thái` hiển thị `rejected`, ngày nộp/duyệt và lý do từ chối; nộp hồ sơ mới (`201`) chuyển về `pending` và giữ lịch sử 2 hồ sơ.
  - Pha 3 (`approved` → `PATCH /api/creator/channel` → `change-password`): Sau khi Admin duyệt qua `API-25`, bấm `Làm mới trạng thái` cập nhật `role: "creator"` từ `GET /api/auth/me`, hiển thị `Creator Studio`, `Tải lên mới` và form sửa kênh; `PATCH /api/creator/channel` (`200`) cập nhật kênh hiện tại nhưng giữ nguyên snapshot lúc nộp trong lịch sử; `POST /api/auth/change-password` kiểm tra lỗi `400` khi sai mật khẩu hiện tại, trả `204` khi hợp lệ, xóa phiên, mở lại modal đăng nhập và đăng nhập thành công bằng mật khẩu mới.
- Giới hạn: Bước duyệt/từ chối của Admin trong kịch bản dùng trực tiếp `API-24`/`API-25` từ script kiểm thử (phối hợp luồng PB48); UI `SCR10_AdminPortal.jsx` chưa thuộc phạm vi chỉnh sửa của tác vụ này. [Bằng chứng](../project/status.md#frontend-profile-creator-2026-12-16).
