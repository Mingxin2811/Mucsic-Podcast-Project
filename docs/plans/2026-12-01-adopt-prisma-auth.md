# Áp dụng Prisma ORM cho Auth

## Mục tiêu và phạm vi

Dùng Prisma Client 7.10.1 cho hai repository của Auth và giữ `node-pg-migrate` quản lý PostgreSQL. Giữ Express, JavaScript ESM, cấu trúc module và hợp đồng API-01/30/31. [Auth](../api/auth.md), [giao dịch](../architecture/data-model.md#business-transactions).

## Tiến độ và kiểm chứng

- [x] Đọc hợp đồng và chạy hồi quy trước khi chuyển. 20 test qua trên PostgreSQL 18.4 thử riêng với Resend giả lập.
- [x] Đọc schema qua Prisma, sinh client và kiểm tra khả năng nạp trên Node.js 24.
- [x] Chuyển repository, transaction và quản lý vòng đời Prisma Client.
- [x] Chạy hồi quy, bổ sung hai ca rollback và mất kết nối, đối chiếu schema trước và sau.
- [x] Ghi quyết định, hướng dẫn chạy local và bằng chứng thực tế.

## Quyết định và phương án quay lui

Ngày 01/12/2026, người dùng yêu cầu thực hiện kế hoạch chuyển repository sang Prisma. Hai migration hiện có tiếp tục định nghĩa schema vật lý. Có thể quay lại phiên bản backend dùng `pg` trực tiếp vì cùng schema PostgreSQL và hợp đồng HTTP.

## Phát hiện và kết quả

Introspection bỏ qua `listen_cooldowns` vì khóa duy nhất chứa cột nullable. Ánh xạ Creator được đối chiếu với DDL để ghi đủ hai partial unique index và quan hệ một người dùng có nhiều hồ sơ. Sau chuyển đổi có 22 test qua, 0 lỗi, ESLint qua và hai bản dump schema khớp SHA-256. Đã dừng và dọn PostgreSQL thử. [Bằng chứng](../project/status.md#prisma-auth-2026-12-01).
