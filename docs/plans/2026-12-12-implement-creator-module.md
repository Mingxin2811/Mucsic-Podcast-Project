# Triển khai module Creator (API-35/36/37 và API-24/25)

## Mục tiêu và phạm vi

Hoàn thiện trọn bộ 5 API nghiệp vụ của module Creator (`UC12`) theo kiến trúc Modular Monolith với Prisma 7 và PostgreSQL 18:

- `API-35` (`POST /api/creator-applications`): Listener đã xác minh nộp hồ sơ Creator (hoặc nộp lại sau `rejected`), khóa hàng người nộp trong transaction, chặn trùng `pending`/`approved` bằng `409 CONFLICT`, trả `201`.
- `API-36` (`GET /api/creator-applications/me`): đọc `creatorStatus`, thông tin kênh hiện tại `channel` và lịch sử hồ sơ cá nhân có phân trang (`submittedAt DESC, id DESC`).
- `API-37` (`PATCH /api/creator/channel`): Creator đã duyệt cập nhật `channelName`/`bio` trên hồ sơ `approved`, giữ nguyên snapshot lúc nộp và quyền.
- `API-24` (`GET /api/admin/creators/pending`): Admin xem danh sách hồ sơ `pending` của tài khoản hoạt động, xếp cũ nhất trước (`submittedAt ASC, id ASC`), có phân trang.
- `API-25` (`PATCH /api/admin/creators/:id/review`): Admin `approve` hoặc `reject` (kèm `rejectionReason`) theo `applicationId`, khóa hàng Admin và người nộp theo ID tăng dần rồi khóa hàng hồ sơ theo `DEC-022`, cập nhật hồ sơ và `users.role = 'creator'` nguyên tử trong cùng transaction.

Đối chiếu `TC-18` và nhánh duyệt Creator của `TC-05` trên PostgreSQL 18 thử riêng. [API Creator](../api/creator-applications.md), [API Admin](../api/admin.md#api-24), [giao dịch Creator](../architecture/data-model.md#creator-review-transaction), [nghiệm thu](../testing/acceptance.md#tc-18).

## Tiến độ và mốc kiểm tra

- [x] Tạo tiện ích dùng chung `backend/src/shared/postgres.js` (`withTransaction`, `databaseNow`, `isDatabaseUnavailable`, `isUniqueViolation`) và `backend/src/shared/http.js` (envelope lỗi, kiểm query/pagination, parse số nguyên dương PG, parse body Zod).
- [x] Mở rộng tối thiểu giao diện công khai module Auth: tự xử lý `SessionError` trong `requireAuth`, bổ sung `requireRole` và `requireJsonContentType` vào `auth.guards`, và export `auth.userAccess` (`lockAccountById`, `lockAccountsByIds` theo ID tăng dần, `updateRole`) phục vụ điều phối giao dịch liên module.
- [x] Triển khai đủ ba tầng module Creator (`creator-applications.repository.js`, `creator.service.js`, `creator.dto.js`, `creator.controller.js`, `creator.routes.js`, `modules/creator/index.js`) và lắp ráp qua `backend/src/app.js` không tạo phụ thuộc vòng.
- [x] Viết bộ kiểm thử tích hợp `backend/test/creator.test.js` (6 kịch bản bao phủ toàn bộ `TC-18`, nhánh duyệt Creator của `TC-05`, thứ tự kiểm tra `DEC-017` và khóa đồng thời/rollback/mất kết nối DB `DEC-022`).
- [x] Chạy `npm.cmd run prisma:generate`, `npm.cmd run lint`, toàn bộ `npm.cmd test` trên cụm PostgreSQL 18.4 thử riêng và đồng bộ tài liệu dự án.

## Quyết định và điều kiện kiểm chứng

Áp dụng các quyết định đã `ACCEPTED`: `DEC-002`, `DEC-005`, `DEC-006`, `DEC-007`, `DEC-017`, `DEC-018`, `DEC-022`, `DEC-023` và `DEC-024`. Không phát sinh migration database mới hoặc dependency mới.

`app.js` giữ vai trò composition root tiêm `getCreatorProfile` vào Auth và tiêm `guards`/`userAccess` vào Creator nên ranh giới module trong `module-boundaries.test.js` không có phụ thuộc vòng hay truy cập nội bộ trái phép.

## Phát hiện và kết quả

- Lần chạy xác nhận trên cụm PostgreSQL 18.4 thử riêng (cổng loopback `55435`, xác thực SCRAM): **47/47 test `PASS`** (`0` lỗi), gồm 4 test bootstrap/schema, 2 test middleware RBAC, 3 test hồ sơ Creator, 6 test vòng đời Creator/Admin, 4 test ranh giới module, 7 test khôi phục/đổi mật khẩu, 14 test đăng ký/OTP và 7 test phiên/CSRF.
- Số hàng sau dọn fixture của `pgmigrations/users/otp_challenges/auth_sessions/creator_applications` là `2/0/0/0/0`. ESLint thoát mã `0`. Cụm PostgreSQL thử đã dừng và được dọn sạch.
- Giới hạn: 24 API nghiệp vụ còn lại (`Tracks`, `Genres`, `Playlists`, `Admin Users/Tracks`) vẫn `NOT_IMPLEMENTED`; tích hợp UI Frontend cho luồng Creator giữ `NOT_RUN`; `TC-05` đầy đủ chỉ còn chờ `API-23` (ban/unban). [Bằng chứng](../project/status.md#creator-module-2026-12-12).
