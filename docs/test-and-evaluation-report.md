# Báo Cáo Kiểm Thử Hệ Thống & Đánh Giá Thành Phần Nâng Cao

*(Test Report & Advanced-Component Evaluation — Final Submission Package Item 6)*

| Thông tin | Chi tiết |
| --- | --- |
| **Môn học** | CO3103 — Programming Integration Project (Software Engineering), Học kỳ 261 |
| **Nhóm thực hiện** | Group 20 — Nguyễn Thị Thúy Hằng (2310904), Trần Thị Yến Phương (2412794), Trần Ngọc Phương Mai (2452720), Phạm Minh Kỳ (2411820) |
| **Giảng viên hướng dẫn** | Trần Trương Tấn Phát |
| **Đề tài** | Nền tảng luyện thi Đánh giá năng lực ĐHQG-HCM (V-ACT Online Learning Platform) |
| **Thành phần nâng cao** | Direction 2 — Personalized Learning Paths & Recommendations (Elo Mastery + Prerequisite Knowledge Graph) |
| **Phiên bản mã nguồn** | Commit nền `cc57c90` (nhánh `main`) |
| **Ngày tổng hợp & chạy kiểm chứng** | 2026-12-13 (Node.js `v24.22.1`, Windows; CI pipeline chạy trên Ubuntu 24.04 + PostgreSQL 16) |
| **Tệp dữ liệu kèm theo** | [recommendation-evaluation.json](evaluation/recommendation-evaluation.json) · [recommendation-evaluation-summary.csv](evaluation/recommendation-evaluation-summary.csv) · [test-verification-summary.json](evaluation/test-verification-summary.json) · [backend-delivery.md](../apps/backend/docs/backend-delivery.md) |

---

## Tóm tắt điều hành (Executive Summary)

1. **Kiểm thử hệ thống (Test Report)**:
   - Toàn bộ các bộ kiểm tra độc lập chạy trực tiếp trên mã nguồn hiện tại đều **PASS 100%**: kiểm tra kiểu TypeScript (`check:types`), **15/15 suite với 160/160 unit tests** Backend (trong đó riêng thành phần Mastery/Elo/Recommendations có **42 unit tests**), **1/1 HTTP smoke E2E**, kiểm định toàn vẹn ngân hàng **492 câu hỏi & 3 đề thi × 120 câu** (`validate:bank`), kiểm thử sinh secret phát hành (`release-env.test.mjs`), build production Frontend (**126 modules**) và ESLint (**0 lỗi**).
   - Các bộ kiểm thử tích hợp phụ thuộc PostgreSQL 16, tải đồng thời 50 submit, Playwright đa trình duyệt (Chromium/Firefox/WebKit/iPhone 13) và smoke test Docker Compose đã được tự động hóa đầy đủ trong [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (ghi rõ phạm vi, lệnh tái lập và trạng thái môi trường tại Mục 1.4).
2. **Đánh giá thành phần nâng cao (Advanced-Component Evaluation)**:
   - Thực nghiệm ngoại tuyến tái lập được (`seed = 2612026`, `n = 500` hồ sơ học viên mô phỏng/kịch bản, sử dụng đúng mã nguồn production [`elo.ts`](../apps/backend/src/mastery/elo.ts), [`prerequisites.ts`](../apps/backend/src/mastery/prerequisites.ts) và ngân hàng thật **492 câu hỏi V-ACT** chia 70/30 không rò rỉ câu hỏi).
   - Trên danh mục thật **5 chủ đề V-ACT** (kịch bản chính `S1A`, mục tiêu chủ đề yếu đủ điều kiện tiên quyết): hệ thống **Elo + Prerequisite DAG** đạt **`Precision@3 = 0.8047 ± 0.0196`**, **`NDCG@3 = 0.8070 ± 0.0195`**, và **tỷ lệ vi phạm điều kiện tiên quyết `PrereqViol@3 = 0.0%`** — vượt trội có ý nghĩa thống kê ($p < 10^{-15}$) so với cả **B1 (Most-Attempted: `P@3 = 0.5520`, `NDCG@3 = 0.3497`, vi phạm `17.0%`)** và **B2 (Lowest-Accuracy: `P@3 = 0.5713`, `NDCG@3 = 0.5392`, vi phạm `27.0%`)**.
   - Trên bài kiểm tra mở rộng **12 chủ đề con V-ACT** (`S2A`, ngưỡng ngẫu nhiên `P@3 = 0.250`): **Elo + Prerequisite DAG** đạt **`P@3 = 0.6300`**, **`NDCG@3 = 0.6305`** và **`PrereqViol@3 = 0.1%`**, cao gấp **2.68×** về `Precision@3` và **2.95×** về `NDCG@3` so với B2 (`0.2347` / `0.2140`, vi phạm `48.4%`).
   - Dưới kiểm thử chịu nhiễu trắc nghiệm 4 lựa chọn (`S1C`: đoán mò 25%, sai sót bất cẩn 5% — vi phạm giả thiết logistic của Elo), hệ thống vẫn giữ vững **`P@3 = 0.8327`**, **`NDCG@3 = 0.7688`**, vượt B2 `+0.3159` NDCG@3 ($p < 10^{-15}$).
   - Đánh giá dự báo trực tuyến (*prequential*, 32,992 lượt trả lời): Elo đạt `LogLoss = 0.6253`, `Accuracy@0.5 = 68.35%`, tương quan khôi phục năng lực thật **Pearson $r = 0.8659$**; bộ chọn độ khó thích nghi [`recommendedDifficultyRange`](../apps/backend/src/mastery/elo.ts) tăng tỷ lệ câu hỏi rơi vào vùng phát triển gần (ZPD, $P \in [0.40, 0.75]$) từ **24.35%** lên **38.20%** (**+56.9%** tương đối).

---

## Phần 1 — Báo cáo kiểm thử hệ thống (System Test Report)

### 1.1. Chiến lược & Tháp kiểm thử (Testing Strategy)

Hệ thống được kiểm thử theo mô hình 6 tầng nhằm bảo đảm tính đúng đắn nghiệp vụ, toàn vẹn dữ liệu, phân quyền bảo mật và ổn định khi đồng thời nhiều người nộp bài:

| Tầng kiểm thử | Công cụ / Script | Mục tiêu kiểm chứng |
| --- | --- | --- |
| **1. Static & Data Quality** | `tsc --noEmit`, `eslint`, `validate_bank.ts` | Kiểm tra kiểu dữ liệu chặt (`strict: true`), chuẩn mã nguồn, cấu trúc & cơ cấu ngân hàng 492 câu hỏi và 3 đề thi V-ACT. |
| **2. Unit Testing** | Jest (`apps/backend/src/**/*.spec.ts`) | Kiểm tra từng module nghiệp vụ độc lập: chấm điểm trọng số độ khó, Elo, đồ thị tiên quyết DAG (chu trình, diamond, ngưỡng 1300), phân quyền, blueprint đề, khóa học & quản trị. |
| **3. HTTP Smoke Test** | Jest E2E (`apps/backend/test/app.e2e-spec.ts`) | Xác nhận khởi động đầy đủ `AppModule` của NestJS và phản hồi HTTP. |
| **4. PostgreSQL Integration & Concurrency** | `seed-proof.ts`, `assessment-proof.ts`, `release-proof.cjs`, `submit-load.mjs` | Kiểm thử trên DB PostgreSQL 16 tạm: seed idempotent, snapshot bất biến, gọi toàn bộ **82 API v1**, RBAC 401/403, khóa user đang giữ JWT, **50 concurrent submit + retry**, backup & restore đối chiếu hash mọi bảng. |
| **5. Cross-Browser & Mobile E2E** | Playwright (`apps/frontend/tests/delivery.spec.ts`) | Kiểm thử 7 hành trình người dùng thật trên 4 môi trường: Desktop Chrome, Firefox, Safari (WebKit) và iPhone 13 Mobile. |
| **6. Security, API Freeze & Deploy Smoke** | `release-env.test.mjs`, `check-api-freeze.mjs`, `npm audit`, Docker Compose + Caddy | Kiểm tra cô lập secret, đóng băng contract OpenAPI v1 (82 endpoints), lỗ hổng dependency mức `high`, dựng container production và cấu hình HTTPS gateway. |

### 1.2. Tổng hợp kết quả kiểm thử đã thực thi trực tiếp (Verified Local Run)

Các lệnh sau đã được chạy trực tiếp trên bản mã nguồn hiện tại (`npm run verify`, `test:e2e`, `release-env.test.mjs`, `eval:recommendations`). Kết quả máy đọc được lưu tại [test-verification-summary.json](evaluation/test-verification-summary.json).

| Hạng mục kiểm thử | Lệnh thực thi | Kết quả | Chi tiết đo được |
| --- | --- | --- | --- |
| Backend TypeScript Check | `npm --prefix apps/backend run check:types` | **PASS** | 0 lỗi trên `src/`, `prisma/`, `test/` (`strict: true`) |
| Backend Unit Test Suite | `npm --prefix apps/backend run test -- --runInBand` | **PASS** | **15/15 suites**, **160/160 tests passed** (13.17s) |
| Backend Build | `npm --prefix apps/backend run build` | **PASS** | Biên dịch NestJS (`dist/`) thành công |
| Backend HTTP Smoke E2E | `npm --prefix apps/backend run test:e2e -- --runInBand` | **PASS** | **1/1 suite**, **1/1 test passed** (7.50s) |
| Question Bank Validation | `npm run validate:bank` | **PASS** | 4×100 câu ngân hàng + 92 câu đề năm = **492 câu**; 3 đề × 120 câu đúng cơ cấu; **90 câu Tiếng Anh** không trùng giữa 3 đề |
| Release Secrets Guard Test | `node --test scripts/release-env.test.mjs` | **PASS** | **1/1 test passed** (0.72s): tách biệt secret staging/prod, không log ra stdout, chống ghi đè |
| Frontend Production Build | `npm --prefix apps/frontend run build` | **PASS** | `tsc -b && vite build` biên dịch **126 modules** (4.83s) |
| Frontend Linting | `npm --prefix apps/frontend run lint` | **PASS** | `eslint .` — 0 errors, 0 warnings |
| Advanced-Component Evaluation | `npm run eval:recommendations` | **PASS** | 6 kịch bản × 500 học viên, tự kiểm assertions metric IR, xuất JSON + CSV |

### 1.3. Chi tiết 15 bộ Unit Test Backend (160/160 PASS)

| # | Test Suite | Số test | Kết quả | Thời gian | Phạm vi kiểm thử chính |
| --- | --- | ---: | :---: | ---: | --- |
| 1 | [`src/mastery/mastery.service.spec.ts`](../apps/backend/src/mastery/mastery.service.spec.ts) | 36 | PASS | 810 ms | Prerequisite DAG (chu trình nhánh tổ tiên, tự chu trình, diamond hợp lệ, ngưỡng 1300), advisory lock PostgreSQL, xếp hạng gợi ý, biên thời gian (1–180 phút), `recommendedDifficulty`, tie-break theo `topicId`. |
| 2 | [`src/attempts/attempts.service.spec.ts`](../apps/backend/src/attempts/attempts.service.spec.ts) | 34 | PASS | 805 ms | Tạo phiên làm bài (placement/practice/exam), lưu đáp án, timer phía server & auto-submit quá hạn, chống nộp trùng/retry idempotent, phân tích điểm & thời gian theo chủ đề, cập nhật Elo trong transaction. |
| 3 | [`src/data-quality/question-bank.spec.ts`](../apps/backend/src/data-quality/question-bank.spec.ts) | 29 | PASS | 328 ms | Kiểm định schema câu hỏi, tính duy nhất & liên tiếp chỉ số `n`, phạm vi độ khó `[0, 1]`, hợp lệ đáp án đúng, phân bổ cơ cấu đề V-ACT 120 câu. |
| 4 | [`src/common/configure-app.spec.ts`](../apps/backend/src/common/configure-app.spec.ts) | 14 | PASS | 1,426 ms | Middleware bảo mật (`X-Content-Type-Options: nosniff`), CORS theo origin hợp lệ, từ chối secret placeholder ở chế độ production, tắt Swagger mặc định trên production. |
| 5 | [`src/attempts/scoring.spec.ts`](../apps/backend/src/attempts/scoring.spec.ts) | 7 | PASS | 127 ms | Trọng số câu hỏi `questionWeight(d) = 1 + d`, làm tròn điểm `roundScore`, kiểm tra đối chiếu tập đáp án chính xác. |
| 6 | [`src/mastery/elo.spec.ts`](../apps/backend/src/mastery/elo.spec.ts) | 6 | PASS | 128 ms | Công thức Elo (`INITIAL_RATING = 1200`, `K = 32`), đơn điệu theo độ khó, phân mức (`Yếu/Trung bình/Khá/Tốt`), chống input `NaN`/`Infinity`/ngoài biên, ánh xạ `recommendedDifficultyRange`. |
| 7 | [`src/attempts/passage-practice.spec.ts`](../apps/backend/src/attempts/passage-practice.spec.ts) | 6 | PASS | 147 ms | Giữ nhóm câu hỏi đọc hiểu cùng đoạn văn (`passage`) khi sinh đề luyện tập theo chủ đề. |
| 8 | [`src/exams/exams.service.spec.ts`](../apps/backend/src/exams/exams.service.spec.ts) | 6 | PASS | 770 ms | Truy vấn danh sách đề thi, chi tiết đề, ẩn trường nhạy cảm (`isCorrect`, `explanation`) ở endpoint công khai. |
| 9 | [`src/attempts/exam-blueprint.spec.ts`](../apps/backend/src/attempts/exam-blueprint.spec.ts) | 5 | PASS | 658 ms | Kiểm tra đúng cơ cấu đề V-ACT (30 Tiếng Việt + 30 Tiếng Anh + 30 Toán + 30 Logic/Suy luận khoa học = 120 câu). |
| 10 | [`src/learning/learning.service.spec.ts`](../apps/backend/src/learning/learning.service.spec.ts) | 5 | PASS | 740 ms | Ghi danh khóa học `PUBLISHED`, kiểm tra prerequisite của khóa học, học đúng thứ tự bài học (trả 403 nếu nhảy cóc), khôi phục vị trí học (`resume`). |
| 11 | [`src/exams/exams.controller.spec.ts`](../apps/backend/src/exams/exams.controller.spec.ts) | 4 | PASS | 2,470 ms | Định tuyến và guard kiểm soát quyền truy cập các endpoint đề thi. |
| 12 | [`src/management/management.service.spec.ts`](../apps/backend/src/management/management.service.spec.ts) | 3 | PASS | 764 ms | Thống kê quản trị, duyệt/ẩn khóa học, xử lý report và ghi `AuditLog`. |
| 13 | [`src/health/health.controller.spec.ts`](../apps/backend/src/health/health.controller.spec.ts) | 2 | PASS | 766 ms | Endpoint `/api/health` trả HTTP 200 khi DB kết nối và HTTP 503 khi DB lỗi. |
| 14 | [`src/questions/questions.service.spec.ts`](../apps/backend/src/questions/questions.service.spec.ts) | 2 | PASS | 1,341 ms | Quản lý CRUD ngân hàng câu hỏi và bảo vệ dữ liệu đáp án. |
| 15 | [`src/app.controller.spec.ts`](../apps/backend/src/app.controller.spec.ts) | 1 | PASS | 1,245 ms | Endpoint kiểm tra hoạt động gốc của ứng dụng. |
| | **Tổng cộng** | **160** | **PASS** | **13.17 s** | **15/15 suites đạt 100%** |

### 1.4. Các bộ kiểm thử tích hợp PostgreSQL, tải đồng thời, E2E trình duyệt & CI/CD

> **Ghi nhận trung thực về môi trường:** Tại thời điểm sinh báo cáo trên máy cục bộ này, dịch vụ PostgreSQL 16 cục bộ không chạy (`ECONNREFUSED` tại `127.0.0.1:5432`) và Docker không được bật, do đó các bộ kiểm thử phụ thuộc DB/Docker/Playwright **không tự gắn nhãn PASS cục bộ**. Toàn bộ các bộ này đã được cấu hình chạy tự động trên GitHub Actions CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) và tải lên artifact (`database-verification`, `final-release-evidence`). Nhóm cần chạy kiểm tra với Docker/PostgreSQL hoặc đính kèm link lượt chạy GitHub Actions xanh mới nhất của commit nộp bài.

| Bộ kiểm thử | Tập tin nguồn | Job CI tương ứng | Phạm vi kiểm chứng tự động |
| --- | --- | --- | --- |
| **Seed Integration Proof** | [`apps/backend/test/seed-proof.ts`](../apps/backend/test/seed-proof.ts) | `backend-checks` | Chạy seed trên DB trắng 2 lần liên tiếp (idempotent), kiểm tra 3 roles & hash bcrypt, 5 topics, 2 cạnh prerequisite, 492 câu hỏi, 3×120 đề, Elo demo khớp hàm `updateRating`, FK Restrict, index/query plan, schema drift, chế độ `seed:production`, backup SHA-256 và restore đầy đủ. |
| **Assessment Integration Proof** | [`apps/backend/test/assessment-proof.ts`](../apps/backend/test/assessment-proof.ts) | `backend-checks` | Làm và nộp đủ 3 đề 120 câu qua HTTP, xác nhận không lộ đáp án trước khi nộp, kiểm tra snapshot câu hỏi giữ nguyên sau khi sửa/reseed, retry nộp bài không đổi mastery, backup/restore khớp MD5 toàn bộ bảng. |
| **Release API & RBAC Proof** | [`apps/backend/test/release-proof.cjs`](../apps/backend/test/release-proof.cjs) | `release-proof` | Gọi HTTP thật qua middleware production cho **toàn bộ 82 operation v1** ([`api-operations.v1.json`](../apps/backend/docs/api-operations.v1.json)); kiểm tra 401 khi thiếu token, 403 khi Student gọi endpoint Instructor/Admin, thu hồi truy cập ngay khi Admin khóa tài khoản (`LOCKED`), chống chu trình DAG đồng thời, CRUD câu hỏi/khóa học và `AuditLog`. |
| **Concurrency & Load Test (50 submits)** | [`apps/backend/test/submit-load.mjs`](../apps/backend/test/submit-load.mjs) | `release-proof` | Bắn đồng thời **50 yêu cầu `POST /api/attempts/:id/submit`** cho cùng 1 người học + bắn đồng thời 50 retry cho cùng 1 attempt; đo `p50 / p95 / p99 / max latency`, xác nhận 0 lỗi, bộ đếm `attempts` tăng đúng 50 lần và Elo khớp chấm tuần tự (nhờ row lock + `pg_advisory_xact_lock`). |
| **Cross-Browser & Mobile E2E (28 runs)** | [`apps/frontend/tests/delivery.spec.ts`](../apps/frontend/tests/delivery.spec.ts) | `release-proof` | **7 kịch bản E2E × 4 trình duyệt** (`Chromium`, `Firefox`, `WebKit`, `iPhone 13 Mobile`): (1) trang chủ hiển thị metadata đề & khóa học thật, (2) học viên thấy ≥ 3 gợi ý → luyện tập → F5 khôi phục đáp án → nộp bài, (3) giảng viên CRUD câu hỏi qua UI, (4) học đúng thứ tự & khôi phục bài đang làm từ hồ sơ, (5) admin duyệt khóa học + xem thống kê/audit + kiểm tra không tràn ngang mobile, (6) xử lý lỗi HTTP 503 & nút Thử lại, (7) đi từ trang Mastery → chi tiết gợi ý → luyện tập. |
| **API Freeze, Audit & Container Smoke** | [`scripts/check-api-freeze.mjs`](../scripts/check-api-freeze.mjs), [`scripts/smoke-release-containers.mjs`](../scripts/smoke-release-containers.mjs) | `frontend-checks`, `release-proof` | Đối chiếu OpenAPI đang chạy với danh mục đóng băng 82 API v1; `npm audit --audit-level=high` cho cả backend & frontend; build Docker image production, chạy `seed` container, smoke test container và kiểm tra `Caddyfile`. |

### 1.5. Bảng truy vết tiêu chí nghiệm thu so với Proposal (Acceptance Criteria Matrix)

Đối chiếu trực tiếp bảng User Stories mục 3.2 trong Proposal (`group20_proposal.pdf`):

| ID | User Story & Tiêu chí nghiệm thu (Proposal) | Trạng thái | Bằng chứng kiểm thử / Ghi chú minh bạch |
| --- | --- | :---: | --- |
| **S1** | Đăng ký, đặt `targetScore`, làm bài placement quiz, ghi danh khóa học, học tiếp từ bài gần nhất (`Continue`), xem danh sách đang học/hoàn thành | **Đạt** | `attempts.service.spec.ts`, `learning.service.spec.ts`, `release-proof.cjs`, `delivery.spec.ts` (case #4: resume bài học đúng thứ tự & khôi phục attempt). |
| **S2** | Sinh đề luyện tập có giới hạn thời gian theo chủ đề/độ khó/thời lượng; timer & auto-submit; chấm điểm trọng số độ khó; xem phân tích theo chủ đề, thời gian mỗi câu & giải thích | **Đạt** | `attempts.service.spec.ts`, `scoring.spec.ts`, `passage-practice.spec.ts`, `assessment-proof.ts`, `delivery.spec.ts` (case #2). |
| **S3** | Nhận ≥ 3 gợi ý cá nhân hóa kèm lý do ngắn gọn; thay đổi số phút làm thay đổi số câu gợi ý; kiểm tra kiến thức tiên quyết | **Đạt** | `mastery.service.spec.ts` (36 tests), `elo.spec.ts` (6 tests), `release-proof.cjs` (assert `items.length >= 3`), `delivery.spec.ts` (case #2 & #7). |
| **T1** | Giảng viên tạo/sửa/ẩn khóa học, quản lý ngân hàng câu hỏi có gắn chủ đề/độ khó/giải thích, xem học viên và kết quả trong khóa mình phụ trách | **Đạt** | `questions.service.spec.ts`, `learning.service.spec.ts`, `release-proof.cjs`, `delivery.spec.ts` (case #3: Question CRUD). Lưu ý: chuyển trạng thái `DRAFT → PUBLISHED` do Admin duyệt nhằm kiểm soát chất lượng nội dung. |
| **A1** | Admin quản lý tài khoản (khóa/mở khóa, duyệt trạng thái), duyệt khóa học, xử lý report, xem thống kê hệ thống và audit log | **Đạt** | `management.service.spec.ts`, `release-proof.cjs` (kiểm tra tài khoản `LOCKED` bị 401 ngay lập tức), `delivery.spec.ts` (case #5: duyệt khóa + `MODERATE_COURSE` trong audit log). |
| **C1** | Xử lý báo cáo nội dung (`Report`), bình luận bài học, thông báo và đặt lại mật khẩu qua email | **Đạt một phần** | Quản lý & xử lý report nội dung đã hoàn thiện (`GET /api/admin/reports`, `PATCH /api/admin/reports/:id/resolve`). Các tính năng phụ trợ ngoài luồng cốt lõi (bình luận bài học, hệ thống notification, gửi email reset mật khẩu cần SMTP bên ngoài) chưa thuộc danh mục 82 API v1 đã đóng băng và được ghi nhận cho giai đoạn mở rộng. |
| **Overall** | Phân quyền RBAC (403 cho API trái phép), mật khẩu hash (`bcrypt`), không lưu secret trong repo, có bộ test tự động cho chấm điểm/gợi ý/phân quyền + luồng E2E đầy đủ | **Đạt** | `configure-app.spec.ts`, `release-env.test.mjs`, `seed-proof.ts`, `release-proof.cjs`, `delivery.spec.ts`, `ci.yml`. Lưu ý: việc triển khai trên domain/HTTPS công khai, xoay vòng secret và giám sát ngoài host là release gate vận hành bên ngoài repo (ghi chi tiết tại [`operations.md`](../apps/backend/docs/operations.md)). |

---

## Phần 2 — Đánh giá thành phần nâng cao (Advanced-Component Evaluation)

### 2.1. Tổng quan thuật toán & cấu hình Production

Thành phần nâng cao (Direction 2) kết hợp **mô hình Elo 1 phía theo từng chủ đề** và **Đồ thị tri thức tiên quyết (Prerequisite Knowledge Graph — DAG)** để điều phối chu trình liên tục *Assessment → Mastery Estimation → Prerequisite-Aware Recommendation → Adaptive Practice*:

- **Quy đổi độ khó câu hỏi** ([`elo.ts`](../apps/backend/src/mastery/elo.ts)):
  $$d_q \in [0, 1] \implies R_q = 800 + 1200 \cdot d_q \in [800, 2000]$$
- **Xác suất dự báo trả lời đúng**:
  $$P(\text{correct} \mid \theta_{u,t}, d_q) = \frac{1}{1 + 10^{(R_q - \theta_{u,t}) / 400}}$$
- **Cập nhật Elo theo từng câu đã chọn đáp án** (câu bỏ trống không cập nhật mastery; thực thi nguyên tử trong transaction kèm `pg_advisory_xact_lock` theo `userId`):
  $$\theta_{u,t} \leftarrow \theta_{u,t} + K \cdot \bigl(R - P(\text{correct} \mid \theta_{u,t}, d_q)\bigr), \quad \text{với } \theta_{\text{init}} = 1200,\; K = 32$$
- **Lọc điều kiện tiên quyết (Fail-Closed DAG)** ([`prerequisites.ts`](../apps/backend/src/mastery/prerequisites.ts)):
  - Đồ thị tiên quyết mặc định của V-ACT: `Toán → Logic - Suy luận → Suy luận khoa học`; `Tiếng Việt` và `Tiếng Anh` là chủ đề nền tảng độc lập.
  - Một chủ đề chỉ đạt `eligible = true` khi **mọi chủ đề tổ tiên** trong DAG đều có $\theta \ge 1300$ và không chứa chu trình (DFS lặp từ chối an toàn khi có chu trình ở bất kỳ nhánh tổ tiên nào).
- **Xếp hạng gợi ý & độ khó thích nghi** ([`mastery.service.ts`](../apps/backend/src/mastery/mastery.service.ts)):
  - Ưu tiên các chủ đề `eligible = true`, sau đó sắp tăng dần theo `masteryScore` (chủ đề yếu nhất lên đầu), tie-break theo `topicId`.
  - Số câu gợi ý theo thời gian sẵn có $m \in [1, 180]$ phút: $\min(\text{available}, \max(1, \lfloor m/2 \rfloor))$.
  - Dải độ khó thích nghi [`recommendedDifficultyRange`](../apps/backend/src/mastery/elo.ts): `< 1000 → [0, 0.5]`, `[1000, 1300) → [0.25, 0.75]`, `[1300, 1600) → [0.5, 1.0]`, `>= 1600 → [0.75, 1.0]`.

### 2.2. Dữ liệu thực nghiệm & Thiết kế đánh giá

Toàn bộ thực nghiệm được lập trình và tự kiểm chứng tại [`apps/backend/test/evaluate-recommendations.ts`](../apps/backend/test/evaluate-recommendations.ts) (seed cố định `2612026`, `n = 500` học viên mô phỏng/kịch bản — vượt xa mức tối thiểu 100 học viên trong Proposal).

#### Thống kê ngân hàng câu hỏi V-ACT thật (492 câu hỏi)

Ngân hàng câu hỏi được nạp trực tiếp từ 4 file ngân hàng và 3 đề minh họa năm 2024–2026 thông qua `readBanks()` và `readCatalog()`, sau đó **chia cố định 70% Tập lịch sử (History Pool) / 30% Tập kiểm tra giữ lại (Held-Out Pool)** theo từng chủ đề để loại trừ hoàn toàn rò rỉ câu hỏi:

| Chủ đề V-ACT | Tổng số câu | History Pool (70%) | Held-Out Pool (30%) | Độ khó min–max | Độ khó TB | `questionRating` TB |
| --- | ---: | ---: | ---: | :---: | ---: | ---: |
| Toán | 207 | 145 | 62 | 0.00 – 1.00 | 0.4758 | 1371 |
| Tiếng Việt | 85 | 59 | 26 | 0.25 – 0.75 | 0.4706 | 1365 |
| Tiếng Anh | 100 | 70 | 30 | 0.25 – 0.75 | 0.4800 | 1376 |
| Logic - Suy luận *(cần Toán)* | 40 | 28 | 12 | 0.50 – 1.00 | 0.7250 | 1670 |
| Suy luận khoa học *(cần Logic)* | 60 | 42 | 18 | 0.50 – 1.00 | 0.7250 | 1670 |
| **Tổng cộng** | **492** | **344** | **148** | **0.00 – 1.00** | **0.5338** | **1441** |

> **Nhận xét quan trọng về dữ liệu thật:** Các câu `Logic - Suy luận` và `Suy luận khoa học` trong ngân hàng V-ACT có độ khó trung bình cao hơn rõ rệt (`0.725`, tương đương rating `1670`) so với 3 chủ đề nền tảng (`0.471–0.480`, rating `1365–1376`). Điều này khiến tỷ lệ trả lời đúng thô (*raw accuracy*) ở các chủ đề nâng cao luôn bị kéo thấp hơn một cách hệ thống — đây chính là nguyên nhân khiến baseline B2 dễ xếp hạng lệch và vi phạm trình tự tiên quyết.

#### Các mô hình so sánh

1. **Random (Chance Floor)**: Xếp hạng ngẫu nhiên để định chuẩn sàn thống kê (với $K = 3$ trên $N = 5$ chủ đề, sàn ngẫu nhiên là `Precision@3 = 3/5 = 0.600`; trên $N = 12$ chủ đề con, sàn là `3/12 = 0.250`).
2. **B1 — Most-Attempted Topics** *(Proposal Baseline 1)*: Gợi ý các chủ đề học viên đã làm nhiều câu nhất.
3. **B2 — Lowest-Accuracy Topics** *(Proposal Baseline 2)*: Gợi ý các chủ đề có tỷ lệ trả lời đúng thô (`correct / attempts`) thấp nhất, bỏ qua độ khó câu hỏi và đồ thị tiên quyết.
4. **Elo-Only (Ablation, No DAG)**: Xếp hạng tăng dần theo Elo của hệ thống nhưng **tắt** cổng kiểm tra điều kiện tiên quyết — dùng để cô lập đóng góp riêng của Elo so với B2.
5. **Elo + Prerequisite DAG (Production)**: Thuật toán production đầy đủ trong [`MasteryService.recommendations()`](../apps/backend/src/mastery/mastery.service.ts).

#### Định nghĩa nhãn chuẩn (Ground Truth) & Chỉ số đánh giá

- Trên bài kiểm tra giữ lại **10 câu chưa từng thấy / chủ đề** từ `Held-Out Pool`, độ yếu theo chủ đề có hiệu chỉnh độ khó được tính hoàn toàn từ kết quả làm bài giữ lại:
  $$\text{Weakness}_{\text{adj}}(u, t) = \frac{1}{|H_t|} \sum_{q \in H_t} \Bigl(P(\text{correct} \mid 1400, d_q) - R_{u,q}\Bigr)$$
  Top-3 chủ đề yếu nhất nhận mức độ liên quan phân cấp $\text{rel} \in \{3, 2, 1\}$ (các chủ đề còn lại nhận `0`).
- **Precision@k**: tỷ lệ chủ đề nằm trong top-$k$ điểm yếu thực tế trên bài thi giữ lại.
- **NDCG@3**: đánh giá chất lượng xếp thứ tự top-3 theo công thức chuẩn:
  $$\text{DCG@3} = \sum_{i=1}^{3} \frac{2^{\text{rel}(r_i)} - 1}{\log_2(i + 1)}, \qquad \text{NDCG@3} = \frac{\text{DCG@3}}{\text{IDCG@3}}$$
- **PrereqViol@3**: tỷ lệ khuyến nghị trong top-3 có ít nhất một chủ đề tiên quyết tổ tiên mà năng lực thật $\theta^* < 1300$ (đo mức độ an toàn sư phạm).
- **Kiểm định ý nghĩa thống kê**: Paired t-test hai phía trên hiệu điểm từng học viên giữa mô hình đề xuất và B1 / B2 ($n = 500$), kèm khoảng tin cậy 95% (95% CI).

---

### 2.3. Kết quả chính — Danh mục thật 5 chủ đề V-ACT (`n = 500` học viên)

#### Kịch bản S1A (Chính): Điểm yếu đủ điều kiện tiên quyết, lịch sử luyện tập hỗn hợp độ khó

*Lịch sử gồm placement quiz (6 câu/chủ đề) + các buổi tự luyện thực tế có chênh lệch số lượt làm và độ khó (ví dụ học viên khá hay chọn bộ đề nâng cao `bank_adv100`, học viên yếu hay luyện bộ dễ hơn).*

| Mô hình | P@1 | P@2 | Precision@3 (±95% CI) | NDCG@3 (±95% CI) | PrereqViol@3 |
| --- | ---: | ---: | :---: | :---: | ---: |
| Random (Chance Floor) | 0.2240 | 0.4220 | 0.6027 ± 0.0178 | 0.5151 ± 0.0237 | 17.4% |
| B1: Most-Attempted Topics | 0.0740 | 0.2780 | 0.5520 ± 0.0178 | 0.3497 ± 0.0215 | 17.0% |
| B2: Lowest-Accuracy Topics | 0.2220 | 0.3990 | 0.5713 ± 0.0199 | 0.5392 ± 0.0231 | 27.0% |
| Elo-Only (Ablation, No DAG) | 0.5300 | 0.6110 | 0.6753 ± 0.0182 | 0.7334 ± 0.0195 | 18.8% |
| **Elo + Prerequisite DAG (Production)** | **0.6040** | **0.7160** | **0.8047 ± 0.0196** | **0.8070 ± 0.0195** | **0.0%** |

- **Mức cải thiện có ý nghĩa thống kê của Production (Elo + DAG)**:
  - So với **B1**: $\Delta\text{P@3} = +0.2527$ ($t = 19.43, p < 10^{-15}$), $\Delta\text{NDCG@3} = +0.4574$ ($t = 28.30, p < 10^{-15}$).
  - So với **B2**: $\Delta\text{P@3} = +0.2333$ ($t = 13.13, p < 10^{-15}$), $\Delta\text{NDCG@3} = +0.2678$ ($t = 16.12, p < 10^{-15}$), đồng thời giảm vi phạm tiên quyết từ **27.0% xuống 0.0%**.
- **Tách biệt đóng góp (Ablation)**: Riêng **Elo-Only** đã vượt B2 `+0.1941` NDCG@3 ($t = 18.34, p < 10^{-15}$), chứng minh hiệu quả của việc tính trọng số theo độ khó câu hỏi; bổ sung **Prerequisite DAG** tiếp tục tăng thêm `+0.1294` P@3, `+0.0736` NDCG@3 và triệt tiêu hoàn toàn vi phạm tiên quyết (`18.8% → 0.0%`).

#### Kịch bản S1B (Ablation): Điểm yếu thuần túy không xét tiên quyết (Unconstrained Weakness)

*Cùng lịch sử với S1A nhưng nhãn chuẩn chỉ xét top-3 điểm yếu trên cả 5 chủ đề bất kể học viên đã vững kiến thức nền hay chưa.*

| Mô hình | P@1 | P@2 | Precision@3 (±95% CI) | NDCG@3 (±95% CI) | PrereqViol@3 |
| --- | ---: | ---: | :---: | :---: | ---: |
| Random (Chance Floor) | 0.2260 | 0.4250 | 0.6033 ± 0.0173 | 0.5166 ± 0.0236 | 17.4% |
| B1: Most-Attempted Topics | 0.0760 | 0.2440 | 0.5087 ± 0.0166 | 0.3257 ± 0.0213 | 17.0% |
| B2: Lowest-Accuracy Topics | 0.2540 | 0.4840 | 0.6887 ± 0.0179 | 0.6115 ± 0.0217 | 27.0% |
| **Elo-Only (Ablation, No DAG)** | 0.5140 | **0.6470** | **0.7540 ± 0.0169** | **0.7635 ± 0.0188** | 18.8% |
| Elo + Prerequisite DAG (Production) | **0.5600** | 0.6390 | 0.6600 ± 0.0184 | 0.7273 ± 0.0212 | **0.0%** |

> **Phân tích đánh đổi (Trade-off):** Khi bỏ qua ràng buộc tiên quyết trong nhãn chuẩn, **Elo-Only** dẫn đầu toàn diện (`P@3 = 0.7540`, `NDCG@3 = 0.7635`, vượt B2 có ý nghĩa thống kê với $p = 5.98 \times 10^{-13}$). Phiên bản **Production (Elo + DAG)** vẫn đạt `P@1` cao nhất (`0.5600`) và vượt B2 `+0.1158` về `NDCG@3` ($t = 6.98, p = 3.0 \times 10^{-12}$), trong khi `P@3` giảm nhẹ có chủ đích (`0.6600` vs B2 `0.6887`, $\Delta = -0.0287, p = 0.0658$, không có ý nghĩa thống kê) vì hệ thống chủ động khóa `Logic` và `Suy luận khoa học` khi học viên chưa vững `Toán` (`< 1300`), đánh đổi để kéo vi phạm tiên quyết từ **27.0% về 0.0%**.

#### Kịch bản S1C (Chịu nhiễu trắc nghiệm 4 lựa chọn) & S1D (Đối chứng lịch sử đồng đều)

| Kịch bản | Mô hình | P@1 | P@3 (±95% CI) | NDCG@3 (±95% CI) | PrereqViol@3 | $\Delta$ NDCG@3 vs B2 ($p$) |
| --- | --- | ---: | :---: | :---: | ---: | :---: |
| **S1C — Noisy 4-Choice MCQ** *(25% đoán mò, 5% sai sót)* | B1: Most-Attempted | 0.1040 | 0.5673 ± 0.0180 | 0.4047 ± 0.0224 | 19.2% | — |
| | B2: Lowest-Accuracy | 0.1540 | 0.5320 ± 0.0178 | 0.4529 ± 0.0231 | 27.9% | — |
| | Elo-Only | 0.3740 | 0.6720 ± 0.0182 | 0.6592 ± 0.0225 | 17.8% | +0.2063 ($p < 10^{-15}$) |
| | **Elo + DAG (Prod)** | **0.4180** | **0.8327 ± 0.0181** | **0.7688 ± 0.0185** | **1.2%** | **+0.3159 ($p < 10^{-15}$)** |
| **S1D — Uniform History** *(12 câu ngẫu nhiên/chủ đề, không lệch lịch sử)* | B1: Most-Attempted | 0.0560 | 0.5013 ± 0.0180 | 0.3501 ± 0.0215 | 31.3% | — |
| | B2: Lowest-Accuracy | 0.2160 | 0.5653 ± 0.0206 | 0.5282 ± 0.0236 | 29.2% | — |
| | Elo-Only | 0.5100 | 0.6593 ± 0.0185 | 0.7081 ± 0.0212 | 20.2% | +0.1799 ($p < 10^{-15}$) |
| | **Elo + DAG (Prod)** | **0.5880** | **0.7927 ± 0.0207** | **0.7905 ± 0.0203** | **0.1%** | **+0.2622 ($p < 10^{-15}$)** |

- **S1C** khẳng định mô hình vẫn bền vững khi dữ liệu thực tế **không tuân theo phân phối logistic lý tưởng** (có xác suất đoán đúng 25% của đề trắc nghiệm 4 phương án). Tỷ lệ vi phạm tiên quyết tăng nhẹ từ `0.0%` lên `1.2%` do đoán mò đôi khi đẩy Elo ước lượng của `Toán` nhỉnh qua `1300` dù năng lực thật chưa đạt.
- **S1D** khẳng định ngay cả khi loại bỏ hoàn toàn sai lệch tần suất/độ khó luyện tập, Elo + DAG vẫn vượt B2 `+0.2622` NDCG@3 vì B2 vẫn bị nhiễu bởi chênh lệch độ khó vốn có của ngân hàng câu hỏi V-ACT giữa các môn (`0.725` vs `0.475`).

---

### 2.4. Kiểm thử khả năng mở rộng — 12 chủ đề con V-ACT (`S2A`, `S2B`)

Vì danh mục production hiện tại chỉ có $N = 5$ chủ đề nên `Precision@3` của đoán ngẫu nhiên vốn đã ở mức cao (`3/5 = 0.600`). Để chứng minh hiệu quả chọn top-3 trong không gian chi tiết hơn (nơi sàn ngẫu nhiên chỉ còn **`3/12 = 0.250`**), nhóm thực hiện thêm bài kiểm tra mở rộng gồm **12 chủ đề con** phân rã từ 5 phần thi V-ACT với DAG 3 tầng:

| Kịch bản | Mô hình | P@1 | P@2 | Precision@3 (±95% CI) | NDCG@3 (±95% CI) | PrereqViol@3 |
| --- | --- | ---: | ---: | :---: | :---: | ---: |
| **S2A — 12 Sub-Topics (Actionable)** | Random (Chance Floor) | 0.0820 | 0.1700 | 0.2487 ± 0.0188 | 0.2066 ± 0.0218 | 36.8% |
| | B1: Most-Attempted | 0.0220 | 0.0770 | 0.1833 ± 0.0179 | 0.1084 ± 0.0152 | 31.7% |
| | B2: Lowest-Accuracy | 0.0960 | 0.1550 | 0.2347 ± 0.0199 | 0.2140 ± 0.0232 | 48.4% |
| | Elo-Only (No DAG) | 0.2440 | 0.3180 | 0.3760 ± 0.0206 | 0.3940 ± 0.0267 | 39.2% |
| | **Elo + DAG (Production)** | **0.4160** | **0.5300** | **0.6300 ± 0.0265** | **0.6305 ± 0.0270** | **0.1%** |
| **S2B — 12 Sub-Topics (Unconstrained)** | Random (Chance Floor) | 0.0880 | 0.1640 | 0.2633 ± 0.0194 | 0.2077 ± 0.0217 | 36.8% |
| | B1: Most-Attempted | 0.0240 | 0.0570 | 0.1247 ± 0.0167 | 0.0821 ± 0.0149 | 31.7% |
| | B2: Lowest-Accuracy | 0.1080 | 0.2000 | 0.2927 ± 0.0207 | 0.2483 ± 0.0238 | 48.4% |
| | **Elo-Only (No DAG)** | 0.2480 | **0.3540** | **0.4433 ± 0.0216** | **0.4340 ± 0.0276** | 39.2% |
| | Elo + DAG (Production) | **0.2740** | 0.3340 | 0.3687 ± 0.0198 | 0.3983 ± 0.0271 | **0.1%** |

Trên bài toán 12 chủ đề con, **cả Elo-Only lẫn Elo + DAG đều vượt B1 và B2 có ý nghĩa thống kê rất mạnh** ($p \le 5.35 \times 10^{-7}$ ngay cả ở kịch bản không xét tiên quyết `S2B`, và $p < 10^{-15}$ ở `S2A`), đồng thời giảm tỷ lệ vi phạm tiên quyết từ **48.4% (B2)** xuống còn **0.1%**.

---

### 2.5. Chất lượng dự báo trực tuyến (Prequential), Khôi phục năng lực & Hiệu chuẩn Cold-Start

Đánh giá dự báo từng câu hỏi theo thứ tự thời gian trước khi cập nhật rating (*prequential evaluation*, không rò rỉ nhãn) trên toàn bộ **32,992 lượt trả lời** của `S1A` (tỷ lệ đúng thực tế `baseRate = 40.06%`):

| Mô hình dự báo | Brier Score *(↓ tốt)* | LogLoss *(↓ tốt)* | Accuracy@0.5 *(↑ tốt)* | Brier Skill vs B-0 |
| --- | ---: | ---: | ---: | ---: |
| B-0: Tỷ lệ đúng trung bình toàn cục | 0.2401 | 0.6733 | 59.94% | 0.0% |
| B-1: Độ khó tĩnh (`1 - difficulty`) | 0.1958 | 0.8471 | 67.43% | +18.4% |
| **Elo Production (`init = 1200, K = 32`)** | **0.2089** | **0.6253** | **68.35%** | **+13.0%** |
| Elo hiệu chuẩn tốt nhất trên lưới (`init = 1400, K = 48`) | **0.1813** | **0.5401** | **73.40%** | **+24.5%** |

- **Khôi phục năng lực thật (Ability Recovery trên 500 học viên × 5 chủ đề)**: Elo Production đạt tương quan **Pearson $r = 0.8659$**, `MAE = 158.1` điểm Elo, `RMSE = 189.9` điểm Elo (trên chuỗi 30 câu/chủ đề trong lưới hiệu chuẩn, `r = 0.9494`, `MAE = 107.2`).
- **Phân tích độ nhạy siêu tham số `(INITIAL_RATING, K)` (Cold-Start Calibration)**:

| Cấu hình (`init`, `K`) | Brier ↓ | LogLoss ↓ | Accuracy@0.5 ↑ | BSS vs B-0 | Ability $r$ (30 câu) | Ability MAE (30 câu) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `(1400, 48)` — Tối ưu Brier/LogLoss | **0.1813** | **0.5401** | **73.40%** | +24.5% | 0.9457 | 75.0 |
| `(1300, 48)` | 0.1856 | 0.5542 | 71.82% | +22.7% | 0.9462 | **74.7** |
| `(1400, 32)` | 0.1856 | 0.5511 | 73.38% | +22.7% | 0.9489 | 98.1 |
| `(1200, 48)` | 0.2000 | 0.5995 | 69.98% | +16.7% | 0.9465 | 80.1 |
| **`(1200, 32)` — Production hiện tại** | **0.2089** | **0.6253** | **68.35%** | **+13.0%** | **0.9494** | **107.2** |
| `(1200, 16)` | 0.2209 | 0.6609 | 67.26% | +8.0% | 0.9507 | 156.4 |

> **Giải thích thiết kế (Design Rationale):** Bảng lưới chỉ ra một phát hiện rất đáng giá: vì `questionRating` trung bình của ngân hàng câu hỏi là `1441`, việc khởi tạo `INITIAL_RATING = 1200` làm dự báo ở vài câu đầu hơi thận trọng (khiến Brier của `(1200, 32)` là `0.2089`, cao hơn `0.1813` của `(1400, 48)`). Tuy nhiên, production **cố ý giữ `INITIAL_RATING = 1200 < 1300`** để đảm bảo nguyên tắc **fail-closed cho điều kiện tiên quyết**: học viên mới chưa làm bài phải chứng minh năng lực đạt ngưỡng `1300` mới mở khóa các chủ đề nâng cao (`Logic`, `Suy luận khoa học`), thay vì mặc định đã mở khóa ngay từ đầu nếu đặt `init = 1400`. Hướng cải tiến tự nhiên cho phiên bản sau là dùng **$K$ giảm dần theo số lượt làm** (ví dụ $K = 48$ trong 15 câu placement đầu để hội tụ nhanh từ `1200`, sau đó giảm về $K = 24\text{–}32$ để ổn định).

### 2.6. Kiểm chứng chọn độ khó thích nghi (`recommendedDifficultyRange`)

Kiểm tra trên **2,000 mẫu học viên** ($\theta \in [900, 1850]$) chọn câu hỏi từ ngân hàng thật 492 câu, mục tiêu đưa câu hỏi vào vùng phát triển gần (*Zone of Proximal Development — ZPD*, $P(\text{correct}) \in [0.40, 0.75]$, tâm `0.55`):

| Phương pháp chọn độ khó | Tỷ lệ câu hỏi rơi vào ZPD `[0.40, 0.75]` | Sai lệch trung bình $\|P - 0.55\|$ |
| --- | ---: | ---: |
| Chọn ngẫu nhiên từ ngân hàng (Static Random) | 24.35% | 0.3140 |
| **Production `recommendedDifficultyRange(rating)`** | **38.20%** *(+56.9% tương đối)* | **0.2669** *(-15.0% sai lệch)* |

### 2.7. Hạn chế & Ghi nhận minh bạch (Limitations & Future Work)

1. **Giới hạn của dữ liệu mô phỏng**: Đúng như cam kết ở Proposal mục 4.3, các chỉ số `Precision@3` và `NDCG@3` ở trên được đo trên hồ sơ học viên mô phỏng; dù đã bổ sung kịch bản kiểm thử lệch mô hình (`S1C`: trắc nghiệm 4 lựa chọn có 25% đoán mò và 5% sai sót) và lịch sử đồng đều (`S1D`), kết quả mô phỏng vẫn phản ánh giả thiết sinh dữ liệu và chưa thay thế hoàn toàn log tương tác của người học thật.
2. **Độ mịn danh mục chủ đề hiện tại ($N = 5$)**: Với 5 chủ đề lớn theo cấu trúc đề V-ACT, sàn `Precision@3` ngẫu nhiên cao (`0.600`). Hệ thống sẽ phát huy lợi ích rõ nét nhất khi ngân hàng câu hỏi được gắn thẻ chi tiết hơn xuống các chủ đề con (như chứng minh ở `S2A/S2B` với $N = 12$, nơi `Precision@3` vượt gấp 2.68× so với B2).
3. **Cập nhật 1 phía cho độ khó câu hỏi**: Hiện tại production dùng Elo 1 phía (chỉ cập nhật $\theta_{u,t}$, giữ nguyên nhãn độ khó $d_q$ do giảng viên gán) vì hiệu chỉnh đồng thời $d_q$ đòi hỏi cỡ mẫu ≥ 100 học viên thật cho mỗi câu hỏi để tránh trôi tham số.
4. **Khảo sát thử nghiệm người dùng thật (Pilot 10–15 sinh viên)**: Phần đánh giá định tính mức độ hữu ích (thang 1–5) từ người học thật chưa có dữ liệu thu thập tự động trong kho mã nguồn. Nếu nhóm tiến hành khảo sát pilot trước buổi bảo vệ, kết quả tổng hợp sẽ được bổ sung trực tiếp vào mục này (hoặc trong Final Report PDF).

---

## Phần 3 — Hướng dẫn tái lập toàn bộ kết quả (Reproduction Guide)

Tất cả các lệnh chạy từ thư mục gốc repository (`Competency-assessment-test-preparation/`), yêu cầu Node.js ≥ `22.22.3`:

### 3.1. Tái lập kiểm thử không cần PostgreSQL (chạy ngay sau `npm ci`)

```powershell
# 1. Cài đặt phụ thuộc
npm ci --prefix apps/backend
npm ci --prefix apps/frontend

# 2. Chạy toàn bộ bộ kiểm chứng tĩnh, 160 unit tests, validate 492 câu hỏi, build & lint frontend
npm run verify

# 3. Chạy HTTP smoke E2E cho Backend
$env:JWT_SECRET = "local-smoke-test-secret"
npm --prefix apps/backend run test:e2e -- --runInBand

# 4. Chạy kiểm thử bộ sinh secret phát hành
node --test scripts/release-env.test.mjs

# 5. Tái lập toàn bộ thực nghiệm Precision@3, NDCG@3, Brier/LogLoss & xuất JSON/CSV
npm run eval:recommendations
```

### 3.2. Tái lập kiểm thử tích hợp PostgreSQL, tải 50 submit & Playwright E2E

```powershell
# Khởi động PostgreSQL 16 cục bộ (có quyền CREATE DATABASE)
docker compose up -d postgres
$env:TEST_DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/postgres?schema=public"

# Chạy các bộ chứng minh tích hợp DB, HTTP API & 50 concurrent submit
npm --prefix apps/backend run test:seed:integration
npm --prefix apps/backend run test:assessment:integration
npm --prefix apps/backend run test:release:integration

# Chạy E2E đa trình duyệt (Terminal 1 mở fixture API, Terminal 2 chạy Playwright)
npm --prefix apps/backend run test:release:integration -- --serve
# Terminal 2:
cd apps/frontend
npx playwright install chromium firefox webkit
npm run test:e2e
```
