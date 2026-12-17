# Kịch bản nghiệm thu backend

[TC-01](#tc-01), [TC-03](#tc-03), [TC-05](#tc-05), [TC-06](#tc-06), [TC-07](#tc-07), [TC-08](#tc-08), [TC-09](#tc-09), [TC-10](#tc-10), [TC-11](#tc-11), [TC-12](#tc-12), [TC-13](#tc-13), [TC-14](#tc-14), [TC-15](#tc-15), [TC-16](#tc-16), [TC-17](#tc-17), [TC-18](#tc-18), phần tích hợp giả lập của [TC-02](#tc-02) và [TC-04](#tc-04) và phần phục hồi/dọn rác media của [TC-21](#tc-21) đã qua trên PostgreSQL thử riêng. TC-02 đã có bằng chứng gửi và nhận thư thử qua Gmail thật. Luồng API gửi/nhận OTP thật qua Gmail của TC-02/TC-04, seed demo (`TC-19`/`DEC-020`), đo hiệu năng (`TC-20`/`DEC-015`) và diễn tập khởi động lại (`TC-21`) giữ `NOT_RUN`. [TC-19](#tc-19) có bằng chứng `PASS` riêng cho phần DDL. [Thiết lập test](../development/local-setup.md), [bằng chứng thành viên và sắp xếp Playlist](../project/status.md#playlists-order-2026-12-17), [bằng chứng vòng đời Playlist](../project/status.md#playlists-crud-2026-12-17), [bằng chứng lượt nghe và kiểm duyệt](../project/status.md#tracks-play-moderation-2026-12-16), [bằng chứng khám phá và thể loại](../project/status.md#tracks-discovery-genres-2026-12-16), [bằng chứng upload và stream](../project/status.md#tracks-upload-stream-2026-12-15), [bằng chứng quản trị tài khoản](../project/status.md#admin-users-2026-12-15), [bằng chứng module Creator](../project/status.md#creator-module-2026-12-12), [bằng chứng khôi phục/đổi mật khẩu](../project/status.md#password-reset-change-2026-12-11), [bằng chứng phiên](../project/status.md#auth-sessions-2026-12-09), [kết quả gửi thật](../project/status.md#gmail-smtp-live-2026-12-02).

Kết quả mong đợi dựa trên hợp đồng đã xác nhận. Khi thực thi nhánh còn thiếu kết quả mong đợi, ghi `BLOCKED` theo DEC tương ứng. [Chiến lược kiểm thử](strategy.md).

## Danh mục

| TC | Trọng tâm | UC |
| --- | --- | --- |
| [TC-01](#tc-01) | Đăng ký và trùng email | UC01 |
| [TC-02](#tc-02) | OTP đăng ký | UC01 |
| [TC-03](#tc-03) | Login và tài khoản hiện tại | UC02 |
| [TC-04](#tc-04) | Khôi phục mật khẩu | UC02 |
| [TC-05](#tc-05) | Token và vòng đời phiên | UC02/UC10 |
| [TC-06](#tc-06) | Trending và mới phát hành | UC03 |
| [TC-07](#tc-07) | Tìm kiếm và thể loại | UC04 |
| [TC-08](#tc-08) | Chi tiết, metadata và media | UC05/UC06 |
| [TC-09](#tc-09) | Upload và nhất quán file–DB | UC08 |
| [TC-10](#tc-10) | Tính lượt nghe | UC05 |
| [TC-11](#tc-11) | Quyền quản lý tác phẩm | UC09 |
| [TC-12](#tc-12) | Vòng đời playlist | UC07 |
| [TC-13](#tc-13) | Thành viên/thứ tự playlist | UC07 |
| [TC-14](#tc-14) | Quyền sở hữu playlist | UC07 |
| [TC-15](#tc-15) | Quản trị tài khoản | UC10 |
| [TC-16](#tc-16) | Soft delete và truy vấn | UC07/UC09/UC11 |
| [TC-17](#tc-17) | Truy cập URL của track bị gỡ | UC05/UC11 |
| [TC-18](#tc-18) | Vòng đời Creator | UC12 |
| [TC-19](#tc-19) | DDL, seed và fixture | Nhiều UC |
| [TC-20](#tc-20) | Hiệu năng có điều kiện đo | UC03/UC04/UC05/UC07 |
| [TC-21](#tc-21) | Tái hiện và phục hồi | Nhiều UC |

<a id="tc-01"></a>

## TC-01 Đăng ký và trùng email

Trạng thái `PASS` trên PostgreSQL 18.4 thử riêng, qua HTTP với SMTP giả lập. [Run GMAIL-OTP-20261202-01](../project/status.md#gmail-smtp-2026-12-02).

**Đầu vào và thao tác** — API-01, API-30/31. Thử username trùng và các biên 1/2/50/51 ký tự sau trim, email trùng hoặc khác hoa thường, password 11/12/128/129 ký tự, password có khoảng trắng và lỗi gửi xác định. Thử đăng ký lại với email đã xác minh và email chưa xác minh ở hai phía mốc 24 giờ. Đối chiếu ID, tên, hash và số bản ghi. Gửi API-01 với Origin thiếu, sai và null, Content-Type sai, JSON hỏng và trường lạ. So schema lỗi trường với các đầu vào lỗi trường và JSON hỏng.

**Expected theo lựa chọn đã xác nhận** — Tạo user mới trả `201` với `email_verified_at` là `NULL` và `data.emailVerified: false`. Username 2–50 ký tự sau trim và có thể trùng, email trim/lowercase và duy nhất, password 12–128 ký tự được giữ nguyên. Email đã xác minh trả `409`. Email chưa xác minh dưới 24 giờ từ lần cấp mã gần nhất trả `409` kèm `error.details.nextAction: "resendVerification"`. Từ 24 giờ, nhánh bắt đầu lại đủ điều kiện trả `202` với `data.emailVerified: false`, giữ ID, cập nhật tên/hash và cấp mã mới nguyên tử. Mật khẩu cũ không xác minh hoặc gửi lại được sau khi thay. Lỗi gửi xác định trả `503` và giữ user chưa xác minh. Hash, OTP và JWT được bảo vệ.

**Kiểm tra theo DEC-017 đã xác nhận** — Origin không hợp lệ trả 403 FORBIDDEN, loại body sai trả 415 UNSUPPORTED_MEDIA_TYPE, JSON/trường sai trả 400 VALIDATION_ERROR. Lỗi trường trả tên trường và lý do trong error.details.fields. Lỗi trường dùng mảng `{field, reason}`, ví dụ `body.email`. Giữ lỗi chung đã chốt cho các nhánh xác minh OTP và mật khẩu.

**Chi tiết chưa chốt/phụ thuộc** — Lỗi chung và cấu trúc lỗi theo [quy ước API](../api/README.md).

**Bằng chứng cần có:** Request đã che password, user trước và sau verify, thư SMTP đã che mã; không coi response tiếp nhận là active.

<a id="tc-02"></a>

## TC-02 OTP đăng ký

Tích hợp qua HTTP với SMTP giả lập đạt `PASS`. Gửi bằng adapter Gmail SMTP và nhận thư thử trong Hộp thư đến đạt `PASS`. Luồng qua API đăng ký hoặc gửi lại, nhận OTP qua Gmail thật và xác minh tài khoản giữ `NOT_RUN`. [Run GMAIL-OTP-20261202-01](../project/status.md#gmail-smtp-2026-12-02), [run GMAIL-OTP-LIVE-20261202-01](../project/status.md#gmail-smtp-live-2026-12-02).

**Đầu vào và thao tác** — Dùng SMTP giả lập khi test tích hợp và gửi thật riêng khi demo. Thử xác minh/gửi lại với mật khẩu đúng/sai, OTP đúng/sai/hết hạn/đã dùng, mốc 60 giây, lượt thứ sáu/email và hai yêu cầu đồng thời cùng email khi còn một lượt. Thử timeout, lỗi gửi, `reserved` trước/sau 15 giây và dọn OTP sau bảy ngày. Thử gửi lại hoặc xác minh với Origin sai.

**Expected theo lựa chọn đã xác nhận** — Xác minh đúng trả `200` với `data.emailVerified: true`; ghi xác minh email và dùng mã cùng giao dịch. Mã sai/hết hạn/đã dùng/bị thay hoặc sai mật khẩu trả `400 VALIDATION_ERROR`. Sai mật khẩu giữ nguyên số lần sai OTP. OTP sáu số, dùng một lần, hạn năm phút, vô hiệu ở lần đối chiếu sai thứ ba. Gửi lại đủ điều kiện trả `202` với `data.emailVerified: false` và vô hiệu mã cũ. API-01/31 dùng chung năm lượt/email/giờ, kể cả lượt gửi lỗi, cách nhau ít nhất 60 giây. Chỉ một yêu cầu đồng thời được cấp lượt cuối; chạm hạn mức email hoặc cooldown trả `429 RATE_LIMITED` kèm `Retry-After`. OTP local lưu `request_ip = NULL`.

Ghi mã trước khi gửi OTP với timeout năm giây. Lỗi gửi xác định trả `503 SERVICE_UNAVAILABLE`, vô hiệu hóa mã và giữ user chưa xác minh. Timeout giữ mã `unknown` đủ điều kiện xác minh trong thời hạn cũ. Với `reserved` còn hạn, trước 15 giây trả `409 CONFLICT` kèm `error.details.retryAfterSeconds` và giữ nguyên số lần sai. Từ 15 giây có thể chuyển sang `unknown` và kiểm mã. Job mỗi giờ dọn lịch sử OTP đã quá bảy ngày. [Vòng đời OTP](../architecture/security-and-media.md#otp-delivery).

**Kiểm tra theo DEC-017 đã xác nhận** — Origin thiếu/sai hoặc null trả 403 FORBIDDEN.

**Phụ thuộc** — Demo cần tài khoản Gmail gửi và Mật khẩu ứng dụng và địa chỉ nhận email thử. [Thiết lập local](../development/local-setup.md).

**Bằng chứng cần có:** Clock/counters/user/OTP đã che trước-sau, email thật đã che mã, không dùng mock làm bằng chứng gửi mail thật.

<a id="tc-03"></a>

## TC-03 Login và tài khoản hiện tại

Trạng thái: `PASS` trên PostgreSQL 18.4 thử riêng qua HTTP local. [Run AUTH-SESSIONS-20261209-01](../project/status.md#auth-sessions-2026-12-09).

**Đầu vào và thao tác** — API-02/04/39 trên HTTP local, user đã/chưa xác minh hoặc bị khóa, mật khẩu đúng/sai/có khoảng trắng và hai lần đăng nhập. So sánh đúng status/body giữa sai mật khẩu, email không có tài khoản, user chưa xác minh và user bị khóa. So shape user của login và /me. Thử cả user chưa có hồ sơ, pending, rejected, approved và Admin chưa duyệt hồ sơ Creator.

**Expected theo lựa chọn đã xác nhận** — Chỉ user đã xác minh và chưa khóa đăng nhập được. Hash scrypt có phiên bản, đúng cấu trúc và kích thước salt/digest theo DEC-014. JWT HS256 dùng issuer/audience đã chọn và hạn phiên 24 giờ. Cookie `soundwave_session` dùng HttpOnly/SameSite=Lax/path=/, tắt Secure cho HTTP local. Hai login tạo hai phiên độc lập, `/me` đọc quyền DB, JSON không chứa JWT. API-39 trả `200` với `data.csrfToken` ổn định, giải mã base64url ra 32 byte và `Cache-Control: no-store`. [Xác thực](../architecture/security-and-media.md).

**Kiểm tra theo DEC-017 đã xác nhận** — Các nhánh login thất bại đó trả cùng 401 UNAUTHENTICATED và thông báo. Login và /me thành công cùng cấu trúc user, channelName và bio nullable. Cookie phiên không có Domain. Login và /me chỉ lấy channelName/bio từ hồ sơ approved. Nếu chưa có hồ sơ approved, cả hai là null. Mọi 401 trả `WWW-Authenticate: SoundwaveSession realm="Soundwave"` và `Cache-Control: no-store`.

**Chi tiết chưa chốt/phụ thuộc** — Seed demo còn DEC-020.

**Bằng chứng cần có:** Version/config đã che secret, hash verification không in hash, cookie properties, phiên/expires_at và response.

<a id="tc-04"></a>

## TC-04 Khôi phục mật khẩu

Tích hợp qua HTTP với SMTP giả lập đạt `PASS` trên PostgreSQL 18.4 thử riêng (`API-32/33/34`). Luồng gửi và nhận OTP reset qua Gmail thật giữ `NOT_RUN`. [Run AUTH-PASSWORD-20261211-01](../project/status.md#password-reset-change-2026-12-11).

**Đầu vào và thao tác** — API-32/33/34, email tồn tại, không tồn tại, bị khóa, chưa xác minh và sai cú pháp; dịch vụ gửi OTP lỗi/timeout. So sánh status, body và thời gian phản hồi. Thử mốc 60 giây, lượt thứ sáu/email, hai yêu cầu đồng thời ở lượt cuối, bộ đếm độc lập với đăng ký, OTP đúng/sai/hết hạn/đã dùng/bị thay, `reserved` trước/sau 15 giây, thu hồi hai phiên, đổi mật khẩu đúng/sai và job dọn. Thử request reset thiếu Origin hoặc Origin null.

**Expected theo lựa chọn đã xác nhận** — API-32 trả cùng `202`, `data: null`, `message` chung và thời gian phản hồi tương đương cho mọi email hợp lệ về cú pháp, gồm khi chạm hạn mức email hoặc dịch vụ gửi OTP lỗi/timeout. Chỉ cấp mã cho tài khoản đã xác minh và chưa khóa, tối đa năm lượt/email/giờ và cách nhau ít nhất 60 giây. Bộ đếm tách riêng với đăng ký. OTP local lưu `request_ip = NULL`.

Mã reset có sáu chữ số, hạn năm phút, dùng một lần và vô hiệu ở lần sai thứ ba hoặc khi cấp mã mới. Gửi OTP sau commit, timeout năm giây. Lỗi xác định vô hiệu hóa mã; timeout giữ `unknown` với thời hạn cũ. `reserved` trước 15 giây giữ nguyên số lần sai; từ mốc 15 giây có thể chuyển sang `unknown` rồi kiểm mã. API-33 dùng chung `400 VALIDATION_ERROR` cho tài khoản hoặc mã không đủ điều kiện. Job mỗi giờ dọn lịch sử OTP đã quá bảy ngày.

API-33 thành công trả `204`, đồng thời đổi hash scrypt, đánh dấu mã đã dùng và thu hồi mọi phiên trong một transaction. Password cũ thất bại, user đăng nhập riêng bằng password mới. Password giữ nguyên 12–128 ký tự. API-34 nhận `currentPassword` và `newPassword`; mật khẩu hiện tại sai trả `400 VALIDATION_ERROR`; thành công trả `204` không body và xóa cookie hiện tại sau khi thu hồi mọi phiên. [Giao dịch auth](../architecture/security-and-media.md#auth-transaction-order), [vòng đời OTP](../architecture/security-and-media.md#otp-delivery).

**Kiểm tra theo DEC-017 đã xác nhận** — Origin không hợp lệ trả 403 FORBIDDEN. Với Origin hợp lệ giữ các nhánh OTP và phản hồi 202 chung đã xác nhận.

**Phụ thuộc** — Demo gửi OTP reset thật cần tài khoản Gmail gửi và Mật khẩu ứng dụng. [Migration OTP nullable](../project/status.md#otp-ip-nullable-2026-11-30) đã qua kiểm tra DDL và `API-32/33/34` đã qua kiểm thử tích hợp với SMTP giả lập.

**Bằng chứng cần có** — Password/OTP/hash được che, status/body và thời gian phản hồi giữa các nhánh, bộ đếm email, kết quả job, user/phiên trước và sau reset, đăng nhập riêng sau reset.

<a id="tc-05"></a>

## TC-05 Token và vòng đời phiên

Trạng thái: `PASS` đầy đủ trên PostgreSQL 18.4 thử riêng qua HTTP local (bao gồm vòng đời phiên/token/CSRF, logout, restart, đổi khóa JWT, reset/đổi mật khẩu qua `API-33/34`, duyệt Creator qua `API-25`, ban/unban qua `API-23`, tranh chấp login–reset mật khẩu và mất kết nối DB). [Run ADMIN-USERS-20261215-01](../project/status.md#admin-users-2026-12-15), [Run CREATOR-MODULE-20261212-01](../project/status.md#creator-module-2026-12-12), [Run AUTH-SESSIONS-20261209-01](../project/status.md#auth-sessions-2026-12-09), [Run AUTH-PASSWORD-20261211-01](../project/status.md#password-reset-change-2026-12-11).

**Đầu vào và thao tác** — JWT sai chữ ký/claim/thuật toán, thiếu hoặc hết hạn cookie, thu hồi, logout một phiên, ban/unban, đổi/reset mật khẩu, approve, restart và lỗi DB. Thử đổi khóa JWT, login bằng mật khẩu cũ đang xử lý khi reset commit và API-39 từ nhiều tab. Kiểm tra `X-CSRF-Token` đúng/sai/thiếu và Origin. Gửi lại logout sau khi phiên bị thu hồi và thử Origin thiếu/sai/null. Gọi logout với cả Origin và phiên đều thiếu, rồi lặp với Origin hợp lệ. Thử logout không body và không Content-Type với phiên/CSRF hợp lệ.

**Expected theo lựa chọn đã xác nhận** — HS256 dùng secret 32 byte, phiên tuyệt đối 24 giờ, token CSRF 32 byte và ổn định trong phiên. Logout riêng phiên trả 204. Khóa/đổi-reset mật khẩu/đổi khóa JWT thu hồi toàn bộ phiên thuộc phạm vi thao tác. Mở khóa cần login lại. Login đang xử lý bằng mật khẩu cũ kiểm tra lại hash dưới khóa và không tạo phiên sau khi reset đã commit. Quyền Creator có hiệu lực ở request kế tiếp. Phiên còn hạn tồn tại qua restart. Phiên hết hạn hoặc thu hồi trả 401. Khi DB lỗi, API trả lỗi dịch vụ. [Giao dịch auth](../architecture/security-and-media.md#auth-transaction-order).

API-39 trả `401 UNAUTHENTICATED` khi thiếu phiên, phiên hết hạn hoặc đã bị thu hồi.

Khi đổi khóa local, dừng backend, thu hồi phiên, thay khóa, khởi động lại; token cũ bị từ chối, đăng nhập mới tạo phiên hợp lệ.

**Kiểm tra theo DEC-017 đã xác nhận** — Logout lặp với phiên đã mất trả 401. Với phiên hợp lệ, CSRF thiếu/sai trả 403 FORBIDDEN. Origin thiếu/sai/null ở request ghi trả 403 FORBIDDEN. DB không khả dụng trả 503 SERVICE_UNAVAILABLE. Thiếu đồng thời Origin và phiên trả 403. Có Origin nhưng thiếu phiên trả 401 kèm challenge và no-store. Logout không body và không Content-Type trả 204 khi phiên và CSRF hợp lệ.

**Chi tiết chưa chốt/phụ thuộc** — Các nhánh Origin và CSRF theo [quy ước API](../api/README.md).

**Bằng chứng cần có:** Thứ tự commit/request/phiên-user trước-sau/headers che giá trị/clock-DB failure có điều khiển; không tuyên bố hủy request đã nhận.

<a id="tc-06"></a>

## TC-06 Trending và mới phát hành

Trạng thái: `PASS` trên PostgreSQL 18.4 thử riêng (`API-05` sort & `API-06` Trending). [Run TRACKS-DISCOVERY-20261216-01](../project/status.md#tracks-discovery-genres-2026-12-16).

**Đầu vào và thao tác:** Music/podcast có play_count/created_at khác nhau và bằng nhau, track gỡ/chủ khóa, kho rỗng; API-05 sort và API-06. Thử không lọc type, lọc từng type, limit=1 và limit=101, kho rỗng và query type lặp. Đối chiếu đầy đủ TrackSummary trên API-05 và cả hai nhóm của API-06.

**Expected theo lựa chọn đã xác nhận:** Trending play_count DESC,id DESC; newest created_at DESC,id DESC; loại track gỡ/chủ khóa. Dùng API-05 sort=newest, không route new-releases riêng; pagination chung.

**Kiểm tra theo DEC-017 đã xác nhận** — Trending luôn trả data có music và podcasts. Nhóm ngoài bộ lọc là []. Limit áp dụng riêng từng nhóm, mặc định 10 và tối đa 100. Query lặp hoặc limit ngoài miền trả 400. API-05 có pagination ngoài data. API-06 có hai mảng TrackSummary và limit theo nhóm.

**Phụ thuộc** — `API-05` và `API-06` đã triển khai và kiểm chứng (`TRACKS-DISCOVERY-20261216-01`).

**Bằng chứng cần có:** Fixture kiểm soát thứ tự/ẩn và danh sách thực trả, ranh giới trang; không chỉ kiểm độ dài.

<a id="tc-07"></a>

## TC-07 Tìm kiếm và thể loại

Trạng thái: `PASS` đầy đủ trên PostgreSQL 18.4 thử riêng (`API-05/13/14/22/26`, chuẩn hóa tìm kiếm tiếng Việt `BR-009` trên cả public và kho quản trị/kiểm duyệt). [Run TRACKS-PLAY-MOD-20261216-01](../project/status.md#tracks-play-moderation-2026-12-16), [Run TRACKS-DISCOVERY-20261216-01](../project/status.md#tracks-discovery-genres-2026-12-16), [Run ADMIN-USERS-20261215-01](../project/status.md#admin-users-2026-12-15).

**Đầu vào và thao tác:** API-05/13/14/22/26: Son Tung/Sơn Tùng/đ-Đ/Unicode tổ hợp-tách/khoảng trắng, từ đảo thứ tự, %, _ và backslash; keyword 100/101 ký tự và 10/11 từ; genre/type/sort/pagination. Thử keyword có ký tự Unicode ngoài BMP, query lặp, ID ngoài miền và URL có một dấu / cuối. Thử slug viết hoa, dấu gạch sai vị trí, slug hợp lệ vắng, bỏ sort và gửi keyword vào API-14.

**Expected theo lựa chọn đã xác nhận:** search_text cùng metadata, Unicode/hoa thường/bỏ dấu/đ → d/gom khoảng trắng. Mọi từ phải có không cần thứ tự; ký tự wildcard được hiểu literal, SQL tham số hóa. Keyword <=100/10; unknown field-query 400; admin cùng chuẩn hóa đúng trường. Loại track gỡ/chủ khóa/sort ổn định/pagination chung.

**Kiểm tra theo DEC-017 đã xác nhận** — Đếm theo điểm mã Unicode, query lặp và ID sai trả 400. Một dấu / cuối URL dùng cùng route, không redirect. API-13 trả Genre theo id ASC. API-14 trả 400 với slug/query sai hoặc có keyword, 404 với slug hợp lệ vắng. Bỏ sort dùng newest. Trả Genre và TrackSummary với pagination ngoài data.

**Phụ thuộc** — Phép đo thuộc DEC-015.

**Bằng chứng cần có:** Cặp input-normalized-query-result, cập nhật metadata rồi search, boundary/literal injection; không suy ra tốc độ từ cấu trúc index.

<a id="tc-08"></a>

## TC-08 Chi tiết tác phẩm, metadata và media

Trạng thái: `PASS` trên PostgreSQL 18.4 thử riêng (`API-05/07/09` metadata/plain text/`TrackSummary`/`TrackDetail` và `API-28/29` audio stream/Range/HEAD). [Run TRACKS-DISCOVERY-20261216-01](../project/status.md#tracks-discovery-genres-2026-12-16), [Run TRACKS-MEDIA-20261215-01](../project/status.md#tracks-upload-stream-2026-12-15).

**Đầu vào và thao tác:** Music/podcast, duration CBR/VBR hợp lệ/lỗi; JSON API-05/07/09; GET API-28 full/single Range/multi-range; HEAD API-29 có/không Range; track gỡ/chủ khóa/file mất. Thử thẻ HTML, văn bản “2 < 3” và Unicode tại biên độ dài. So TrackSummary/TrackDetail trên các API metadata.

**Expected theo lựa chọn đã xác nhận:** Metadata dùng audioUrl /api/tracks/:id/audio, không audioFilePath hoặc path thật. Duration ffprobe hữu hạn >0, ceiling INT giây (243,7 →244), làm tròn không là bảo đảm độ chính xác probe; kiểm chứng CBR/VBR riêng. MP3 được kiểm tra định dạng/codec và giải mã toàn file, plain text không đồng bộ; music lyrics 20.000/description 5.000 ký tự, podcast description 20.000/lyrics null, text rỗng sau trim null/omitted giữ nguyên/HTML 400. GET full 200, single Range 206 đúng byte; multi-range hợp lệ full 200. HEAD bỏ Range và không body cả lỗi, header kích thước toàn file khi 200. no-store trên response audio.

**Kiểm tra theo DEC-017 đã xác nhận** — Thẻ HTML trả 400 VALIDATION_ERROR. Văn bản thường có dấu so sánh được chấp nhận. Giới hạn độ dài tính theo điểm mã Unicode. TrackDetail có các trường của TrackSummary cộng lyrics và description. Giá trị nullable hiện diện trong JSON khi là null.

**Phụ thuộc** — Cách đo audio thuộc DEC-015. [Phục hồi media](../architecture/security-and-media.md#file-lifecycle) theo DEC-022.

**Bằng chứng cần có:** Đối chiếu JSON/audioUrl/header/byte; tách JSON lỗi trước stream, không chèn JSON vào stream đã mở; toàn bộ tình huống đều NOT_RUN cho tới khi có runtime.

<a id="tc-09"></a>

## TC-09 Upload và nhất quán file với database

Trạng thái: `PASS` trên PostgreSQL 18.4 thử riêng với Multer 2.5.0, Sharp 0.35.5 và FFmpeg/ffprobe 9.1 (`API-09`, đối chiếu COMMIT không rõ và job dọn rác). [Run TRACKS-MEDIA-20261215-01](../project/status.md#tracks-upload-stream-2026-12-15).

**Đầu vào và thao tác:** Creator approved/pending/Listener/Admin; MP3 ≤30 MiB và vượt, giả đuôi/sai codec/giải mã lỗi; cover JPG/PNG hợp lệ/sai/vượt 5 MiB; duration client giả; lỗi file/DB tại từng bước, COMMIT chắc rollback/mất kết nối/response mất. Thử MIME cụ thể không khớp, phần multipart lạ/lặp, tiêu đề và tên nghệ sĩ sát giới hạn, thiếu binary hoặc timeout. Đối chiếu TrackDetail và ảnh mặc định sau upload không gửi cover.

**Expected theo lựa chọn đã xác nhận:** Server sinh UUID, không dùng tên client; ffprobe kiểm tra MP3 và duration hữu hạn >0/ceil, FFmpeg giải mã toàn file, Sharp đọc/mã hóa ảnh. File sai 400, quá dung lượng 413; sai công cụ/thiếu binary không được mặc định coi input sai. Temp/final cùng filesystem, auth/quyền/CSRF trước file; validation → transaction kiểm tra lại → chuyển file → ghi track/commit → 201. Rollback chắc chắn dọn mới, commit không rõ phải đối chiếu trước xóa. Commit rồi response mất không được xóa file đã được tham chiếu.

Kiểm phiên bản Multer 2.5.0, Sharp 0.35.5, FFmpeg/ffprobe 8.1.3 trên Windows/PowerShell. Thử tối đa hai tác vụ upload/thay cover đồng thời, timeout ffprobe/FFmpeg/Sharp 5/120/15 giây, ảnh vượt 4.096 px mỗi cạnh hoặc 16 triệu pixel và đầu ra có cạnh dài tối đa 1.024 px.

**Kiểm tra theo DEC-017 đã xác nhận** — MIME/nội dung, metadata hoặc phần multipart sai trả 400 VALIDATION_ERROR. Quá dung lượng trả 413, loại body không hỗ trợ trả 415. Công cụ không khả dụng hoặc timeout trả 503. Sau kết quả upload không rõ, client kiểm my-uploads trước khi gửi lại. Upload thành công trả 201 với TrackDetail, playCount bằng 0 và đường dẫn cover mặc định nếu thiếu cover.

**Chi tiết chưa chốt/phụ thuộc** — `API-09`, đối chiếu COMMIT không rõ và job dọn rác media đã triển khai và kiểm chứng (`TRACKS-MEDIA-20261215-01`); bộ dữ liệu demo thuộc DEC-020.

**Kiểm tra theo DEC-022 đã xác nhận** — Mô phỏng mất kết nối lúc COMMIT ở cả trường hợp DB đã commit và DB rollback. Giữ file cho tới khi lấy được cùng khóa media, sau đó đọc lại tham chiếu bằng câu truy vấn mới. Giữ file còn tham chiếu. File sót ở nhánh rollback qua quét theo ngưỡng tuổi nếu chưa dọn được ngay.

**Bằng chứng cần có:** File/hàng DB trước sau, failpoint ở move/insert/commit/response, đầu ra probe/decode đã loại đường dẫn nhạy cảm; temp/final không bị nhầm với audio public; dữ liệu thử dùng riêng.

<a id="tc-10"></a>

## TC-10 Ghi nhận lượt nghe

Trạng thái: `PASS` trên PostgreSQL 18.4 thử riêng (`API-08`, cookie Guest ký HMAC-SHA256 riêng, cửa sổ trượt 30 phút, tranh chấp đồng thời, rollback nguyên tử và job dọn 7 ngày). [Run TRACKS-PLAY-MOD-20261216-01](../project/status.md#tracks-play-moderation-2026-12-16).

**Đầu vào và thao tác:** API-08 listenedSeconds dưới/đủ 10/giả, trượt trước-đúng-sau 30 phút, lặp/đồng thời; user/Guest cookie ký/Guest→login, track gỡ/chủ khóa và dọn cooldown bảy ngày. Thử listenedSeconds dạng số đúng biên, số thập phân, chuỗi, số dưới 10, phiên hợp lệ/thu hồi, lỗi DB khi kiểm phiên và cookie Guest. Gửi cookie Guest sai cấu trúc hoặc chữ ký, kết hợp phiên hợp lệ, phiên hết hạn/thu hồi và sự cố DB khi kiểm phiên.

**Expected theo lựa chọn đã xác nhận:** Client >=10/server kiểm input-cooldown, chưa chứng minh nghe thật. Một lượt/track/định danh trong 30 phút từ lượt gần nhất, UUID Guest server cấp/cookie ký. Login chuyển user ID có thể thêm lượt; dedup/tăng đếm cùng transaction, lặp 200/counted:false; cooldown giữ bảy ngày, GET/HEAD không tăng.

**Kiểm tra theo DEC-017 đã xác nhận** — Chỉ nhận số JSON hữu hạn từ 10 trở lên. Trả {counted, playCount} cả khi lặp. Phiên hợp lệ dùng user ID và cần CSRF. Phiên thiếu/không hợp lệ dùng Guest nếu Origin hợp lệ. Lỗi DB kiểm phiên trả 503. Cookie soundwave_guest không có Domain, dùng HttpOnly, SameSite=Lax, Path=/api, hạn 7 ngày và tắt Secure trên HTTP local. Sau validation, cookie Guest thiếu hoặc hỏng được cấp UUID mới có chữ ký. Phiên hợp lệ ưu tiên user ID và cần CSRF. Phiên hết hạn hoặc thu hồi dùng Guest và giữ cookie phiên. Lỗi DB kiểm phiên trả 503.

**Chi tiết chưa chốt/phụ thuộc** — Chữ ký cookie Guest theo DEC-014 (`GUEST_COOKIE_SECRET_BASE64URL`); `API-08` và job dọn 7 ngày đã triển khai và kiểm chứng (`TRACKS-PLAY-MOD-20261216-01`).

**Kiểm tra theo DEC-022 đã xác nhận** — Cho hai request cùng định danh chạy đồng thời tại biên 30 phút. Chỉ một upsert ghi và chỉ tăng `play_count` một lần. Mô phỏng rollback cả cooldown và bộ đếm. Dọn hàng quá 7 ngày lúc khởi động và mỗi giờ.

**Bằng chứng cần có:** Clock điều khiển/last-counted/count trước-sau/hai request cùng lúc chỉ một lượt/Set-Cookie thay cookie Guest hỏng và kết quả đếm theo hợp đồng.

<a id="tc-11"></a>

## TC-11 Quyền quản lý tác phẩm

Trạng thái: `PASS` trên PostgreSQL 18.4 thử riêng (`API-10`, `API-11`, `API-12`, tiền kiểm sở hữu trước Multer và thay/đặt lại cover). [Run TRACKS-MEDIA-20261215-01](../project/status.md#tracks-upload-stream-2026-12-15).

**Đầu vào và thao tác:** Creator A/B/Admin, API-10 PATCH metadata/cover, API-11/12; omitted/null, đổi chủ/audio; cover mới sai/lưu lỗi/rollback/commit không rõ và hai cập nhật cover đồng thời. Thử PATCH JSON coverImage: null, multipart thay cover, Creator khác chủ và gỡ lại đúng quyền. Thử multipart có metadata hợp lệ nhưng thiếu cover, lyrics podcast rỗng và không rỗng, và theo dõi Multer khi Creator sửa track khác chủ.

**Expected theo lựa chọn đã xác nhận:** Creator chỉ sửa/gỡ của mình, Admin mọi track; my-uploads của chính user. Không đổi chủ/thay audio; omitted giữ nguyên, null chỉ trường cho phép. Cover kiểm tra ở vùng tạm → lấy advisory lock media và khóa hàng → công bố tên mới → cập nhật và commit. Lượt quét sau mới có thể xét ảnh cũ. Rollback giữ ảnh cũ, dọn ảnh mới khi đã rõ không commit/tham chiếu. Không xóa ảnh mặc định/còn tham chiếu hoặc ảnh cuối đang dùng sau hai cập nhật. Gỡ 204 không body, giữ audio/link.

**Kiểm tra theo DEC-017 đã xác nhận** — JSON coverImage: null đặt lại ảnh mặc định. Multipart thay cover sau kiểm tra. Track thuộc Creator khác trả 404. Gỡ lặp đúng quyền trả 204. Multipart thiếu cover trả 400. JSON coverImage: null đặt lại mặc định. Trim lyrics/description và đổi chuỗi rỗng thành null. Podcast chấp nhận lyrics chuẩn hóa thành null. Creator khác chủ nhận 404 trước khi ghi file tạm.

**Chi tiết chưa chốt/phụ thuộc** — `API-10/11/12` và job dọn rác media đã triển khai và kiểm chứng (`TRACKS-MEDIA-20261215-01`).

**Kiểm tra theo DEC-022 đã xác nhận** — Cho thay/đặt lại cover cạnh tranh với job quét. Job lấy cùng khóa media, kiểm lại tham chiếu và thao tác đang chạy ngay trước khi xóa. File của cover cuối cùng, ảnh mặc định và ảnh dùng chung vẫn còn.

**Bằng chứng cần có:** HTTP/DB/file trước sau, hai transaction có interleaving điều khiển, file ứng viên quét và kết quả cuối sau job; thử default/shared cover và COMMIT không rõ.

<a id="tc-12"></a>

## TC-12 Vòng đời playlist

Trạng thái: `PASS` đầy đủ trên PostgreSQL 18.4 thử riêng (`API-15`–`API-19`, biên Unicode 1/100 và 5.000 điểm mã, mô tả rỗng/`null`, sắp xếp `created_at DESC, id DESC`, gỡ lặp `204`, giữ hàng/liên kết DB và lọc track ẩn/gỡ). [Run PLAYLISTS-CRUD-20261217-01](../project/status.md#playlists-crud-2026-12-17).

**Đầu vào và thao tác:** User/playlist hoạt động, tên hợp lệ/sai, PATCH omitted/null, xóa mềm và thao tác sau xóa; API-15–API-19. Thử title/mô tả ở hai phía độ dài tối đa, mô tả chỉ có khoảng trắng/null và xóa playlist lần hai. So PlaylistSummary/PlaylistDetail, thứ tự khi created_at trùng và playlist không có track hiển thị.

**Expected theo lựa chọn đã xác nhận:** Tạo 201 gắn user, đọc/sửa 200, xóa 204 không body; không sửa playlist đã xóa; không xóa track dùng chung; restore ngoài MVP.

**Kiểm tra theo DEC-017 đã xác nhận** — Tên playlist tối đa 100 và mô tả tối đa 5.000 ký tự sau trim. Mô tả rỗng/null lưu null. Xóa lặp đúng chủ trả 204. API-15 trả PlaylistSummary[] theo created_at DESC, id DESC, không phân trang. API-16 có trackCount bằng 0. API-17 trả PlaylistDetail và tracks rỗng nếu không có nội dung hiển thị. API-18 trả PlaylistSummary với các trường nullable hiện diện.

**Phụ thuộc** — `API-15`–`API-19` đã triển khai và kiểm chứng (`PLAYLISTS-CRUD-20261217-01`).

**Bằng chứng cần có:** Luồng tạo/đọc/PATCH/xóa và hàng DB, xác nhận track/liên kết giữ nguyên khi soft delete.

<a id="tc-13"></a>

## TC-13 Thành viên và thứ tự playlist

Trạng thái: `PASS` đầy đủ trên PostgreSQL 18.4 thử riêng (`API-17`, `API-20`, `API-21`, `API-38`, thêm lặp `200`, gỡ lặp `204`, reorder mảng rỗng `[]`, `400` với đường dẫn `body.trackIds[index]`, `409 CONFLICT`, hai reorder đồng thời tuần tự, interleaving khóa chia sẻ vs độc quyền `DEC-022` và unban hiện lại ở cuối nhóm hiển thị không cần reorder). [Run PLAYLISTS-ORDER-20261217-01](../project/status.md#playlists-order-2026-12-17).

**Đầu vào và thao tác** — API-17/20/21/38, playlist có track hiển thị và ẩn. Thử thêm mới/thêm lặp/thêm track ẩn, gỡ hai lần, reorder với ID trùng hoặc sai kiểu, tập khác, mảng rỗng và hai lượt reorder hợp lệ. Thử tập thay đổi trước kiểm tra, unhide và ràng buộc lúc commit.

**Expected theo lựa chọn đã xác nhận:** Chỉ gửi mọi ID hiển thị/khóa playlist/kiểm đúng tập. Ẩn giữ liên kết ở cuối/hiện lại cuối/không count/đọc liên tục. Tập đổi 409/tải lại; hai reorder hợp lệ tuần tự/lần hoàn tất sau quyết định cuối. Từ 1/thêm cuối/gỡ đánh lại, UNIQUE kiểm commit/không trùng cặp.

API-20 thêm mới trả `201`, thêm lại track đang hiển thị trả `200` với cùng dạng `data: {playlistId, trackId, sortOrder}` và thứ tự hiện tại, thêm track không khả dụng trả `404`. API-21 trả `204` kể cả khi liên kết đã vắng, sau khi kiểm tra playlist và quyền. API-38 thành công trả `200` và `{playlistId, trackIds}` đúng thứ tự đã lưu; ID trùng hoặc sai kiểu trả `400 VALIDATION_ERROR`; tập khác trả `409 CONFLICT`. Mảng rỗng thành công khi tập hiển thị rỗng.

**Chi tiết chưa chốt/phụ thuộc** — `API-17/20/21/38` và khung đồng bộ nội bộ `syncCreatorTrackVisibility`/`syncTrackVisibility` đã triển khai và kiểm chứng đầy đủ (`PLAYLISTS-ORDER-20261217-01`).

**Kiểm tra theo DEC-022 đã xác nhận** — Cho reorder lấy khóa chia sẻ trước hoặc khóa Creator lấy khóa độc quyền trước. Sau khi khóa Creator commit, payload cũ chứa track bị ẩn trả `409`. Mở khóa khi chưa có reorder trong lúc track bị ẩn. Track hiện lại đứng sau các track đang hiển thị, các liên kết vẫn ẩn nằm phía sau. Giữ thứ tự tương đối trong từng nhóm và kiểm UNIQUE tại commit.

**Bằng chứng cần có:** Interleaving điều khiển/liên kết ẩn-thứ tự-count trước-sau/unhide/constraint commit; không MAX+1 ngoài transaction.

<a id="tc-14"></a>

## TC-14 Quyền sở hữu playlist

Trạng thái: `PASS` đầy đủ trên PostgreSQL 18.4 thử riêng (`API-15`–`API-21`, `API-38`: Listener khác chủ và Admin gọi trên playlist của A nhận `404 NOT_FOUND`, dữ liệu và liên kết giữ nguyên; Admin chỉ quản lý playlist của mình; thứ tự `Origin → Content-Type → Auth → CSRF`). [Run PLAYLISTS-ORDER-20261217-01](../project/status.md#playlists-order-2026-12-17), [Run PLAYLISTS-CRUD-20261217-01](../project/status.md#playlists-crud-2026-12-17).

**Đầu vào và thao tác:** Listener A/B và Admin; playlist A, cookie B/Admin; đọc/PATCH/xóa/thêm/gỡ/reorder. Gửi request ghi có phiên hợp lệ nhưng CSRF thiếu hoặc sai.

**Expected theo lựa chọn đã xác nhận:** Chỉ A được thao tác playlist A; Admin cũng chỉ playlist của mình. Playlist khác chủ trả 404 NOT_FOUND và dữ liệu giữ nguyên.

**Kiểm tra theo DEC-017 đã xác nhận** — CSRF thiếu hoặc sai trả 403 FORBIDDEN.

**Chi tiết chưa chốt/phụ thuộc** — Quyền sở hữu và CSRF theo [quy ước API](../api/README.md).

**Bằng chứng cần có:** Response đã che cookie, so sánh dữ liệu và liên kết trước/sau.

<a id="tc-15"></a>

## TC-15 Quản trị tài khoản

Trạng thái: `PASS` đầy đủ trên PostgreSQL 18.4 thử riêng (`API-22/23`, phân quyền Admin, cấm tự khóa/khóa Admin khác, thu hồi toàn bộ phiên, ban/unban lặp, đồng bộ thứ tự `playlist_tracks`, chặn/mở lại request audio mới qua `API-28/29` và ẩn/hiện track công khai qua `API-05/06/07/14`). [Run TRACKS-DISCOVERY-20261216-01](../project/status.md#tracks-discovery-genres-2026-12-16), [Run ADMIN-USERS-20261215-01](../project/status.md#admin-users-2026-12-15), [Run TRACKS-MEDIA-20261215-01](../project/status.md#tracks-upload-stream-2026-12-15).

**Đầu vào và thao tác:** Admin/Listener, user thường active/locked, chính Admin và Admin khác; API-22/23, login/protected/media trước/sau ban/unban. Thử Admin tự khóa, khóa Admin khác và người dùng thiếu quyền Admin gọi API-23. Chạy ban và unban hai lần trên cùng user và so mốc khóa, phiên, trạng thái hiển thị và thứ tự playlist.

**Expected theo lựa chọn đã xác nhận:** Chỉ Admin quản trị; cấm khóa chính mình/Admin khác. Khóa user thu hồi tất cả phiên, không login; khóa Creator ẩn track và chặn audio mới. Unban phải login lại và chỉ hiện track chưa gỡ riêng.

**Kiểm tra theo DEC-017 đã xác nhận** — Thiếu quyền Admin hoặc thao tác khóa bị cấm trả 403 FORBIDDEN. Ban/unban lặp trả 200 với id và deletedAt. Ban lặp giữ mốc khóa và bảo đảm không còn phiên hoạt động. Unban lặp giữ deletedAt null. Thứ tự playlist chỉ đổi khi trạng thái hiển thị thực sự đổi.

**Phụ thuộc** — Giao dịch thay đổi hiển thị theo [DEC-022](../architecture/data-model.md#playlist-visibility-transactions).

**Bằng chứng cần có:** Trạng thái user/phiên/track trước sau; quyền/HTTP trước sau và không vô tình phục hồi track gỡ.

<a id="tc-16"></a>

## TC-16 Xóa mềm và truy vấn

Trạng thái: `PASS` đầy đủ trên PostgreSQL 18.4 thử riêng (gồm xóa mềm/kiểm duyệt `API-11/26/27`, đồng bộ hiển thị qua `API-23` và nhánh đọc/xóa mềm playlist `API-15/17/18/19` giữ hàng/liên kết/file và lọc track ẩn/gỡ). [Run PLAYLISTS-CRUD-20261217-01](../project/status.md#playlists-crud-2026-12-17), [Run TRACKS-PLAY-MOD-20261216-01](../project/status.md#tracks-play-moderation-2026-12-16), [Run TRACKS-DISCOVERY-20261216-01](../project/status.md#tracks-discovery-genres-2026-12-16), [Run TRACKS-MEDIA-20261215-01](../project/status.md#tracks-upload-stream-2026-12-15).

**Đầu vào và thao tác:** Track trong playlist, user có nội dung; API-11/27 gỡ, API-05/07/17/26 đọc; API-19 xóa playlist; khóa/mở khóa chủ. Sau khi gỡ, thử lại DELETE đúng quyền và URL cover public đã lưu. So các cặp track/chủ có hoặc không có deletedAt qua cả ba giá trị status của API-26.

**Expected theo lựa chọn đã xác nhận:** Soft delete giữ hàng/liên kết/file; public/playlist loại track gỡ/chủ khóa, không tính count; Admin xem deleted theo query. Unban không sửa deleted_at track. Restore/hard delete ngoài MVP.

**Kiểm tra theo DEC-017 đã xác nhận** — Gỡ lặp đúng quyền trả 204. URL cover mặc định hoặc cover đã công bố có thể còn trả ảnh sau khi gỡ track. API-26 lọc status theo tracks.deleted_at và trả creator.deletedAt riêng. Track chưa gỡ của chủ bị khóa vẫn thuộc active trong kho kiểm duyệt.

**Phụ thuộc** — Đã triển khai và kiểm chứng đầy đủ (`PLAYLISTS-CRUD-20261217-01`, `TRACKS-PLAY-MOD-20261216-01`).

**Bằng chứng cần có:** Truy vấn/hàng/FK và file trước sau; không suy ra soft delete cascade.

<a id="tc-17"></a>

## TC-17 URL của tác phẩm đã gỡ

Trạng thái: `PASS` đầy đủ trên PostgreSQL 18.4 thử riêng (`API-28/29` Range/If-Range/preconditions/`no-store`/HEAD không body, gỡ bởi Creator `API-11`, gỡ kiểm duyệt Admin `API-27`, khóa/mở khóa qua `API-23`, mất file `503` và mất DB `503`). [Run TRACKS-PLAY-MOD-20261216-01](../project/status.md#tracks-play-moderation-2026-12-16), [Run TRACKS-MEDIA-20261215-01](../project/status.md#tracks-upload-stream-2026-12-15).

**Đầu vào và thao tác:** URL audio cũ API-28 và HEAD API-29, full/single Range, request trước/sau commit gỡ/khóa/mở khóa; track không tồn tại, file mất/không đọc được, DB ngắt; lỗi giữa stream. Thử Range sai cú pháp, ngoài file, đơn vị không hỗ trợ và If-Range không xác nhận được, cả trên track hoạt động và track đã gỡ. Thử GET và HEAD với If-Match/If-None-Match, If-Range và Range trên track khả dụng, track đã gỡ, file mất và DB lỗi.

**Expected theo lựa chọn đã xác nhận:** Mỗi request mới kiểm tra DB; track không có/gỡ/chủ khóa 404 TRACK_NOT_AVAILABLE, file mất/không đọc được 503 MEDIA_UNAVAILABLE, DB lỗi 503 SERVICE_UNAVAILABLE. Range hợp lệ ngoài file 416 + Content-Range bytes */size; sai cú pháp 400; 206 có Content-Range/Content-Length đúng đoạn, full 200 đúng kích thước; multi-range hợp lệ bỏ qua full 200. HEAD bỏ Range, không body cả lỗi. Cache-Control no-store. Lỗi trước stream JSON envelope (HEAD không body), giữa stream đóng/ghi log, không chèn JSON hoặc đổi status đã gửi. Request đã bắt đầu được hoàn tất sau gỡ/khóa; unban không phục hồi track gỡ riêng. Không tăng lượt nghe từ GET/HEAD.

**Kiểm tra theo DEC-017 đã xác nhận** — Range sai cú pháp trả 400 VALIDATION_ERROR. Khoảng hợp lệ ngoài file trả 416 RANGE_NOT_SATISFIABLE. Bỏ qua đơn vị không hỗ trợ. If-Range không xác nhận được trả full 200 khi track và file khả dụng. Response audio không phát ETag hoặc Last-Modified. `If-Match: *` cho tiếp tục với file khả dụng, tag cụ thể không khớp trả 412. `If-None-Match: *` trả 304 không body khi điều kiện trước đã qua. Khi track bị gỡ, file mất hoặc DB lỗi, 404/503 được trả trước khi đánh giá điều kiện. GET 412 có JSON lỗi, HEAD không body ở mọi status và dùng no-store.

**Phụ thuộc** — `API-28/29` đã kiểm chứng đầy đủ cùng `API-11`, `API-23` và `API-27` (`TRACKS-MEDIA-20261215-01`, `TRACKS-PLAY-MOD-20261216-01`).

**Bằng chứng cần có:** Status/header/byte và JSON lỗi, thời điểm request/commit; khẳng định HEAD không body trên từng lỗi và Range; kiểm tra URL public static không bypass và log không lộ path cho client.

<a id="tc-18"></a>

## TC-18 Vòng đời Creator

Trạng thái: `PASS` trên PostgreSQL 18.4 thử riêng qua HTTP local (`API-35/36/37/24/25`). [Run CREATOR-MODULE-20261212-01](../project/status.md#creator-module-2026-12-12).

**Đầu vào và thao tác** — API-35/36/37/24/25. Thử Listener chưa nộp, đã hoặc chưa xác minh, pending, rejected, bị khóa và Creator đã duyệt. Thử ID hồ sơ khác ID user, hai review cạnh tranh, cookie trước approve, độ dài tại và ngoài giới hạn tên kênh/lĩnh vực/bio/lý do, PATCH bỏ trường và `bio: null`.

**Expected theo lựa chọn đã xác nhận:** Một pending/user/pending bất biến/rejected nộp POST mới/lưu lịch sử; duyệt application ID/khóa hàng hồ sơ, approve role creator/quyền request kế tiếp, reject không upload. users.role nguồn quyền/creatorStatus suy ra hồ sơ; ngày nộp riêng/reviewer-ngày-lý do; PATCH kênh tên-bio không đổi quyền.

API-35 nhận tên kênh và lĩnh vực 2–100 ký tự sau trim, `bio` tối đa 1.000 hoặc `null`; trả `201` với hồ sơ `pending` và `409` khi đã có hồ sơ chờ. API-36 trả lịch sử mới nhất trước và `pagination` ở cấp ngoài; khi chưa nộp, kiểm `creatorStatus: "none"`, `channel: null` và `applications: []`. API-37 trả `200` với kênh hiện tại và xóa bio khi nhận `null`; dữ liệu lúc nộp giữ nguyên.

API-24 trả hồ sơ chờ cũ nhất trước theo `submittedAt` với `applicationId`. API-25 yêu cầu `rejectionReason` 1–500 ký tự sau trim khi từ chối và bỏ trường khi duyệt; trả `200` với hồ sơ đã cập nhật và role hiện tại, `404` khi thiếu hồ sơ và `409` khi hồ sơ đã được xử lý.

**Chi tiết chưa chốt/phụ thuộc** — Kiểm thử dùng `API-35/36/37/24/25` và `/api/auth/me`; phần upload sau duyệt đã kiểm chứng trong `TC-09`.

**Kiểm tra theo DEC-022 đã xác nhận** — Cho hai request nộp và hai Admin review cùng dữ liệu theo từng ca riêng. Có một hồ sơ pending, chỉ một review thành công và lần review sau trả `409`. Review lấy khóa Admin và người nộp theo ID trước khóa hồ sơ. Khi approve, xác nhận hồ sơ và role cùng thay đổi hoặc cùng rollback.

**Bằng chứng cần có:** Hồ sơ-history-user trước-sau/thử upload bằng phiên cũ/ID application không nhầm user/ngày nộp không lấy user.created_at.

<a id="tc-19"></a>

## TC-19 DDL, seed và fixture

Trạng thái: `NOT_RUN`.

**Đầu vào và thao tác** — Chạy `npm run migrate` trên DB thử riêng PostgreSQL 18 trống. Chạy `npm test` trên DB thử và đối chiếu catalog. Kiểm tra DDL/seed cũ ở môi trường riêng nếu có tác vụ tương ứng. Thử seed demo sau khi có bộ dữ liệu được xác nhận.

**Expected theo lựa chọn đã xác nhận** — Một migration tạo chín bảng nghiệp vụ trên DB trống. Kiểm tra catalog, email duy nhất, FK và CHECK của tài khoản/OTP, hồ sơ pending duy nhất, định danh cooldown, giới hạn track và UNIQUE vị trí playlist lúc COMMIT. Baseline khởi tạo có một dòng lịch sử. Sau khi áp migration OTP nullable, chạy lại giữ hai dòng lịch sử. Sau `down` và `up` trên DB dùng riêng, schema có thể tái hiện. Seed demo và đăng nhập sau xác minh kiểm tra riêng. [Schema khởi tạo](../architecture/data-model.md#target-model).

Nếu kiểm riêng DDL cũ, đối chiếu năm bảng, 40 cột, chín index tường minh, `sort_order DEFAULT 1` và FK/UNIQUE/CHECK/nullable theo khai báo. Kiểm tra `UPDATE deleted_at` không cascade.

**Phụ thuộc** — Seed/fixture thuộc DEC-020. Migration OTP nullable đã được kiểm chứng trên DB thử có baseline chín bảng. [Thay đổi schema local](../architecture/data-model.md#reset-request-ip-storage).

**Bằng chứng phần DDL khởi tạo** — `PASS` theo `SCHEMA-20261120-01`, PostgreSQL 18.4 thử riêng. Đã kiểm tra chín bảng, các ràng buộc trong test, áp lại, rollback và áp mới sau rollback. TC-19 đầy đủ vẫn `NOT_RUN` vì seed/demo và DDL/seed cũ chưa chạy. [Kết quả](../project/status.md#single-database-migration-2026-11-20).

**Bằng chứng phần DDL OTP nullable** — `PASS` theo `OTP-SCHEMA-20261130-01`, PostgreSQL 18.4 thử riêng. Up giữ dữ liệu và index, chấp nhận NULL. Down khi còn NULL trả SQLSTATE 23502 và giữ dữ liệu, nullability cùng lịch sử. Down khi toàn bộ giá trị khác NULL đặt lại NOT NULL. [Kết quả](../project/status.md#otp-ip-nullable-2026-11-30).

**Bằng chứng cần có:** Revision/version/log DDL-migration/rollback-dữ liệu/sequence/hash-login sau verify/manifest; không reset DB cần giữ.

<a id="tc-20"></a>

## TC-20 Hiệu năng

Trạng thái: `NOT_RUN`.

**Đầu vào và thao tác:** 1.000 track, 100 user, 200 playlist, 10 người dùng đồng thời; máy/runtime/DB/network và file mẫu theo protocol sẽ chốt.

**Expected theo lựa chọn đã xác nhận:** API đọc danh sách/tìm kiếm/playlist p95 <500 ms sau warm-up, đo 60 giây; cold start báo riêng. Bắt đầu nghe ≤1 giây là phép đo tích hợp riêng, không suy ra từ API metadata.

**Chi tiết chưa chốt/phụ thuộc:** DEC-015: cấu hình, công cụ/warm-up/request mix, phép đo percentile và start/end audio. Chưa đủ protocol để ghi PASS/FAIL định lượng. Tra [sổ DEC](../decisions/open-decisions.md) và [danh mục API](../api/README.md#contract-gaps); không tự chọn expected còn thiếu.

**Bằng chứng cần có:** Dữ liệu thô, thông số môi trường và phương pháp; không ghi mẫu JSON hoặc index là bằng chứng hiệu năng.

<a id="tc-21"></a>

## TC-21 Tái hiện môi trường và phục hồi

Phần đối chiếu COMMIT không rõ và job dọn rác media quá 24 giờ trên `MEDIA_ROOT` đạt `PASS` trên PostgreSQL 18.4 thử riêng ([Run TRACKS-MEDIA-20261215-01](../project/status.md#tracks-upload-stream-2026-12-15)). Kịch bản `TC-21` đầy đủ giữ `NOT_RUN` cho diễn tập khởi động lại toàn hệ thống.

**Đầu vào và thao tác** — Windows/PowerShell, backend và PostgreSQL local, FFmpeg/ffprobe/Sharp, thư mục tạm/chính cùng filesystem. Khởi động lại backend, phát thử audio, mô phỏng lỗi upload/cover và kiểm DB/file. Chạy cleanup với file active, soft delete, ảnh dùng chung/mặc định hoặc DB ngắt. Kiểm gửi email thật khi demo.

**Expected theo lựa chọn đã xác nhận** — Local tái hiện được, DB và media còn sau restart, audio phát từ file của máy chạy backend qua API, phiên DB chưa hết hạn còn dùng được. Khi upload/cover lỗi, đối chiếu trạng thái DB và file. Cleanup chạy lúc khởi động và mỗi 30 phút, chỉ xét file tạm hoặc không tham chiếu quá 24 giờ, bỏ thao tác active và giữ file còn tham chiếu kể cả soft delete hoặc ảnh dùng chung/mặc định. Nếu DB ngắt hoặc chưa xác minh được commit thì hoãn dọn. Chỉ xét cover cũ trong lượt quét sau commit. Job kiểm tuổi file, thao tác đang chạy và tham chiếu dưới cùng khóa media trước khi xóa. OTP demo đến email thật. Online và backup/restore thuộc hướng mở rộng.

**Chi tiết chưa chốt/phụ thuộc** — Bộ demo và fixture thuộc DEC-020. Đối chiếu COMMIT không rõ và job dọn rác media theo DEC-022 đã triển khai và kiểm chứng (`TRACKS-MEDIA-20261215-01`); diễn tập khởi động lại toàn hệ thống chờ thực hiện. [Sổ quyết định](../decisions/open-decisions.md), [API-28/29](../api/tracks.md#api-28).

**Bằng chứng cần có** — Phiên bản và cấu hình đã che bí mật, trạng thái DB/file trước và sau restart/lỗi, kết quả phát audio và email thật, log cleanup và kết quả đối chiếu commit trên môi trường thử riêng.
