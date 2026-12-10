# Triển khai phiên đăng nhập và CSRF (API-02/03/04/39)

## Mục tiêu và phạm vi

Triển khai `API-02` (`POST /api/auth/login`), `API-03` (`POST /api/auth/logout`), `API-04` (`GET /api/auth/me`) và `API-39` (`GET /api/auth/csrf`) thuộc `UC02` theo kiến trúc Modular Monolith và Prisma 7. Tách giao diện đọc hồ sơ Creator (`getProfileSummary`) trong `backend/src/modules/creator/` để giữ quyền sở hữu bảng `creator_applications`. Đối chiếu `TC-03` và phần vòng đời phiên/token của `TC-05` trên PostgreSQL 18 thử riêng. [Auth API](../api/auth.md), [kiến trúc](../architecture/overview.md#modular-monolith), [nghiệm thu](../testing/acceptance.md).

## Tiến độ và mốc kiểm tra

- [x] Đối chiếu hợp đồng `DEC-005/006/014/017/022/023/024`, `schema.prisma` và cấu hình JWT trong `backend/src/config/env.js`.
- [x] Tạo khung đọc hồ sơ Creator tối giản (`backend/src/modules/creator/`) và tiêm qua `app.js` để tránh phụ thuộc vòng.
- [x] Triển khai repository phiên (`sessions.repository.js`), JWT HS256 (`jwt.js`), `session.service.js`, middleware `Origin`/`Auth`/`CSRF` và 4 route Auth.
- [x] Viết bộ test tích hợp `backend/test/session.test.js`, chạy toàn bộ `npm.cmd test`, `npm.cmd run lint`, `git diff --check` và cập nhật tài liệu hiện trạng.

## Quyết định và điều kiện kiểm chứng

Áp dụng các quyết định đã `ACCEPTED`: `DEC-005`, `DEC-006`, `DEC-014`, `DEC-017`, `DEC-022`, `DEC-023` và `DEC-024`. Không thêm migration database mới hoặc dependency mới. Vì `API-23` (ban/unban), `API-25` (duyệt Creator) và `API-33/34` (reset/đổi mật khẩu) chưa triển khai, các nhánh tương ứng trong `TC-05` được kiểm chứng bằng cập nhật DB trực tiếp trong fixture; chỉ ghi `PASS` cho phần đã kiểm chứng.

## Phát hiện và kết quả

Lần chạy đầu trên PostgreSQL 18.4 (Windows, múi giờ `Asia/Saigon`) phát hiện hai lỗi kỹ thuật thực tế:

1. `@prisma/adapter-pg` 7.10.1 chuẩn hóa chuỗi `TIMESTAMPTZ` bằng cách thay hậu tố múi giờ sang `+00:00` mà không quy đổi, làm mốc `createdAt` bị lệch +7 giờ khi phiên PostgreSQL không đặt UTC. Đã bổ sung `options: '-c timezone=UTC'` tại `createDatabasePool` trong `backend/src/config/database.js`.
2. Khi mất kết nối PostgreSQL trong câu `$queryRaw` trực tiếp của `GET /api/auth/me`, Prisma trả mã `P2010` kèm thông điệp kết nối ở `meta.message`/`driverAdapterError.cause.kind` thay vì `P1001`. Đã mở rộng `databaseUnavailable` trong `backend/src/modules/auth/http/auth.controller.js` để ánh xạ nhất quán sang `503 SERVICE_UNAVAILABLE`.

Sau khi khắc phục, toàn bộ 29 test (`bootstrap`, `module-boundaries`, `registration`, `session`) đạt `PASS` trên PostgreSQL 18.4 thử riêng với `0` lỗi; số hàng sau dọn fixture của `pgmigrations/users/otp_challenges/auth_sessions/creator_applications` là `2/0/0/0/0`. ESLint thoát mã `0`. Cụm PostgreSQL thử đã dừng và được dọn sạch. [Bằng chứng](../project/status.md#auth-sessions-2026-12-09).
