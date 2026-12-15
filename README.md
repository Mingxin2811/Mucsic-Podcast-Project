# Soundwave

Soundwave là dự án website nghe nhạc và podcast trong học phần Quản lý dự án phần mềm tại PTIT. [Docs](docs/README.md) quản lý yêu cầu, backend, database, kiểm thử và quản lý dự án; chưa đặc tả frontend.

Backend có cấu hình local, entrypoint HTTP, hai migration (khởi tạo chín bảng và `otp_challenges.request_ip` nullable), trọn bộ mười API xác thực (`API-01/02/03/04/30/31/32/33/34/39`) và năm API hồ sơ/xét duyệt Creator (`API-24/25/35/36/37`) tổ chức theo Modular Monolith với Prisma 7 và Gmail SMTP, kèm kiểm thử tích hợp (`47/47` test `PASS`). Frontend là ứng dụng React/Vite có proxy `/api` và đã nối luồng đăng ký/xác minh OTP cùng đăng nhập/phiên/CSRF/đăng xuất tới backend; luồng quên/đổi mật khẩu, luồng Creator và các luồng nghiệp vụ còn lại trên giao diện vẫn dùng dữ liệu mẫu. [Thiết lập local](docs/development/local-setup.md), [hiện trạng backend](docs/project/status.md#creator-module-2026-12-12), [tích hợp SPA](docs/project/status.md#frontend-auth-sessions-2026-12-11).

- Thành viên mới: [tổng quan](docs/project/overview.md) → [mục lục](docs/README.md).
- Coding agent: [AGENTS](AGENTS.md) → [workflow](docs/development/workflow.md) → [sổ DEC](docs/decisions/open-decisions.md).
- Giao việc: [API](docs/api/README.md), [truy xuất](docs/requirements/traceability.md), [nghiệm thu](docs/testing/acceptance.md).

Các mốc kiến trúc đã áp dụng: [ADR-0006](docs/decisions/adr-0006-bootstrap-and-account-schema.md), [ADR-0007](docs/decisions/adr-0007-single-initial-database-migration.md), [ADR-0012](docs/decisions/adr-0012-modular-monolith.md), [ADR-0013](docs/decisions/adr-0013-prisma-auth-repositories.md), [ADR-0014](docs/decisions/adr-0014-gmail-smtp.md), [danh mục API](docs/api/README.md#contract-gaps).
