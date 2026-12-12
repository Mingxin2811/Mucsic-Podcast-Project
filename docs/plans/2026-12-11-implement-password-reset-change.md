# Triển khai khôi phục và đổi mật khẩu (API-32/33/34)

## Mục tiêu và phạm vi

Hoàn thiện ba API còn lại của module Auth (`UC02`) theo kiến trúc Modular Monolith với Prisma 7 và Gmail SMTP:

- `API-32` (`POST /api/auth/forgot-password`): cấp OTP khôi phục mật khẩu 6 chữ số (hạn 5 phút, hạn mức 5 lượt/email/giờ, giãn cách 60 giây, tách riêng bộ đếm với đăng ký), trả cùng `202`, `data: null`, `message` chung và thời gian phản hồi tương đương cho mọi email hợp lệ về cú pháp.
- `API-33` (`POST /api/auth/reset-password`): xác minh OTP `reset_password`, cập nhật hash `scrypt`, đánh dấu mã đã dùng và thu hồi toàn bộ `auth_sessions` của tài khoản trong cùng transaction, trả `204` không body.
- `API-34` (`POST /api/auth/change-password`): xác thực qua cookie phiên, `Origin` và `X-CSRF-Token`, kiểm tra `currentPassword`, đổi hash `scrypt`, thu hồi toàn bộ phiên và xóa cookie hiện tại, trả `204` không body.

Đối chiếu `TC-04` và phần reset/đổi mật khẩu của `TC-05` trên PostgreSQL 18 thử riêng với SMTP giả lập. [Auth API](../api/auth.md#api-32), [vòng đời OTP](../architecture/security-and-media.md#otp-delivery), [nghiệm thu](../testing/acceptance.md#tc-04).

## Tiến độ và mốc kiểm tra

- [x] Mở rộng repository `otp.repository.js` (tham số hóa `purpose`, bổ sung `deleteOldChallenges` dọn cả `verify_email` và `reset_password` quá 7 ngày), `users.repository.js` (`findById`, `updatePasswordHash`), `sessions.repository.js` (`isActive`, `revokeAllForUser`) và `gmail-smtp.js` (`createOtpMailSender` dùng chung một transport cho đăng ký và đặt lại mật khẩu).
- [x] Triển khai `password.service.js`, cập nhật `auth.dto.js`, `auth.controller.js`, `auth.routes.js`, `modules/auth/index.js` và `app.js` (`drainDeliveries` khi đóng server).
- [x] Viết bộ kiểm thử tích hợp `backend/test/password-reset.test.js` (7 kịch bản bao phủ `TC-04` và nhánh reset/đổi mật khẩu của `TC-05`).
- [x] Chạy `npm.cmd run prisma:generate`, `npm.cmd run lint`, toàn bộ `npm.cmd test` trên cụm PostgreSQL 18.4 thử riêng và cập nhật tài liệu hiện trạng.

## Quyết định và điều kiện kiểm chứng

Áp dụng các quyết định đã `ACCEPTED`: `DEC-003`, `DEC-005`, `DEC-006`, `DEC-014`, `DEC-017`, `DEC-022`, `DEC-023`, `DEC-024` và `DEC-025`. Không thêm migration database mới hoặc dependency mới.

Để đáp ứng yêu cầu thời gian phản hồi tương đương của `API-32` ngay cả khi dịch vụ SMTP chậm hoặc timeout 5 giây, `forgotPassword` commit bản ghi `otp_challenges` trạng thái `reserved` trong transaction, kích hoạt gửi SMTP và ghi `delivery_status` ở nền (được theo dõi và chờ hoàn tất qua `auth.drainDeliveries()` khi `app.close()`), đồng thời áp mức sàn phản hồi 30 ms cho mọi nhánh hợp lệ cú pháp.

## Phát hiện và kết quả

- Lần chạy đầu trên cụm PostgreSQL 18.4 thử riêng đạt 35/36 test qua; 1 lỗi nằm ở fixture test dọn lịch sử OTP do chèn hai bản ghi `verify_email` cùng để mở (`consumed_at IS NULL AND invalidated_at IS NULL`), chạm partial unique index `otp_challenges_open_user_purpose_idx`. Đã đặt `invalidated_at` cho các bản ghi 8 ngày tuổi trong fixture.
- Lần chạy xác nhận cuối cùng: **36/36 test `PASS`** (`0` lỗi), gồm 4 test bootstrap/schema, 4 test ranh giới module, 7 test `password-reset`, 14 test `registration` và 7 test `session`. Số hàng sau dọn fixture của `pgmigrations/users/otp_challenges/auth_sessions/creator_applications` là `2/0/0/0/0`. ESLint thoát mã `0`. Cụm PostgreSQL thử đã dừng và được dọn sạch.
- Giới hạn: kiểm thử tích hợp dùng SMTP giả lập; luồng gửi/nhận mã reset qua Gmail SMTP thật và tích hợp UI Frontend (`SCR11_ForgotPasswordModal`, đổi mật khẩu trên `SCR12_UserProfile`) giữ `NOT_RUN`. `TC-05` đầy đủ tiếp tục chờ `API-23` (ban/unban) và `API-25` (duyệt Creator). [Bằng chứng](../project/status.md#password-reset-change-2026-12-11).
