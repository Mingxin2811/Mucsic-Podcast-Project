# Hoàn tất hợp đồng HTTP local theo DEC-017

## Purpose and context

Ngày 30/11/2026, người dùng chấp nhận phương án hoàn tất các điểm còn mở của DEC-017. [Sổ quyết định](../decisions/open-decisions.md#dec-017).

## Scope and dependencies

Đồng bộ quy ước HTTP, các schema response được duyệt, ví dụ API và kịch bản nghiệm thu. Các giao dịch nghiệp vụ dùng DEC-022. Hiện trạng triển khai và các lần chạy kiểm thử được theo dõi tại [status](../project/status.md).

## Progress

- [x] Đối chiếu các mục còn mở và xác nhận của người dùng.
- [x] Đồng bộ API, yêu cầu, truy xuất và kịch bản nghiệm thu.
- [x] Đối chiếu liên kết, schema, ví dụ và trạng thái trước khi bàn giao.

## Milestones and concrete steps

1. Ghi bằng chứng và đánh dấu đúng phạm vi DEC-017.
2. Cập nhật thứ tự kiểm tra request, cookie, PATCH, điều kiện HTTP và response cấp endpoint.
3. Kiểm tra các nhánh chồng lỗi, body/header audio, cấu trúc 15 response, 39 đường dẫn API và 21 TC.

## Validation and acceptance

Đối chiếu tĩnh với hợp đồng được duyệt và kiểm chứng mỗi mẫu JSON phù hợp hình dạng response cùng ghi chú phân trang của API. Ghi kết quả kiểm tra tại cuối kế hoạch.

## Recovery and compatibility

Giữ method/path, mã API/UC/TC, các ngoại lệ OTP và quyết định giao dịch đã được duyệt. Đối chiếu diff để giữ nội dung từ các đợt trước.

## Surprises & Discoveries

Bản nháp tiêu đề ghi 13 endpoint, danh sách thực tế có 15. Các trường nullable phải xuất hiện trong response với giá trị null khi thiếu.

## Decision Log

Người dùng chấp nhận phương án hoàn tất DEC-017, gồm challenge riêng cho cookie phiên. [Bằng chứng](../decisions/open-decisions.md#evidence-http-contract-closure-2026-11-30).

## Outcomes & Retrospective

Kiểm tra tĩnh ngày 30/11/2026 trên Windows/PowerShell với Python 3.14.0. Đã đối chiếu 55 file Markdown, 1.391 liên kết nội bộ, 20 khối JSON, method/path và truy xuất của 39 API-ID, 11 ADR, 19 DEC `ACCEPTED`/3 DEC `OPEN` và 21 TC `NOT_RUN`. Đối chiếu 15 ví dụ response với các trường bắt buộc, kiểu, giá trị nullable và phân trang. Kiểm tra mẫu `VALIDATION_ERROR`, thứ tự Origin/phiên, challenge 401, cover và điều kiện audio.

`git diff --check` qua. Diff backend, frontend và database rỗng. API nghiệp vụ vẫn `NOT_IMPLEMENTED`. Đợt này kiểm tra tài liệu, chưa chạy nghiệm thu.
