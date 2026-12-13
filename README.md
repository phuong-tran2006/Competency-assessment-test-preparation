# Luyện thi Đánh giá năng lực V ACT

Ứng dụng gồm NestJS/Prisma/PostgreSQL và React/Vite. Học viên làm bài, xem kết quả, mastery và gợi ý luyện tập; giảng viên quản lý câu hỏi, khóa học và xem kết quả học viên; quản trị viên duyệt nội dung, quản lý tài khoản và đọc audit log.

## Khởi chạy bản demo

Cần Node.js 22.22.3 trở lên và PostgreSQL 16 trở lên. Có thể dùng Docker Desktop để chạy database local.

```powershell
npm ci --prefix apps/backend
npm ci --prefix apps/frontend
docker compose up -d postgres
Copy-Item apps/backend/.env.example apps/backend/.env
npm run seed
```

Điều chỉnh DATABASE_URL trong apps/backend/.env nếu dùng database riêng. Lệnh seed tự migrate, generate Prisma Client, seed và audit. Không dùng db push/reset trên database chứa dữ liệu cần giữ.

Chạy hai terminal:

```powershell
npm --prefix apps/backend run start:dev
npm --prefix apps/frontend run dev
```

Frontend: http://localhost:5173. Backend: http://localhost:3000/api. Swagger UI: http://localhost:3000/api/docs. OpenAPI: http://localhost:3000/api/openapi.json.

Tài khoản demo dùng mật khẩu **admin123**:

| Vai trò | Email |
| --- | --- |
| ADMIN | admin@vact.com |
| INSTRUCTOR | instructor@vact.com |
| STUDENT | learner@vact.com |

Seed tạo 5 chủ đề, 492 câu hỏi, 3 đề 120 câu, khóa học có học liệu/ghi danh/tiến độ, 3 bài làm demo và Elo tương ứng. Dữ liệu Elo demo là mô phỏng. Lượt làm mới cập nhật Elo thật trong transaction khi nộp. Demo seed không chạy trong NODE_ENV=production.

## Kiểm chứng

```powershell
npm run verify
```

Lệnh kiểm tra type/build/unit backend, validate ngân hàng, build và lint frontend. Báo cáo kiểm thử tổng hợp và đánh giá thành phần nâng cao (Precision@3, NDCG@3 so với baseline B1/B2) ở [docs/test-and-evaluation-report.md](docs/test-and-evaluation-report.md) — tái lập số liệu bằng lệnh `npm run eval:recommendations`. Báo cáo nghiệm thu chi tiết backend ở [backend-delivery.md](apps/backend/docs/backend-delivery.md).

Các kiểm tra có PostgreSQL phải dùng server kiểm thử có quyền CREATE DATABASE. Chúng tự tạo DB ngẫu nhiên và chỉ xóa DB vừa tạo.

```powershell
# Đặt TEST_DATABASE_URL qua môi trường; trên Windows đặt PG_BIN nếu cần.
npm --prefix apps/backend run test:seed:integration
npm --prefix apps/backend run test:assessment:integration
npm --prefix apps/backend run test:release:integration
```

Release integration kiểm tra mọi controller endpoint, phân quyền, DAG, học đúng thứ tự, question CRUD, admin audit, 50 concurrent submit, retry và Elo so với chấm tuần tự.

Kiểm thử trình duyệt thật:

```powershell
# Terminal 1: tạo fixture DB riêng và giữ API tại 127.0.0.1:3300
npm --prefix apps/backend run test:release:integration -- --serve
# Terminal 2
cd apps/frontend
npx playwright install chromium firefox webkit
npm run test:e2e
```

Dừng terminal fixture bằng Ctrl+C sau kiểm thử. Không trỏ bộ integration hoặc load test vào production. Cấu hình Playwright gồm Chromium, Firefox, WebKit và iPhone. CI chạy chúng trên Ubuntu.

## Hướng dẫn sử dụng

- Học viên: đăng nhập, chọn đề để bắt đầu hoặc mở Gợi ý để luyện theo chủ đề. Đáp án được lưu; trang hồ sơ liệt kê bài đang làm và bài đã nộp. F5 khôi phục đúng attempt.
- Khóa học: ghi danh khóa đã xuất bản, chọn Tiếp tục và hoàn thành bài trước để mở bài sau. Bài chưa đúng thứ tự trả 403 từ backend.
- Giảng viên: vào /instructor. Tạo/sửa/ẩn khóa học, quản lý câu hỏi bằng form đáp án, chọn khóa để xem học viên/kết quả. Khóa mới là bản nháp, admin duyệt xuất bản.
- Quản trị viên: vào /admin/dashboard. Duyệt/khóa user, xuất bản/ẩn khóa học, quản lý câu hỏi, xử lý report và xem thống kê/audit log.
- Hướng dẫn, thông báo lỗi, empty state và nút Thử lại có trong giao diện. Dữ liệu chức năng frontend lấy từ API.

## Database và triển khai

- [Schema và seed](apps/backend/README.md)
- [ERD tương tác](.archify/erd-vact-final-20261206-230000/vact-erd.html) — 22 bảng nghiệp vụ, 140 cột, 30 FK. Mở HTML trong trình duyệt; nguồn/schema và candidate đi kèm.
- [Runbook, go-live và rollback](apps/backend/docs/operations.md)
- [Docker Compose production](deploy/compose.yml)
- [Danh mục API đã đóng băng](apps/backend/docs/api-operations.v1.json)

Nhóm chưa cung cấp hosting/domain. Cấu hình triển khai và công cụ tạo secret đã chuẩn bị; việc cấp HTTPS, lưu backup ngoài host, bật người nhận alert và ký go-live phải thực hiện trên môi trường được chọn.

Không commit .env, token hoặc backup. Làm thay đổi trên nhánh riêng, chạy CI và review trước khi merge main.
