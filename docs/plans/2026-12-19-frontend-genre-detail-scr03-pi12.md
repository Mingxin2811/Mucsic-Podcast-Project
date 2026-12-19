# Hoàn thiện trang chi tiết thể loại (SCR03 / UC04 / PI12)

## Mục tiêu và phạm vi

Nối `frontend/src/pages/SCR03_GenreDetail.jsx` với `GET /api/genres/:slug` (`API-14`) qua `fetchGenreDetail` trong `frontend/src/api/services/tracks.js` (bổ sung `signal` để hủy request cũ khi đổi slug/page/sort). Chỉ sửa frontend; không đổi hợp đồng backend hoặc tài liệu API.

- Điều hướng và truy cập trực tiếp/tải lại theo URL `/genre/:slug`, hiển thị `data.genre` (`name`, `description` có xử lý `null`).
- Hiển thị `data.tracks` qua `normalizeApiTrack` (cover kèm fallback mặc định, tiêu đề, nghệ sĩ/kênh, loại tác phẩm `Bài hát`/`Podcast`, lượt nghe, thời lượng); phân trang theo `pagination` ngoài `data`; hỗ trợ sort `newest` (`Mới nhất`) và `trending` (`Thịnh hành`). Chỉ gửi `page`, `limit`, `sort`; không gửi `keyword` hoặc `type`.
- Xử lý loading, thể loại rỗng (`0` tác phẩm), slug sai định dạng (`400`), không tồn tại (`404`), lỗi dịch vụ/kết nối kèm nút `Thử lại`.
- Phát tác phẩm ngay trong Player (`playTrack`/`togglePlay`) hoặc mở trang chi tiết `/track/:id` bằng `id` và `audioUrl` thật; điều hướng qua các thể loại khác từ danh sách `genres` (`API-13`).

## Tiến độ

- [x] Đối chiếu `UC04`, `API-14`, `frontend/src/api/services/tracks.js` và `SCR03_GenreDetail.jsx`.
- [x] Bổ sung `AbortSignal` cho `fetchGenreDetail` và chuyển `SCR03_GenreDetail.jsx` sang `GET /api/genres/:slug` với sort `newest`/`trending`, phân trang theo `pagination` ngoài `data`, xử lý `400`/`404`/lỗi dịch vụ/rỗng/loading.
- [x] Sửa bố cục cột danh sách tác phẩm để badge loại tác phẩm không chồng lấn với lượt nghe ở viewport `1280x800`.
- [x] Build frontend production (`npm.cmd run build`) — `PASS`.
- [x] Kiểm thử trình duyệt trên `http://localhost:5173` với backend `127.0.0.1:3000` và DB local; lưu minh chứng và review PI12.

## Kiểm chứng và kết quả

- `frontend`: `npm.cmd run build` — `PASS` (1.634 modules, `2.48s` sau lần sửa cuối).
- Trình duyệt (`http://localhost:5173` proxy `/api` tới `127.0.0.1:3000`):
  - Điều hướng từ Trang chủ (`/`) sang `/genre/v-pop`, reload trực tiếp URL `/genre/v-pop`: `GET /api/genres/v-pop?page=1&limit=10&sort=newest` trả `200 OK` (chỉ có `page`, `limit`, `sort`; không có `keyword`/`type`); hiển thị đúng tên `V-Pop`, mô tả và 6 tác phẩm thật (`PASS`).
  - Đổi sắp xếp `Thịnh hành` (`sort=trending`) và `Mới nhất` (`sort=newest`): cập nhật đúng thứ tự theo `playCount` giảm dần / mới nhất (`PASS`).
  - Chuyển qua 6 thể loại còn lại (`pop-ballad`, `indie-acoustic`, `rap-hip-hop`, `talkshow-tam-su`, `cong-nghe-khoi-nghiep`, `ke-chuyen-dem-khuya`): hiển thị đúng `Bài hát` / `Podcast` (`PASS`). Do dữ liệu DB hiện tại mỗi thể loại có 3–6 tác phẩm (`0 < total <= 10`), nhánh UI phân trang (`page=2`), danh sách rỗng (`0` tác phẩm), `description: null` và lỗi dịch vụ (`500`/`503`) chưa được kích hoạt trong phiên chạy thật này.
  - Slug sai định dạng `/genre/INVALID_SLUG!`: API trả `400`, hiển thị `"Đường dẫn thể loại không hợp lệ"` và nút `"Quay lại Trang chủ"` (`PASS`).
  - Slug không tồn tại `/genre/non-existent-genre-999`: API trả `404`, hiển thị `"Không tìm thấy thể loại"` và nút `"Quay lại Trang chủ"` (`PASS`).
  - Phát tác phẩm `Túy Âm` (`id: 16`): `GET /api/tracks/16/audio` trả `206 Partial Content`, Player phát đúng; bấm tiêu đề chuyển sang `/track/16` (`GET /api/tracks/16` `200 OK`) (`PASS`).
  - Kiểm tra lại `/genre/v-pop` ở `1280x800` sau khi sửa lưới cột: badge `Bài hát` và cột lượt nghe tách biệt rõ ràng, không chồng lấn (`PASS`).

## Review PI12

- Chỉ sửa 2 file frontend (`frontend/src/api/services/tracks.js`, `frontend/src/pages/SCR03_GenreDetail.jsx`) và tài liệu kế hoạch/hiện trạng; không sửa backend hay hợp đồng API.
- `SCR03_GenreDetail` không còn phụ thuộc `MusicContext.genres` để tải trang chi tiết và không còn gọi `GET /api/tracks` kèm `type`; mọi tải dữ liệu đi qua `GET /api/genres/:slug` với `page`, `limit`, `sort` và `AbortController`.
- Trạng thái `400`, `404`, lỗi mạng/dịch vụ, `description: null`, loading và danh sách rỗng được xử lý tường minh; không dùng dữ liệu giả.
- Đã kiểm chứng thực tế trên trình duyệt các luồng chính, sort, lỗi `400`/`404`, phát audio thật (`206`) và điều hướng chi tiết tác phẩm; các nhánh biên phụ thuộc dữ liệu (`total > 10`, `total === 0`, `description === null`, lỗi `500`/`503`) được giữ ghi nhận rõ giới hạn thay vì suy diễn `PASS`.
