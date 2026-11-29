import { Controller, Get, Header } from '@nestjs/common';
const routes: [string, string, string][] = [
  ['post', '/auth/register', 'Đăng ký'], ['post', '/auth/login', 'Đăng nhập'],
  ['get', '/users/me', 'Hồ sơ'], ['patch', '/users/me', 'Sửa hồ sơ'], ['get', '/users', 'Admin: danh sách tài khoản'],
  ['get', '/exams', 'Danh sách đề'], ['get', '/exams/{id}', 'Chi tiết đề'],
  ['get', '/questions', 'Ngân hàng câu hỏi'], ['post', '/questions', 'Tạo câu hỏi'], ['patch', '/questions/{id}', 'Sửa câu hỏi'], ['delete', '/questions/{id}', 'Xóa câu hỏi'],
  ['get', '/topics', 'Chủ đề'], ['post', '/topics/{id}/prerequisites', 'Thêm kiến thức tiên quyết'],
  ['post', '/attempts', 'Bắt đầu làm bài'], ['put', '/attempts/{id}/answers/{questionId}', 'Lưu đáp án'], ['post', '/attempts/{id}/submit', 'Nộp bài (idempotent)'], ['get', '/attempts/history', 'Lịch sử'], ['get', '/attempts/{id}', 'Khôi phục bài làm'], ['get', '/attempts/{id}/results', 'Kết quả'],
  ['get', '/users/me/mastery', 'Mastery theo chủ đề'], ['get', '/users/me/mastery/{topicId}', 'Mastery một chủ đề'],
  ['get', '/users/me/recommendations', 'Đề xuất luyện tập'], ['get', '/users/me/recommendations/{topicId}', 'Đề xuất chi tiết'],
  ['get', '/mastery/me', 'Alias mastery'], ['get', '/mastery/recommendations', 'Alias recommendation'],
  ['get', '/courses', 'Danh sách khóa học'], ['get', '/courses/{id}', 'Metadata khóa học'],
  ['post', '/courses/{id}/enroll', 'Ghi danh'], ['get', '/users/me/enrollments', 'Khóa học đã ghi danh'], ['get', '/courses/{id}/resume', 'Tiếp tục học'], ['get', '/lessons/{id}', 'Đọc bài học có kiểm tra prerequisite'], ['post', '/lessons/{id}/complete', 'Hoàn thành bài học'],
  ['get', '/admin/stats', 'Admin: thống kê'], ['get', '/admin/audit-logs', 'Admin: nhật ký'], ['get', '/admin/reports', 'Admin: báo cáo'], ['patch', '/admin/reports/{id}/resolve', 'Xử lý báo cáo'], ['get', '/admin/courses', 'Admin: khóa học'], ['patch', '/admin/courses/{id}/status', 'Duyệt khóa học'],
  ['get', '/instructor/courses', 'Khóa học của giảng viên'], ['get', '/instructor/courses/{id}/students', 'Học viên'], ['get', '/instructor/courses/{id}/results', 'Kết quả theo chủ đề khóa học'], ['get', '/health', 'Sức khỏe dịch vụ'],
];
export const apiContract = {
  openapi: '3.0.3', info: { title: 'Assessment API', version: '1.0.0', description: 'Core learning API. See backend/docs for policies and release verification requirements.' },
  servers: [{ url: '/api' }],
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  paths: routes.reduce((paths, [method, path, summary]) => {
    const parameters: any[] = [...path.matchAll(/\{(\w+)\}/g)].map((match) => ({ name: match[1], in: 'path', required: true, schema: { type: 'string' } }));
    if (path.includes('recommendations')) parameters.push({ name: 'minutes', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 180, default: 30 } });
    if (path.startsWith('/admin/') || path.startsWith('/instructor/')) parameters.push({ name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } }, { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } });
    const operation: any = { summary, parameters, security: path.startsWith('/auth/') || path === '/health' ? [] : [{ bearerAuth: [] }], responses: { '200': { description: 'Thành công' }, '400': { description: 'Dữ liệu không hợp lệ' }, '401': { description: 'Chưa xác thực' }, '403': { description: 'Không đủ quyền/prerequisite' }, '404': { description: 'Không tìm thấy' }, '429': { description: 'Quá nhiều yêu cầu' } } };
    if (method === 'post') operation.responses['201'] = { description: 'Thành công' };
    if (['post', 'patch', 'put'].includes(method) && !path.endsWith('/submit') && !path.endsWith('/enroll') && !path.endsWith('/complete')) operation.requestBody = { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: true } } } };
    paths[path] ??= {}; paths[path][method] = operation; return paths;
  }, {} as Record<string, Record<string, unknown>>),
};
@Controller()
export class ApiContractController {
  @Get('openapi.json') contract() { return apiContract; }
  @Get('docs') @Header('Content-Type', 'text/html; charset=utf-8') docs() {
    return '<!doctype html><html lang="vi"><meta charset="utf-8"><title>Assessment API</title><h1>Assessment API</h1><p>OpenAPI 3: <a href="openapi.json">openapi.json</a>. Import vào Swagger Editor hoặc Postman để thử API. Đây là danh mục API, không phải Swagger UI.</p><pre>' + routes.map(([method, path, summary]) => method.toUpperCase() + ' /api' + path + ' — ' + summary).join('\n') + '</pre></html>';
  }
}
