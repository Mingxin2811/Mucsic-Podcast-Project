Dùng Codex Slides để thiết kế bài thuyết trình bảo vệ cuối kỳ môn Quản lý dự án phần mềm tại PTIT, đề tài “Xây dựng website nghe nhạc và podcast trực tuyến – Soundwave”. Tạo đúng 14 slide tiếng Việt, tỷ lệ 16:9, chất lượng 2K. Đối tượng là giảng viên và sinh viên. Dành khoảng 7 phút trình bày 13 slide đầu, sau đó 10 phút demo trực tiếp.

## Quy trình và tài liệu

Mở Codex Slides trong trình duyệt tích hợp của Codex và giữ cửa sổ hiển thị. Chọn quy trình chuyển tài liệu thành slide phù hợp trong danh sách Scenarios. Tạo dự án “Soundwave • Bảo vệ cuối kỳ QLDAPM”. Tìm các tệp sau từ thư mục gốc Music-Podcast-Project và gán đúng vai trò.

- Nguồn nội dung chính là document/Bao_cao_QLDAPM_cuoi_ki.pdf. Dùng số trang của bản PDF này để ghi nguồn trong ghi chú thuyết trình.
- Dùng document/Bao_cao_cuoi_ky_QLDAPM.docx để đối chiếu bảng, tên thành viên và số liệu. Đây là cùng một báo cáo. Khi nói về kết quả thực tế, ưu tiên mục 9.1.
- Dùng docs/Soundwave_Kich_ban_demo_10_phut.md cho luồng trình diễn và ghi chú của slide cuối.
- Dùng docs/plans/qa-23ca32a/desktop.png làm tham chiếu màu sắc và bố cục sản phẩm. Ảnh chứa dữ liệu thử QA. Không dùng nội dung trong ảnh làm số liệu nghiệm thu.

Chỉ dùng các nguồn trên. Nếu thiếu tệp chính, báo rõ tệp cần bổ sung. Không lấy dữ liệu ngoài, tự tạo ảnh chụp ứng dụng hay dựng số liệu còn thiếu. Giữ nguyên các tệp gốc.

Trình bày dàn ý 14 slide và hai phương án thiết kế phù hợp để tôi duyệt trước khi dựng toàn bộ. Đề xuất phương án dưới đây làm mặc định. Không hỏi lại thông tin đã có trong prompt.

## Câu chuyện và phong cách

Dẫn dắt bằng câu hỏi “Với 3 thành viên và 10 tuần, nhóm đã chọn làm gì và kiểm chứng kết quả ra sao?”. Dành phần lớn thời lượng cho các quyết định quản lý dự án. Dùng sản phẩm để minh họa những quyết định đó. Viết tự nhiên, có chủ ngữ, tránh khẩu hiệu và những lời tự đánh giá thiếu căn cứ.

Lấy cảm hứng từ giao diện Soundwave. Dùng nền than #101319, chữ trắng ngà #F5F7FA và điểm nhấn xanh #2FD17B ở bìa, trang kết quả và demo. Với slide nhiều dữ liệu, dùng nền sáng, chữ xanh đen và xanh đậm #086B50. Dùng đường sóng âm mảnh làm chi tiết nhận diện, giới hạn ở bìa và slide cuối. Ưu tiên Be Vietnam Pro hoặc Arial hỗ trợ đầy đủ dấu tiếng Việt.

Mỗi slide có một thông điệp, một hình minh họa hoặc biểu đồ chính. Tiêu đề khoảng 32–40 pt, nội dung từ 20 pt, nhãn biểu đồ từ 16 pt. Giới hạn khoảng 40 từ trên màn hình, ngoại trừ bìa và nhãn dữ liệu. Ghi trực tiếp số liệu và đơn vị trên biểu đồ. Tránh bảng dày chữ, ảnh minh họa chung chung, biểu đồ 3D và bố cục lặp lại nhiều ô. Mọi lời dẫn dài đặt trong Speaker Notes.

## Nội dung 14 slide

01. Soundwave
Bìa tối, tên sản phẩm lớn, tên đề tài, môn học, PTIT và GVHD ThS. Lý Tuấn Anh. Ghi đúng Nguyễn Minh Tâm – N23DCCN053, Nguyễn Văn Quyến – N23DCCN049, Nguyễn Nhựt Quỳnh – N23DCCN050. Không tự thêm ngày bảo vệ. Nguồn trang 1.

02. Ba thành viên, mười tuần và một sản phẩm có thể chạy thử
Minh họa nhu cầu nghe nhạc, nghe podcast và xuất bản nội dung trên cùng website. Nêu mục tiêu chạy local, hoàn thành nhóm chức năng bắt buộc, không có lỗi nghiêm trọng và phản hồi API nội bộ dưới 500 ms. Gắn nhãn “Mục tiêu” cho các tiêu chí. Nguồn trang 8–9.

03. Nhóm ưu tiên 9 trong 12 Use Case
Dùng thanh ngang chia 9 Must-Have và 3 Should-Have theo mục 3.2. Nêu các luồng chính của Guest, Listener, Creator và Admin. Nhóm bổ sung gồm khám phá và xếp hạng, tìm kiếm và lọc, điều khiển phát nâng cao. VIP, ứng dụng di động riêng và AI chuyển giọng nói thành văn bản nằm ngoài phạm vi. Nguồn trang 12–13.

04. Ai chịu trách nhiệm ở từng khâu?
Dùng ma trận RACI rút gọn, lấy chính xác các dòng lập kế hoạch, cơ sở dữ liệu, giao diện và kiểm thử từ Bảng 2.1. Làm nổi bật trách nhiệm của Tâm về điều phối, Quyến về backend và dữ liệu, Quỳnh về frontend và trình phát. Giải thích R, A, C, I trong ghi chú. Nguồn trang 7, 10–11.

05. Từ phạm vi đến năm nhóm công việc
Vẽ cây WBS hai tầng gồm khởi tạo và lập kế hoạch, thiết kế, phát triển, kiểm thử, đóng gói và bàn giao. Mỗi nhánh có một đầu ra cụ thể như SRS, ERD, ứng dụng, bộ kiểm thử, gói bàn giao. Nguồn trang 14–15.

06. Ba Sprint và bốn mốc bàn giao dự kiến
Vẽ Gantt gọn với trục tuần 1–10. Tuần 1–2 khởi tạo và thiết kế, Sprint 1 tuần 3–5 tập trung đăng nhập, upload và phát nhạc, Sprint 2 tuần 6–8 mở rộng tìm kiếm, playlist, podcast và quản trị, Sprint 3 tuần 9–10 kiểm thử và đóng gói. Đặt mốc cuối tuần 2, 5, 8, 10. Ghi rõ đây là kế hoạch. Nguồn trang 10, 16–17.

07. Phát triển chiếm 55% trong dự toán 300 giờ công
Dùng bốn thanh ngang theo Bảng 5.1. Khởi tạo và thiết kế 45 giờ (15%), phát triển 165 giờ (55%), kiểm thử 60 giờ (20%), đóng gói 30 giờ (10%). Tách chi phí nhân công quy đổi 300 × 50.000 = 15.000.000 đồng khỏi chi phí hạ tầng 0 đồng. Không coi 300 giờ là thời gian thực tế đã chấm công. Nguồn trang 18.

08. Nhóm theo dõi công việc và phối hợp ra sao?
Vẽ luồng Kanban “Backlog → To Do → In Progress → QA → Done”. Minh họa một công việc từ khi giao đến khi kiểm thử chéo, liên hệ Pull Request và Sprint Review. Có thể trích Hình 8.1 nếu đủ rõ. Không bịa số thẻ, số commit hay tỷ lệ hoàn thành. Nguồn trang 10, 19 và 22.

09. Rủi ro lớn nhất là chậm tiến độ
Vẽ ma trận xác suất × tác động 3 × 3. R01 trùng lịch thi (3 × 3 = 9), R02 tệp âm thanh lớn (2 × 3 = 6), R03 xung đột Git (2 × 2 = 4), R04 quyền sử dụng media (1 × 2 = 2). Nêu cách ứng phó tương ứng bằng vài từ. Với R02, dùng giới hạn tệp và HTTP Range. Không khẳng định hệ thống tự nén mọi MP3 về 128 kbps. Nguồn trang 21.

10. Một yêu cầu phát nhạc đi qua hệ thống thế nào?
Dùng sơ đồ người nghe → giao diện React/Vite → Nginx chuyển tiếp API trong Docker → Node.js/Express. Từ backend tách hai nhánh PostgreSQL 18 với 9 bảng nghiệp vụ và kho tệp âm thanh. Minh họa thao tác tua bằng HTTP Range. Đưa Prisma, FFmpeg, xác thực cookie HttpOnly và CSRF vào ghi chú. Nguồn trang 9, 14, 23 và 25.

11. Khi nào một chức năng được coi là hoàn thành?
Minh họa chuỗi tiêu chí DoD gồm chạy ổn định, kiểm thử chéo, xử lý lỗi nghiêm trọng và duyệt mã. Dùng 5 ca trọng tâm TC01–TC05 làm ví dụ, gồm đăng nhập, phát và tua, upload, playlist, xóa mềm. Đưa điều kiện và giới hạn kiểm thử vào ghi chú. Nguồn trang 19–20.

12. Kết quả kiểm thử cho thấy điều gì?
Đặt hai con số lớn cạnh nhau. “84/84 bài kiểm thử backend đạt” ngày 25/12/2026, phiên bản 23ca32a. “30/30 tệp trả đúng dải byte HTTP 206” ngày 26/12/2026, gồm 20 bài hát và 10 podcast trên Docker. Ghi rõ phạm vi từng phép thử. Không suy ra cả 12 Use Case đã được nghiệm thu hoặc toàn bộ hệ thống đạt 100%. Nguồn trang 23, mục 9.1.

13. Việc còn lại trước nghiệm thu và bài học
Đối chiếu mục tiêu Top 10 với giao diện đang hiển thị 8 mục. Nêu ba việc cần kiểm tra lại gồm đếm lượt nghe khi tua, giao diện di động và OTP Gmail thật. Kết bằng hai bài học cụ thể về chuẩn bị dữ liệu mẫu sớm và thống nhất tài liệu API từ đầu Sprint. Nguồn trang 23.

14. DEMO TRỰC TIẾP | Một tập podcast đi qua ba vai trò
Đây là slide cuối cùng. Dùng nền tối và ba điểm nối như một thanh phát. “Listener lưu playlist → Creator đăng podcast → Admin kiểm duyệt”. Dòng phụ “Người nghe còn tìm thấy tập vừa gỡ không?”. Đưa hướng dẫn thao tác vào ghi chú. Không thêm trang cảm ơn, phụ lục hay Q&A sau slide này.

## Lời dẫn và chuyển sang demo

Viết Speaker Notes tiếng Việt cho từng slide. Với slide 1–13, mỗi trang có 2–4 câu tự nhiên, câu chuyển ý, thời lượng gợi ý và nguồn theo số trang PDF. Dùng giọng “nhóm em” khi trình bày trước thầy. Phân biệt mục tiêu, kết quả đo và việc còn tồn đọng.

Mở ghi chú slide 14 bằng câu “Bây giờ nhóm em sẽ đăng một tập podcast thử, mở nó từ tài khoản người nghe, rồi kiểm tra điều gì thay đổi sau khi Admin gỡ tập đó.” Nhắc người trình bày chuyển sang http://localhost:5180 bằng Alt + Tab. Ghi năm mốc sau để nhìn nhanh khi demo.

- 00:00–02:20. Khách tìm “tuy am”, lọc V-Pop, phát Túy Âm, xem lời và chuyển trang khi đang nghe.
- 02:20–05:00. Listener đăng nhập, tạo “Góc nghe A01”, thêm podcast, tua ±15 giây, đổi tốc độ, sắp xếp playlist và giới thiệu hồ sơ Creator.
- 05:00–07:30. Creator đăng “Chuyện nhóm A01”, đặt mốc 00:12, sửa tên thành “Chuyện nhóm A01 cuối kỳ”. Listener tìm lại và thử bấm mốc.
- 07:30–09:25. Admin xem tài khoản và hồ sơ chờ duyệt, chỉ gỡ đúng tập thử đã tạo. Listener tìm lại để kiểm chứng. Khi tập dượt, chọn Hủy tại bước gỡ.
- 09:25–10:00. Đăng xuất, chốt kết quả đã quan sát và cảm ơn bằng lời. Dùng tài khoản mẫu. Không trình chiếu mật khẩu hoặc tuyên bố đã gửi OTP thật.

## Kiểm tra và xuất file

Sau khi tôi duyệt dàn ý và phong cách, dựng đủ 14 slide. Mở Play để kiểm tra từng trang, dấu tiếng Việt, độ tương phản, tràn chữ, thứ tự mốc thời gian và số liệu với báo cáo. Sửa các trang lỗi rồi kiểm tra lại đúng phiên bản. Xác nhận PowerPoint giữ Speaker Notes, bản PDF chỉ gồm nội dung trình chiếu và slide 14 là Demo. Xuất Soundwave_Bao_ve_QLDAPM.pptx và Soundwave_Bao_ve_QLDAPM.pdf. Trả lại liên kết xem trước và hai file.
