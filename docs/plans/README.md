# Kế hoạch giao việc

Sử dụng [template](template.md) cho công việc nhiều bước hoặc thay đổi nhiều file/hợp đồng. Đây là quy ước dự án, tham khảo ExecPlans trong [references](../references.md); không phải file mà công cụ tự bắt buộc đọc nếu chưa được dẫn từ hướng dẫn repo.

## Tạo và duy trì

- Tên file: `YYYY-MM-DD-ten-cong-viec.md`; viết khi có công việc cụ thể được giao, không tạo hàng loạt kế hoạch tính năng chưa xác nhận phạm vi.
- Ghi đủ bối cảnh để thành viên mới bắt đầu từ repo và kế hoạch; dẫn tới tài liệu sở hữu chi tiết, tóm tắt những điều kiện quyết định trực tiếp công việc.
- Nêu rõ đầu vào, đầu ra, giới hạn, các DEC liên quan và phần nào chưa thể thực thi. Không chọn giải pháp thay người chốt.
- Mỗi milestone có kết quả quan sát được và cách kiểm chứng. Chỉ ghi lệnh tồn tại trong toolchain đã được xác nhận; điều kiện chưa có phải được nêu cụ thể.
- Cập nhật `Progress`, `Surprises & Discoveries`, `Decision Log`, `Outcomes & Retrospective` trong lúc làm. Giữ tách đề xuất và quyết định đã xác nhận.
- Kết thúc bằng bằng chứng và việc còn thiếu; không đánh dấu hoàn thành chỉ vì đã viết kế hoạch.

Quy tắc nhận việc ở [workflow](../development/workflow.md), hiện trạng chung ở [status](../project/status.md). Kế hoạch lịch sử: [documentation foundation 11/11](2026-11-11-documentation-foundation.md). Đợt đồng bộ hiện tại: [phỏng vấn và cập nhật quyết định 17/11](2026-11-17-documentation-decisions-interview.md).

Đợt bổ sung hợp đồng audio/upload sau xác nhận: [media contracts 17/11](2026-11-17-media-contracts.md). Kế hoạch đồng bộ trước đó giữ kết quả tại thời điểm hoàn tất; số API/DEC mới xem status và kế hoạch media.

Đợt [đồng bộ phương án backend đơn giản](2026-11-17-simple-backend-decisions.md) giữ riêng bằng chứng DOCSYNC-20261117-03 với hai snapshot trước.

Ngày 18/11: [đồng bộ quyết định bootstrap/schema tài khoản](2026-11-18-backend-bootstrap-decisions.md) và [triển khai bootstrap/migration đầu tiên](2026-11-18-implement-backend-bootstrap.md).

Ngày 20/11: [gom schema nghiệp vụ vào một migration](2026-11-20-consolidate-database-migration.md) theo ADR-0007.

Ngày 21/11: [đồng bộ quyết định OTP đăng ký](2026-11-21-registration-otp-decisions.md) theo ADR-0008.

Ngày 21/11: [đồng bộ hiện trạng schema và kiểm thử](2026-11-21-align-runtime-status-docs.md).

Ngày 21/11: [đồng bộ quyết định OTP khôi phục mật khẩu](2026-11-21-password-reset-otp-decisions.md) theo ADR-0009.

Ngày 22/11, [đồng bộ hợp đồng Auth/CSRF, Creator và playlist](2026-11-22-api-contract-decisions.md) theo DEC-005.

Cùng ngày, [đồng bộ phạm vi local và toolchain](2026-11-22-local-runtime-decisions.md) theo DEC-014 và ADR-0010.

Ngày 30/11/2026, [đồng bộ hợp đồng HTTP local](2026-11-30-http-contract-decisions.md) theo phần đã xác nhận của DEC-017.

Cùng ngày, [đồng bộ giao dịch và phục hồi media](2026-11-30-database-transaction-decisions.md) theo DEC-022 và ADR-0011.

Cùng ngày, [hoàn tất hợp đồng HTTP local](2026-11-30-close-http-contract.md) và chuyển DEC-017 sang `ACCEPTED`.

Cùng ngày, [triển khai và kiểm chứng migration OTP nullable](2026-11-30-implement-otp-ip-nullable.md) theo DEC-022.

Ngày 01/12/2026, [triển khai đăng ký Listener và OTP](2026-12-01-implement-listener-registration.md) cho API-01/30/31 và kiểm chứng TC-01/02 với Resend giả lập.

Cùng ngày, [chuyển Auth sang Modular Monolith](2026-12-01-modular-monolith-auth.md) và kiểm chứng ranh giới module theo DEC-023.

Cùng ngày, [chuyển repository Auth sang Prisma](2026-12-01-adopt-prisma-auth.md) và kiểm chứng giao dịch, lỗi kết nối và schema theo DEC-024.

Ngày 02/12/2026, [chuyển luồng gửi OTP đăng ký sang Gmail SMTP](2026-12-02-use-gmail-smtp-for-otp.md) theo DEC-025.

Ngày 09/12/2026, [triển khai phiên đăng nhập và CSRF](2026-12-09-implement-auth-sessions.md) cho API-02/03/04/39 và kiểm chứng TC-03 cùng phần vòng đời phiên/token của TC-05.

Ngày 11/12/2026, [triển khai khôi phục và đổi mật khẩu](2026-12-11-implement-password-reset-change.md) cho API-32/33/34 và kiểm chứng TC-04 cùng phần reset/đổi mật khẩu của TC-05 với SMTP giả lập.

Ngày 16/12/2026, [triển khai khám phá, tìm kiếm và thể loại](2026-12-16-implement-tracks-discovery-genres.md) cho API-05/06/07 và API-13/14, hoàn tất TC-06, TC-08, TC-15 đầy đủ và nhánh public của TC-07.

Cùng ngày 16/12/2026, [triển khai lượt nghe và kiểm duyệt nội dung Admin](2026-12-16-implement-tracks-play-moderation.md) cho API-08, API-26 và API-27 kèm job dọn `listen_cooldowns`, hoàn tất module Tracks (31/39 API) và các kịch bản TC-07, TC-10, TC-17 đầy đủ.

Ngày 17/12/2026, [triển khai vòng đời Playlist cá nhân đợt 1](2026-12-17-implement-playlists-crud.md) cho API-15–API-19 (`PB27`), nâng tổng số lên 36/39 API backend và hoàn tất TC-12, TC-16 đầy đủ cùng nhánh CRUD của TC-14.

Cùng ngày 17/12/2026, [triển khai thành viên và sắp xếp Playlist đợt 2](2026-12-17-implement-playlists-tracks-order.md) cho API-20, API-21 và API-38 (`PB28`), hoàn tất trọn bộ module Playlists và **39/39 API** backend MVP cùng các kịch bản TC-13, TC-14 đầy đủ.

Ngày 18/12/2026, [tích hợp dữ liệu thật Frontend, upload và hiển thị lyrics](2026-12-18-frontend-api-upload-lyrics.md) cho các trang chính, sửa ánh xạ lỗi upload SCR08 và tải TrackDetail cho modal lời bài hát.

Ngày 21/12/2026, [kiểm thử xác thực và phân quyền (PB33 / WBS 4.1 / PI12)](2026-12-21-pb33-auth-rbac-testing-pi12.md) gồm ma trận 12 ca API (`84/84` test backend `PASS` với suite mới `auth-rbac-matrix.test.js`) và 6 kịch bản E2E trên trình duyệt cho đủ 4 vai trò Guest/Listener/Creator/Admin.

Ngày 26/12/2026, [kiểm thử Upload, Player và nội dung (PB34 / WBS 4.2 / PI12)](2026-12-26-pb34-upload-player-content-testing-pi12.md) gồm ma trận 12 ca API (`87/87` test backend `PASS` với suite mới `pb34-upload-player-content.test.js`), kiểm chứng upload thật `201` qua Vite proxy với FFmpeg/ffprobe 9.1 và 6 kịch bản E2E trên trình duyệt cho `SCR04`/`SCR08`/`SCR09`/`PersistentPlayer`/`LyricsModal`.
