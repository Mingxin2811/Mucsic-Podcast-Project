# Đồng bộ giao dịch và phục hồi media theo DEC-022

## Purpose and context

Ghi nhận phương án cho MVP local được người dùng chấp nhận ngày 30/11/2026. Phương án bao gồm migration OTP, thứ tự khóa giao dịch và phục hồi file. [Sổ quyết định](../decisions/open-decisions.md#dec-022).

## Scope and dependencies

Cập nhật sổ quyết định, ADR, tài liệu sở hữu hành vi, truy xuất và kịch bản nghiệm thu. Hiện trạng triển khai xem [status](../project/status.md). Hợp đồng HTTP còn mở thuộc DEC-017, bộ demo thuộc DEC-020.

## Progress

- [x] 30/11/2026 đối chiếu xác nhận với migration khởi tạo và các hợp đồng nghiệp vụ.
- [x] 30/11/2026 đồng bộ quyết định và tài liệu sở hữu hành vi.
- [x] 30/11/2026 kiểm tra liên kết, truy xuất, trạng thái và phạm vi thay đổi.

## Milestones and concrete steps

1. Cập nhật sổ quyết định và ADR. Đối chiếu nội dung với phương án được duyệt.
2. Cập nhật mô hình dữ liệu, vòng đời file, các API và TC liên quan. Đối chiếu thứ tự khóa, trạng thái sau commit và ranh giới giữa quy tắc DB với hợp đồng HTTP.
3. Kiểm tra Markdown, liên kết, mã DEC/ADR/TC và whitespace. Ghi kết quả thực tế vào kế hoạch.

## Validation and acceptance

Rà tĩnh các ca hai Admin duyệt cùng hồ sơ, reorder cạnh tranh với khóa/mở khóa Creator, lượt nghe đồng thời ở biên 30 phút, và cả hai kết quả của mất kết nối khi COMMIT. Kiểm tra phần OTP nullable được mô tả là migration mới và giữ trạng thái chờ triển khai.

## Recovery and compatibility

Giữ thông tin lần chạy migration khởi tạo và các mốc xác nhận cũ. Rà diff Markdown cùng các thay đổi đang có trong working tree để bảo toàn nội dung đã được duyệt trước đó.

## Surprises & Discoveries

Mô tả cũ đề cập danh sách dọn cover như một cấu trúc còn mở. Phương án được duyệt dùng quá trình quét file và đối chiếu tham chiếu DB sau commit, với một tiến trình backend quản lý thư mục media.

## Decision Log

Ngày 30/11/2026, người dùng chấp nhận phương án DEC-022. [Bằng chứng](../decisions/open-decisions.md#evidence-database-transactions-2026-11-30).

## Outcomes & Retrospective

Ngày 30/11/2026, kiểm tra tĩnh trên Windows/PowerShell với Python 3.14.0. Đã đối chiếu 54 file Markdown, 1.383 liên kết nội bộ, 19 khối JSON mẫu, method/path và truy xuất 39 API-ID, 18 DEC `ACCEPTED`/4 DEC `OPEN`, 11 ADR và 21 TC `NOT_RUN`. Đã đối chiếu các ca cạnh tranh, điều kiện rollback OTP và đối chiếu tham chiếu media với tài liệu sở hữu. `git diff --check` qua trên cả tài liệu tracked và hai file mới.

Diff backend, database và frontend rỗng. Migration tiến, các API nghiệp vụ và job dọn còn chờ triển khai. Không có lần chạy runtime hoặc nghiệm thu trong đợt này.
