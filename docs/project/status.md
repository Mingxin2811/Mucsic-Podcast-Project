# Hiện trạng và bằng chứng

Các kết quả lịch sử áp dụng cho revision và ngày ghi nhận. Xem [kiểm thử Upload, Player và nội dung (PB34 / PI12)](#pb34-upload-player-qa-2026-12-26), [kiểm thử xác thực và phân quyền (PB33 / PI12)](#pb33-auth-rbac-qa-2026-12-21), [upload và đặt lại ảnh đại diện (`API-40`)](#user-avatar-upload-2026-12-20), [thành viên và sắp xếp Playlist đợt 2](#playlists-order-2026-12-17), [vòng đời Playlist cá nhân đợt 1](#playlists-crud-2026-12-17), [tích hợp Creator Upload (SCR08/SCR09)](#frontend-creator-upload-2026-12-17), [lượt nghe và kiểm duyệt nội dung Admin](#tracks-play-moderation-2026-12-16), [khám phá, tìm kiếm và thể loại](#tracks-discovery-genres-2026-12-16), [kiểm kê quên/đặt lại mật khẩu (SCR11)](#frontend-forgot-password-sync-2026-12-16), [tab Quản lý người dùng Admin (SCR10)](#frontend-admin-users-2026-12-16), [tab Phê duyệt Creator Admin (SCR10)](#frontend-admin-creator-review-2026-12-16), [tích hợp hồ sơ và Creator Hub (SCR12)](#frontend-profile-creator-2026-12-16), [upload, quản lý tác phẩm và stream audio](#tracks-upload-stream-2026-12-15), [quản trị tài khoản Admin](#admin-users-2026-12-15), [module Creator](#creator-module-2026-12-12), [khôi phục và đổi mật khẩu](#password-reset-change-2026-12-11), [tích hợp đăng nhập SPA](#frontend-auth-sessions-2026-12-11), [phiên đăng nhập và CSRF](#auth-sessions-2026-12-09), [Gmail SMTP](#gmail-smtp-2026-12-02), [lần chuyển repository Auth sang Prisma](#prisma-auth-2026-12-01), [Modular Monolith](#modular-monolith-auth-2026-12-01), [migration chín bảng đã chạy](#single-database-migration-2026-11-20) và [phạm vi local hiện hành](#local-runtime-decisions-2026-11-22).

## Kiểm kê và kiểm tra lịch sử 11/11/2026

Mốc kiểm kê: **11/11/2026**, múi giờ Asia/Saigon. Phạm vi quan sát: checkout cục bộ hiện tại; không suy ra trạng thái nhánh khác, máy khác hoặc hệ thống bên ngoài.

### Artifact đã quan sát

| Hạng mục | Triển khai | Kiểm chứng | Bằng chứng và giới hạn |
| --- | --- | --- | --- |
| DDL database | `PRESENT` | `NOT_RUN` | [schema.sql](../../database/schema.sql) khai báo năm bảng, FK, CHECK enum và chín index tường minh; chưa chạy SQL |
| Seed database | `PRESENT` | `NOT_RUN` | [seed_data.sql](../../database/seed_data.sql) chứa dữ liệu và reset sequence; chưa nạp hoặc kiểm tra hash |
| Backend | `NOT_IMPLEMENTED` | `NOT_RUN` | Các thư mục `src/config`, `controllers`, `middlewares`, `routes` chỉ có `.gitkeep`; không có entrypoint hoặc `package.json` |
| Media | `NOT_IMPLEMENTED` | `NOT_RUN` | Thư mục uploads và seed_media có `.gitkeep`; chưa có file audio/ảnh được seed tham chiếu |
| Runtime/config ứng dụng | `NOT_IMPLEMENTED` | `NOT_RUN` | Chưa thấy manifest, lockfile, `.env.example`, script khởi động hoặc cấu hình kết nối DB |
| Kiểm thử ứng dụng | `NOT_IMPLEMENTED` | `NOT_RUN` | Chưa có test suite, runner hoặc log kiểm thử tái hiện được |
| Docs | `PRESENT` | Xem mục kiểm tra docs bên dưới | Nội dung và cấu trúc phục vụ giao việc; chưa phê duyệt các quyết định sản phẩm |

### Khoảng trống kiểm chứng lịch sử

| Mã | Tuyên bố cần bằng chứng | Bằng chứng còn thiếu |
| --- | --- | --- |
| EVID-001 | Hoàn thành/nghiệm thu 12/12 use case | Revision ứng dụng, môi trường, kịch bản và kết quả chạy; checkout hiện tại chưa có ứng dụng |
| EVID-002 | Test case đã Pass | Lần chạy, dữ liệu, expected/actual, log và người kiểm tra |
| EVID-003 | API dưới 500 ms, phát audio trong một giây | Thiết kế phép đo, bản chạy, dữ liệu và kết quả; điều kiện đo còn mở ở DEC-015 |
| EVID-004 | Tài khoản seed đăng nhập được bằng mật khẩu chú thích | Bcrypt verification và kiểm thử auth sau khi có runtime |
| EVID-005 | Database tạo/seed thành công, phát được media | Log trên DB thử nghiệm đúng phiên bản và file demo tương ứng |

Không chuyển các tuyên bố này thành `PASS` bằng quyết định chủ quan. Giữ thiếu hụt bằng chứng ở đây; lựa chọn cần thiết để kiểm chứng nằm trong [sổ quyết định](../decisions/open-decisions.md).

### Kiểm tra docs lịch sử

Mốc kiểm tra: 11/11/2026. Kết quả chỉ áp dụng cho bộ Markdown trong đợt biên soạn này, không suy ra kiểm thử API, database hoặc media.

| Kiểm tra | Kết quả | Cách kiểm tra và giới hạn |
| --- | --- | --- |
| Liên kết nội bộ và anchor | `PASS` | Duyệt toàn bộ Markdown của docs và hai điểm vào; kiểm tra đích file và anchor; không kiểm tra khả dụng mạng của URL ngoài |
| Bao phủ nội dung | `PASS` | Đối chiếu 12 mục UC, 27 API-ID, 21 TC, 22 DEC OPEN; mọi API có liên kết trong traceability |
| API và JSON mẫu | `PASS` | Đối chiếu method/path với danh mục đã kiểm kê; parse 27 response mẫu và rà soát tên trường; không gửi HTTP request |
| Từ điển dữ liệu | `PASS` | Đối chiếu tên/thứ tự 40 cột thuộc năm bảng và chín index khai báo; đọc lại kiểu, nullable, default, FK; không thực thi DDL |
| Giữ quyết định mở | `PASS` | Rà soát đủ trạng thái OPEN, người chốt/kết quả chưa xác định, không chọn phương án mặc định; kiểm thử nghiệp vụ vẫn NOT_RUN |
| Tra cứu giao việc auth | `PASS` | Từ workflow tới UC01/UC02, BR-003, auth API, DEC-002/003/006 và TC-01–TC-05; nhận diện được phụ thuộc trước khi viết mã |
| Tra cứu thay đổi database | `PASS` | Từ data-model tới SQL, DEC-007/013/014/019/022 và TC-19; nhận diện script reset không phải migration |
| Tra cứu endpoint xung đột | `PASS` | Từ API-08/API-09/API-12 tới DEC-004; tìm được hai phương án và kịch bản phụ thuộc, không áp đặt alias |
| Định dạng và phạm vi thay đổi | `PASS` | Kiểm tra whitespace cả file mới bằng git diff --no-index --check; git diff --check cho tracked; kiểm kê thay đổi chỉ có Markdown thuộc docs và hai điểm vào |

Các phép kiểm tra link, mã, route, JSON và cột dùng công cụ kiểm tra tạm trong phiên biên soạn; công cụ không phải dependency hoặc test suite được cài vào repo. Kết quả kiểm tra tĩnh không chứng minh docs đã được render bởi mọi trình xem Markdown. Các nguồn bên ngoài đã được kiểm tra khi lập kế hoạch; không truy cập lại toàn bộ URL trong đợt kiểm tra này.

## Cập nhật về sau

Mỗi cập nhật hiện trạng cần ngày, revision/phạm vi, artifact được quan sát, lệnh hoặc cách kiểm tra, kết quả và giới hạn. Giữ riêng tiến độ dự kiến trong [management](management.md). Không ghi phần trăm hoàn thành từ số file hoặc số endpoint đã được mô tả.

<a id="sync-2026-11-17"></a>

## Đồng bộ quyết định 17/11/2026 — snapshot DOCSYNC-20261117-01

Phạm vi: checkout cục bộ và các xác nhận trong cuộc trò chuyện; không commit/push/deploy, không sửa/chạy SQL. Nguồn thiết kế được xác nhận tại sổ DEC; phiên bản nền tảng được chọn không có nghĩa đã cài hoặc test. Kết quả kiểm tra docs của 11/11 giữ nguyên lịch sử.

| Hạng mục hiện tại | Triển khai / kiểm chứng | Giới hạn |
| --- | --- | --- |
| Lựa chọn nghiệp vụ/kiến trúc | CONFIRMED theo phạm vi từng DEC | Chi tiết OPEN không được đóng hàng loạt |
| Schema/seed hiện có | PRESENT / NOT_RUN | Năm bảng/40 cột/chín index là DDL cũ, không có schema đích mới |
| Backend/runtime/media/test suite | NOT_IMPLEMENTED / NOT_RUN | Không có manifest/entrypoint/test runner hoặc media demo thực tế |
| Schema đích/API bổ sung | Thiết kế có phần CONFIRMED, chi tiết DRAFT | Chưa có migration, OpenAPI hoàn chỉnh hoặc endpoint bổ sung |
| Online/email thật | Yêu cầu đã xác nhận, chưa triển khai / NOT_RUN | Chưa có provider/hosting/config hoặc lần gửi mail/triển khai |

EVID-001–005 vẫn thiếu bằng chứng runtime. Cập nhật cách đọc EVID-003: ngưỡng/bộ dữ liệu đã chọn ở DEC-015 nhưng protocol chưa đủ; EVID-004/005 không được coi seed hợp lệ khi thiếu hash verification/media. Không nâng PASS cho ứng dụng từ cập nhật Markdown.

### Phần chưa đủ để giao code hoàn chỉnh

Xem từng DEC OPEN và [API gaps](../api/README.md#contract-gaps): provider/lưu/wire OTP; CSRF/cookie/ký/khóa; Range/cache/cleanup; duration; Guest ID/cửa sổ lượt nghe; reorder có track ẩn; field/null/error/keyword; schema/migration; bộ demo; máy/công cụ/protocol đo và restore; hosting/backup; lịch/RACI/chi phí. Phần độc lập theo quyết định đã chọn có thể tiếp tục trong tác vụ được giao riêng.

### Kiểm tra docs đợt 17/11

Run ID: **DOCSYNC-20261117-01**. Ngày: **17/11/2026**, Asia/Saigon. Người thực hiện: Codex trong phiên làm việc theo yêu cầu người dùng. Môi trường: Windows/PowerShell, Python **3.14.0**; nền checkout **241d0d0** cùng working tree docs chưa commit. Phạm vi chỉ kiểm tra file; không chứng nhận runtime nền tảng đích.

Cách chạy: script Python tạm `soundwave-validate-docs.py` dưới thư mục TEMP của phiên, đọc toàn bộ Markdown và SQL; `git -c core.safecrlf=false diff --check`; `git diff --no-index --check -- NUL <file-moi>` cho từng file mới. Script tạm không được cài như dependency/test suite repo. SHA-256 script: `aa89eed30c8eb1605f6e1c577c2ce9d12c25b631bcd0f8aca3b2fc6279425140`. Các phương pháp/actual bên dưới ghi đủ phạm vi để tái lập phép kiểm tra tương đương khi script tạm không còn.

| Kiểm tra | Kết quả | Expected và actual quan sát |
| --- | --- | --- |
| Markdown/link/anchor | PASS | 33 file Markdown (docs và hai điểm vào); duyệt link tương đối, kiểm tra file đích và anchor tường minh/heading, không có link gãy; code fence cân bằng; không ký tự thay thế Unicode hoặc trailing whitespace |
| Mã và truy xuất | PASS | Đúng 12 UC, 9 BR, 5 NFR, 27 API-ID, 21 TC, 22 DEC, 3 ADR, không trùng mã định nghĩa; cả 27 API có link trong ma trận; 21 TC đều NOT_RUN |
| Method/path và JSON | PASS | 27 dòng danh mục khớp trang nhóm; 21 JSON success parse được và có success/data, không token JSON hoặc pagination trong data; API-03/11/19/21/27 không JSON body và ghi 204; đăng ký không dùng mẫu kích hoạt thành công giả; upload không còn duration client bắt buộc |
| DDL quan sát | PASS | Đọc CREATE TABLE đối chiếu thứ tự 40 cột/năm bảng với từ điển và 9 index tường minh; schema đích được tách riêng, chưa thực thi DDL |
| Quyết định/lịch sử | PASS | 8 ACCEPTED, 14 OPEN có phần đã xác nhận/còn thiếu; DEC-006 ACCEPTED; bối cảnh cũ của đủ 22 DEC được giữ; kế hoạch 11/11 không đổi |
| Diff và whitespace | PASS | git diff --check không lỗi; kiểm tra cả 4 file chưa tracked và newline/whitespace của toàn bộ Markdown; chỉ 26 file tracked Markdown cùng 4 file mới trong phạm vi docs/README |
| SQL/ứng dụng và bằng chứng | PASS trong phạm vi tĩnh | schema.sql/seed_data.sql không khác HEAD theo nội dung chuẩn hóa CRLF/LF; backend/frontend/document không có diff. Không chạy SQL/API/media/mail; PASS này không chứng minh runtime |

Đã đọc thử ba luồng tra cứu: auth từ UC/BR tới cookie/OTP/phiên và phần wire thiếu; database từ DDL tới mô hình đích; route từ API-ID tới method/path được chọn và gaps. Giới hạn: không kiểm tra URL ngoài, render mọi trình Markdown/Mermaid, OpenAPI, dependency hoặc ứng dụng; chưa có môi trường để ghi PASS nghiệp vụ.

<a id="media-sync-2026-11-17"></a>

## Bổ sung media 17/11/2026 — sau DOCSYNC-20261117-01

Nguồn: [xác nhận media](../decisions/open-decisions.md#evidence-media-2026-11-17), [ADR-0004](../decisions/adr-0004-audio-contract-and-file-lifecycle.md), [kế hoạch](../plans/2026-11-17-media-contracts.md). DEC-009/DEC-011 ACCEPTED, tổng 10 ACCEPTED/12 OPEN. Danh mục 29 API-ID với API-28 GET và API-29 HEAD /api/tracks/:id/audio, audioUrl thay storage path. FFprobe/FFmpeg/Sharp, UUID, ceiling duration, publish/commit/đối chiếu/dọn/cover đã được ghi theo phương án chấp nhận.

Backend, SQL/seed và media runtime không thay đổi; triển khai NOT_IMPLEMENTED/NOT_RUN như kiểm kê, DDL cũ PRESENT/NOT_RUN. Chưa cài FFmpeg/Sharp, stream, cleanup, gửi mail hoặc deploy; chưa tạo OpenAPI hay migration. Các con số và PASS của DOCSYNC-20261117-01 là bằng chứng cho snapshot trước, không được tái dùng làm kết quả đợt media.

Còn DEC-014/017/022 về versions, timeout/concurrency/config ảnh, conditional HTTP/chính sách ảnh/error phụ/multipart/null, nhận biết active/commit và danh sách dọn chống race; các phần OTP/JWT/reorder/search/demo/quản lý/protocol đo khác vẫn OPEN như sổ DEC. Không coi ngưỡng 24 giờ là cơ chế chống xóa thao tác đang chạy.

### Kiểm tra tĩnh đợt media

Run ID: **DOCSYNC-20261117-02**. Ngày **17/11/2026**, Asia/Saigon. Người thực hiện: Codex trong phiên theo yêu cầu người dùng. Môi trường Windows/PowerShell, Python **3.14.0**, nền checkout **241d0d0** và working tree chưa commit đã có DOCSYNC-20261117-01. Phạm vi chỉ kiểm tra tài liệu hiện tại; không chạy ứng dụng, SQL hoặc công cụ media.

Lệnh thực chạy: Python với script tạm `soundwave-validate-media-docs.py` dưới TEMP; SHA-256 `0d2b16c1b87e08d570602ec3efd2a682217ba5d52a27cc9530eb062837895f5b`. Script đọc Markdown/JSON/SQL, đối chiếu working-tree snapshot trước đợt media, chạy `git -c core.safecrlf=false diff --check` và no-index --check cho mọi file chưa tracked. Công cụ tạm không được cài vào repo; bảng ghi phương pháp và kết quả để có thể lập lại phép kiểm tra tương đương.

| Kiểm tra | Kết quả | Actual và giới hạn |
| --- | --- | --- |
| Markdown/link/anchor/whitespace | PASS | 35 Markdown gồm docs và hai điểm vào, mọi liên kết nội bộ có file/anchor đích, fence cân bằng, không ký tự thay thế/trailing whitespace; chưa render mọi trình Markdown/Mermaid hoặc kiểm URL ngoài |
| Mã và truy xuất | PASS | 12 UC, 9 BR, 5 NFR, 21 TC, 22 DEC, 29 API-ID, 4 ADR không trùng định nghĩa; cả 29 API có link ma trận, 21 TC đều NOT_RUN |
| Route và JSON | PASS | 29 dòng danh mục khớp method/path, bao gồm GET/HEAD cùng audio path; 21 JSON success parse được, envelope/pagination phù hợp; ba mẫu audioUrl đúng track ID, không audioFilePath/storage path trong JSON |
| Contract media | PASS trong phạm vi tĩnh | API-28 có binary/full/single Range/multi fallback, 200/206/400/416/404/503 và header/no-store/error code đã chọn; API-29 ghi bỏ Range/không body cả lỗi; hai endpoint không tăng lượt nghe; không phát byte thực tế |
| Vòng đời và expected | PASS trong phạm vi tĩnh | ffprobe/FFmpeg/Sharp/UUID, ceiling duration, publish/COMMIT/đối chiếu, startup/30 phút/>24 giờ, active/soft-delete/default/shared cover và khóa hàng được liên kết TC-08/09/11/17/21; không chạy cleanup hoặc fault injection |
| Quyết định/lịch sử | PASS | DEC-009/011 ACCEPTED, 10 ACCEPTED/12 OPEN; bằng chứng người dùng và ADR-0004 có liên kết, kế hoạch đợt trước/11-11 và bảng kết quả DOCSYNC-20261117-01 được giữ |
| SQL và phạm vi diff | PASS trong phạm vi tĩnh | Từ điển quan sát vẫn 40 cột/năm bảng/9 index; schema.sql/seed_data.sql trùng checksum snapshot đầu đợt. Chỉ 20 Markdown đã có cùng hai file mới thay đổi ở đợt này; toàn bộ thay đổi ngoài docs so với snapshot không có |
| Git whitespace cả file mới | PASS | Tracked diff --check không lỗi, kiểm cả 6 file chưa tracked của hai đợt; no-index --check mã 1 do khác NUL được chấp nhận khi không có thông báo whitespace/error |

Các con số kiểm tra trên không phải kết quả API/SQL/seek/duration/cleanup thực. Công cụ media/deployment chưa cài/chạy; phiên bản, giới hạn tiến trình, recovery state, conditional HTTP/ảnh và wire ngoài phạm vi vẫn cần DEC tương ứng.

<a id="simple-sync-2026-11-17"></a>

## Phương án đơn giản 17/11/2026 — sau DOCSYNC-20261117-02

Nguồn [xác nhận](../decisions/open-decisions.md#evidence-simple-2026-11-17), [ADR-0005](../decisions/adr-0005-simple-backend-contracts.md), [kế hoạch](../plans/2026-11-17-simple-backend-decisions.md). Tại mốc này có 39 API-ID/14 DEC ACCEPTED/8 OPEN/5 ADR. DEC-010/012/019/021 ACCEPTED; DEC-003/005/014/017/022 còn chi tiết, DEC-015/016/020 giữ OPEN. 12 UC/9 BR/5 NFR/21 TC giữ mã, mọi TC NOT_RUN.

Công cụ Zod/Multer/jose-HS256/scrypt/pg.Pool/node-pg-migrate/node:test-fetch/ESLint, Resend HTTPS/HMAC OTP/user chưa verified, cookie soundwave_session/CSRF-Origin/password 12–128, bốn bảng đích/search_text/cooldown/text limits được ghi CONFIRMED. Reorder thay mọi ID liên kết bằng ID hiển thị, ẩn cuối/hiện lại cuối/tập đổi 409/UNIQUE kiểm commit. Các response chưa được chọn không được tự hoàn thiện.

Backend/frontend/runtime/config/test suite/media vẫn NOT_IMPLEMENTED/NOT_RUN; schema/seed cũ PRESENT/NOT_RUN và không đổi trong đợt này. Không cài package, tạo migration/Resend account/key/domain, gửi email, chạy SQL/API/media, commit/push hoặc deploy. Hash Bcrypt seed vẫn chưa được kiểm chứng, không tự tương thích scrypt; user cũ chưa có bằng chứng cần verify. Bằng chứng hai snapshot trước giữ nguyên.

### Phần còn thiếu

[API gaps](../api/README.md#contract-gaps): IP limit/counters/timeout email/đăng ký lại, field-status-response các bước OTP và Creator/CSRF/reorder; hash/key lifecycle/cookie Domain-Guest/Origin policy; DDL-FK-index-null/mapping trạng thái/lock order/chuyển dữ liệu cũ. Media vẫn versions/timeout/concurrency/ảnh/conditional HTTP/multipart/recovery-dọn chống race. Hosting/backup/demo/nghiệm thu/lịch-RACI chưa chọn đầy đủ; không ngăn các tác vụ độc lập đủ đầu vào.

### Kiểm tra tĩnh đợt phương án đơn giản

Run ID **DOCSYNC-20261117-03**, ngày **17/11/2026**, Asia/Saigon. Người thực hiện: Codex trong phiên người dùng yêu cầu. Môi trường Windows/PowerShell, Python **3.14.0**, nền checkout **241d0d0** cùng working tree đã có hai đợt docs trước; phạm vi kiểm tra file, không runtime.

Lệnh thực chạy: `python "$env:TEMP\soundwave-validate-simple-docs.py"`. Script tạm SHA-256 `128e4c987010390770d5edb1496cea8113ffd7d87c60e1d17c41310ed437f9e1`, báo cáo JSON tạm `soundwave-simple-validation-report.json`; không cài vào repo/test suite. Script đọc toàn bộ Markdown/DDL, so snapshot đầu lượt `soundwave-simple-sync-before.json`, chạy `git -c core.safecrlf=false diff --check` và `git -c core.safecrlf=false diff --no-index --check -- NUL <file-moi.md>` cho mọi file Markdown chưa tracked. Kiểm tra no-index mã 1 chỉ chấp nhận khi không có stdout/stderr lỗi whitespace. Những phương pháp/actual dưới đây đủ để lập phép kiểm tra tương đương khi file tạm không còn.

| Kiểm tra | Kết quả | Actual và giới hạn |
| --- | --- | --- |
| Markdown/link/anchor/mã hóa | PASS | 38 Markdown gồm docs và hai điểm vào; mọi link nội bộ có đích/anchor, fence cân bằng, UTF-8 không ký tự thay thế/hỏng dấu hoặc trailing whitespace; không render mọi Markdown/Mermaid/URL ngoài |
| Mã/trạng thái/truy xuất | PASS | 12 UC/9 BR/5 NFR/21 TC/22 DEC/39 API-ID/5 ADR, không trùng định nghĩa; DEC 14 ACCEPTED/8 OPEN, mọi API có link trong ma trận, 21 TC vẫn NOT_RUN |
| Route/JSON | PASS | 39 dòng danh mục khớp method/path tại trang nhóm; 21 JSON success parse được/envelope-pagination phù hợp; ba audioUrl đúng dạng/không audioFilePath hoặc storage path, không JWT JSON |
| Lựa chọn đã xác nhận | PASS trong phạm vi tĩnh | Công cụ/scrypt/HS256/Resend-HMAC/cookie-CSRF/password/text/search/cooldown/reorder được ghi ở tài liệu sở hữu và expected; không coi listenedSeconds là chứng minh nghe thật hoặc mọi cạnh tranh reorder đều 409 |
| Lịch sử | PASS | Nội dung kết quả trước của chín DEC còn nguyên dưới nhãn lịch sử; ba kế hoạch cũ/template/AGENTS và bằng chứng status trước giữ nguyên; ADR-0005 ghi reorder thay lựa chọn cũ |
| DDL và phạm vi | PASS trong phạm vi tĩnh | Từ điển DDL giữ nguyên hàng/40 cột/năm bảng/chín index; 25 file backend/frontend/database/document trùng checksum đầu lượt; chỉ 31 Markdown thay đổi ở đợt này, gồm ba file mới: ADR-0005, Creator API và kế hoạch |
| Git whitespace | PASS | Tracked diff --check mã 0, kiểm cả 9 Markdown chưa tracked của ba đợt; không ghi nhận lỗi whitespace |

Đã đọc thử luồng auth từ BR tới Resend/scrypt/cookie/CSRF và phần wire còn thiếu; schema logic so DDL quan sát; API-25 application ID; API-38 reorder hiển thị tới TC-13. Chưa có npm/application/SQL/OTP/media/performance test; EVID-001–005 vẫn thiếu bằng chứng runtime. Chọn Resend không chứng minh đã có tài khoản/domain/email gửi thành công.

## Phạm vi migration đầu tiên xác nhận ngày 18/11/2026

Chuỗi migration bắt đầu trên PostgreSQL 18 trống để dựng schema đích. Chuyển dữ liệu cũ nằm ngoài phạm vi khởi tạo và seed demo chạy riêng. DEC-022 vẫn `OPEN` cho chi tiết schema vật lý và giao dịch. Migration vẫn `NOT_IMPLEMENTED` và TC-19 vẫn `NOT_RUN`. [Xác nhận DEC-022](../decisions/open-decisions.md#evidence-initial-migration-2026-11-18).

<a id="bootstrap-auth-2026-11-18"></a>

## Xác nhận bootstrap và schema tài khoản ngày 18/11/2026

Người dùng đã chốt baseline Node.js 24.22.3 LTS/PostgreSQL 18.7, cấu hình và lệnh dev/start/migrate/test/lint, schema ba bảng trong migration đầu tiên, thứ tự khóa auth và trạng thái gửi OTP. Có 39 API-ID, 14 DEC `ACCEPTED`, 8 DEC `OPEN` và 6 ADR. [Xác nhận](../decisions/open-decisions.md#evidence-bootstrap-auth-2026-11-18), [kế hoạch](../plans/2026-11-18-backend-bootstrap-decisions.md).

Phần còn mở gồm IP limit, xử lý `reserved` bị gián đoạn, đăng ký lại, wire HTTP, phiên bản dependency thực tế, schema các luồng sau và vận hành media/online. Backend và migration vẫn `NOT_IMPLEMENTED`. 21 TC vẫn `NOT_RUN`.

Kiểm tra tĩnh ngày 18/11/2026 trên Windows/PowerShell, Python 3.14.0, nền `ed7a22c` và working tree của đợt này. Script qua stdin kiểm tra đọc UTF-8, code fence và liên kết/anchor nội bộ của 40 file Markdown. Đối chiếu 39 API-ID, 22 DEC, 6 ADR, 21 TC, biến môi trường và lệnh đích, cột/index của ba bảng, các trạng thái OTP và liên kết giao dịch auth. `git diff --check` và kiểm tra whitespace từng file mới đều không báo lỗi. Diff trong `backend/`, `frontend/`, `database/`, `document/` rỗng. Không có lần chạy ứng dụng, email hoặc SQL.

<a id="backend-bootstrap-run-2026-11-18"></a>

## Triển khai bootstrap backend và migration đầu tiên ngày 18/11/2026

Run ID **BOOTSTRAP-20261118-01**, ngày 18/11/2026, Asia/Saigon. Phạm vi checkout là `ed7a22c` cùng working tree. Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4**. `initdb` và `pg_ctl` chạy cụm thử biệt lập trên loopback cổng 55432. Hai DB trống cuối cùng dùng riêng để kiểm lệnh migrate/rollback và `npm test`. Tiến trình HTTP kiểm tra ở loopback, cổng 55431 hoặc cổng tạm trong test. Đã dừng và dọn cụm thử sau khi chạy.

Tại snapshot này, bootstrap, test tích hợp và migration `20261118000000000_create-account-schema` là `PRESENT`. Các bản khóa trực tiếp gồm Express 5.3.0, pg 8.23.1, Zod 4.6.7, jose 6.2.17, node-pg-migrate 9.0.0, ESLint 10.15.0, @eslint/js 10.0.1 và globals 17.14.0. [Lockfile](../../backend/package-lock.json), [kế hoạch](../plans/2026-11-18-implement-backend-bootstrap.md). Migration tại snapshot này được thay ở mốc 20/11.

| Kiểm tra | Kết quả | Bằng chứng quan sát |
| --- | --- | --- |
| `npm ci --offline --ignore-scripts --no-fund --no-audit` và `npm run lint` | `PASS` | Cài từ lockfile trên bản sao tạm với npm cache, 180 package. ESLint thoát 0 ở repo và bản sao. |
| `npm start`, `npm run dev` | `PASS` | Start nhận biến môi trường, dev đọc `.env` và khởi động ở Node watch. Backend kết nối DB, lắng nghe HTTP và `GET /` trả 404 mặc định. |
| `npm run migrate` hai lần trên DB trống | `PASS` | Lần đầu áp `20261118000000000_create-account-schema`. Lần hai báo không có migration. |
| `node ./node_modules/node-pg-migrate/bin/node-pg-migrate.js down`, rồi `npm run migrate` | `PASS` | Trên DB thử do lượt này tạo, rollback để lại 0 bảng tài khoản và 0 mục lịch sử. Lần `up` sau tạo lại thành công. |
| `npm test` và `psql` đọc catalog/count | `PASS` | Lượt xác nhận trên DB trống khác có 3 test qua, 0 fail. Đối chiếu bảng, cột, null/default, identity, index và ràng buộc chính. Sau rollback fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions` là `1/0/0/0`. |
| `npm test` với URL thử thiếu hoặc cùng đích dev | `PASS` | Mỗi trường hợp bị từ chối với mã thoát 1 trước khi chạy migration. |
| Liên kết docs, lockfile, mẫu env và `git diff --check` | `PASS` | Kiểm tra 41 file Markdown và 1109 liên kết nội bộ, khớp manifest/lockfile, các giá trị bí mật mẫu để trống, `.env`/`.env.test`/`node_modules` được ignore. Diff SQL cũ, frontend và `document/` rỗng. |

Lần chạy đầu của test tích hợp có 2 qua, 1 lỗi kỳ vọng vì PostgreSQL trả `23001` cho `ON DELETE RESTRICT`. Đã sửa expected và kiểm chứng lại trên DB trống mới. Phần migration đầu tiên của TC-19 đã `PASS`. Toàn bộ TC-19 và các TC nghiệp vụ vẫn `NOT_RUN`. Baseline chính xác Node.js 24.22.3/PostgreSQL 18.7, tự động reload khi sửa file, auth/OTP, DDL/seed reset cũ, seed demo, các bảng sau và deploy chưa được kiểm chứng.

<a id="single-database-migration-2026-11-20"></a>

## Một migration khởi tạo chín bảng ngày 20/11/2026

Run ID **SCHEMA-20261120-01**, Asia/Saigon. Windows/PowerShell, Node.js 24.14.1, npm 11.11.0 và PostgreSQL 18.4. Hai DB trống thuộc cùng cụm PostgreSQL tạm trên loopback, một DB cho CLI và một DB cho test. Cụm đã dừng và được dọn. [Migration duy nhất](../../backend/migrations/20261120000000000_create-initial-schema.js), [test](../../backend/test/bootstrap.test.js), [ADR-0007](../decisions/adr-0007-single-initial-database-migration.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm run lint` | `PASS` | ESLint thoát 0. |
| `npm run migrate` hai lần | `PASS` | Lần đầu áp một migration. Lần hai báo không có migration. |
| `npm test` | `PASS` | 4 qua, 0 lỗi. HTTP bootstrap trả 404 mặc định. Catalog có chín bảng nghiệp vụ, một dòng lịch sử. Kiểm ràng buộc tài khoản/OTP, Creator pending và snapshot, genre FK, duration, văn bản, định danh cooldown và vị trí playlist deferred. |
| `node ./node_modules/node-pg-migrate/bin/node-pg-migrate.js down --quiet` và `npm run migrate` | `PASS` | Sau `down`, `psql` đếm 0 bảng nghiệp vụ và 0 dòng lịch sử. Áp lại thành công. |

Phần DDL khởi tạo của TC-19 đã chạy. Toàn bộ TC-19 còn seed/demo. Chưa kiểm chứng seed cũ, migration giữ dữ liệu cho DB đã áp schema ba bảng, baseline chính xác 18.7, API nghiệp vụ hoặc recovery media. [Kế hoạch](../plans/2026-11-20-consolidate-database-migration.md).

<a id="registration-otp-decisions-2026-11-21"></a>

## Xác nhận OTP đăng ký ngày 21/11/2026

Ở mốc này, người dùng đã chốt body và status chính của API-01/30/31, hạn mức theo IP, timeout, xử lý `reserved`, đăng ký lại và thời gian giữ lịch sử OTP đăng ký. Các lựa chọn này dùng schema chín bảng hiện có. API nghiệp vụ vẫn `NOT_IMPLEMENTED`, TC-01/02 vẫn `NOT_RUN`. [Xác nhận](../decisions/open-decisions.md#evidence-registration-otp-2026-11-21), [ADR-0008](../decisions/adr-0008-registration-otp.md), [kế hoạch và kiểm tra](../plans/2026-11-21-registration-otp-decisions.md).

<a id="password-reset-otp-decisions-2026-11-21"></a>

## Xác nhận OTP khôi phục mật khẩu ngày 21/11/2026

DEC-003 đã `ACCEPTED`. API-32/33 có body và status chính, hạn mức reset riêng, quy tắc phản hồi chung và vòng đời mã. Phần OTP đăng ký được bổ sung phản hồi sai mật khẩu, `reserved` và lịch dọn. Bảng PostgreSQL đếm yêu cầu reset theo IP ở mức thiết kế; DDL còn DEC-022. API nghiệp vụ có trạng thái `NOT_IMPLEMENTED`, TC-01/02/04 giữ `NOT_RUN`. [Xác nhận](../decisions/open-decisions.md#evidence-password-reset-otp-2026-11-21), [ADR-0009](../decisions/adr-0009-password-reset-otp.md), [kế hoạch và kiểm tra](../plans/2026-11-21-password-reset-otp-decisions.md).

<a id="api-contract-decisions-2026-11-22"></a>

## Xác nhận hợp đồng API ngày 22/11/2026

DEC-005 đã `ACCEPTED`. Tại mốc này đã đồng bộ JSON, validation và status cho API-01/20/21/24/25/30–39; danh mục có 39 API-ID, 16 DEC `ACCEPTED`, 6 DEC `OPEN` và 9 ADR. Các API nghiệp vụ có trạng thái `NOT_IMPLEMENTED`; các kịch bản nghiệm thu đầy đủ có trạng thái `NOT_RUN`. [Xác nhận](../decisions/open-decisions.md#evidence-api-contracts-2026-11-22), [kế hoạch](../plans/2026-11-22-api-contract-decisions.md).

<a id="local-runtime-decisions-2026-11-22"></a>

## Xác nhận phạm vi local ngày 22/11/2026

DEC-014 đã `ACCEPTED`. Phạm vi local trên Windows/PowerShell giữ OTP theo email và demo qua Resend. Online, backup/restore và hạn mức OTP theo IP thuộc hướng mở rộng. Đã chốt định dạng hash, thao tác đổi khóa JWT local, ký cookie Guest và cấu hình media. Migration khởi tạo vẫn có `request_ip NOT NULL`; migration tiến cho phép `NULL` còn `NOT_IMPLEMENTED`. Phiên bản media là lựa chọn cho mốc upload. Các API nghiệp vụ `NOT_IMPLEMENTED`, các TC đầy đủ `NOT_RUN`. Hiện có 39 API-ID, 17 DEC `ACCEPTED`, 5 DEC `OPEN` và 10 ADR. [Xác nhận](../decisions/open-decisions.md#evidence-local-runtime-2026-11-22), [kế hoạch và kiểm tra](../plans/2026-11-22-local-runtime-decisions.md).

<a id="http-contract-decisions-2026-11-30"></a>

## Xác nhận hợp đồng HTTP local ngày 30/11/2026

Đã xác nhận Origin/CSRF, cookie Guest, mapping lỗi, validation, response login/Trending/lượt nghe, thao tác gỡ lặp, multipart/cover và Range/If-Range. DEC-017 giữ `OPEN` cho các trường hợp cấp endpoint chưa có lựa chọn. Bộ docs vẫn có 39 API-ID, 17 DEC `ACCEPTED`, 5 DEC `OPEN` và 10 ADR. API nghiệp vụ vẫn `NOT_IMPLEMENTED`, các TC đầy đủ vẫn `NOT_RUN`. [Xác nhận](../decisions/open-decisions.md#evidence-http-contracts-2026-11-30), [kế hoạch và kiểm tra](../plans/2026-11-30-http-contract-decisions.md).

<a id="database-transactions-2026-11-30"></a>

## Xác nhận giao dịch và phục hồi media ngày 30/11/2026

DEC-022 chuyển sang `ACCEPTED` cho MVP local. Đã xác nhận migration riêng cho `request_ip` nhận `NULL`, thứ tự khóa khi duyệt Creator và khi đổi trạng thái hiển thị playlist, giao dịch đếm và lịch dọn cooldown, cùng phục hồi media bằng advisory lock và kiểm tra tham chiếu. Migration khởi tạo vẫn là file chín bảng đã chạy theo bằng chứng ngày 20/11. Migration OTP nullable, API nghiệp vụ và job dọn còn `NOT_IMPLEMENTED`. Cả 21 TC đầy đủ vẫn `NOT_RUN`. Bộ tài liệu có 39 API-ID, 18 DEC `ACCEPTED`, 4 DEC `OPEN` và 11 ADR. [Xác nhận](../decisions/open-decisions.md#evidence-database-transactions-2026-11-30), [kế hoạch và kiểm tra](../plans/2026-11-30-database-transaction-decisions.md).

<a id="http-contract-closure-2026-11-30"></a>

## Hoàn tất hợp đồng HTTP local ngày 30/11/2026

DEC-017 chuyển sang `ACCEPTED` cho MVP local. Đã đồng bộ thứ tự kiểm tra request, challenge 401, lỗi trường, Guest, PATCH cover, điều kiện audio, slug, hành vi quản trị và response của 15 API. Sổ có 19 DEC `ACCEPTED`, 3 DEC `OPEN` (DEC-015/016/020), 11 ADR và 39 API-ID. API nghiệp vụ vẫn `NOT_IMPLEMENTED`, 21 TC đầy đủ vẫn `NOT_RUN`. [Xác nhận](../decisions/open-decisions.md#evidence-http-contract-closure-2026-11-30), [kết quả kiểm tra tài liệu](../plans/2026-11-30-close-http-contract.md).

<a id="otp-ip-nullable-2026-11-30"></a>

## Triển khai migration OTP nullable ngày 30/11/2026

Run ID **OTP-SCHEMA-20261130-01**, Asia/Saigon. Windows/PowerShell, Node.js 24.14.1, npm 11.11.0, PostgreSQL 18.4. Cụm PostgreSQL thử riêng dùng loopback và xác thực SCRAM. Một DB làm kiểm tra nâng cấp/rollback, một DB trống chạy bộ test. Đã dừng cụm và dọn dữ liệu thử. [Migration tiến](../../backend/migrations/20261130000000000_otp-request-ip-nullable.js), [kế hoạch](../plans/2026-11-30-implement-otp-ip-nullable.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| Nâng cấp DB đã áp baseline chín bảng | `PASS` | Cột chuyển từ NOT NULL sang nullable. Hàng OTP đã có và định nghĩa từng index giữ nguyên. Chèn OTP có IP NULL thành công. Hai dòng lịch sử, chạy lại không áp thêm. |
| Rollback khi còn OTP có IP NULL | `PASS` | Migration down trả SQLSTATE `23502`. Dữ liệu, index, nullability và hai dòng lịch sử giữ nguyên. |
| Rollback khi IP đều khác NULL, rồi áp lại | `PASS` | Down đặt lại NOT NULL, giữ hàng OTP có IP và index, để lại một dòng lịch sử. Chèn NULL bị từ chối. Up áp lại thành công. |
| `npm test` trên DB trống và `npm run migrate` trên DB đã nâng cấp | `PASS` | Bốn test qua, 0 lỗi. Chín bảng, hai migration, chèn OTP cả NULL và IP cũ. CLI báo không có migration mới trên DB đã nâng cấp. |
| `npm run lint` | `PASS` | ESLint thoát 0. |

Phần DDL OTP nullable của TC-19 đã qua. TC-19 đầy đủ vẫn `NOT_RUN` do seed/demo và DDL/seed cũ chưa chạy. API OTP vẫn `NOT_IMPLEMENTED`.

<a id="listener-registration-2026-12-01"></a>

## Triển khai đăng ký Listener và OTP ngày 01/12/2026

Run ID **LISTENER-AUTH-20261201-01**, Asia/Saigon. Codex chạy trên checkout `438620d` cùng working tree triển khai. Môi trường Windows/PowerShell, Node.js 24.14.1, npm 11.11.0 và PostgreSQL 18.4. Cụm thử riêng lắng nghe loopback với SCRAM, DB trống nhận hai migration hiện có. Suite đi qua HTTP và giả lập Resend ở lớp `fetch`. Dữ liệu thử được tách theo email và dọn sau mỗi test. [Kế hoạch](../plans/2026-12-01-implement-listener-registration.md), [suite](../../backend/test/registration.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm test` trên DB thử mới | `PASS` | 16 qua, 0 lỗi. Gồm 4 test bootstrap/schema và 12 test đăng ký/OTP. Sau khi dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions` là `2/0/0/0`. |
| TC-01 | `PASS` | `201` tạo Listener chờ xác minh. Email trùng được chuẩn hóa và chỉ tạo một hàng khi hai request cạnh tranh. Nhánh đủ 24 giờ trả `202` trên cùng ID và đổi tên/hash. Đã kiểm tra validation HTTP, lỗi gửi `503` và trạng thái tài khoản. |
| TC-02 với Resend giả lập | `PASS` | OTP đúng chỉ dùng được một lần. Mã hết hạn, bị thay hoặc sai đến lần ba xử lý đúng trạng thái. Sai mật khẩu giữ bộ đếm. Đã kiểm tra hạn mức chung, tranh lượt cuối, cửa sổ 15 giây, timeout, cập nhật kết quả muộn, dọn lịch sử đăng ký và `request_ip = NULL`. |
| `npm run lint` | `PASS` | ESLint thoát 0. |
| `git diff --check` và kiểm tra tĩnh | `PASS` | Không có lỗi khoảng trắng ở phần thay đổi và 6 file mới. Kiểm tra đích của 64 liên kết tương đối trong phần docs cập nhật. |

API-01/30/31 là `PRESENT`. Phần gửi và nhận email thật của TC-02 vẫn `NOT_RUN`. Các phép thử hạn mức và dọn dùng mốc thời gian trong DB. Phần dọn kiểm tra trực tiếp thao tác được job gọi mỗi giờ. Đã dừng và dọn cụm PostgreSQL thử. [Nghiệm thu](../testing/acceptance.md#tc-02).

<a id="modular-monolith-auth-2026-12-01"></a>

## Chuyển Auth sang Modular Monolith ngày 01/12/2026

Run ID **AUTH-MODULE-20261201-01**, Asia/Saigon. Nền `438620d` cùng working tree đã có API-01/30/31. Codex chạy trên Windows/PowerShell, Node.js 24.14.1, npm 11.11.0 và PostgreSQL 18.4. Dùng hai DB trống trong cụm PostgreSQL thử riêng với loopback và SCRAM. Test HTTP giả lập Resend ở lớp `fetch`. Đã dừng và dọn cụm thử. [Kế hoạch](../plans/2026-12-01-modular-monolith-auth.md), [ADR-0012](../decisions/adr-0012-modular-monolith.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm test` trước refactor | `PASS` | 16 qua, 0 lỗi. Bootstrap/schema và Auth/OTP chạy với hai migration hiện có. |
| `npm test` sau refactor | `PASS` | 20 qua, 0 lỗi. Giữ 16 test hồi quy, gồm TC-01 và phần giả lập của TC-02. Sau khi dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions` là `2/0/0/0`. |
| Kiểm tra ranh giới module trong `npm test` | `PASS` | 4 test. Chấp nhận import qua `index.js`, phát hiện import/re-export trực tiếp vào nội bộ, phát hiện phụ thuộc vòng và kiểm tra mã backend hiện tại. |
| `npm run lint` | `PASS` | ESLint thoát 0. |
| `git diff --check` và kiểm tra tĩnh | `PASS` | Kiểm tra khoảng trắng ở diff và file mới, 96 liên kết trong phần docs thay đổi và danh mục 20 DEC `ACCEPTED`, 3 DEC `OPEN`, 12 ADR. |

Auth có ba tầng và giao diện `index.js`. Creator, Tracks và Playlists là thiết kế đích. Gửi và nhận OTP thật giữ trạng thái `NOT_RUN` của TC-02. [Cấu trúc và ranh giới](../architecture/overview.md#modular-monolith).

<a id="prisma-auth-2026-12-01"></a>

## Chuyển repository Auth sang Prisma ngày 01/12/2026

Run ID **AUTH-PRISMA-20261201-01**, Asia/Saigon. Nền `438620d` cùng working tree Auth theo Modular Monolith. Codex chạy trên Windows/PowerShell, Node.js 24.14.1, npm 11.11.0, PostgreSQL 18.4 và Prisma 7.10.1. Dùng hai DB thử riêng cùng cụm loopback/SCRAM và Resend giả lập. Đã dừng và dọn cụm thử. [DEC-024](../decisions/open-decisions.md#dec-024), [kế hoạch](../plans/2026-12-01-adopt-prisma-auth.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `prisma db pull`, `prisma validate`, `npm run prisma:generate` | `PASS` | Đọc chín bảng nghiệp vụ và `pgmigrations`. Client ESM sinh ra được nạp trực tiếp bằng Node.js 24. Đọc `User` và `OtpChallenge` qua Prisma, rồi xác nhận pool do ứng dụng sở hữu vẫn dùng được sau `$disconnect()`. |
| `npm test` trước chuyển | `PASS` | 20 qua, 0 lỗi. |
| `npm test` sau chuyển | `PASS` | 22 qua, 0 lỗi. Gồm hồi quy TC-01/02, OTP dùng lại được sau khi cập nhật tài khoản thất bại và rollback, và `503` khi ngắt kết nối DB qua proxy thử. Sau khi dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions` là `2/0/0/0`. |
| `pg_dump --schema-only` trước và sau | `PASS` | Cùng SHA-256 `B4F99D2A0EBE6B86B7CAF8BC6D80C518AEA924422775FAC82633061B6D58C64E`. DDL, ràng buộc và index vật lý khớp. |
| `npm run lint` | `PASS` | ESLint thoát 0. |
| `git diff --check` và kiểm tra tĩnh | `PASS` | 129 liên kết tài liệu đã đối chiếu. Hai migration giữ nguyên và client sinh ra nằm ngoài Git. |

API-01/30/31 chạy qua Prisma Client trên pool `pg`. `node-pg-migrate` tiếp tục sở hữu hai migration. Prisma bỏ qua model `ListenCooldown` do khóa duy nhất có cột nullable. Phần gửi OTP thật của TC-02 vẫn `NOT_RUN`. [Ánh xạ schema](../architecture/data-model.md#prisma-schema-mapping), [nghiệm thu](../testing/acceptance.md#tc-02).

<a id="gmail-smtp-2026-12-02"></a>

## Chuyển OTP đăng ký sang Gmail SMTP ngày 02/12/2026

Run ID **GMAIL-OTP-20261202-01**, Asia/Saigon. Checkout `d7aa59a` và working tree triển khai. Windows/PowerShell, Node.js 24.14.1, npm 11.11.0 và PostgreSQL 18.4 thử riêng trên loopback với SCRAM. Nodemailer 10.6.2 theo lockfile. [DEC-025](../decisions/open-decisions.md#dec-025), [kế hoạch](../plans/2026-12-02-use-gmail-smtp-for-otp.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm test` trước và sau khi đổi | `PASS` | Mỗi lần 22 test qua, 0 lỗi. Sau khi đổi dùng SMTP giả lập trong test HTTP. Kiểm cấu hình TLS, địa chỉ người gửi và người nhận, hạn năm giây, lỗi từ chối, mất phản hồi và OTP vẫn xác minh được khi thiếu cấu hình gửi. Sau lần chạy cuối, `pgmigrations/users/otp_challenges/auth_sessions` có `2/0/0/0` hàng. |
| Nodemailer kết nối SMTP thử trên loopback | `PASS` | Chạy thử bằng Node.js với máy chủ SMTP giả lập trên `node:net`. Đã kiểm nội dung mã và kết quả khi máy chủ trả `250`, trả `550` hoặc giữ phản hồi cuối đến quá hạn. Máy chủ thử dùng kết nối local không mã hóa. |
| `npm run lint` | `PASS` | ESLint thoát 0. |

<a id="gmail-smtp-live-2026-12-02"></a>

### Gửi và nhận email thử qua Gmail SMTP thật

Run ID **GMAIL-OTP-LIVE-20261202-01**, ngày 02/12/2026 (Asia/Saigon). Trên Windows/PowerShell, chạy trực tiếp adapter Gmail SMTP của backend bằng cấu hình local và gửi một mã thử đến hộp thư Gmail. Máy chủ SMTP trả `250` và chấp nhận một người nhận. Ảnh người dùng cung cấp xác nhận thư đã vào **Hộp thư đến**, hiển thị tên **Soundwave** và địa chỉ Gmail gửi.

Gửi và nhận email thử qua Gmail SMTP thật đạt `PASS`. Mã thử được tạo cho lần kiểm tra SMTP. Kịch bản gọi API đăng ký hoặc gửi lại, nhận mã qua Gmail và dùng mã đó để xác minh tài khoản vẫn `NOT_RUN`. [TC-02](../testing/acceptance.md#tc-02), [cấu hình local](../development/local-setup.md).

<a id="frontend-registration-sync-2026-12-09"></a>

## Kiểm kê hiện trạng tích hợp đăng ký ngày 09/12/2026

Mốc kiểm kê: **09/12/2026**, Asia/Saigon, trên checkout `42c6fc8` (sau PR #9 và PR #10). Phạm vi là kiểm tra tĩnh mã nguồn hiện có trong repo; không chạy thêm test runtime hoặc kiểm thử end-to-end mới.

| Hạng mục | Triển khai | Kiểm chứng | Quan sát và giới hạn |
| --- | --- | --- | --- |
| Backend `API-01/30/31` (Auth Modular Monolith, Prisma 7, Gmail SMTP) | `PRESENT` | Xem [GMAIL-OTP-20261202-01](#gmail-smtp-2026-12-02) | Ba endpoint đăng ký, xác minh và gửi lại OTP là các route nghiệp vụ duy nhất đang được mount tại `backend/src/app.js`. 36 API nghiệp vụ còn lại vẫn `NOT_IMPLEMENTED`. |
| Frontend (`frontend/`) và proxy `/api` | `PRESENT` | `NOT_RUN` | Ứng dụng React/Vite có [vite.config.js](../../frontend/vite.config.js) proxy `/api` sang `http://127.0.0.1:3000`. [Dịch vụ auth](../../frontend/src/api/services/auth.js) nối modal đăng ký và xác minh email tới `API-01/30/31`. Các luồng còn lại (kể cả đăng nhập) dùng dữ liệu mẫu và `localStorage`. |
| Luồng đăng ký → OTP Gmail thật → xác minh tài khoản (UI hoặc API) | `PRESENT` | `NOT_RUN` | Chưa có lần chạy kiểm chứng end-to-end từ đầu tới cuối; khi chạy cùng frontend Vite cần đặt `APP_ORIGIN` trong `backend/.env` trùng origin trình duyệt truy cập (ví dụ `http://localhost:5173`). [Thiết lập local](../development/local-setup.md). |

Bộ docs vẫn không đặc tả chi tiết giao diện hoặc component frontend; mục này chỉ cập nhật hiện trạng checkout và điểm tích hợp HTTP đã quan sát. Các kịch bản `TC-02` (phần Gmail thật end-to-end) và `TC-03`–`TC-21` đầy đủ vẫn `NOT_RUN`.

<a id="auth-sessions-2026-12-09"></a>

## Triển khai phiên đăng nhập và CSRF ngày 09/12/2026

Run ID **AUTH-SESSIONS-20261209-01**, Asia/Saigon. Nền checkout `42c6fc8` cùng working tree triển khai. Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4** và Prisma **7.10.1**. Chạy cụm PostgreSQL 18.4 thử riêng biệt lập trên loopback cổng 55433 với xác thực SCRAM và DB trống mới. Cụm thử đã dừng và được dọn sạch sau khi chạy. [Kế hoạch](../plans/2026-12-09-implement-auth-sessions.md), [suite phiên](../../backend/test/session.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run prisma:generate` và `npm.cmd test` | `PASS` | 29 qua, 0 lỗi (4 test bootstrap/schema, 4 test ranh giới module, 14 test đăng ký/OTP và 7 test phiên/CSRF). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications` là `2/0/0/0/0`. |
| `TC-03` (Login, `/me`, `/csrf`) | `PASS` | Login phát cookie `soundwave_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, không `Domain`, tắt `Secure` trên HTTP local), JWT HS256 chỉ gồm `sub`/`sid`/`iss`/`aud`/`iat`/`exp` (hạn 24 giờ), không trả JWT trong JSON. Hai lần login tạo hai phiên độc lập. Bốn nhánh login lỗi trả cùng `401` kèm `WWW-Authenticate: SoundwaveSession realm="Soundwave"` và `Cache-Control: no-store`. Shape user của `login` và `/me` khớp qua các trạng thái `none`, `pending`, `rejected`, `approved` và Admin. `/csrf` trả token 32 byte ổn định với `no-store`. |
| Phần vòng đời phiên/token của `TC-05` | `PASS` | Kiểm tra thứ tự `Origin → Session → CSRF`, logout không body/không `Content-Type` trả `204` và thu hồi riêng phiên hiện tại, logout lặp/đồng thời trả `401`, từ chối JWT sai chữ ký/thuật toán/claim/hết hạn, giữ phiên qua restart, đổi khóa JWT local, cập nhật quyền Creator qua DB, khóa/mở khóa tài khoản, kiểm lại hash dưới khóa `FOR UPDATE` khi mật khẩu đổi lúc đang login và trả `503` khi thiếu khóa JWT hoặc mất kết nối PostgreSQL qua proxy TCP. |
| `npm.cmd run lint` | `PASS` | ESLint thoát 0. |

API-02/03/04/39 là `PRESENT` (tổng 7 API Auth đã triển khai: `API-01/02/03/04/30/31/39`). Module Creator có khung đọc `getProfileSummary` qua `backend/src/modules/creator/index.js`; các API ghi/xét duyệt Creator và 32 API nghiệp vụ còn lại giữ `NOT_IMPLEMENTED`. `TC-05` đầy đủ vẫn chờ triển khai `API-23` (ban/unban), `API-25` (duyệt Creator) và `API-33/34` (reset/đổi mật khẩu). [Nghiệm thu](../testing/acceptance.md#tc-03).

<a id="frontend-auth-sessions-2026-12-11"></a>

## Tích hợp đăng nhập và phiên SPA ngày 11/12/2026

Run ID **FRONTEND-AUTH-20261211-01**, Asia/Saigon. Phạm vi: `frontend/` nối `API-02/03/04/39` (đăng nhập `SCR07`, khôi phục phiên `/me`, lấy `X-CSRF-Token` qua `/csrf`, đăng xuất `204`, xóa token/user giả khỏi `localStorage`, gỡ menu chuyển vai trò demo và cập nhật giao diện theo tài khoản/quyền thực tế). Môi trường kiểm chứng: Windows/PowerShell, Node.js **24.15.0**, Vite **6.4.6**, Chrome headless qua CDP trên `http://localhost:5173` proxy `/api` tới backend `http://127.0.0.1:3000` (`APP_ORIGIN=http://localhost:5173`) và PostgreSQL cấu hình trong `backend/.env` với các tài khoản thử `e2e-*@example.test` được dọn sạch sau khi chạy.

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run build` tại `frontend/` | `PASS` | Vite build thành công (`dist/`), không còn tham chiếu đọc/ghi `soundwave_token` hay `soundwave_current_user` trong `localStorage` hay `loginAsRole`. |
| Trình duyệt — `TC-03` (Guest, SCR07, `/me`, `/csrf`, phân quyền) | `PASS` | Tải trang khi chưa đăng nhập nhận `401` từ `/api/auth/me` và hiển thị nút `Đăng nhập`/`Đăng ký`. Form `SCR07` kiểm tra validation phía client và hiển thị cùng thông báo `401` cho sai mật khẩu, chưa xác minh và bị khóa. Đăng nhập thành công (kể cả mật khẩu có khoảng trắng) nhận `200`, gọi `GET /api/auth/csrf`, cookie `soundwave_session` không lộ qua `document.cookie`, tải lại trang tại `/profile` khôi phục phiên qua `/api/auth/me`. Giao diện cập nhật đúng theo `listener`, `creator` (`/creator/studio`) và `admin` (`/admin`). |
| Trình duyệt — phần `TC-05` (Logout, CSRF, phiên bị thu hồi) | `PASS` | `POST /api/auth/logout` gửi `X-CSRF-Token`, không gửi body và không gửi `Content-Type`, nhận `204` và xóa trạng thái phiên. Khi thu hồi `auth_sessions` trực tiếp trong DB, thao tác logout nhận `401` và xóa phiên sạch trên SPA. |
| Trình duyệt — hồi quy đăng ký (`SCR06`) | `PASS` | Modal `SCR06_RegisterModal` mở và kiểm tra validation đầu vào bình thường. |

Giới hạn: các luồng nghiệp vụ chưa có API backend (`API-05`–`API-29`, `API-32`–`API-38`) vẫn dùng dữ liệu mẫu ở tầng hiển thị ngoài Auth; `TC-05` đầy đủ tiếp tục chờ `API-23/25/33/34`. [Nghiệm thu](../testing/acceptance.md#tc-03).

<a id="password-reset-change-2026-12-11"></a>

## Triển khai khôi phục và đổi mật khẩu ngày 11/12/2026

Run ID **AUTH-PASSWORD-20261211-01**, Asia/Saigon. Nền checkout `c0bb993` cùng working tree triển khai. Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4** và Prisma **7.10.1**. Chạy cụm PostgreSQL 18.4 thử riêng biệt lập trên loopback cổng 55434 với xác thực SCRAM và DB trống mới. Kiểm thử HTTP giả lập SMTP qua `createMailTransport`. Cụm thử đã dừng và được dọn sạch sau khi chạy. [Kế hoạch](../plans/2026-12-11-implement-password-reset-change.md), [suite](../../backend/test/password-reset.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run prisma:generate` và `npm.cmd test` | `PASS` | 36 qua, 0 lỗi (4 test bootstrap/schema, 4 test ranh giới module, 7 test khôi phục/đổi mật khẩu, 14 test đăng ký/OTP và 7 test phiên/CSRF). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications` là `2/0/0/0/0`. |
| `TC-04` với SMTP giả lập (`API-32/33/34`) | `PASS` | `API-32` trả cùng `202`, `data: null`, `message` chung và thời gian phản hồi tương đương cho email tồn tại/không tồn tại/chưa xác minh/bị khóa/chạm hạn mức/SMTP lỗi `550`/SMTP timeout; hạn mức 5 lượt/email/giờ và 60 giây tách riêng khỏi đăng ký, tranh chấp lượt 5 nguyên tử, `request_ip = NULL`. `API-33` kiểm tra `reserved` dưới/từ 15 giây, vô hiệu ở lần sai thứ 3, hết hạn, đổi hash `scrypt` giữ nguyên khoảng trắng, đánh dấu mã đã dùng và thu hồi 2 phiên trong cùng transaction, trả `204` không body; rollback nguyên tử khi cập nhật user lỗi. `API-34` kiểm thứ tự `Origin → Content-Type → Session → CSRF → DTO`, sai mật khẩu hiện tại trả `400`, thành công trả `204`, xóa cookie và thu hồi toàn bộ phiên. Job dọn lịch sử OTP xóa cả `verify_email` và `reset_password` quá 7 ngày. |
| Phần reset/đổi mật khẩu của `TC-05` | `PASS` | Kiểm tra tranh chấp `login` mật khẩu cũ khi `API-33` commit, thu hồi toàn bộ phiên trên `API-33` và `API-34`, thiếu cấu hình HMAC/SMTP và mất kết nối PostgreSQL qua proxy TCP trả `503`. |
| `npm.cmd run lint` | `PASS` | ESLint thoát 0. |

`API-32/33/34` là `PRESENT` (hoàn tất toàn bộ **10/10 API Auth**: `API-01/02/03/04/30/31/32/33/34/39`; 29 API nghiệp vụ còn lại giữ `NOT_IMPLEMENTED`). Phần gửi/nhận email reset qua Gmail SMTP thật và nối UI Frontend (`SCR11_ForgotPasswordModal`, đổi mật khẩu tại `SCR12_UserProfile`) giữ `NOT_RUN`. `TC-05` đầy đủ tiếp tục chờ `API-23` (ban/unban) và `API-25` (duyệt Creator). [Nghiệm thu](../testing/acceptance.md#tc-04).

<a id="creator-module-2026-12-12"></a>

## Triển khai module Creator ngày 12/12/2026

Run ID **CREATOR-MODULE-20261212-01**, Asia/Saigon. Nền checkout `fb84457` cùng working tree triển khai. Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4** và Prisma **7.10.1**. Chạy cụm PostgreSQL 18.4 thử riêng biệt lập trên loopback cổng 55435 với xác thực SCRAM và DB trống mới. Cụm thử đã dừng và được dọn sạch sau khi chạy. [Kế hoạch](../plans/2026-12-12-implement-creator-module.md), [suite Creator](../../backend/test/creator.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run prisma:generate` và `npm.cmd test` | `PASS` | 47 qua, 0 lỗi (4 test bootstrap/schema, 2 test middleware RBAC, 3 test hồ sơ Creator `API-35/36/37`, 6 test vòng đời Creator/Admin `TC-18`, 4 test ranh giới module, 7 test khôi phục/đổi mật khẩu, 14 test đăng ký/OTP và 7 test phiên/CSRF). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications` là `2/0/0/0/0`. |
| `TC-18` (`API-35/36/37/24/25`) | `PASS` | Kiểm tra đầy đủ vòng đời `none → pending → rejected → nộp lại → approved → sửa kênh`: `API-35` trả `201` (nhận dấu `/` cuối, `submittedAt` tách biệt `user.created_at`, `bio` rỗng thành `null`, trùng `pending` trả `409`); `API-36` trả `creatorStatus`, `channel` và lịch sử `submittedAt DESC, id DESC` có `pagination` ngoài `data`; `API-37` chỉ cập nhật `channelName`/`bio` trên hồ sơ duyệt, giữ nguyên snapshot lúc nộp và quyền; `API-24` xếp `submittedAt ASC, id ASC` và loại tài khoản bị khóa; `API-25` từ chối yêu cầu `rejectionReason` 1–500 ký tự Unicode, duyệt cấm gửi `rejectionReason`, trả `404` khi thiếu hồ sơ và `409` khi đã xử lý hoặc người nộp bị khóa. |
| Thứ tự kiểm tra `DEC-017`, khóa `DEC-022` và phần duyệt Creator của `TC-05` | `PASS` | Kiểm tra đủ thứ tự `Origin → Content-Type → Session (401 + challenge + no-store) → CSRF → Role → Validation (Unicode ngoài BMP, PATCH rỗng, query lặp/lạ, ID ngoài miền, JSON hỏng, 413)`. Hai request `API-35` đồng thời tạo đúng một `pending` (`201/409`); hai Admin gọi `API-25` đồng thời theo hai chiều ID (`admin1 < applicant < admin2`) không deadlock (`200/409`). Phiên đăng nhập trước khi duyệt có quyền `creator` ngay trên `/api/auth/me` và `API-37`. Rollback nguyên tử khi cập nhật `users.role` thất bại; mất kết nối PostgreSQL qua TCP proxy trả `503`. |
| `npm.cmd run lint` | `PASS` | ESLint thoát 0. |

`API-35/36/37/24/25` là `PRESENT` (tổng **15/39 API** backend đã triển khai và kiểm chứng: 10 API Auth + 5 API Creator; 24 API nghiệp vụ còn lại giữ `NOT_IMPLEMENTED`). Tích hợp UI Frontend cho luồng Creator giữ `NOT_RUN`. `TC-05` đầy đủ chỉ còn chờ `API-23` (ban/unban). [Nghiệm thu](../testing/acceptance.md#tc-18).

<a id="admin-users-2026-12-15"></a>

## Triển khai quản trị tài khoản Admin ngày 15/12/2026

Run ID **ADMIN-USERS-20261215-01**, Asia/Saigon. Nền checkout `deb87dd` cùng working tree triển khai. Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4** và Prisma **7.10.1**. Chạy cụm PostgreSQL 18.4 thử riêng biệt lập trên loopback cổng `55436` với locale `C`, xác thực SCRAM và DB trống mới. Cụm thử đã dừng và được dọn sạch sau khi chạy. [Kế hoạch](../plans/2026-12-15-implement-admin-users.md), [suite quản trị tài khoản](../../backend/test/admin-users.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run prisma:generate` và `npm.cmd test` | `PASS` | 52 qua, 0 lỗi (5 test `API-22/23`, 4 test bootstrap/schema, 2 test middleware RBAC, 3 test hồ sơ Creator `API-35/36/37`, 6 test vòng đời Creator/Admin `TC-18`, 4 test ranh giới module, 7 test khôi phục/đổi mật khẩu, 14 test đăng ký/OTP và 7 test phiên/CSRF). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks` là `2/0/0/0/0/0/0/0/0`. |
| `API-22` và chuẩn hóa tìm kiếm `BR-009` | `PASS` | Kiểm tra đủ 10 trường JSON (không lộ `passwordHash`), `avatarUrl` mặc định, ghép lô `creatorStatus`/`channelName`, lọc `role`/`status`, phân trang ngoài `data`, xếp `created_at DESC, id DESC` kể cả khi trùng mốc thời gian. Tìm kiếm `keyword` kiểm tra bỏ dấu tiếng Việt (`Son Tung` ↔ `Sơn Tùng`), `đ`/`Đ` → `d`, Unicode NFC/NFD, gom khoảng trắng, đảo từ, khớp chéo `email` + `username`, ký tự literal `%`/`_`/`\`, biên 100/101 điểm mã Unicode (gồm ngoài BMP) và 10/11 từ. |
| `API-23` và `TC-05` đầy đủ | `PASS` | Cấm tự khóa/mở khóa và cấm thao tác trên Admin khác (`403`), tài khoản vắng trả `404`. Ban thu hồi toàn bộ nhiều phiên độc lập ngay lập tức (`401` cho `/api/auth/me` cũ và `login`), ban lặp giữ mốc `deletedAt` cũ và bảo đảm không còn phiên hoạt động; unban trả `deletedAt: null`, phiên cũ không hoạt động lại và đăng nhập mới thành công; hai Admin cập nhật đồng thời (`admin1 < target < admin2`) không deadlock. |
| Đồng bộ `playlist_tracks` (`DEC-022`), thứ tự `DEC-017`, rollback và `503` | `PASS` | Khóa advisory độc quyền cấp transaction chặn giao dịch giữ khóa chia sẻ; ban Creator chuyển track active xuống nhóm ẩn mà không sửa `tracks.deleted_at` và không đụng playlist đã xóa mềm; unban đặt track chưa gỡ riêng vào cuối nhóm hiển thị trước nhóm vẫn ẩn, giữ nguyên track đã soft-delete riêng; ban/unban lặp không đổi thứ tự playlist. Kiểm đủ thứ tự `Origin → Content-Type → Session → CSRF → Role → Validation`, dấu `/` cuối, rollback nguyên tử khi đồng bộ playlist lỗi và `503` khi mất kết nối PostgreSQL qua TCP proxy. |
| `npm.cmd run lint` | `PASS` | ESLint thoát 0. |

`API-22/23` là `PRESENT` (tổng **17/39 API** backend đã triển khai và kiểm chứng: 12 API trong module Auth gồm 10 API Auth + 2 API Admin Users, và 5 API Creator; 22 API nghiệp vụ còn lại giữ `NOT_IMPLEMENTED`). Module `Playlists` có khung đồng bộ nội bộ `syncCreatorTrackVisibility` qua `backend/src/modules/playlists/index.js`; toàn bộ 8 API playlist giữ `NOT_IMPLEMENTED`. `TC-05` đầy đủ đạt `PASS`; phần chặn audio mới (`API-28/29`) và ẩn track trên `API-05/07` của `TC-15` chờ triển khai module `Tracks`, và tích hợp UI Frontend cho `API-22/23` giữ `NOT_RUN`. [Nghiệm thu](../testing/acceptance.md#tc-15).

<a id="tracks-upload-stream-2026-12-15"></a>

## Triển khai Upload, Quản lý tác phẩm và Stream Audio ngày 15/12/2026

Run ID **TRACKS-MEDIA-20261215-01**, Asia/Saigon. Nền checkout `c875bdc` cùng working tree triển khai. Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4**, Prisma **7.10.1**, Multer **2.5.0**, Sharp **0.35.5** và FFmpeg/ffprobe **9.1** (`Gyan.FFmpeg`). Chạy cụm PostgreSQL 18.4 thử riêng biệt lập trên loopback cổng `55436` với locale `C`, xác thực SCRAM và thư mục `MEDIA_ROOT` tạm riêng. Cụm thử và thư mục media tạm đã dừng và được dọn sạch sau khi chạy. [Kế hoạch](../plans/2026-12-15-implement-tracks-upload-stream.md), [suite tracks/media](../../backend/test/tracks-media.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run prisma:generate` và `npm.cmd test` | `PASS` | 57 qua, 0 lỗi (5 test mới của `tracks-media.test.js` và toàn bộ 52 test hiện có, gồm `module-boundaries.test.js`). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks` là `2/0/0/0/0/0/0/0/0`. |
| `TC-09` (`API-09` Upload, CBR/VBR, Sharp & concurrency) | `PASS` | Creator đã duyệt và Admin upload nhạc CBR (`1.4s → 2s`) và podcast VBR (`1.3s → 2s`), `playCount: 0`, `search_text` chuẩn hóa, `audioUrl` không lộ đường dẫn lưu nội bộ, ảnh 1600×800 mã hóa lại về 1024×512 và phục vụ qua `/uploads/images/`, `/uploads/audio/*` trả `404`. Từ chối `duration` client, thẻ HTML (chấp nhận `2 < 3`, `[05:20]`), `lyrics` trên podcast, MP3 giả/hỏng, MIME mâu thuẫn, ảnh >4.096 px (`400`), cover >5 MiB (`413`), sai Content-Type (`415`), thiếu binary `ffprobe` (`503`) và giới hạn 2 tác vụ đồng thời. |
| `TC-11` & phần `TC-16` (`API-10`, `API-11`, `API-12`) | `PASS` | `API-12` chỉ trả bài chưa gỡ của chính người gọi (`created_at DESC, id DESC`, lọc `type`). `API-10` tiền kiểm sở hữu trước khi Multer ghi `.tmp` (Creator khác chủ nhận `404` với `.tmp` rỗng), hỗ trợ PATCH JSON (`coverImage: null` về ảnh mặc định) và multipart thay cover (thiếu cover trả `400`), Admin sửa mọi track không đổi chủ. `API-11` xóa mềm `204` giữ file/hàng/liên kết, đồng bộ chuyển liên kết sang nhóm ẩn trong playlist active (`DEC-022`), gỡ lặp trả `204`, cover công bố vẫn truy cập được. |
| `TC-17` & phần stream `TC-08` (`API-28`, `API-29`) | `PASS` | `GET` full `200` khớp đúng byte, single Range đóng/mở/suffix `206`, multi-range/đơn vị lạ/`If-Range` trả full `200`, Range sai cú pháp `400`, ngoài file `416` kèm `Content-Range: bytes */size`; `If-Match`/`If-None-Match` (`412`/`304`); `HEAD` bỏ qua Range và không có body ở mọi status; `Cache-Control: no-store` và không `ETag`/`Last-Modified`; không tăng `play_count`; khóa chủ (`API-23`) hoặc gỡ track (`API-11`) trả `404 TRACK_NOT_AVAILABLE` trước điều kiện HTTP; mất file trả `503 MEDIA_UNAVAILABLE` không lộ path; mất DB qua TCP proxy trả `503 SERVICE_UNAVAILABLE`. |
| Phục hồi COMMIT không rõ & job dọn 24 giờ (`TC-09`, phần `TC-21`) | `PASS` | Đối chiếu dưới khóa advisory media giữ file đã commit và xóa file của nhánh rollback; `runMediaCleanupOnce` xóa file tạm và file không tham chiếu quá 24 giờ, giữ nguyên file <24 giờ, thao tác đang chạy, audio track đã soft delete và `default-cover.png`. |
| `npm.cmd run lint` | `PASS` | ESLint thoát 0. |

`API-09/10/11/12` và `API-28/29` là `PRESENT` (tổng **23/39 API** backend đã triển khai và kiểm chứng: 12 API Auth/Admin Users, 5 API Creator và 6 API Tracks/Audio; 16 API nghiệp vụ còn lại giữ `NOT_IMPLEMENTED`). Tích hợp UI Frontend cho upload/studio/player giữ `NOT_RUN`. Nhánh ẩn track trên `API-05/07` của `TC-15` và `API-27` của `TC-17` chờ đợt triển khai tiếp theo của module `Tracks`. [Nghiệm thu](../testing/acceptance.md#tc-09).

<a id="frontend-profile-creator-2026-12-16"></a>

## Tích hợp trang hồ sơ, Creator Hub và đổi mật khẩu (SCR12 / PI12) ngày 16/12/2026

Run ID **FRONTEND-SCR12-20261216-01**, Asia/Saigon. Phạm vi: `frontend/` (`auth.js`, `creator.js`, `AuthContext.jsx`, `ChangePasswordModal.jsx`, `SCR07_LoginModal.jsx`, `SCR12_UserProfile.jsx`) chạy trên `http://localhost:5173` proxy `/api` tới backend `127.0.0.1:3000` và PostgreSQL local. Dữ liệu tài khoản thử đã được dọn sạch sau kiểm thử. [Kế hoạch PI12](../plans/2026-12-16-frontend-profile-creator-pi12.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run build` (`frontend/`) | `PASS` | Vite 6.4.6 build production thành công trong 3.52s (`1632 modules`). |
| Trình duyệt — Hồ sơ & vòng đời Creator (`SCR12`, `API-04/35/36/37`) | `PASS` | Xác nhận `none` → `pending` (`201`, chặn sửa/nộp trùng) → `rejected` (hiển thị lý do từ chối và ngày nộp/duyệt, nộp hồ sơ mới giữ lịch sử 2 mục) → `approved` (đồng bộ `role: creator` qua `GET /api/auth/me`, mở `Creator Studio`/`Tải lên mới` và sửa kênh qua `PATCH /api/creator/channel` tách biệt với snapshot lúc nộp). |
| Trình duyệt — Đổi mật khẩu (`API-34`, `ChangePasswordModal`) | `PASS` | Sai mật khẩu hiện tại trả `400` và hiển thị lỗi; đổi hợp lệ trả `204`, xóa phiên trong bộ nhớ, mở modal đăng nhập và đăng nhập lại thành công bằng mật khẩu mới. |

Giới hạn: Phân trang lịch sử được kiểm tra cấu trúc tham số và điều khiển trang trên UI; bước duyệt/từ chối của Admin thực hiện qua `API-24`/`API-25` để phối hợp kiểm chứng vòng đời Creator.

<a id="frontend-admin-creator-review-2026-12-16"></a>

## Tích hợp tab Phê duyệt Creator trên Admin Portal (SCR10 / PI12) ngày 16/12/2026

Run ID **FRONTEND-SCR10-20261216-01**, Asia/Saigon. Phạm vi: `frontend/` (`src/api/services/admin.js`, `src/contexts/AuthContext.jsx`, `src/pages/SCR10_AdminPortal.jsx`) chạy trên `http://localhost:5173` proxy `/api` tới backend `127.0.0.1:3000` và PostgreSQL local. Dữ liệu tài khoản thử và hồ sơ thử đã được dọn sạch sau kiểm thử. [Kế hoạch PI12](../plans/2026-12-16-frontend-admin-creator-review-pi12.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run build` (`frontend/`) | `PASS` | Vite 6.4.6 build production thành công trong 4.29s (`1633 modules`). |
| Trình duyệt — Phân quyền Admin Portal (`/admin`) | `PASS` | Listener và Creator điều hướng tới `/admin` bị chuyển hướng về `/`, không gọi `/api/admin/`. |
| Trình duyệt — Danh sách chờ duyệt & phân trang (`API-24`) | `PASS` | Admin thấy 12 hồ sơ chờ duyệt xếp cũ nhất trước (`Trang 1 / 2` hiển thị 10 hồ sơ đầu kèm `#applicationId`, người nộp, kênh, ngày nộp; chuyển sang `Trang 2 / 2` hiển thị 2 hồ sơ mới hơn). |
| Trình duyệt — Duyệt / từ chối, CSRF & xử lý xung đột (`API-25`) | `PASS` | Từ chối bắt buộc nhập lý do 1–500 ký tự, gửi `PATCH /api/admin/creators/:id/review` theo `applicationId` kèm `X-CSRF-Token`; duyệt chỉ gửi `{ decision: "approve" }` không kèm `rejectionReason`; xử lý `409 CONFLICT` và tự làm mới danh sách khi hồ sơ đã được xử lý trước đó. |
| Trình duyệt — Phối hợp PB46 trên `SCR12` | `PASS` | Listener thấy trạng thái `Bị từ chối` và lý do từ chối trên `SCR12`, nộp lại hồ sơ mới (`201`), sau khi Admin duyệt (`200`) tải lại `SCR12` thấy `Đã phê duyệt` và mở khóa `Creator Studio`. |

Giới hạn: Tab 2 (Quản lý người dùng) và Tab 3 (Kiểm duyệt nội dung) trên `SCR10_AdminPortal.jsx` giữ nguyên ngoài phạm vi tác vụ.

<a id="frontend-admin-users-2026-12-16"></a>

## Tích hợp tab Quản lý người dùng trên Admin Portal (SCR10 / PI12) ngày 16/12/2026

Run ID **FRONTEND-SCR10-USERS-20261216-01**, Asia/Saigon. Phạm vi: `frontend/` (`src/api/services/admin.js`, `src/contexts/AuthContext.jsx`, `src/pages/SCR10_AdminPortal.jsx`) chạy trên `http://localhost:5173` proxy `/api` tới backend `127.0.0.1:3000` và PostgreSQL 18.6 local; đồng thời kiểm chứng lại bộ test backend trên DB thử riêng `soundwave_test_pi12`. Dữ liệu thử đã được dọn sạch sau khi chạy. [Kế hoạch PI12](../plans/2026-12-16-frontend-admin-users-pi12.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run lint` và `npm.cmd test` (`backend/` trên `soundwave_test_pi12`) | `PASS` | ESLint thoát `0`; **52/52 test `PASS`** (gồm 5 test `API-22/23`, khóa advisory `DEC-022`, đồng bộ `playlist_tracks`, `BR-009`, `TC-05`, `TC-15`). |
| `npm.cmd run build` (`frontend/`) | `PASS` | Vite 6.4.6 build production thành công trong 3.58s (`1633 modules`). |
| Trình duyệt — Phân quyền, danh sách, tìm/lọc & phân trang (`API-22`) | `PASS` | Listener vào `/admin` bị chuyển hướng về `/` không gọi `/api/admin/`. Admin mở Tab 2 thấy danh sách phân trang (`Trang 1 / 2` → `Trang 2 / 2`), bảo vệ tự khóa (`Hiện tại`) và Admin khác (`Quản trị viên`), tìm tiếng Việt không dấu (`nguyen van son` → `Nguyễn Văn Sơn`), chặn từ khóa `> 100` ký tự, lọc vai trò `Creator` (`Kênh: Kênh Nhạc Thử PI12`) và lọc trạng thái `Đã khóa`. |
| Trình duyệt — Khóa/mở khóa, CSRF, thu hồi phiên & DB track/playlist (`API-23`) | `PASS` | Xác nhận khóa/mở khóa gửi `PATCH /api/admin/users/:id/status` kèm `X-CSRF-Token` (`200`); khóa Creator thu hồi phiên cũ (`401`) và chặn đăng nhập lại (`401`), giữ nguyên `tracks.deleted_at` và đồng bộ `playlist_tracks`; mở khóa giữ phiên cũ `401`, cho phép đăng nhập mới (`200`) và khôi phục vị trí hiển thị track chưa gỡ trong `playlist_tracks` (track đã xóa mềm giữ ở cuối). |

Giới hạn: Tab 3 (Kiểm duyệt nội dung) trên `SCR10_AdminPortal.jsx` giữ nguyên hiện trạng ngoài phạm vi tác vụ.

<a id="frontend-forgot-password-sync-2026-12-16"></a>

## Kiểm kê tích hợp quên/đặt lại mật khẩu SPA (SCR11) ngày 16/12/2026

Mốc kiểm kê: **16/12/2026**, Asia/Saigon, trên checkout `521ce8e` (kế thừa commit `1a9c83c`). Phạm vi là kiểm tra tĩnh mã nguồn hiện có; không chạy thêm test runtime hoặc kiểm thử trình duyệt mới.

| Hạng mục | Triển khai | Kiểm chứng | Quan sát và giới hạn |
| --- | --- | --- | --- |
| Modal quên/đặt lại mật khẩu (`SCR11_ForgotPasswordModal.jsx`, `auth.js`) | `PRESENT` | `NOT_RUN` | [SCR11_ForgotPasswordModal.jsx](../../frontend/src/pages/SCR11_ForgotPasswordModal.jsx) đã nối `requestPasswordReset` (`API-32`) và `resetPasswordWithOtp` (`API-33`) từ [auth.js](../../frontend/src/api/services/auth.js), xử lý cooldown 60 giây, thông báo `202` chung, `204` xóa phiên và chuyển sang modal đăng nhập. Chưa có lần kiểm chứng trình duyệt hoặc kiểm chứng end-to-end với Gmail SMTP thật được ghi nhận. |

<a id="tracks-discovery-genres-2026-12-16"></a>

## Triển khai Khám phá, Tìm kiếm và Thể loại ngày 16/12/2026

Run ID **TRACKS-DISCOVERY-20261216-01**, Asia/Saigon. Nền checkout `521ce8e` cùng working tree triển khai. Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4**, Prisma **7.10.1** và FFmpeg/ffprobe **9.1** (`Gyan.FFmpeg`). Chạy cụm PostgreSQL 18.4 thử riêng biệt lập trên loopback cổng động `50118` với locale `C`, xác thực SCRAM, DB trống mới và thư mục `MEDIA_ROOT` tạm riêng. Cụm thử và thư mục media tạm đã dừng và được dọn sạch sau khi chạy. [Kế hoạch](../plans/2026-12-16-implement-tracks-discovery-genres.md), [suite discovery/genres](../../backend/test/tracks-discovery.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run prisma:generate` và `npm.cmd test` | `PASS` | **62 qua, 0 lỗi** (5 test mới của `tracks-discovery.test.js` và toàn bộ 57 test hiện có, gồm `module-boundaries.test.js`). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. |
| `TC-06` (`API-05` sort & `API-06` Trending) | `PASS` | `API-06` luôn trả `{ music, podcasts }` không có `pagination`, xếp `play_count DESC, id DESC` (kể cả khi trùng `play_count`), `limit` áp riêng từng nhóm, lọc `type` trả nhóm còn lại `[]`, kho rỗng trả mảng rỗng, từ chối `limit=0/101`, `type` lặp và query `page` lạ. `API-05` hỗ trợ `sort=newest` (`created_at DESC, id DESC`) và `sort=trending` có phân trang ngoài `data`. |
| Nhánh public `TC-07` (`API-05`, `API-13`, `API-14`) | `PASS` | `API-13` trả mảng `Genre` xếp `id ASC` không phân trang, từ chối mọi query lạ. `API-14` kiểm tra slug kebab-case 1–50 ký tự (`400`/`404`), chỉ nhận `page`/`limit`/`sort` (từ chối `keyword`/`type`), trả `{ genre, tracks }` + `pagination`. `API-05` kiểm chứng lọc `genreId`/`type`, tìm kiếm tiếng Việt `BR-009` (bỏ dấu, `đ`/`Đ` → `d`, NFC/NFD, đảo từ, khớp chéo `title`+`artistName`, escape literal `%`/`_`/`\`, biên 100/101 điểm mã ngoài BMP và 10/11 từ), cập nhật `search_text` qua `API-10` và trailing slash trực tiếp không redirect. |
| `TC-08` & `TC-15` đầy đủ (`API-07` & hiển thị công khai) | `PASS` | `API-07` trả đủ 13 trường `TrackDetail` (`lyrics: null` trên podcast, ảnh bìa mặc định khi `NULL`, `creator.channelName` lấy từ hồ sơ `approved` mới nhất sau `API-37` hoặc `null` với Admin, không lộ `audioFilePath`). Soft delete qua `API-11` và khóa Creator qua `API-23` ẩn track khỏi `API-05/06/14` và trả `404 NOT_FOUND` trên `API-07`; mở khóa qua `API-23` chỉ hiện lại track chưa gỡ riêng. Mất kết nối PostgreSQL qua TCP proxy trả `503 SERVICE_UNAVAILABLE` trên cả 5 endpoint. |
| `npm.cmd run lint` | `PASS` | ESLint thoát 0. |

`API-05/06/07` và `API-13/14` là `PRESENT` (tổng **28/39 API** backend đã triển khai và kiểm chứng: 12 API Auth/Admin Users, 5 API Creator và 11 API Tracks/Genres/Audio; 11 API nghiệp vụ còn lại giữ `NOT_IMPLEMENTED`). Hoàn tất `TC-06`, `TC-08` và `TC-15` đầy đủ; `TC-07` chỉ còn nhánh kiểm duyệt `API-26`. Tích hợp UI Frontend cho `SCR01`–`SCR04` giữ `NOT_RUN`. [Nghiệm thu](../testing/acceptance.md#tc-06).

<a id="tracks-play-moderation-2026-12-16"></a>

## Triển khai Lượt nghe và Kiểm duyệt nội dung Admin ngày 16/12/2026

Run ID **TRACKS-PLAY-MOD-20261216-01**, Asia/Saigon. Nền checkout `c6f331b` cùng working tree triển khai. Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4**, Prisma **7.10.1** và FFmpeg/ffprobe **9.1** (`Gyan.FFmpeg`). Chạy cụm PostgreSQL 18.4 thử riêng biệt lập trên loopback cổng động `59534` với locale `C`, xác thực SCRAM, DB trống mới và thư mục `MEDIA_ROOT` tạm riêng. Cụm thử và thư mục media tạm đã dừng và được dọn sạch sau khi chạy. [Kế hoạch](../plans/2026-12-16-implement-tracks-play-moderation.md), [suite lượt nghe và kiểm duyệt](../../backend/test/tracks-play-moderation.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run prisma:generate` và `npm.cmd test` | `PASS` | **67 qua, 0 lỗi** (5 test mới của `tracks-play-moderation.test.js` và toàn bộ 62 test hồi quy, gồm `module-boundaries.test.js`). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. |
| `TC-10` (`API-08`, cookie Guest & job dọn 7 ngày) | `PASS` | Kiểm thứ tự `Origin → Content-Type → optionalAuth → requireCsrfIfAuthenticated → JSON/Validation`, biên `listenedSeconds = 10` và thập phân `10.5`, từ chối `< 10`/chuỗi/trường lạ mà không phát `soundwave_guest`. Cookie `soundwave_guest` ký HMAC-SHA256 riêng (`GUEST_COOKIE_SECRET_BASE64URL`, `HttpOnly`, `SameSite=Lax`, `Path=/api`, `Max-Age=604800`, không `Domain`, tắt `Secure` trên HTTP local và bật trên HTTPS); cấp lại khi thiếu/hỏng/trùng; phiên hợp lệ ưu tiên `userId` và bắt buộc CSRF; phiên thu hồi rơi sang Guest và giữ nguyên cookie phiên. Cửa sổ trượt 30 phút (29m59s → `false` giữ nguyên mốc, đúng 30m00s → `true`), chuyển Guest → user, tranh chấp 2 request đồng thời tăng đúng 1 lượt, rollback nguyên tử khi tăng `play_count` lỗi, `GET`/`HEAD` audio không tăng lượt và job dọn quá 7 ngày chạy ngay khi khởi động server. |
| Nhánh kiểm duyệt của `TC-07` & `TC-16` (`API-26`) | `PASS` | Kiểm RBAC (`401` + challenge + `no-store` với Guest, `403` với Listener/Creator), `Cache-Control: no-store`, trailing slash, đủ 11 trường kiểm duyệt (không lộ `audioUrl`/`audioFilePath`), `status=all/active/deleted` lọc độc lập theo `tracks.deleted_at` (track chưa gỡ của chủ bị khóa vẫn nằm trong `active` với `creator.deletedAt !== null` và `creator.channelName` đầy đủ), lọc `type`, xếp `created_at DESC, id DESC`, phân trang và chuẩn hóa tìm kiếm tiếng Việt `BR-009` (bỏ dấu, `đ`/`Đ` → `d`, NFC/NFD, đảo từ, literal `%`/`_`/`\`, biên 100 điểm mã Unicode ngoài BMP và 10 từ). |
| `TC-17` đầy đủ & nhánh gỡ kiểm duyệt `TC-16` (`API-27`) | `PASS` | Kiểm thứ tự `Origin → Auth → CSRF → Role("admin") → Validation` (không yêu cầu `Content-Type`), trả `204` không body kể cả gỡ lặp (giữ nguyên mốc `deleted_at`), giữ file audio vật lý/hàng DB/liên kết playlist, chờ khóa advisory hiển thị độc quyền và đồng bộ `playlist_tracks` trên playlist active (không đụng playlist đã xóa mềm), gỡ track của chủ đã bị khóa mà không xáo trộn nhóm ẩn và không bị mở lại khi unban (`API-23`), chặn `API-05/06/07/08/14` và `API-28/29` (`404 TRACK_NOT_AVAILABLE`, `HEAD` không body, `no-store`) trong khi `/uploads/images/` vẫn phục vụ ảnh bìa. Mất kết nối PostgreSQL qua TCP proxy trả `503 SERVICE_UNAVAILABLE` trên cả 3 API (kể cả nhánh phiên của `API-08`). |
| `npm.cmd run lint` | `PASS` | ESLint thoát `0`. |

`API-08`, `API-26` và `API-27` là `PRESENT` (tổng **31/39 API** backend đã triển khai và kiểm chứng: 12 API Auth/Admin Users, 5 API Creator và trọn bộ 14/14 API Tracks/Genres/Audio/Moderation; 8 API nghiệp vụ còn lại thuộc module `Playlists` giữ `NOT_IMPLEMENTED`). Hoàn tất `TC-07`, `TC-10` và `TC-17` đầy đủ; `TC-16` còn nhánh playlist `API-17/19`. Tích hợp UI Frontend cho Player đếm lượt nghe và Tab 3 Kiểm duyệt nội dung Admin (`SCR10`) giữ `NOT_RUN`. [Nghiệm thu](../testing/acceptance.md#tc-10).

<a id="frontend-creator-upload-2026-12-17"></a>

## Tích hợp Creator Upload (SCR08) và đồng bộ Creator Studio (SCR09) ngày 17/12/2026

Run ID **FRONTEND-SCR08-UPLOAD-20261217-01**, Asia/Saigon. Phạm vi: `frontend/` (`src/api/services/auth.js`, `src/api/services/tracks.js`, `src/pages/SCR08_CreatorUpload.jsx`, `src/pages/SCR09_CreatorStudio.jsx`, `vite.config.js`) chạy trên `http://localhost:5173` proxy `/api` và `/uploads` tới backend `127.0.0.1:3000` và PostgreSQL local. Dữ liệu thử và file fixture tạm đã được dọn sạch sau khi chạy. [Kế hoạch PI12](../plans/2026-12-17-frontend-creator-upload-pi12.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run build` (`frontend/`) | `PASS` | Vite 6.4.6 build production thành công trong 3.63s (`1634 modules`). |
| Trình duyệt — Phân quyền Guest & Listener | `PASS` | Guest vào `/creator/upload` bị chuyển hướng về `/` và mở modal đăng nhập (`GET /api/auth/me` `401`); Listener bị chuyển hướng về `/` và không mở được form upload. |
| Trình duyệt — Chọn file thật, genres & validate form (`SCR08`) | `PASS` | Tải `GET /api/genres`; hiển thị ảnh bìa mặc định `/uploads/images/default-cover.png`; chặn `invalid-audio.txt`, `oversized-audio.mp3` (> 30 MiB), `oversized-cover.png` (> 5 MiB); nhận `valid-audio.mp3` và `valid-cover.png` kèm preview và nút đặt lại ảnh mặc định; chặn tiêu đề rỗng và thẻ HTML trong `lyrics`; chuyển đổi `Music` ↔ `Podcast` hiển thị đúng trường `lyrics` / `description`. |
| Trình duyệt — `POST /api/tracks` & `SCR09` (`PB30`) | `PASS` (kèm giới hạn `ffmpeg`) | Gửi `POST /api/tracks` bằng `FormData` + CSRF nhận `503 SERVICE_UNAVAILABLE` do host chưa cài `ffmpeg`/`ffprobe`, hiển thị banner lỗi và mở khóa nút gửi; `SCR09_CreatorStudio` tải `GET /api/tracks/my-uploads` (`200`) và hiển thị `Seeded Studio Track`. Nhánh `201 Created` chờ kiểm chứng lại trên môi trường có `ffmpeg`/`ffprobe`. |

<a id="playlists-crud-2026-12-17"></a>

## Triển khai Vòng đời Playlist cá nhân đợt 1 (`API-15`–`API-19`) ngày 17/12/2026

Run ID **PLAYLISTS-CRUD-20261217-01**, Asia/Saigon. Nền checkout `97f5bc3` cùng working tree triển khai. Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4**, Prisma **7.10.1** và FFmpeg/ffprobe **9.1** (`Gyan.FFmpeg`). Chạy cụm PostgreSQL 18.4 thử riêng biệt lập trên loopback cổng động `62849` với locale `C`, xác thực SCRAM, DB trống mới và thư mục `MEDIA_ROOT` tạm riêng. Cụm thử và thư mục media tạm đã dừng và được dọn sạch sau khi chạy. [Kế hoạch](../plans/2026-12-17-implement-playlists-crud.md), [suite playlists CRUD](../../backend/test/playlists-crud.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run prisma:generate` và `npm.cmd test` | `PASS` | **72 qua, 0 lỗi** (5 test mới của `playlists-crud.test.js` và toàn bộ 67 test hồi quy, gồm `module-boundaries.test.js`). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. |
| `TC-12` (`API-15`–`API-19`, biên Unicode & gỡ lặp) | `PASS` | Tạo playlist (`201`, `trackCount: 0`, ảnh mặc định `/uploads/images/default-playlist.png`, `description` bỏ qua/rỗng/`null` → `null`, biên 1/100 điểm mã ngoài BMP và 5.000 điểm mã); `API-15` xếp `created_at DESC, id DESC` (kể cả trùng mốc thời gian), không phân trang, `Cache-Control: no-store`, hỗ trợ trailing slash; `API-18` PATCH giữ trường bỏ qua, xóa `description` về `null`, từ chối PATCH rỗng và `title: null` (`400`), trả `trackCount` thực tế; `API-19` không cần `Content-Type`, trả `204` không body kể cả gỡ lặp (giữ nguyên mốc `deleted_at`), ẩn khỏi `API-15` và trả `404` trên `API-17`/`API-18`. |
| `TC-16` đầy đủ (`API-17`/`API-19` phối hợp `API-11`/`API-23`/`API-27`) | `PASS` | `API-17` trả đủ 10 trường track (`audioUrl`, ảnh mặc định khi `NULL`, không lộ `audioFilePath`), ẩn track bị gỡ bởi Creator (`API-11`), Admin (`API-27`) hoặc chủ bị khóa (`API-23`), đánh `sortOrder` liên tục từ `1` và cập nhật đúng `trackCount` trên `API-15`/`API-18`; mở khóa Creator qua `API-23` hiện lại track chưa gỡ ở cuối nhóm hiển thị; xóa mềm playlist qua `API-19` giữ nguyên toàn bộ hàng trong `tracks` và `playlist_tracks`. |
| Nhánh CRUD của `TC-14` (`DEC-017`/`DEC-018`), khóa `DEC-022` & `503` | `PASS` | Người dùng khác và cả **Admin** gọi `API-17`/`API-18`/`API-19` trên playlist không thuộc mình đều nhận `404 NOT_FOUND`; Admin chỉ quản lý playlist của chính mình. Kiểm đủ thứ tự `Origin (403) → Content-Type (415) → Session (401 + challenge + no-store) → CSRF (403) → Validation (400/413)`. `API-19` chờ khóa advisory hiển thị chia sẻ khi giao dịch khác giữ khóa độc quyền và hoàn tất sạch; kiểm lại trạng thái user bị khóa trong transaction; mất kết nối PostgreSQL qua TCP proxy trả `503 SERVICE_UNAVAILABLE` trên cả 5 API. |
| `npm.cmd run lint` | `PASS` | ESLint thoát `0`. |

`API-15`–`API-19` là `PRESENT` (tổng **36/39 API** backend đã triển khai và kiểm chứng: 12 API Auth/Admin Users, 5 API Creator, 14 API Tracks/Genres/Audio/Moderation và 5 API vòng đời Playlists; 3 API nghiệp vụ còn lại thuộc module `Playlists` đợt 2 là `API-20`, `API-21` và `API-38` giữ `NOT_IMPLEMENTED`). Hoàn tất `TC-12` và `TC-16` đầy đủ; `TC-14` đạt `PASS` nhánh CRUD và giữ nhánh `API-20/21/38` cho đợt 2. Tích hợp UI Frontend cho `SCR05_Playlists` giữ `NOT_RUN`. [Nghiệm thu](../testing/acceptance.md#tc-12).

<a id="playlists-order-2026-12-17"></a>

## Triển khai Thành viên và Sắp xếp Playlist đợt 2 (`API-20`, `API-21`, `API-38`) ngày 17/12/2026

Run ID **PLAYLISTS-ORDER-20261217-01**, Asia/Saigon. Nền checkout `06a1f6a` cùng working tree triển khai. Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4**, Prisma **7.10.1** và FFmpeg/ffprobe **9.1** (`Gyan.FFmpeg`). Chạy cụm PostgreSQL 18.4 thử riêng biệt lập trên loopback cổng động `59317` với locale `C`, xác thực SCRAM, DB trống mới và thư mục `MEDIA_ROOT` tạm riêng. Cụm thử và thư mục media tạm đã dừng và được dọn sạch sau khi chạy. [Kế hoạch](../plans/2026-12-17-implement-playlists-tracks-order.md), [suite playlists tracks/order](../../backend/test/playlists-tracks-order.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run prisma:generate` và `npm.cmd test` | `PASS` | **77 qua, 0 lỗi** (5 test mới của `playlists-tracks-order.test.js` và toàn bộ 72 test hồi quy, gồm `module-boundaries.test.js`). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. |
| `TC-13` — `API-20`, `API-21` (thêm, lặp, gỡ & đánh lại thứ tự) | `PASS` | Thêm mới trả `201` với `{ playlistId, trackId, sortOrder }` (kể cả trailing slash); thêm lặp track đang hiển thị trả `200` giữ nguyên vị trí; thêm track vắng, đã gỡ mềm (`API-11`) hoặc chủ bị khóa (`API-23`) trả `404`; thêm vào playlist có liên kết ẩn chèn vào cuối nhóm hiển thị và giữ liên kết ẩn ở phía sau. Gỡ track giữa qua `API-21` (không cần `Content-Type`) trả `204`, đánh lại `sort_order` liên tục từ `1`, giữ nguyên track trong `tracks`; gỡ lặp trả `204`; thao tác trên playlist đã xóa mềm trả `404`. |
| `TC-13` — `API-38`, khóa đồng thời `DEC-022` & unban không cần reorder | `PASS` | Reorder hợp lệ trả `200` `{ playlistId, trackIds }`, giữ liên kết ẩn ở cuối dưới `UNIQUE DEFERRABLE`; mảng rỗng `[]` thành công khi 0 track hiển thị (kể cả còn liên kết ẩn); sai kiểu/trùng ID trả `400` với đường dẫn `body.trackIds[index]`; tập ID khác tập hiển thị trả `409 CONFLICT`. Hai reorder hợp lệ đồng thời chạy tuần tự qua khóa hàng `playlists` (`FOR UPDATE`) không lỗi `UNIQUE`; interleaving khóa chia sẻ vs khóa độc quyền của `API-23` giữ đúng thứ tự khóa `DEC-022`, payload cũ sau ban nhận `409`; unban không cần reorder đặt track hiện lại sau nhóm đang hiển thị và trước nhóm vẫn ẩn. |
| `TC-14` đầy đủ (`API-20/21/38` & thứ tự `DEC-017`) | `PASS` | Listener khác chủ và **Admin** gọi `API-20`/`API-21`/`API-38` trên playlist của A nhận `404 NOT_FOUND`, dữ liệu giữ nguyên; Admin chỉ thao tác trên playlist của chính mình. Kiểm đủ thứ tự `Origin (403) → Content-Type (415) → Session (401 + challenge + no-store) → CSRF (403) → Validation (400)` và `503 SERVICE_UNAVAILABLE` khi mất kết nối PostgreSQL qua TCP proxy trên cả 3 API. |
| `npm.cmd run lint` | `PASS` | ESLint thoát `0`. |

`API-20`, `API-21` và `API-38` là `PRESENT`, hoàn tất trọn bộ **8/8 API** module `Playlists` và đạt **39/39 API** backend MVP đã triển khai và kiểm chứng trên PostgreSQL thử riêng. Hoàn tất `TC-13` và `TC-14` đầy đủ. Phần tích hợp UI Frontend `SCR05_Playlists`, các hạng mục phụ thuộc 3 DEC còn `OPEN` (`TC-19` seed demo `DEC-020`, `TC-20` hiệu năng `DEC-015`), E2E Gmail SMTP thật (`TC-02`/`TC-04`) và diễn tập restart toàn hệ thống (`TC-21`) giữ `NOT_RUN`. [Nghiệm thu](../testing/acceptance.md#tc-13).

## Tích hợp tìm kiếm nội dung SCR02 / UC04 (PI12) ngày 18/12/2026

Run ID **FRONTEND-SCR02-20261218-01**, Asia/Bangkok. Phạm vi frontend `SCR02_Search.jsx` và `api/services/tracks.js`, dùng `GET /api/tracks` (`API-05`) và `GET /api/genres` (`API-13`); chi tiết và tiêu chí review tại [kế hoạch](../plans/2026-12-18-frontend-search-scr02-pi12.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `frontend`: `npm.cmd run build` | `PASS` | Vite build hoàn tất, 1.634 modules. |
| Trình duyệt với API/DB local | `BLOCKED` | Backend không khởi động được do Prisma query thất bại khi kết nối DB local; browser automation chỉ hiển thị nền trống dù Vite dev server sẵn sàng. Chưa xác minh tìm có/không dấu, nhiều từ, ký tự đặc biệt, phân trang, nội dung không khả dụng hoặc lưu ảnh kết quả. |

SCR02 hiện tải kết quả thật theo API-05, hỗ trợ keyword validation/debounce/hủy request cũ, type/genre/sort và phân trang; track được chọn phát bằng `id` và `audioUrl` backend. Build đã kiểm tra, nhưng nghiệm thu browser/PI12 chưa hoàn tất do backend/DB không khả dụng. Không ghi PASS cho hành vi chưa kiểm chứng.

<a id="frontend-realdata-upload-lyrics-2026-12-18"></a>

## Tích hợp dữ liệu thật Frontend, upload và hiển thị lyrics ngày 18/12/2026

Run ID **FRONTEND-REALDATA-UPLOAD-LYRICS-20261218-01**, Asia/Bangkok. Phạm vi frontend: thay `mockData.js`/localStorage dữ liệu giả bằng API/DB thật cho Trang chủ, Tìm kiếm, Thể loại, Chi tiết tác phẩm, Playlist, Creator Studio/Upload và Admin Portal; sửa SCR08 đọc lỗi server trong `error.details.fields`; hiển thị lyrics/show notes từ `API-07` ở SCR04 và `LyricsModal` (tự tải TrackDetail khi mở, xử lý CRLF, có tải/lỗi/thử lại). Chi tiết và phạm vi tại [kế hoạch](../plans/2026-12-18-frontend-api-upload-lyrics.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `frontend`: `npm.cmd run build` | `PASS` | Vite build hoàn tất, 1.634 modules. |
| Trình duyệt với backend/DB dev (`soundwave_dev`) | `PASS` (phạm vi đã chạy) | Trang chủ, chi tiết tác phẩm, thể loại, playlist, modal thêm vào playlist và Admin tab 3 tải dữ liệu thật. Upload MP3 kèm lyrics qua SCR08 trả `201`, lưu lyrics và hiển thị đúng đoạn/dòng ở trang chi tiết; mở "Lời bài hát" từ TrackSummary trong kết quả tìm kiếm tự tải `API-07` và hiển thị lyrics; sửa lyrics qua SCR09 lưu `PATCH` thành công; xóa mềm hiển thị "Đã bị gỡ" và `GET /api/tracks/47` trả `404`; Admin lọc "Đã gỡ" thấy tác phẩm và không có nút khôi phục. Tác phẩm thử `#47` còn bản ghi xóa mềm trong DB dev. |

Frontend các trang chính đã dùng dữ liệu thật, không còn import `mockData.js`; favorites vẫn lưu localStorage vì chưa có API, sự kiện `TOUR_ITEMS` đã bỏ khỏi trang chủ vì chưa có API, và Admin không hỗ trợ khôi phục tác phẩm đã gỡ theo `API-27`. Chưa kiểm chứng trong phiên này các nhánh lỗi upload do server trả, ghi nhận lượt nghe sau 10 giây và thao tác ghi Playlist/Admin đầy đủ.

<a id="frontend-scr03-2026-12-19"></a>

## Tích hợp chi tiết thể loại SCR03 / UC04 (PI12) ngày 19/12/2026

Run ID **FRONTEND-SCR03-20261219-01**, Asia/Saigon. Phạm vi frontend `frontend/src/pages/SCR03_GenreDetail.jsx` và `frontend/src/api/services/tracks.js`, tích hợp `GET /api/genres/:slug` (`API-14`); chi tiết và review PI12 tại [kế hoạch](../plans/2026-12-19-frontend-genre-detail-scr03-pi12.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `frontend`: `npm.cmd run build` | `PASS` | Vite build hoàn tất sau lần sửa cuối, 1.634 modules (`2.48s`). |
| Trình duyệt — Điều hướng, reload trực tiếp, sort (`newest`/`trending`), 7 thể loại | `PASS` | Từ `/` bấm `V-Pop` sang `/genre/v-pop` và reload trực tiếp gọi `GET /api/genres/v-pop?page=1&limit=10&sort=newest` (`200 OK`, không gửi `keyword`/`type`), hiển thị tên, mô tả và 6 tác phẩm; đổi `Thịnh hành` (`sort=trending`) và `Mới nhất` (`sort=newest`) đúng thứ tự; kiểm tra cả 7 thể loại hiển thị đúng loại `Bài hát`/`Podcast`; bố cục cột ở `1280x800` không chồng lấn. |
| Trình duyệt — Slug sai (`400`) và không tồn tại (`404`) | `PASS` | `/genre/INVALID_SLUG!` nhận `400`, hiển thị `"Đường dẫn thể loại không hợp lệ"`; `/genre/non-existent-genre-999` nhận `404`, hiển thị `"Không tìm thấy thể loại"` kèm nút về Trang chủ. |
| Trình duyệt — Phát audio và chi tiết tác phẩm | `PASS` | Phát `Túy Âm` (`id: 16`) gọi `GET /api/tracks/16/audio` (`206 Partial Content`) trên Player; bấm tiêu đề chuyển sang `/track/16` (`GET /api/tracks/16` `200 OK`). |
| Trình duyệt — Nhánh biên dữ liệu (`total > 10`, `total === 0`, `description === null`, lỗi dịch vụ) | `NOT_RUN` | Toàn bộ 7 thể loại trong DB dev hiện có 3–6 tác phẩm và mô tả khác `null`, chưa kích hoạt phân trang trang 2, danh sách rỗng hoặc lỗi `500`/`503` trong phiên chạy này. |

<a id="frontend-scr05-2026-12-19"></a>

## Tích hợp quản lý Playlist SCR05 / UC07 / PB29 (PI12) ngày 19/12/2026

Run ID **FRONTEND-SCR05-20261219-01**, Asia/Saigon. Phạm vi frontend `frontend/src/pages/SCR05_Playlists.jsx`, `frontend/src/contexts/MusicContext.jsx` và `frontend/src/api/services/playlists.js`, tích hợp đủ 8 API Playlists (`API-15`–`API-21`, `API-38`); chi tiết và review PI12 tại [kế hoạch](../plans/2026-12-19-frontend-playlists-scr05-pi12.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `frontend`: `npm.cmd run build` | `PASS` | Vite build hoàn tất, 1.634 modules (`2.33s`). |
| Trình duyệt — Guest redirect & đăng nhập | `PASS` | Guest truy cập `/playlists` bị chuyển hướng về `/` và mở modal đăng nhập (`GET /api/auth/me` `401`); đăng nhập `ngquanghai97@gmail.com` tải `GET /api/playlists` (`200`). |
| Trình duyệt — CRUD Playlist (`API-16`, `API-18`, `API-19`) | `PASS` | Chặn tiêu đề rỗng/khoảng trắng; tạo `"Playlist Test PI12"` gửi `description: null` (`201`); sửa tên/mô tả (`PATCH` `200`); xác nhận xóa qua modal (`DELETE` `204`), làm mới danh sách và dọn sạch playlist thử. |
| Trình duyệt — Thêm/gỡ, sắp xếp (`API-20`, `API-21`, `API-38`), reload & phát nhạc | `PASS` | Thêm 2 bài thật (`201`), đổi thứ tự lên/xuống (`PATCH .../order` `200`), reload vẫn giữ thứ tự mới; `"Phát tất cả"` phát qua Player (`GET /api/tracks/31/audio` `206`); gỡ 1 bài (`204`) đồng bộ lại `trackCount=1` từ backend. |
| Trình duyệt — Xung đột `409`, quyền sở hữu chéo, track ẩn, `403`/`503` | `NOT_RUN` | Đã xử lý trong code (tải lại khi `409`, reset state khi đổi tài khoản), chưa kích hoạt thực tế trong phiên trình duyệt 1 tài khoản này. |

<a id="user-avatar-upload-2026-12-20"></a>

## Triển khai Upload ảnh đại diện người dùng (`API-40`) và hạ tầng media dùng chung ngày 20/12/2026

Run ID **USER-AVATAR-20261220-01**, Asia/Saigon. Nền checkout `cc9bdbe` cùng working tree triển khai (`DEC-026`, `ADR-0015`). Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4**, Prisma **7.10.1**, Multer **2.5.0**, Sharp **0.35.5** và FFmpeg/ffprobe (`Gyan.FFmpeg`). Chạy cụm PostgreSQL 18.4 thử riêng biệt lập trên loopback cổng động `56440` với locale `C`, xác thực SCRAM-SHA-256, DB trống mới và thư mục `MEDIA_ROOT` tạm riêng. Cụm thử và thư mục media tạm đã dừng và được dọn sạch sau khi chạy. [Kế hoạch](../plans/2026-12-20-implement-user-avatar-upload.md), [suite avatar](../../backend/test/avatar.test.js).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `npm.cmd run prisma:generate` và `npm.cmd test` | `PASS` | **81 qua, 0 lỗi** (4 test mới của `avatar.test.js` và toàn bộ 77 test hồi quy, gồm `module-boundaries.test.js` và `tracks-media.test.js`). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. |
| `API-40` — Thứ tự `DEC-017`, validation JSON/multipart & giới hạn 5 MiB | `PASS` | Kiểm đủ thứ tự `Origin (403) → Content-Type (415) → Session (401 + challenge + no-store) → CSRF (403) → Validation (400/413)`. Từ chối JSON rỗng/khác `null`/trường lạ/JSON hỏng/`>128 KiB`, query lạ, thiếu/lặp/lạ phần multipart, đuôi `.gif`, PNG giả `.jpg`, MIME mâu thuẫn, file hỏng, ảnh `>4.096 px`, file `>5 MiB` (`413`) và dọn sạch thư mục `.tmp`. |
| `API-40` — Upload JPG/PNG `512×512` (`fit: 'cover'`), xóa EXIF & đồng bộ user | `PASS` | Ảnh JPG `1600×800` có EXIF và PNG `200×100` (gồm dấu `/` cuối URL) được mã hóa lại về đúng `512×512` vuông, loại bỏ EXIF (`metadata.exif === undefined`), phục vụ `200` qua `GET`/`HEAD /uploads/images/<uuid>.<ext>`, phản hồi `200` với `Cache-Control: no-store` và cấu trúc user khớp `/api/auth/me`, `/api/auth/login` và `/api/admin/users` trên cả Listener, Creator đã duyệt và Admin. |
| `API-40` — Đặt lại mặc định (`{"avatar": null}`), đồng thời & vòng đời file | `PASS` | Đặt lại mặc định trả `200` với `/uploads/images/default-avatar.png` (`users.avatar_url = NULL`), lặp lại idempotent; 2 upload đồng thời trên cùng user tuần tự hóa sạch dưới khóa hàng `users`; chia sẻ cùng bộ giới hạn `2` tác vụ đồng thời (`createMediaConcurrencyLimiter`) và `activeOperations` (`createMediaStorage`) giữa `auth` và `tracks`; kiểm tra rollback xóa ngay file mới, user bị khóa trả `401`, đối chiếu COMMIT không rõ (`reconcileUncertainPublish`), job dọn rác giữ avatar đang dùng/`default-avatar.png`/`activeOperations` và xóa avatar cũ `>24 giờ`, mất kết nối PostgreSQL qua TCP proxy trả `503 SERVICE_UNAVAILABLE`. |
| `npm.cmd run lint` | `PASS` | ESLint thoát `0`. |

`API-40` là `PRESENT` (tổng **40/40 API** backend đã triển khai và kiểm chứng trên DB thử: 39 API MVP + `API-40` cập nhật/đặt lại ảnh đại diện). Hạ tầng lưu trữ/xử lý ảnh và multipart dùng chung nằm tại `backend/src/shared/` (`media-storage.js`, `media-processor.js`, `multipart.js`) không phát sinh phụ thuộc chéo giữa `auth` và `tracks`. Tích hợp giao diện frontend cho upload/đặt lại avatar trên `SCR12_UserProfile.jsx` nằm ngoài phạm vi đợt này và giữ `NOT_RUN`. [API-40](../api/auth.md#api-40), [ADR-0015](../decisions/adr-0015-user-avatar-upload-and-shared-media.md).

<a id="pb33-auth-rbac-qa-2026-12-21"></a>

## Kiểm thử xác thực và phân quyền (PB33 / WBS 4.1 / PI12) ngày 21/12/2026

Run ID **PB33-QA-20261221-01**, Asia/Saigon. Nền checkout `877a9e6` cùng working tree bổ sung [auth-rbac-matrix.test.js](../../backend/test/auth-rbac-matrix.test.js). Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4** (cụm thử biệt lập locale `C`, SCRAM-SHA-256), Prisma **7.10.1**, Vite **6.4.6** và Chrome DevTools (`isolatedContext=pb33-e2e`). Toàn bộ cụm PostgreSQL tạm, server E2E và thư mục media tạm đã dừng và dọn sạch sau khi chạy. [Kế hoạch và ma trận kiểm thử PB33](../plans/2026-12-21-pb33-auth-rbac-testing-pi12.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `backend`: `npm.cmd run prisma:generate`, `npm.cmd run lint` và `npm.cmd test` | `PASS` | ESLint thoát `0`; **`84/84` test `PASS`** (`0` fail, gồm 3 test mới trong `auth-rbac-matrix.test.js` và 81 test hồi quy hiện có). Phủ trọn bộ 12 ca API (`PB33-API-01`–`PB33-API-12`): login hợp lệ/4 nhánh lỗi chung `401`, cookie `HttpOnly`, `/me`, `/csrf`, `Origin`/`CSRF` `403`, logout đơn phiên `204`, ma trận RBAC 4 vai trò trên toàn bộ route thật, quyền sở hữu Playlist/Track/Avatar (`404`/`400`), chống giả mạo claim JWT `role: "admin"` & cập nhật role trực tiếp từ DB, đổi mật khẩu `API-34` và khóa/mở khóa `API-23` thu hồi mọi phiên cùng bảo vệ Admin (`403`). Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. |
| `frontend`: `npm.cmd run build` | `PASS` | Vite 6.4.6 build production thành công (`1.635 modules`, `7.71s`). |
| Trình duyệt E2E — `PB33-UI-02`, `PB33-UI-04`, `PB33-UI-06` (`http://localhost:5173`) | `PASS` | 4 nhánh login lỗi trên `SCR07` trả cùng `401` (`"Email hoặc mật khẩu không hợp lệ."`); đổi mật khẩu trên `SCR12` (`400` sai mật khẩu hiện tại giữ phiên, `204` thu hồi phiên & tự mở modal Login, mật khẩu cũ `401`, mới `200`); Admin A không thấy/đọc được playlist riêng của Listener A (`404`), `SCR10` Tab 2 bảo vệ Admin A (`"Hiện tại"`) và Admin B (`"Quản trị viên"`), khóa Listener B (`200`) chặn login (`401`) và mở khóa (`200`) cho phép login lại (`200`). Không phát sinh lỗi JS runtime hoặc Critical/High. |
| Trình duyệt E2E — `PB33-UI-01`, `PB33-UI-03`, `PB33-UI-05` (`http://localhost:5173`) | `PARTIAL PASS` | Toàn bộ hành vi UI, chặn 5/5 protected routes khi là Guest, cờ `HttpOnly` trên `Set-Cookie`, reload `/playlists` khôi phục phiên, chặn 3 route role cao với Listener, chặn `/admin` và cô lập Studio chỉ hiện track của chính Creator A, cùng gọi `GET /api/admin/users` (`403`), `GET /api/tracks/my-uploads` (`403`), `GET /api/playlists/1` (`404`) và logout (`204` + `/me` `401`) đều `PASS`. Riêng 3 bước con cần tiêm JS tùy biến (`localStorage.setItem` giả mạo, `fetch POST` bỏ CSRF, `fetch PATCH /api/tracks/2`) bị `BLOCKED` bởi chính sách quyền công cụ `chrome_devtools/evaluate_script` (hai nhánh API đã được kiểm chứng trong `auth-rbac-matrix.test.js`, xóa `localStorage` cũ đã kiểm tra tĩnh tại `AuthContext.jsx`). |

Phạm vi PB33 (`WBS 4.1`) đã có ma trận ca kiểm thử, bằng chứng API + trình duyệt, bug log/retest (`0` lỗi Critical) và sẵn sàng chuyển kiểm thử chéo / PO (Nguyễn Minh Tâm) nghiệm thu theo **PI12**; phần OTP và quy trình duyệt Creator giữ riêng ở thẻ **PB51**.

<a id="pb34-upload-player-qa-2026-12-26"></a>

## Kiểm thử Upload, Player và nội dung (PB34 / WBS 4.2 / PI12) ngày 26/12/2026

Run ID **PB34-QA-20261226-01**, Asia/Saigon. Nền checkout `main` `23ca32a` cùng working tree bổ sung [pb34-upload-player-content.test.js](../../backend/test/pb34-upload-player-content.test.js). Môi trường Windows/PowerShell, Node.js **24.14.1**, npm **11.11.0**, PostgreSQL **18.4** (cụm thử biệt lập locale `C`, SCRAM-SHA-256), Prisma **7.10.1**, Multer **2.5.0**, Sharp **0.35.5**, FFmpeg/ffprobe **9.1** (`Gyan.FFmpeg`), Vite **6.4.6** và Chrome DevTools. Toàn bộ cụm PostgreSQL tạm, tiến trình server E2E và thư mục media/fixture tạm đã dừng và dọn sạch sau khi chạy. [Kế hoạch và ma trận kiểm thử PB34](../plans/2026-12-26-pb34-upload-player-content-testing-pi12.md).

| Kiểm tra | Kết quả | Quan sát |
| --- | --- | --- |
| `backend`: `npm.cmd run prisma:generate`, `npm.cmd run lint` và `npm.cmd test` | `PASS` | ESLint thoát `0`; **`87/87` test `PASS`** (`0` fail, gồm 3 test mới trong `pb34-upload-player-content.test.js` và 84 test hồi quy hiện có). Phủ trọn bộ 12 ca API (`PB34-API-01`–`PB34-API-12`): chặn upload `Pending`/`Rejected` Creator (`403`), MP3 `> 30 MiB` (`413`), sai đuôi `.wav` (`400`), rollback upload/`PATCH` cover không để rác file, lưu đúng plain text LRC `[MM:SS]` & show notes, 2 `PATCH` cover đồng thời tuần tự (`200/200`), giữ phiên & media qua restart (`TC-21`), stream `GET /audio` đang mở hoàn tất 100% byte sau `DELETE` trong khi request mới nhận `404 TRACK_NOT_AVAILABLE` (`TC-17`), cooldown lượt nghe Guest/User 30 phút (`TC-10`) và `503` khi mất file/DB. Sau dọn fixture, số hàng `pgmigrations/users/otp_challenges/auth_sessions/creator_applications/genres/tracks/playlists/playlist_tracks/listen_cooldowns` là `2/0/0/0/0/0/0/0/0/0`. |
| `frontend`: `npm.cmd run build` | `PASS` | Vite 6.4.6 build production thành công (`1.638 modules`, `8.39s`). |
| Trình duyệt E2E — `PB34-UI-01`, `PB34-UI-02`, `PB34-UI-03`, `PB34-UI-05`, `PB34-UI-06` (`http://localhost:5173`) | `PASS` | Stream audio `GET /api/tracks/1/audio [206]` (`bytes=0-`), click lời đồng bộ `[00:12]` gọi `POST /api/tracks/1/play [200]` tăng `10 → 11` (kèm cookie `soundwave_guest`) và phát lại trong 30 phút trả `counted: false`; Pause/Resume/Mute/Volume/Next/Prev/`LyricsModal` và giữ Player qua `/track/1 → /search → /` đạt; lời tĩnh, lời rỗng, show notes bấm mốc `[00:10]`, `-15s`/`+15s`, tốc độ `1x → 1.5x → 1x` và Podcast `LyricsModal` đạt; chặn `/creator/upload` cho Guest/Listener/Pending Creator đạt; `SCR09` cô lập đúng sở hữu Creator A, sửa metadata/lyrics (`PATCH /api/tracks/34` `200`, xác minh trên `/track/34`), xóa mềm (`DELETE /api/tracks/34` `204` -> `"Đã bị gỡ"` -> ẩn sau reload), và `/track/34` (`404` UI) + `/api/tracks/34/audio` (`404 TRACK_NOT_AVAILABLE`) đạt. Không có lỗi Critical/High hay JS uncaught exception (ghi nhận `BUG-UI-01` mức Low khi chuyển bài lúc đang mở `SCR04`). |
| Trình duyệt E2E & Vite proxy — `PB34-UI-04` (`SCR08` Upload) | `PARTIAL PASS` | Trên Chrome xác minh tải thể loại, `default-cover.png` (`200`), lỗi thiếu audio/tiêu đề, lỗi thẻ HTML `<script>`, chuyển đổi Music ↔ Podcast và bấm `Enter` thêm dòng mốc thời gian. Bước chọn file qua MCP `chrome_devtools/upload_file` bị chặn bởi cấu hình workspace root của công cụ trên Windows (`OBS-04`); luồng multipart thật qua chính Vite proxy `http://localhost:5173/api/tracks` đã kiểm chứng `invalid-audio.txt` (`400`), `oversized-cover.png` (`413`), `oversized-audio.mp3` (`413`), upload thật `PB34 UI Uploaded Music` (`201`, `id=34`, `12s`, cover mới) và `PB34 UI Uploaded Podcast` (`201`, `id=35`, `12s`, cover mặc định) với FFmpeg/ffprobe 9.1, sau đó đối chiếu hiển thị trên `SCR09`/`SCR04`. |

Phạm vi PB34 (`WBS 4.2`) đã có ma trận kiểm thử API + UI, bằng chứng, bug log/retest (`0` lỗi Critical/High) và sẵn sàng kiểm thử chéo / PO (Nguyễn Minh Tâm) xác nhận nghiệm thu theo **PI12**.
