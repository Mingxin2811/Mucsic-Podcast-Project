# ADR-0013 Prisma Client cho repository Auth

Trạng thái **Accepted** ngày 01/12/2026, Asia/Saigon. Người dùng yêu cầu thực hiện kế hoạch chuyển sang Prisma. [DEC-024](open-decisions.md#dec-024), [kế hoạch](../plans/2026-12-01-adopt-prisma-auth.md).

## Quyết định

- Dùng Prisma 7.10.1 với `@prisma/adapter-pg`. Backend tạo một Prisma Client trên pool `pg` do ứng dụng sở hữu. Giữ Node.js 24, JavaScript ESM và ranh giới module của DEC-023.
- `node-pg-migrate` tiếp tục quản lý schema PostgreSQL. Schema Prisma ánh xạ các bảng đã có. Prisma Client xử lý thao tác đọc và ghi thông thường. Repository dùng SQL tham số hóa qua Prisma khi cần khóa hàng, giữ nhánh `ON CONFLICT`, lấy giờ DB hoặc cập nhật điều kiện.
- Giữ `ReadCommitted`, thứ tự khóa và tính nguyên tử của DEC-022. Service truyền cùng transaction client `tx` cho các repository. Thời gian chờ lấy transaction là 3 giây và thời gian thực thi là 5 giây. Gọi Resend sau commit.

## Hệ quả

API-01/30/31 dùng Prisma. Khi triển khai module tiếp theo, dùng Prisma Client cho truy vấn theo model và giữ SQL qua Prisma cho các thao tác PostgreSQL chuyên biệt. `listen_cooldowns` dùng SQL vì khóa `UNIQUE NULLS NOT DISTINCT` gồm cột nullable và không tạo được delegate Prisma. Cấu trúc PostgreSQL và hợp đồng HTTP cho phép quay lại phiên bản backend trước khi chuyển. [Mô hình dữ liệu](../architecture/data-model.md#prisma-schema-mapping), [kết quả chạy](../project/status.md#prisma-auth-2026-12-01).
