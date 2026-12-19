# Hoàn thiện quản lý Playlist cá nhân (SCR05 / UC07 / PB29 / PI12)

## Mục tiêu và phạm vi

Hoàn thiện `frontend/src/pages/SCR05_Playlists.jsx`, `frontend/src/contexts/MusicContext.jsx` và `frontend/src/api/services/playlists.js` để tích hợp đủ 8 API quản lý Playlist cá nhân (`API-15`–`API-21`, `API-38`) bằng dữ liệu thật qua cookie phiên và `X-CSRF-Token`. Chỉ sửa frontend; không đổi hợp đồng backend.

- Phân quyền & tài khoản: Guest truy cập `/playlists` bị chuyển hướng về `/` và mở modal đăng nhập; người đăng nhập (kể cả Admin) chỉ quản lý Playlist của chính mình; khi đổi tài khoản hoặc đăng xuất, `MusicContext` xóa `playlists` cũ trước khi tải mới và `SCR05_Playlists` reset toàn bộ state cục bộ.
- Đọc danh sách & chi tiết (`API-15`, `API-17`): tải thật không phân trang, hiển thị `trackCount`, ảnh mặc định `/uploads/images/default-playlist.png` (có fallback `onError`), sắp xếp `tracks` theo `sortOrder`, dùng `AbortController` hủy request cũ.
- Tạo, sửa, xóa Playlist (`API-16`, `API-18`, `API-19`): kiểm tra `title` 1–100 ký tự và `description` tối đa 5.000 ký tự sau `trim` (rỗng gửi `null`); có modal chỉnh sửa `PATCH /api/playlists/:id` và modal xác nhận xóa `DELETE /api/playlists/:id` xử lý `204` không body, làm mới danh sách và chọn playlist kế tiếp.
- Thêm/gỡ tác phẩm (`API-20`, `API-21`): thêm bằng `trackId` thật qua `AddToPlaylistModal` (`201`/`200`), gỡ liên kết (`204`, kể cả gỡ lặp) và đồng bộ lại chi tiết + `trackCount` từ backend thay vì tự trừ cứng ở client; chống gửi trùng khi đang xử lý.
- Sắp xếp thứ tự (`API-38`) & phát nhạc: gửi `{ trackIds }` gồm toàn bộ ID đang hiển thị theo thứ tự mới qua `PATCH /api/playlists/:id/order`; xử lý `409 CONFLICT` bằng tải lại chi tiết/danh sách và thông báo, không ghi đè dữ liệu cũ; phát nhạc qua Player bằng `id` và `audioUrl` thật.

## Tiến độ

- [x] Đối chiếu `UC07`, 8 API Playlists (`API-15`–`API-21`, `API-38`) và mã nguồn hiện có (`playlists.js`, `MusicContext.jsx`, `SCR05_Playlists.jsx`, `AddToPlaylistModal.jsx`).
- [x] Cập nhật `playlists.js` (thêm `reorderPlaylistTracks`, `AbortSignal` cho `fetchPlaylists`/`fetchPlaylistDetail`, chuẩn hóa payload `updatePlaylist`).
- [x] Cập nhật `MusicContext.jsx` (reset `playlists` khi đổi tài khoản, bổ sung `updatePlaylist` và `playlistVersion`, đồng bộ lại danh sách từ backend sau add/remove/delete).
- [x] Hoàn thiện `SCR05_Playlists.jsx` (modal tạo/sửa/xác nhận xóa, nút sắp xếp lên/xuống `API-38` với xử lý `409`, gỡ tác phẩm đồng bộ backend, phát nhạc thật, xử lý `401`/`403`/`404`/`409`/`503`/mạng và reset state khi đổi tài khoản).
- [x] Build frontend production (`npm.cmd run build`) — `PASS`.
- [x] Kiểm thử trình duyệt các luồng CRUD, thêm/gỡ, sắp xếp, reload, phát audio và Guest redirect; lưu minh chứng và review PI12.

## Kiểm chứng và kết quả

- `frontend`: `npm.cmd run build` — `PASS` (1.634 modules, `2.33s`).
- Trình duyệt (`http://localhost:5173` kết nối backend `127.0.0.1:3000`, tài khoản `ngquanghai97@gmail.com`):
  - **Guest truy cập `/playlists`**: chuyển hướng về `/` và mở modal đăng nhập (`GET /api/auth/me` trả `401`) — `PASS`.
  - **Tạo Playlist (`API-16`)**: chặn tên rỗng/chỉ khoảng trắng; tạo `"Playlist Test PI12"` với mô tả `"   "` gửi `description: null`, trả `201 Created`, tự chọn playlist mới với ảnh mặc định và `0 tác phẩm` — `PASS`.
  - **Sửa Playlist (`API-18`)**: đổi tên thành `"Playlist Test PI12 Updated"` và mô tả `"Mô tả đã cập nhật"`, `PATCH /api/playlists/13` trả `200 OK`, cập nhật ngay trên UI — `PASS`.
  - **Thêm & gỡ lặp qua `[+]` (`API-20`, `API-21`)**: thêm `"Túy Âm"` (`id=16`) và `"Chạy Ngay Đi"` (`id=31`) trả `201`; toggle gỡ/thêm lại `"Túy Âm"` hoạt động không trùng; `/playlists` hiển thị `trackCount = 2` đúng thứ tự — `PASS`.
  - **Sắp xếp thứ tự (`API-38`) & reload**: bấm `↑` đưa `"Chạy Ngay Đi"` lên đầu gửi `PATCH /api/playlists/13/order` `{ trackIds: [31, 16] }` (`200 OK`); reload trang `/playlists` vẫn giữ nguyên `[31, 16]` — `PASS`.
  - **Phát Playlist qua Player**: bấm `"Phát tất cả"` phát `"Chạy Ngay Đi"` (`GET /api/tracks/31/audio` trả `206 Partial Content`) — `PASS`.
  - **Gỡ tác phẩm (`API-21`) & đồng bộ**: gỡ `"Chạy Ngay Đi"` trả `204`, tải lại chi tiết trả `trackCount=1`, UI cập nhật còn 1 tác phẩm (`"Túy Âm"`) — `PASS`.
  - **Xóa Playlist (`API-19`)**: xác nhận qua modal xóa trả `204 No Content`, danh sách làm mới về trạng thái trống, dữ liệu test đã dọn sạch — `PASS`.
  - **Giới hạn chưa chạy trong phiên này**: `409 CONFLICT` khi reorder đồng thời, `403`/`503`, kiểm tra chéo tài khoản (`404` sở hữu / đổi tài khoản trực tiếp trên UI) và ẩn/hiện track trong playlist chưa được kích hoạt trong phiên browser 1 tài khoản này (đã được xử lý ở code và giữ `NOT_RUN` trong bảng hiện trạng).

## Review PI12

- Chỉ sửa 3 file frontend (`playlists.js`, `MusicContext.jsx`, `SCR05_Playlists.jsx`) và tài liệu kế hoạch/hiện trạng; không sửa backend hay hợp đồng API.
- Cả 8 API Playlist (`API-15`–`API-21`, `API-38`) đã nối thật qua `authorizedFetch` (cookie phiên + `X-CSRF-Token`), không dùng `localStorage` làm nguồn dữ liệu Playlist và không tự trừ cứng `trackCount` khi gỡ lặp `204`.
- Đã kiểm chứng thực tế trên trình duyệt luồng Guest, CRUD Playlist, thêm/gỡ tác phẩm, sắp xếp thứ tự + reload, phát audio thật (`206`) và dọn sạch playlist thử; các nhánh lỗi đồng thời/chéo tài khoản (`409`, `403`, `503`, đổi tài khoản, track ẩn) được ghi rõ giới hạn kiểm chứng.
