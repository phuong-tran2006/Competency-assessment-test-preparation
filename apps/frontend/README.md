# Frontend V ACT

React, TypeScript và Vite. Xem [README dự án](../../README.md) để dựng backend/database và lấy tài khoản demo.

```powershell
npm ci
npm run dev
npm run build
npm run lint
```

API mặc định là `http://localhost:3000/api`. Có thể đặt `VITE_API_URL` trước khi build. Image production dùng `/api` cùng origin qua Caddy.

Student dùng `/profile`, `/recommendations` và `/courses`. Instructor dùng `/instructor`; admin dùng `/admin/dashboard`. Dữ liệu chức năng được đọc/ghi qua API thật, có phân quyền phía backend.

Hướng dẫn kiểm thử trình duyệt và kết quả hiện tại nằm trong [checklist M2](M2-W46-W47-checklist.md). `npm run test:e2e` cần fixture từ `test:release:integration -- --serve`; không chạy bộ test vào production.
