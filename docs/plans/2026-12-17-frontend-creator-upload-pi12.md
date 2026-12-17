# Tích hợp Creator Upload (SCR08) và đồng bộ Creator Studio (SCR09 / PB30)

## Mục tiêu và phạm vi

Hoàn thiện giao diện Creator Upload (`SCR08_CreatorUpload.jsx`) theo `UC08` / `SCR08` và phối hợp `PB30` (`SCR09_CreatorStudio.jsx`) cập nhật danh sách tác phẩm thật từ backend sẵn có (`API-09`, `API-12`, `API-13`):

- Chỉ chỉnh sửa trên `frontend/`, không thay đổi mã nguồn `backend/`.
- Thay thế luồng upload mô phỏng (`localStorage` / `setInterval`) bằng chọn/kéo thả file `.mp3` thật (tối đa 30 MiB) và ảnh bìa `.jpg`/`.png` tùy chọn (tối đa 5 MiB), hiển thị tên file, dung lượng, preview ảnh và lỗi kiểm tra; không chọn cover dùng ảnh mặc định `/uploads/images/default-cover.png` từ backend.
- Lấy danh sách thể loại từ `GET /api/genres` (`API-13`); kiểm tra `title`, `artistName`, `genreId`, `trackType` (`music`/`podcast`) và `lyrics` / `description` (show notes) đúng hợp đồng, không gửi `duration` hoặc `creatorId` từ client.
- Gửi `POST /api/tracks` (`API-09`) bằng `FormData` kèm cookie phiên và `X-CSRF-Token`, hiển thị trạng thái đang tải, ngăn gửi lặp, xử lý lỗi `400`/`401`/`403`/`413`/`415`/`503`; chỉ báo thành công khi nhận `201`, và đối chiếu `GET /api/tracks/my-uploads` (`API-12`) khi kết quả chưa rõ trước khi gửi lại.
- Điều hướng về `SCR09_CreatorStudio.jsx` (`PB30`) cùng dữ liệu tác phẩm trả về và đồng bộ danh sách thật qua `GET /api/tracks/my-uploads`.

## Tiến độ và mốc kiểm tra

- [x] Cập nhật `requestJson` trong `frontend/src/api/services/auth.js` để hỗ trợ `FormData` không ghi đè `Content-Type: application/json`, và thêm proxy `/uploads` trong `frontend/vite.config.js`.
- [x] Tạo `frontend/src/api/services/tracks.js` (`fetchGenres`, `fetchMyUploads`, `uploadTrack`, `normalizeApiTrack`).
- [x] Hoàn thiện `frontend/src/pages/SCR08_CreatorUpload.jsx` với phân quyền Creator đã duyệt / Admin, kéo thả/chọn file thật, kiểm tra hợp đồng Music/Podcast, `POST /api/tracks` với `FormData` + CSRF, chống gửi lặp và đối chiếu `GET /api/tracks/my-uploads` khi kết quả chưa rõ.
- [x] Cập nhật `frontend/src/pages/SCR09_CreatorStudio.jsx` (`PB30`) tải danh sách thật từ `GET /api/tracks/my-uploads` + `GET /api/genres` và hiển thị tác phẩm vừa upload từ `location.state?.uploadedTrack`.
- [x] Kiểm tra build production `npm.cmd run build` tại `frontend/`.
- [x] Kiểm thử trình duyệt với backend & PostgreSQL local (`http://localhost:5173` proxy tới `127.0.0.1:3000`).

## Phát hiện và kết quả

- `frontend/` build với `vite build`: `PASS` (3.63s, `1634 modules`, không lỗi).
- Kiểm thử trình duyệt trên `http://localhost:5173` (tài khoản và dữ liệu thử đã dọn sạch khỏi DB sau khi chạy):
  - Phân quyền (`Guest` & `Listener`): Guest vào `/creator/upload` bị chuyển hướng về `/` và mở modal đăng nhập (`GET /api/auth/me` `401`); Listener (`listener_upload_test`) vào `/creator/upload` bị chuyển hướng về `/` và không mở được form upload.
  - Giao diện Creator Upload (`creator_upload_test`, kênh `Upload Test Channel`): tải danh sách thể loại từ `GET /api/genres`, hiển thị ảnh bìa mặc định `/uploads/images/default-cover.png`.
  - Kiểm tra file thật & metadata: từ chối `invalid-audio.txt` (sai định dạng `.mp3`), `oversized-audio.mp3` (vượt 30 MiB), `oversized-cover.png` (vượt 5 MiB); nhận `valid-audio.mp3` và `valid-cover.png` (preview blob URL và khôi phục ảnh mặc định khi bấm `Dùng ảnh mặc định`); chặn tiêu đề rỗng và thẻ HTML `<b>Bad Lyrics</b>` trong lời bài hát; chuyển đổi `Music` ↔ `Podcast` ẩn/hiện đúng trường `lyrics` và `description` (Show Notes).
  - Gửi `POST /api/tracks` bằng `FormData` + CSRF: nhận `503 SERVICE_UNAVAILABLE` (`Công cụ kiểm tra âm thanh tạm thời không khả dụng.`) do môi trường host hiện tại chưa cài `ffmpeg`/`ffprobe`, hiển thị banner lỗi và mở khóa lại nút gửi đúng quy định.
  - `SCR09_CreatorStudio.jsx` (`PB30`): tải `GET /api/tracks/my-uploads` (`200`), hiển thị `Seeded Studio Track` từ DB thật.
- Giới hạn môi trường: Do máy chạy kiểm thử chưa cài `ffmpeg`/`ffprobe`, luồng `POST /api/tracks` trả `503` thay vì `201 Created` ở bước xử lý audio trên backend; nhánh `201` + điều hướng mang theo `uploadedTrack` đã được nối mã nguồn trên `SCR08`/`SCR09` và cần chạy lại bước upload thành công trên môi trường có `ffmpeg`/`ffprobe`. [Bằng chứng](../project/status.md#frontend-creator-upload-2026-12-17).
