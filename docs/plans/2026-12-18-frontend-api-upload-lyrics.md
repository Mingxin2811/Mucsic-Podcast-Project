# Tích hợp dữ liệu thật Frontend, upload và hiển thị lyrics

## Mục tiêu và phạm vi

Thay dữ liệu mock/localStorage của frontend bằng API/DB thật cho các trang Khám phá, Tìm kiếm, Thể loại, Chi tiết tác phẩm, Playlist, Creator Studio, Creator Upload và Admin Portal; chỉ sửa frontend, không đổi hợp đồng backend. Hoàn thiện xử lý upload tác phẩm (gồm lỗi xác thực phía server trả trong `error.details.fields`) và hiển thị lyrics/show notes từ `GET /api/tracks/:id` (`API-07`) ở trang chi tiết và modal lời bài hát của trình phát.

Ngoài phạm vi/quyết định còn mở: không có API sự kiện (`TOUR_ITEMS` đã bỏ khỏi trang chủ), không có API favorites (tiếp tục lưu localStorage `soundwave_favorites`), không có API khôi phục tác phẩm đã gỡ cho Admin (`API-27` chỉ xóa mềm).

## Tiến độ

- [x] Bỏ `mockData.js`, các key localStorage dữ liệu giả và dữ liệu khởi tạo hardcode trong context.
- [x] Nối Trang chủ, Tìm kiếm, Thể loại, Chi tiết tác phẩm, Playlist với API thật (`API-05/06/07/13/17`).
- [x] Nối `AudioPlayerContext` với audio thật và `API-08`; `CuratedPanel` dùng trending thật; `AddToPlaylistModal` đọc thành viên playlist qua `API-17`.
- [x] Nối Creator Studio/Upload với `API-09/10/11/12`; Admin Portal với `API-24/25/26/27`.
- [x] Sửa SCR08 ánh xạ lỗi server từ `result.error?.details?.fields`; sửa hiển thị lyrics ở SCR04 và `LyricsModal` (tự tải TrackDetail, xử lý CRLF, trạng thái tải/lỗi/thử lại).
- [x] Build frontend production.
- [x] Kiểm thử trình duyệt với backend/DB dev: upload có lyrics, xem chi tiết, mở modal lyrics từ kết quả tìm kiếm, sửa lyrics, xóa mềm, kiểm duyệt Admin.
- [ ] Kiểm thử bổ sung các nhánh lỗi upload do server trả, ghi nhận lượt nghe sau 10 giây và thao tác ghi Playlist/Admin đầy đủ khi cần.

## Phát hiện và quyết định

- `TrackSummary` không có `lyrics`/`description`; vì vậy trình phát lấy `TrackDetail` (`API-07`) khi mở `LyricsModal` thay vì đọc trực tiếp từ object hàng đợi.
- FormData upload trên trình duyệt có thể gửi xuống `\r\n`; frontend chuẩn hóa CRLF về `\n` và tách đoạn theo dòng trống để lyrics nhiều đoạn hiển thị đúng.
- Backend trả lỗi `{ error: { code, message, details: { fields } } }`; SCR08 trước đây đọc `error.fields` nên không gắn lỗi vào trường tương ứng.
- `API-12` chỉ trả tác phẩm chưa gỡ; sau khi xóa mềm thành công, SCR09 đánh dấu `deleted_at` cục bộ để tab "Đã bị gỡ" hoạt động trong phiên.
- `API-26` (Admin) trả cả tác phẩm đã gỡ và thông tin tài khoản creator bị khóa; giao diện hiển thị trạng thái và ẩn/thay nút khôi phục vì API chưa hỗ trợ.

## Kiểm chứng và kết quả

- `frontend`: `npm.cmd run build` — `PASS` (Vite, 1.634 modules).
- Backend dev chạy với `soundwave_dev` và FFmpeg/FFprobe 9.1; trình duyệt automation kiểm tra:
  - Trang chủ, chi tiết tác phẩm, thể loại, playlist và modal thêm vào playlist hiển thị dữ liệu thật; không có lỗi console ngoài `401 /api/auth/me` mong đợi ở khách.
  - Upload MP3 thử nghiệm kèm lyrics nhiều đoạn thành công (`201`), chuyển sang Creator Studio; API-07 lưu lyrics; trang chi tiết hiển thị đúng 2 đoạn/4 dòng.
  - Mở "Lời bài hát" từ kết quả tìm kiếm (chỉ có TrackSummary) tải được TrackDetail và hiển thị lyrics trong modal.
  - Modal sửa tác phẩm tải sẵn lyrics; lưu PATCH cập nhật thành công và trang chi tiết phản ánh nội dung mới.
  - Xóa mềm tác phẩm thử hiển thị trạng thái "Đã bị gỡ"; `GET /api/tracks/47` trả `404`; Admin Portal lọc "Đã gỡ" thấy tác phẩm và không có nút khôi phục.
  - Tác phẩm thử `#47` đã được xóa mềm trong DB dev (bản ghi vẫn còn theo cơ chế soft delete).
- Chưa kiểm chứng trong phiên này: các nhánh lỗi upload do server trả, `POST /api/tracks/:id/play` sau 10 giây, tạo/xóa playlist và xác nhận gỡ tác phẩm ở Admin (chỉ mở/kiểm tra giao diện để tránh thay đổi dữ liệu mẫu).
