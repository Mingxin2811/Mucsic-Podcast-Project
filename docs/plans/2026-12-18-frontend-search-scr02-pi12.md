# Hoàn thiện tìm kiếm nội dung (SCR02 / UC04 / PI12)

## Mục tiêu và phạm vi

Nối `frontend/src/pages/SCR02_Search.jsx` với `GET /api/tracks` (`API-05`) và danh sách genre (`API-13`), thay kết quả mock bằng `TrackSummary` thật. Chỉ sửa frontend; không đổi hợp đồng backend. Tuân thủ giới hạn keyword 100 điểm mã Unicode/10 từ, query URL mã hóa bằng `URLSearchParams`, sort/type/genre và pagination theo API-05. Kết quả phát bằng `id`/`audioUrl` của backend.

## Tiến độ

- [x] Đối chiếu UC04, BR-009, API-05/13 và frontend hiện có.
- [x] Thêm query builder/fetch API-05; thay lọc mock bằng tải API, trạng thái tải/rỗng/lỗi/thử lại, debounce, hủy request cũ, validation và phân trang.
- [x] Build frontend production.
- [ ] Kiểm thử trình duyệt với backend và DB local; lưu minh chứng và hoàn tất review PI12.

## Phát hiện và quyết định

- Backend xác nhận bỏ dấu/không phân biệt hoa thường, khớp mọi từ không cần thứ tự, escape `%`, `_`, `\`; frontend chỉ gửi từ khóa, không mô phỏng quy tắc match.
- API-05 chỉ hỗ trợ sort `newest`/`trending`; tùy chọn thời lượng dài nhất của mock đã bỏ để khớp hợp đồng.
- PB20/PB25/PB50 không có trong tài liệu dự án hiện hành. Hành vi chọn kết quả được triển khai theo acceptance: phát ngay trong player bằng summary/API audio URL thật; ID thật giữ trong track.

## Kiểm chứng và kết quả

- `frontend`: `npm.cmd run build` — PASS.
- Browser integration: BLOCKED ở lần chạy đầu do backend/DB local không kết nối. Cập nhật cùng ngày: backend/DB dev (`soundwave_dev`) đã khả dụng trở lại; phiên kiểm thử tích hợp sau xác nhận tìm theo từ khóa tiếng Việt có dấu trả kết quả thật, hiển thị `TrackSummary` và phát được bằng audio URL backend; chưa kiểm chứng đầy đủ các nhánh validation, nhiều từ, ký tự đặc biệt, phân trang và nội dung bị gỡ trong trình duyệt.

## Review PI12

Review tĩnh diff: không sửa backend; không còn lọc kết quả SCR02 từ `MusicContext`; query/API response/error/loading/pagination được xử lý tại SCR02; request bị hủy hoặc response cũ bị bỏ qua khi điều kiện đổi; `TrackSummary.audioUrl` được chuyển qua `normalizeApiTrack` cho player. Đã kiểm chứng một phần luồng tìm kiếm/phát trên trình duyệt với backend/DB local; nghiệm thu browser đầy đủ (các nhánh biên) vẫn cần chạy tiếp.
