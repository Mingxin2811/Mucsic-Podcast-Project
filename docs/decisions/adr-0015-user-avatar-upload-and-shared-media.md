# ADR-0015 Upload ảnh đại diện người dùng và hạ tầng media dùng chung

Trạng thái `Accepted` ngày 20/12/2026, Asia/Saigon. Người dùng xác nhận bổ sung endpoint `PATCH /api/auth/me/avatar` (`API-40`) và tách hạ tầng lưu trữ/xử lý ảnh dùng chung ra `backend/src/shared/`. [DEC-026](open-decisions.md#dec-026).

## Bối cảnh

Bảng `users` đã có cột `avatar_url` nullable, ảnh mặc định `/uploads/images/default-avatar.png` và truy vấn đối chiếu ảnh trong job dọn rác media, nhưng bộ 39 API MVP chưa có endpoint cho phép người dùng tải lên hoặc đặt lại ảnh đại diện. Đồng thời, `media-storage.js` và bộ giới hạn tác vụ đồng thời (`MAX_CONCURRENT_MEDIA_JOBS = 2`) đang nằm trong nội bộ module `tracks`, trong khi quy tắc Modular Monolith (`DEC-023`) cấm module `auth` import nội bộ của `tracks`.

## Quyết định

- Bổ sung [API-40 `PATCH /api/auth/me/avatar`](../api/auth.md#api-40) trong module `auth`, hỗ trợ `multipart/form-data` (đúng một file `avatar` JPG/PNG ≤ 5 MiB) để tải lên/thay ảnh đại diện và `application/json` (`{"avatar": null}`) để đặt lại ảnh mặc định.
- Sharp tự xoay hướng EXIF, loại bỏ metadata EXIF và resize vuông `512×512` (`fit: 'cover'`, tâm ảnh), giữ giới hạn đầu vào 4.096 px mỗi cạnh và 16 triệu pixel, timeout 15 giây.
- Di chuyển `media-storage.js` và tách bộ giới hạn đồng thời, xử lý ảnh Sharp (`media-processor.js`) cùng helper multipart (`multipart.js`) ra `backend/src/shared/`. [app.js](../../backend/src/app.js) khởi tạo một `mediaStorage`, một `mediaLimiter` và một `imageProcessor` duy nhất rồi tiêm vào cả `auth` và `tracks`. Phần kiểm tra audio FFmpeg/ffprobe giữ nguyên trong `modules/tracks/infrastructure/media-processor.js`.

## Hệ quả

- Không cần migration database mới; không phát sinh phụ thuộc chéo giữa `auth` và `tracks`.
- Thao tác upload/đặt lại avatar dùng chung bảng theo dõi thao tác đang chạy (`activeOperations`), giới hạn 2 tác vụ xử lý media đồng thời và khóa advisory media `DEC-022` với module `tracks` và job dọn rác 30 phút/>24 giờ.
- Ảnh đại diện mới mang tên UUID và phục vụ công khai qua `/uploads/images/`; ảnh cũ không bị xóa nóng trong request mà do job dọn rác thu hồi sau 24 giờ khi không còn tham chiếu. [Xác thực và media](../architecture/security-and-media.md#upload-kiem-tra-file-va-duration), [kế hoạch triển khai](../plans/2026-12-20-implement-user-avatar-upload.md).
