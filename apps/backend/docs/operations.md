# Runbook backend và checklist go-live

Tài liệu cho người vận hành backend. Đây là quy trình đề xuất, không phải xác nhận đã triển khai hay ký duyệt.

## Release gate

- [ ] Typecheck/build/unit/integration/validate bank PASS, lưu artifact và commit SHA.
- [ ] Regression API login, phân quyền student/instructor/admin, khóa tài khoản đang giữ JWT.
- [ ] Đủ câu hỏi từng exam, snapshot/điểm/mastery audit sạch.
- [ ] Hai submit cùng attempt không cập nhật Elo lặp; 50 submit cùng user không mất cập nhật.
- [ ] FE chạy được khi metadata không còn chứa nội dung lesson/material; content API trả 401/403 đúng.
- [ ] Browser E2E trên staging và production smoke với dữ liệu được cho phép.
- [ ] Cấu hình HTTPS, database TLS theo provider; không public port DB/Redis.
- [ ] Secret riêng production, JWT_SECRET ngẫu nhiên >=32 ký tự; JWT_EXPIRES_IN hữu hạn (ví dụ 1h).
- [ ] CORS_ORIGINS là danh sách origin FE chính xác, không wildcard; PORT do nền tảng cấp.
- [ ] Backend đặt sau ingress tin cậy. Rate limiter hiện theo IP/process; nhiều replicas phải dùng gateway/shared limiter. Không trust toàn bộ X-Forwarded-For.
- [ ] Header bảo mật được kiểm tra qua HTTPS. Code có header cơ bản, chưa sử dụng package Helmet.
- [ ] Backup before/ready cùng SHA-256 được lưu ngoài host, mã hóa và hạn chế quyền truy cập.
- [ ] Monitoring/uptime alert được thử thật, có người nhận và quy trình trực sự cố.
- [ ] Người chịu trách nhiệm ký duyệt: __________ ; thời điểm: __________ .

## Deploy

1. Xác nhận môi trường/DB đích bằng secret manager, không đưa connection URL vào log/chat.
2. Chạy pipeline kiểm chứng trên DB tạm, không dùng production làm integration target.
3. Bật maintenance mode nếu seed/migration cần thay đổi dữ liệu.
4. Dùng quy trình `seed:production` trong README (backup trước migration, migrate deploy, transaction seed, audit, backup cuối). Không dùng db push/reset.
5. Build và khởi chạy `npm run start:prod`, kiểm tra đường dẫn artifact dist phù hợp cấu hình build hiện hành trước release.
6. Kiểm tra HTTP /api/health: chỉ PASS khi body.status=ok và database=connected. Endpoint hiện có thể trả 200 khi degraded; monitor phải kiểm tra nội dung, không chỉ status code.
7. Smoke login, mastery, recommendations, tạo attempt và submit bằng tài khoản thử được phê duyệt. Xóa dữ liệu thử chỉ theo quy trình được chủ hệ thống duyệt.
8. Mở traffic; theo dõi lỗi 5xx, latency, pool DB, timeout transaction và tác vụ autosubmit.

## Sự cố và rollback

- Ghi release SHA, thời điểm, phạm vi, request ID nếu có; không ghi token/mật khẩu hoặc nội dung trả lời cá nhân vào báo cáo công khai.
- Dừng rollout, chuyển maintenance; lưu backup sự cố để không mất bằng chứng/dữ liệu mới.
- Nếu chỉ rollback binary và schema tương thích: triển khai lại artifact trước đó, kiểm tra smoke/health.
- Nếu cần rollback dữ liệu/schema: restore backup trước release vào DB mới chưa có bảng bằng db:restore, audit và đối chiếu count/hash, rồi chuyển connection theo phê duyệt. Không restore đè DB đang có bảng.
- Restore có thể mất dữ liệu phát sinh sau backup; phải quyết định chấp nhận mất dữ liệu hoặc phục hồi bằng PITR với người có thẩm quyền trước khi chuyển traffic.
- Sau rollback: kiểm tra attempt đang làm/deadline, kết quả và mastery cùng nhất quán; mở traffic sau xác nhận.

## Hạn chế hiện tại

Chưa cấu hình provider/domain/centralized logging/alert thực tế. Chưa đo tải hay diễn tập rollback. Không có tuyên bố coverage/production PASS cho các thay đổi mới. Swagger UI và schemas DTO đầy đủ vẫn là đầu việc mở. Ghi trạng thái thực thi tại backend-delivery.md và artifact CI sau khi chạy được công cụ.
