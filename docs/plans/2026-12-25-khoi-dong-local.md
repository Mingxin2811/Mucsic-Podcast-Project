# Chạy lại Soundwave trên máy đã cấu hình

Ngày 25/12/2026 · Windows · Node 24.16.0 · PostgreSQL 18.4 · FFmpeg và FFprobe 9.1

## Khởi động lại sau khi tắt máy

Kiểm tra dịch vụ PostgreSQL 18 đang chạy ở cổng 5432 và mở hai terminal PowerShell tại thư mục gốc dự án. Nếu ứng dụng đã chạy, mở thẳng [Soundwave](http://127.0.0.1:5173/). Không cần chạy seed mỗi lần khởi động.

Terminal thứ nhất chạy backend.

```powershell
Set-Location backend
node --env-file=.env src/server.js
```

Terminal thứ hai chạy frontend.

```powershell
Set-Location frontend
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Mở [http://127.0.0.1:5173/](http://127.0.0.1:5173/) để khớp APP_ORIGIN. Dùng Ctrl+C trong mỗi terminal để dừng các tiến trình đã mở bằng lệnh trên.

## Phạm vi và kết quả lần thiết lập

- Đã kiểm tra 30 MP3 bằng FFprobe, sinh Prisma Client và áp dụng hai migration vào hai DB mới. Theo lựa chọn của người dùng, dùng PostgreSQL hiện có, tài khoản kết nối riêng cho từng DB và chưa cấu hình Gmail SMTP.
- Đã nạp dữ liệu bằng `npm.cmd run seed` vào soundwave_dev sau khi kiểm tra DB trống. Có 8 tài khoản, 4 hồ sơ Creator, 7 thể loại, 30 tác phẩm, 5 playlist và 21 liên kết. soundwave_test chỉ có schema để chạy kiểm thử. Các tệp cấu hình backend/.env và backend/.env.test được Git bỏ qua.
- Kiểm tra qua Vite thành công lúc 21:22. Danh mục có 20 bài nhạc có lời và 10 podcast có ghi chú. Cả 30 yêu cầu Range lấy 64 byte đầu trả HTTP 206. Cả 30 URL ảnh trả dữ liệu ảnh theo HEAD, gồm 26 ảnh trích từ MP3 và 4 trường hợp dùng ảnh mặc định. Đăng nhập, lấy dữ liệu theo vai trò và đăng xuất thành công với Listener, Creator và Admin.
- So với [lần kiểm thử trước](2026-12-25-kiem-thu-main.md), dữ liệu trên máy đã đủ để chạy seed. Bản clone chỉ từ Git vẫn cần nhận riêng thư mục media theo DEC-020. Không seed lại trên DB có thay đổi cần giữ vì script có thể ghi lại tài khoản, metadata và danh sách phát mẫu.
- Dùng tài khoản demo có sẵn. Đăng ký và quên mật khẩu cần thiết lập hai biến Gmail trong backend/.env rồi khởi động lại backend theo [hướng dẫn local](../development/local-setup.md). Không đưa mật khẩu vào tài liệu hoặc Git.
