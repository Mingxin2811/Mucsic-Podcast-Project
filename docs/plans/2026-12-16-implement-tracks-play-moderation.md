# Triển khai Lượt nghe và Kiểm duyệt nội dung Admin (API-08, API-26, API-27)

## Mục tiêu và phạm vi

Triển khai đợt 2B — hoàn tất 3 API cuối cùng của module `tracks` (`UC05` phần đếm lượt nghe và `UC11` kiểm duyệt nội dung) kèm job dọn bảng `listen_cooldowns` theo kiến trúc Modular Monolith (`DEC-023`), Prisma 7 + SQL tham số hóa (`DEC-024`), hợp đồng HTTP local (`DEC-017`) và thứ tự khóa giao dịch (`DEC-022`), không phát sinh migration DB hay dependency npm mới:

- `API-08` (`POST /api/tracks/:id/play`): ghi nhận lượt nghe (`listenedSeconds >= 10`), kiểm `Origin` và `Content-Type: application/json`, nhánh phiên hợp lệ (dùng `userId`, bắt buộc `X-CSRF-Token`) vs nhánh Guest (rơi về Guest khi thiếu phiên hoặc phiên hết hạn/thu hồi và giữ nguyên cookie phiên; cookie `soundwave_guest` ký HMAC-SHA256 bằng khóa riêng `GUEST_COOKIE_SECRET_BASE64URL`, `HttpOnly`, `SameSite=Lax`, `Path=/api`, hạn 7 ngày, tắt `Secure` trên HTTP local, không `Domain`, chỉ cấp/thay sau validation khi thành công), giao dịch khóa `users` (chủ track) → `tracks` → upsert điều kiện trên `listen_cooldowns` (cửa sổ trượt 30 phút) và tăng `play_count` nguyên tử.
- Job dọn `listen_cooldowns` quá 7 ngày chạy ngay lúc khởi động server và định kỳ mỗi giờ, dừng sạch trong `app.close()`.
- `API-26` (`GET /api/admin/tracks`): kho kiểm duyệt Admin (`RequireRole("admin")`, `Cache-Control: no-store`), lọc `status` (`all` | `active` | `deleted` độc lập trên `tracks.deleted_at`; track chưa gỡ của chủ bị khóa vẫn thuộc `active`), lọc `type`, tìm kiếm tiếng Việt `BR-009` trên `tracks.search_text`, xếp `created_at DESC, id DESC`, phân trang ngoài `data`, trả đúng 11 trường kiểm duyệt kèm `creator.deletedAt` và `creator.channelName` (không lộ `audioUrl`/`audioFilePath`).
- `API-27` (`DELETE /api/admin/tracks/:id`): Admin gỡ mềm tác phẩm (`Origin → Auth → CSRF → Role("admin")`, không cần `Content-Type`, trả `204` không body kể cả gỡ lặp), giữ hàng/liên kết/file audio, khóa advisory hiển thị playlist độc quyền → khóa `users` (`[adminUserId, creatorId]` tăng dần) → khóa `tracks`, chỉ gọi `syncTrackVisibility` khi chủ track đang hoạt động (trạng thái hiển thị thực sự thay đổi), chặn `API-05/06/07/08/14` và `API-28/29` (`404 TRACK_NOT_AVAILABLE`).

Đối chiếu `TC-10`, hoàn tất `TC-07` đầy đủ (`API-26`), `TC-17` đầy đủ (`API-27`) và nhánh kiểm duyệt `API-26/27` của `TC-16`. [API Tracks](../api/tracks.md#api-08), [API Admin](../api/admin.md#api-26), [nghiệm thu](../testing/acceptance.md#tc-10).

## Tiến độ và mốc kiểm tra

- [x] Bổ sung biến môi trường tùy chọn `GUEST_COOKIE_SECRET_BASE64URL` (32 byte `base64url`) trong `backend/src/config/env.js` và `backend/.env.example`; đấu nối `tracks.startListenCooldownCleanup()` trong `backend/src/app.js`.
- [x] Bổ sung `optionalAuth` và `requireCsrfIfAuthenticated` trong `backend/src/modules/auth/http/auth.middleware.js` (xuất qua `auth.guards`).
- [x] Bổ sung `guest-cookie.js`, `listen-cooldown-cleanup.js` và các phương thức `API-08/26/27` ở ba tầng của module `tracks` (`tracks.repository.js`, `tracks.service.js`, `tracks.dto.js`, `tracks.controller.js`, `tracks.routes.js`, `modules/tracks/index.js`).
- [x] Viết bộ kiểm thử tích hợp `backend/test/tracks-play-moderation.test.js` (5 nhóm kịch bản cho `API-08`, cooldown trượt 30 phút, tranh chấp đồng thời, rollback nguyên tử, job dọn 7 ngày, `API-26`, `API-27`, đồng bộ playlist & ban/unban, và lỗi DB `503` qua TCP proxy).
- [x] Chạy `npm.cmd run prisma:generate`, `npm.cmd run lint`, toàn bộ `npm.cmd test` trên cụm PostgreSQL 18.4 thử riêng và đồng bộ tài liệu dự án.

## Quyết định và điều kiện kiểm chứng

Áp dụng các quyết định đã `ACCEPTED`: `DEC-004`, `DEC-009`, `DEC-010`, `DEC-012`, `DEC-014`, `DEC-017`, `DEC-018`, `DEC-022`, `DEC-023` và `DEC-024`. Biến `GUEST_COOKIE_SECRET_BASE64URL` giữ tùy chọn khi khởi động server (nhánh Guest của `API-08` trả `503 SERVICE_UNAVAILABLE` khi thiếu, nhánh đã đăng nhập vẫn hoạt động).

## Phát hiện và kết quả

- Chạy trên cụm PostgreSQL 18.4 thử riêng biệt lập (Windows/PowerShell, Node.js `v24.14.1`, npm `11.11.0`, FFmpeg `9.1`, loopback cổng `59534`, locale `C`, xác thực SCRAM và `MEDIA_ROOT` tạm riêng): **67/67 test `PASS`** (`0` lỗi, gồm 5 test mới của `tracks-play-moderation.test.js` và toàn bộ 62 test hồi quy kể cả `module-boundaries.test.js`).
- Sau khi dọn fixture, số hàng của `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. ESLint thoát mã `0`. Cụm PostgreSQL thử và thư mục media tạm đã dừng và được dọn sạch.
- Hoàn tất trọn bộ **14/14 API** của module `tracks` (nâng tổng lên **31/39 API** backend); 8 API nghiệp vụ còn lại là toàn bộ module `playlists` (`API-15`–`API-21`, `API-38`). [Bằng chứng](../project/status.md#tracks-play-moderation-2026-12-16).
