# Soundwave — Mở web và kiểm thử

**[Mở Soundwave](http://localhost:5180/)** · **[Bảng ghi kết quả Word](Soundwave_Bang_kiem_thu.docx)**

Nếu trang chủ đã hiện danh sách nhạc và phát được bài, bạn có thể **bắt đầu test ngay ở mục 4**.

## 1. Mở ứng dụng

1. Trong thư mục `Music-Podcast-Project`, nhấp đúp **[Start-Docker.cmd](../Start-Docker.cmd)**. Đợi web tự mở.
2. Thử phát một bài tại [localhost:5180](http://localhost:5180/). Đăng nhập bằng tài khoản ở mục 2.

Docker tự chạy PostgreSQL, backend và frontend. Bản này có dữ liệu riêng. Để dừng mà vẫn giữ dữ liệu, chạy `docker compose down` ở thư mục dự án.

<details>
<summary>Nếu muốn chạy trực tiếp trên Windows như trước</summary>

Khi dùng cách này, thay `localhost:5180` trong các link kiểm thử bằng `127.0.0.1:5173`.

**Bước 1 — PostgreSQL.** Mở **Services** trên Windows. Nếu `postgresql-x64-18` đã hiện **Running**, bỏ qua bước này. Nếu đang dừng, chọn **Start**. Không cần mở pgAdmin.

**Bước 2 — Backend.** Mở PowerShell tại thư mục `Music-Podcast-Project` và chạy hai lệnh này.

```powershell
Set-Location backend
node --env-file=.env src/server.js
```

**Bước 3 — Frontend.** Giữ terminal đầu tiên. Mở terminal thứ hai cũng tại thư mục `Music-Podcast-Project` và nhập hai lệnh bên dưới.

```powershell
Set-Location frontend
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Vào **http://127.0.0.1:5173/** và thử phát một bài. Chỉ khởi động phần đang tắt.

> Máy này đã có cấu hình, database và nhạc mẫu. Không cần cài lại gói, chạy migration hay seed mỗi lần mở.

</details>

## 2. Tài khoản và file thử

| Vai trò | Email demo |
|---|---|
| Listener A | `tam.nguyen@soundwave.vn` |
| Listener B | `quyen.nguyen@soundwave.vn` |
| Creator nhạc | `music.creator@soundwave.vn` |
| Creator podcast | `podcast.creator@soundwave.vn` |
| Admin | `admin@soundwave.vn` |

Mật khẩu demo mặc định nằm ở dòng `DEMO_PASSWORD` trong [seed.js](../backend/prisma/seed.js#L30). Khi thử hai vai trò cùng lúc, dùng một cửa sổ thường và một cửa sổ ẩn danh.

Chỉ cần file thử cho **KT21 và KT29–KT35**. Dùng một ảnh JPG/PNG dưới 5 MiB và một MP3 dài hơn 15 giây, tối đa 30 MiB. Đặt tên dữ liệu thử có mã riêng, ví dụ `QA Nhac A01`.

<details>
<summary>Chưa có file thử? Tạo 4 file bằng PowerShell</summary>

Chạy một lần. Dòng cuối cho biết thư mục chứa file.

```powershell
$qa = Join-Path $env:TEMP ("Soundwave-KT-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $qa -ErrorAction Stop | Out-Null
ffmpeg -v error -f lavfi -i "anullsrc=r=44100:cl=stereo" -t 45 -b:a 128k "$qa/thu.mp3"
ffmpeg -v error -f lavfi -i "color=c=teal:s=600x600" -frames:v 1 -update 1 "$qa/bia.png"
Set-Content -Encoding ascii -LiteralPath "$qa/sai.mp3" -Value 'Day la tep van ban thu'
$f = [IO.File]::Create((Join-Path $qa 'lon.mp3'))
try { $f.SetLength(31MB) } finally { $f.Dispose() }
Get-ChildItem -LiteralPath $qa | Select-Object Name,Length
Write-Output $qa
```

Dùng `bia.png` và `thu.mp3` cho ca hợp lệ. File MP3 này im lặng 45 giây, hãy xem đồng hồ khi thử phát. Hai file `sai.mp3` và `lon.mp3` chỉ dùng cho KT30.

</details>

## 3. Ghi kết quả

Mở bản sao bảng Word. Ghi **Đ** nếu đạt, **KĐ** nếu sai, **C** nếu thiếu điều kiện, **CT** nếu chưa thử.

Nếu có lỗi, ghi thao tác, hiện tượng và tên ảnh minh chứng. Ví dụ cho KT14 — “Nghe 1 giây rồi tạm dừng. Tua đến giây 30 vẫn tăng 1 lượt.”

## 4. Test theo từng trang Word

Chọn nhóm để mở các bước. Trong VS Code, nhấn **Ctrl+Shift+V** để xem bản trình bày hoặc **Ctrl+F** để tìm mã trong file gốc.

**Thử nhanh trước demo** — KT16 đăng nhập → KT03 tìm bài → KT08 phát nhạc → KT11 xem lời → KT12 nghe podcast.

<details>
<summary><strong>Trang 1 · Khám phá và tìm kiếm</strong> (KT01–KT07)</summary>

Thử khi chưa đăng nhập. Chỉ đếm mục trong danh sách chính.

### KT01 — Trang chủ và API

1. Mở trang chủ và xem khối nổi bật.
2. Mở [danh mục](http://localhost:5180/api/tracks/trending?limit=30) và [thể loại](http://localhost:5180/api/genres).
3. Bộ mẫu ban đầu có 20 bài hát, 10 podcast và 7 thể loại.

### KT02 — Bảng xếp hạng Top 10

1. Vào **Bảng xếp hạng → Nhạc Hot**, rồi **Podcast Hot**.
2. So từng tab với [Top 10](http://localhost:5180/api/tracks/trending?limit=10).
3. Mỗi tab cần đủ 10 mục theo lượt nghe giảm dần. Nếu chỉ có 8, ghi KĐ.

### KT03 — Tìm theo tên, nghệ sĩ

1. Vào **Tìm kiếm** và gõ `tuy am`.
2. Đổi từ khóa thành `Xesi`.
3. Cả hai lần đều phải thấy **Túy Âm**.

### KT04 — Không có kết quả

1. Gõ `zzswkhongco9281` và chờ kết quả.
2. Kiểm tra thông báo không tìm thấy.
3. Xóa từ khóa. Danh sách phải hiện lại.

### KT05 — Thể loại và phân trang

1. Mở **Tìm kiếm → Trang sau** và kiểm tra danh sách đã đổi.
2. Chọn **V-Pop → Bài hát**. Kết quả phải trở về trang đầu.
3. Vào [V-Pop](http://localhost:5180/genre/v-pop), chọn **Thịnh hành → Phát tất cả** và kiểm tra đúng thể loại.

### KT06 — Lối tắt Podcast

1. Từ trang chủ, nhấn **Khám phá Podcast**.
2. Vào **Tìm kiếm → Tất cả**, rồi nhấn lại **Khám phá Podcast**.
3. Cả hai đường vào đều chỉ được hiện podcast, kể cả khi URL đã có `tab=podcasts`.

### KT07 — Chi tiết tác phẩm

1. Tìm **Sóng Gió** và bấm vào tên bài.
2. So nghệ sĩ, ảnh, thể loại và thời lượng với thẻ kết quả.
3. Nhấn F5 và kiểm tra trang vẫn mở đúng bài.

</details>

<details>
<summary><strong>Trang 2 · Trình phát nhạc và podcast</strong> (KT08–KT14)</summary>

Dùng bài có sẵn. Với KT13 và KT14, mở phiên ẩn danh mới cho mỗi ca để tránh trùng lượt.

### KT08 — Phát, dừng và âm lượng

1. Phát **Túy Âm** trong 3 giây rồi tạm dừng. Đồng hồ phải dừng.
2. Kéo thanh tua đến giữa bài rồi tiếp tục phát.
3. Thử tăng giảm âm lượng, tắt và mở tiếng.

### KT09 — Chuyển bài và giữ phát

1. Tắt lặp và ngẫu nhiên. Mở **V-Pop → Phát tất cả**.
2. Nhấn **Bài tiếp theo**, rồi **Bài trước đó**. Kiểm tra đúng thứ tự.
3. Chuyển sang **Tìm kiếm** trong ứng dụng. Nhạc phải tiếp tục phát.

### KT10 — Ngẫu nhiên và lặp

1. Bật ngẫu nhiên, chuyển vài lần và kiểm tra bài thuộc hàng đợi.
2. Tắt ngẫu nhiên, bật lặp, tua gần hết bài.
3. Đợi phát lại từ đầu cùng bài rồi tắt lặp.

### KT11 — Lời bài hát

1. Phát **Túy Âm → Lời bài hát & Show notes**.
2. Cuộn và đối chiếu với file trong `database/seed_media/lyrics/`.
3. Đổi sang **Sóng Gió** rồi mở lại. Lời phải đổi theo bài, không bắt buộc chạy theo nhạc.

### KT12 — Podcast và ghi chú

1. Tìm `8 cách xây dựng`, phát tập của BRAVE và dừng ở giây 20.
2. Tua tới 15 giây rồi lùi 15 giây. Đồng hồ phải về gần giây 20.
3. Phát ở 1.25x, 1.5x rồi 1x. Mở **Show notes** và đọc ghi chú đúng tập.

### KT13 — Lượt nghe hợp lệ

1. Ghi lượt nghe của **Sóng Gió**. Mở **F12 → Network**, lọc `/play`.
2. Nghe liên tục 12 giây ở 1x. Xem **Response**, kiểm tra `counted: true` và tăng một lượt.
3. Chuyển bài rồi nghe lại ngay 12 giây. Không được cộng lần hai trong 30 phút.

### KT14 — Tua khi đang dừng

1. Ghi lượt nghe của **Túy Âm**. Nghe 1 giây, nhấn tạm dừng.
2. Tua tới giây 30, giữ trạng thái dừng và chờ 2 giây.
3. Kiểm tra lại lượt nghe. Nếu tăng hoặc API báo `counted: true`, ghi KĐ.

</details>

<details>
<summary><strong>Trang 3 · Tài khoản và phân quyền</strong> (KT15–KT21)</summary>

Đăng xuất trước khi đổi người dùng. Dùng ảnh thử ở mục 2 cho KT21.

### KT15 — Kiểm tra biểu mẫu

1. Mở **Đăng ký**, điền tên và email `qa@`, thử tạo tài khoản.
2. Sửa email đúng cú pháp, nhập mật khẩu chỉ 8 ký tự rồi thử lại.
3. Phải báo lỗi đúng trường trước khi gửi OTP.

### KT16 — Đăng nhập và duy trì phiên

1. Đăng nhập Listener A rồi mở **Hồ sơ cá nhân**.
2. Nhấn F5 và kiểm tra vẫn đúng người dùng.
3. Đăng xuất rồi lặp lại với Creator và Admin. Kiểm tra quyền mở Studio hoặc Admin Portal.

### KT17 — Sai mật khẩu và tài khoản khóa

1. Thử đăng nhập Listener A với mật khẩu sai một lần.
2. Thử `banned@soundwave.vn` với mật khẩu demo.
3. Cả hai lần phải bị từ chối. Nhấn F5 vẫn là khách.

### KT18 — Đăng xuất

1. Đăng nhập Listener A và mở hồ sơ.
2. Nhấn tên tài khoản → **Đăng xuất**.
3. Bấm Quay lại rồi F5. Không được thấy hồ sơ riêng.

### KT19 — Khách và trang riêng

1. Khi chưa đăng nhập, mở lần lượt `/playlists`, `/profile`, `/admin`.
2. Kiểm tra không thấy dữ liệu riêng.
3. Nhấn dấu cộng cạnh một bài. Ứng dụng phải yêu cầu đăng nhập.

### KT20 — Giới hạn của Listener

1. Đăng nhập Listener A.
2. Mở `/admin`, `/creator/studio` và `/creator/upload`. Cả ba phải chặn quyền.
3. Mở lại **Playlists của tôi** để xác nhận phiên vẫn hoạt động.

### KT21 — Ảnh đại diện

1. Dùng tài khoản thử có ảnh mặc định. Chọn **Hồ sơ cá nhân → Đổi ảnh đại diện**.
2. Chọn ảnh, cắt và nhấn **Lưu ảnh đại diện**. F5 để kiểm tra.
3. Chọn **Đặt lại mặc định** rồi F5 lần nữa.

</details>

<details>
<summary><strong>Trang 4 · Playlist và bài yêu thích</strong> (KT22–KT28)</summary>

Dùng Listener A và cùng một playlist thử từ KT22 đến KT27. Thay A01 bằng mã của bạn.

### KT22 — Tạo playlist

1. Chọn **Playlists của tôi → Tạo Playlist Mới**.
2. Thử để trống tên. Sau khi thấy lỗi, nhập `QA List A01` và bấm **Tạo Playlist**.
3. F5 và kiểm tra có đúng một danh sách mới, chưa có bài.

### KT23 — Thêm nhạc và podcast

1. Nhấn dấu cộng cạnh **Túy Âm** và chọn **QA List A01**.
2. Làm tương tự với tập `8 cách xây dựng`.
3. Mở playlist rồi F5. Có đúng hai mục, mỗi mục một lần.

### KT24 — Sắp xếp và phát theo thứ tự

1. Bấm **Di chuyển lên** ở mục thứ hai và F5 để kiểm tra thứ tự.
2. Tắt lặp và ngẫu nhiên, chọn **Phát tất cả**.
3. Nhấn **Bài tiếp theo**. Hai mục phải phát theo thứ tự mới.

### KT25 — Sửa playlist

1. Bấm **Chỉnh sửa**, đổi tên thành `QA Mix A01` và sửa mô tả.
2. Chọn **Lưu thay đổi** rồi F5.
3. Kiểm tra tên, mô tả mới và thứ tự hai mục.

### KT26 — Quyền riêng tư

1. Ở phiên A, mở **F12 → Network**, chọn **QA Mix A01** và sao chép URL GET `/api/playlists/<id>`.
2. Dùng trình duyệt khác đăng nhập Listener B. Playlist của A không được xuất hiện.
3. Mở URL vừa sao chép trong phiên B. Phải trả 404 và không lộ nội dung.

### KT27 — Gỡ bài và xóa playlist

1. Trở về A, bấm **Gỡ khỏi playlist** tại một mục.
2. Kiểm tra danh sách còn một mục và bài đã gỡ vẫn tìm được.
3. Chọn **Xóa playlist** đúng mã thử, xác nhận rồi F5. Danh sách phải biến mất.

### KT28 — Bài hát yêu thích

1. Chọn bài cả A và B chưa thích. Dùng A nhấn trái tim rồi F5 ở **Bài hát yêu thích**.
2. Đổi sang B trên cùng trình duyệt. Bài không được tự xuất hiện.
3. Trở lại A, bỏ thích và tải lại để kiểm tra.

</details>

<details>
<summary><strong>Trang 5 · Tải lên và quản lý tác phẩm</strong> (KT29–KT35)</summary>

Chuẩn bị file ở mục 2. Creator nhạc dùng QA Nhac, Creator podcast dùng QA Talk. Giữ QA Talk đến KT42.

### KT29 — Thiếu dữ liệu bắt buộc

1. Vào **Tải lên mới → Bài hát / Ca khúc**.
2. Để trống tên, nghệ sĩ và file rồi thử tải lên.
3. Phải báo lỗi hoặc khóa nút gửi. Studio không có bài mới.

### KT30 — Sai loại hoặc quá cỡ

1. Điền tên **QA Sai A01**, nghệ sĩ **Studio QA**, thể loại **V-Pop**.
2. Lần lượt chọn `sai.mp3` và `lon.mp3`. Thử gửi nếu nút cho phép.
3. Ghi lỗi từng file và kiểm tra Studio không tạo tác phẩm.

### KT31 — Tải bài hát và ảnh

1. Chọn **Bài hát / Ca khúc**, tải `thu.mp3` và `bia.png`.
2. Điền **QA Nhac A01**, **Studio QA**, **V-Pop** và hai dòng lời thử. Bấm **Tải Lên Tác Phẩm Ngay**.
3. Tìm bài mới, ghi ID, kiểm tra ảnh, lời và đồng hồ phát.

### KT32 — Tải podcast có mốc

1. Đổi sang Creator podcast. Chọn **Tập Podcast / Talkshow** và `thu.mp3`, bỏ trống ảnh.
2. Nhập **QA Talk A01**, host **Studio QA**, thể loại **Talkshow & Tâm Sự**, MM = 00, SS = 12 và ghi chú **Chương thử**.
3. Tải lên và ghi ID. Mở tập, kiểm tra ảnh mặc định rồi bấm mốc 00:12 để thử tua.

### KT33 — Sửa thông tin bài hát

1. Đổi về Creator nhạc. Trong Studio chọn **QA Nhac A01 → Chỉnh sửa thông tin**.
2. Đổi tên thành **QA Sua A01**, thêm một dòng lời và lưu.
3. F5. Tên và lời mới phải còn, ID và âm thanh giữ nguyên.

### KT34 — Tách tác phẩm theo chủ

1. Trong Studio của Creator nhạc, kiểm tra có **QA Sua** và không có **QA Talk**.
2. Đổi sang Creator podcast, kết quả phải ngược lại.
3. Ở tìm kiếm công khai, nghe được bài của người khác nhưng không có quyền sửa.

### KT35 — Creator gỡ bài của mình

1. Dùng Creator nhạc kiểm tra ID **QA Sua A01** đã ghi ở KT31.
2. Chọn **Gỡ tác phẩm → Xác nhận xóa**.
3. Tìm lại không thấy bài. Mở `/api/tracks/<id>/audio` ở cửa sổ mới, kiểm tra 404.

</details>

<details>
<summary><strong>Trang 6 · Quản trị và xét duyệt Creator</strong> (KT36–KT42)</summary>

Dùng Admin. KT38–KT41 sẽ đổi vai trò lâu dài, chỉ dùng ứng viên được phép duyệt. Không có ứng viên phù hợp thì ghi C.

### KT36 — Danh sách người dùng

1. Mở **Admin Portal → Quản Lý Người Dùng**.
2. Tìm email Listener B và lọc vai trò Listener, trạng thái hoạt động.
3. Xóa từ khóa, chọn **Đã khóa** và kiểm tra có `banned@soundwave.vn`.

### KT37 — Khóa và mở khóa

1. Đăng nhập B ở cửa sổ khác. Admin tìm đúng B, nhấn **Khóa → Xác nhận khóa**.
2. F5 bên B. Phiên phải hết hiệu lực và đăng nhập lại bị từ chối.
3. Luôn **Mở khóa** lại cho B, kể cả khi có lỗi. Kiểm tra B đăng nhập mới được.

### KT38 — Nộp hồ sơ Creator

1. Dùng ứng viên thử, ví dụ `rejected.creator@soundwave.vn` nếu được phép. Mở **Hồ sơ cá nhân**.
2. Nộp lại với tên **QA Kenh A01**, lĩnh vực **Podcast & Talkshow** và mô tả ngắn.
3. Làm mới trạng thái, ghi mã hồ sơ chờ. Không được nộp trùng hoặc vào Studio.

### KT39 — Từ chối và nộp lại

1. Admin mở **Phê Duyệt Creator**. Chọn đúng hồ sơ KT38, thử từ chối với lý do trống.
2. Sau khi thấy lỗi, nhập lý do và xác nhận từ chối.
3. Ứng viên kiểm tra lý do, bổ sung mô tả rồi nộp lại. Ghi mã mới và kiểm tra lịch sử.

### KT40 — Phê duyệt và cấp quyền

1. Admin đối chiếu email và mã mới ở KT39.
2. Nhấn **Duyệt**. Kiểm tra hồ sơ rời danh sách chờ.
3. Ứng viên nhấn **Làm mới trạng thái**, kiểm tra mở được Studio và trang tải lên.

### KT41 — Cập nhật kênh

1. Dùng Creator vừa duyệt. Mở hồ sơ và ghi tên, mô tả kênh ban đầu.
2. Đổi tên và mô tả rồi **Lưu thông tin kênh**.
3. F5, so nội dung mới và lịch sử gốc. Khôi phục thông tin ban đầu.

### KT42 — Admin gỡ podcast

1. Vào **Kiểm Duyệt Nội Dung**, tìm **QA Talk A01** và đối chiếu ID ở KT32.
2. Chọn **Gỡ vi phạm → Xác nhận gỡ**. Kiểm tra tập còn trong bộ lọc **Đã gỡ**.
3. Ở phiên khách, tìm lại phải không thấy. API chi tiết và audio trả 404.

</details>

<details>
<summary><strong>Trang 7 · Email, thiết bị và kiểm tra kỹ thuật</strong> (KT43–KT49)</summary>

Gmail chưa cấu hình. Ghi C cho KT43–KT44. KT45 cần tài khoản riêng được phép đổi mật khẩu.

### KT43 — Đăng ký và xác minh OTP

1. Khi đã có SMTP, chọn **Đăng ký** bằng hộp thư thử mới và mật khẩu 12–128 ký tự.
2. Thử đăng nhập trước xác minh ở cửa sổ khác. Phải bị từ chối.
3. Nhập 6 số trong 5 phút, bấm **Xác nhận email**. Đăng nhập và kiểm tra vai trò Listener.

### KT44 — Khôi phục mật khẩu

1. Chọn **Đăng nhập → Quên mật khẩu → Gửi mã** cho email KT43.
2. Thử sai mã một lần cùng mật khẩu mới, kiểm tra bị từ chối.
3. Nhập đúng OTP, lưu lại. Chỉ mật khẩu mới đăng nhập được.

### KT45 — Đổi mật khẩu khi có phiên

1. Đăng nhập tài khoản thử trên hai trình duyệt.
2. Chọn **Hồ sơ cá nhân → Đổi mật khẩu tài khoản**, nhập mật khẩu hiện tại, mật khẩu mới và xác nhận.
3. F5 ở cả hai nơi. Cả hai phiên phải hết hiệu lực. Thử đăng nhập bằng mật khẩu mới.

### KT46 — Máy tính và laptop

1. Trong Chrome nhấn F12, Ctrl+Shift+M, chọn **Responsive**, đặt 1920 × 1080.
2. Kiểm tra tìm kiếm, đăng nhập, danh sách, tua, chuyển bài và âm lượng.
3. Lặp ở 1366 × 768. Ghi cỡ màn hình nếu nút bị che.

### KT47 — Máy tính bảng và điện thoại

1. Thử lần lượt 768 × 1024, 390 × 844 và 360 × 800 như KT46.
2. Mỗi lần đổi cỡ, F5 và thử menu, tìm kiếm, đăng nhập, phát podcast, kéo thanh tua và tua ±15 giây.
3. Chụp lại vùng chồng nút, tràn ngang hoặc không chạm được.

### KT48 — Tua qua HTTP Range

1. Chọn một bài nhạc và một podcast, ghi ID.
2. Với mỗi ID, chạy lệnh Range ở cuối nhóm này.
3. Cả hai phải trả 206, `Content-Range: bytes 0-63/…` và đủ 64 byte.

### KT49 — Kiểm thử backend tự động

Ca này chạy riêng trên Windows với Node.js và database test. Docker chỉ khởi tạo database demo.

1. Kiểm tra `backend/.env.test` trỏ đúng `soundwave_test`, tách khỏi DB demo.
2. Tại thư mục `backend`, chạy `npm.cmd test` một lần.
3. Ghi số pass, fail, skipped và tên ca lỗi. Không có ca thất bại mới đạt.

**Lệnh cho KT48**

Trong PowerShell, thay số `1` bằng ID cần thử.

```powershell
$id = 1
curl.exe -sS -D - -H "Range: bytes=0-63" -o NUL -w "Bytes=%{size_download}\n" "http://localhost:5180/api/tracks/$id/audio"
```

</details>

## 5. Khi gặp sự cố

**Docker** — Mở đúng [localhost:5180](http://localhost:5180/) để đăng nhập. Nếu web chưa chạy, kiểm tra Docker Desktop và [thư mục media](development/local-setup.md#docker), rồi mở lại `Start-Docker.cmd`. Chưa cấu hình Gmail nên hãy dùng tài khoản demo.

<details>
<summary>Xử lý lỗi khi chạy trực tiếp trên Windows</summary>

| Dấu hiệu | Kiểm tra trước |
|---|---|
| Web không mở | Kiểm tra terminal frontend và cổng 5173. |
| Trang trống hoặc không có nhạc | Mở [API thể loại](http://127.0.0.1:3000/api/genres). Nếu lỗi, xem terminal backend và dịch vụ PostgreSQL. |
| Đăng nhập báo 403 | Mở đúng `127.0.0.1:5173` như trong `APP_ORIGIN`. |
| Có danh sách nhưng không phát được | Kiểm tra `backend/uploads/audio/` rồi thử KT48. |
| Không nhận OTP | Kiểm tra Gmail SMTP và thư rác. Đăng nhập demo không cần OTP. |

</details>

<details>
<summary>Cài thủ công trên máy mới khi không dùng Docker</summary>

1. Cài Node.js 24, PostgreSQL 18, FFmpeg và FFprobe theo [hướng dẫn thiết lập](development/local-setup.md).
2. Chuẩn bị `database/seed_media/audio/` gồm 30 MP3 và `database/seed_media/lyrics/` gồm 20 file lời. Các file này được chia sẻ riêng.
3. Tạo hai DB riêng. Sao chép `backend/.env.example` thành `backend/.env` nếu chưa có. Đặt `DATABASE_URL` trỏ đến `soundwave_dev`, `APP_ORIGIN=http://127.0.0.1:5173` và ba khóa xác thực theo hướng dẫn thiết lập.
4. Đặt `TEST_DATABASE_URL` trong `backend/.env.test` trỏ đến `soundwave_test`. Chỉ cấu hình Gmail khi cần OTP.
5. Trong `backend`, chạy lần lượt `npm.cmd ci`, `npm.cmd run prisma:generate` và `npm.cmd run migrate`. Chỉ chạy `npm.cmd run seed` khi đã xác nhận đúng DB demo mới. Seed lại có thể ghi đè dữ liệu mẫu.
6. Trong `frontend`, chạy `npm.cmd ci`. Quay lại mục 1.

</details>

**Khi test xong**, mở khóa lại Listener B nếu đã khóa ở KT37, khôi phục thông tin đã sửa, chỉ gỡ dữ liệu mang mã thử của mình và đăng xuất. Với Docker, dừng bằng `docker compose down`. Nếu chạy trực tiếp, nhấn **Ctrl+C** trong hai terminal.
