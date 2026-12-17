# Tổng quan Soundwave

Phạm vi và lựa chọn nghiệp vụ đã CONFIRMED ngày 17/11/2026; chi tiết chưa chốt còn DRAFT theo [sổ DEC](../decisions/open-decisions.md#evidence-2026-11-17). Tình trạng triển khai được quản lý riêng tại [status](status.md).

Soundwave cung cấp nền tảng nghe nhạc và podcast, quản lý playlist cá nhân, cho phép Creator đăng tác phẩm và Admin quản trị tài khoản/nội dung. Đây là đồ án học phần Quản lý dự án phần mềm tại PTIT, với mục tiêu thực hành phát triển sản phẩm và quản lý phạm vi, tiến độ, chi phí, rủi ro, chất lượng.

## Mục tiêu dự kiến

Sản phẩm cần hỗ trợ luồng tài khoản → xét duyệt Creator → upload → tìm kiếm/nghe → lưu playlist → quản trị. MVP cam kết luồng trên, Trending/mới phát hành cơ bản và lyrics/show notes plain text, không còn Critical/High trong phạm vi cam kết. Lyrics đồng bộ, restore và thay audio ngoài MVP theo [DEC-001](../decisions/open-decisions.md#dec-001); điều kiện đo chất lượng ở [NFR](../requirements/quality.md).

## Tác nhân

| Tác nhân | Khả năng nghiệp vụ đang được mô tả |
| --- | --- |
| Guest | Duyệt nội dung, tìm kiếm, lọc thể loại, nghe music/podcast; đăng ký/đăng nhập |
| Listener | Các quyền nghe và thư viện cá nhân; nộp hồ sơ Creator sau khi xác minh email và đăng nhập |
| Creator | Quyền Listener; upload và quản lý tác phẩm của mình khi được duyệt |
| Admin | Xét duyệt Creator, quản lý tài khoản, quản trị nội dung; phạm vi ngoại lệ xem DEC-018 |

Guest là trạng thái chưa xác thực, không phải giá trị `users.role`. Ba role hiện được khai báo trong SQL là `listener`, `creator`, `admin`. Ma trận chi tiết nằm tại [BR-001](../requirements/business-rules.md#br-001).

## Phạm vi sản phẩm và phạm vi tài liệu

Danh mục nghiệp vụ UC01–UC12 gồm tài khoản, khám phá, tìm kiếm, phát audio, metadata bổ sung, playlist, upload, quản lý tác phẩm, quản lý người dùng, kiểm duyệt và duyệt Creator. [Use case](../requirements/use-cases.md) chỉ mô tả trách nhiệm backend và kết quả nghiệp vụ. Các yêu cầu về trải nghiệm phát âm thanh không tự tạo thêm thuật toán hoặc endpoint phía server.

Bộ docs phục vụ backend, database, kiểm thử và quản lý dự án. Thiết kế màn hình, giao diện, điều hướng, component và cách triển khai frontend nằm ngoài phạm vi bộ tài liệu này.

Ngoài MVP: thanh toán/Premium, AI speech-to-text, nghe offline, chia sẻ playlist công khai/riêng tư và ứng dụng mobile native. Phạm vi hiện tại là chạy local trên Windows/PowerShell. Nhạc và podcast lưu trên filesystem của máy chạy backend. Demo OTP dùng email thật qua Gmail SMTP và cần Internet. Triển khai online, backup/restore vận hành và hạn mức OTP theo IP là hướng mở rộng. [ADR-0010](../decisions/adr-0010-local-runtime-scope.md).

## Định hướng kiến trúc

Đích là Node.js 24 LTS/Express 5, JavaScript ESM/npm, PostgreSQL 18 qua Prisma 7 trên pool `pg`, JWT cùng phiên PostgreSQL/cookie bảo vệ và filesystem máy chủ. Bootstrap HTTP, hai migration, trọn bộ 10 API Auth (`API-01/02/03/04/30/31/32/33/34/39`), 2 API quản trị tài khoản (`API-22/23`), 5 API Creator (`API-24/25/35/36/37`), trọn bộ 14 API module Tracks (`API-05/06/07/08/09/10/11/12/13/14/26/27/28/29`: khám phá/tìm kiếm/thể loại, lượt nghe/cooldown 30 phút, upload/quản lý/kiểm duyệt/stream audio) và 5 API vòng đời module Playlists (`API-15/16/17/18/19`) đã triển khai và kiểm chứng trên PostgreSQL 18 thử nghiệm (**36/39 API**). 3 API nghiệp vụ còn lại (`API-20/21/38` của module Playlists đợt 2) ở mức đặc tả. [Kiến trúc](../architecture/overview.md), [hiện trạng và bằng chứng](status.md#playlists-crud-2026-12-17).

## Thuật ngữ

| Thuật ngữ | Nghĩa trong docs |
| --- | --- |
| Track | Một bài nhạc hoặc một tập podcast, phân biệt bằng `track_type` |
| Creator | Người dùng có quyền đăng tác phẩm theo quy trình xét duyệt |
| Metadata | Tiêu đề, nghệ sĩ/host, thể loại, thời lượng, lyrics/show notes và đường dẫn media |
| Soft delete | Đánh dấu `deleted_at`, giữ hàng dữ liệu; khác với DELETE vật lý |
| RBAC | Kiểm soát thao tác theo role; vẫn cần kiểm tra quyền sở hữu tài nguyên |
| JWT | Token ký gắn phiên PostgreSQL; hạn tuyệt đối 24 giờ, chưa refresh |
| OTP | Mã dùng một lần gửi qua email thật để xác minh đăng ký/reset mật khẩu |
| WBS / RACI | Phân rã công việc / phân định trách nhiệm |
| ADR | Bản ghi quyết định kiến trúc và lý do |
| Fixture | Dữ liệu thử có điều kiện đầu vào xác định, không mặc định là seed hiện có |

Bổ sung [phương án đơn giản](../decisions/open-decisions.md#evidence-simple-2026-11-17): một backend/PostgreSQL, công cụ đã chọn tại [local setup](../development/local-setup.md); lượt nghe là tín hiệu client/cooldown trượt 30 phút, Guest chuyển user có thể thêm lượt (đã triển khai `API-08` cùng job dọn 7 ngày); `search_text` chuẩn hóa (đã triển khai cho `API-05`, `API-22` và `API-26`); vòng đời playlist cá nhân đã triển khai (`API-15`–`19`), còn 3 API thành viên và sắp thứ tự (`API-20/21/38`) ở mức đặc tả.
