# Kế hoạch và báo cáo kiểm thử xác thực, phân quyền (PB33 / WBS 4.1 / PI12)

## Mục tiêu và phạm vi

Thiết kế ma trận ca kiểm thử, bổ sung kiểm thử tự động ma trận phân quyền xuyên module và thực hiện kiểm thử xác thực, quản lý phiên JWT qua cookie kết hợp phiên PostgreSQL, bảo vệ `Origin`/`CSRF`, đổi mật khẩu và phân quyền/quyền sở hữu cho bốn vai trò `Guest`, `Listener`, `Creator`, `Admin` trên cả API backend và giao diện frontend theo thẻ Trello **PB33** (`WBS 4.1`) và quy trình nghiệm thu **PI12**.

- **Phạm vi bao gồm (`UC01`, `UC02`, `UC10`, `UC12`)**:
  - `POST /api/auth/login` (`API-02`), `GET /api/auth/me` (`API-04`), `GET /api/auth/csrf` (`API-39`), `POST /api/auth/logout` (`API-03`).
  - `POST /api/auth/change-password` (`API-34`), `PATCH /api/admin/users/:id/status` (`API-23`), `GET /api/admin/users` (`API-22`).
  - Ma trận phân quyền và quyền sở hữu trên toàn bộ 40 route đã triển khai (Auth, Creator, Tracks, Playlists, Admin, Avatar `API-40`) và giao diện SPA (`SCR01`, `SCR05`, `SCR07`, `SCR08`, `SCR09`, `SCR10`, `SCR12`, `ProtectedRoute`, `AuthContext`).
- **Ngoài phạm vi PB33**: Kiểm thử chi tiết OTP đăng ký/reset và quy trình nộp/duyệt hồ sơ Creator thuộc thẻ **PB51** (`WBS 4.1`); kiểm thử hiệu năng (`DEC-015`) và bộ dữ liệu demo chính thức (`DEC-020`).
- **Tài liệu và quyết định tham chiếu**: [BR-001](../requirements/business-rules.md#br-001), [BR-003](../requirements/business-rules.md#br-003), [BR-007](../requirements/business-rules.md#br-007), [danh mục API](../api/README.md), [DEC-006](../decisions/open-decisions.md#dec-006), [DEC-017](../decisions/open-decisions.md#dec-017), [DEC-018](../decisions/open-decisions.md#dec-018), [DEC-022](../decisions/open-decisions.md#dec-022), [DEC-026](../decisions/open-decisions.md#dec-026), [TC-03/05/11/14/15](../testing/acceptance.md#tc-03).

## Tiến độ

- [x] Rà soát hợp đồng HTTP/RBAC, chuỗi middleware của 40 route backend (`auth`, `creator`, `tracks`, `playlists`) và luồng bảo vệ route/phiên ở frontend (`AuthContext.jsx`, `ProtectedRoute.jsx`, `Sidebar.jsx`, `Header.jsx`, `SCR07`, `SCR09`, `SCR10`, `SCR12`).
- [x] Thiết kế ma trận ca kiểm thử PB33 phủ đủ 4 nhóm nghiệp vụ trên cả API (`PB33-API-01`–`PB33-API-12`) và giao diện (`PB33-UI-01`–`PB33-UI-06`).
- [x] Bổ sung suite kiểm thử tích hợp ma trận phân quyền & quyền sở hữu xuyên module tại [auth-rbac-matrix.test.js](../../backend/test/auth-rbac-matrix.test.js).
- [x] Chạy toàn bộ kiểm thử tự động backend (`npm.cmd test`), `npm.cmd run lint`, `npm.cmd run prisma:generate` trên cụm PostgreSQL 18.4 thử riêng biệt lập và `npm.cmd run build` tại `frontend/`.
- [x] Khởi chạy môi trường E2E biệt lập (PostgreSQL 18.4 tạm + Backend `127.0.0.1:3000` + Vite `http://localhost:5173`) và thực thi kiểm thử giao diện `PB33-UI-01`–`PB33-UI-06` trên Chrome (`isolatedContext=pb33-e2e`).
- [x] Tổng hợp bằng chứng, ghi nhận phát hiện/lỗi, kết quả kiểm thử lại và đối chiếu tiêu chí nghiệm thu **PI12**.

## Thông tin đợt chạy kiểm thử

```text
Run ID: PB33-QA-20261221-01
Ngày giờ và múi giờ: 21/12/2026 (Asia/Saigon)
Revision ứng dụng: 877a9e6 + working tree bổ sung backend/test/auth-rbac-matrix.test.js
Môi trường: Windows/PowerShell, Node.js 24.14.1, npm 11.11.0, PostgreSQL 18.4 (locale C, SCRAM-SHA-256), Prisma 7.10.1, Vite 6.4.6, Chrome DevTools (isolatedContext=pb33-e2e)
Dữ liệu thử:
- Backend integration: cụm PostgreSQL 18.4 tạm cổng 55441 (DB soundwave_test_pb33), chạy 2 migration hiện có, dọn sạch toàn bộ fixture sau chạy (0 hàng nghiệp vụ còn lại) và xóa cụm tạm.
- Frontend/Backend E2E: cụm PostgreSQL 18.4 tạm cổng 55442 (DB soundwave_e2e_pb33), 8 tài khoản thử nghiệm (Admin A/B, Creator A/B đã duyệt, Listener A/B, Unverified, Banned), 1 thể loại, 2 track (Creator A & B), 1 playlist (Listener A); đã tắt server và dọn sạch DB/media tạm sau kiểm thử.
```

## Ma trận ca kiểm thử và kết quả thực tế

### Phần 1 — Kiểm thử Backend API tích hợp (`84/84` test `PASS`, ESLint `PASS`)

Lệnh thực chạy tại `backend/`: `npm.cmd run prisma:generate`, `npm.cmd run lint`, `npm.cmd test` (chạy tuần tự `--test-concurrency=1`, gồm 81 test hồi quy hiện có và 3 test mới trong [auth-rbac-matrix.test.js](../../backend/test/auth-rbac-matrix.test.js)).

| Mã TC | Nhóm AC PB33 | Kịch bản kiểm thử | Expected theo hợp đồng | Actual quan sát | Kết quả | Nguồn bằng chứng |
| --- | --- | --- | --- | --- | --- | --- |
| `PB33-API-01` | AC1 | `POST /api/auth/login` hợp lệ (gồm mật khẩu có khoảng trắng) và `GET /api/auth/me` qua các vai trò `listener`, `creator`, `admin` | `200 OK`, cấp cookie `soundwave_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, không `Domain`, tắt `Secure` trên HTTP local), không trả JWT trong JSON; `/me` trả đúng cấu trúc user & role từ DB | Khớp hoàn toàn; hai lần đăng nhập tạo hai phiên độc lập trong `auth_sessions` | `PASS` | `session.test.js`, `auth-rbac-matrix.test.js` |
| `PB33-API-02` | AC1 | `POST /api/auth/login` thất bại: sai mật khẩu, email không tồn tại, tài khoản chưa xác minh, tài khoản bị khóa | Cả 4 nhánh trả cùng `401 UNAUTHENTICATED`, cùng thông báo lỗi chung, kèm `WWW-Authenticate: SoundwaveSession realm="Soundwave"` và `Cache-Control: no-store` | Cả 4 nhánh trả cùng `401`, cùng `error.message` và đủ 2 header bắt buộc | `PASS` | `session.test.js`, `auth-rbac-matrix.test.js` |
| `PB33-API-03` | AC2 | `GET /api/auth/csrf` hợp lệ và phiên thiếu / hết hạn / bị thu hồi / JWT sai chữ ký, thuật toán hoặc claim | Phiên hợp lệ trả `200`, `data.csrfToken` base64url 32 byte ổn định với `no-store`; phiên không hợp lệ trả `401` + challenge + `no-store` | Khớp hoàn toàn | `PASS` | `session.test.js` |
| `PB33-API-04` | AC2 | Request ghi thiếu/sai/`null` `Origin`; request ghi có phiên hợp lệ nhưng thiếu/sai `X-CSRF-Token` hoặc dùng CSRF của phiên/user khác | Kiểm tra `Origin` trước `Content-Type` và `Session`; sai `Origin` hoặc sai/thiếu/lệch phiên `X-CSRF-Token` trả `403 FORBIDDEN` | Khớp hoàn toàn trên đủ 16 route ghi được kiểm tra và cả 2 nhánh lệch CSRF chéo phiên/chéo user | `PASS` | `session.test.js`, `rbac-middleware.test.js`, `auth-rbac-matrix.test.js` |
| `PB33-API-05` | AC2 | `POST /api/auth/logout` không body, không `Content-Type` khi có 2 phiên độc lập; logout lặp; giữ phiên qua restart và đổi khóa JWT | Logout phiên 1 trả `204` xóa cookie và chỉ thu hồi phiên 1 (`401`); phiên 2 và phiên của user khác vẫn `200`; logout lặp trả `401`; mất DB trả `503` | Khớp hoàn toàn | `PASS` | `session.test.js`, `auth-rbac-matrix.test.js` |
| `PB33-API-06` | AC3 | Quyền `Guest` trên kho công khai và toàn bộ route yêu cầu đăng nhập | Đọc công khai (`API-05/06/07/13`) trả `200`; toàn bộ 9 route đọc bảo vệ và 16 route ghi bảo vệ (khi có `Origin` hợp lệ) trả `401` + challenge + `no-store` | Khớp hoàn toàn 100% route | `PASS` | `auth-rbac-matrix.test.js` |
| `PB33-API-07` | AC3 | Ma trận RBAC `Listener`, `Creator`, `Admin` trên toàn bộ route thật | `Listener` bị `403` trên route Creator & Admin; `Creator` bị `403` trên `POST /api/creator-applications` & `/api/admin/*`; `Admin` được `/api/admin/*` + quản lý track và bị `403` trên `POST /api/creator-applications` & `PATCH /api/creator/channel` | Khớp hoàn toàn | `PASS` | `auth-rbac-matrix.test.js`, `rbac-middleware.test.js` |
| `PB33-API-08` | AC3 | Quyền sở hữu tài nguyên (`BR-007`): Playlist, Track và Avatar (`API-40`) | `Listener B` và `Admin A` gọi đủ 6 thao tác trên playlist của `Listener A` đều nhận `404` (dữ liệu nguyên vẹn); `Creator B` sửa/gỡ track của `Creator A` nhận `404`; `Admin` sửa track không đổi được `creatorId` (`400` nếu gửi `creatorId`); `API-40` chỉ áp dụng cho user phiên (`400` nếu gửi `userId`) | Khớp hoàn toàn; dữ liệu DB của chủ sở hữu giữ nguyên | `PASS` | `auth-rbac-matrix.test.js`, `playlists-crud.test.js`, `playlists-tracks-order.test.js`, `tracks-media.test.js`, `avatar.test.js` |
| `PB33-API-09` | AC3 | Quyền lấy từ DB, chống giả mạo role phía client & cập nhật role trực tiếp | Ký JWT HS256 hợp lệ cho `Listener A` nhưng nhồi thêm claim `role: "admin"`, `isAdmin: true` cùng header `X-User-Role: admin` vẫn trả `role: "listener"` tại `/me` và `403` tại `/api/admin/users`; nâng `users.role` thành `creator` rồi hạ về `listener` trong DB có hiệu lực ngay trên phiên cũ | Khớp hoàn toàn | `PASS` | `auth-rbac-matrix.test.js`, `rbac-middleware.test.js`, `session.test.js` |
| `PB33-API-10` | AC4 | `POST /api/auth/change-password` (`API-34`): sai mật khẩu hiện tại và đổi thành công khi có nhiều phiên | Sai mật khẩu hiện tại trả `400`; thành công trả `204`, xóa cookie và thu hồi toàn bộ phiên đang mở (`401` trên cả phiên 2 và phiên 3); mật khẩu cũ login `401`, mật khẩu mới login `200` | Khớp hoàn toàn | `PASS` | `password-reset.test.js`, `auth-rbac-matrix.test.js` |
| `PB33-API-11` | AC4 | `PATCH /api/admin/users/:id/status` (`API-23`): khóa và mở khóa user đang có nhiều phiên | Khóa trả `200` (`deletedAt != null`), thu hồi toàn bộ phiên đang mở (`401`), chặn login (`401`), ẩn track Creator; mở khóa trả `200` (`deletedAt: null`), phiên cũ vẫn `401`, đăng nhập mới `200` | Khớp hoàn toàn | `PASS` | `admin-users.test.js`, `auth-rbac-matrix.test.js`, `tracks-discovery.test.js` |
| `PB33-API-12` | AC4 | Bảo vệ tài khoản Admin trên `API-23` | Admin tự khóa/mở khóa chính mình trả `403 FORBIDDEN`; Admin A khóa/mở khóa Admin B trả `403 FORBIDDEN`; Listener/Creator gọi `API-22/23` trả `403` | Khớp hoàn toàn | `PASS` | `admin-users.test.js`, `auth-rbac-matrix.test.js` |

### Phần 2 — Kiểm thử giao diện E2E trên trình duyệt (`http://localhost:5173`)

Production build `frontend`: `npm.cmd run build` — `PASS` (`1.635 modules`, `7.71s`).

| Mã TC | Nhóm AC PB33 | Kịch bản kiểm thử trên trình duyệt | Expected | Actual quan sát | Kết quả |
| --- | --- | --- | --- | --- | --- |
| `PB33-UI-01` | AC3 | Guest truy cập `/`, thử giả mạo `localStorage`, điều hướng trực tiếp 5 protected routes (`/playlists`, `/profile`, `/creator/upload`, `/creator/studio`, `/admin`) | Header hiển thị `Đăng nhập`/`Đăng ký`, ẩn menu Creator/Admin; 5/5 protected routes chuyển về `/` và mở modal Đăng nhập; không tin `localStorage` | Guest UI và 5/5 route redirect + mở modal Đăng nhập đúng (`GET /api/auth/me` `401`). Riêng bước con tiêm JS `localStorage.setItem` bị chặn bởi quyền MCP `chrome_devtools/evaluate_script` (đã đối chiếu tĩnh `AuthContext.jsx` xóa các key cũ ngay khi mount và chỉ khôi phục phiên từ `/api/auth/me`) | `PARTIAL PASS` *(bước tiêm JS `BLOCKED` bởi quyền công cụ)* |
| `PB33-UI-02` | AC1 | Modal Đăng nhập (`SCR07`): sai mật khẩu, email không tồn tại, tài khoản chưa xác minh, tài khoản bị khóa | Cả 4 trường hợp nhận `401` và hiển thị cùng thông báo lỗi chung | Cả 4 nhánh trả HTTP `401`, cùng alert `"Email hoặc mật khẩu không hợp lệ."` | `PASS` |
| `PB33-UI-03` | AC1, AC2, AC3 | Listener A đăng nhập, kiểm tra `HttpOnly`, reload tại `/playlists`, chặn `/creator/upload`, `/creator/studio`, `/admin`, gọi `/api/admin/users` & `/api/tracks/my-uploads`, kiểm tra thiếu CSRF, đăng xuất | Cookie có cờ `HttpOnly`; reload giữ phiên; 3 route role cao redirect về `/`; API Creator/Admin trả `403`; thiếu CSRF `403`; logout `204` và `/me` trả `401` | Login `200`, `Set-Cookie` có `HttpOnly; SameSite=Lax; Path=/`; reload `/playlists` khôi phục phiên (`200`); redirect 3 route role cao về `/`; `GET /api/admin/users` & `GET /api/tracks/my-uploads` trả `403`; logout trả `204` xóa cookie, `/me` trả `401`. Riêng bước con `fetch POST /api/playlists` bỏ CSRF bị chặn bởi quyền `evaluate_script` (đã kiểm chứng trên HTTP ở `PB33-API-04`) | `PARTIAL PASS` *(bước tiêm `fetch POST` `BLOCKED` bởi quyền công cụ)* |
| `PB33-UI-04` | AC4 | Đổi mật khẩu trên `SCR12`: sai mật khẩu hiện tại, đổi đúng mật khẩu, đăng nhập lại bằng mật khẩu cũ và mới | Sai mật khẩu trả `400` giữ phiên; đúng mật khẩu trả `204` thu hồi phiên & mở modal Đăng nhập; mật khẩu cũ `401`, mật khẩu mới `200` | Sai mật khẩu trả `400` (`"Mật khẩu hiện tại không chính xác."`) giữ phiên; đúng mật khẩu trả `204`, `/me` trả `401`, mở modal Đăng nhập; mật khẩu cũ `401`, mật khẩu mới `200` | `PASS` |
| `PB33-UI-05` | AC3 | Creator A xem `/creator/studio`, chặn `/admin`, kiểm tra sở hữu playlist Listener A (`id=1`) & track Creator B (`id=2`) | Studio chỉ hiện track của Creator A; `/admin` redirect về `/`; đọc playlist Listener A & sửa track Creator B trả `404` | Studio (`GET /api/tracks/my-uploads` `200`) chỉ hiển thị `PB33 Track Của Creator A` (`1/1`), không thấy track của Creator B; `/admin` redirect về `/`; `GET /api/playlists/1` trả `404`. Riêng bước con `fetch PATCH /api/tracks/2` bị chặn bởi quyền `evaluate_script` (đã kiểm chứng trên HTTP ở `PB33-API-08`) | `PARTIAL PASS` *(bước tiêm `fetch PATCH` `BLOCKED` bởi quyền công cụ)* |
| `PB33-UI-06` | AC3, AC4 | Admin A kiểm tra menu, quyền sở hữu `/playlists`, bảo vệ Admin trên `SCR10` Tab 2, khóa và mở khóa Listener B | Admin có đủ menu, không thấy/đọc được playlist Listener A (`404`); Admin A hiển thị `"Hiện tại"`, Admin B hiển thị `"Quản trị viên"`, không có nút khóa; khóa Listener B chặn login (`401`); mở khóa cho phép login lại (`200`) | Khớp 100%: `/playlists` trống, `GET /api/playlists/1` trả `404`; Tab 2 hiển thị `"Hiện tại"` (Admin A) và `"Quản trị viên"` (Admin B); khóa `#6 Listener B` (`200`) -> trạng thái `"Đã bị khóa"`, login `401`; mở khóa (`200`) -> trạng thái `"Bình thường"`, login `200` | `PASS` |

## Ghi nhận phát hiện, lỗi và kiểm thử lại

- **Lỗi Critical / High của ứng dụng**: **0** lỗi. Không phát sinh lỗi JS runtime hoặc uncaught exception trong quá trình kiểm thử trình duyệt.
- **Lỗi kịch bản test & kết quả Retest**:
  - `BUG-TEST-01` *(đã sửa và retest PASS)*: Lần chạy đầu của suite mới `auth-rbac-matrix.test.js` (`83/84` PASS, `1` fail tại dòng 595) gửi sai body `API-23` là `{ status: 'banned' }` thay vì hợp đồng `{ action: 'ban' | 'unban' }`, dẫn tới phản hồi `400 VALIDATION_ERROR` thay vì `403 FORBIDDEN` ở nhánh bảo vệ Admin. Đã chỉnh payload theo đúng [auth.dto.js](../../backend/src/modules/auth/http/auth.dto.js) và chạy lại toàn bộ suite đạt **`84/84` PASS** (`0` fail), ESLint `PASS`, DB sạch sau dọn (`2/0/0/0/0/0/0/0/0/0`).
- **Ghi nhận cải thiện nhỏ (Low / Non-blocking)**:
  - `OBS-01`: DevTools ghi nhận cảnh báo nhẹ `[issue] A form field element should have an id or name attribute` trên một vài input form (không ảnh hưởng chức năng xác thực/phân quyền).
  - `OBS-02`: [ProtectedRoute.jsx](../../frontend/src/router/ProtectedRoute.jsx) chuyển hướng về `/` khi vai trò không đủ quyền (đúng bảo vệ route), nhưng hiện chưa hiển thị toast thông báo như chú thích đầu file.
  - `OBS-03`: 3 bước con cần tiêm JS tùy biến trên trình duyệt (`PB33-UI-01`, `PB33-UI-03`, `PB33-UI-05`) bị chặn do chính sách quyền công cụ `chrome_devtools/evaluate_script` trên máy kiểm thử; hai nhánh API tương ứng đã được chứng minh tự động trong `auth-rbac-matrix.test.js`, còn việc xóa khóa `localStorage` cũ được kiểm tra tĩnh tại [AuthContext.jsx](../../frontend/src/contexts/AuthContext.jsx#L97-L99).

## Đối chiếu Acceptance Criteria PB33 và Review PI12

- **AC1 (`login` 4 nhánh lỗi + hợp lệ, cookie phiên, `/me`)**: Đạt (`PB33-API-01/02`, `PB33-UI-02/03`).
- **AC2 (`/csrf`, `/logout`, 401 phiên lỗi, 403 Origin/CSRF, logout chỉ thu hồi phiên hiện tại)**: Đạt (`PB33-API-03/04/05`, `PB33-UI-03`).
- **AC3 (Quyền truy cập & sở hữu Guest/Listener/Creator/Admin trên API và UI; quyền lấy từ DB, không tin client)**: Đạt ở lớp API (`PB33-API-06/07/08/09`) và lớp điều hướng/hiển thị UI (`PB33-UI-01/03/05/06`), có ghi rõ giới hạn `evaluate_script` ở 3 bước tiêm JS trình duyệt.
- **AC4 (`change-password`, `PATCH /api/admin/users/:id/status`, thu hồi mọi phiên, mở khóa đăng nhập lại, bảo vệ Admin)**: Đạt (`PB33-API-10/11/12`, `PB33-UI-04/06`).
- **AC5 (Expected/Actual, bằng chứng, bug log, retest, 0 lỗi Critical, nghiệm thu theo PI12)**: Đã lập đầy đủ trong báo cáo này và đồng bộ vào [hiện trạng](../project/status.md#pb33-auth-rbac-qa-2026-12-21). Chưa tự chuyển thẻ Trello sang `Done` — chờ kiểm thử chéo giữa các thành viên và **Nguyễn Minh Tâm (PO)** xác nhận nghiệm thu nghiệp vụ theo **PI12**.
