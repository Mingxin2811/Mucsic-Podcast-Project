# Tích hợp tab Phê duyệt Creator trên Admin Portal (SCR10 / PI12)

## Mục tiêu và phạm vi

Hoàn thiện tab 1 (Phê duyệt Creator) trên `frontend/src/pages/SCR10_AdminPortal.jsx` theo `UC12` và hợp đồng HTTP local (`API-24`, `API-25`), chỉ chỉnh sửa ở `frontend/`:

- Thay thế danh sách và thao tác xét duyệt mô phỏng (`adminReviewCreator` trong `AuthContext.jsx` / `users` local) bằng API thực:
  - `GET /api/admin/creators/pending` (`API-24`) hiển thị danh sách hồ sơ chờ duyệt theo thứ tự nộp cũ nhất trước (`submittedAt ASC, applicationId ASC`), có phân trang (`page`, `limit`), thông tin người nộp (`username`, `email`), thông tin kênh/lĩnh vực/mô tả lúc nộp và ngày nộp.
  - `PATCH /api/admin/creators/:id/review` (`API-25`) xét duyệt theo `applicationId` (không dùng `userId`), gửi `X-CSRF-Token` qua `authorizedFetch`; khi `approve` bỏ trường `rejectionReason`, khi `reject` bắt buộc nhập `rejectionReason` hợp lệ (1–500 ký tự Unicode sau trim).
- Bảo đảm phân quyền ở route `/admin` (`ProtectedRoute` + guard trong `SCR10_AdminPortal.jsx`), trạng thái chờ/thành công/lỗi, ngăn gửi lặp khi đang xử lý, cập nhật lại danh sách sau xét duyệt và xử lý `404 NOT_FOUND` / `409 CONFLICT`.

## Tiến độ và mốc kiểm tra

- [x] Tạo `frontend/src/api/services/admin.js` (`buildPendingCreatorsPath`, `fetchPendingCreatorApplications`, `reviewCreatorApplication`).
- [x] Gỡ bỏ `adminReviewCreator` mô phỏng khỏi `frontend/src/contexts/AuthContext.jsx`.
- [x] Cập nhật tab 1 của `frontend/src/pages/SCR10_AdminPortal.jsx` với `API-24`/`API-25`, phân trang, hộp thoại nhập lý do từ chối, trạng thái chờ/thành công/lỗi và chống gửi lặp.
- [x] Kiểm tra build production `npm.cmd run build` tại `frontend/`.
- [x] Kiểm thử tích hợp trên trình duyệt (Chrome headless qua CDP) với backend `127.0.0.1:3000`, frontend `http://localhost:5173` và PostgreSQL local, phối hợp kiểm chứng trạng thái hồ sơ và quyền sau xét duyệt trên `SCR12` (PB46).

## Phát hiện và kết quả

- `frontend/` build với `vite build`: `PASS` (4.29s, `1633 modules`).
- Kiểm thử trình duyệt 5 kịch bản với tài khoản thử riêng (đã dọn sạch khỏi DB sau khi chạy):
  - Kịch bản 1 (Phân quyền Listener): Listener đăng nhập và điều hướng `/admin` bị chuyển hướng về `/`, không phát sinh request tới `/api/admin/`.
  - Kịch bản 2 (Danh sách cũ nhất trước & phân trang): Admin mở `/admin` thấy `12` hồ sơ chờ duyệt, hồ sơ cũ nhất hiển thị đầu tiên trên `Trang 1 / 2` với `#applicationId`, người nộp, kênh và ngày nộp; chuyển sang `Trang 2 / 2` hiển thị các hồ sơ mới hơn.
  - Kịch bản 3 (Từ chối & CSRF): Nộp form từ chối rỗng bị chặn ở client; nhập lý do hợp lệ gửi `PATCH /api/admin/creators/:id/review` theo `applicationId` kèm `X-CSRF-Token` và `{ decision: "reject", rejectionReason }`, nhận `200`, hiển thị thông báo thành công và cập nhật lại danh sách.
  - Kịch bản 4 (`409 CONFLICT`): Khi hồ sơ đã được xử lý trước đó trong DB, thao tác duyệt nhận `409`, hiển thị lỗi và tự làm mới danh sách để loại bỏ mục cũ.
  - Kịch bản 5 (Phối hợp PB46 & quyền sau duyệt): Listener kiểm tra `SCR12` thấy trạng thái `Bị từ chối` cùng lý do từ chối, nộp lại hồ sơ mới (`201`), Admin duyệt hồ sơ mới (`200`, body `{ decision: "approve" }` không chứa `rejectionReason`), Listener tải lại `SCR12` thấy `Đã phê duyệt` và mở khóa `Creator Studio`, đồng thời tài khoản Creator vẫn bị chặn truy cập `/admin`.
- Giới hạn: Tab 2 (Quản lý người dùng) và Tab 3 (Kiểm duyệt nội dung) của `SCR10_AdminPortal.jsx` giữ nguyên hiện trạng ngoài phạm vi tác vụ. [Bằng chứng](../project/status.md#frontend-admin-creator-review-2026-12-16).
