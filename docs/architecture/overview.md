# Kiến trúc backend và ranh giới hệ thống

Lựa chọn kiến trúc được ghi tại [sổ DEC](../decisions/open-decisions.md). Chi tiết chưa chọn còn `DRAFT`. Bootstrap HTTP và migration chín bảng đã chạy trong môi trường thử. [Kết quả kiểm chứng](../project/status.md#single-database-migration-2026-11-20).

## Thành phần

```mermaid
flowchart LR
    C[Client local] -->|HTTP loopback và cookie| B
    subgraph Backend[Ứng dụng Express]
        B[app.js]
        B --> A[Auth]
        B --> R[Creator]
        B --> T[Tracks]
        B --> P[Playlists]
    end
    A --> D[(PostgreSQL 18)]
    R --> D
    T --> D
    P --> D
    T --> M[Filesystem]
    A --> M
    A --> E[Gmail SMTP]
```

Sơ đồ là kiến trúc đích. Bản hiện tại chạy local trên Windows/PowerShell. Bộ docs không đặc tả màn hình hoặc triển khai frontend; origin và cookie là ràng buộc tích hợp HTTP.

| Thành phần | Lựa chọn/trách nhiệm | Giới hạn |
| --- | --- | --- |
| HTTP backend | Node.js 24.22.3 LTS, Express 5, JavaScript ESM/npm | Bootstrap đã lắng nghe HTTP và kiểm tra kết nối DB khi khởi động. Dependency thực tế được khóa ở `backend/package-lock.json`. [Thiết lập](../development/local-setup.md). |
| Auth | JWT + auth_sessions PostgreSQL, cookie/CSRF, user/quyền DB | [API-39](../api/auth.md#api-39) có response và lỗi phiên. [Quy ước API](../api/README.md) chốt cookie chỉ thuộc host cấp, Origin và lỗi CSRF cho request ghi. |
| Email | OTP đăng ký/reset qua email thật khi demo | Gmail SMTP qua TLS, kiểm thử với SMTP giả lập. [Vòng đời OTP](security-and-media.md#otp-delivery) dùng hạn mức email; DEC-022 ghi migration cho phép `request_ip` nhận `NULL`. |
| Nghiệp vụ | Listener → hồ sơ Creator → upload/nghe/playlist/quản trị | UC và BR đã đồng bộ; [DEC-005](../decisions/open-decisions.md#dec-005) chốt hợp đồng bổ sung cho Auth, Creator và playlist. |
| Database | PostgreSQL 18.7, Prisma Client trên pool `pg` và migration phiên bản | `node-pg-migrate` sở hữu schema. Auth dùng truy vấn Prisma và SQL tham số hóa. [Ánh xạ Prisma](data-model.md#prisma-schema-mapping), [thứ tự khóa giao dịch](data-model.md#business-transactions). |
| Media | Filesystem của máy chạy backend; audio kiểm tra trạng thái/Range; ảnh bìa và ảnh đại diện dùng chung hạ tầng `src/shared/` | GET/HEAD audio (`API-28/29`), upload/sửa/xóa mềm (`API-09/10/11/12`), phục vụ `/uploads/images/` và phục hồi/dọn rác media local đã triển khai và kiểm chứng với Multer 2.5.0, Sharp 0.35.5 và FFmpeg/ffprobe 9.1; `API-40` cập nhật ảnh đại diện theo [DEC-026](../decisions/open-decisions.md#dec-026). [Công cụ và giới hạn local](security-and-media.md#upload-kiem-tra-file-va-duration), [vòng đời file](security-and-media.md#file-lifecycle), [bằng chứng](../project/status.md#tracks-upload-stream-2026-12-15). |

## Tổ chức mã đã có

[Entrypoint](../../backend/src/server.js) đọc cấu hình và khởi động [HTTP server](../../backend/src/app.js) với PostgreSQL. Local mặc định bind loopback. `app.js` đóng vai trò composition root: khởi tạo một bộ hạ tầng media dùng chung tại `backend/src/shared/` (`mediaStorage`, `mediaLimiter`, `imageProcessor`) và lắp `router`, `adminRouter`, `guards` (gồm `optionalAuth` và `requireCsrfIfAuthenticated`), `userAccess` và job dọn OTP của Auth qua [giao diện Auth](../../backend/src/modules/auth/index.js), lắp `router`, `getProfileSummary` và `getProfileSummaries` của Creator qua [giao diện Creator](../../backend/src/modules/creator/index.js), lắp `router`, `syncCreatorTrackVisibility` và `syncTrackVisibility` của Playlists qua [giao diện Playlists](../../backend/src/modules/playlists/index.js), và lắp `router`, `publicImagesRouter` (`/uploads/images/`), job dọn rác media và job dọn `listen_cooldowns` của Tracks qua [giao diện Tracks](../../backend/src/modules/tracks/index.js) (tiêm `getCreatorProfile` và `getCreatorProfiles` từ Creator và `syncTrackVisibility` từ Playlists) mà không tạo phụ thuộc vòng. Auth xử lý 13 API (`API-01/02/03/04/30/31/32/33/34/39/40` và `API-22/23`), Creator xử lý 5 API (`API-24/25/35/36/37`), Tracks xử lý trọn bộ 14 API (`API-05/06/07/08/09/10/11/12/13/14/26/27/28/29`) và Playlists xử lý trọn bộ 8 API (`API-15/16/17/18/19/20/21/38`). Gmail SMTP dùng cho demo và được giả lập khi kiểm thử tích hợp. [Bằng chứng ảnh đại diện](../project/status.md#user-avatar-upload-2026-12-20), [bằng chứng thành viên và sắp xếp Playlist](../project/status.md#playlists-order-2026-12-17), [bằng chứng vòng đời Playlist](../project/status.md#playlists-crud-2026-12-17), [bằng chứng lượt nghe và kiểm duyệt](../project/status.md#tracks-play-moderation-2026-12-16), [bằng chứng khám phá và thể loại](../project/status.md#tracks-discovery-genres-2026-12-16), [bằng chứng upload và stream](../project/status.md#tracks-upload-stream-2026-12-15), [bằng chứng quản trị tài khoản](../project/status.md#admin-users-2026-12-15), [bằng chứng module Creator](../project/status.md#creator-module-2026-12-12), [bằng chứng khôi phục/đổi mật khẩu](../project/status.md#password-reset-change-2026-12-11), [bằng chứng phiên](../project/status.md#auth-sessions-2026-12-09), [bằng chứng OTP](../project/status.md#gmail-smtp-2026-12-02).

<a id="modular-monolith"></a>

## Modular Monolith

Một tiến trình Express dùng chung PostgreSQL. Mỗi module có điểm vào `index.js`, tầng `http/` cho Route, Controller và DTO, `application/` cho use case và giao dịch, `infrastructure/` cho repository và adapter. Module chỉ cung cấp qua `index.js` những thao tác bên ngoài cần gọi. [DEC-023](../decisions/open-decisions.md#dec-023), [ADR-0012](../decisions/adr-0012-modular-monolith.md).

| Module | Trách nhiệm | Hiện trạng |
| --- | --- | --- |
| Auth | Tài khoản, vai trò, OTP, phiên, ảnh đại diện, xác thực và quản trị tài khoản | Trọn bộ 11 API Auth (`API-01/02/03/04/30/31/32/33/34/39/40`), 2 API Admin Users (`API-22/23`), session/CSRF guards và job dọn lịch sử OTP đăng ký/reset đã triển khai và kiểm chứng. |
| Creator | Nộp, duyệt, xem lịch sử hồ sơ và quản lý thông tin kênh | Trọn bộ 5 API (`API-24/25/35/36/37`), đọc `getProfileSummary` và `getProfileSummaries` qua `index.js` đã triển khai và kiểm chứng. |
| Tracks | Thể loại, tìm kiếm, upload, phát audio, đếm lượt nghe và kiểm duyệt | Đã triển khai và kiểm chứng trọn bộ 14/14 API (`API-05/06/07/08/09/10/11/12/13/14/26/27/28/29`), phục vụ `/uploads/images/`, job dọn rác media và job dọn `listen_cooldowns` quá 7 ngày. |
| Playlists | Playlist cá nhân, thành viên và thứ tự track | Đã triển khai và kiểm chứng trọn bộ 8/8 API (`API-15`–`API-21`, `API-38`) cùng khung đồng bộ hiển thị `syncCreatorTrackVisibility` và `syncTrackVisibility` qua `index.js`. |

Các route quản trị gọi nghiệp vụ của module tương ứng. Khi ghi liên module, tầng ứng dụng điều phối các thao tác qua giao diện module và truyền cùng Prisma transaction client `tx`. Khi đọc tổng hợp như `/me`, tầng ứng dụng ghép thông tin tài khoản và kênh từ Auth và Creator. [Sở hữu dữ liệu](data-model.md#module-data-ownership), [giao dịch](data-model.md#business-transactions).

[Kiểm tra kiến trúc](../../backend/test/module-boundaries.test.js) đọc import và re-export ESM tương đối trong mã `src/`, gồm `import()` với chuỗi tường minh. Kiểm tra yêu cầu mã bên ngoài chỉ đi qua `index.js` và phát hiện phụ thuộc vòng giữa các module.

## Luồng dữ liệu chính

**Đăng ký:** nhận thông tin Listener → gửi OTP email thật → kiểm OTP và mật khẩu của lần đăng ký hiện tại → kích hoạt → login riêng. User mới có `email_verified_at` là `NULL`. [ADR-0008](../decisions/adr-0008-registration-otp.md).

**Xác thực/thay đổi:** cookie → kiểm tra chữ ký/claim, phiên và user DB → quyền hiện tại/sở hữu → cập nhật. Logout thu hồi riêng phiên; khóa/đổi mật khẩu thu hồi tất cả. Approve Creator có hiệu lực request tiếp theo. Phiên DB còn hạn qua restart; DB lỗi không cho qua xác thực.

**Đọc public:** kết hợp tracks/genres/users, chỉ trả track chưa gỡ và chủ không khóa; filter/search/pagination/sort đã chọn. Playlist loại track ẩn nhưng giữ liên kết. [API-38](../api/playlists.md#api-38) nhận và trả thứ tự ID hiển thị, tập đổi trả 409. [Giao dịch hiển thị playlist](data-model.md#playlist-visibility-transactions) giữ đúng thứ tự khi track ẩn hoặc hiện lại.

**Upload:** quyền/CSRF → file tạm → ffprobe/FFmpeg/Sharp kiểm tra và duration ceiling → transaction kiểm tra lại → chuyển file chính → ghi track/commit → 201. UUID, temp/final cùng filesystem; commit không rõ phải đối chiếu trước dọn. Dọn startup/mỗi 30 phút theo điều kiện tuổi >24 giờ, tham chiếu và thao tác đang chạy; [media lifecycle](security-and-media.md#file-lifecycle) sở hữu chi tiết. Transaction DB không rollback filesystem.

**Nghe:** metadata audioUrl → API-28 GET/API-29 HEAD audio kiểm tra trạng thái, single Range và no-store → client listenedSeconds >=10/cooldown trượt 30 phút/đếm cùng transaction/lặp 200-counted:false. Guest UUID cookie ký/login chuyển user ID có thể thêm lượt/cooldown giữ bảy ngày; chưa chứng minh nghe thật. Chặn request audio mới sau gỡ/khóa; request đang chạy có thể hoàn tất.

**Creator:** nộp hồ sơ riêng → pending không sửa → approve/reject có lịch sử → hồ sơ và role được cập nhật nguyên tử theo [giao dịch Creator](data-model.md#creator-review-transaction). Không dùng user.created_at thay ngày nộp.

## Quyết định còn mở và phần chờ triển khai

Hợp đồng HTTP local đã chốt tại [DEC-017](../decisions/open-decisions.md#dec-017) và bổ sung ảnh đại diện tại [DEC-026](../decisions/open-decisions.md#dec-026). Dữ liệu demo (`DEC-020`), điều kiện đo local (`DEC-015`) và quản trị dự án (`DEC-016`) còn mở. Hai migration, hạ tầng media dùng chung tại `src/shared/` và trọn bộ giao dịch của cả 4 module Auth/Creator/Tracks/Playlists (gồm `API-40` cập nhật ảnh đại diện, đếm lượt nghe, kiểm duyệt, đồng bộ hiển thị playlist, thành viên/sắp thứ tự playlist dưới khóa advisory chia sẻ và phục hồi/dọn rác media/cooldown) theo [ADR-0011](../decisions/adr-0011-database-transactions-and-media-recovery.md) và [ADR-0015](../decisions/adr-0015-user-avatar-upload-and-shared-media.md) đã triển khai và kiểm chứng trên DB thử (**40/40 API**). [Hiện trạng mới nhất](../project/status.md#user-avatar-upload-2026-12-20). Online, backup/restore và hạn mức IP thuộc hướng mở rộng. [ADR-0010](../decisions/adr-0010-local-runtime-scope.md).

Các ADR: [auth](../decisions/adr-0001-authentication-and-sessions.md), [media/online](../decisions/adr-0002-media-and-online-readiness.md), [nền tảng](../decisions/adr-0003-backend-and-database.md), [audio/file lifecycle](../decisions/adr-0004-audio-contract-and-file-lifecycle.md), [avatar và hạ tầng media dùng chung](../decisions/adr-0015-user-avatar-upload-and-shared-media.md). Chi tiết dữ liệu ở [data model](data-model.md), auth/media ở [security and media](security-and-media.md), wire ở [API](../api/README.md).

[ADR-0005](../decisions/adr-0005-simple-backend-contracts.md) bổ sung auth/nền tảng và thay reorder cũ; [xác nhận](../decisions/open-decisions.md#evidence-simple-2026-11-17).
