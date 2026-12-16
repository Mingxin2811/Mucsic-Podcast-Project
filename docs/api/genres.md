# API genres

Hợp đồng HTTP local xác nhận ngày 30/11/2026 theo [DEC-017](../decisions/open-decisions.md#dec-017). Ví dụ minh họa hợp đồng.

<a id="api-13"></a>

## API-13 Danh sách thể loại

`GET /api/genres`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-discovery-genres-2026-12-16)).
- Mục tiêu và UC: [UC04](../requirements/use-cases.md#uc04).
- Quyền đang được mô tả: `Public`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-009](../requirements/business-rules.md#br-009). Dữ liệu: [genres](../architecture/data-model.md#genres).
- Quyết định liên quan: [DEC-017](../decisions/open-decisions.md#dec-017).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Không có
```

### Đầu ra

Mã thành công: 200 OK.

Trả mảng Genre theo [cấu trúc response](README.md#response-models).

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "V-Pop",
      "slug": "v-pop",
      "description": "Nhạc Pop thịnh hành..."
    },
    {
      "id": 5,
      "name": "Talkshow & Tâm Sự",
      "slug": "talkshow-tam-su",
      "description": "Đối thoại chân thành..."
    }
  ]
}
```

### Lỗi

Query lạ trả `400 VALIDATION_ERROR`. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

Đọc danh mục thể loại; không có API tạo/sửa/xóa genre trong danh sách này. Xếp `id ASC`. Route này không có query phân trang.

Kiểm thử dự kiến: [TC-07](../testing/acceptance.md#tc-07).

<a id="api-14"></a>

## API-14 Chi tiết thể loại theo slug

`GET /api/genres/:slug`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-discovery-genres-2026-12-16)).
- Mục tiêu và UC: [UC04](../requirements/use-cases.md#uc04).
- Quyền đang được mô tả: `Public`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-004](../requirements/business-rules.md#br-004), [BR-009](../requirements/business-rules.md#br-009). Dữ liệu: [genres](../architecture/data-model.md#genres), [tracks](../architecture/data-model.md#tracks).
- Quyết định liên quan: [DEC-012](../decisions/open-decisions.md#dec-012), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Path param: slug (1–50 ký tự, mẫu ^[a-z0-9]+(?:-[a-z0-9]+)*$)
Query chỉ nhận page, limit và sort ("trending"|"newest", mặc định "newest").
```

### Đầu ra

Mã thành công: 200 OK.

Trả `{genre: Genre, tracks: TrackSummary[]}` theo [cấu trúc response](README.md#response-models). Có `pagination` ở cấp ngoài `data`.

```json
{
  "success": true,
  "data": {
    "genre": {
      "id": 1,
      "name": "V-Pop",
      "slug": "v-pop",
      "description": null
    },
    "tracks": [
      {
        "id": 2,
        "title": "Lạc Trôi",
        "artistName": "Sơn Tùng M-TP",
        "coverImagePath": "/uploads/images/default-cover.png",
        "duration": 234,
        "trackType": "music",
        "playCount": 34500,
        "genre": {
          "id": 1,
          "name": "V-Pop",
          "slug": "v-pop"
        },
        "creator": {
          "id": 2,
          "username": "Sơn Tùng M-TP",
          "channelName": "M-TP Official"
        },
        "audioUrl": "/api/tracks/2/audio",
        "createdAt": "2026-10-12T08:00:00Z"
      }
    ]
  },
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 2
  }
}
```

### Lỗi

`400 VALIDATION_ERROR` khi slug hoặc query không hợp lệ. `404 NOT_FOUND` khi thể loại không tồn tại. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: pagination ở cấp ngoài theo quy ước chung, đọc genre và track được phép hiển thị. Loại track có chủ bị khóa. Sắp xếp newest theo `created_at DESC, id DESC`, trending theo `play_count DESC, id DESC`.

Kiểm thử dự kiến: [TC-07](../testing/acceptance.md#tc-07).
