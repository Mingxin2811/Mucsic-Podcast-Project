# API playlists

Hợp đồng HTTP local xác nhận ngày 30/11/2026 theo [DEC-017](../decisions/open-decisions.md#dec-017). Ví dụ minh họa hợp đồng.

<a id="api-15"></a>

## API-15 Danh sách playlist của tôi

`GET /api/playlists`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL 18.4 thử riêng ([PLAYLISTS-CRUD-20261217-01](../project/status.md#playlists-crud-2026-12-17)).
- Mục tiêu và UC: [UC07](../requirements/use-cases.md#uc07).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB)`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-004](../requirements/business-rules.md#br-004), [BR-007](../requirements/business-rules.md#br-007). Dữ liệu: [playlists](../architecture/data-model.md#playlists), [playlist_tracks](../architecture/data-model.md#playlist-tracks).
- Quyết định liên quan: [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018), [DEC-019](../decisions/open-decisions.md#dec-019).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Không có body. Dùng cookie phiên theo [quy ước API](README.md).
```

### Đầu ra

Mã thành công: 200 OK.

Trả mảng PlaylistSummary theo [cấu trúc response](README.md#response-models).

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "Nhạc Chill Học Bài & Lập Trình",
      "description": "Giai điệu nhẹ nhàng tăng tập trung...",
      "coverImagePath": "/uploads/images/playlist-study.jpg",
      "trackCount": 4,
      "createdAt": "2026-10-18T09:00:00Z"
    }
  ]
}
```

### Lỗi

Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: playlist của user xác thực, chưa xóa; trackCount chỉ đếm track chưa gỡ/chủ không khóa. Admin không được đọc playlist người khác; xếp `created_at DESC, id DESC`. Danh sách này không phân trang.

Kiểm thử dự kiến: [TC-12](../testing/acceptance.md#tc-12), [TC-14](../testing/acceptance.md#tc-14).

<a id="api-16"></a>

## API-16 Tạo playlist

`POST /api/playlists`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL 18.4 thử riêng ([PLAYLISTS-CRUD-20261217-01](../project/status.md#playlists-crud-2026-12-17)).
- Mục tiêu và UC: [UC07](../requirements/use-cases.md#uc07).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB)`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-007](../requirements/business-rules.md#br-007). Dữ liệu: [playlists](../architecture/data-model.md#playlists).
- Quyết định liên quan: [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-022](../decisions/open-decisions.md#dec-022).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
{
  "title": "string (bắt buộc, 1–100 ký tự sau trim)",
  "description": "string hoặc null (tùy chọn, tối đa 5.000 ký tự sau trim)"
}
```

### Đầu ra

Mã thành công: 201 Created.

Trả PlaylistSummary với `trackCount: 0` theo [cấu trúc response](README.md#response-models).

```json
{
  "success": true,
  "message": "Tạo playlist thành công",
  "data": {
    "id": 5,
    "title": "Podcast Buổi Sáng",
    "description": "Những bài học ngắn đầu ngày",
    "coverImagePath": "/uploads/images/default-playlist.png",
    "createdAt": "2026-11-01T08:00:00Z",
    "trackCount": 0
  }
}
```

### Lỗi

Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: tạo playlist gắn user xác thực, thiếu ảnh dùng mặc định; 201. Không public/private; mô tả rỗng sau trim lưu `null`.

Kiểm thử dự kiến: [TC-12](../testing/acceptance.md#tc-12).

<a id="api-17"></a>

## API-17 Chi tiết playlist cá nhân

`GET /api/playlists/:id`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL 18.4 thử riêng ([PLAYLISTS-CRUD-20261217-01](../project/status.md#playlists-crud-2026-12-17)).
- Mục tiêu và UC: [UC07](../requirements/use-cases.md#uc07).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB)`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-004](../requirements/business-rules.md#br-004), [BR-007](../requirements/business-rules.md#br-007), [BR-008](../requirements/business-rules.md#br-008). Dữ liệu: [playlists](../architecture/data-model.md#playlists), [playlist_tracks](../architecture/data-model.md#playlist-tracks), [tracks](../architecture/data-model.md#tracks).
- Quyết định liên quan: [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018), [DEC-019](../decisions/open-decisions.md#dec-019).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Path param: id (int)
```

### Đầu ra

Mã thành công: 200 OK.

Trả PlaylistDetail theo [cấu trúc response](README.md#response-models). Nếu không có track hiển thị, `tracks: []`.

```json
{
  "success": true,
  "data": {
    "id": 1,
    "title": "Nhạc Chill Học Bài & Lập Trình",
    "description": "Giai điệu nhẹ nhàng tăng tập trung...",
    "coverImagePath": "/uploads/images/playlist-study.jpg",
    "trackCount": 2,
    "createdAt": "2026-10-18T09:00:00Z",
    "tracks": [
      {
        "id": 6,
        "title": "Lạ Lùng",
        "artistName": "Vũ.",
        "coverImagePath": "/uploads/images/default-cover.png",
        "duration": 258,
        "trackType": "music",
        "playCount": 13452,
        "audioUrl": "/api/tracks/6/audio",
        "sortOrder": 1,
        "addedAt": "2026-10-18T09:10:00Z"
      },
      {
        "id": 5,
        "title": "Bước Qua Nhau",
        "artistName": "Vũ.",
        "coverImagePath": "/uploads/images/default-cover.png",
        "duration": 257,
        "trackType": "music",
        "playCount": 15654,
        "audioUrl": "/api/tracks/5/audio",
        "sortOrder": 2,
        "addedAt": "2026-10-19T10:00:00Z"
      }
    ]
  }
}
```

### Lỗi

`404 NOT_FOUND` khi tài nguyên không tồn tại hoặc thuộc người khác. `404` khi playlist đã xóa. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: chỉ chủ; không đọc playlist đã xóa. Track gỡ/chủ khóa bị loại, vẫn giữ liên kết; đọc thứ tự liên tục từ 1. Không thay đổi liên kết chỉ vì lọc hiển thị. [API-38](#api-38) nhận và trả thứ tự ID hiển thị; thao tác ghi theo [giao dịch hiển thị](../architecture/data-model.md#playlist-visibility-transactions).

Kiểm thử dự kiến: [TC-12](../testing/acceptance.md#tc-12), [TC-14](../testing/acceptance.md#tc-14), [TC-16](../testing/acceptance.md#tc-16).

<a id="api-18"></a>

## API-18 Đổi tên và mô tả playlist

`PATCH /api/playlists/:id`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL 18.4 thử riêng ([PLAYLISTS-CRUD-20261217-01](../project/status.md#playlists-crud-2026-12-17)).
- Mục tiêu và UC: [UC07](../requirements/use-cases.md#uc07).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB)`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-007](../requirements/business-rules.md#br-007). Dữ liệu: [playlists](../architecture/data-model.md#playlists).
- Quyết định liên quan: [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-019](../decisions/open-decisions.md#dec-019).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Path param: id (int)
Body JSON:
{
  "title": "string, 1–100 ký tự sau trim (tùy chọn)",
  "description": "string hoặc null (tùy chọn, tối đa 5.000 ký tự sau trim)"
}
```

### Đầu ra

Mã thành công: 200 OK.

Trả PlaylistSummary đã cập nhật theo [cấu trúc response](README.md#response-models).

```json
{
  "success": true,
  "message": "Cập nhật playlist thành công",
  "data": {
    "id": 1,
    "title": "Nhạc Chill Học Bài & Code Đồ Án",
    "description": null,
    "coverImagePath": "/uploads/images/playlist-study.jpg",
    "trackCount": 4,
    "createdAt": "2026-10-18T09:00:00Z"
  }
}
```

### Lỗi

`404 NOT_FOUND` khi tài nguyên không tồn tại hoặc thuộc người khác. `404` khi playlist đã xóa. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: chủ PATCH title/description trên playlist chưa xóa; omitted giữ nguyên, null chỉ xóa field được cho phép. PATCH rỗng 400 đã chốt; mô tả nhận `null` hoặc chuỗi, rỗng sau trim thành `null`. Title khi gửi phải là chuỗi hợp lệ.

Kiểm thử dự kiến: [TC-12](../testing/acceptance.md#tc-12), [TC-14](../testing/acceptance.md#tc-14).

<a id="api-19"></a>

## API-19 Xóa mềm playlist

`DELETE /api/playlists/:id`

- Đặc tả: xóa mềm và gỡ lặp đúng chủ `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL 18.4 thử riêng ([PLAYLISTS-CRUD-20261217-01](../project/status.md#playlists-crud-2026-12-17)).
- Mục tiêu và UC: [UC07](../requirements/use-cases.md#uc07).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB)`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-004](../requirements/business-rules.md#br-004), [BR-007](../requirements/business-rules.md#br-007). Dữ liệu: [playlists](../architecture/data-model.md#playlists).
- Quyết định liên quan: [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-019](../decisions/open-decisions.md#dec-019), [DEC-022](../decisions/open-decisions.md#dec-022).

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

CONFIRMED: soft delete playlist đúng chủ, giữ track/liên kết; thành công 204 không body, không sửa playlist đã xóa. Restore ngoài MVP, gỡ lặp đúng chủ trả `204`.

Kiểm thử dự kiến: [TC-12](../testing/acceptance.md#tc-12), [TC-14](../testing/acceptance.md#tc-14), [TC-16](../testing/acceptance.md#tc-16).

<a id="api-20"></a>

## API-20 Thêm track vào playlist

`POST /api/playlists/:id/tracks`

Đặc tả `CONFIRMED` trong phạm vi ghi dưới. Triển khai `PRESENT`, kiểm chứng `PASS` trên PostgreSQL 18.4 thử riêng ([PLAYLISTS-ORDER-20261217-01](../project/status.md#playlists-order-2026-12-17)). Chỉ chủ playlist chưa xóa, kể cả Admin chỉ sửa playlist của mình. Cookie, CSRF và Origin theo [quy ước API](README.md).

Path `:id` là ID playlist. Body nhận `{trackId}` với `trackId` là số nguyên bắt buộc. Thêm lần đầu trả `201` và đưa track vào cuối danh sách. Thêm lại track đang hiển thị trả `200` với vị trí hiện tại và giữ nguyên liên kết. Cả hai trả `data: {playlistId, trackId, sortOrder}`. Track không khả dụng, gồm track bị ẩn hoặc đã gỡ, trả `404 NOT_FOUND`.

Thao tác giữ khóa chia sẻ cho trạng thái hiển thị rồi khóa playlist trong transaction. Thứ tự hiển thị bắt đầu từ 1; track ẩn không xuất hiện và không tính vào số track. Thứ tự khóa theo [giao dịch hiển thị](../architecture/data-model.md#playlist-visibility-transactions), quyền sở hữu và lỗi HTTP theo [quy ước API](README.md). [DEC-005](../decisions/open-decisions.md#dec-005), [TC-13](../testing/acceptance.md#tc-13)/[TC-14](../testing/acceptance.md#tc-14).

<a id="api-21"></a>

## API-21 Gỡ track khỏi playlist

`DELETE /api/playlists/:id/tracks/:trackId`

Đặc tả `CONFIRMED` trong phạm vi ghi dưới. Triển khai `PRESENT`, kiểm chứng `PASS` trên PostgreSQL 18.4 thử riêng ([PLAYLISTS-ORDER-20261217-01](../project/status.md#playlists-order-2026-12-17)). Chỉ chủ playlist chưa xóa, kể cả Admin chỉ sửa playlist của mình. Cookie, CSRF và Origin theo [quy ước API](README.md).

Path `:id` và `:trackId` lần lượt là ID playlist và ID track. Sau khi kiểm tra playlist tồn tại, chưa xóa và thuộc người gọi, trả `204` không body khi gỡ thành công hoặc khi liên kết đã vắng. Khi liên kết tồn tại, xóa liên kết và đánh lại thứ tự trong transaction khóa playlist. Track được giữ lại trong kho.

Quyền sở hữu và lỗi tài nguyên theo [quy ước API](README.md), thứ tự khóa theo [giao dịch hiển thị](../architecture/data-model.md#playlist-visibility-transactions). [DEC-005](../decisions/open-decisions.md#dec-005), [TC-13](../testing/acceptance.md#tc-13)/[TC-14](../testing/acceptance.md#tc-14).

<a id="api-38"></a>

## API-38 Sắp thứ tự playlist

`PATCH /api/playlists/:id/order`

Đặc tả `CONFIRMED` theo [DEC-019](../decisions/open-decisions.md#dec-019) và [DEC-005](../decisions/open-decisions.md#dec-005). Triển khai `PRESENT`, kiểm chứng `PASS` trên PostgreSQL 18.4 thử riêng ([PLAYLISTS-ORDER-20261217-01](../project/status.md#playlists-order-2026-12-17)). Chỉ chủ playlist chưa xóa, kể cả Admin chỉ sửa playlist của mình. Cookie, CSRF và Origin theo [quy ước API](README.md).

Body nhận `{trackIds}`, là mảng số nguyên dương không trùng, chứa toàn bộ ID đang hiển thị. Mảng sai kiểu, phần tử sai kiểu hoặc trùng ID trả `400 VALIDATION_ERROR`. Backend khóa playlist và so tập ID với tập đang hiển thị. Tập khác trả `409 CONFLICT` để client tải lại. Mảng rỗng thành công khi playlist không có track hiển thị.

Trả `200` với `data: {playlistId, trackIds}`, trong đó `trackIds` theo thứ tự hiển thị đã lưu. Liên kết ẩn giữ ở cuối và hiện lại ở cuối; các track hiển thị được đọc theo thứ tự liên tục từ 1. Hai lượt reorder hợp lệ chạy tuần tự, lần hoàn tất sau quyết định thứ tự cuối. DDL đã có UNIQUE kiểm tại commit. Track vừa hiện lại vào cuối nhóm hiển thị kể cả khi không có request reorder trong lúc bị ẩn. [Giao dịch hiển thị](../architecture/data-model.md#playlist-visibility-transactions). [Schema](../architecture/data-model.md#target-model), [TC-13](../testing/acceptance.md#tc-13)/[TC-14](../testing/acceptance.md#tc-14).
