# ADR-0014 Gmail SMTP cho OTP local

Trạng thái `Accepted` ngày 02/12/2026, Asia/Saigon. Người dùng chọn Gmail SMTP để gửi OTP đến email người đăng ký trong phạm vi đồ án local. [DEC-025](open-decisions.md#dec-025).

## Quyết định

Gmail SMTP thay Resend HTTPS cho OTP local. Auth dùng Nodemailer 10.6.2 để gửi qua TLS tới `smtp.gmail.com:465`. Backend lấy email gửi và Mật khẩu ứng dụng qua cấu hình local. Tài khoản Gmail gửi hiện ở trường người gửi của thư.

## Hệ quả

SMTP được gọi sau commit với deadline năm giây. Chấp nhận người nhận ghi `accepted`, từ chối có phản hồi SMTP ghi `failed`, kết quả chưa rõ do timeout hoặc mất kết nối ghi `unknown`. Hợp đồng HTTP và vòng đời OTP theo DEC-003/017/022. Hạn mức gửi của Google áp dụng cho tài khoản Gmail. [Cấu hình local](../development/local-setup.md), [vòng đời OTP](../architecture/security-and-media.md#otp-delivery), [bằng chứng chạy](../project/status.md#gmail-smtp-2026-12-02).
