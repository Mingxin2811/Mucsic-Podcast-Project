# Môi trường local trên Windows/PowerShell

## Docker

1. Cài Docker Desktop (Linux containers). Đặt 30 MP3 trong `database/seed_media/audio/` và 20 file lời trong `database/seed_media/lyrics/` theo tên của bộ mẫu được chia sẻ riêng.
2. Nhấp đúp [Start-Docker.cmd](../../Start-Docker.cmd) ở thư mục gốc. File này mở Docker Desktop khi cần, chạy `docker compose up -d --build --wait` và mở [Soundwave](http://localhost:5180/). Lần đầu cần mạng để tải các gói.
3. Đăng nhập bằng tài khoản demo, ví dụ `tam.nguyen@soundwave.vn`. Xem `DEMO_PASSWORD` trong [seed.js](../../backend/prisma/seed.js). Gmail OTP chưa bật.

Compose chạy PostgreSQL 18, API và web. Nó tự tạo khóa, chạy migration và nạp bộ mẫu lần đầu. Thư mục nguồn chỉ được đọc. Database, khóa và file tải lên nằm trong volume riêng, độc lập với PostgreSQL Windows và `backend/.env`.

Dừng bằng `docker compose down` tại thư mục gốc. Tránh thêm `-v` vì sẽ xóa cả dữ liệu Docker. Nếu khởi động lỗi, xem `docker compose logs --tail 30 backend`, bổ sung file thiếu rồi chạy lại.

## Chạy trực tiếp trên Windows

Bootstrap gồm manifest/lockfile, cấu hình local, entrypoint HTTP và migration đầu tiên. Baseline Node.js 24.22.3 LTS/PostgreSQL 18.7 theo ADR-0006. Lần kiểm tra trên máy dùng Node.js 24.14.1/npm 11.11.0/PostgreSQL 18.4. [Manifest](../../backend/package.json), [lockfile](../../backend/package-lock.json), [kết quả kiểm chứng](../project/status.md#backend-bootstrap-run-2026-11-18).

## Kiểm kê chỉ đọc

```powershell
git status --short
Get-ChildItem backend -Recurse -Force
Get-Content -Encoding UTF8 database/schema.sql
Get-Content -Encoding UTF8 database/seed_data.sql
```

## Bộ công cụ đích

| Phần | Đã chọn | Còn thiếu |
| --- | --- | --- |
| Runtime | Node.js 24.22.3 LTS, Express 5, JavaScript ESM và npm | Chạy `npm ci` để cài phiên bản đã khóa tại `backend/`. |
| Validation và auth | Zod, jose/HS256 và scrypt bất đồng bộ của Node. Hash, thủ tục thay khóa JWT local và ký cookie Guest đã chốt theo DEC-014. | Các nhánh HTTP đã xác nhận tại [quy ước API](../api/README.md). [Xác thực](../architecture/security-and-media.md). |
| DB và migration | Baseline PostgreSQL 18.7, Prisma 7.10.1 trên `pg.Pool`, `node-pg-migrate` | Một pool cho backend, tối đa 5 kết nối và 3 giây chờ kết nối. Auth dùng Prisma và SQL tham số hóa. [Schema chín bảng](../architecture/data-model.md#target-model), [DEC-024](../decisions/open-decisions.md#dec-024). |
| Test và lint | `node:test`, HTTP `fetch`, DB thử riêng và ESLint | Test bootstrap dùng fixture rollback. Test Auth giả lập SMTP. |
| Email | Gmail SMTP qua Nodemailer 10.6.2 cho OTP đăng ký | Demo cần tài khoản Gmail có Xác minh 2 bước và Mật khẩu ứng dụng. |
| Media | Filesystem của máy chạy backend. Đã cài Multer 2.5.0, Sharp 0.35.5 và kiểm chứng với FFmpeg/ffprobe 9.1 (`Gyan.FFmpeg`) trên Windows/PowerShell. | `MEDIA_ROOT`, `FFMPEG_PATH`, `FFPROBE_PATH` tùy chọn trong `.env`. [Giới hạn xử lý](../architecture/security-and-media.md#upload-kiem-tra-file-va-duration). |

## Biến môi trường

Tạo `.env` từ [`.env.example`](../../backend/.env.example) trong `backend/` khi chưa có file cấu hình. Điền URL của PostgreSQL 18 dành riêng cho Soundwave. Với test, đặt `TEST_DATABASE_URL` trong `.env.test` hoặc truyền qua môi trường đến một DB thử riêng. Backend dùng `APP_ORIGIN` ở dạng origin HTTP(S) chính tắc, ví dụ `http://127.0.0.1:3000` khi gọi trực tiếp hoặc `http://localhost:5173` (trùng đúng URL mở trên trình duyệt) khi chạy qua proxy `/api` của [Vite](../../frontend/vite.config.js).

Để gọi API đăng ký và gửi lại, đặt `OTP_HMAC_SECRET_BASE64URL`, `GMAIL_SMTP_USER` và `GMAIL_SMTP_APP_PASSWORD`. Xác minh email bằng mã đã cấp chỉ cần khóa HMAC. Thiếu cấu hình cần cho một API OTP thì API đó trả `503`. Có thể khởi động HTTP bootstrap để kiểm tra kết nối DB với ba biến này để trống. Bộ test cung cấp biến giả lập riêng.

| Biến | Vai trò |
| --- | --- |
| `HOST`, `PORT` | Local mặc định bind `127.0.0.1:3000`; Express tắt `trust proxy`. |
| `APP_ORIGIN` | Origin trình duyệt truy cập. Khi có proxy `/api`, dùng origin frontend từ góc nhìn trình duyệt. |
| `DATABASE_URL` | URL PostgreSQL cho backend và migration thông thường. |
| `TEST_DATABASE_URL` | URL DB riêng cho test, bắt buộc khi chạy test tích hợp. |
| `JWT_ISSUER`, `JWT_AUDIENCE` | Giá trị đã chọn là `soundwave-api` và `soundwave-web`. |
| `JWT_SECRET_BASE64URL`, `OTP_HMAC_SECRET_BASE64URL`, `GUEST_COOKIE_SECRET_BASE64URL` | Mỗi biến mã hóa 32 byte ngẫu nhiên dạng `base64url`. Dùng khóa riêng theo mục đích (JWT phiên, OTP HMAC, cookie Guest `soundwave_guest`) và theo môi trường. Thiếu `GUEST_COOKIE_SECRET_BASE64URL` chỉ khiến nhánh Guest của `API-08` trả `503`. |
| `GMAIL_SMTP_USER`, `GMAIL_SMTP_APP_PASSWORD` | Địa chỉ Gmail gửi và Mật khẩu ứng dụng do Google cấp. Backend bỏ khoảng trắng trong Mật khẩu ứng dụng. |
| `MEDIA_ROOT`, `FFMPEG_PATH`, `FFPROBE_PATH` | Tùy chọn. Đường dẫn thư mục lưu media (mặc định `backend/uploads`) và binary `ffmpeg`/`ffprobe` (mặc định đọc từ `PATH`). |

## Lệnh tại `backend/`

Trong PowerShell trên Windows, dùng `npm.cmd` khi execution policy chặn `npm.ps1`. Ví dụ, `npm.cmd run prisma:generate` chạy script sinh Prisma Client.

| Lệnh | Hành vi |
| --- | --- |
| `npm run dev` | Đọc `.env` và chạy Node watch. Kiểm tra kết nối DB trước khi lắng nghe HTTP. |
| `npm start` | Chạy backend với biến môi trường cấp cho process. |
| `npm run migrate` | Đọc `.env` nếu có, lấy `DATABASE_URL` rồi chạy các migration còn thiếu trong transaction với khóa migration. Chạy riêng trước khi khởi động app. |
| `npm run prisma:generate` | Sinh Prisma Client từ schema đã commit, chạy được khi chưa cấu hình `DATABASE_URL`. Chạy sau khi cài package và sau khi cập nhật schema Prisma. |
| `npm test` | Đọc `.env.test` nếu có, yêu cầu `TEST_DATABASE_URL`, áp migration lên DB thử rồi chạy `node:test` và HTTP `fetch`. Chạy tuần tự. Fixture schema rollback, fixture HTTP dọn theo email thử. |
| `npm run lint` | Chạy ESLint trên mã backend. |

Sau khi chuẩn bị DB local và `.env`, chạy `npm.cmd ci`, `npm.cmd run prisma:generate`, `npm.cmd run migrate` rồi `npm.cmd run dev`. Khi chỉ chạy kiểm thử, sinh client trước `npm.cmd test`. Thư mục `generated/prisma/` được Git bỏ qua, Node.js 24 nạp client TypeScript sinh ra từ mã JavaScript ESM. Đường dẫn `/` trả HTTP 404. Khi `DATABASE_URL` cũng có mặt, test từ chối URL thử trùng host, port và tên DB. Dùng DB thử riêng cho mỗi lần chạy đồng thời ở các tiến trình khác nhau. [Kiểm thử bootstrap](../../backend/test/bootstrap.test.js), [kiểm thử OTP](../../backend/test/registration.test.js).

Khi đổi schema, viết và chạy migration trên DB đã chuẩn bị. Đặt `DATABASE_URL` của DB này trong PowerShell rồi chạy `.\node_modules\.bin\prisma.cmd db pull --print` tại `backend/` để xem ánh xạ. Cập nhật `schema.prisma` sau khi đối chiếu tên và ràng buộc, rồi sinh lại client. [Ánh xạ và ràng buộc](../architecture/data-model.md#prisma-schema-mapping).

## Demo local và dữ liệu bền vững

Demo dùng HTTP loopback. Khi có frontend dev proxy, cấu hình `APP_ORIGIN` theo origin mà trình duyệt truy cập. Khi gọi request ghi trực tiếp từ công cụ test, gửi header `Origin` khớp chính xác giá trị đó. Gửi OTP thật từ máy local cần Internet và kết nối TLS tới `smtp.gmail.com:465`. Bật Xác minh 2 bước trên Gmail gửi, [tạo Mật khẩu ứng dụng](https://support.google.com/accounts/answer/185833?hl=vi), điền hai biến Gmail trong `.env` rồi khởi động lại backend. Gmail này là địa chỉ gửi. API gửi OTP đến email mà người dùng nhập khi đăng ký. Kiểm thử tích hợp dùng SMTP giả lập. Triển khai online, backup/restore và hạn mức OTP theo IP thuộc hướng mở rộng. [ADR-0010](../decisions/adr-0010-local-runtime-scope.md).

Audio và ảnh lưu trên filesystem của máy chạy backend, bền qua restart, vùng tạm và chính thức cùng filesystem. Audio phục vụ qua API-28/29. [Vòng đời file](../architecture/security-and-media.md#file-lifecycle) sở hữu commit, đối chiếu và dọn lỗi. Phiên DB còn hạn tồn tại qua restart; cooldown lượt nghe giữ bảy ngày.

## SQL và thứ tự triển khai

`node-pg-migrate` áp [migration khởi tạo chín bảng](../../backend/migrations/20261120000000000_create-initial-schema.js) rồi áp [migration OTP nullable](../../backend/migrations/20261130000000000_otp-request-ip-nullable.js). DB đã áp baseline chín bảng chỉ nhận migration mới. Nếu đã có DB dùng migration bootstrap ba bảng, giữ DB đó và trỏ `DATABASE_URL` hoặc `TEST_DATABASE_URL` sang một DB trống riêng cho baseline mới. Seed demo chạy riêng. SQL cũ có `DROP TABLE ... CASCADE` và `TRUNCATE ... RESTART IDENTITY CASCADE`. [ADR-0007](../decisions/adr-0007-single-initial-database-migration.md), [schema khởi tạo](../architecture/data-model.md#target-model).

Migration để `otp_challenges.request_ip` nhận `NULL` và trọn bộ **39/39 API** backend (10 API Auth, 2 API quản trị tài khoản, 5 API Creator, 14 API module Tracks kèm job dọn media/cooldown và 8 API module Playlists) đã triển khai và kiểm chứng trên PostgreSQL thử riêng. Quy trình đo local và bộ demo còn DEC-015/020. [Thay đổi schema](../architecture/data-model.md#reset-request-ip-storage), [hiện trạng](../project/status.md#playlists-order-2026-12-17).
