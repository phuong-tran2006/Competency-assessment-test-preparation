# Kiểm chứng API bản nộp cuối

Contract hiện hành là [OpenAPI v1](../docs/openapi.v1.json), sinh từ controller và DTO thật. Khi backend dev đang chạy, mở `/api/docs` hoặc import `/api/openapi.json` vào Postman. Danh mục đóng băng có 82 operations ở [api-operations.v1.json](../docs/api-operations.v1.json).

## Bộ kiểm tra chính thức

Từ thư mục backend, dùng PostgreSQL kiểm thử riêng với TEST_DATABASE_URL có quyền tạo database:

```powershell
npm run check:types
npm test -- --runInBand
npm run test:seed:integration
npm run test:assessment:integration
npm run test:release:integration
```

- Seed proof kiểm tra DB trắng, idempotency, FK/index, production seed và backup/restore.
- Assessment proof kiểm tra ba đề trọn vẹn, grading/snapshot/mastery/retry và restore.
- Release proof gọi mọi controller endpoint qua HTTP/JWT thật; kiểm tra question/course CRUD, quyền student/instructor/admin, DAG, enrollment/resume/thứ tự bài, audit và 50 submit đồng thời.

Mỗi integration tự tạo DB ngẫu nhiên và chỉ dọn DB của lần chạy đó. Báo cáo được lưu trong `test-results/`; bản tổng hợp đã bàn giao ở [release-evidence.json](../docs/release-evidence.json).

## Request thủ công cũ

Các `.http`, collection và `run-api-tests.ps1` trong thư mục này là tài liệu lịch sử; một số tham chiếu fixture `attempt-test-*` từ seed cũ. Seed hiện hành không tạo các fixture đó. Không dùng kết quả 33/33 cũ làm bằng chứng cho bản cuối; dùng bộ integration ở trên.

Demo hiện hành: `learner@vact.com`, `instructor@vact.com`, `admin@vact.com`, mật khẩu `admin123` chỉ cho môi trường local. Lệnh `npm run seed` tự migrate, generate, seed và audit. Không dùng `db push` hoặc reset với database cần giữ dữ liệu.
