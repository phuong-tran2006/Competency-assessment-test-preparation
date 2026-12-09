import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
const api = process.env.E2E_API_URL ?? 'http://127.0.0.1:3300/api';
async function login(page: Page, role: 'student' | 'instructor' | 'admin') {
  await page.goto('/login');
  await page.locator('input[type=email]').fill(role === 'student' ? 'learner@vact.com' : role + '@vact.com');
  await page.locator('input[type=password]').fill('admin123');
  const pending = page.waitForResponse((response) => response.url().includes('/auth/login') && response.request().method() === 'POST');
  await page.locator('form').evaluate((form: HTMLFormElement) => form.requestSubmit());
  expect((await pending).ok()).toBeTruthy();
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 15000 });
}
async function confirm(page: Page, name: string) {
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
}
test('public homepage uses live exam and course metadata', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByText('120 câu hỏi').first()).toBeVisible();
  const courses = await (await page.request.get(api + '/courses?limit=3')).json();
  expect(courses.items.length).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: courses.items[0].title, exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
test('student sees >=3 recommendations, resumes after reload and submits', async ({ page }) => {
  await login(page, 'student');
  await page.goto('/recommendations');
  const starts = page.getByRole('button', { name: /Bắt đầu luyện/ });
  await expect(starts.first()).toBeVisible(); expect(await starts.count()).toBeGreaterThanOrEqual(3);
  let created = 0; page.on('request', (request) => { if (request.method() === 'POST' && request.url() === api + '/attempts') created++; });
  await starts.first().click(); await expect(page).toHaveURL(/practice-topic\//);
  const attemptUrl = page.url();
  await expect(page.locator('input[type=radio]').first()).toBeVisible();
  const saved = page.waitForResponse((response) => response.request().method() === 'PUT' && response.url().includes('/answers/'));
  await page.locator('input[type=radio]').first().check(); await saved;
  await page.reload(); await expect(page.locator('input[type=radio]').first()).toBeChecked();
  expect(page.url()).toBe(attemptUrl); expect(created).toBe(1);
  await page.getByRole('button', { name: /NỘP BÀI/i }).first().click();
  await confirm(page, 'Nộp bài'); await expect(page).toHaveURL(/\/results\//);
  await expect(page.getByRole('heading', { name: /Kết quả/ }).first()).toBeVisible();
});
test('instructor question CRUD persists through API', async ({ page }, info) => {
  await login(page, 'instructor'); await page.goto('/instructor?tab=questions');
  const title = 'Câu hỏi kiểm chứng ' + info.project.name + ' ' + Date.now();
  await page.getByRole('button', { name: 'Thêm câu hỏi', exact: true }).click();
  await page.getByLabel('Nội dung câu hỏi').fill(title);
  await page.getByLabel('Chủ đề', { exact: true }).selectOption({ label: 'Toán' });
  for (let index = 1; index <= 4; index++) await page.getByLabel('Lựa chọn ' + index, { exact: true }).fill('Lựa chọn số ' + index);
  await page.getByRole('button', { name: 'Lưu câu hỏi', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Câu hỏi mới', exact: true })).toHaveCount(0);
  await page.getByLabel('Tìm câu hỏi').fill(title); await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  let row = page.getByRole('row').filter({ hasText: title }); await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Sửa', exact: true }).click();
  await page.getByLabel('Giải thích', { exact: true }).fill('Giải thích được lưu từ giao diện.');
  await page.getByRole('button', { name: 'Lưu câu hỏi', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sửa câu hỏi', exact: true })).toHaveCount(0);
  await page.reload(); row = page.getByRole('row').filter({ hasText: title });
  // Search filters are intentionally not persisted; locate the newest saved row.
  await expect(row).toHaveCount(1); await row.getByRole('button', { name: 'Sửa', exact: true }).click();
  await expect(page.getByLabel('Giải thích', { exact: true })).toHaveValue('Giải thích được lưu từ giao diện.');
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  await row.getByRole('button', { name: 'Xóa', exact: true }).click(); await confirm(page, 'Xóa');
  await expect(page.getByRole('row').filter({ hasText: title })).toHaveCount(0);
});
test('student resumes lessons in order and can recover a running attempt from profile', async ({ page }) => {
  await login(page, 'student');
  const token = await page.evaluate(() => JSON.parse(localStorage.getItem('auth-storage')!).state.token as string);
  const created = await page.request.post(api + '/attempts', { headers: { Authorization: 'Bearer ' + token }, data: { questionCount: 1, durationMin: 30 } });
  expect(created.status()).toBe(201);
  const runningId = (await created.json()).attemptId as string;
  await page.goto('/courses/course-1');
  await expect(page.getByText('Đã xong 1/3 bài học')).toBeVisible();
  await page.getByRole('link', { name: /^Tiếp tục:/ }).click();
  await expect(page).toHaveURL(/\/lessons\/lesson-2$/);
  await expect(page.getByRole('heading', { name: 'Bài 2: Các dạng giới hạn thường gặp', exact: true })).toBeVisible();
  await page.goto('/courses/course-1/lessons/lesson-3');
  await expect(page.getByText('Cần hoàn thành bài học trước', { exact: true })).toBeVisible();
  await page.goto('/profile'); await page.getByRole('button', { name: 'Bài đang làm dở', exact: true }).click();
  const resume = page.locator('a[href="/practice-topic/' + runningId + '"]');
  await expect(resume).toBeVisible(); await resume.click();
  await expect(page).toHaveURL(/practice-topic\//); await expect(page.locator('input[type=radio]').first()).toBeVisible();
});
test('admin approves a real draft course and reads audit/stats', async ({ page }, info) => {
  await login(page, 'admin');
  const token = await page.evaluate(() => JSON.parse(localStorage.getItem('auth-storage')!).state.token as string);
  const title = 'Khóa kiểm duyệt ' + info.project.name + ' ' + Date.now();
  const response = await page.request.post(api + '/courses', { headers: { Authorization: 'Bearer ' + token }, data: { title } });
  expect(response.status()).toBe(201);
  await page.goto('/admin/dashboard?tab=courses');
  const card = page.locator('article').filter({ hasText: title }); await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Duyệt xuất bản', exact: true }).click(); await confirm(page, 'Xác nhận');
  await expect(card).toContainText('PUBLISHED');
  await page.getByRole('button', { name: 'Thống kê và nhật ký', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Thống kê hệ thống', exact: true })).toBeVisible();
  await expect(page.getByText('MODERATE_COURSE').first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
});
test('recommendation and course progress states recover without showing false completion', async ({ page }) => {
  await login(page, 'student');
  let resume: (() => void) | undefined; let calls = 0;
  await page.route('**/api/users/me/recommendations?*', async (route) => {
    if (++calls === 1) { await new Promise<void>((resolve) => { resume = resolve; }); await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Tạm dừng phục vụ' }) }); }
    else await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], blocked: [], prerequisiteThreshold: 1300, minutes: 30 }) });
  });
  await page.goto('/recommendations'); await expect(page.getByText('Đang tải gợi ý luyện tập...')).toBeVisible();
  await expect.poll(() => !!resume).toBe(true); resume!();
  await expect(page.getByText('Tạm dừng phục vụ')).toBeVisible();
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByText('Hiện chưa có chủ đề đủ điều kiện luyện.')).toBeVisible();
  let progressCalls = 0;
  await page.route('**/api/courses/course-1/resume', async (route) => {
    if (++progressCalls === 1) await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Chưa đọc được tiến độ' }) });
    else await route.continue();
  });
  await page.goto('/courses/course-1');
  await expect(page.getByRole('alert')).toContainText('Chưa đọc được tiến độ');
  await expect(page.getByText('Đã xong khóa học • Luyện theo gợi ý')).toHaveCount(0);
  await page.getByRole('button', { name: 'Thử lại tiến độ', exact: true }).click();
  await expect(page.getByText('Đã xong 1/3 bài học')).toBeVisible();
});
test('student inspects mastery page and starts practice directly from recommendation detail', async ({ page }) => {
  await login(page, 'student');
  await page.goto('/mastery');
  await expect(page.getByRole('heading', { name: 'Mức độ thành thạo theo chủ đề', exact: true })).toBeVisible();
  const detailLinks = page.getByRole('link', { name: /Xem gợi ý chi tiết cho chủ đề/ });
  await expect(detailLinks.first()).toBeVisible();
  await detailLinks.first().click();
  await expect(page).toHaveURL(/\/recommendations\/.+/);
  await expect(page.getByRole('heading', { name: 'Kiến thức tiên quyết', exact: true })).toBeVisible();
  const startButton = page.getByRole('button', { name: /Bắt đầu luyện/ });
  if (await startButton.count()) {
    await startButton.click();
    await expect(page).toHaveURL(/\/practice-topic\/.+/);
    await expect(page.locator('input[type=radio]').first()).toBeVisible();
  }
});
