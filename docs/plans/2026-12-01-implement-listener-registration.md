# Triển khai đăng ký Listener và OTP

## Mục tiêu và phạm vi

Triển khai API-01, API-30 và API-31 của UC01 theo hợp đồng Auth local. Dùng hai migration hiện có, PostgreSQL thử riêng và Resend giả lập. Đối chiếu TC-01/02 và cập nhật trạng thái bằng kết quả thực tế. [Auth](../api/auth.md), [nghiệm thu](../testing/acceptance.md), [vòng đời OTP](../architecture/security-and-media.md#otp-delivery).

## Tiến độ và mốc kiểm tra

- [x] Đối chiếu hợp đồng, quyết định, schema và bootstrap. Máy có PostgreSQL 18.4 và Node.js 24.14.1.
- [x] Triển khai HTTP, cập nhật tài khoản và OTP trong giao dịch, gửi email sau commit và dọn lịch sử. Kiểm tra request HTTP và trạng thái PostgreSQL.
- [x] Chạy bộ kiểm thử, lint và kiểm tra diff. Cập nhật bằng chứng cho TC-01/02 và những phần tài liệu bị ảnh hưởng.

## Quyết định và điều kiện kiểm chứng

Áp DEC-003/005/014/017/022 và phạm vi kiểm thử đã giao. Dùng cấu hình Resend thật khi gửi email demo. Phần kiểm thử tự động truyền Resend giả lập và giữ DB thử biệt lập. Chỉ ghi PASS cho những trường hợp đã chạy. [Sổ quyết định](../decisions/open-decisions.md), [thiết lập local](../development/local-setup.md).

## Phát hiện và kết quả

Migration OTP nullable đã có nên có thể triển khai ba endpoint trên schema hiện hành.

`pg_ctl start` gặp lỗi Windows restricted token trong sandbox. Tiến trình `postgres.exe` chạy trực tiếp trên loopback và dùng xác thực SCRAM. Lần chạy đầu có một lỗi khi PostgreSQL suy luận sai kiểu timestamp trong `CASE` ở nhánh nhập OTP sai. Sau khi khai báo rõ `timestamptz`, lần chạy lại trên DB trống có 16 test qua và 0 lỗi, ESLint qua. [Bằng chứng](../project/status.md#listener-registration-2026-12-01).

`git diff --check`, kiểm tra khoảng trắng ở 6 file mới và 64 liên kết tương đối trong phần docs cập nhật đều qua. Cụm PostgreSQL thử đã dừng và thư mục tạm đã được dọn.
