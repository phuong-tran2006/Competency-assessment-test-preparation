# Backend V ACT

NestJS, Prisma 7 và PostgreSQL. Các lệnh trong tài liệu này chạy từ apps/backend.

## Seed demo từ database trắng

Cài dependencies, tạo .env từ .env.example và đặt DATABASE_URL. Database phải tồn tại, chưa cần có bảng.

```sh
npm run seed
```

CLI chạy migrate deploy, generate, seedSystem và audit. Seed từ thư mục gốc cũng dùng đúng quy trình này.

| Dữ liệu | Kết quả |
| --- | --- |
| Tài khoản ACTIVE | ADMIN admin@vact.com; INSTRUCTOR instructor@vact.com; STUDENT learner@vact.com |
| Mật khẩu demo khi tạo mới | admin123 |
| Topics | Toán, Tiếng Việt, Tiếng Anh, Logic - Suy luận, Suy luận khoa học |
| Ngân hàng | 400 câu ngân hàng + 92 câu từ ba file đề năm = 492 câu |
| Đề | vact-exam-2024, vact-exam-2025, vact-exam-2026; mỗi đề 120 câu |
| Cơ cấu | 30 Tiếng Việt + 30 Tiếng Anh + 30 Toán + 30 Logic/Suy luận khoa học |
| Học liệu | 1 khóa PUBLISHED thuộc instructor, 2 chương, 3 bài học, 1 tài liệu TEXT |
| Học viên | 1 ghi danh, 1 bài hoàn thành |
| Lịch sử | 3 bài SUBMITTED, 360 answers có snapshot; điểm 60, 72, 84/120 |
| Elo | Tính từ đáp án mô phỏng, INITIAL_RATING=1200, K=32; bỏ qua câu bỏ trống |

Ba đề dùng nguồn năm riêng và bổ sung từ ngân hàng chung. 90 câu tiếng Anh được chia riêng giữa các đề; các nhóm khác có thể dùng chung câu ngân hàng. Đây không phải tuyên bố ba bộ đề hoàn toàn không trùng câu. Option IDs và các câu đã chọn được giữ khi chạy lại.

Seed có transaction/advisory lock, giữ mật khẩu và lịch sử hiện hữu, không xóa dữ liệu để vượt FK Restrict. Tài khoản đã tồn tại sai role/status làm seed rollback. Không dùng seed để reset mật khẩu. Không chạy demo seed trên production.

## Kiểm tra dữ liệu và tích hợp

```sh
npm run validate:bank
npm run check:types
npm run build
npm test -- --runInBand
npm run test:e2e -- --runInBand
npm run test:seed:integration
npm run test:assessment:integration
npm run test:release:integration
```

TEST_DATABASE_URL trỏ đến server PostgreSQL kiểm thử có quyền CREATE DATABASE; nếu không đặt, dùng server DATABASE_URL để tạo DB tạm. Windows: PG_BIN là đường dẫn chứa pg_dump, pg_restore và psql.

- Seed proof: CLI từ DB trắng hai lần, roles/passwords, FK Restrict, query plan/index, schema drift, production seed, backup checksum và full restore.
- Assessment proof: làm/nộp đủ ba đề, không lộ đáp án, snapshot sau sửa/reseed, retry không đổi mastery, backup/restore so khớp mọi bảng.
- Release proof: HTTP thật qua middleware triển khai, mọi controller route được gọi, role/ownership/locked JWT, DAG writes, enrollment/resume/lesson order, question CRUD, stats/audit/reports và 50 concurrent submit.
- Reports: test-results/seed, test-results/assessment, test-results/release. Báo cáo tổng hợp: [docs/backend-delivery.md](docs/backend-delivery.md).

```sh
npm run audit:assessment
```

Audit phải trả issues=[] và missingSnapshots=0. Không tự sửa lịch sử khi audit phát hiện lỗi.

## Seed production và backup

Đặt NODE_ENV=production, DATABASE_URL và ba cặp SEED_ADMIN/INSTRUCTOR/STUDENT_EMAIL/PASSWORD riêng, mật khẩu ít nhất 12 ký tự. Chọn SEED_BACKUP_DIR trong nơi lưu trữ được bảo vệ.

```sh
npm run seed:production
```

Thứ tự: kiểm tra cấu hình và JSON → backup before → migrate deploy → transaction seed → audit → backup ready → report có SHA-256. Backup trước thay đổi thất bại thì dừng trước migration. Migration và seed là hai bước riêng; giữ backup before để rollback nếu bước sau thất bại.

Production seed tạo tài khoản/topics/đề, không tạo lịch sử hoặc Elo giả. Báo cáo production-mode trên database tạm không thay thế báo cáo production thật.

```sh
npm run db:backup -- --output backups/release-final.dump
# RESTORE_DATABASE_URL phải trỏ đến DB kiểm thử mới, chưa có bảng.
npm run db:restore -- --input backups/release-final.dump
```

PostgreSQL client major phải >= server. Archive được kiểm tra và không ghi đè file cũ. Restore từ chối DB có bảng. Chuyển backup ra ngoài host, mã hóa, giữ checksum và thử restore trước go-live.

## Schema và ERD

[Schema](prisma/schema.prisma) là nguồn chuẩn. [ERD đầy đủ](../../.archify/erd-vact-final-20261206-230000/vact-erd.html) hiển thị bảng, toàn bộ cột vật lý, PK/FK/unique và cardinality; đọc bằng trình duyệt có thể focus/zoom.

- User → Course → Chapter → Lesson → Material: học liệu dùng Restrict.
- TopicPrerequisite và CoursePrerequisite là đồ thị tự liên kết; bảng nối có khóa ghép.
- ExamQuestion nối Exam–Question. Câu đã được tham chiếu không bị xóa.
- ExamAttempt.user dùng SetNull; ExamAnswer giữ FK attempt/question/topic cùng snapshot JSON.
- selectedOptionIds là mảng ID, không phải FK đến QuestionOption; snapshot giữ ý nghĩa lựa chọn cũ.
- TopicMastery và AttemptTopicResult lưu bằng chứng năng lực/kết quả theo topic.
- AuditLog.admin dùng SetNull; Report.reporter dùng Restrict.

Index trọng tâm: attempt(userId,status,submittedAt), answer(attemptId,id), question(topicId,difficulty), các FK về question/topic và audit(createdAt,id). Migration cuối 20261206000000_release_management_indexes bổ sung index phục vụ phân trang audit, không xóa dữ liệu.

```sh
npx prisma migrate status
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
```

Không sửa migration đã áp dụng. Hai CHECK constraint difficulty cũ giữ NOT VALID; audit sẽ báo các hàng cũ không hợp lệ.

## API và vận hành

Prefix /api; Swagger /api/docs và JSON /api/openapi.json ở môi trường phát triển. Production tắt docs mặc định; bật ENABLE_API_DOCS=true chỉ khi cần và kiểm soát truy cập tại ingress.

[Runbook triển khai, secret rotation, monitoring và rollback](docs/operations.md). Danh mục operation v1 được lưu trong docs/api-operations.v1.json; CI đối chiếu với API đang chạy.
