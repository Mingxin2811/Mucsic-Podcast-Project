# Soundwave

Soundwave là dự án website nghe nhạc và podcast trong học phần Quản lý dự án phần mềm tại PTIT. [Docs](docs/README.md) quản lý yêu cầu, backend, database, kiểm thử và quản lý dự án; chưa đặc tả frontend.

Backend có cấu hình local, entrypoint HTTP, hai migration (khởi tạo chín bảng và `otp_challenges.request_ip` nullable), ba API đăng ký/xác minh/gửi lại OTP (`API-01/30/31`) tổ chức theo Modular Monolith với Prisma 7 và Gmail SMTP, cùng kiểm thử tích hợp. Frontend là ứng dụng React/Vite có proxy `/api` và đã nối luồng đăng ký/xác minh OTP tới backend; các luồng còn lại trên giao diện vẫn dùng dữ liệu mẫu. [Thiết lập local](docs/development/local-setup.md), [hiện trạng và bằng chứng](docs/project/status.md#frontend-registration-sync-2026-12-09).

- Thành viên mới: [tổng quan](docs/project/overview.md) → [mục lục](docs/README.md).
- Coding agent: [AGENTS](AGENTS.md) → [workflow](docs/development/workflow.md) → [sổ DEC](docs/decisions/open-decisions.md).
- Giao việc: [API](docs/api/README.md), [truy xuất](docs/requirements/traceability.md), [nghiệm thu](docs/testing/acceptance.md).

Các mốc kiến trúc đã áp dụng: [ADR-0006](docs/decisions/adr-0006-bootstrap-and-account-schema.md), [ADR-0007](docs/decisions/adr-0007-single-initial-database-migration.md), [ADR-0012](docs/decisions/adr-0012-modular-monolith.md), [ADR-0013](docs/decisions/adr-0013-prisma-auth-repositories.md), [ADR-0014](docs/decisions/adr-0014-gmail-smtp.md), [danh mục API](docs/api/README.md#contract-gaps).
