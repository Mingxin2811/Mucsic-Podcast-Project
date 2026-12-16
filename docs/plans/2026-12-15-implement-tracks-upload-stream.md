# Triển khai Upload, Quản lý tác phẩm và Stream Audio (API-09/10/11/12, API-28/29)

## Mục tiêu và phạm vi

Triển khai đợt 1 của module `tracks` gồm 6 API nghiệp vụ (`UC08`, `UC09` và luồng phát audio `UC05`), phục vụ ảnh cover công khai `/uploads/images/` và job dọn rác media theo kiến trúc Modular Monolith (`DEC-023`) với Prisma 7, PostgreSQL 18 (`DEC-024`), `Multer` 2.5.0, `Sharp` 0.35.5 và `FFmpeg`/`ffprobe` 9.1:

- `API-09` (`POST /api/tracks`): upload MP3 ≤ 30 MiB và ảnh cover tùy chọn JPG/PNG ≤ 5 MiB; kiểm tra định dạng/codec bằng `ffprobe`, giải mã toàn file bằng `ffmpeg`, tính `duration` làm tròn lên; `sharp` kiểm tra biên 4.096 px / 16M pixel và mã hóa lại tối đa 1.024 px cạnh dài; công bố tên UUID dưới khóa advisory media (`SWMD`) rồi `COMMIT` và trả `201 TrackDetail`.
- `API-10` (`PATCH /api/tracks/:id`): cập nhật metadata qua JSON (`coverImage: null` đặt lại ảnh mặc định) hoặc thay cover qua multipart; tiền kiểm ID và quyền sở hữu trước khi Multer ghi file tạm; kiểm lại dưới khóa hàng trong transaction; từ chối đổi chủ hoặc thay audio.
- `API-11` (`DELETE /api/tracks/:id`): xóa mềm (`deleted_at`), giữ file/hàng/liên kết; đồng bộ chuyển liên kết sang nhóm ẩn trong các playlist chưa xóa bị ảnh hưởng (`syncTrackVisibility` dưới khóa advisory hiển thị playlist `SWPV`); gỡ lặp đúng quyền trả `204`.
- `API-12` (`GET /api/tracks/my-uploads`): liệt kê tác phẩm chưa gỡ của chính người gọi (kể cả Admin), lọc `type`, phân trang ngoài `data`, xếp `created_at DESC, id DESC`.
- `API-28` (`GET /api/tracks/:id/audio`) & `API-29` (`HEAD /api/tracks/:id/audio`): kiểm tra DB và mở file trước điều kiện HTTP (`If-Match`, `If-None-Match`); hỗ trợ single byte `Range` (`200`/`206`/`400`/`416`), multi-range và `If-Range` trả full `200`, `HEAD` bỏ qua `Range`/`If-Range` và luôn không có body; `Cache-Control: no-store` trên mọi response; không phát `ETag`/`Last-Modified`.
- Phục vụ `/uploads/images/:filename` (kèm 3 ảnh mặc định hợp lệ và tuyệt đối không phục vụ `/uploads/audio`) cùng job dọn rác lúc khởi động và mỗi 30 phút cho file tạm/file không tham chiếu quá 24 giờ dưới khóa advisory media.

Đối chiếu `TC-09`, `TC-11`, phần stream/Range/preconditions của `TC-08`/`TC-17`, phần soft delete của `TC-16` và phần đối chiếu/dọn rác media của `TC-21`. [API Tracks](../api/tracks.md#api-09), [vòng đời media](../architecture/security-and-media.md#file-lifecycle), [nghiệm thu](../testing/acceptance.md#tc-09).

## Tiến độ và mốc kiểm tra

- [x] Bổ sung biến môi trường tùy chọn `MEDIA_ROOT`, `FFMPEG_PATH`, `FFPROBE_PATH` vào `backend/src/config/env.js` và `backend/.env.example`; bổ sung khóa advisory media (`acquireMediaLifecycleLock`, `tryAcquireMediaLifecycleLock`) vào `backend/src/shared/postgres.js`; tạo 3 ảnh PNG mặc định tối giản trong `backend/uploads/images/`.
- [x] Tái sử dụng logic sắp xếp trong `backend/src/modules/playlists/` để export thêm `syncTrackVisibility(tx, { trackId, becameVisible })`.
- [x] Triển khai đủ ba tầng module `tracks` (`media-storage.js`, `media-processor.js`, `tracks.repository.js`, `tracks.service.js`, `media-cleanup.js`, `tracks.dto.js`, `range.js`, `tracks.controller.js`, `tracks.routes.js`, `modules/tracks/index.js`) và lắp ráp qua `backend/src/app.js` không tạo phụ thuộc vòng.
- [x] Viết bộ kiểm thử tích hợp `backend/test/tracks-media.test.js` (5 kịch bản dùng MP3 CBR/VBR và ảnh PNG/JPG thật sinh bằng `ffmpeg`/`sharp`, bao phủ `TC-08`/`TC-09`/`TC-11`/`TC-16`/`TC-17`/`TC-21`).
- [x] Chạy `npm.cmd run prisma:generate`, `npm.cmd run lint`, toàn bộ `npm.cmd test` trên cụm PostgreSQL 18.4 thử riêng và đồng bộ tài liệu dự án.

## Quyết định và điều kiện kiểm chứng

Áp dụng các quyết định đã `ACCEPTED`: `DEC-004`, `DEC-008`, `DEC-009`, `DEC-011`, `DEC-012`, `DEC-014`, `DEC-017`, `DEC-018`, `DEC-021`, `DEC-022`, `DEC-023` và `DEC-024`. Không phát sinh migration database mới. Dependency mới khóa chặt trong `backend/package-lock.json`: `multer@2.5.0`, `sharp@0.35.5`; công cụ binary local thực chạy: `ffmpeg` và `ffprobe` **9.1** (`Gyan.FFmpeg`).

## Phát hiện và kết quả

- Lần chạy xác nhận trên cụm PostgreSQL 18.4 thử riêng (cổng loopback `55436`, locale `C`, xác thực SCRAM, thư mục `MEDIA_ROOT` tạm riêng): **57/57 test `PASS`** (`0` lỗi), gồm 5 test mới của `tracks-media.test.js` và toàn bộ 52 test hiện có (gồm `module-boundaries.test.js`).
- Lần chạy đầu phát hiện `bootstrap.test.js` gọi `startServer` trực tiếp không qua `readServerConfig` làm `config.mediaRoot` là `undefined`; đã đặt giá trị mặc định `DEFAULT_MEDIA_ROOT` trong `media-storage.js` và xác nhận lại **57/57 `PASS`**.
- Số hàng sau dọn fixture của `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks` là `2/0/0/0/0/0/0/0/0`. ESLint thoát mã `0`. Cụm PostgreSQL thử và thư mục media tạm đã dừng và được dọn sạch.
- Giới hạn: 16 API nghiệp vụ còn lại (`API-05/06/07/08`, `API-13/14`, `API-15`–`API-21`, `API-26/27`, `API-38`) vẫn `NOT_IMPLEMENTED`; tích hợp UI Frontend cho upload/studio/player giữ `NOT_RUN`. [Bằng chứng](../project/status.md#tracks-upload-stream-2026-12-15).
