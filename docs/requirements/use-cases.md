# Use case nghiệp vụ và trách nhiệm backend

Lựa chọn nghiệp vụ và hợp đồng HTTP local đã xác nhận tại [sổ DEC](../decisions/open-decisions.md). Mức cam kết MVP của 12 use case theo [DEC-001](../decisions/open-decisions.md#dec-001).

UC01 đã triển khai đăng ký Listener, xác minh email và gửi lại OTP qua `API-01/30/31`; UC02 đã triển khai trọn bộ đăng nhập, đăng xuất, `/me`, `/csrf`, khôi phục và đổi mật khẩu qua `API-02/03/04/32/33/34/39`; UC03, UC04 và UC06 đã triển khai trọn bộ khám phá, tìm kiếm tiếng Việt, Trending, thể loại và chi tiết tác phẩm qua `API-05/06/07/13/14`; UC05 đã triển khai trọn bộ chi tiết, stream audio và ghi nhận lượt nghe (`API-07/08/28/29` + job dọn cooldown 7 ngày); UC07 đã triển khai trọn bộ vòng đời, thành viên và sắp xếp thứ tự playlist cá nhân qua `API-15/16/17/18/19/20/21/38`; UC08/UC09 đã triển khai qua `API-09/10/11/12`; UC10 đã triển khai trọn bộ danh sách và khóa/mở khóa tài khoản qua `API-22/23`; UC11 đã triển khai trọn bộ kiểm duyệt kho nội dung và gỡ mềm qua `API-26/27`; UC12 đã triển khai trọn bộ nộp hồ sơ, xem lịch sử, sửa kênh và xét duyệt Creator qua `API-24/25/35/36/37` (**39/39 API**). `TC-01`, `TC-03`, `TC-05`, `TC-06`, `TC-07`, `TC-08`, `TC-09`, `TC-10`, `TC-11`, `TC-12`, `TC-13`, `TC-14`, `TC-15`, `TC-16`, `TC-17`, `TC-18`, phần tích hợp giả lập của `TC-02` và `TC-04` và phần phục hồi media của `TC-21` đã qua trên PostgreSQL thử riêng. Phần gửi/nhận OTP thật của `TC-02`/`TC-04`, seed demo (`TC-19`/`DEC-020`), đo hiệu năng (`TC-20`/`DEC-015`) và diễn tập khởi động lại (`TC-21`) giữ `NOT_RUN`. [Hiện trạng và bằng chứng](../project/status.md#playlists-order-2026-12-17).

## Danh mục

| UC | Nghiệp vụ | Tác nhân | Cam kết MVP |
| --- | --- | --- | --- |
| [UC01](#uc01) | Đăng ký tài khoản | Guest | Bắt buộc |
| [UC02](#uc02) | Đăng nhập/đăng xuất, khôi phục mật khẩu | Guest/thành viên | Bắt buộc |
| [UC03](#uc03) | Khám phá và Trending | Guest/thành viên | Có, mức cơ bản |
| [UC04](#uc04) | Tìm kiếm và lọc | Guest/thành viên | Bắt buộc |
| [UC05](#uc05) | Truy cập audio và ghi nhận lượt nghe | Guest/thành viên | Bắt buộc |
| [UC06](#uc06) | Nội dung bổ sung và khả năng nghe nâng cao | Guest/thành viên | Có, mức cơ bản |
| [UC07](#uc07) | Playlist cá nhân | Thành viên | Bắt buộc |
| [UC08](#uc08) | Upload tác phẩm | Creator/Admin | Bắt buộc |
| [UC09](#uc09) | Quản lý tác phẩm | Creator/Admin | Bắt buộc |
| [UC10](#uc10) | Quản lý tài khoản | Admin | Bắt buộc |
| [UC11](#uc11) | Kiểm duyệt nội dung | Admin | Bắt buộc |
| [UC12](#uc12) | Xét duyệt Creator | Listener/Admin | Bắt buộc |

<a id="uc01"></a>

## UC01 Đăng ký tài khoản

**CONFIRMED** — Tạo Listener có `email_verified_at` là `NULL`. Username 2–50 ký tự sau trim và có thể trùng. Email trim/lowercase và duy nhất. Password 12–128 ký tự. Xác minh email cần OTP và mật khẩu của lần đăng ký hiện tại, sau đó user đăng nhập riêng. Gửi lại cũng cần mật khẩu hiện tại. Email chưa xác minh có thể bắt đầu lại trên cùng tài khoản sau 24 giờ kể từ lượt cấp mã gần nhất. [BR-003](business-rules.md#br-003), [vòng đời OTP](../architecture/security-and-media.md#otp-delivery).

BR-002/003 và TC-01/02. API-01/30/31 trả `emailVerified`; nhánh đăng ký trùng còn chờ xác minh hướng sang gửi lại. Local tính hạn mức theo email. Demo OTP thật cần tài khoản Gmail gửi và Mật khẩu ứng dụng. [API-01](../api/auth.md#api-01), [API-30](../api/auth.md#api-30), [API-31](../api/auth.md#api-31).

<a id="uc02"></a>

## UC02 Đăng nhập và quản lý phiên

**CONFIRMED:** login email/password khi verified/chưa khóa; JWT HS256/jose + auth_sessions 24 giờ/cookie soundwave_session, không refresh. Mỗi request kiểm phiên/user/quyền DB; logout riêng phiên, khóa/đổi/reset thu hồi tất cả, mở khóa login lại, approve quyền request kế tiếp. scrypt/CSRF/Origin theo BR-003/[security](../architecture/security-and-media.md).

Reset gửi OTP đến user đã xác minh và chưa khóa. Áp hạn mức email riêng và trả phản hồi chung `202` cho email hợp lệ về cú pháp, kể cả khi gửi lỗi. User đăng nhập riêng sau verify/reset. Đổi nhận `currentPassword` và `newPassword`, thành công thu hồi phiên và xóa cookie. Reset đổi hash, đánh dấu OTP và thu hồi phiên cùng transaction. Người dùng đang đăng nhập có thể tải lên/thay ảnh đại diện (JPG/PNG ≤ 5 MiB, resize vuông `512×512`) hoặc đặt lại ảnh mặc định qua [API-40](../api/auth.md#api-40) theo [DEC-026](../decisions/open-decisions.md#dec-026). Quy ước HTTP đã xác nhận tại [API](../api/README.md). Migration để OTP local lưu `NULL` ở `request_ip` thuộc DEC-022. [Auth API](../api/auth.md), [TC-04](../testing/acceptance.md#tc-04).

<a id="uc03"></a>

## UC03 Khám phá và Trending

**Luồng CONFIRMED:** đọc track chưa gỡ và chủ sở hữu không khóa; Trending theo play_count DESC, id DESC; mới phát hành created_at DESC, id DESC qua API-05 sort=newest. Đây là truy vấn sắp xếp cơ bản trong MVP, không có route new-releases riêng.

Kho rỗng trả danh sách rỗng. Trending luôn trả hai nhóm music/podcasts. Khi lọc type, nhóm còn lại rỗng và limit áp dụng riêng từng nhóm được yêu cầu. Đếm lượt nghe theo DEC-010.

**Phụ thuộc:** [API-05](../api/tracks.md#api-05), [API-06](../api/tracks.md#api-06), BR-004/BR-009; [DEC-004](../decisions/open-decisions.md#dec-004), [DEC-010](../decisions/open-decisions.md#dec-010), [DEC-017](../decisions/open-decisions.md#dec-017). Nghiệm thu: TC-06.

<a id="uc04"></a>

## UC04 Tìm kiếm và lọc thể loại

**CONFIRMED:** search_text từ title/artist/host chuẩn hóa Unicode/hoa thường/bỏ dấu/đ → d/khoảng trắng, cập nhật cùng metadata. Keyword <=100 ký tự/10 từ, mọi từ có mặt không cần đúng thứ tự; %, _ và backslash là ký tự thường, escape LIKE/SQL tham số hóa. Kết hợp genre/type/sort/pagination/loại track gỡ-chủ khóa. Admin cùng chuẩn hóa trên trường tìm theo API.

[API-05](../api/tracks.md#api-05), [Genres](../api/genres.md), API-22/26; BR-004/009; TC-07/20. DEC-012 ACCEPTED, schema/index DEC-022, protocol đo DEC-015, field và status theo [hợp đồng API](../api/README.md). Đo 1.000 track trước thêm pg_trgm nếu cần, không hứa hiệu năng.

<a id="uc05"></a>

## UC05 Truy cập audio và lượt nghe

**Luồng CONFIRMED:** trả metadata/tham chiếu media → audio qua endpoint kiểm tra trạng thái track/chủ sở hữu → Range/seek. Sau gỡ hoặc khóa Creator từ chối request audio mới, request đã bắt đầu được hoàn tất. Client listenedSeconds >=10, cooldown trượt 30 phút/đếm cùng transaction. Guest UUID cookie ký/login chuyển user ID có thể thêm một lượt; lặp 200/counted:false/cooldown giữ bảy ngày; chưa chứng minh nghe thật.

**Ngoại lệ:** track/file mất, bị ẩn, Range sai, lượt trùng và DB/file lỗi. GET/HEAD audio API-28/29, metadata audioUrl, single Range 200/206/416/400, multi-range full 200, HEAD không body và no-store đã chốt tại DEC-009. Track không có/gỡ/chủ khóa 404; file mất/không đọc được hoặc DB lỗi 503 theo code API-28. Mã Range và If-Range theo API-28, lượt nghe và cookie theo API-08. Điều kiện HTTP theo API-28/29 và giao dịch lượt nghe theo [mô hình dữ liệu](../architecture/data-model.md#listen-cooldown-transaction). Không coi metadata 404 đủ chứng minh URL cũ không phát được.

**Phụ thuộc:** [API-07](../api/tracks.md#api-07), [API-08](../api/tracks.md#api-08), [API-28](../api/tracks.md#api-28), [API-29](../api/tracks.md#api-29), [media](../architecture/security-and-media.md); [DEC-004](../decisions/open-decisions.md#dec-004), [DEC-009](../decisions/open-decisions.md#dec-009), [DEC-010](../decisions/open-decisions.md#dec-010). Nghiệm thu: TC-08/TC-10/TC-17.

<a id="uc06"></a>

## UC06 Nội dung bổ sung cho luồng nghe

**CONFIRMED:** trackType/duration server/lyrics-show notes text. Music lyrics <=20.000 ký tự/description <=5.000; podcast description <=20.000/lyrics null. Field tùy chọn rỗng sau trim → null, PATCH omitted giữ nguyên, HTML 400/luôn xử lý text. [05:20] chỉ chữ, không đồng bộ/seek MVP.

Shuffle/repeat/tua 15 giây/tốc độ thuộc client, không API mới. [API-07](../api/tracks.md#api-07), BR-006/DEC-021 ACCEPTED; validation text theo [quy ước API](../api/README.md), TC-08 chỉ metadata/backend.

<a id="uc07"></a>

## UC07 Quản lý playlist cá nhân

**CONFIRMED:** user kể cả Admin chỉ quản lý playlist mình: tạo/đọc/PATCH/soft delete/thêm/gỡ/[API-38 reorder](../api/playlists.md#api-38). Gửi toàn bộ ID đang hiển thị; backend khóa playlist/kiểm tập, liên kết ẩn giữ ở cuối/hiện lại cuối. Tập đổi 409/tải lại; hai reorder hợp lệ tuần tự/lần hoàn tất sau quyết định cuối. Từ 1/thêm cuối/gỡ đánh lại/UNIQUE kiểm lúc commit; ẩn không hiện/không đếm nhưng giữ liên kết. Playlist xóa không đọc/sửa.

[Playlists API](../api/playlists.md), BR-004/007/008, DEC-005/019 ACCEPTED, TC-12/13/14/16. Thứ tự hiển thị trả theo API-38; thêm lại track đang hiển thị và gỡ liên kết đã vắng dùng kết quả đã chốt ở API-20/21. Tên, mô tả và lỗi quyền sở hữu theo hợp đồng playlist. Khi track hiện lại, đưa vào cuối nhóm hiển thị kể cả khi chưa reorder. [Giao dịch hiển thị](../architecture/data-model.md#playlist-visibility-transactions). Xóa playlist không xóa track/restore ngoài MVP.

<a id="uc08"></a>

## UC08 Upload tác phẩm

**Điều kiện:** Creator approved hoặc Admin có quyền upload. **Luồng CONFIRMED:** nhận MP3 tối đa 30 MiB, JPG/PNG tối đa 5 MiB; lấy creator_id từ phiên; ffprobe đọc duration hữu hạn dương, làm tròn lên giây; FFmpeg giải mã toàn file, Sharp kiểm tra và mã hóa lại cover. File lưu trên máy chạy backend; vùng tạm và chính thức cùng filesystem. Validation → kiểm tra lại trong transaction → chuyển file → ghi DB/commit → 201. Commit không rõ phải đối chiếu trước dọn. [Vòng đời file](../architecture/security-and-media.md#file-lifecycle).

**Ngoại lệ:** quyền, metadata/file sai, quá giới hạn, lỗi DB/file. File sai 400, quá dung lượng 413. [Phiên bản và giới hạn xử lý](../architecture/security-and-media.md#upload-kiem-tra-file-va-duration) đã chốt theo DEC-014. Multipart, MIME và lỗi công cụ theo API-09. Theo dõi thao tác đang chạy và khóa công bố theo [vòng đời file](../architecture/security-and-media.md#file-lifecycle).

**Phụ thuộc:** [API-09](../api/tracks.md#api-09), BR-005/BR-006; [DEC-008](../decisions/open-decisions.md#dec-008), DEC-004/DEC-009/DEC-011/DEC-018/DEC-021. Nghiệm thu: TC-09.

<a id="uc09"></a>

## UC09 Quản lý tác phẩm đã đăng

**Luồng CONFIRMED:** Creator liệt kê tác phẩm mình qua /api/tracks/my-uploads, PATCH metadata/thay cover, xóa mềm; Admin sửa/gỡ mọi track. Không đổi chủ, không thay audio. Muốn bản thu khác tạo track mới; restore ngoài MVP.

**Ngoại lệ:** khác chủ, đã gỡ, file/DB lỗi. Cover mới lưu trước; DB khóa hàng, cập nhật và commit rồi lượt quét sau mới xét cover cũ. Rollback giữ ảnh cũ. Giữ ảnh mặc định và ảnh còn tham chiếu. PATCH JSON đặt lại cover và multipart thay cover theo API-10. Gỡ lặp đúng quyền trả 204. [Phục hồi file](../architecture/security-and-media.md#file-lifecycle) dùng chung khóa media với job dọn.

**Phụ thuộc:** [API-10](../api/tracks.md#api-10), [API-11](../api/tracks.md#api-11), [API-12](../api/tracks.md#api-12), BR-004/BR-007; DEC-004/DEC-009/DEC-011/DEC-018. Nghiệm thu: TC-11/TC-16.

<a id="uc10"></a>

## UC10 Quản lý tài khoản

**Luồng CONFIRMED:** Admin đọc/lọc user, ban đặt deleted_at và thu hồi tất cả phiên; unban đặt NULL nhưng phải login lại. Cấm khóa chính mình hoặc Admin khác. Khóa Creator tạm ẩn nội dung; mở khóa không khôi phục track đã gỡ riêng.

**Ngoại lệ:** sai quyền/action/id, DB lỗi hoặc cạnh tranh với login/đổi mật khẩu. Khóa/mở khóa lặp trả 200 theo API-23. Chỉ đổi thứ tự playlist khi trạng thái hiển thị thực sự đổi. Thứ tự khóa khi thay đổi hiển thị theo [DEC-022](../architecture/data-model.md#playlist-visibility-transactions).

**Phụ thuộc:** [API-22](../api/admin.md#api-22), [API-23](../api/admin.md#api-23), BR-001/BR-003/BR-004; [DEC-006](../decisions/open-decisions.md#dec-006), DEC-018. Nghiệm thu: TC-15.

<a id="uc11"></a>

## UC11 Kiểm duyệt nội dung

**Luồng CONFIRMED:** Admin xem active/deleted, gỡ track bằng soft delete; public/playlist loại track đã gỡ, audio từ chối request mới, request đã bắt đầu được hoàn tất. Giữ hàng/liên kết/file; không có restore hoặc xóa vật lý qua API MVP.

Gỡ lặp đúng quyền trả 204. Audio dùng no-store và If-Range theo API-28/29. Audit/lý do kiểm duyệt vẫn DRAFT.

**Phụ thuộc:** [API-26](../api/admin.md#api-26), [API-27](../api/admin.md#api-27), BR-004; [DEC-005](../decisions/open-decisions.md#dec-005), DEC-009/DEC-018/DEC-022. Nghiệm thu: TC-16/TC-17.

<a id="uc12"></a>

## UC12 Xét duyệt Creator

**CONFIRMED:** Listener verified/login nộp [API-35](../api/creator-applications.md#api-35), một pending/user/pending bất biến. Admin duyệt application ID qua [API-25](../api/admin.md#api-25)/khóa hàng hồ sơ; approve role creator/approved, reject không upload. Rejected POST hồ sơ mới/giữ lịch sử qua [API-36](../api/creator-applications.md#api-36); ngày nộp khác user.created_at, có reviewer/ngày/lý do. Kênh duyệt sửa tên/bio [API-37](../api/creator-applications.md#api-37)/không đổi quyền. users.role nguồn quyền/creatorStatus suy ra hồ sơ/quyền request kế tiếp.

BR-002 và DEC-002/005/007/018 đã chốt. Hợp đồng dùng ngày nộp của hồ sơ, lý do khi từ chối, lịch sử phân trang và thông tin kênh hiện tại riêng. Giao dịch cạnh tranh đã chốt tại [DEC-022](../architecture/data-model.md#creator-review-transaction). Origin, CSRF và lỗi chung theo [quy ước API](../api/README.md). [API Creator](../api/creator-applications.md), [mô hình dữ liệu](../architecture/data-model.md#target-model), TC-18.
