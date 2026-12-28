# Mở Soundwave bằng Docker Desktop

## Purpose and context

Mở web kiểm thử trên Windows bằng một lệnh. Giữ cách [chạy trực tiếp](../development/local-setup.md) và dữ liệu trên máy.

## Scope and dependencies

Dùng Node 24, PostgreSQL 18 theo ADR-0006, FFmpeg, Nginx và bộ media có sẵn. Chỉ phục vụ local, giữ nguyên hợp đồng API. Gmail chưa cấu hình.

## Progress

- [x] 26/12/2026 — Đối chiếu cổng, thư mục media, migration và lệnh seed.
- [x] 26/12/2026 20:32 — Tạo Compose và trình khởi động Windows.
- [x] 26/12/2026 20:35 — Chạy thử, tạo lại container, đối chiếu dữ liệu và cập nhật hướng dẫn.

## Milestones and concrete steps

1. Kiểm tra cấu hình bằng `docker compose config --quiet`. Build frontend và backend từ lockfile.
2. Chạy `docker compose up -d --build --wait`, kiểm tra sức khỏe ba dịch vụ và web ở cổng 5180.

## Validation and acceptance

Thử đăng nhập, tải danh sách, ảnh và một đoạn audio. Kiểm tra sau khi tạo lại container để phát hiện việc seed lặp.

## Recovery and compatibility

Dùng `docker compose down` để dừng và giữ volume. Không can thiệp PostgreSQL Windows.

## Surprises & Discoveries

Cổng 5173, 3000 và 5432 đang được bản chạy trực tiếp sử dụng.

## Decision Log

Chỉ mở cổng 5180 trên loopback. Dữ liệu thử trong Docker tách riêng. Thư mục nguồn media chỉ được đọc.

## Outcomes & Retrospective

Ngày 26/12/2026, Windows, Docker Desktop với Linux containers, Compose 5.1.4, PostgreSQL 18.7.

- `docker compose config --quiet` và build thành công. `docker compose ps` báo cả ba dịch vụ healthy. Lần đầu áp dụng hai migration, nạp 20 bài hát, 10 podcast, 20 lời bài hát và trích 26 ảnh bìa.
- Qua HTTP ở `http://localhost:5180`, trang chủ, đường dẫn trực tiếp `/genre/v-pop` và gói JavaScript trả 200. API có 7 thể loại. Cả 30 mục tải được ảnh và trả 206 với 64 byte đầu khi yêu cầu `Range: bytes=0-63`.
- Listener, Creator và Admin đăng nhập, đọc phiên, lấy CSRF và đăng xuất thành công.
- Sau `docker compose down` và `Start-Docker.cmd`, backend báo `No migrations to run!`, không chạy lại seed. Các kiểm tra HTTP trên vẫn đạt. Bản ghi nhạc đầu bảng giữ nguyên `createdAt` là `2026-12-01T13:34:18.671Z`.
- Phạm vi kiểm tra là khởi động và HTTP. Chưa chạy lại toàn bộ 49 ca kiểm thử hay gửi OTP qua Gmail.
