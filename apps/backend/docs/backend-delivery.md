# Backend tuần 44–49: contract và nghiệm thu

## Quy tắc nghiệp vụ

- Elo: khởi đầu 1200; K=32; difficulty 0–1 quy đổi question rating 800–2000. Mỗi câu có chọn đáp án là một lần cập nhật; câu bỏ trống chỉ ảnh hưởng điểm thi. Trường `TopicMastery.attempts` đếm câu trả lời đã dùng làm bằng chứng, không phải số bài thi.
- Chấm bài giữ khóa dòng attempt; cập nhật Elo giữ transaction advisory lock theo user. Các bài khác nhau của cùng user được xử lý theo thứ tự lấy khóa, không đảm bảo thứ tự bắt đầu bài. Điểm, đáp án, mastery và `masteryUpdatedAt` commit/rollback cùng nhau.
- Submit lại trả kết quả đã chấm, không cập nhật Elo lần nữa. Tác vụ tự nộp hết giờ dùng cùng finalize.
- Prerequisite topic phải đạt rating >=1300, bao gồm toàn bộ tổ tiên. Chưa có lịch sử dùng mặc định 1200 nên chưa đủ prerequisite. Đồ thị bị chu trình bị chặn khi thêm; dữ liệu chu trình hiện hữu được xử lý fail-closed.
- Recommendation trả `{ items, blocked, prerequisiteThreshold, minutes }`. `items` chỉ chứa topic đủ prerequisite và có câu hỏi; sắp theo rating tăng dần, tie-break theo ID. Không ép đủ 3 gợi ý khi dữ liệu không đủ. Người đã thành thạo nhận gợi ý ôn tập.
- `minutes`: số nguyên 1–180, mặc định 30. Số câu đề xuất tối đa floor(minutes/2), giới hạn theo câu có sẵn.
- Ghi danh/đọc nội dung yêu cầu khóa PUBLISHED và đủ topic prerequisite. Các khóa prerequisite (kể cả tổ tiên) phải có bài học và tất cả bài đã hoàn thành. Bài học trong khóa được học theo thứ tự chapter/order. Admin và instructor sở hữu được đọc để biên tập.
- Public course/chapter/lesson lists chỉ cung cấp metadata, không cung cấp nội dung/materials. Nội dung đọc qua endpoint lesson/material có JWT và kiểm tra quyền học.
- Instructor xem danh sách học viên khóa sở hữu; kết quả chỉ là tổng hợp topic liên quan khóa của học viên đã ghi danh. Schema chưa có quan hệ attempt-course trực tiếp, vì vậy đây không phải điểm một bài thi riêng của khóa.

## Endpoint chính (prefix /api)

| Method | Path | Quyền |
|---|---|---|
| GET | /users/me/mastery[/:topicId] | JWT |
| GET | /users/me/recommendations[/:topicId]?minutes=30 | JWT |
| GET | /mastery/me, /mastery/recommendations | JWT; compatibility aliases |
| POST | /attempts | JWT; body topicIds hoặc examId |
| POST | /attempts/:id/submit | Chủ bài làm; retry an toàn |
| POST | /courses/:id/enroll | JWT + prerequisite |
| GET | /users/me/enrollments | JWT |
| GET | /courses/:id/resume | JWT + quyền học |
| GET | /lessons/:id | JWT + quyền học + thứ tự bài |
| POST | /lessons/:id/complete | Như đọc bài |
| GET | /admin/stats, /admin/audit-logs, /admin/reports, /admin/courses | ADMIN |
| PATCH | /admin/courses/:id/status | ADMIN; body status DRAFT/PUBLISHED/HIDDEN |
| PATCH | /admin/reports/:id/resolve | ADMIN |
| GET | /instructor/courses | INSTRUCTOR/ADMIN; khóa của chính user |
| GET | /instructor/courses/:id/students, /results | Chủ khóa/ADMIN |

Admin/instructor lists mới dùng page>=1, limit 1–100. Các thao tác duyệt khóa, giải quyết report, đổi trạng thái user ghi audit trong transaction. User không ACTIVE không được đăng nhập hoặc tiếp tục dùng JWT. Instructor không tự xuất bản khóa bằng PATCH course.

`GET /api/openapi.json` là bản OpenAPI danh mục core API; request schemas còn tổng quát, chưa phải contract chi tiết đầy đủ tất cả DTO. `/api/docs` hiện là trang tra cứu HTML, **chưa phải Swagger UI**. Collection Postman nằm ở `test-api/learning.postman_collection.json`; đặt token thủ công, không lưu secret vào repository.

## Kiểm chứng bắt buộc trước merge

Các thay đổi lần này chưa được chạy typecheck/test vì công cụ thực thi bị permission mode chặn. Không coi danh sách bên dưới là kết quả PASS.

```sh
npm run check:types
npm test -- --runInBand
npm run build
npm run validate:bank
npm run test:e2e -- --runInBand
npm run test:seed:integration
npm run test:assessment:integration
```

Integration database tự tạo DB tạm nhưng cần server có quyền CREATE DATABASE. Không chạy against production. Assessment integration đã bổ sung kiểm tra submit retry không đổi mastery; unit mới cho Elo, recommendation, prerequisite, enrollment và management ownership/audit.

## Load test có ghi dữ liệu

Chỉ chạy với tài khoản học viên riêng trong DB disposable/staging được cho phép; cần dừng tác vụ khác của cùng tài khoản. Script tạo 50 bài, mỗi bài trả lời 1 câu, submit đồng thời, kiểm tra số lần cập nhật mastery và retry không đổi điểm. Không phải benchmark production và chưa được chạy/xác nhận kết quả.

Đặt LOAD_BASE_URL (bao gồm /api), LOAD_TOKEN, LOAD_TOPIC_ID, LOAD_CONFIRM=disposable-data, tùy chọn LOAD_CONCURRENCY=50; sau đó `npm run test:load:submit`. Token chỉ truyền qua env, không commit hoặc ghi report. Lưu stdout JSON thành artifact riêng sau khi chạy thành công. Kịch bản kiểm tra lost update qua counters; chưa chứng minh toàn bộ phân bố rating dưới mọi thứ tự commit.

## Việc còn lại, không tuyên bố hoàn thành

- Chạy và sửa các lỗi build/unit/integration nếu phát hiện; regression frontend sau thay đổi public content và submit retry.
- Swagger UI thực sự và OpenAPI DTO schemas đầy đủ; lint baseline/CI.
- Browser E2E trên staging; load test thực tế 50 concurrent submit và ký duyệt báo cáo.
- Calibration trên dữ liệu người học thật; ba bộ đề nguồn độc lập không dùng chung câu ngân hàng nếu yêu cầu nghiệm thu nghiêm ngặt.
- Staging/production provisioning, secret rotation, domain/HTTPS, monitoring/alert, kiểm chứng backup ngoài máy và diễn tập rollback. Chưa thực hiện các thao tác bên ngoài này.
