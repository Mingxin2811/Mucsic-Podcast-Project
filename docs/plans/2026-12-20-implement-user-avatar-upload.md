# Kế hoạch triển khai API cập nhật ảnh đại diện người dùng (`API-40`)

## Purpose and context

Người dùng xác nhận bổ sung chức năng upload và đặt lại ảnh đại diện cho tài khoản đang đăng nhập (`PATCH /api/auth/me/avatar`, cấp mã `API-40`) trong phạm vi **docs + backend + test**, sử dụng kiến trúc tách hạ tầng media dùng chung ra `backend/src/shared/` để cả `auth` và `tracks` chia sẻ cùng bộ theo dõi thao tác đang chạy (`activeOperations`) và bộ giới hạn tác vụ xử lý media đồng thời (`MAX_CONCURRENT_MEDIA_JOBS = 2`).

Hiện trạng đầu vào:
- Bảng `users` đã có sẵn cột `avatar_url` nullable ([schema.prisma](../../backend/prisma/schema.prisma)); không cần migration mới.
- Thư mục `backend/uploads/images/` đã có sẵn `default-avatar.png`, router `/uploads/images/` đã hoạt động và job dọn rác `runMediaCleanupOnce` đã truy vấn `users.avatar_url`.
- Tài liệu liên quan: [API Auth](../api/auth.md#api-40), [quy ước API](../api/README.md), [kiến trúc](../architecture/overview.md), [xác thực và media](../architecture/security-and-media.md), [DEC-026](../decisions/open-decisions.md#dec-026), [ADR-0015](../decisions/adr-0015-user-avatar-upload-and-shared-media.md).

## Scope and dependencies

- **Phạm vi thay đổi**:
  - Tài liệu đặc tả, quyết định (`DEC-026`, `ADR-0015`), danh mục API (`API-40`), kiến trúc, truy xuất và bằng chứng kiểm chứng.
  - Backend: tách `media-storage.js`, `media-processor.js` (phần limiter + kiểm tra/mã hóa ảnh Sharp) và helper multipart ra `backend/src/shared/`; giữ phần kiểm tra audio FFmpeg/ffprobe ở `modules/tracks/infrastructure/media-processor.js`; triển khai `PATCH /api/auth/me/avatar` trong module `auth`.
  - Kiểm thử: thêm suite `backend/test/avatar.test.js`, cập nhật đường dẫn import trong `backend/test/tracks-media.test.js`, chạy toàn bộ `npm test` (trên cụm PostgreSQL 18 thử riêng) và `npm run lint`.
- **Ngoài phạm vi**: Không sửa `frontend/`, không thay đổi migration DB, không thêm sửa `username` trên endpoint này.
- **Quyết định liên quan**: `DEC-006/009/014/017/022/023/024` đã `ACCEPTED`, `DEC-026` được xác nhận ngày 20/12/2026; không bị chặn bởi 3 quyết định `OPEN` (`DEC-015/016/020`).

## Progress

- [x] Đối chiếu mã nguồn `auth`/`tracks`, ranh giới module và tài liệu hiện hành (20/12/2026).
- [x] Cập nhật đặc tả (`DEC-026`, `ADR-0015`, `API-40`, kiến trúc, nghiệp vụ và truy xuất) (20/12/2026).
- [x] Tách hạ tầng media dùng chung ra `backend/src/shared/` và nối qua `app.js` (20/12/2026).
- [x] Triển khai `PATCH /api/auth/me/avatar` trong module `auth` (20/12/2026).
- [x] Viết `backend/test/avatar.test.js`, chạy toàn bộ `npm test` và `npm run lint` trên cụm PostgreSQL 18 thử riêng (20/12/2026).
- [x] Ghi bằng chứng thực tế vào [hiện trạng](../project/status.md#user-avatar-upload-2026-12-20) và đồng bộ điểm vào tài liệu (20/12/2026).

## Milestones and concrete steps

1. **Đặc tả & quyết định**: Ghi `DEC-026`, `ADR-0015`, hợp đồng `API-40` trong `docs/api/auth.md` & `docs/api/README.md`, cập nhật `docs/architecture/overview.md`, `docs/architecture/security-and-media.md`, `docs/requirements/use-cases.md`, `docs/requirements/business-rules.md`, `docs/requirements/traceability.md`.
2. **Tách hạ tầng media dùng chung (`src/shared/`)**:
   - Tạo `backend/src/shared/media-storage.js` (di chuyển từ `modules/tracks/infrastructure/media-storage.js`, hiệu chỉnh `DEFAULT_MEDIA_ROOT`, thêm `DEFAULT_AVATAR_URL`, `publishImage`, `findReferencedMediaPaths`).
   - Tạo `backend/src/shared/media-processor.js` (`MediaProcessingError`, `createMediaConcurrencyLimiter`, `createImageProcessor` hỗ trợ cả `validateAndReencodeCover` 1024 inside và `validateAndReencodeAvatar` 512×512 `fit: 'cover'`).
   - Tạo `backend/src/shared/multipart.js` (dùng chung `getMediaType`, `requireMultipartContentType`, `requireJsonOrMultipartContentType`, `runMiddleware`, `runMultipartOperation`, `handleMediaHttpError`).
   - Cập nhật `backend/src/modules/tracks/*` và `backend/src/app.js` để dùng chung một instance `mediaStorage`, `mediaLimiter` và `imageProcessor`; xóa file cũ `modules/tracks/infrastructure/media-storage.js`.
3. **Triển khai `API-40` trong module `auth`**:
   - Bổ sung `updateAvatarUrl(tx, userId, avatarUrl)` vào `users.repository.js`.
   - Tạo `backend/src/modules/auth/application/avatar.service.js` với `uploadAvatar`, `resetAvatar` và `reconcileUncertainPublish` dưới khóa advisory media `acquireMediaLifecycleLock(tx)` → khóa hàng `users`.
   - Bổ sung DTO (`resetAvatarJsonBody`, `parseUpdateAvatarMultipart`), controller và route `PATCH /me/avatar` vào `auth.dto.js`, `auth.controller.js`, `auth.routes.js`, `auth/index.js`.
4. **Kiểm thử & kiểm chứng**:
   - Thêm `backend/test/avatar.test.js` kiểm tra đầy đủ thứ tự `Origin → Content-Type → Auth → CSRF → Validation`, JPG/PNG 512×512 (`fit: 'cover'`, xóa EXIF), phục vụ qua `/uploads/images/`, ảnh sai định dạng/MIME/đuôi/quá pixel (`400`), quá 5 MiB (`413`), đặt lại mặc định (`avatar: null`), đồng thời với giới hạn 2 slot chia sẻ giữa `auth` và `tracks`, race với Admin ban (`API-23`), đối chiếu COMMIT không rõ, dọn rác giữ avatar hiện tại/`default-avatar.png` và dọn avatar cũ >24 giờ, mất DB (`503`).
   - Chạy `npm.cmd run prisma:generate`, `npm.cmd test` trên cụm PostgreSQL 18 thử riêng và `npm.cmd run lint`.

## Validation and acceptance

- Kiểm tra ranh giới module: `module-boundaries.test.js` `PASS`, không có import chéo giữa `auth` và `tracks`.
- Hồi quy đầy đủ toàn bộ bộ test backend hiện có (`77` test cũ + suite mới `avatar.test.js`) đạt `PASS`, bảng DB sạch sau dọn fixture, `npm.cmd run lint` thoát `0`.
- Kiểm tra tĩnh liên kết nội bộ trong phần docs đã thay đổi và `git diff --check`.
- Giới hạn: không triển khai hoặc kiểm thử giao diện frontend (`SCR12`) trong tác vụ này.

## Recovery and compatibility

- Không thay đổi cấu trúc DB hay migration hiện hành.
- Các factory `createAuthModule` và `createTracksModule` giữ tham số mặc định cho `mediaStorage`/`imageProcessor`/`mediaLimiter` để tương thích với test đơn vị gọi trực tiếp.
- Rollback DB chắc chắn xóa file avatar mới publish; lỗi commit không rõ giữ file đến khi đối chiếu dưới khóa advisory media hoặc job dọn >24 giờ.

## Surprises & Discoveries

- `backend/uploads/images/default-avatar.png`, `tracks.repository.findReferencedMediaPaths` và `DEFAULT_IMAGE_NAMES` đã chuẩn bị sẵn cho `users.avatar_url` từ đợt triển khai media ngày 15/12/2026.

## Decision Log

- Ngày 20/12/2026, người dùng trong phiên xác nhận chọn `PATCH /api/auth/me/avatar`, giới hạn 5 MiB, resize vuông 512×512 (`fit: 'cover'`), tách hạ tầng media dùng chung ra `src/shared/` và phạm vi docs + backend + test. Xem [DEC-026](../decisions/open-decisions.md#dec-026) và [ADR-0015](../decisions/adr-0015-user-avatar-upload-and-shared-media.md).

## Outcomes & Retrospective

- Run ID **USER-AVATAR-20261220-01** ngày 20/12/2026 (nền `cc9bdbe`, Node.js 24.14.1, npm 11.11.0, PostgreSQL 18.4 trên cụm thử riêng cổng `56440`): `npm.cmd run prisma:generate` `PASS`, `npm.cmd test` đạt **81/81 `PASS`** (`0` lỗi, gồm 4 test mới trong `avatar.test.js`, 4 test ranh giới module và toàn bộ 77 test hồi quy), bảng DB sau dọn fixture sạch (`2/0/0/0/0/0/0/0/0/0`), `npm.cmd run lint` thoát `0`.
- Đã loại bỏ `backend/src/modules/tracks/infrastructure/media-storage.js` sau khi đưa sang `backend/src/shared/media-storage.js`, chia sẻ một instance `mediaStorage` + `mediaLimiter` + `imageProcessor` duy nhất giữa `auth` và `tracks` qua `app.js`.
- Giới hạn: chưa triển khai hoặc kiểm thử giao diện frontend (`SCR12`) cho `API-40` theo đúng phạm vi được giao. [Bằng chứng chi tiết](../project/status.md#user-avatar-upload-2026-12-20).
