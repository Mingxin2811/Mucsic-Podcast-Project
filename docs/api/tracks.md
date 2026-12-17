# API tracks

Hợp đồng HTTP local xác nhận ngày 30/11/2026 theo [DEC-017](../decisions/open-decisions.md#dec-017). Ví dụ minh họa hợp đồng.

<a id="api-05"></a>

## API-05 Danh sách, tìm kiếm và lọc

`GET /api/tracks`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-discovery-genres-2026-12-16)).
- Mục tiêu và UC: [UC03](../requirements/use-cases.md#uc03), [UC04](../requirements/use-cases.md#uc04).
- Quyền đang được mô tả: `Public`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-004](../requirements/business-rules.md#br-004), [BR-009](../requirements/business-rules.md#br-009). Dữ liệu: [tracks](../architecture/data-model.md#tracks), [genres](../architecture/data-model.md#genres), [users](../architecture/data-model.md#users).
- Quyết định liên quan: [DEC-004](../decisions/open-decisions.md#dec-004), [DEC-012](../decisions/open-decisions.md#dec-012), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Query params:
- keyword: string (tìm theo tên bài hát hoặc ca sĩ/host)
- genreId: int (lọc theo ID thể loại)
- type: "music" | "podcast" (lọc theo loại tác phẩm)
- sort: "trending" | "newest" (mặc định "newest")
- page: int (mặc định 1), limit: int (mặc định 10)
```

### Đầu ra

Mã thành công: 200 OK.

Trả mảng TrackSummary theo [cấu trúc response](README.md#response-models). Có `pagination` ở cấp ngoài `data`.

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "Nơi Này Có Anh",
      "artistName": "Sơn Tùng M-TP",
      "coverImagePath": "/uploads/images/noi-nay-co-anh.jpg",
      "duration": 260,
      "trackType": "music",
      "playCount": 42100,
      "genre": {
        "id": 2,
        "name": "Pop Ballad",
        "slug": "pop-ballad"
      },
      "creator": {
        "id": 2,
        "username": "Sơn Tùng M-TP",
        "channelName": "M-TP Official"
      },
      "audioUrl": "/api/tracks/1/audio",
      "createdAt": "2026-10-12T08:00:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 12
  }
}
```

### Lỗi

`400 VALIDATION_ERROR` khi query không hợp lệ. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: chỉ track chưa gỡ và chủ không khóa; newest created_at DESC,id DESC; trending play_count DESC,id DESC. Tìm title/artist/host không phân biệt hoa thường/dấu. search_text/keyword tối đa 100 ký tự-10 từ/mọi từ không cần thứ tự/escape literal theo BR-009. Schema theo DEC-022. audioUrl trỏ API-28; không trả storage path.

Kiểm thử dự kiến: [TC-06](../testing/acceptance.md#tc-06), [TC-07](../testing/acceptance.md#tc-07).

<a id="api-06"></a>

## API-06 Trending theo loại tác phẩm

`GET /api/tracks/trending`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-discovery-genres-2026-12-16)).
- Mục tiêu và UC: [UC03](../requirements/use-cases.md#uc03).
- Quyền đang được mô tả: `Public`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-004](../requirements/business-rules.md#br-004), [BR-009](../requirements/business-rules.md#br-009). Dữ liệu: [tracks](../architecture/data-model.md#tracks).
- Quyết định liên quan: [DEC-010](../decisions/open-decisions.md#dec-010), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Query params:
- type: "music" | "podcast" (tùy chọn, mặc định trả về cả hai danh mục)
- limit: int (tùy chọn, mặc định 10)
```

### Đầu ra

Mã thành công: 200 OK.

Trả `data.music` và `data.podcasts` là hai mảng TrackSummary theo [cấu trúc response](README.md#response-models). Giới hạn áp dụng riêng cho mỗi nhóm được yêu cầu.

```json
{
  "success": true,
  "data": {
    "music": [
      {
        "id": 1,
        "title": "Nơi Này Có Anh",
        "artistName": "Sơn Tùng M-TP",
        "coverImagePath": "/uploads/images/noi-nay-co-anh.jpg",
        "duration": 260,
        "trackType": "music",
        "playCount": 42100,
        "genre": {
          "id": 2,
          "name": "Pop Ballad",
          "slug": "pop-ballad"
        },
        "creator": {
          "id": 2,
          "username": "Sơn Tùng M-TP",
          "channelName": "M-TP Official"
        },
        "audioUrl": "/api/tracks/1/audio",
        "createdAt": "2026-10-12T08:00:00Z"
      }
    ],
    "podcasts": [
      {
        "id": 10,
        "title": "Tâm sự kinh doanh #88",
        "artistName": "Vietcetera Host",
        "coverImagePath": "/uploads/images/default-cover.png",
        "duration": 1560,
        "trackType": "podcast",
        "playCount": 11200,
        "genre": {
          "id": 5,
          "name": "Talkshow & Tâm Sự",
          "slug": "talkshow-tam-su"
        },
        "creator": {
          "id": 3,
          "username": "host-demo",
          "channelName": null
        },
        "audioUrl": "/api/tracks/10/audio",
        "createdAt": "2026-10-11T05:00:00Z"
      }
    ]
  }
}
```

### Lỗi

`400 VALIDATION_ERROR` khi type, limit hoặc query không hợp lệ. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: sort play_count DESC,id DESC, loại track gỡ/chủ khóa. Luôn trả `data: {music, podcasts}`. Nếu có `type`, nhóm còn lại là `[]`. `limit` áp dụng riêng cho mỗi nhóm được yêu cầu, mặc định 10 và tối đa 100.

Kiểm thử dự kiến: [TC-06](../testing/acceptance.md#tc-06).

<a id="api-07"></a>

## API-07 Chi tiết tác phẩm

`GET /api/tracks/:id`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-discovery-genres-2026-12-16)).
- Mục tiêu và UC: [UC04](../requirements/use-cases.md#uc04), [UC05](../requirements/use-cases.md#uc05), [UC06](../requirements/use-cases.md#uc06).
- Quyền đang được mô tả: `Public`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-004](../requirements/business-rules.md#br-004), [BR-006](../requirements/business-rules.md#br-006). Dữ liệu: [tracks](../architecture/data-model.md#tracks), [genres](../architecture/data-model.md#genres), [users](../architecture/data-model.md#users).
- Quyết định liên quan: [DEC-009](../decisions/open-decisions.md#dec-009), [DEC-011](../decisions/open-decisions.md#dec-011), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018), [DEC-021](../decisions/open-decisions.md#dec-021).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Path param: id (int, ID tác phẩm)
```

### Đầu ra

Mã thành công: 200 OK.

Trả TrackDetail theo [cấu trúc response](README.md#response-models).

```json
{
  "success": true,
  "data": {
    "id": 1,
    "title": "Nơi Này Có Anh",
    "artistName": "Sơn Tùng M-TP",
    "coverImagePath": "/uploads/images/noi-nay-co-anh.jpg",
    "duration": 260,
    "trackType": "music",
    "playCount": 42100,
    "genre": {
      "id": 2,
      "name": "Pop Ballad",
      "slug": "pop-ballad"
    },
    "creator": {
      "id": 2,
      "username": "Sơn Tùng M-TP",
      "channelName": "M-TP Official"
    },
    "audioUrl": "/api/tracks/1/audio",
    "createdAt": "2026-10-12T08:00:00Z",
    "lyrics": "Lời bài hát mẫu",
    "description": "Mô tả mẫu"
  }
}
```

### Lỗi

`404 NOT_FOUND` khi track không tồn tại hoặc không khả dụng công khai. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: trả metadata plain text và duration server; public không trả track gỡ/chủ khóa. audioUrl trỏ API-28 GET và API-29 HEAD đã chọn; JSON metadata không lộ storage path. Không đồng bộ lyrics. Text music/podcast/HTML/null theo BR-006 và quy ước API.

Kiểm thử dự kiến: [TC-08](../testing/acceptance.md#tc-08), [TC-17](../testing/acceptance.md#tc-17).

<a id="api-08"></a>

## API-08 Ghi nhận lượt nghe

`POST /api/tracks/:id/play`

- Đặc tả: hợp đồng local `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-play-moderation-2026-12-16)).
- Mục tiêu và UC: [UC05](../requirements/use-cases.md#uc05).
- Quyền đang được mô tả: `Public`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-004](../requirements/business-rules.md#br-004), [BR-009](../requirements/business-rules.md#br-009). Dữ liệu: [tracks](../architecture/data-model.md#tracks).
- Quyết định liên quan: [DEC-004](../decisions/open-decisions.md#dec-004), [DEC-009](../decisions/open-decisions.md#dec-009), [DEC-010](../decisions/open-decisions.md#dec-010), [DEC-017](../decisions/open-decisions.md#dec-017).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Path param: id (int, ID tác phẩm)
Body JSON: {listenedSeconds: số hữu hạn từ 10 trở lên}
```

### Đầu ra minh họa

Mã thành công: 200 OK.

Luôn trả `data: {counted, playCount}`. `counted` là boolean và `playCount` là số lượt hiện tại, kể cả phản hồi lượt lặp.

```json
{
  "success": true,
  "message": "Ghi nhận lượt nghe thành công",
  "data": {
    "counted": true,
    "playCount": 42101
  }
}
```

### Lỗi

`400 VALIDATION_ERROR` khi ID/body sai. `403 FORBIDDEN` khi Origin sai hoặc CSRF thiếu/sai với phiên hợp lệ. `404 NOT_FOUND` khi track không khả dụng. `503 SERVICE_UNAVAILABLE` khi DB không khả dụng, kể cả lúc kiểm phiên.

### Tác động dữ liệu và giới hạn

CONFIRMED: client listenedSeconds >=10, server kiểm input và cooldown trượt 30 phút. Thành viên dùng user ID; Guest dùng UUID trong cookie ký HMAC-SHA256 bằng khóa riêng. Login chuyển user ID có thể thêm lượt. Cooldown và tăng đếm cùng transaction; lặp trả 200 với `data.counted: false`, giữ cooldown bảy ngày. Yêu cầu Origin. Phiên hợp lệ dùng user ID và cần CSRF. Thiếu phiên hợp lệ dùng Guest theo [quy ước API](README.md#write-request-order). Phiên hết hạn hoặc đã thu hồi dùng nhánh Guest và giữ cookie phiên để các route auth xử lý vòng đời. Sau khi request qua validation, cookie Guest thiếu, sai cấu trúc hoặc sai chữ ký được thay bằng UUID Guest mới có chữ ký. Phiên hợp lệ ưu tiên user ID. [Giao dịch cooldown](../architecture/data-model.md#listen-cooldown-transaction) dùng upsert có điều kiện và commit cùng bộ đếm.

Kiểm thử dự kiến: [TC-10](../testing/acceptance.md#tc-10).

<a id="api-09"></a>

## API-09 Upload tác phẩm

`POST /api/tracks`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-upload-stream-2026-12-15)).
- Mục tiêu và UC: [UC08](../requirements/use-cases.md#uc08).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB), RequireRole("creator", "admin"), Upload(Multer)`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-001](../requirements/business-rules.md#br-001), [BR-005](../requirements/business-rules.md#br-005), [BR-006](../requirements/business-rules.md#br-006). Dữ liệu: [tracks](../architecture/data-model.md#tracks), [genres](../architecture/data-model.md#genres), [users](../architecture/data-model.md#users).
- Quyết định liên quan: [DEC-004](../decisions/open-decisions.md#dec-004), [DEC-008](../decisions/open-decisions.md#dec-008), [DEC-009](../decisions/open-decisions.md#dec-009), [DEC-011](../decisions/open-decisions.md#dec-011), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018), [DEC-021](../decisions/open-decisions.md#dec-021), [DEC-022](../decisions/open-decisions.md#dec-022).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
multipart/form-data:
- audioFile: file .mp3 (bắt buộc, tối đa 30 MiB)
- coverImage: file ảnh (tùy chọn, .jpg/.png tối đa 5 MiB)
- title: string (bắt buộc, 1–150 ký tự sau trim)
- artistName: string (bắt buộc, 1–100 ký tự sau trim)
- genreId: int (bắt buộc, ID thể loại)
- trackType: "music" | "podcast" (bắt buộc)
- lyrics: string (tùy chọn, lời bài hát cho music)
- description: string (tùy chọn, show notes/timestamps cho podcast)
```

### Đầu ra

Mã thành công: 201 Created.

Trả TrackDetail theo [cấu trúc response](README.md#response-models) với `playCount: 0`.

```json
{
  "success": true,
  "message": "Tải lên tác phẩm thành công",
  "data": {
    "id": 13,
    "title": "Chúng Ta Của Tương Lai",
    "artistName": "Sơn Tùng M-TP",
    "coverImagePath": "/uploads/images/default-cover.png",
    "duration": 245,
    "trackType": "music",
    "playCount": 0,
    "genre": {
      "id": 2,
      "name": "Pop Ballad",
      "slug": "pop-ballad"
    },
    "creator": {
      "id": 2,
      "username": "Sơn Tùng M-TP",
      "channelName": "M-TP Official"
    },
    "audioUrl": "/api/tracks/13/audio",
    "createdAt": "2026-11-01T08:30:00Z",
    "lyrics": null,
    "description": null
  }
}
```

### Lỗi

`400 VALIDATION_ERROR` khi phần multipart bắt buộc bị thiếu, phần lạ/lặp, file sai hoặc MIME cụ thể mâu thuẫn với nội dung. `413 PAYLOAD_TOO_LARGE` khi quá dung lượng, `415 UNSUPPORTED_MEDIA_TYPE` khi body không phải multipart. Công cụ không khả dụng hoặc timeout trả `503 SERVICE_UNAVAILABLE`. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: MP3 ≤30 MiB và cover JPG/PNG ≤5 MiB. Duration đọc trên server, creator_id từ phiên; Creator cần approved, Admin được upload. ffprobe/FFmpeg kiểm tra MP3, Sharp mã hóa lại ảnh, tên UUID. Vùng tạm/chính cùng filesystem; publish rồi COMMIT mới trả 201. Rollback chắc chắn dọn mới; commit không rõ cần đối chiếu DB. audioUrl trỏ API-28. [Phiên bản và giới hạn local](../architecture/security-and-media.md#upload-kiem-tra-file-va-duration), [vòng đời file](../architecture/security-and-media.md#file-lifecycle). Nếu kết quả upload chưa rõ, client kiểm [danh sách tác phẩm của mình](#api-12) trước khi gửi lại. Đối chiếu tham chiếu và dọn dưới cùng advisory lock media theo [vòng đời file](../architecture/security-and-media.md#file-lifecycle).

Kiểm thử dự kiến: [TC-09](../testing/acceptance.md#tc-09).

<a id="api-10"></a>

## API-10 Cập nhật tác phẩm

`PATCH /api/tracks/:id`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-upload-stream-2026-12-15)).
- Mục tiêu và UC: [UC09](../requirements/use-cases.md#uc09).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB), RequireRole("creator", "admin")`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-005](../requirements/business-rules.md#br-005), [BR-006](../requirements/business-rules.md#br-006), [BR-007](../requirements/business-rules.md#br-007). Dữ liệu: [tracks](../architecture/data-model.md#tracks), [genres](../architecture/data-model.md#genres).
- Quyết định liên quan: [DEC-009](../decisions/open-decisions.md#dec-009), [DEC-011](../decisions/open-decisions.md#dec-011), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018), [DEC-021](../decisions/open-decisions.md#dec-021).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Path param: id (int)
Body JSON khi sửa metadata hoặc đặt lại cover:
{
  "title": "string (tùy chọn; bỏ qua giữ nguyên)",
  "artistName": "string (tùy chọn; bỏ qua giữ nguyên)",
  "genreId": "int (tùy chọn; bỏ qua giữ nguyên)",
  "lyrics": "string hoặc null (tùy chọn, theo loại track)",
  "description": "string hoặc null (tùy chọn)",
  "coverImage": "null để về ảnh mặc định (tùy chọn)"
}
```

Với multipart, phải có đúng một file `coverImage`, có thể kèm metadata. Thiếu file cover trả `400` dù metadata hợp lệ. Kiểm ID, quyền sửa và quyền sở hữu trước khi Multer ghi file tạm. Kiểm lại quyền trong transaction.

Với `lyrics` và `description` dạng chuỗi, trim và đổi chuỗi rỗng thành `null`. Music nhận `lyrics` dạng chuỗi hoặc null. Podcast được bỏ qua `lyrics` hoặc gửi giá trị chuẩn hóa thành null. Giá trị khác trả `400 VALIDATION_ERROR`. Bỏ trường giữ giá trị cũ.

### Đầu ra

Mã thành công: 200 OK.

Trả TrackDetail đã cập nhật theo [cấu trúc response](README.md#response-models).

```json
{
  "success": true,
  "message": "Cập nhật thông tin tác phẩm thành công",
  "data": {
    "id": 1,
    "title": "Nơi Này Có Anh (Remastered)",
    "artistName": "Sơn Tùng M-TP",
    "coverImagePath": "/uploads/images/noi-nay-co-anh.jpg",
    "duration": 260,
    "trackType": "music",
    "playCount": 42100,
    "genre": {
      "id": 2,
      "name": "Pop Ballad",
      "slug": "pop-ballad"
    },
    "creator": {
      "id": 2,
      "username": "Sơn Tùng M-TP",
      "channelName": "M-TP Official"
    },
    "audioUrl": "/api/tracks/1/audio",
    "createdAt": "2026-10-12T08:00:00Z",
    "lyrics": "Lời bài hát mẫu",
    "description": "Mô tả mẫu"
  }
}
```

### Lỗi

`400 VALIDATION_ERROR` khi PATCH/cover/MIME sai hoặc có phần multipart lạ/lặp. `404 NOT_FOUND` khi track đã gỡ, không tồn tại hoặc thuộc Creator khác. Quy tắc lỗi media áp dụng như [API-09](#api-09). Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: PATCH metadata/thay cover; omitted giữ nguyên, null chỉ xóa trường cho phép. Creator sửa của mình, Admin mọi track; không đổi chủ/thay audio. Cover mới được kiểm tra/lưu bằng UUID trước; transaction khóa hàng track, cập nhật và commit rồi lượt quét sau mới có thể xét cover cũ. Rollback giữ cover cũ. Không xóa ảnh mặc định/còn tham chiếu; chi tiết tại [vòng đời file](../architecture/security-and-media.md#file-lifecycle). JSON `coverImage: null` đặt lại ảnh mặc định. Multipart dùng phần file `coverImage` để thay ảnh, kèm metadata tùy chọn. Title và artistName dùng giới hạn API-09. Ảnh đã mã hóa lại được phục vụ qua `/uploads/images/` sau khi được công bố. Thay và đặt lại cover dùng khóa media theo [vòng đời file](../architecture/security-and-media.md#file-lifecycle).

Kiểm thử dự kiến: [TC-11](../testing/acceptance.md#tc-11).

<a id="api-11"></a>

## API-11 Gỡ tác phẩm của Creator

`DELETE /api/tracks/:id`

- Đặc tả: xóa mềm và gỡ lặp đúng quyền `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-upload-stream-2026-12-15)).
- Mục tiêu và UC: [UC09](../requirements/use-cases.md#uc09).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB), RequireRole("creator", "admin")`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-004](../requirements/business-rules.md#br-004), [BR-007](../requirements/business-rules.md#br-007). Dữ liệu: [tracks](../architecture/data-model.md#tracks).
- Quyết định liên quan: [DEC-009](../decisions/open-decisions.md#dec-009), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018), [DEC-022](../decisions/open-decisions.md#dec-022).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Path param: id (int)
```

### Đầu ra minh họa

**CONFIRMED: HTTP 204 No Content, không body và không JSON envelope.** Lỗi và header chung theo [quy ước API](README.md).

### Lỗi

`404 NOT_FOUND` khi tài nguyên không tồn tại hoặc thuộc người khác. Gỡ lặp đúng quyền trả `204`. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: soft delete theo sở hữu hoặc quyền Admin, giữ file/hàng/liên kết. Chặn audio mới, request đã bắt đầu được hoàn tất. Thành công 204 không body. Restore và hard delete ngoài MVP; audio đã có API-28/29, gỡ lặp trả `204` nếu vẫn đúng quyền.

Kiểm thử dự kiến: [TC-11](../testing/acceptance.md#tc-11), [TC-16](../testing/acceptance.md#tc-16), [TC-17](../testing/acceptance.md#tc-17).

<a id="api-12"></a>

## API-12 Danh sách tác phẩm của tôi

`GET /api/tracks/my-uploads`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-upload-stream-2026-12-15)).
- Mục tiêu và UC: [UC09](../requirements/use-cases.md#uc09).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB), RequireRole("creator", "admin")`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-004](../requirements/business-rules.md#br-004), [BR-007](../requirements/business-rules.md#br-007). Dữ liệu: [tracks](../architecture/data-model.md#tracks).
- Quyết định liên quan: [DEC-004](../decisions/open-decisions.md#dec-004), [DEC-006](../decisions/open-decisions.md#dec-006), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Query params:
- type: "music" | "podcast" (tùy chọn)
- page: int, limit: int
```

### Đầu ra

Mã thành công: 200 OK.

Trả mảng TrackSummary theo [cấu trúc response](README.md#response-models). Có `pagination` ở cấp ngoài `data`.

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "Nơi Này Có Anh",
      "artistName": "Sơn Tùng M-TP",
      "coverImagePath": "/uploads/images/noi-nay-co-anh.jpg",
      "duration": 260,
      "trackType": "music",
      "playCount": 42100,
      "genre": {
        "id": 2,
        "name": "Pop Ballad",
        "slug": "pop-ballad"
      },
      "creator": {
        "id": 2,
        "username": "Sơn Tùng M-TP",
        "channelName": "M-TP Official"
      },
      "audioUrl": "/api/tracks/1/audio",
      "createdAt": "2026-10-12T08:00:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 4
  }
}
```

### Lỗi

`400 VALIDATION_ERROR` khi query không hợp lệ. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: /api/tracks/my-uploads đọc creator_id của người xác thực, track chưa gỡ. Admin qua route cá nhân chỉ đọc của mình; quản lý kho qua API-26. Xếp `created_at DESC, id DESC`. Quyền hiện tại lấy từ DB.

Kiểm thử dự kiến: [TC-11](../testing/acceptance.md#tc-11).


<a id="api-28"></a>

## API-28 Phát audio và single Range

`GET /api/tracks/:id/audio`

- Đặc tả: contract bên dưới `CONFIRMED` theo DEC-009 và DEC-017; triển khai `PRESENT`, kiểm chứng `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-upload-stream-2026-12-15)).
- UC05, [BR-004](../requirements/business-rules.md#br-004)/[BR-005](../requirements/business-rules.md#br-005), [NFR-004](../requirements/quality.md#nfr-004); dữ liệu tracks/users và file máy chủ.
- Quyền: public kể cả Guest khi track chưa gỡ và chủ không khóa. Không dùng cookie hợp lệ để bỏ qua trạng thái public. Request mới kiểm tra DB trước khi mở file; storage path không nhận từ client hoặc trả ra metadata.
- Quyết định: [DEC-009](../decisions/open-decisions.md#dec-009), [DEC-011](../decisions/open-decisions.md#dec-011), [DEC-017](../decisions/open-decisions.md#dec-017); [ADR-0004](../decisions/adr-0004-audio-contract-and-file-lifecycle.md).

### Đầu vào

Path id là định danh track theo [quy ước API](README.md). Range tùy chọn theo byte: một đoạn đóng `bytes=0-1023`, đoạn mở `bytes=1024-`, hoặc suffix `bytes=-1024`. Nhiều khoảng hợp lệ: bỏ qua Range và gửi toàn bộ bằng 200; không triển khai multipart/byteranges trong MVP. Bỏ qua đơn vị Range không hỗ trợ. Nếu các điều kiện HTTP đã qua, GET có `If-Range` cùng `Range` mà validator không xác nhận được thì trả toàn file với `200`.

### Điều kiện HTTP

Kiểm trạng thái track/chủ, DB và khả năng mở file trước. Lỗi khả dụng trả status tương ứng trước khi xét điều kiện. Với audio khả dụng, đánh giá `If-Match` trước `If-None-Match`. API không sử dụng ngày sửa của đại diện audio nên bỏ qua `If-Unmodified-Since` và `If-Modified-Since`.

| Điều kiện | Kết quả khi audio khả dụng |
| --- | --- |
| `If-Match: *` | Tiếp tục đánh giá các điều kiện còn lại. |
| `If-Match` có tag cụ thể | `412 PRECONDITION_FAILED` khi không có tag khớp. |
| `If-None-Match: *` | `304` không body nếu các điều kiện trước đã qua. |
| `If-None-Match` có tag cụ thể | Tiếp tục khi không có tag khớp. |

Chỉ xét Range/If-Range khi các điều kiện trên cho phép phục vụ file. Chuyển sang toàn file khi If-Range không xác nhận được. [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.2.2).

### Response thành công và header

GET trả audio nhị phân ở 200/206. Response 304 có `Cache-Control: no-store` và không có body.

| Tình huống | Status/body | Header liên quan |
| --- | --- | --- |
| Không Range | 200, toàn bộ file | Content-Type audio/mpeg; Accept-Ranges bytes; Content-Length kích thước file |
| Single Range hợp lệ, có dữ liệu | 206, đúng đoạn byte | Content-Type audio/mpeg; Accept-Ranges bytes; Content-Length độ dài đoạn; Content-Range bytes start-end/size |
| Multi-range hợp lệ | 200, toàn bộ file | Như full 200; bỏ qua Range |

Tất cả response của endpoint dùng `Cache-Control: no-store`. Không phát `ETag` hoặc `Last-Modified`. Không dùng redirect sang static file hoặc URL lưu trữ. `audioUrl` trong API-05/07/09 trỏ endpoint này.

### Lỗi và lỗi trong stream

| Tình huống | Status | Error code/body |
| --- | --- | --- |
| Track không có/đã gỡ hoặc chủ khóa | 404 | TRACK_NOT_AVAILABLE trong envelope JSON chung |
| DB còn track hợp lệ nhưng file mất/không đọc được | 503 | MEDIA_UNAVAILABLE, ghi log nội bộ |
| DB không khả dụng | 503 | SERVICE_UNAVAILABLE |
| If-Match không thỏa | 412 | PRECONDITION_FAILED trong envelope JSON |
| Range sai cú pháp | 400 | VALIDATION_ERROR trong envelope JSON |
| Single Range hợp lệ nhưng nằm ngoài file | 416 | RANGE_NOT_SATISFIABLE trong envelope JSON, kèm Content-Range: bytes */size |

Lỗi trước khi gửi audio dùng JSON error envelope và không chứa path nội bộ. Nếu lỗi sau khi đã gửi header/audio: đóng stream và ghi log, không đổi status hoặc chèn JSON vào audio. Chính sách status/header trên chỉ được chốt cho audio, không tự áp vào toàn bộ API.

### Gỡ/khóa và kiểm chứng

Sau commit gỡ/khóa, từ chối request mới; request đã bắt đầu được hoàn tất. no-store không thu hồi byte hoặc buffer đã tải. Không tăng play_count chỉ vì GET audio; sự kiện lượt nghe vẫn API-08/DEC-010.

[TC-08](../testing/acceptance.md#tc-08)/[TC-17](../testing/acceptance.md#tc-17)/[TC-21](../testing/acceptance.md#tc-21). Seek thực tế chờ nghiệm thu.

<a id="api-29"></a>

## API-29 Kiểm tra header audio

`HEAD /api/tracks/:id/audio`

- Đặc tả: `CONFIRMED` trong phạm vi dưới đây; triển khai `PRESENT`, kiểm chứng `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-upload-stream-2026-12-15)).
- UC05, [BR-004](../requirements/business-rules.md#br-004), [NFR-004](../requirements/quality.md#nfr-004); [DEC-009](../decisions/open-decisions.md#dec-009), [DEC-017](../decisions/open-decisions.md#dec-017).
- Public theo cùng điều kiện track/chủ như API-28. Kiểm tra DB và khả năng mở file trước header; không tăng lượt nghe.

### Request/response

Path id và điều kiện HTTP theo API-28. **Bỏ qua Range và If-Range**. HEAD không có body ở mọi status, kể cả 304 và 412. Khi file hợp lệ: 200, Content-Type audio/mpeg, Accept-Ranges bytes, Content-Length kích thước toàn file và Cache-Control no-store. Không phát ETag hoặc Last-Modified.

Track không có/gỡ/chủ khóa: 404; file mất/không đọc được: 503; DB lỗi: 503, đều không JSON body. HEAD giữ `Cache-Control: no-store` ở mọi response và không thêm header lỗi riêng. Không trả 206/416 do Range trên HEAD. Client cần đọc mã lỗi JSON có thể gọi GET.

Kiểm chứng [TC-08](../testing/acceptance.md#tc-08)/[TC-17](../testing/acceptance.md#tc-17); mọi HEAD phải không body. Không tự tạo API metadata mới hoặc route cover.

Chính sách text của API-07/09/10: [BR-006](../requirements/business-rules.md#br-006); scrypt/HS256/CSRF/search/lượt nghe mới tại [xác nhận](../decisions/open-decisions.md#evidence-simple-2026-11-17). Multer là lựa chọn upload đã chốt, chưa có package hoặc middleware thực thi.
