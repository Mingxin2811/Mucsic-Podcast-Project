# Danh mục và quy ước API backend

Danh mục có **40 API-ID** (39 API MVP và [API-40](auth.md#api-40) `PATCH /api/auth/me/avatar` mở rộng theo [DEC-026](../decisions/open-decisions.md#dec-026)). Hợp đồng HTTP cho MVP local đã được xác nhận tại [DEC-017](../decisions/open-decisions.md#evidence-http-contract-closure-2026-11-30). Toàn bộ **40/40 API** backend đã triển khai và kiểm chứng trên PostgreSQL thử riêng (các API OTP dùng SMTP giả lập): 11 API Auth (`API-01/02/03/04/30/31/32/33/34/39/40`), 2 API quản trị tài khoản (`API-22/23`), 5 API Creator (`API-24/25/35/36/37`), 14 API module Tracks (`API-05/06/07/08/09/10/11/12/13/14/26/27/28/29`) và 8 API module Playlists (`API-15/16/17/18/19/20/21/38`). [Bằng chứng ảnh đại diện](../project/status.md#user-avatar-upload-2026-12-20), [bằng chứng thành viên và sắp xếp Playlist](../project/status.md#playlists-order-2026-12-17), [bằng chứng vòng đời Playlist](../project/status.md#playlists-crud-2026-12-17), [bằng chứng lượt nghe và kiểm duyệt](../project/status.md#tracks-play-moderation-2026-12-16), [bằng chứng khám phá và thể loại](../project/status.md#tracks-discovery-genres-2026-12-16), [bằng chứng upload và stream](../project/status.md#tracks-upload-stream-2026-12-15), [bằng chứng quản trị tài khoản](../project/status.md#admin-users-2026-12-15), [bằng chứng module Creator](../project/status.md#creator-module-2026-12-12), [bằng chứng khôi phục/đổi mật khẩu](../project/status.md#password-reset-change-2026-12-11), [bằng chứng phiên](../project/status.md#auth-sessions-2026-12-09), [bằng chứng OTP](../project/status.md#gmail-smtp-2026-12-02).

## Quy ước chung CONFIRMED

- camelCase API/snake_case SQL; email trim/lowercase, thời gian ISO 8601 UTC.
- JSON thành công `{success:true,data:...,message?:...}`; pagination ngoài data. Tạo mới 201/đọc-cập nhật 200/xóa-logout 204 không body. [OTP đăng ký](auth.md#api-01) có status riêng cho tiếp nhận và xác minh. [Yêu cầu OTP reset](auth.md#api-32) trả `202` chung cho email hợp lệ về cú pháp. [Reset](auth.md#api-33) và [đổi mật khẩu](auth.md#api-34) thành công trả `204` không body.
- JSON lỗi `{success:false,error:{code,message,details?}}`. Bảng lỗi chung áp dụng cùng các ngoại lệ đã chốt tại từng endpoint.
- Page mặc định 1, limit 10, tối đa 100. ID là số nguyên dương trong miền PostgreSQL `integer`. Query lặp, query sai, trường ngoài hợp đồng, JSON sai cú pháp và PATCH rỗng trả `400`. Chấp nhận một dấu `/` cuối URL và xử lý trực tiếp cùng route.
- JSON tối đa 128 KiB. Multipart áp dụng giới hạn riêng MP3/cover/avatar 30/5/5 MiB và từ chối phần lạ hoặc lặp. Với PATCH, bỏ trường giữ giá trị cũ. `null` chỉ xóa được trường tùy chọn đã nêu trong hợp đồng.
- Password 12–128 ký tự, giữ nguyên khoảng trắng. Đếm độ dài văn bản theo điểm mã Unicode. Trim tiêu đề track (tối đa 150), nghệ sĩ/host (100), tên playlist (100) và mô tả playlist (5.000). Mô tả playlist rỗng sau trim thành `null`. Lyrics/show notes từ chối thẻ HTML và chấp nhận văn bản như `2 < 3`. [BR-006](../requirements/business-rules.md#br-006), [BR-009](../requirements/business-rules.md#br-009).
- Mọi request ghi, gồm auth public và API-08, yêu cầu `Origin` khớp chính xác `APP_ORIGIN`. Thiếu, sai hoặc `Origin: null` trả `403 FORBIDDEN`. Request ghi dùng phiên hợp lệ gửi `X-CSRF-Token` lấy qua [API-39](auth.md#api-39). Với route yêu cầu đăng nhập, phiên không hợp lệ trả `401`. Token CSRF thiếu hoặc sai trả `403`.
- Cookie phiên `soundwave_session` dùng HttpOnly, SameSite=Lax, Path=/ và tắt Secure trên HTTP local. Cookie Guest `soundwave_guest` dùng HttpOnly, SameSite=Lax, Path=/api, hạn 7 ngày và tắt Secure trên HTTP local. Cả hai bỏ `Domain`. JWT HS256 gắn phiên DB 24 giờ, quyền lấy từ DB và chưa dùng refresh token.
- Metadata dùng `audioUrl`, đường dẫn lưu file chỉ dùng nội bộ. GET audio trả dữ liệu nhị phân ở 200/206. HEAD không body. Điều kiện HTTP, Range và mã lỗi theo [API-28/29](tracks.md#api-28).

<a id="write-request-order"></a>

### Thứ tự kiểm tra request ghi

1. Kiểm tra Origin trước. Nếu Origin và phiên đều thiếu ở route cần đăng nhập, trả `403`.
2. Kiểm tra Content-Type trên route nhận body. Kiểm tra header trước khi đọc body. Logout và DELETE không body không cần Content-Type.
3. Kiểm phiên. Thiếu phiên hợp lệ trả `401` trên route bắt buộc đăng nhập. API-08 áp dụng nhánh Guest và trả `503` nếu DB lỗi khi kiểm phiên.
4. Kiểm CSRF khi request dùng phiên hợp lệ, rồi kiểm quyền theo vai trò.
5. Kiểm tra đầu vào, gồm giới hạn khi parse body. Riêng API-10 kiểm ID, quyền sửa và sở hữu trước khi Multer ghi file tạm. Sau đó xử lý nghiệp vụ và kiểm lại quyền dưới khóa nếu ghi DB theo [DEC-022](../architecture/data-model.md#business-transactions).

<a id="common-errors"></a>

### Mã lỗi chung

| Status và code | Điều kiện |
| --- | --- |
| `400 VALIDATION_ERROR` | Input không hợp lệ. Lỗi có trường cụ thể thêm `details.fields` là mảng `{field, reason}`. `field` là đường dẫn như `body.email`, `query.page` hoặc `body.trackIds[0]`. `reason` là chuỗi mô tả lỗi. Giữ lỗi chung của OTP/mật khẩu theo API Auth. |
| `401 UNAUTHENTICATED` | Phiên thiếu hoặc không hợp lệ ở endpoint yêu cầu đăng nhập. Mọi `401` có `WWW-Authenticate: SoundwaveSession realm="Soundwave"` và `Cache-Control: no-store`. Đây là challenge riêng của Soundwave, client thực hiện đăng nhập qua API-02 để lấy cookie phiên. Lỗi login giữ nội dung chung theo API-02. |
| `403 FORBIDDEN` | Thiếu quyền theo vai trò, Origin sai/thiếu hoặc CSRF sai/thiếu. |
| `404 NOT_FOUND` | Không có tài nguyên, hoặc playlist/track nằm ngoài phạm vi sở hữu của người gọi. |
| `409 CONFLICT`, `429 RATE_LIMITED` | Áp dụng khi hợp đồng endpoint quy định. |
| `413 PAYLOAD_TOO_LARGE` | Body hoặc file vượt giới hạn. |
| `415 UNSUPPORTED_MEDIA_TYPE` | Content-Type của body không thuộc loại endpoint nhận. |
| `503 SERVICE_UNAVAILABLE` | Dịch vụ phụ thuộc không khả dụng. API-32 giữ phản hồi chung khi dịch vụ gửi OTP lỗi. |
| `500 INTERNAL_ERROR` | Lỗi bất ngờ, trả thông báo chung. |

Ví dụ lỗi trường:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu đầu vào không hợp lệ",
    "details": {
      "fields": [
        { "field": "body.email", "reason": "Email không đúng định dạng" }
      ]
    }
  }
}
```

## Danh mục endpoint hiện hành

| API | Method | Path | UC | Đặc tả |
| --- | --- | --- | --- | --- |
| [API-01](auth.md#api-01) | `POST` | `/api/auth/register` | UC01 | Trạng thái xác minh và nhánh đăng ký trùng đã chốt |
| [API-02](auth.md#api-02) | `POST` | `/api/auth/login` | UC02 | Lỗi login chung và cấu trúc user dùng chung |
| [API-03](auth.md#api-03) | `POST` | `/api/auth/logout` | UC02 | Thu hồi phiên hiện tại, phiên không hợp lệ trả 401 |
| [API-04](auth.md#api-04) | `GET` | `/api/auth/me` | UC01, UC02 | Cấu trúc user dùng chung với login |
| [API-05](tracks.md#api-05) | `GET` | `/api/tracks` | UC03, UC04 | TrackSummary có phân trang |
| [API-06](tracks.md#api-06) | `GET` | `/api/tracks/trending` | UC03 | Hai nhóm TrackSummary, limit theo nhóm |
| [API-07](tracks.md#api-07) | `GET` | `/api/tracks/:id` | UC04, UC05, UC06 | TrackDetail và chính sách hiển thị public |
| [API-08](tracks.md#api-08) | `POST` | `/api/tracks/:id/play` | UC05 | Origin/CSRF theo phiên, số hữu hạn và response đếm |
| [API-09](tracks.md#api-09) | `POST` | `/api/tracks` | UC08 | Multipart, lỗi media và TrackDetail |
| [API-10](tracks.md#api-10) | `PATCH` | `/api/tracks/:id` | UC09 | JSON hoặc multipart, đặt lại cover và TrackDetail |
| [API-11](tracks.md#api-11) | `DELETE` | `/api/tracks/:id` | UC09 | Xóa mềm và gỡ lặp đúng quyền trả 204 |
| [API-12](tracks.md#api-12) | `GET` | `/api/tracks/my-uploads` | UC09 | TrackSummary của người gọi, có phân trang |
| [API-13](genres.md#api-13) | `GET` | `/api/genres` | UC04 | Genre theo ID tăng dần, không phân trang |
| [API-14](genres.md#api-14) | `GET` | `/api/genres/:slug` | UC04 | Slug kebab-case, Genre và TrackSummary có phân trang |
| [API-15](playlists.md#api-15) | `GET` | `/api/playlists` | UC07 | PlaylistSummary theo thời gian giảm dần, không phân trang |
| [API-16](playlists.md#api-16) | `POST` | `/api/playlists` | UC07 | PlaylistSummary với trackCount bằng 0 |
| [API-17](playlists.md#api-17) | `GET` | `/api/playlists/:id` | UC07 | PlaylistDetail và track hiển thị liên tục |
| [API-18](playlists.md#api-18) | `PATCH` | `/api/playlists/:id` | UC07 | PlaylistSummary sau cập nhật |
| [API-19](playlists.md#api-19) | `DELETE` | `/api/playlists/:id` | UC07 | Xóa mềm và gỡ lặp đúng chủ trả 204 |
| [API-20](playlists.md#api-20) | `POST` | `/api/playlists/:id/tracks` | UC07 | Thêm mới, thêm lặp và track không khả dụng đã chốt |
| [API-21](playlists.md#api-21) | `DELETE` | `/api/playlists/:id/tracks/:trackId` | UC07 | Gỡ thành công và gỡ lặp trả 204 |
| [API-22](admin.md#api-22) | `GET` | `/api/admin/users` | UC10 | Tài khoản quản trị có phân trang |
| [API-23](admin.md#api-23) | `PATCH` | `/api/admin/users/:id/status` | UC10 | Ban/unban kể cả lặp trả id và deletedAt |
| [API-24](admin.md#api-24) | `GET` | `/api/admin/creators/pending` | UC12 | Response theo hồ sơ, hồ sơ cũ nhất trước |
| [API-25](admin.md#api-25) | `PATCH` | `/api/admin/creators/:id/review` | UC12 | Body, lý do từ chối và status chính đã chốt |
| [API-26](admin.md#api-26) | `GET` | `/api/admin/tracks` | UC11 | Kho kiểm duyệt có phân trang, trạng thái track và chủ riêng |
| [API-27](admin.md#api-27) | `DELETE` | `/api/admin/tracks/:id` | UC11 | Xóa mềm và gỡ lặp đúng quyền trả 204 |
| [API-28](tracks.md#api-28) | `GET` | `/api/tracks/:id/audio` | UC05 | Điều kiện HTTP, Range, If-Range và no-store |
| [API-29](tracks.md#api-29) | `HEAD` | `/api/tracks/:id/audio` | UC05 | Điều kiện HTTP, bỏ Range, không body |
| [API-30](auth.md#api-30) | `POST` | `/api/auth/verify-email` | UC01 | JSON và status xác minh đã chốt |
| [API-31](auth.md#api-31) | `POST` | `/api/auth/resend-verification` | UC01 | JSON và status gửi lại đã chốt |
| [API-32](auth.md#api-32) | `POST` | `/api/auth/forgot-password` | UC02 | Body và JSON phản hồi chung đã chốt |
| [API-33](auth.md#api-33) | `POST` | `/api/auth/reset-password` | UC02 | Body/status chính và lỗi xác minh chung đã chốt |
| [API-34](auth.md#api-34) | `POST` | `/api/auth/change-password` | UC02 | 204 và xóa cookie khi thành công |
| [API-35](creator-applications.md#api-35) | `POST` | `/api/creator-applications` | UC12 | Body, giới hạn trường và response đã chốt |
| [API-36](creator-applications.md#api-36) | `GET` | `/api/creator-applications/me` | UC12 | Lịch sử phân trang, mới nhất trước |
| [API-37](creator-applications.md#api-37) | `PATCH` | `/api/creator/channel` | UC12 | PATCH tên kênh và bio, trả thông tin kênh hiện tại |
| [API-38](playlists.md#api-38) | `PATCH` | `/api/playlists/:id/order` | UC07 | Thứ tự trả về, validation và lỗi khác tập đã chốt |
| [API-39](auth.md#api-39) | `GET` | `/api/auth/csrf` | UC02 | JSON token, no-store và 401 đã chốt |
| [API-40](auth.md#api-40) | `PATCH` | `/api/auth/me/avatar` | UC02 | Multipart thay avatar 512×512 hoặc JSON đặt lại mặc định (`DEC-026`) |

<a id="response-models"></a>

## Cấu trúc response dùng chung

Mọi trường được liệt kê là bắt buộc xuất hiện. Trường cho phép `null` vẫn xuất hiện với giá trị `null` khi thiếu. Thời gian là chuỗi ISO 8601 UTC. `avatarUrl` và `coverImagePath` là chuỗi URL ảnh. Khi không có ảnh riêng, trả `/uploads/images/default-avatar.png`, `/uploads/images/default-cover.png` hoặc `/uploads/images/default-playlist.png` theo loại tài nguyên.

| Cấu trúc | Trường và kiểu |
| --- | --- |
| TrackSummary | `id`, `duration`, `playCount` là số nguyên. `title`, `artistName`, `coverImagePath`, `createdAt` là chuỗi. `trackType` là `music` hoặc `podcast`. `audioUrl` là chuỗi URL `/api/tracks/:id/audio`. `genre` gồm `id` số nguyên, `name` và `slug` chuỗi. `creator` gồm `id` số nguyên, `username` chuỗi và `channelName` chuỗi hoặc null. |
| TrackDetail | TrackSummary cộng `lyrics` và `description` là chuỗi hoặc null. Podcast có `lyrics: null`. |
| PlaylistSummary | `id`, `trackCount` là số nguyên. `title`, `coverImagePath`, `createdAt` là chuỗi. `description` là chuỗi hoặc null. `trackCount` chỉ đếm track đang hiển thị. |
| PlaylistDetail | PlaylistSummary cộng mảng `tracks`. Mỗi track gồm `id`, `duration`, `playCount`, `sortOrder` là số nguyên, `title`, `artistName`, `coverImagePath`, `audioUrl`, `addedAt` là chuỗi và `trackType` là `music` hoặc `podcast`. `sortOrder` liên tục từ 1 theo tập hiển thị. |
| Genre | `id` là số nguyên. `name` và `slug` là chuỗi. `description` là chuỗi hoặc null. |

<a id="endpoint-responses"></a>

### Response thành công đã xác nhận cho 15 endpoint

`pagination` ở cấp ngoài `data` khi được nêu, gồm `page`, `limit`, `total` là số nguyên. Danh sách rỗng trả mảng rỗng.

| API | Status | `data` | Phân trang |
| --- | --- | --- | --- |
| [API-05](tracks.md#api-05) | 200 | TrackSummary[] | Có |
| [API-06](tracks.md#api-06) | 200 | `{music: TrackSummary[], podcasts: TrackSummary[]}` | Limit theo nhóm |
| [API-07](tracks.md#api-07) | 200 | TrackDetail | Không |
| [API-09](tracks.md#api-09) | 201 | TrackDetail | Không |
| [API-10](tracks.md#api-10) | 200 | TrackDetail | Không |
| [API-12](tracks.md#api-12) | 200 | TrackSummary[] | Có |
| [API-13](genres.md#api-13) | 200 | Genre[] | Không |
| [API-14](genres.md#api-14) | 200 | `{genre: Genre, tracks: TrackSummary[]}` | Có |
| [API-15](playlists.md#api-15) | 200 | PlaylistSummary[] | Không |
| [API-16](playlists.md#api-16) | 201 | PlaylistSummary với `trackCount: 0` | Không |
| [API-17](playlists.md#api-17) | 200 | PlaylistDetail | Không |
| [API-18](playlists.md#api-18) | 200 | PlaylistSummary | Không |
| [API-22](admin.md#api-22) | 200 | Mảng tài khoản quản trị theo API-22 | Có |
| [API-23](admin.md#api-23) | 200 | `{id, deletedAt}` với `deletedAt` là chuỗi hoặc null | Không |
| [API-26](admin.md#api-26) | 200 | Mảng track kiểm duyệt theo API-26 | Có |
| [API-40](auth.md#api-40) | 200 | Cấu trúc user dùng chung với API-02/API-04 (`Cache-Control: no-store`) | Không |

<a id="contract-gaps"></a>

## Quyết định liên quan và hiện trạng triển khai

DEC-017 đã `ACCEPTED` cho hợp đồng HTTP local và DEC-026 đã `ACCEPTED` cho `API-40`. Hai migration và trọn bộ **40/40 API** backend (11 API Auth, 2 API Admin Users, 5 API Creator, 14 API Tracks và 8 API Playlists) đã triển khai và kiểm chứng trên DB thử. [DEC-022](../decisions/open-decisions.md#dec-022) chốt giao dịch và phục hồi file. Điều kiện đo thuộc DEC-015, bộ demo thuộc DEC-020 và quản trị dự án thuộc DEC-016. [Hiện trạng](../project/status.md#user-avatar-upload-2026-12-20), [truy xuất](../requirements/traceability.md), [kiểm thử](../testing/acceptance.md).
