# ADR-0011 Giao dịch nghiệp vụ và phục hồi media local

Trạng thái **Accepted** ngày 30/11/2026, Asia/Saigon. Người xác nhận là người dùng trong phiên. [DEC-022](open-decisions.md#dec-022), [bằng chứng](open-decisions.md#evidence-database-transactions-2026-11-30).

## Bối cảnh

Migration khởi tạo đã có chín bảng. Các thao tác duyệt Creator, thay đổi hiển thị playlist và tính lượt nghe cần phối hợp khi chạy đồng thời. Filesystem và PostgreSQL có vòng đời riêng khi công bố hoặc dọn file.

## Quyết định

- Dùng migration tiến riêng để bỏ `NOT NULL` trên `otp_challenges.request_ip`. Rollback chỉ đặt lại ràng buộc khi toàn bộ giá trị đã khác `NULL`. [Thay đổi cột IP](../architecture/data-model.md#reset-request-ip-storage).
- Dùng transaction ngắn ở `READ COMMITTED`, cùng một client `pg` cho mỗi giao dịch. Lấy advisory lock khi cần trước các khóa hàng, rồi khóa theo thứ tự `users` → `tracks` → `playlists` → hàng phụ thuộc. Các hàng cùng bảng được khóa theo ID tăng dần. Advisory lock chia sẻ cho thao tác playlist và khóa độc quyền khi gỡ track hoặc khóa/mở khóa Creator. Duyệt cập nhật hồ sơ và quyền cùng transaction. Cooldown dùng upsert có điều kiện cùng thao tác tăng bộ đếm. [Giao dịch nghiệp vụ](../architecture/data-model.md#business-transactions).
- Một tiến trình backend quản lý thư mục media. Dùng thư mục tạm theo UUID, theo dõi thao tác đang chạy trong bộ nhớ và phối hợp công bố/dọn bằng advisory lock media. Đối chiếu tham chiếu sau khi lấy cùng khóa nếu kết quả COMMIT chưa rõ. Quét file và kiểm tra DB trước khi xóa. [Vòng đời media](../architecture/security-and-media.md#file-lifecycle).

## Hệ quả

Khóa/mở khóa Creator có thể cập nhật thứ tự nhiều playlist trong một giao dịch. Track vừa hiện lại nằm sau các track vốn đang hiển thị. Media dùng các tham chiếu hiện có và quét file định kỳ. Phương án áp dụng cho MVP local theo [ADR-0010](adr-0010-local-runtime-scope.md). Các contract HTTP còn mở thuộc DEC-017. [Hiện trạng triển khai](../project/status.md#database-transactions-2026-11-30).
