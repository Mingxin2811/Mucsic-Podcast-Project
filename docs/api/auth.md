# API auth

Hợp đồng HTTP local xác nhận ngày 30/11/2026 theo [DEC-017](../decisions/open-decisions.md#dec-017). Ví dụ minh họa hợp đồng.

<a id="api-01"></a>

## API-01 Đăng ký tài khoản

`POST /api/auth/register`

- Hợp đồng local `CONFIRMED`. Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng và SMTP giả lập. [Bằng chứng](../project/status.md#gmail-smtp-2026-12-02).
- Mục tiêu và UC: [UC01](../requirements/use-cases.md#uc01).
- Quyền đang được mô tả: `Public`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-002](../requirements/business-rules.md#br-002), [BR-003](../requirements/business-rules.md#br-003). Dữ liệu: [users](../architecture/data-model.md#users).
- Quyết định liên quan: [DEC-002](../decisions/open-decisions.md#dec-002), [DEC-003](../decisions/open-decisions.md#dec-003), [DEC-007](../decisions/open-decisions.md#dec-007), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-022](../decisions/open-decisions.md#dec-022).

### Đầu vào đang được mô tả

CONFIRMED: `{username,email,password}` để tạo Listener. Username 2–50 ký tự sau trim, cho phép trùng. Email trim/lowercase và duy nhất. Password 12–128 ký tự, cho khoảng trắng và giữ nguyên khi xác minh. Hồ sơ Creator có luồng riêng. [Schema khởi tạo](../architecture/data-model.md#initial-auth-schema).

### Đầu ra đã xác nhận

Trả `201` khi tạo tài khoản chờ xác minh, `202` khi bắt đầu lại đủ điều kiện. Cả hai trả `{"success":true,"data":{"emailVerified":false}}`, kể cả khi kết quả gửi chưa rõ. Người dùng xác minh qua API-30 rồi đăng nhập riêng. [Xác nhận DEC-005](../decisions/open-decisions.md#evidence-api-contracts-2026-11-22).

### Lỗi đang được mô tả

- `409 CONFLICT` khi email đã xác minh hoặc khi email chưa xác minh và chưa đủ 24 giờ để bắt đầu lại. Chỉ nhánh chưa xác minh này thêm `error.details.nextAction: "resendVerification"` để client chuyển sang API-31.
- `429 RATE_LIMITED` kèm `Retry-After` khi vượt hạn mức năm lượt cấp mã/email/giờ hoặc chưa đủ khoảng cách 60 giây giữa hai lượt.
- `503 SERVICE_UNAVAILABLE` khi xác định gửi lỗi. Tài khoản vẫn chờ xác minh.
- `400` khi đầu vào sai, theo quy ước validation. Lỗi DB không khả dụng và lỗi bất ngờ dùng [mã chung](README.md#common-errors).

### Tác động dữ liệu và giới hạn

CONFIRMED: đăng ký Listener với `email_verified_at` là `NULL`. Sau 24 giờ kể từ lượt cấp mã gần nhất, tài khoản chưa xác minh có thể bắt đầu lại trên cùng bản ghi, cập nhật tên và mật khẩu, vô hiệu hóa mã cũ còn hiệu lực và cấp mã mới trong cùng transaction. Áp hạn mức chung với API-31. [Vòng đời OTP](../architecture/security-and-media.md#otp-delivery).

Kiểm thử dự kiến: [TC-01](../testing/acceptance.md#tc-01), [TC-02](../testing/acceptance.md#tc-02).

<a id="api-02"></a>

## API-02 Đăng nhập

`POST /api/auth/login`

- Hợp đồng local `CONFIRMED`. Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng. [Bằng chứng](../project/status.md#auth-sessions-2026-12-09).
- Mục tiêu và UC: [UC02](../requirements/use-cases.md#uc02).
- Quyền đang được mô tả: `Public`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-003](../requirements/business-rules.md#br-003). Dữ liệu: [users](../architecture/data-model.md#users).
- Quyết định liên quan: [DEC-006](../decisions/open-decisions.md#dec-006), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-020](../decisions/open-decisions.md#dec-020).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
{
  "email": "string (bắt buộc)",
  "password": "string (bắt buộc)"
}
```

### Đầu ra

Mã thành công: 200 OK.

Trả envelope JSON với `data` là [cấu trúc user dùng chung với API-04](#api-04) và cấp cookie phiên. JWT chỉ truyền qua cookie.

### Lỗi

- `400 VALIDATION_ERROR` khi input không hợp lệ.
- `401 UNAUTHENTICATED` có challenge và no-store theo [mã lỗi chung](README.md#common-errors), dùng cùng thông báo khi email không tồn tại, mật khẩu sai, tài khoản chưa xác minh hoặc bị khóa.
- Origin, Content-Type và lỗi dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: email đã xác minh, user hoạt động và mật khẩu đúng thì tạo phiên độc lập và JWT HS256 24 giờ tuyệt đối. Cookie `soundwave_session` mang JWT. Login kiểm tra lại hash và trạng thái dưới khóa hàng user trước khi tạo phiên. Cookie và Origin theo [quy ước API](README.md). [Giao dịch auth](../architecture/security-and-media.md#auth-transaction-order).

Kiểm thử dự kiến: [TC-03](../testing/acceptance.md#tc-03), [TC-05](../testing/acceptance.md#tc-05).

<a id="api-03"></a>

## API-03 Đăng xuất

`POST /api/auth/logout`

- Hợp đồng local `CONFIRMED`. Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng. [Bằng chứng](../project/status.md#auth-sessions-2026-12-09).
- Mục tiêu và UC: [UC02](../requirements/use-cases.md#uc02).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB)`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-003](../requirements/business-rules.md#br-003). Dữ liệu: [users](../architecture/data-model.md#users).
- Quyết định liên quan: [DEC-006](../decisions/open-decisions.md#dec-006), [DEC-017](../decisions/open-decisions.md#dec-017).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Không có body. Dùng cookie phiên, X-CSRF-Token và Origin theo [quy ước API](README.md).
```

### Đầu ra minh họa

**CONFIRMED: HTTP 204 No Content, không body và không JSON envelope.** Xóa cookie với cùng host và Path=/ theo [quy ước API](README.md).

### Lỗi

- `401 UNAUTHENTICATED` khi phiên thiếu, hết hạn, đã mất hoặc thu hồi, kể cả khi gửi lại logout.
- `403 FORBIDDEN` khi Origin hoặc CSRF không hợp lệ.
- Lỗi dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: thu hồi auth_sessions hiện tại và xóa cookie; phiên thiết bị khác tiếp tục. Thành công 204 không body. Việc thu hồi phiên diễn ra trên DB.

Kiểm thử dự kiến: [TC-05](../testing/acceptance.md#tc-05).

<a id="api-04"></a>

## API-04 Thông tin tài khoản hiện tại

`GET /api/auth/me`

- Hợp đồng local `CONFIRMED`. Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng. [Bằng chứng](../project/status.md#auth-sessions-2026-12-09).
- Mục tiêu và UC: [UC01](../requirements/use-cases.md#uc01), [UC02](../requirements/use-cases.md#uc02).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB)`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-001](../requirements/business-rules.md#br-001), [BR-003](../requirements/business-rules.md#br-003). Dữ liệu: [users](../architecture/data-model.md#users).
- Quyết định liên quan: [DEC-005](../decisions/open-decisions.md#dec-005), [DEC-006](../decisions/open-decisions.md#dec-006), [DEC-017](../decisions/open-decisions.md#dec-017).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Không có body. Đọc cookie phiên theo [quy ước API](README.md).
```

### Đầu ra

Mã thành công: 200 OK.

API-02 và API-04 dùng chung `data` gồm `id`, `username`, `email`, `role`, `creatorStatus`, `channelName`, `bio`, `avatarUrl` và `createdAt`. `channelName` và `bio` lấy từ hồ sơ `approved` của user. Khi chưa có hồ sơ được duyệt, trả cả hai trường là `null`, kể cả với Admin. `avatarUrl` dùng ảnh mặc định khi thiếu.

```json
{
  "success": true,
  "data": {
    "id": 2,
    "username": "Sơn Tùng M-TP",
    "email": "sontung@mtp.vn",
    "role": "creator",
    "creatorStatus": "approved",
    "channelName": "M-TP Official",
    "bio": "Kênh phát hành âm nhạc chính thức...",
    "avatarUrl": "/uploads/images/sontung-avatar.png",
    "createdAt": "2026-10-05T08:00:00Z"
  }
}
```

### Lỗi

- `401 UNAUTHENTICATED` khi phiên hoặc user không còn hợp lệ.
- `503 SERVICE_UNAVAILABLE` khi DB không khả dụng. Lỗi bất ngờ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: đọc user/quyền hiện tại từ DB qua phiên, không dùng role trong JWT. Phiên/user không còn hợp lệ không được qua xác thực; phiên thu hồi/hết hạn trả 401. Không tạo route users/profile trùng nghiệp vụ. Cấu trúc user dùng chung tại phần Đầu ra.

Kiểm thử dự kiến: [TC-03](../testing/acceptance.md#tc-03), [TC-05](../testing/acceptance.md#tc-05).

<a id="api-30"></a>

## API-30 Xác minh email

`POST /api/auth/verify-email`

Hợp đồng local `CONFIRMED`. Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng và SMTP giả lập. [Xác nhận](../decisions/open-decisions.md#evidence-api-contracts-2026-11-22), [BR-003](../requirements/business-rules.md#br-003), [bằng chứng](../project/status.md#gmail-smtp-2026-12-02).

Public, JSON và kiểm Origin. Body `{email,otp,password}`. `password` phải khớp mật khẩu của lần đăng ký hiện tại. Khi mã sáu số còn hạn, đúng và chưa dùng, xác minh ghi `email_verified_at` và đánh dấu mã đã dùng trong cùng transaction rồi trả `200` với `{"success":true,"data":{"emailVerified":true}}`. User đăng nhập riêng. Mã hạn năm phút và bị vô hiệu hóa ở lần nhập sai thứ ba theo BR-003.

Mật khẩu không khớp hoặc OTP sai, hết hạn, đã dùng hoặc bị thay trả `400 VALIDATION_ERROR`. Chỉ tăng bộ đếm sai OTP khi mật khẩu đúng và OTP được đối chiếu cho kết quả sai. Với mã còn hiệu lực ở trạng thái `reserved`, trong 15 giây đầu trả `409 CONFLICT` kèm `error.details.retryAfterSeconds` và giữ nguyên số lần sai. Từ mốc 15 giây, lần xác minh có thể chuyển mã còn hiệu lực sang `unknown` rồi kiểm mã. Áp dụng [mã lỗi chung](README.md#common-errors) cho các lỗi hạ tầng hoặc giao thức. [Giao dịch auth](../architecture/security-and-media.md#auth-transaction-order), [TC-02](../testing/acceptance.md#tc-02).

<a id="api-31"></a>

## API-31 Gửi lại OTP đăng ký

`POST /api/auth/resend-verification`

Hợp đồng local `CONFIRMED`. Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng và SMTP giả lập. [Xác nhận](../decisions/open-decisions.md#evidence-api-contracts-2026-11-22), [BR-003](../requirements/business-rules.md#br-003), [bằng chứng](../project/status.md#gmail-smtp-2026-12-02).

Public, JSON và kiểm Origin. Body `{email,password}`. User phải chưa xác minh và mật khẩu phải khớp lần đăng ký hiện tại. Sai mật khẩu trả `400 VALIDATION_ERROR`. Khi cấp mã mới, vô hiệu hóa mã cũ. Trả `202` với `{"success":true,"data":{"emailVerified":false}}` khi tiếp nhận, kể cả khi kết quả gửi chưa rõ. API-31 dùng chung hạn mức với API-01. Vượt năm lượt cấp mã/email/giờ hoặc chưa đủ 60 giây trả `429 RATE_LIMITED` kèm `Retry-After`. Lỗi gửi xác định trả `503 SERVICE_UNAVAILABLE` và user tiếp tục chờ xác minh. [Vòng đời OTP](../architecture/security-and-media.md#otp-delivery), [TC-02](../testing/acceptance.md#tc-02).

<a id="api-32"></a>

## API-32 Yêu cầu OTP reset

`POST /api/auth/forgot-password`

- Hợp đồng local `CONFIRMED`. Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng và SMTP giả lập. [Xác nhận](../decisions/open-decisions.md#evidence-password-reset-otp-2026-11-21), [bằng chứng](../project/status.md#password-reset-change-2026-12-11).

Public, JSON và kiểm Origin. Body `{email}`. Kiểm tra cú pháp email theo quy ước validation. Hạn mức cấp mã theo email của API-32 tách riêng khỏi đăng ký.

Với email hợp lệ về cú pháp, trả cùng `202`, cùng body và thời gian phản hồi tương đương dù email có tồn tại hay không, tài khoản đã xác minh hoặc bị khóa, hạn mức cấp mã theo email đã hết hay dịch vụ gửi OTP báo lỗi hoặc timeout. Body dùng `data: null` và một `message` chung cho mọi nhánh. Chỉ cấp mã cho tài khoản đã xác minh, chưa khóa và còn hạn mức năm lượt/email/giờ, với ít nhất 60 giây giữa hai lượt. Hạn mức theo IP thuộc hướng mở rộng tương lai. [Xác nhận local](../decisions/open-decisions.md#evidence-local-runtime-2026-11-22), [vòng đời OTP](../architecture/security-and-media.md#otp-delivery), [TC-04](../testing/acceptance.md#tc-04).

```json
{
  "success": true,
  "data": null,
  "message": "Nếu tài khoản đủ điều kiện, bạn sẽ nhận được mã khôi phục."
}
```

<a id="api-33"></a>

## API-33 Reset bằng OTP

`POST /api/auth/reset-password`

- Hợp đồng local `CONFIRMED`. Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng và SMTP giả lập. [Xác nhận](../decisions/open-decisions.md#evidence-password-reset-otp-2026-11-21), [bằng chứng](../project/status.md#password-reset-change-2026-12-11).

Public, JSON và kiểm Origin. Body `{email,otp,newPassword}`. Giữ nguyên password 12–128 ký tự. User đã xác minh, chưa khóa và có OTP reset hợp lệ được đổi hash scrypt, đánh dấu mã đã dùng và thu hồi mọi phiên trong một transaction. Trả `204` không body. User đăng nhập riêng sau reset.

Dùng chung `400 VALIDATION_ERROR` cho tài khoản không đủ điều kiện, mã sai, hết hạn, đã dùng, bị thay hoặc mã còn `reserved` trong 15 giây đầu. Nhánh đang chờ yêu cầu thử lại và giữ nguyên số lần sai. Từ mốc 15 giây, có thể chuyển mã còn hiệu lực sang `unknown` rồi kiểm mã với hạn ban đầu. Lỗi hạ tầng và giao thức theo [quy ước API](README.md). [Giao dịch auth](../architecture/security-and-media.md#auth-transaction-order), [TC-04](../testing/acceptance.md#tc-04).

<a id="api-34"></a>

## API-34 Đổi mật khẩu

`POST /api/auth/change-password`

- Hợp đồng local `CONFIRMED`. Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng. [Xác nhận](../decisions/open-decisions.md#evidence-api-contracts-2026-11-22), [quy ước](README.md), [BR-003](../requirements/business-rules.md#br-003), [bằng chứng](../project/status.md#password-reset-change-2026-12-11).

Auth qua cookie/phiên hiện tại, `X-CSRF-Token` và Origin. Body `{currentPassword,newPassword}`. Sai mật khẩu hiện tại trả `400 VALIDATION_ERROR`. Khi đổi mật khẩu và thu hồi mọi phiên thành công, trả `204` không body và xóa cookie phiên hiện tại. User đăng nhập lại. [Giao dịch auth](../architecture/security-and-media.md#auth-transaction-order), [TC-04](../testing/acceptance.md#tc-04)/[TC-05](../testing/acceptance.md#tc-05).

<a id="api-39"></a>

## API-39 Lấy CSRF token

`GET /api/auth/csrf`

Hợp đồng local `CONFIRMED`. Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng. [Xác nhận](../decisions/open-decisions.md#evidence-api-contracts-2026-11-22), [quy ước](README.md), [BR-003](../requirements/business-rules.md#br-003), [bằng chứng](../project/status.md#auth-sessions-2026-12-09).

Protected API đọc phiên hiện tại. Trả `200` với `data: {csrfToken}` và header `Cache-Control: no-store`. Giá trị `csrfToken` là 32 byte lưu cùng phiên, mã hóa base64url, ổn định trong phiên. Client gửi giá trị này qua `X-CSRF-Token` cho request ghi cần xác thực. Thiếu phiên, phiên hết hạn hoặc đã thu hồi trả `401 UNAUTHENTICATED`. Xem [quy ước API](README.md) cho request ghi dùng token. [TC-03](../testing/acceptance.md#tc-03)/[TC-05](../testing/acceptance.md#tc-05).

<a id="api-40"></a>

## API-40 Cập nhật hoặc đặt lại ảnh đại diện

`PATCH /api/auth/me/avatar`

- Hợp đồng local `CONFIRMED` theo [DEC-026](../decisions/open-decisions.md#dec-026) và [ADR-0015](../decisions/adr-0015-user-avatar-upload-and-shared-media.md). Triển khai `PRESENT`, kiểm chứng `PASS` qua HTTP với DB thử riêng. [Bằng chứng](../project/status.md#user-avatar-upload-2026-12-20).
- Mục tiêu và UC: [UC02](../requirements/use-cases.md#uc02).
- Quyền: `Auth(cookie JWT + phiên DB)` — mọi tài khoản đã xác minh và chưa bị khóa (`listener`, `creator`, `admin`) chỉ cập nhật ảnh đại diện của chính mình.
- Quy tắc: [BR-003](../requirements/business-rules.md#br-003), [BR-005](../requirements/business-rules.md#br-005), [BR-007](../requirements/business-rules.md#br-007). Dữ liệu: [users](../architecture/data-model.md#users).

### Đầu vào

Áp dụng thứ tự kiểm tra request ghi `Origin → Content-Type → Session → CSRF → Validation` ([quy ước API](README.md#write-request-order)). Chấp nhận một dấu `/` cuối URL, không nhận tham số query.

- **Tải lên hoặc thay ảnh đại diện** (`Content-Type: multipart/form-data`): bắt buộc đúng một phần tệp tên `avatar` (định dạng JPG/PNG, tối đa 5 MiB, mỗi cạnh ≤ 4.096 px và tổng ≤ 16 triệu pixel). Từ chối mọi trường văn bản hoặc phần tệp lạ/lặp.
- **Đặt lại ảnh mặc định** (`Content-Type: application/json`): body chính xác `{"avatar": null}`. Từ chối body rỗng, giá trị khác `null` hoặc trường lạ.

### Đầu ra

Mã thành công: `200 OK` kèm `Cache-Control: no-store`. Trả envelope JSON `{success: true, message, data}` với `data` là [cấu trúc user dùng chung của API-02/API-04](#api-04). Sau khi đặt lại mặc định, `users.avatar_url` lưu `NULL` và `data.avatarUrl` trả `/uploads/images/default-avatar.png`.

### Lỗi

- `400 VALIDATION_ERROR`: thiếu tệp `avatar`, trường/query lạ, JSON sai cú pháp hoặc không phải `{"avatar": null}`, đuôi/MIME mâu thuẫn với nội dung thực tế, ảnh hỏng hoặc vượt quá 4.096 px mỗi cạnh / 16 triệu pixel.
- `401 UNAUTHENTICATED`: phiên thiếu, hết hạn, đã thu hồi hoặc tài khoản bị khóa/chưa xác minh (kèm `WWW-Authenticate` và `Cache-Control: no-store`).
- `403 FORBIDDEN`: `Origin` không khớp `APP_ORIGIN` hoặc `X-CSRF-Token` thiếu/sai.
- `413 PAYLOAD_TOO_LARGE`: tệp ảnh vượt quá 5 MiB hoặc JSON vượt quá 128 KiB.
- `415 UNSUPPORTED_MEDIA_TYPE`: `Content-Type` không phải `multipart/form-data` hoặc `application/json`.
- `503 SERVICE_UNAVAILABLE`: hết giới hạn 2 tác vụ xử lý media đồng thời, Sharp quá thời gian 15 giây hoặc PostgreSQL không khả dụng.

### Tác động dữ liệu và vòng đời file

Sharp tự xoay theo EXIF, loại bỏ metadata EXIF và resize vuông `512×512` (`fit: 'cover'`, tâm ảnh), xuất JPEG (chất lượng 85) hoặc PNG với tên UUID vào `MEDIA_ROOT/images/` và phục vụ công khai qua `/uploads/images/<uuid>.<ext>`. Giao dịch DB lấy khóa advisory media trước khi khóa hàng `users` (`FOR UPDATE`), kiểm tra lại trạng thái tài khoản, công bố file chính thức cùng filesystem và cập nhật `users.avatar_url`. Khi rollback chắc chắn, xóa ngay file mới; khi mất kết nối DB lúc commit, giữ file và đối chiếu tham chiếu DB dưới khóa media trước khi xóa. Ảnh đại diện cũ được job dọn rác thu hồi sau 24 giờ khi không còn tham chiếu; không xóa `default-avatar.png`. [Xác thực và media](../architecture/security-and-media.md#file-lifecycle).
