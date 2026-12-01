# Tổ chức backend theo Modular Monolith bằng module Auth

## Mục tiêu và phạm vi

Chuyển API-01/30/31 đang chạy sang Auth với ba tầng `http`, `application`, `infrastructure` và điểm vào `index.js`. Giữ hợp đồng HTTP, dữ liệu và thứ tự khóa đã chốt. Xác định ranh giới Auth, Creator, Tracks và Playlists trong kiến trúc đích. [Thiết kế](../architecture/overview.md), [giao dịch](../architecture/data-model.md#business-transactions), [nghiệm thu](../testing/acceptance.md#tc-01).

## Tiến độ và mốc kiểm tra

- [x] Đọc hợp đồng và mã nguồn. Chạy bộ test trước refactor trên PostgreSQL 18.4 thử riêng. Kết quả 16 qua, 0 lỗi.
- [x] Tách HTTP, Service, repository và adapter. `app.js` lắp Auth qua `index.js`.
- [x] Kiểm tra tự động ranh giới import và phụ thuộc vòng. Chạy lại tích hợp, lint và kiểm tra diff.
- [x] Ghi quyết định, sở hữu dữ liệu, hiện trạng và bằng chứng thực tế.

## Quyết định và kiểm chứng

Người dùng xác nhận thực hiện kế hoạch đã trình bày trong phiên ngày 01/12/2026. Dùng lại môi trường, migration, Resend giả lập và kỳ vọng TC-01/02 từ [lần triển khai Auth](../project/status.md#listener-registration-2026-12-01). Dùng DB thử trống riêng cho hai lần chạy trước và sau.

## Kết quả

Sau khi chuyển module, 16 test hồi quy và 4 test ranh giới module đều qua. ESLint thoát 0. Hai DB nhận hai migration có sẵn. Đã dừng tiến trình PostgreSQL và dọn cụm thử. [DEC-023](../decisions/open-decisions.md#dec-023), [bằng chứng](../project/status.md#modular-monolith-auth-2026-12-01).
