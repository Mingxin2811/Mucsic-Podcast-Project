# Đồng bộ hợp đồng HTTP theo DEC-017

## Purpose and context

Ghi phần đề xuất HTTP cho MVP local đã được người dùng chấp nhận ngày 30/11/2026. [Sổ quyết định](../decisions/open-decisions.md#dec-017).

## Scope and dependencies

Cập nhật quy ước HTTP, hợp đồng API và expected của các kịch bản liên quan trong `docs/`. Các nhánh cụ thể chưa có xác nhận vẫn được ghi rõ ở DEC-017. Thứ tự khóa và đối chiếu giao dịch nhiều bảng hoặc file thuộc DEC-022.

## Progress

- [x] 30/11/2026 đối chiếu xác nhận, đặc tả hiện hành và giới hạn phạm vi.
- [x] 30/11/2026 đồng bộ sổ quyết định, API, kiến trúc, yêu cầu và nghiệm thu.
- [x] 30/11/2026 kiểm tra liên kết, JSON mẫu, mã API/TC và diff.

## Milestones and concrete steps

1. Ghi bằng chứng và phạm vi xác nhận tại DEC-017. Kiểm tra văn bản quyết định phân biệt phần được duyệt và phần còn mở.
2. Cập nhật chủ sở hữu từng hợp đồng, ma trận truy xuất và expected liên quan. Đối chiếu các ngoại lệ OTP, Creator, playlist và audio với quyết định trước.
3. Kiểm tra nội dung Markdown và phạm vi diff. Ghi môi trường, kiểm tra thực tế và giới hạn vào kế hoạch.

## Validation and acceptance

Kiểm tra tĩnh liên kết nội bộ, JSON mẫu, method/path của danh mục, mã API và TC, trạng thái DEC và whitespace. Đọc lại các nhánh Origin/CSRF, login, lượt nghe, cover và Range.

## Recovery and compatibility

Giữ mã API và method/path. Rà soát diff Markdown để phát hiện ví dụ cũ xung đột với hợp đồng đã xác nhận.

## Surprises & Discoveries

Một số trang API dùng bảng lỗi lịch sử như một phần minh họa. Cần đối chiếu từng dòng với mapping mới và đánh dấu những phần đặc tả chưa được xác nhận.

## Decision Log

Ngày 30/11/2026, người dùng trong phiên chấp nhận các đề xuất HTTP local. [Bằng chứng](../decisions/open-decisions.md#evidence-http-contracts-2026-11-30).

## Outcomes & Retrospective

Kiểm tra tĩnh ngày 30/11/2026 trên Windows/PowerShell với Python 3.14.0 và `git diff --check`. Đã đối chiếu 52 file Markdown, 1.314 liên kết nội bộ, 19 khối JSON, method/path và truy xuất của 39 API-ID, 21 TC `NOT_RUN` và 17 DEC `ACCEPTED`/5 DEC `OPEN`. Đã rà lại các nhánh Origin/CSRF, login, lượt nghe, cover, Range và ngoại lệ OTP/playlist.

Các quy tắc được duyệt đã đồng bộ vào tài liệu. DEC-017 còn `OPEN` cho chi tiết cấp endpoint chưa xác nhận. Không có lần chạy runtime, migration hoặc nghiệm thu nghiệp vụ trong đợt này.
