# Kiểm thử sơ bộ Soundwave trên main · 25/12/2026

## Phạm vi và kế hoạch

Đối chiếu UC01–12 và mục 1.4 của [Tentitive Plan](../../document/Tentitive_Plan.docx), §6.2–6.3 của [mẫu báo cáo](../../document/Mau%20Cuon%20Bao%20Cao%20Do%20An%20Mon%20Hoc.docx) và Sheet1 của [thiết kế API](../../document/Thiết%20kế%20API%20Music%20%26%20Podcast.xlsx) với [ca nghiệm thu backend](../testing/acceptance.md). Mã TC01–05 trong bảng 6.1 của mẫu khác TC-01–21 của backend.

1. Xác nhận HEAD khớp origin/main, giữ tài liệu cá nhân. Build frontend, lint và chạy test backend trên DB riêng.
2. Chạy thử seed, đăng nhập theo vai trò và kiểm tra thao tác UI, dữ liệu lưu cùng HTTP. Dùng SMTP giả và media tự tạo trong thư mục tạm.
3. Tách lỗi tái hiện được khỏi khác biệt đặc tả, ghi cách sửa và phạm vi chưa kiểm chứng. Giữ nguyên mã nguồn sản phẩm và các quyết định hiện có.

## Kết luận và tiến độ

**Chưa sẵn sàng để demo từ một bản clone sạch.** Backend qua kiểm thử tự động. Bốn trong năm ca ở Bảng 6.1 đạt trong phạm vi desktop. TC01 đăng nhập được nhưng điều kiện lưu JWT trong mẫu đã khác kiến trúc. Cần ưu tiên dữ liệu demo, cách đếm lượt nghe và bố cục màn hình nhỏ.

- 16:17–16:20 (UTC+7) — Xác minh `main` và `origin/main` cùng trỏ đến `23ca32a79d3c0e2a20e4899edd7d0794fb62f34e`. Ba file Word/Excel được đổi thư mục trên Git với nội dung không đổi. Bảo toàn bản SRS cá nhân theo SHA-256 và bốn file Word chưa được Git quản lý.
- Cài từ lockfile bằng `npm.cmd ci`. Frontend `npm.cmd run build` thành công với Vite 6.4.6, 1.638 module. JS chính 527,33 kB (gzip 134,72 kB), vượt mốc cảnh báo 500 kB. Có thể tách Admin và Studio bằng lazy import sau khi sửa lỗi chính.
- Backend `npm.cmd run lint`, `npm.cmd run prisma:generate`, `npm.cmd run migrate` thành công. `npm.cmd test` đạt **84/84**, 0 lỗi, 0 bỏ qua trong 133,63 giây. [Danh sách kết quả](./qa-23ca32a/backend.txt) có tên và thời gian từng bài. Các bài mô phỏng mất DB và lỗi gửi mail có chủ đích.
- Chạy Chrome headless 159 trên Windows, Node 24.16.0, PostgreSQL 18.4 riêng trên loopback, hai DB swtest và swui. Backend và Vite dùng mã main. Đóng vai Guest, Listener, Creator, Admin. SMTP giả lập, dùng MP3 im lặng 48 giây để kiểm tra giải mã, thời gian và thao tác. Chưa đánh giá chất lượng nghe bằng tai hay Gmail thật.

## Kết quả Bảng 6.1

| Ca | Đánh giá | Bằng chứng lần chạy này |
|---|---|---|
| TC01 đăng nhập | Khác đặc tả | Ba vai trò đăng nhập HTTP 200 từ trang chủ, có cookie HttpOnly `soundwave_session`. Không thấy JWT trong localStorage. Listener đăng xuất 204, nút đăng nhập hiện lại. Chưa kiểm chuyển hướng từ mọi trang. |
| TC02 phát và tua | Đạt trên desktop | MP3 tiến tới 1,8 giây, Pause giữ thời gian, seek cuối và đầu bài, Next sang ID 3 và Prev về ID 1. Âm lượng đổi từ 0,80 xuống 0,79. Xem riêng lỗi mobile và lượt nghe. |
| TC03 tải nhạc và podcast | Đạt | Creator tải hai bài và một podcast qua form với MP3 769.088 byte và PNG. Ba POST 201, Studio và danh mục có dữ liệu. Sau chín upload kiểm tra xếp hạng có 12 tệp audio và 12 hàng DB. Hai bài có lyrics, podcast có mô tả. |
| TC04 playlist | Đạt | Listener tạo danh sách 201, thêm 201, tải lại thấy một mục, gỡ 204 và thấy danh sách rỗng. Bộ test backend còn kiểm tra cập nhật, xóa, trùng, thứ tự và quyền sở hữu. |
| TC05 Admin xóa mềm | Đạt | Gỡ QA Rank 2 bằng UI, DELETE 204. ID 5 còn trong DB với deleted_at khác NULL. Tìm kiếm không còn kết quả, Trending loại bỏ bài. Chi tiết và audio đều trả 404. |

## Kiểm tra bổ sung theo Tentitive Plan

| UC | Phạm vi xác minh | Kết quả |
|---|---|---|
| 01–02 | UI đăng ký Listener 201 và xác minh OTP 200, hồ sơ, đăng nhập và đăng xuất. API kiểm tra trùng email, OTP hết hạn, khôi phục và đổi mật khẩu, avatar, thu hồi phiên | Đạt các bước đã chạy. Đăng ký Creator và xác thực khác hồ sơ cũ. |
| 03–04 | API kiểm tra sort, lọc, tìm tiếng Việt không dấu, phân trang, thể loại. UI tìm QA Beta được đúng một kết quả, vào V-Pop thấy hai bài trước khi nạp thêm | Đạt một phần. Xem lỗi xếp hạng và điều hướng Podcast. |
| 05–06 | Ngoài TC02, mở lyrics và đọc được dòng thứ hai, Repeat về 0,9 giây cùng bài, bật Shuffle và Next đổi bài. Podcast tua từ 0,4 lên 15,4 rồi về 0,4 giây. Thử 1×, 1,25× và 1,5×. Nhấn mốc 00:12 tới 12,4 giây, chuyển sang tìm kiếm vẫn phát | Đạt một phần. Chưa kiểm phân phối Shuffle. Không yêu cầu lyrics chạy theo lời trong kế hoạch gốc. |
| 07–09 | TC03–04, sửa tiêu đề trong Studio bằng PATCH 200 và tải lại vẫn đúng. Test API kiểm tra chủ sở hữu, upload sai định dạng, xử lý ảnh, Range, dọn file và phục hồi khi ghi lỗi | Đạt trong phạm vi đã chạy. Seed demo lỗi riêng. |
| 10–12 | Listener mở trực tiếp /admin, /creator/upload, /creator/studio đều về trang chủ. Admin khóa rồi mở user 7 với hai PATCH 200. Duyệt hồ sơ 3 trả 200, danh sách chờ về 0. Test API kiểm tra từ chối, nộp lại, cấp quyền tức thì và kiểm soát truy cập | Đạt các luồng đã chạy. Không coi mọi thao tác UI là đã kiểm thử toàn bộ. |

## Lỗi tái hiện và đề xuất sửa

| Ưu tiên | Cách tái hiện và kết quả | Cách sửa và điều kiện kiểm tra lại |
|---|---|---|
| Cao · dữ liệu demo | Chạy `npm.cmd run seed` sau migrate trên DB trắng. ENOENT tại [seed.js dòng 754](../../backend/prisma/seed.js#L754) vì thiếu `database/seed_media/audio/túy âm.mp3`. Người dùng và 7 thể loại đã được ghi, 0 track. | Kiểm tra đủ manifest và khả năng đọc file trước lần ghi đầu. Cung cấp bộ mẫu được phép sử dụng hoặc chế độ sinh MP3 thử. Dùng transaction cho dữ liệu liên quan. Kiểm tra chạy hai lần vẫn đủ 20 nhạc, 10 podcast, playlist đúng và không nhân đôi. DEC-020 còn mở. |
| Cao · lượt nghe | Mở phiên Guest mới, phát ID 1, tạm dừng ở 0,8 giây, nhấn End trên seekbar. Audio vẫn dừng ở giây 48 nhưng API trả `counted: true`, playCount từ 1 lên 2. [AudioPlayerContext](../../frontend/src/contexts/AudioPlayerContext.jsx#L73) kiểm vị trí phát và gửi cố định 10 giây. | Cộng thời gian phát thực giữa các sự kiện playing, pause, seeking, waiting và ended. Bỏ qua bước nhảy do tua, đặt lại khi đổi bài. Thử tua khi Pause phải không tăng, nghe đủ 10 giây tăng một lần và giữ cooldown 30 phút. |
| Cao · mobile, tablet | Tại 390×844 và 360×800, sidebar 256 px, nút đăng nhập kết thúc ở x≈446, thanh tua rộng 0 px, mất nút ±15 giây. Tại 768×1024, ô tìm kiếm và nút thông báo đè nhau. | Đổi [Sidebar](../../frontend/src/components/layout/Sidebar.jsx#L60) thành menu mở theo yêu cầu. Sắp lại Header và [Player](../../frontend/src/components/player/PersistentPlayer.jsx#L56) thành hai hàng, dành trọn hàng cho seekbar. Kiểm tra đăng nhập, tua và chuyển bài bằng chạm ở cả ba cỡ. |
| Vừa · Trending | Với 11 bài nhạc, API trả 10. Chọn Bảng xếp hạng → Nhạc Hot chỉ có 8 hàng. /charts đi vào route dự phòng, [Home](../../frontend/src/pages/SCR01_Home.jsx#L37) cắt 8. Nhãn “tuần này” cũng khác quy tắc xếp theo tổng play_count. | Cho /charts hiển thị đủ 10 mỗi loại, bỏ giới hạn 8 tại đây. Đổi nhãn thành “Nghe nhiều nhất” theo BR hiện hành. Thử riêng bộ 0, 8, 10, 11 bài. |
| Vừa · lọc podcast | Từ trang chủ chọn Khám phá Podcast lọc đúng. Từ /search chọn cùng mục, URL đổi thành /search?tab=podcasts nhưng kết quả còn cả nhạc. [SCR02](../../frontend/src/pages/SCR02_Search.jsx#L30) chỉ đọc tab lúc khởi tạo. | Dùng URL làm nguồn trạng thái loại nội dung, đưa trang về 1 khi đổi loại. Kiểm cả điều hướng nội bộ, Back/Forward và tải lại. |

Ảnh Chrome của lần chạy với Tailwind từ thư mục frontend — [Laptop 1366](qa-23ca32a/desktop.png), [Tablet 768](qa-23ca32a/screen768.png), [Mobile 390](qa-23ca32a/screen390.png). Tại 1366 và 1920, thanh tua lần lượt rộng 491 và 536 px.

## Đối chiếu hợp đồng API cũ

Sheet1 có 27 dòng endpoint trong 5 nhóm. Bảng sau tập trung vào khác biệt ảnh hưởng tích hợp, không phải kết quả kiểm từng ô JSON. Xem [danh mục API hiện hành](../api/README.md) trước khi sửa client hoặc chấm theo Excel.

| Dòng Excel | Khác biệt và bằng chứng | Đề xuất |
|---|---|---|
| 3–6 · Auth | Mẫu dùng mật khẩu tối thiểu 6 ký tự, đăng ký kèm isCreator, token trong JSON và Authorization. Main dùng 12–128 ký tự, Listener xác minh OTP rồi gửi đơn Creator riêng. Cookie HttpOnly kết hợp Origin và CSRF cho các thao tác được bảo vệ. Logout 204 không JSON. | Đồng bộ Excel và TC01 với [Auth](../api/auth.md). Giữ cookie, kiểm tra phiên bằng /me và thử lại sau logout. |
| 8–12 · Tracks | Thay audioFilePath bằng audioUrl qua API stream. POST play cần listenedSeconds, kết quả nằm trong data. Upload không cần client gửi duration, server dùng FFprobe. | Sửa ví dụ request/response, ghi rõ giới hạn 30 MiB cho MP3 và 5 MiB cho ảnh. |
| 13, 15, 23 · đường dẫn | Đã gọi PUT /api/tracks/1, GET /api/tracks/creator/my-tracks và PUT /api/playlists/1 theo đường dẫn cũ, cả ba trả 404. Trong main, cập nhật bằng PATCH và danh sách cá nhân là GET /api/tracks/my-uploads (200). | Cập nhật [Tracks](../api/tracks.md), [Playlist](../api/playlists.md) và bộ request dùng để demo. Không tự đổi ngược API. |
| 14, 24, 26, 33 · gỡ tài nguyên | Mẫu có JSON thành công. Hợp đồng hiện hành trả 204 không body. Đã xác minh trực tiếp gỡ khỏi playlist và Admin gỡ track. | Test status và trạng thái sau khi gỡ, không gọi json() trên 204. |
| 30–31 · duyệt Creator | ID là mã hồ sơ applicationId, khác userId. Hồ sơ 3 được duyệt qua UI. Từ chối cần rejectionReason 1–500 ký tự. | Dùng ID của hồ sơ chờ và thêm ca từ chối theo [Admin](../api/admin.md). |

[Quy tắc BR-006](../requirements/business-rules.md) và DEC-021 mô tả mốc thời gian dạng chữ. UI đã cho bấm mốc podcast và có nhánh xử lý lời đồng bộ. Cần ghi rõ trong hồ sơ phần nào là tính năng bổ sung. Không tính thiếu lyrics đồng bộ là lỗi. Đề xuất cập nhật phụ lục chạy local của mẫu theo [quy trình migration](../development/local-setup.md) và tránh chạy SQL cũ trên DB đang dùng.

## Đo thử hiệu năng đọc

Ryzen 5 6600HS, RAM hệ điều hành nhận 13,7 GiB, Windows 10.0.26300. Dùng Node fetch gọi trực tiếp HTTP 127.0.0.1:3000. DB có 1.000 hàng track (gồm một bài đã gỡ), 100 user, 200 playlist. Bổ sung 988 hàng metadata thử, không dùng để phát âm thanh. 10 phiên Listener riêng, mỗi phiên luân phiên ba URL, nghỉ 100 ms sau mỗi request. Làm nóng 5 giây, đo 60 giây tới khi đọc xong JSON, tính p95 theo hạng gần nhất.

| GET dưới /api | Yêu cầu | p95 | Lớn nhất |
|---|---:|---:|---:|
| /tracks?limit=10 | 1.785 | 17,1 ms | 58,7 ms |
| /tracks?keyword=studio&limit=10 | 1.783 | 19,1 ms | 53,2 ms |
| /playlists | 1.783 | 12,3 ms | 45,6 ms |

5.351 yêu cầu đo, 0 lỗi. Các mẫu dưới 500 ms trong lần chạy này. Kết quả chỉ tham khảo vì [DEC-015](../decisions/open-decisions.md#dec-015) còn mở, chưa đo khởi động lạnh, tải media và mạng ngoài.

## Quyết định và giới hạn nghiệm thu

Dùng tài liệu gốc để xác định chức năng, so với các quyết định trong main để phân loại chênh lệch. Chưa thay đổi hợp đồng, nguồn sản phẩm hay quy tắc nghiệp vụ. Dữ liệu và máy chủ kiểm tra tách khỏi môi trường làm việc. Khi chạy lại cần PostgreSQL riêng, FFmpeg/FFprobe trong PATH, khóa thử và SMTP giả. Chạy Vite từ thư mục frontend để Tailwind nạp cấu hình. Chưa xác nhận Gmail thật, thiết bị di động vật lý, Safari/Firefox, kiểm thử chéo của nhóm hoặc duyệt PR. Sau khi sửa, ưu tiên chạy lại năm tình huống lỗi trên và bộ backend trước buổi demo.
