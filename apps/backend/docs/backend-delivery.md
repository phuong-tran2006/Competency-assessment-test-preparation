# Bàn giao backend và frontend bản cuối

Các lỗi build/typecheck, seed entrypoint, DAG, khóa PostgreSQL và dashboard mock của main 19e78e9 đã được xử lý trên nhánh fix/final-release. Trạng thái môi trường công khai được ghi riêng trong operations.md.

## Quy tắc nghiệp vụ đã thực hiện

- Elo khởi đầu 1200, K=32, difficulty 0–1 quy đổi rating 800–2000. Câu có chọn đáp án là bằng chứng; câu bỏ trống chỉ ảnh hưởng điểm thi.
- Submit giữ row lock theo attempt và advisory lock theo user. Điểm, answers, topic results, mastery và masteryUpdatedAt commit/rollback cùng nhau. Retry trả kết quả cũ.
- Recommendation ưu tiên mastery thấp, tie-break theo topic ID, chỉ gợi ý topic có câu hỏi và đủ mọi prerequisite tổ tiên >=1300. Chưa có lịch sử dùng 1200. Không giả thêm gợi ý khi thiếu dữ liệu; seed demo có >=3 gợi ý.
- Đồ thị có chu trình, kể cả chỉ ở nhánh tổ tiên, bị từ chối. Ghi prerequisite có khóa transaction để ngăn cạnh ngược đồng thời. Raw lock trả kiểu text tương thích Prisma.
- Enrollment/resume/content yêu cầu khóa PUBLISHED, prerequisite topic/course và học theo thứ tự. Admin và instructor sở hữu có thể đọc để biên tập.
- Public metadata không chứa nội dung/material. Câu hỏi public không lộ isCorrect/explanation; endpoint edit có JWT và role guard.
- Student không được gọi chức năng instructor/admin. Các API sửa/xóa chapter đã có guard. User không ACTIVE không được đăng nhập/tiếp tục JWT.
- Tạo/sửa câu hỏi và khóa học, duyệt khóa, xem học viên, kết quả, stats/audit/reports đều dùng DB thật. Lịch sử bài đang làm được đọc theo status, không dùng danh sách rỗng cố định.
- Frontend lọc HTML câu hỏi/giải thích bằng DOMPurify, có loading/error/retry/empty, form tiếng Việt và bố cục dashboard mobile.

## Bằng chứng tự động

Kết quả mới nhất và artifact máy đọc nằm trong docs/release-evidence.json. Không dùng số lượng unit test như bằng chứng mọi nhánh nghiệp vụ đều được phủ.

- Unit suite mastery/recommendations: 31 trường hợp, gồm DAG chu trình nhánh tổ tiên, diamond, rating không hữu hạn, biên thời gian, xếp hạng và giới hạn số câu.
- Seed integration: DB trắng hai lần, ba roles, 492 câu, 3×120 đề, Elo demo, FK/index/drift, production mode và backup/restore.
- Assessment integration: ba bài thi trọn vẹn, snapshot sau sửa/reseed, retry và mastery, restore mọi bảng.
- Release integration: mỗi controller endpoint được gọi qua HTTP thật, bao gồm happy paths nghiệp vụ và các phép từ chối quyền; không tuyên bố toàn bộ branch coverage.
- Load: 50 submit đồng thời cùng user, 0 lỗi trong lần đo được lưu; retry cả cùng/different attempts; counters tăng đúng và Elo khớp xử lý tuần tự cho chuỗi bằng chứng giống nhau.
- Browser: Playwright có Chromium, Firefox, WebKit và mobile; từng kết quả/giới hạn môi trường được ghi trong release-evidence.json.
- Security: npm audit backend/frontend được chạy sau cập nhật dependency; bộ sinh secret riêng có kiểm tra không log/không ghi đè.

Báo cáo tải là số đo local PostgreSQL, không phải benchmark staging/production hoặc SLA.

## API v1 đóng băng

OpenAPI được sinh từ controller và DTO thực tế bằng Swagger plugin. Các Update DTO kế thừa schema đầy đủ. Môi trường dev có /api/docs và /api/openapi.json; production tắt mặc định.

Danh mục operation v1 ở api-operations.v1.json. scripts/check-api-freeze.mjs đối chiếu API đang chạy với baseline. Thay đổi operation phải qua review. Có thể import OpenAPI vào Postman; collection learning cũ chỉ là tập request hỗ trợ thao tác thủ công.

## Nghiệm thu bên ngoài repo

Chưa có xác nhận hosting/domain, secret rotation trên dịch vụ thật, backup ngoài host, notification recipient, production E2E và chữ ký người phụ trách. Các phần này là release gate đang chờ thực thi, không được ghi PASS từ dữ liệu cục bộ.
