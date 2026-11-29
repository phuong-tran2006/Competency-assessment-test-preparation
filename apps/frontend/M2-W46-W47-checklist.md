# Checklist kiểm chứng M2 tuần 46–47

Các thay đổi frontend chưa được chạy build/browser do permission mode chặn thực thi. Đây là checklist cần chạy, không phải báo cáo PASS.

## Lệnh

- `npm run build` trong apps/frontend.
- `npm run lint` trong apps/frontend; phân biệt lỗi tồn tại và lỗi mới.

## Luồng tích hợp

1. Đăng nhập student, vào /profile, /mastery và /recommendations; đối chiếu điểm/topic với API thật.
2. Profile tải được lịch sử và mastery độc lập; lỗi mastery không chặn lịch sử.
3. Recommendation hiển thị eligible/blocked; prerequisite thiếu có liên kết chi tiết. Chưa có lịch sử dùng trạng thái khởi đầu, không giả dữ liệu.
4. Chọn thời gian, bấm bắt đầu một lần; kiểm tra POST /api/attempts không bị lặp /api/api. Mount/F5 trang practice-topic chỉ GET, không tạo bài mới.
5. Làm bài, đổi đáp án nhanh, F5; thời gian lấy lại từ server, đáp án local chưa gửi vẫn được giữ khi cùng attempt.
6. Giả lập save-answer thất bại: cảnh báo đồng bộ; submit thủ công phải chặn khi không gửi được đáp án, không âm thầm chấm thiếu.
7. Hết giờ: server/client auto-submit; nếu server nộp trước, đọc lại phải về results. Thử lại sau mất mạng, không tạo attempt mới.
8. Result hiển thị đúng/sai/bỏ trống và giải thích; bấm Nhận gợi ý mới để GET recommendation sau chấm bài.
9. API recommendation/mastery chậm/lỗi/rỗng: thông báo và retry thích hợp; không biến API lỗi thành dữ liệu mô phỏng.
10. Kiểm tra mobile 375px và desktop, tab/keyboard, radio disabled khi nộp, radar fallback khi <3 topic.
11. Khóa học metadata lấy từ DB; ghi danh và mở bài bằng API. 403 do prerequisite được hiển thị, không bypass qua danh sách tài liệu.

## Giới hạn cần nghiệm thu tiếp

- Chưa chạy browser E2E/staging, cross-browser hay xác nhận không có console error.
- Radar dùng thang hiển thị 800–2000, clipping tại biên, không phải phần trăm xác suất trả lời đúng. Điểm số chính xác hiển thị trong danh sách.
- Các yêu cầu UI bổ sung/phân quyền cần chạy cùng backend mới; không tuyên bố hoàn thành tuần 46–47 khi build/test chưa chạy.
