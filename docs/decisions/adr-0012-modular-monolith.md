# ADR-0012 Modular Monolith cho backend Soundwave

Trạng thái **Accepted** ngày 01/12/2026, Asia/Saigon. Người dùng xác nhận thực hiện kế hoạch trong phiên. [DEC-023](open-decisions.md#dec-023), [kế hoạch](../plans/2026-12-01-modular-monolith-auth.md).

## Bối cảnh và quyết định

Backend local dùng một ứng dụng Express và một PostgreSQL. Thư mục theo lớp dùng chung là cách tổ chức ban đầu của Auth/OTP. Khi thêm Creator, Tracks và Playlists, chia theo nghiệp vụ giúp xác định nơi đặt mã, module sở hữu bảng và giao diện dùng chung giữa các luồng.

- Dùng module Auth, Creator, Tracks và Playlists. Mỗi module tổ chức `http/`, `application/`, `infrastructure/` và công bố giao diện nội bộ qua `index.js`. `app.js` lắp các module. Trách nhiệm và trạng thái triển khai nằm ở [kiến trúc backend](../architecture/overview.md#modular-monolith).
- Repository thuộc module sở hữu bảng. Giao dịch ghi liên module do tầng ứng dụng điều phối bằng cùng một `pg` client và giữ thứ tự khóa DEC-022. Các truy vấn tổng hợp như `/me` lấy dữ liệu qua giao diện module. [Sở hữu dữ liệu và giao dịch](../architecture/data-model.md#module-data-ownership).
- Kiểm tra tự động các đường dẫn import ESM tương đối trong mã backend để phát hiện truy cập trực tiếp vào nội bộ module khác và phụ thuộc vòng giữa các module.

## Hệ quả

[DEC-024](open-decisions.md#dec-024) dùng Prisma transaction client cho cơ chế giao dịch liên module. Thứ tự khóa và ranh giới dữ liệu theo quyết định hiện hành.

Auth áp dụng cấu trúc này cho API-01/30/31. Các module còn lại là ranh giới thiết kế cho những đợt triển khai tiếp theo. Hai migration và hợp đồng HTTP hiện hành tiếp tục là chuẩn đối chiếu hồi quy. [Bằng chứng](../project/status.md#modular-monolith-auth-2026-12-01).
