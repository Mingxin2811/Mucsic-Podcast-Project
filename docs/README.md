# Tài liệu dự án Soundwave

Bộ docs phục vụ giao việc backend, database, kiểm thử và quản lý dự án. Phần `CONFIRMED` có nguồn tại sổ DEC. Chi tiết chưa chốt giữ `DRAFT`. Bootstrap backend và một migration khởi tạo chín bảng đã chạy trên PostgreSQL 18 thử nghiệm. [Hiện trạng](project/status.md#single-database-migration-2026-11-20).

## Hiện hành sau xác nhận phạm vi local

Ngày 20/11/2026 đã chốt migration khởi tạo chín bảng. Ngày 22/11/2026 đã chốt hợp đồng Auth/CSRF, Creator và playlist, cập nhật nền tảng theo phạm vi chạy local trên Windows/PowerShell. Hiện **39 API-ID, 22 DEC ACCEPTED/3 OPEN, 14 ADR**, với 12 UC/9 BR/5 NFR/21 TC. [Xác nhận local](decisions/open-decisions.md#evidence-local-runtime-2026-11-22).

Ngày 30/11/2026 đã xác nhận quy tắc HTTP local, Origin/CSRF, lỗi chung, Trending, cover và Range. Cùng ngày, đã chốt migration riêng cho OTP nullable, thứ tự khóa giao dịch, đếm lượt nghe và phục hồi media local. Migration OTP nullable đã kiểm chứng trên PostgreSQL thử riêng. DEC-017 đã hoàn tất hợp đồng HTTP local, gồm 15 response, thứ tự kiểm tra request và điều kiện audio. Ba quyết định còn mở là cách đo local, quản trị dự án và bộ demo. Online, backup/restore và hạn mức OTP theo IP thuộc hướng mở rộng. [Kết quả migration](project/status.md#otp-ip-nullable-2026-11-30), [xác nhận hoàn tất HTTP local](decisions/open-decisions.md#evidence-http-contract-closure-2026-11-30), [xác nhận giao dịch và media](decisions/open-decisions.md#evidence-database-transactions-2026-11-30), [hợp đồng API](api/README.md).

Ngày 01/12/2026 đã triển khai và kiểm thử API-01/30/31 cho đăng ký Listener, xác minh email và gửi lại OTP. Kiểm thử tích hợp dùng PostgreSQL thử riêng và Resend giả lập. [Kết quả triển khai](project/status.md#listener-registration-2026-12-01).

Cùng ngày, Auth/OTP đã chuyển sang Modular Monolith và giữ ba endpoint đã kiểm chứng. Creator, Tracks và Playlists đã có ranh giới trong thiết kế đích. [Kiến trúc](architecture/overview.md#modular-monolith), [kiểm thử sau khi chuyển](project/status.md#modular-monolith-auth-2026-12-01).

Hai repository Auth đã chuyển sang Prisma 7.10.1 theo DEC-024. `node-pg-migrate` tiếp tục quản lý schema. [Kiểm thử sau khi dùng Prisma](project/status.md#prisma-auth-2026-12-01).

Ngày 02/12/2026 chuyển gửi OTP đăng ký sang Gmail SMTP. Đã gửi email thử bằng adapter của backend và xác nhận thư vào Hộp thư đến của Gmail. Luồng đăng ký đến xác minh tài khoản bằng mã nhận qua Gmail thật còn chờ kiểm chứng. [DEC-025](decisions/open-decisions.md#dec-025), [kết quả gửi thật](project/status.md#gmail-smtp-live-2026-12-02).

Ngày 09/12/2026 cập nhật kiểm kê hiện trạng: `frontend/` đã có ứng dụng React/Vite với proxy `/api` và nối luồng đăng ký/xác minh/gửi lại OTP tới `API-01/30/31`; phần kiểm chứng end-to-end qua Gmail thật của TC-02 giữ `NOT_RUN`. [Kiểm kê hiện trạng](project/status.md#frontend-registration-sync-2026-12-09).

Cùng ngày 09/12/2026 đã triển khai và kiểm thử `API-02/03/04/39` (đăng nhập, đăng xuất, `/me`, `/csrf`) cùng khung đọc hồ sơ Creator qua `modules/creator/index.js` trên PostgreSQL 18 thử riêng (29/29 test `PASS`, ESLint `PASS`). [Bằng chứng phiên đăng nhập](project/status.md#auth-sessions-2026-12-09).

Ngày 11/12/2026 đã tích hợp SPA cho đăng nhập/phiên/CSRF/đăng xuất và triển khai, kiểm thử backend `API-32/33/34` (quên mật khẩu, đặt lại mật khẩu bằng OTP, đổi mật khẩu) trên PostgreSQL 18 thử riêng với SMTP giả lập (36/36 test `PASS`, ESLint `PASS`), hoàn tất trọn bộ 10/10 API Auth. [Tích hợp SPA](project/status.md#frontend-auth-sessions-2026-12-11), [bằng chứng khôi phục và đổi mật khẩu](project/status.md#password-reset-change-2026-12-11).

Ngày 12/12/2026 đã triển khai và kiểm thử trọn bộ 5 API module Creator (`API-35/36/37/24/25`, `UC12`/`TC-18`) cùng giao dịch khóa liên module theo `DEC-022`/`DEC-023` trên PostgreSQL 18 thử riêng (47/47 test `PASS`, ESLint `PASS`), nâng tổng số lên **15/39 API** đã triển khai; 24 API nghiệp vụ còn lại vẫn `NOT_IMPLEMENTED`. [Bằng chứng module Creator](project/status.md#creator-module-2026-12-12).

Ngày 15/12/2026 đã triển khai và kiểm thử 2 API quản trị tài khoản Admin (`API-22/23`, `UC10`) kèm chuẩn hóa tìm kiếm tiếng Việt `BR-009` và khung đồng bộ hiển thị `playlist_tracks` theo `DEC-022` trên PostgreSQL 18 thử riêng (52/52 test `PASS`, ESLint `PASS`), nâng tổng số lên **17/39 API** đã triển khai và hoàn tất `TC-05` đầy đủ; 22 API nghiệp vụ còn lại vẫn `NOT_IMPLEMENTED`. [Bằng chứng quản trị tài khoản](project/status.md#admin-users-2026-12-15).

Cùng ngày 15/12/2026 đã triển khai và kiểm thử 6 API đợt 1 module Tracks (`API-09/10/11/12`, `API-28/29`, `UC08`/`UC09`/stream `UC05`) kèm `Multer` 2.5.0, `Sharp` 0.35.5, `FFmpeg`/`ffprobe` 9.1, phục vụ `/uploads/images/`, khóa advisory media và job dọn rác 30 phút/>24 giờ trên PostgreSQL 18 thử riêng (57/57 test `PASS`, ESLint `PASS`), nâng tổng số lên **23/39 API** đã triển khai; 16 API nghiệp vụ còn lại vẫn `NOT_IMPLEMENTED`. [Bằng chứng upload và stream](project/status.md#tracks-upload-stream-2026-12-15).

Ngày 16/12/2026 đã tích hợp và kiểm chứng trên trình duyệt các màn hình SPA cho hồ sơ/Creator Hub/đổi mật khẩu (`SCR12`, `API-04/34/35/36/37`), Admin Portal tab Phê duyệt Creator (`SCR10`, `API-24/25`) và tab Quản lý người dùng (`SCR10`, `API-22/23`); màn hình quên/đặt lại mật khẩu (`SCR11`, `API-32/33`) đã nối API (`PRESENT`) và giữ `NOT_RUN` ở kiểm chứng trình duyệt. [Hồ sơ và Creator Hub](project/status.md#frontend-profile-creator-2026-12-16), [Admin duyệt Creator](project/status.md#frontend-admin-creator-review-2026-12-16), [Admin quản lý người dùng](project/status.md#frontend-admin-users-2026-12-16), [kiểm kê SCR11](project/status.md#frontend-forgot-password-sync-2026-12-16).

Cùng ngày 16/12/2026 đã triển khai và kiểm thử 5 API đợt 2A module Tracks (`API-05/06/07`, `API-13/14`: khám phá, tìm kiếm tiếng Việt `BR-009`, Trending, chi tiết tác phẩm và thể loại) trên PostgreSQL 18.4 thử riêng (`62/62` test `PASS`, ESLint `PASS`), nâng tổng số lên **28/39 API** đã triển khai và hoàn tất `TC-06`, `TC-08`, `TC-15` đầy đủ; 11 API nghiệp vụ còn lại vẫn `NOT_IMPLEMENTED`. [Bằng chứng khám phá và thể loại](project/status.md#tracks-discovery-genres-2026-12-16).

Tiếp nối trong ngày 16/12/2026 đã triển khai và kiểm thử 3 API đợt 2B module Tracks (`API-08` ghi nhận lượt nghe + cookie Guest `soundwave_guest` ký HMAC-SHA256 + cửa sổ trượt 30 phút + job dọn 7 ngày; `API-26/27` kiểm duyệt kho nội dung và gỡ mềm Admin) trên PostgreSQL 18.4 thử riêng (`67/67` test `PASS`, ESLint `PASS`), hoàn tất trọn bộ **14/14 API** module Tracks, nâng tổng số lên **31/39 API** đã triển khai và hoàn tất `TC-07`, `TC-10`, `TC-17` đầy đủ; 8 API nghiệp vụ còn lại thuộc module Playlists vẫn `NOT_IMPLEMENTED`. [Bằng chứng lượt nghe và kiểm duyệt](project/status.md#tracks-play-moderation-2026-12-16).

Ngày 17/12/2026 đã triển khai và kiểm thử 5 API đợt 1 module Playlists (`API-15`–`API-19`: danh sách, tạo, chi tiết lọc track ẩn/gỡ với `sortOrder` liên tục, cập nhật metadata, xóa mềm idempotent kèm khóa advisory chia sẻ `DEC-022` và quyền sở hữu chặt kể cả Admin) trên PostgreSQL 18.4 thử riêng (`72/72` test `PASS`, ESLint `PASS`), nâng tổng số lên **36/39 API** đã triển khai, hoàn tất `TC-12` và `TC-16` đầy đủ cùng nhánh CRUD của `TC-14`; 3 API nghiệp vụ còn lại (`API-20/21/38` — thành viên và sắp xếp thứ tự playlist) vẫn `NOT_IMPLEMENTED`. [Bằng chứng vòng đời Playlist](project/status.md#playlists-crud-2026-12-17).

Tiếp nối trong ngày 17/12/2026 đã triển khai và kiểm thử 3 API đợt 2 module Playlists (`API-20` thêm track/lặp `201`/`200`, `API-21` gỡ track/đánh lại thứ tự `204`, `API-38` sắp thứ tự tập hiển thị `200`/`409` kèm đường dẫn lỗi `body.trackIds[index]`, khóa advisory chia sẻ `DEC-022` và `UNIQUE DEFERRABLE`) trên PostgreSQL 18.4 thử riêng (`77/77` test `PASS`, ESLint `PASS`), hoàn tất trọn bộ **8/8 API** module Playlists và đạt **39/39 API** backend MVP, hoàn tất `TC-13` và `TC-14` đầy đủ. [Bằng chứng thành viên và sắp xếp Playlist](project/status.md#playlists-order-2026-12-17).

Ngày 20/12/2026 đã bổ sung [DEC-026](decisions/open-decisions.md#dec-026) và [ADR-0015](decisions/adr-0015-user-avatar-upload-and-shared-media.md), tách hạ tầng lưu trữ/xử lý ảnh và multipart dùng chung sang `backend/src/shared/`, đồng thời triển khai và kiểm thử `API-40` (`PATCH /api/auth/me/avatar`: upload JPG/PNG ≤ 5 MiB resize vuông `512×512` `fit: 'cover'`, xóa EXIF và JSON `{"avatar": null}` đặt lại ảnh mặc định) trên PostgreSQL 18.4 thử riêng (`81/81` test `PASS`, ESLint `PASS`), nâng tổng số lên **40/40 API** backend (`23` DEC `ACCEPTED`/`3` `OPEN`, `15` ADR). [Bằng chứng ảnh đại diện người dùng](project/status.md#user-avatar-upload-2026-12-20).

## Bắt đầu đọc

- Thành viên mới: [tổng quan](project/overview.md) → [hiện trạng](project/status.md) → [kiến trúc](architecture/overview.md) → [use case](requirements/use-cases.md).
- Coding agent: [hướng dẫn repo](../AGENTS.md) → [quy trình](development/workflow.md) → [quyết định mở](decisions/open-decisions.md) → tài liệu của tác vụ.
- Giao việc: [truy xuất](requirements/traceability.md) → [API](api/README.md) → [nghiệm thu](testing/acceptance.md) → [mẫu kế hoạch](plans/template.md).

## Bản đồ nội dung và nơi quản lý

| Nội dung chính | Tài liệu sở hữu |
| --- | --- |
| Mục tiêu, phạm vi, tác nhân, thuật ngữ | [Tổng quan](project/overview.md) |
| Vai trò, WBS, sprint, nguồn lực, rủi ro | [Quản lý](project/management.md) |
| Checkout hiện tại và bằng chứng kiểm chứng | [Hiện trạng](project/status.md) |
| Nghiệp vụ UC01–UC12 | [Use case](requirements/use-cases.md) |
| Quy tắc phân quyền và dữ liệu nghiệp vụ | [Business rules](requirements/business-rules.md) |
| Chất lượng và điều kiện đo | [Quality](requirements/quality.md) |
| Liên kết yêu cầu với thiết kế và kiểm thử | [Traceability](requirements/traceability.md) |
| Ranh giới và luồng dữ liệu | [Kiến trúc](architecture/overview.md) |
| Từ điển bảng, ERD và ràng buộc SQL | [Dữ liệu](architecture/data-model.md) |
| Xác thực, upload và phục vụ media | [Security and media](architecture/security-and-media.md) |
| Request, response và lỗi từng endpoint | [API](api/README.md) |
| Nhận việc, review và môi trường local | [Workflow](development/workflow.md), [local setup](development/local-setup.md) |
| Cách kiểm thử và kịch bản nghiệm thu | [Strategy](testing/strategy.md), [acceptance](testing/acceptance.md) |
| Quy trình và nội dung quyết định | [Quy ước](decisions/README.md), [sổ quyết định và phần còn mở](decisions/open-decisions.md) |
| Kế hoạch công việc cụ thể | [Plans](plans/README.md), [template](plans/template.md) |
| Nguồn hướng dẫn tổ chức tài liệu | [References](references.md) |

## Quy ước trạng thái

Ba chiều trạng thái độc lập:

| Chiều | Nhãn | Ý nghĩa |
| --- | --- | --- |
| Đặc tả | `DRAFT` | Nội dung dự kiến, chưa có bằng chứng xác nhận thành hợp đồng cuối cùng |
| Đặc tả | `CONFIRMED` | Có quyết định hoặc xác nhận rõ, ghi người/ngày và phạm vi |
| Quyết định | `OPEN`, `ACCEPTED`, `REJECTED`, `SUPERSEDED` | Vòng đời lựa chọn, xem quy ước quyết định |
| Triển khai | `NOT_IMPLEMENTED`, `PRESENT`, `UNKNOWN` | Chưa có mã, đã thấy mã/artifact, hoặc chưa kiểm tra đủ |
| Kiểm chứng | `NOT_RUN`, `PASS`, `FAIL`, `BLOCKED` | Kết quả một lần kiểm tra có môi trường và bằng chứng |

Hiện trạng tài liệu được xác nhận trong [status](project/status.md). Mục OPEN có thể chứa phần đã xác nhận và câu hỏi còn thiếu; đọc từng kết quả, không tự chọn lại hoặc tự chốt chi tiết. Mô tả một API không nâng trạng thái triển khai; có file SQL không nâng trạng thái chạy database. Quyết định của người dùng về cách tổ chức docs không tự phê duyệt lựa chọn sản phẩm.

## Cách duy trì

Viết tiếng Việt, dùng tên file tiếng Anh dạng kebab-case, mã `UC`, `BR`, `NFR`, `API`, `TC`, `DEC` ổn định. Dùng liên kết tương đối và anchor tường minh cho mã. Mỗi chủ đề có một tài liệu sở hữu; bảng truy xuất dẫn tới nội dung thay vì sao chép toàn bộ.

Trích đoạn mã và response mẫu là minh họa thiết kế, không phải kết quả chạy. Phần thiếu phải nêu cụ thể câu hỏi và mã quyết định; không để một chữ TODO thay cho vấn đề. Nguồn lực và lịch dự kiến không được trình bày thành tiến độ thực tế.

## Bản đồng bộ quyết định 17/11/2026 — snapshot DOCSYNC-20261117-01

Đã chọn OTP email thật, sẵn sàng online, nhạc/podcast lưu filesystem bền vững máy chủ; JWT + phiên PostgreSQL/cookie bảo vệ 24 giờ, không refresh. Node.js 24/Express 5/JavaScript ESM/npm/pg/PostgreSQL 18 là nền tảng đích. Nghiệp vụ và API được đồng bộ phần đã chốt; SQL hiện có chưa được sửa hoặc chạy.

Đọc [kết quả DEC và giới hạn](decisions/open-decisions.md), [hợp đồng còn thiếu](api/README.md#contract-gaps), [schema đích](architecture/data-model.md#target-model), [kế hoạch đang thực hiện](plans/2026-11-17-documentation-decisions-interview.md). Số endpoint/bảng trong kiểm kê lịch sử không tự bằng số hợp đồng/schema đích. Tại snapshot này chưa chọn provider email/hosting hoặc đủ wire/migration/lịch/protocol; Resend và route bổ sung được chọn ở đợt đơn giản hóa phía trên.

## Bổ sung hợp đồng media 17/11/2026 — snapshot DOCSYNC-20261117-02

Người dùng đã chấp nhận [DEC-009/DEC-011](decisions/open-decisions.md#evidence-media-2026-11-17). Có [API-28 GET/API-29 HEAD audio](api/tracks.md#api-28), metadata audioUrl, Range/no-store/error, ffprobe/FFmpeg/Sharp, duration ceiling và vòng đời file–DB/cover. [ADR-0004](decisions/adr-0004-audio-contract-and-file-lifecycle.md) bổ sung ADR-0002; [kế hoạch media](plans/2026-11-17-media-contracts.md) và [bằng chứng đợt media](project/status.md#media-sync-2026-11-17) tách khỏi DOCSYNC-20261117-01. Tại snapshot media có 29 API-ID, 10 DEC ACCEPTED/12 OPEN; hiện hành đọc mục phương án đơn giản phía trên. Không có code/SQL hoặc runtime test phát sinh.
