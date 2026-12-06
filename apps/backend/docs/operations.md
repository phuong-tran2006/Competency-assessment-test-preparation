# Runbook vận hành và checklist go live

Quy trình dành cho bản nộp cuối. Các kiểm tra tự động và kết quả cục bộ nằm ở backend-delivery.md. Những ô kiểm trên môi trường công khai cần người vận hành xác nhận; không tự coi chúng là đã hoàn thành.

## Chuẩn bị môi trường

Dùng VPS có Docker Compose hoặc chuyển các biến tương đương sang nhà cung cấp hosting. Frontend/backend có thể dùng dịch vụ hosting; không bắt buộc thuê máy chủ riêng. Cấu hình Compose đã kiểm tra cú pháp; Docker image build nằm trong CI.

1. Có hostname trỏ A/AAAA tới host. Mở TCP 80/443, UDP 443 nếu dùng HTTP/3. Database không public port.
2. Chọn tag release riêng; lưu image/tag bản trước. Không dùng lại tag cũ cho image khác.
3. Sinh secret riêng cho từng môi trường từ thư mục gốc:

```sh
node scripts/create-release-env.mjs staging staging.ten-mien.vn deploy/.env.staging
node scripts/create-release-env.mjs production thi.ten-mien.vn deploy/.env.production
```

Script tạo secret ngẫu nhiên riêng, không in giá trị và không ghi đè file. Không dùng domain ví dụ để triển khai thực tế. .env files và backups được gitignore; lưu bản cấu hình trong secret manager/nơi hạn chế quyền.

Database app dùng role vact, không có SUPERUSER/CREATEDB/CREATEROLE. POSTGRES_ADMIN_PASSWORD khác APP_DATABASE_PASSWORD. CORS chỉ cho origin HTTPS chính xác; JWT_EXPIRES_IN tối đa 1 ngày, mặc định 1 giờ. Production bootstrap từ chối secret placeholder.

## Triển khai bằng Compose

Từ thư mục gốc:

```sh
docker compose --env-file deploy/.env.production -f deploy/compose.yml config --quiet
docker compose --env-file deploy/.env.production -f deploy/compose.yml build backend frontend
docker compose --env-file deploy/.env.production -f deploy/compose.yml up -d database
docker compose --env-file deploy/.env.production -f deploy/compose.yml --profile maintenance run --rm seed
docker compose --env-file deploy/.env.production -f deploy/compose.yml up -d backend frontend gateway
docker compose --env-file deploy/.env.production -f deploy/compose.yml ps
```

Seed tạo backup before/ready có SHA-256 và audit. Lệnh lỗi phải được xử lý trước khi mở traffic. Caddy tự cấp/đổi chứng chỉ khi DNS/ports hợp lệ. Frontend dùng /api cùng origin.

Không public PostgreSQL/Redis. Compose hiện không cần Redis. Backup là named volume riêng; không dùng down -v trên môi trường có dữ liệu.

## Kiểm tra trước mở traffic

- [ ] CI type/build/unit/integration/audit/browser PASS ở commit chuẩn bị phát hành.
- [ ] Ghi release SHA/tag và image IDs; lưu cấu hình trước thay đổi.
- [ ] DNS, HTTPS/chứng chỉ và CORS đúng domain thật.
- [ ] Secret staging và production khác nhau, không còn credential demo.
- [ ] Seed production report PASS; mỗi đề 120 câu đúng cơ cấu; missingSnapshots=0.
- [ ] Backup before/ready và SHA-256 đã chuyển ra ngoài host, mã hóa và hạn chế truy cập.
- [ ] Restore vào DB mới thành công; đối chiếu số lượng/hash.
- [ ] /api/health trả HTTP 200 với status=ok, database=connected. DB hỏng phải trả 503.
- [ ] Student không gọi được API instructor/admin; locked user không tiếp tục dùng JWT.
- [ ] Kiểm tra đăng nhập, ghi danh/resume, làm bài, nộp, xem kết quả trên domain thật bằng tài khoản thử được cho phép.
- [ ] 50-submit report được review; số đo local không được dùng như SLA production.
- [ ] Bật monitoring, thử cảnh báo có người nhận.
- [ ] Người đại diện nhóm ký: __________ ; thời điểm: __________ ; release: __________ .

Chỉ đóng feature freeze sau khi staging acceptance đạt. Sau đó chỉ sửa lỗi; thay đổi contract phải qua review và cập nhật phiên bản/baseline có chủ ý.

## Monitoring và cảnh báo

```sh
docker compose --env-file deploy/.env.production -f deploy/compose.yml --profile monitoring up -d uptime
```

Uptime Kuma chỉ bind 127.0.0.1:3001. Truy cập qua SSH tunnel; tạo tài khoản admin ngay, thêm HTTP monitor cho trang chủ và JSON/keyword monitor /api/health (status=ok, database=connected). Cấu hình người nhận, gửi Test notification và ghi kết quả vào checklist.

Có workflow Production uptime chạy mỗi 5 phút khi repository variable UPTIME_BASE_URL đã được đặt. Secret ALERT_WEBHOOK_URL nhận JSON {text: "..."}; cần webhook tương thích. Khi chưa cấu hình URL, job được bỏ qua. GitHub schedule không phải cam kết thời gian thực; dùng thêm monitor ngoài máy triển khai.

Theo dõi 5xx, latency, PostgreSQL connections, transaction timeout, autosubmit errors và dung lượng backup. Rate limiter hiện theo IP/process; nhiều replicas cần limiter chung ở gateway. Không bật trust proxy cho mọi nguồn.

## Secret rotation

1. Lưu backup và cấu hình cũ trong nơi bảo mật. Sinh JWT_SECRET mới ngẫu nhiên >=32 ký tự trong secret manager; không đưa vào PR/log/chat.
2. Cập nhật đúng môi trường, restart/redeploy backend.
3. Kiểm tra token cũ bị 401 và đăng nhập mới hoạt động. Người dùng phải đăng nhập lại.
4. Với database password, đổi role password trước rồi cập nhật DATABASE_URL/app env đồng bộ. Đổi riêng biến POSTGRES_PASSWORD trên volume đã khởi tạo không đổi mật khẩu trong DB.
5. Seed giữ mật khẩu tài khoản đã tồn tại; muốn đổi mật khẩu user phải dùng quy trình quản trị riêng. Không dùng seed như lệnh reset password.
6. Ghi ai thực hiện, môi trường và thời điểm, không ghi giá trị secret.

## Sự cố và rollback

1. Dừng rollout, bật maintenance tại ingress; lưu thời điểm, release và lỗi đã che dữ liệu nhạy cảm.
2. Backup trạng thái sự cố trước thao tác phục hồi; giữ log và dữ liệu phát sinh.
3. Nếu schema tương thích: đổi RELEASE_TAG về tag image trước, dùng up -d --no-build backend frontend gateway; kiểm tra health và smoke.
4. Nếu phải phục hồi schema/data: tạo DB mới do role vact sở hữu. Đặt RESTORE_DATABASE_URL tới DB mới và chạy db:restore với backup before. Restore từ chối DB đã có bảng.
5. Đặt DATABASE_URL tới DB vừa phục hồi, chạy audit:assessment, đối chiếu hash/count; chỉ chuyển traffic khi đã duyệt.
6. Bản restore có thể mất dữ liệu sau backup. Người chịu trách nhiệm phải quyết định cách phục hồi/PITR trước chuyển traffic.
7. Kiểm tra các attempt còn dở, deadline, kết quả và mastery, rồi mới mở lại truy cập.

Để tắt dịch vụ, dùng docker compose stop. Không xóa volume dữ liệu/backup trong quy trình rollback.

## Phạm vi chưa thực hiện

Nhóm chưa cung cấp hosting/domain production hoặc người ký. Việc cấp HTTPS thật, đổi secret trên dịch vụ thật, gửi alert thật và production smoke chưa được xác nhận. Bộ cấu hình và kiểm tra cục bộ không thay thế các bước đó.
