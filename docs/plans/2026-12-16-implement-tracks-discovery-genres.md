# Triển khai Khám phá, Tìm kiếm và Thể loại (API-05/06/07, API-13/14)

## Mục tiêu và phạm vi

Triển khai đợt 2A của module `tracks` gồm 5 API đọc công khai (`UC03`, `UC04`, `UC06` và nhánh đọc chi tiết của `UC05`) theo kiến trúc Modular Monolith (`DEC-023`) với Prisma 7 và PostgreSQL 18 (`DEC-024`), không phát sinh migration database hay dependency mới:

- `API-13` (`GET /api/genres`): liệt kê toàn bộ thể loại xếp `id ASC`, không phân trang, từ chối mọi query lạ (`400 VALIDATION_ERROR`).
- `API-14` (`GET /api/genres/:slug`): kiểm tra `slug` kebab-case 1–50 ký tự (`400`/`404`), trả `{ genre, tracks }` kèm `pagination` ngoài `data`; chỉ nhận `page`, `limit`, `sort` (`newest` | `trending`, mặc định `newest`); loại track đã gỡ hoặc chủ bị khóa.
- `API-05` (`GET /api/tracks`): liệt kê, lọc (`genreId`, `type`), sắp xếp (`newest`: `created_at DESC, id DESC`; `trending`: `play_count DESC, id DESC`), phân trang và tìm kiếm tiếng Việt không dấu theo `BR-009` / `DEC-012` trên cột `tracks.search_text` (chuẩn hóa NFC/NFD, `đ`/`Đ` → `d`, đảo thứ tự từ, escape literal `%`/`_`/`\`, biên 100 điểm mã Unicode và 10 từ).
- `API-06` (`GET /api/tracks/trending`): luôn trả `{ music, podcasts }` (nhóm ngoài bộ lọc `type` trả `[]`), chỉ nhận `type` và `limit` (1–100, mặc định 10 áp riêng từng nhóm), xếp `play_count DESC, id DESC`, loại track gỡ và chủ bị khóa.
- `API-07` (`GET /api/tracks/:id`): trả `TrackDetail` công khai (`lyrics: null` với podcast, ảnh mặc định khi `NULL`, không lộ `audioFilePath`), từ chối query lạ (`400`), track không tồn tại/đã gỡ/chủ bị khóa trả `404 NOT_FOUND`.

Đối chiếu `TC-06`, `TC-08` đầy đủ, `TC-15` đầy đủ (nhánh ẩn/hiện track công khai qua `API-05/07` khi ban/unban Creator) và nhánh public của `TC-07` (`API-05/13/14`). [API Tracks](../api/tracks.md#api-05), [API Genres](../api/genres.md#api-13), [nghiệm thu](../testing/acceptance.md#tc-06).

## Tiến độ và mốc kiểm tra

- [x] Tiêm `creator.getProfileSummaries` qua `backend/src/app.js` vào `backend/src/modules/tracks/index.js` để ghép lô `creator.channelName` từ hồ sơ `approved` mà không vi phạm ranh giới module.
- [x] Bổ sung các phương thức đọc công khai ở ba tầng của module `tracks`: `tracks.repository.js` (`TRACK_SUMMARY_SELECT`, `listGenres`, `findGenreBySlug`, `findPublicById`, `listTrending`, `listPublic` dùng SQL tham số hóa khớp `search_text`), `tracks.service.js`, `tracks.dto.js`, `tracks.controller.js` và thứ tự route tĩnh trước động trong `tracks.routes.js`.
- [x] Viết bộ kiểm thử tích hợp `backend/test/tracks-discovery.test.js` (5 nhóm kịch bản cho `API-13/14`, `API-06`, `API-05`, `API-07`, ban/unban `API-23`, soft delete `API-11`, cập nhật `search_text` qua `API-10`, sửa kênh `API-37`, trailing slash không redirect và lỗi DB `503`).
- [x] Chạy `npm.cmd run prisma:generate`, `npm.cmd run lint`, toàn bộ `npm.cmd test` trên cụm PostgreSQL 18.4 thử riêng và đồng bộ tài liệu dự án.

## Quyết định và điều kiện kiểm chứng

Áp dụng các quyết định đã `ACCEPTED`: `DEC-004`, `DEC-012`, `DEC-017`, `DEC-018`, `DEC-021`, `DEC-023` và `DEC-024`. Không tự seed bảng `genres` vào DB dev vì bộ dữ liệu demo thuộc `DEC-020` (`OPEN`); bộ test tích hợp dùng fixture riêng và dọn sạch sau mỗi test.

## Phát hiện và kết quả

- Lần chạy đầu `tracks-discovery.test.js` thất bại do truyền `PORT: '0'` vào `readServerConfig` (Zod yêu cầu `PORT >= 1`); đã sửa theo đúng quy ước `startServer({ ...config, port: 0 })` như `admin-users.test.js`.
- Lần chạy xác nhận trên cụm PostgreSQL 18.4 thử riêng (loopback, locale `C`, xác thực SCRAM, DB trống mới và `MEDIA_ROOT` tạm riêng): **62/62 test `PASS`** (`0` lỗi), gồm 5 test mới của `tracks-discovery.test.js` và toàn bộ 57 test hiện có (bao gồm `module-boundaries.test.js`).
- Số hàng sau dọn fixture của `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. ESLint thoát mã `0`. Cụm PostgreSQL thử và thư mục media tạm đã dừng và được dọn sạch.
- Giới hạn: 11 API nghiệp vụ còn lại (`API-08`, `API-15`–`API-21`, `API-26/27`, `API-38`) vẫn `NOT_IMPLEMENTED`; tích hợp UI Frontend cho `SCR01`–`SCR04` giữ `NOT_RUN`. [Bằng chứng](../project/status.md#tracks-discovery-genres-2026-12-16).
