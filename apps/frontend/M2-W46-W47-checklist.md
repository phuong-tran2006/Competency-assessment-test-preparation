# Kiểm chứng frontend bản nộp cuối

Đã chạy build và ESLint thành công ngày 06/12/2026. Báo cáo tổng hợp, phạm vi và giới hạn nằm ở [release-evidence.json](../backend/docs/release-evidence.json).

## Kết quả kiểm thử trình duyệt

Playwright chạy với backend HTTP/JWT và PostgreSQL thật, dùng database kiểm thử riêng. Chromium, WebKit desktop và WebKit mobile đều đạt: 6 ca mỗi cấu hình, tổng 18/18.

1. Trang chủ hiển thị đề/khóa học từ API; không có danh sách dự phòng giả.
2. Student nhận ít nhất 3 gợi ý từ seed demo, bắt đầu luyện, lưu đáp án, F5 khôi phục cùng attempt rồi nộp bài.
3. Instructor tạo, sửa và xóa câu hỏi; dữ liệu giữ nguyên khi tải lại trang.
4. Student học theo thứ tự bài, hoàn thành bài trước để mở bài sau; hồ sơ có thể tiếp tục bài luyện đang làm.
5. Admin duyệt khóa học mới tạo, đọc stats/audit từ DB; dashboard không tràn ngang màn hình mobile.
6. Loading/error/retry/empty được kiểm tra bằng giả lập mạng chỉ trong mã test. Giao diện sản phẩm không có mock data.

Firefox trên Windows hiện lỗi trước khi mở ứng dụng: `NS_ERROR_FAILURE` tại `nsIWindowsRegKey.create` trong runtime Mozilla. Không tính là PASS. CI Ubuntu giữ đủ Chromium, Firefox, WebKit và mobile; kiểm tra kết quả CI trước nghiệm thu cross-browser.

## Chạy lại

Từ thư mục gốc, cấu hình TEST_DATABASE_URL cho PostgreSQL kiểm thử có quyền tạo DB:

```powershell
npm run verify
npm --prefix apps/backend run test:release:integration -- --serve
```

Giữ terminal fixture đang chạy; ở terminal thứ hai:

```powershell
cd apps/frontend
npx playwright install chromium firefox webkit
npm run test:e2e
```

Nếu cần tái hiện phần đã chạy trên máy Windows này: `npm run test:e2e -- --project=chromium --project=webkit --project=mobile`. Dừng fixture bằng Ctrl+C để dọn DB kiểm thử.

## Nghiệm thu trên môi trường công khai

- [ ] Chạy các luồng trên domain staging/production thật, bao gồm F5 và mất mạng trong khi lưu đáp án.
- [ ] Kiểm tra trình duyệt/thiết bị của người nghiệm thu và thông báo tiếng Việt.
- [ ] Xác nhận HTTPS và các security header khi frontend đi qua gateway thật.

Radar dùng thang hiển thị 800–2000, có clipping tại biên; không phải xác suất trả lời đúng. Giá trị rating chính xác được hiển thị trong danh sách.
