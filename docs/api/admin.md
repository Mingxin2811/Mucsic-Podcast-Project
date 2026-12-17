# API admin

Hợp đồng HTTP local xác nhận ngày 30/11/2026 theo [DEC-017](../decisions/open-decisions.md#dec-017). Ví dụ minh họa hợp đồng.

<a id="api-22"></a>

## API-22 Danh sách tài khoản

`GET /api/admin/users`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#admin-users-2026-12-15)).
- Mục tiêu và UC: [UC10](../requirements/use-cases.md#uc10).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB), RequireRole("admin")`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-001](../requirements/business-rules.md#br-001), [BR-003](../requirements/business-rules.md#br-003). Dữ liệu: [users](../architecture/data-model.md#users).
- Quyết định liên quan: [DEC-012](../decisions/open-decisions.md#dec-012), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Query params:
- role: "listener" | "creator" | "admin" (tùy chọn)
- status: "active" | "banned" (tùy chọn)
- keyword: string (tìm theo email, username)
- page: int, limit: int
```

### Đầu ra

Mã thành công: 200 OK.

Trả mảng tài khoản gồm `id` số nguyên, `username`, `email`, `avatarUrl`, `createdAt` chuỗi, `role` là listener/creator/admin, `creatorStatus` là none/pending/approved/rejected, `channelName`, `emailVerifiedAt`, `deletedAt` là chuỗi hoặc null. Có `pagination` ở cấp ngoài `data`.

```json
{
  "success": true,
  "data": [
    {
      "id": 2,
      "username": "Sơn Tùng M-TP",
      "email": "sontung@mtp.vn",
      "role": "creator",
      "creatorStatus": "approved",
      "channelName": "M-TP Official",
      "createdAt": "2026-10-07T08:00:00Z",
      "deletedAt": null,
      "avatarUrl": "/uploads/images/default-avatar.png",
      "emailVerifiedAt": "2026-10-07T08:01:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 8
  }
}
```

### Lỗi

Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: chỉ Admin, không password_hash; email chuẩn hóa, query/pagination theo quy ước. Keyword email/username dùng chuẩn hóa/mọi từ/giới hạn BR-009 đã chốt; xếp theo `created_at DESC, id DESC`.

Kiểm thử dự kiến: [TC-15](../testing/acceptance.md#tc-15).

<a id="api-23"></a>

## API-23 Khóa và mở khóa tài khoản

`PATCH /api/admin/users/:id/status`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#admin-users-2026-12-15)).
- Mục tiêu và UC: [UC10](../requirements/use-cases.md#uc10).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB), RequireRole("admin")`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-001](../requirements/business-rules.md#br-001), [BR-003](../requirements/business-rules.md#br-003), [BR-004](../requirements/business-rules.md#br-004). Dữ liệu: [users](../architecture/data-model.md#users).
- Quyết định liên quan: [DEC-006](../decisions/open-decisions.md#dec-006), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018), [DEC-022](../decisions/open-decisions.md#dec-022).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Path param: id (int, user_id)
Body JSON:
{
  "action": "ban" | "unban"
}
```

### Đầu ra

Mã thành công: 200 OK.

Trả `data: {id, deletedAt}` cho cả thay đổi và thao tác lặp. `id` là số nguyên và `deletedAt` là chuỗi ISO 8601 UTC hoặc null.

```json
{
  "success": true,
  "message": "Khóa tài khoản người dùng thành công",
  "data": {
    "id": 8,
    "deletedAt": "2026-11-01T08:00:00Z"
  }
}
```

### Lỗi

`403 FORBIDDEN` khi khóa chính mình hoặc Admin khác. Trả `404 NOT_FOUND` khi tài khoản không tồn tại. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: ban user không phải Admin đặt deleted_at và thu hồi tất cả phiên; unban đặt NULL nhưng phải login lại. Cấm tự khóa/khóa Admin khác. Khóa Creator tạm ẩn nội dung, mở khóa không phục hồi track gỡ riêng. Ban lặp giữ mốc khóa cũ và bảo đảm không còn phiên hoạt động. Unban lặp giữ `deletedAt: null`. Cả hai trả `200`. Khi Creator thực sự thay đổi trạng thái hiển thị, cập nhật thứ tự các playlist liên quan trong cùng giao dịch. [Khóa trạng thái hiển thị](../architecture/data-model.md#playlist-visibility-transactions).

Kiểm thử dự kiến: [TC-05](../testing/acceptance.md#tc-05), [TC-15](../testing/acceptance.md#tc-15).

<a id="api-24"></a>

## API-24 Hồ sơ Creator chờ duyệt

`GET /api/admin/creators/pending`

Đặc tả `CONFIRMED` trong phạm vi ghi dưới. Triển khai `PRESENT`, kiểm chứng `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#creator-module-2026-12-12)). Yêu cầu phiên hợp lệ và quyền Admin. Query `page`, `limit` theo [quy ước API](README.md).

Trả `200` với `data` là mảng hồ sơ `pending` của user hoạt động và `pagination: {page, limit, total}` ở cấp ngoài. Mỗi phần tử có các trường của [hồ sơ Creator](creator-applications.md#creator-application-response) cùng `username` và `email` của người nộp. Xếp hồ sơ cũ nhất trước theo `submittedAt ASC, applicationId ASC`. `submittedAt` là ngày gửi hồ sơ.

```json
{
  "success": true,
  "data": [
    {
      "applicationId": 14,
      "username": "minhnguyen",
      "email": "minh@example.test",
      "status": "pending",
      "submittedAt": "2026-11-22T03:00:00Z",
      "submittedChannelName": "Nhạc buổi sáng",
      "submittedBio": null,
      "activityField": "Nhạc acoustic",
      "reviewedAt": null,
      "reviewedBy": null,
      "rejectionReason": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1
  }
}
```

Lỗi xác thực, phân quyền và dịch vụ theo [quy ước API](README.md). [DEC-005](../decisions/open-decisions.md#dec-005), [TC-18](../testing/acceptance.md#tc-18).

<a id="api-25"></a>

## API-25 Duyệt hoặc từ chối Creator

`PATCH /api/admin/creators/:id/review`

Đặc tả `CONFIRMED` trong phạm vi ghi dưới. Triển khai `PRESENT`, kiểm chứng `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#creator-module-2026-12-12)). Yêu cầu phiên hợp lệ, quyền Admin, CSRF và Origin.

Path `:id` là `applicationId`. Body có `decision` là `approve` hoặc `reject`. Với `reject`, `rejectionReason` bắt buộc, là chuỗi 1–500 ký tự sau trim. Với `approve`, request phải bỏ trường `rejectionReason`.

Trả `200` với `data: {application, role}`. `application` là [hồ sơ đã cập nhật](creator-applications.md#creator-application-response) và `role` là role hiện tại của người nộp. Input sai trả `400 VALIDATION_ERROR`; hồ sơ không tồn tại trả `404 NOT_FOUND`; hồ sơ đã được xử lý trả `409 CONFLICT`.

Chỉ review hồ sơ `pending`. Duyệt cấp quyền Creator, từ chối giữ quyền hiện tại. Quyền DB có hiệu lực ở request tiếp theo. Review khóa hàng Admin và người nộp theo ID rồi khóa hàng hồ sơ. Kiểm lại điều kiện dưới khóa, ghi hồ sơ và role cùng giao dịch khi approve. [Giao dịch Creator](../architecture/data-model.md#creator-review-transaction). [BR-002](../requirements/business-rules.md#br-002), [DEC-005](../decisions/open-decisions.md#dec-005), [TC-18](../testing/acceptance.md#tc-18).

<a id="api-26"></a>

## API-26 Danh sách nội dung kiểm duyệt

`GET /api/admin/tracks`

- Đặc tả: `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-play-moderation-2026-12-16)).
- Mục tiêu và UC: [UC11](../requirements/use-cases.md#uc11).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB), RequireRole("admin")`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-001](../requirements/business-rules.md#br-001), [BR-004](../requirements/business-rules.md#br-004). Dữ liệu: [tracks](../architecture/data-model.md#tracks), [users](../architecture/data-model.md#users).
- Quyết định liên quan: [DEC-012](../decisions/open-decisions.md#dec-012), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Query params:
- status: "all" | "active" | "deleted" (tùy chọn, mặc định "all")
- type: "music" | "podcast" (tùy chọn)
- keyword: string
- page: int, limit: int
```

### Đầu ra

Mã thành công: 200 OK.

Trả mảng track kiểm duyệt. Mỗi phần tử có `id`, `duration`, `playCount` là số nguyên, `title`, `artistName`, `coverImagePath`, `createdAt` là chuỗi, `trackType` là music/podcast và `deletedAt` là chuỗi hoặc null. `genre` gồm `id` số nguyên, `name` và `slug` chuỗi. `creator` gồm `id` số nguyên, `username` chuỗi, `channelName` và `deletedAt` là chuỗi hoặc null. Có `pagination` ở cấp ngoài `data`.

```json
{
  "success": true,
  "data": [
    {
      "id": 8,
      "title": "Bản Thu Vi Phạm Bản Quyền",
      "artistName": "Nghệ Sĩ Nặc Danh",
      "trackType": "music",
      "playCount": 300,
      "creator": {
        "id": 2,
        "username": "Sơn Tùng M-TP",
        "channelName": "M-TP Official",
        "deletedAt": null
      },
      "createdAt": "2026-10-20T08:00:00Z",
      "deletedAt": "2026-10-30T15:00:00Z",
      "duration": 250,
      "coverImagePath": "/uploads/images/default-cover.png",
      "genre": {
        "id": 2,
        "name": "Pop Ballad",
        "slug": "pop-ballad"
      }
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

Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: Admin đọc track active/deleted theo query, không áp bộ lọc public cho kho kiểm duyệt. `status` lọc theo `tracks.deleted_at`. `creator.deletedAt` thể hiện tài khoản chủ bị khóa độc lập với trạng thái track. Xếp `created_at DESC, id DESC`.

Kiểm thử dự kiến: [TC-16](../testing/acceptance.md#tc-16).

<a id="api-27"></a>

## API-27 Gỡ nội dung vi phạm

`DELETE /api/admin/tracks/:id`

- Đặc tả: xóa mềm và gỡ lặp đúng quyền `CONFIRMED`; triển khai: `PRESENT`; kiểm chứng: `PASS` trên PostgreSQL thử riêng ([bằng chứng](../project/status.md#tracks-play-moderation-2026-12-16)).
- Mục tiêu và UC: [UC11](../requirements/use-cases.md#uc11).
- Quyền đang được mô tả: `Auth(cookie JWT + phiên DB), RequireRole("admin")`. Quy tắc sở hữu/ngoại lệ vẫn phải áp dụng.
- Quy tắc: [BR-001](../requirements/business-rules.md#br-001), [BR-004](../requirements/business-rules.md#br-004). Dữ liệu: [tracks](../architecture/data-model.md#tracks).
- Quyết định liên quan: [DEC-005](../decisions/open-decisions.md#dec-005), [DEC-009](../decisions/open-decisions.md#dec-009), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018), [DEC-022](../decisions/open-decisions.md#dec-022).

### Đầu vào đang được mô tả

Khối sau ghi kiểu, điều kiện hoặc trường của request; phần chú thích kiểu không phải payload có thể gửi nguyên văn.

```text
Path param: id (int)
```

### Đầu ra minh họa

**CONFIRMED: HTTP 204 No Content, không body và không JSON envelope.** Lỗi và header chung theo [quy ước API](README.md).

### Lỗi

`404 NOT_FOUND` khi track không tồn tại. Gỡ lặp đúng quyền trả `204`. Lỗi giao thức, quyền và dịch vụ theo [quy ước API](README.md).

### Tác động dữ liệu và giới hạn

CONFIRMED: Admin soft delete track, giữ file/hàng/liên kết, chặn audio mới; request đã bắt đầu được hoàn tất. Thành công 204 không body; restore/hard delete ngoài MVP. Gỡ lặp đúng quyền trả `204`. Audit/lý do kiểm duyệt chưa xác nhận, audio đã có [API-28/29](tracks.md#api-28).

Kiểm thử dự kiến: [TC-16](../testing/acceptance.md#tc-16), [TC-17](../testing/acceptance.md#tc-17).

API-22 tìm email/username, API-26 tìm title/artist bằng quy tắc [BR-009](../requirements/business-rules.md#br-009). API-24 trả creator_applications đích; creatorStatus suy ra hồ sơ/users.role nguồn quyền.
