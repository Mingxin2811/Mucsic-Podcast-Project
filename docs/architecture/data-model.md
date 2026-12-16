# Mô hình dữ liệu: DDL hiện có và đích đã chọn

Phạm vi quan sát: [schema.sql](../../database/schema.sql), chưa thực thi. Bảng này ghi **đúng DDL hiện có**, không phê duyệt schema đích. Database đích đã chọn PostgreSQL 18 tại [DEC-013](../decisions/open-decisions.md#dec-013); thay đổi ràng buộc ở [DEC-022](../decisions/open-decisions.md#dec-022).

## ERD của DDL hiện có

```mermaid
erDiagram
    users ||--o{ tracks : creator_id
    users ||--o{ playlists : user_id
    genres ||--o{ tracks : genre_id
    playlists ||--o{ playlist_tracks : playlist_id
    tracks ||--o{ playlist_tracks : track_id
    users {
        int id PK
        varchar email UK
        varchar role
        varchar creator_status
        timestamp deleted_at
    }
    genres {
        int id PK
        varchar name UK
        varchar slug UK
    }
    tracks {
        int id PK
        int creator_id FK
        int genre_id FK
        varchar track_type
        timestamp deleted_at
    }
    playlists {
        int id PK
        int user_id FK
        timestamp deleted_at
    }
    playlist_tracks {
        int playlist_id PK, FK
        int track_id PK, FK
        int sort_order
    }
```

Sơ đồ thể hiện khóa và quan hệ; các bảng bên dưới là từ điển đầy đủ. Một track có đúng một creator và một genre theo FK NOT NULL; bảng liên kết biểu diễn quan hệ nhiều–nhiều playlist/track.

<a id="users"></a>

## USERS

| Cột | Kiểu SQL | NULL | Default/ràng buộc | Ý nghĩa |
| --- | --- | --- | --- | --- |
| id | SERIAL | Không | PK | Định danh tự tăng |
| username | VARCHAR(50) | Không | Không default | Tên hiển thị; không UNIQUE |
| email | VARCHAR(100) | Không | UNIQUE | Email; DDL chưa chuẩn hóa chữ hoa/thường |
| password_hash | VARCHAR(255) | Không | Không default | Chuỗi hash; không có CHECK thuật toán |
| role | VARCHAR(20) | Không | `'listener'`; CHECK listener/creator/admin | Vai trò |
| creator_status | VARCHAR(20) | Không | `'none'`; CHECK none/pending/approved/rejected | Trạng thái hồ sơ |
| channel_name | VARCHAR(100) | Có | NULL | Tên kênh/nghệ danh |
| bio | TEXT | Có | NULL | Giới thiệu kênh |
| avatar_url | VARCHAR(255) | Có | `'/uploads/images/default-avatar.png'` | Tham chiếu ảnh |
| created_at | TIMESTAMP | Không | CURRENT_TIMESTAMP | Thời điểm tạo tài khoản |
| deleted_at | TIMESTAMP | Có | NULL | Thời điểm khóa/xóa mềm |

Không có ngày nộp hồ sơ, lý do từ chối, người review hoặc lịch sử review. Những dữ liệu này thuộc [DEC-007](../decisions/open-decisions.md#dec-007). SQL cũng chưa ràng buộc quan hệ role–creator_status.

<a id="genres"></a>

## GENRES

| Cột | Kiểu SQL | NULL | Default/ràng buộc | Ý nghĩa |
| --- | --- | --- | --- | --- |
| id | SERIAL | Không | PK | Mã thể loại |
| name | VARCHAR(50) | Không | UNIQUE | Tên thể loại |
| slug | VARCHAR(50) | Không | UNIQUE | Khóa đường dẫn thân thiện |
| description | VARCHAR(255) | Có | NULL | Mô tả thể loại |

DDL chưa có CHECK format slug hoặc phân loại genre riêng cho music/podcast.

<a id="tracks"></a>

## TRACKS

| Cột | Kiểu SQL | NULL | Default/ràng buộc | Ý nghĩa |
| --- | --- | --- | --- | --- |
| id | SERIAL | Không | PK | Mã tác phẩm |
| title | VARCHAR(150) | Không | Không default | Tiêu đề |
| artist_name | VARCHAR(100) | Không | Không default | Nghệ sĩ/host, khác người upload |
| audio_file_path | VARCHAR(255) | Không | Không default | Tham chiếu audio |
| cover_image_path | VARCHAR(255) | Có | `'/uploads/images/default-cover.png'` | Tham chiếu cover |
| duration | INT | Không | 0 | Số giây; chưa CHECK không âm |
| track_type | VARCHAR(10) | Không | `'music'`; CHECK music/podcast | Loại tác phẩm |
| play_count | INT | Không | 0 | Lượt nghe; chưa CHECK không âm |
| genre_id | INT | Không | FK genres.id, ON DELETE RESTRICT | Thể loại |
| creator_id | INT | Không | FK users.id, ON DELETE CASCADE | Chủ sở hữu upload |
| created_at | TIMESTAMP | Không | CURRENT_TIMESTAMP | Thời điểm tạo |
| deleted_at | TIMESTAMP | Có | NULL | Thời điểm gỡ |
| lyrics | TEXT | Có | NULL | Lời bài hát |
| description | TEXT | Có | NULL | Mô tả/show notes |

Không có constraint đảm bảo creator đã duyệt, phân biệt lyrics theo type hoặc file tồn tại. Quy tắc duration/file đích đã chọn tại DEC-009/DEC-011; DDL quan sát chưa thực thi các quy tắc đó. Chính sách text theo DEC-021 đã chốt ở BR-006; kiểm tra thẻ HTML và đếm điểm mã Unicode theo [quy ước API](../api/README.md). `artist_name` là metadata biểu diễn, không thay thế `creator_id` khi kiểm tra sở hữu.

<a id="playlists"></a>

## PLAYLISTS

| Cột | Kiểu SQL | NULL | Default/ràng buộc | Ý nghĩa |
| --- | --- | --- | --- | --- |
| id | SERIAL | Không | PK | Mã playlist |
| title | VARCHAR(100) | Không | Không default | Tên playlist |
| description | TEXT | Có | NULL | Mô tả |
| cover_image_path | VARCHAR(255) | Có | `'/uploads/images/default-playlist.png'` | Cover |
| user_id | INT | Không | FK users.id, ON DELETE CASCADE | Người sở hữu |
| created_at | TIMESTAMP | Không | CURRENT_TIMESTAMP | Thời điểm tạo |
| deleted_at | TIMESTAMP | Có | NULL | Thời điểm xóa mềm |

Không có cột public/private hoặc unique title theo user. Không thêm các khả năng đó chỉ vì có thể mở rộng schema.

<a id="playlist-tracks"></a>

## PLAYLIST_TRACKS

| Cột | Kiểu SQL | NULL | Default/ràng buộc | Ý nghĩa |
| --- | --- | --- | --- | --- |
| playlist_id | INT | Không | PK ghép; FK playlists.id, ON DELETE CASCADE | Playlist chứa track |
| track_id | INT | Không | PK ghép; FK tracks.id, ON DELETE CASCADE | Track được thêm |
| sort_order | INT | Không | 1 | Vị trí; chưa UNIQUE hoặc CHECK |
| added_at | TIMESTAMP | Không | CURRENT_TIMESTAMP | Thời điểm thêm |

PK `(playlist_id, track_id)` ngăn trùng thành viên, không đảm bảo thứ tự duy nhất. Default 1 là giá trị SQL đã quan sát; nghiệp vụ đích cũng bắt đầu từ 1, nhưng constraint/transaction đích chưa triển khai (DEC-022). Reorder và đồng thời thuộc [DEC-019](../decisions/open-decisions.md#dec-019).

## Index khai báo tường minh

| Tên | Bảng/cột |
| --- | --- |
| idx_users_email | users(email) |
| idx_users_creator_status | users(creator_status) |
| idx_tracks_genre_id | tracks(genre_id) |
| idx_tracks_creator_id | tracks(creator_id) |
| idx_tracks_play_count | tracks(play_count DESC) |
| idx_tracks_type | tracks(track_type) |
| idx_tracks_deleted_at | tracks(deleted_at) |
| idx_playlists_user_id | playlists(user_id) |
| idx_playlist_tracks_track_id | playlist_tracks(track_id) |

PK/UNIQUE còn dẫn tới index do database tạo khi DDL chạy. `users.email` đã UNIQUE và có index tường minh riêng; docs không tự loại index. Chưa có EXPLAIN hay benchmark chứng minh hiệu quả tìm kiếm/filter.

## Giới hạn và tác động thao tác

- Schema bắt đầu bằng DROP TABLE IF EXISTS … CASCADE cho cả năm bảng. Đây là script reset cấu trúc, không phải migration giữ dữ liệu.
- FK RESTRICT ngăn xóa vật lý genre còn track; CASCADE lan khi xóa vật lý user/playlist/track, không lan khi UPDATE deleted_at.
- TIMESTAMP trong SQL hiện có không chỉ định timezone. Đích dùng TIMESTAMPTZ và API ISO 8601 UTC. Migration đầu tiên áp dụng trên DB trống theo DEC-022.
- DEFAULT không ngăn NULL trên cột nullable; không suy ra mọi cột ảnh luôn có chuỗi đường dẫn.
- Không có bảng session, OTP, listening history, creator application hoặc audit. Yêu cầu liên quan không được coi đã đáp ứng chỉ bằng năm bảng hiện tại.
- Chuẩn hóa và ràng buộc nghiệp vụ đích chưa được nghiệm thu chỉ từ nhãn “3NF”; không tự tạo migration sửa các khoảng trống.

Hướng dẫn thao tác dữ liệu ở [local setup](../development/local-setup.md); bộ kiểm thử cấu trúc và seed ở [TC-19](../testing/acceptance.md#tc-19).

<a id="target-model"></a>

## Mô hình đích

Mô hình đầy đủ giữ năm bảng nghiệp vụ và bổ sung bốn bảng. [Migration khởi tạo](../../backend/migrations/20261120000000000_create-initial-schema.js) tạo đủ chín bảng. Năm bảng/40 cột/chín index phía trên mô tả DDL reset cũ. [ADR-0007](../decisions/adr-0007-single-initial-database-migration.md).

| Thành phần | CONFIRMED | Tham chiếu và phần còn lại |
| --- | --- | --- |
| users | Email trim/lowercase UNIQUE, email_verified_at NULL lúc đăng ký, password scrypt và users.role là nguồn quyền. [Schema khởi tạo](#initial-auth-schema). | [Response đăng nhập và /me](../api/auth.md#api-04) lấy thông tin kênh từ hồ sơ đã duyệt. |
| otp_challenges | Mục đích đăng ký/reset, HMAC với secret riêng, thời hạn/số lần sai và trạng thái gửi. Đếm lượt cấp theo user và mục đích. [Schema khởi tạo](#initial-auth-schema). | [Migration OTP nullable](#reset-request-ip-storage) cho phép `request_ip` nhận `NULL`. |
| auth_sessions | UUID/user/thời hạn/thu hồi/CSRF, 24 giờ tuyệt đối, nhiều phiên, bền qua restart. [Schema khởi tạo](#initial-auth-schema). | [Hợp đồng Origin và cookie](../api/README.md). |
| creator_applications | Hồ sơ, dữ liệu kênh hiện tại, một pending và một approved/user | [Giao dịch duyệt](#creator-review-transaction). |
| genres, tracks | Genre có tên và slug UNIQUE. Track có FK thể loại/chủ, thời lượng dương, lượt nghe không âm và `search_text` bắt buộc. | `pg_trgm` chỉ xem xét sau phép đo DEC-012. [Phục hồi media](security-and-media.md#file-lifecycle). |
| listen_cooldowns | Một định danh user hoặc Guest UUID, một hàng theo cặp track/định danh, index mốc đếm | [Giao dịch đếm và lịch dọn](#listen-cooldown-transaction). |
| playlists, playlist_tracks | Playlist thuộc user. PK cặp, sort_order >0, UNIQUE thứ tự kiểm lúc commit | [Giao dịch playlist và hiển thị](#playlist-visibility-transactions). |
| Chung | TIMESTAMPTZ/UTC, ảnh mặc định do app cấp, soft delete giữ hàng-file-liên kết, seed riêng | Wire và vận hành thuộc các DEC tương ứng. |

`creatorStatus` suy ra từ hồ sơ mới nhất theo `submitted_at DESC, id DESC`, hoặc `none` nếu chưa có hồ sơ. `users.role` cấp quyền. API-25 dùng application ID. Cột `submitted_channel_name`/`submitted_bio` giữ dữ liệu lúc nộp. Hồ sơ đã duyệt lưu `channel_name`/`channel_bio` cho kênh hiện tại. Hồ sơ đã xét cần người duyệt và mốc duyệt. `rejection_reason` chỉ dùng cho hồ sơ bị từ chối.

Giao dịch auth lấy khóa hàng user trước theo [vòng đời auth](security-and-media.md#auth-transaction-order). Thứ tự khóa và các giao dịch liên quan được xác nhận tại [DEC-022](../decisions/open-decisions.md#dec-022).

<a id="initial-auth-schema"></a>

### Schema tài khoản

Ba bảng tài khoản được xác nhận ngày 18/11/2026 và được giữ trong migration chín bảng. Các cột bắt buộc trừ những cột ghi nullable. Mọi mốc thời gian dùng `TIMESTAMPTZ`. [DEC-022](../decisions/open-decisions.md#dec-022), [xác nhận](../decisions/open-decisions.md#evidence-bootstrap-auth-2026-11-18).

| Bảng | Cột | Khóa, ràng buộc và index |
| --- | --- | --- |
| `users` | `id` integer identity, `username` varchar(50), `email` varchar(254), `password_hash` text, `role` text mặc định `listener`, `created_at` mặc định thời điểm hiện tại. `email_verified_at`, `deleted_at` dùng `TIMESTAMPTZ` và `avatar_url` là cột văn bản, cả ba nullable. | PK `id`, `UNIQUE` trên `email`. App chuẩn hóa email bằng trim/lowercase tại một điểm. `CHECK` role thuộc `listener`, `creator`, `admin`. Username 2–50 ký tự sau trim, cho phép trùng. App trả ảnh mặc định khi thiếu `avatar_url`. |
| `otp_challenges` | `id` UUID, `user_id` integer, `purpose` text, `code_digest` bytea, `failed_attempts` smallint mặc định 0, `request_ip` inet, `delivery_status` text, `created_at`, `expires_at`. `consumed_at` và `invalidated_at` nullable. | PK `id`, FK `user_id` → `users.id` với `ON DELETE RESTRICT`. `CHECK` mục đích xác minh email hoặc reset mật khẩu, digest dài 32 byte, lần sai từ 0 đến 3, tối đa một mốc kết thúc được ghi. Trạng thái gửi thuộc `reserved`, `accepted`, `failed`, `unknown`. Unique index trên `(user_id, purpose)` khi cả hai mốc kết thúc là `NULL`. App đóng mã cũ hoặc mã hết hạn trong transaction trước khi cấp mã thay thế. Index `(user_id, created_at)` và `(request_ip, created_at)` phục vụ đếm lượt gửi. |
| `auth_sessions` | `id` UUID, `user_id` integer, `csrf_token` bytea ngẫu nhiên 32 byte, `created_at`, `expires_at`. `revoked_at` nullable. | PK `id`, FK `user_id` → `users.id` với `ON DELETE RESTRICT`. Index `user_id` dùng để thu hồi toàn bộ phiên. Tính hạn tuyệt đối 24 giờ cho `expires_at` và JWT `exp` từ cùng mốc tạo phiên. CSRF token ổn định trong phiên. |

Migration biểu diễn mục đích OTP bằng `verify_email` và `reset_password`. Unique index OTP dựa trên hai mốc kết thúc. Kiểm tra hết hạn thuộc giao dịch auth. Các lượt gửi đã ghi có `user_id` bắt buộc. Hạn mức OTP đăng ký dùng các hàng `verify_email` hiện có. Hạn mức cấp mã reset theo email dùng các hàng `reset_password`. [Vòng đời OTP](security-and-media.md#otp-delivery).

<a id="reset-request-ip-storage"></a>

### Cột IP trong bản local

Migration khởi tạo chín bảng khai báo `request_ip inet NOT NULL` và index `(request_ip, created_at)`. DEC-014/022 xác nhận migration tiến riêng chạy `ALTER TABLE public.otp_challenges ALTER COLUMN request_ip DROP NOT NULL` để bản local lưu `NULL`. Migration giữ index, dữ liệu và file khởi tạo. Khi rollback, `SET NOT NULL` chỉ thành công nếu cột không còn giá trị `NULL`. Nếu còn `NULL`, để rollback thất bại và giữ dữ liệu. [Migration tiến](../../backend/migrations/20261130000000000_otp-request-ip-nullable.js) đã được kiểm chứng trên PostgreSQL 18.4 thử riêng. [Kết quả](../project/status.md#otp-ip-nullable-2026-11-30). Bảng riêng đếm mọi yêu cầu reset theo IP đã chọn ở mốc 21/11 nay thuộc hướng mở rộng tương lai. [Xác nhận local](../decisions/open-decisions.md#evidence-local-runtime-2026-11-22).

### Schema sáu bảng nghiệp vụ bổ sung

Các FK dùng `ON DELETE RESTRICT`. Cột tự sinh của `creator_applications`, `genres`, `tracks` và `playlists` là `integer` identity. Các mốc ngày giờ dùng `TIMESTAMPTZ`. [DDL](../../backend/migrations/20261120000000000_create-initial-schema.js).

| Bảng | Ràng buộc chính |
| --- | --- |
| `creator_applications` | Hai unique index có điều kiện cho một `pending` và một `approved` mỗi user. Giữ snapshot lúc nộp và dữ liệu kênh có thể sửa sau duyệt. |
| `genres` | `name` và `slug` bắt buộc và mỗi cột duy nhất. `description` tùy chọn. |
| `tracks` | `track_type` nhận `music`/`podcast`. `duration > 0`, `play_count >= 0` mặc định 0, `search_text` bắt buộc. CHECK độ dài văn bản theo BR-006 và `lyrics` chỉ dùng cho music. Cover và `deleted_at` nullable. Index mới nhất/trending áp dụng cho track chưa bị gỡ. |
| `listen_cooldowns` | Có đúng một trong `user_id` hoặc `guest_id`, khóa duy nhất `NULLS NOT DISTINCT (track_id, user_id, guest_id)` và index `last_counted_at` để dọn. |
| `playlists` | Có chủ và tên. Mô tả, cover và `deleted_at` nullable. |
| `playlist_tracks` | PK `(playlist_id, track_id)`, `sort_order > 0`, UNIQUE vị trí `DEFERRABLE INITIALLY DEFERRED`. |

<a id="module-data-ownership"></a>

### Sở hữu dữ liệu theo module

| Module | Bảng sở hữu |
| --- | --- |
| Auth | `users`, `otp_challenges`, `auth_sessions` |
| Creator | `creator_applications` |
| Tracks | `genres`, `tracks`, `listen_cooldowns` |
| Playlists | `playlists`, `playlist_tracks` |

Các bảng tiếp tục dùng chung PostgreSQL. Mỗi module thực hiện ghi qua repository nội bộ. Luồng ghi nhiều module gọi giao diện của từng module với cùng Prisma transaction client `tx`, theo thứ tự khóa bên dưới. Ví dụ, duyệt Creator phối hợp ghi `creator_applications` và `users.role`. [DEC-023](../decisions/open-decisions.md#dec-023), [DEC-024](../decisions/open-decisions.md#dec-024).

<a id="prisma-schema-mapping"></a>

### Ánh xạ schema Prisma

[Schema Prisma](../../backend/prisma/schema.prisma) ánh xạ chín bảng nghiệp vụ và bảng lịch sử `pgmigrations`. Dùng `@map` và `@@map` để giữ tên vật lý khi Prisma dùng tên model và trường khác. `pgmigrations` được đánh dấu `@@ignore` vì thuộc `node-pg-migrate`. Prisma cũng bỏ qua `listen_cooldowns` vì khóa duy nhất chứa cột nullable. Luồng đếm khi triển khai sẽ giữ SQL nguyên tử qua Prisma để dùng `UNIQUE NULLS NOT DISTINCT` của bảng này.

SQL migration là nguồn chuẩn cho `CHECK`, các partial index và `UNIQUE DEFERRABLE` của playlist. Khi đọc lại schema, đối chiếu cả hai partial unique index của hồ sơ Creator và quan hệ một người dùng có nhiều hồ sơ. Lần đọc hiện tại chỉ đưa một trong hai index vào schema tự sinh và đã được hiệu chỉnh theo DDL. [Kiểm chứng trước và sau](../project/status.md#prisma-auth-2026-12-01).

<a id="business-transactions"></a>

### Giao dịch nghiệp vụ

Theo [DEC-022](../decisions/open-decisions.md#dec-022), dùng transaction ngắn ở `READ COMMITTED` trên cùng một kết nối PostgreSQL từ `BEGIN` đến `COMMIT` hoặc `ROLLBACK`. Với Prisma, dùng cùng `tx` cho truy vấn theo model và SQL tham số hóa. Auth chờ lấy transaction tối đa 3 giây và thực thi tối đa 5 giây. Nếu cần advisory lock, lấy trước khóa hàng. Thứ tự khóa hàng là `users` → `tracks` → `playlists` → các hàng phụ thuộc của luồng. Khóa nhiều hàng cùng bảng theo ID tăng dần. Kiểm lại điều kiện và quyền dựa trên dữ liệu đã khóa. Trả thành công sau commit. Giữ thao tác gửi email OTP, băm mật khẩu và kiểm tra file ngoài khoảng giữ khóa theo từng luồng. [Giao dịch auth và OTP](security-and-media.md#auth-transaction-order), [DEC-024](../decisions/open-decisions.md#dec-024).

<a id="creator-review-transaction"></a>

#### Creator

Khi nộp hồ sơ, khóa hàng người nộp rồi kiểm tra lại tài khoản và hồ sơ pending. Khi review, khóa hàng Admin và người nộp theo ID tăng dần rồi khóa hàng hồ sơ. Kiểm lại quyền Admin, trạng thái người nộp và hồ sơ vẫn pending. Khi approve, cập nhật hồ sơ và `users.role` cùng transaction. Nếu hai Admin cùng review, lần sau nhận `409 CONFLICT` khi hồ sơ đã được xử lý. [API-25](../api/admin.md#api-25).

<a id="playlist-visibility-transactions"></a>

#### Playlist và trạng thái hiển thị

- Dùng một advisory lock cấp transaction cho trạng thái hiển thị track trong playlist. Thao tác ghi playlist lấy khóa chia sẻ. Gỡ track hoặc khóa/mở khóa Creator lấy khóa độc quyền. Cả hai lấy khóa này trước khóa hàng. Khi có nhiều playlist bị ảnh hưởng, khóa các hàng playlist theo ID tăng dần.
- Reorder lấy khóa playlist rồi đọc lại tập ID hiển thị. Nếu tập không khớp payload, trả `409`. Khi khớp, ghi thứ tự hiển thị đã gửi, tiếp theo là các liên kết ẩn. Thêm track đưa vào cuối nhóm hiển thị, gỡ liên kết thì đánh lại thứ tự.
- Khi track bị ẩn, chuyển liên kết xuống nhóm ẩn. Khi track hiện lại, đặt sau các track đang hiển thị và trước nhóm vẫn ẩn, kể cả khi người dùng chưa reorder. Giữ thứ tự tương đối trong mỗi nhóm. Chỉ cập nhật các playlist chưa xóa có liên kết bị ảnh hưởng, trong cùng giao dịch với thay đổi trạng thái. Mở khóa chỉ ảnh hưởng các track chưa bị gỡ riêng.
- Dùng `sort_order` từ 1 và giữ UNIQUE kiểm lúc commit. Khi đọc playlist, bỏ track ẩn khỏi kết quả và `trackCount`, đồng thời trả thứ tự hiển thị liên tục. [API-38](../api/playlists.md#api-38).

<a id="listen-cooldown-transaction"></a>

#### Lượt nghe

Khóa hàng chủ track rồi hàng track. Kiểm tra lại trạng thái của cả hai. Lấy mốc giờ DB sau khi đã có khóa, rồi upsert theo khóa `(track_id, user_id, guest_id)` hiện có. Chỉ ghi mốc mới nếu chưa có hàng hoặc mốc lần trước cách ít nhất 30 phút. Chỉ tăng `play_count` nếu upsert thực sự ghi. Hai thay đổi commit cùng nhau. Job dọn cooldown quá 7 ngày chạy khi khởi động và mỗi giờ. [API-08](../api/tracks.md#api-08).

### Media và recovery state

[Vòng đời file](security-and-media.md#file-lifecycle) sở hữu quy tắc khóa công bố/dọn, đối chiếu tham chiếu sau COMMIT chưa rõ, xử lý cover cũ và lịch quét. Các quy tắc dùng các tham chiếu hiện có trong schema và đã được triển khai, kiểm chứng cùng `API-09/10/11/28/29` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-upload-stream-2026-12-15)).

### Migration khởi tạo

Theo [DEC-022](../decisions/open-decisions.md#evidence-single-migration-2026-11-20), [migration khởi tạo](../../backend/migrations/20261120000000000_create-initial-schema.js) tạo chín bảng trên PostgreSQL 18 trống. `node-pg-migrate` lưu một dòng lịch sử ở `public.pgmigrations`. Seed demo riêng thuộc DEC-020. [Kết quả kiểm chứng migration](../project/status.md#single-database-migration-2026-11-20).
