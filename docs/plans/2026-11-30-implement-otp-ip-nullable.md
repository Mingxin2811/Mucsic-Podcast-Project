# Triển khai migration OTP nullable

## Purpose and context

Cho bản local lưu `otp_challenges.request_ip = NULL` theo [DEC-022](../decisions/open-decisions.md#dec-022). Phạm vi là migration và kiểm chứng DDL của TC-19.

## Scope and dependencies

Thêm migration tiến sau baseline chín bảng. Kiểm tra nâng cấp DB có dữ liệu, chạy lại và rollback trên PostgreSQL thử riêng. OTP HTTP và seed demo thuộc các mốc khác.

## Progress

- [x] Đối chiếu migration hiện tại, runner và kiểm thử bootstrap.
- [x] Thêm migration và cập nhật kiểm thử bootstrap.
- [x] Chạy kiểm thử trên PostgreSQL và cập nhật bằng chứng.

## Milestones and concrete steps

1. Thêm DDL up/down và cập nhật test hiện có. Xác nhận diff baseline rỗng.
2. Kiểm DB thử trống và DB thử chỉ có migration khởi tạo. Xác nhận nullable, dữ liệu, index, lịch sử và chạy lại.
3. Kiểm rollback khi có và khi không có NULL. Chạy lint/test và ghi kết quả thực tế.

## Validation and acceptance

PostgreSQL 18 thử biệt lập. Up bật nullable và giữ DDL còn lại. Down đặt lại NOT NULL khi dữ liệu phù hợp, thất bại nguyên tử khi có NULL. Chỉ dữ liệu fixture được dùng trong lần chạy.

## Recovery and compatibility

Migration tiến áp lên DB dùng baseline chín bảng và giữ lịch sử cũ. Down để PostgreSQL từ chối khi có hàng NULL, giữ nguyên dữ liệu để xử lý có chủ đích.

## Surprises & Discoveries

Test bootstrap cũ kiểm đúng một dòng lịch sử. Test nay theo dõi hai migration và giữ kiểm tra chín bảng nghiệp vụ. Trong sandbox Windows, `pg_ctl start` không tạo được restricted token. Lần kiểm tra thành công khởi động trực tiếp `postgres.exe` ở chế độ ẩn và vẫn dùng `pg_ctl stop` để dừng cụm.

## Decision Log

Thực hiện migration đã xác nhận tại [DEC-022](../decisions/open-decisions.md#dec-022).

## Outcomes & Retrospective

Run **OTP-SCHEMA-20261130-01** kiểm chứng nâng cấp, hai nhánh rollback, bốn test tích hợp và lint. Bản thử dùng PostgreSQL 18.4 với hai DB riêng chạy trên loopback. [Kết quả và giới hạn](../project/status.md#otp-ip-nullable-2026-11-30).
