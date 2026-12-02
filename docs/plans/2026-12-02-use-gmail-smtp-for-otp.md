# Gửi OTP đăng ký qua Gmail SMTP

## Mục tiêu và phạm vi

Người dùng chọn Gmail SMTP cho demo local ngày 02/12/2026. Chuyển phần gửi OTP của API-01 và API-31 sang Gmail SMTP với Mật khẩu ứng dụng. API-30 dùng khóa HMAC hiện có để xác minh. Đối chiếu [DEC-003/014](../decisions/open-decisions.md#dec-003), [hợp đồng Auth](../api/auth.md), [vòng đời OTP](../architecture/security-and-media.md#otp-delivery) và [TC-01/02](../testing/acceptance.md#tc-01).

## Tiến độ và kiểm chứng

- [x] Đối chiếu cấu hình, luồng gửi sau commit và điểm giả lập của bộ kiểm thử.
- [x] Thêm Gmail SMTP và cấu hình mẫu. Kiểm tra cấu hình TLS, địa chỉ gửi và nhận, deadline gửi, trạng thái gửi và thiếu cấu hình bằng bộ kiểm thử HTTP của Auth.
- [x] Chạy lint và bộ kiểm thử trên PostgreSQL thử riêng. Cập nhật DEC-025, ADR-0014 và tài liệu liên quan.
- [x] Gửi email thử bằng adapter Gmail SMTP đã cấu hình và xác nhận thư đến hộp thư Gmail.

## Quyết định và giới hạn

Dùng Gmail SMTP trên TLS cổng 465 với tài khoản gửi riêng của dự án, Mật khẩu ứng dụng và Nodemailer có hỗ trợ hủy theo `AbortSignal`. Giữ deadline năm giây, trạng thái gửi, giao dịch và hợp đồng HTTP. Dùng dữ liệu thử cho kiểm thử tự động. Gửi và nhận email thật cần tài khoản Gmail có Mật khẩu ứng dụng được cấu hình local.

## Phát hiện và kết quả

Test HTTP giả lập SMTP qua tham số tạo transport. Nodemailer còn được kiểm riêng bằng máy chủ SMTP local cho nhánh chấp nhận, từ chối và quá hạn. Cả trước và sau khi đổi có 22 test qua, 0 lỗi. Lần gửi thật qua adapter nhận phản hồi SMTP `250` và có xác nhận thư đến. Luồng API đến xác minh tài khoản bằng mã nhận qua Gmail thật còn chờ chạy. [Bằng chứng tích hợp](../project/status.md#gmail-smtp-2026-12-02), [bằng chứng gửi thật](../project/status.md#gmail-smtp-live-2026-12-02).
