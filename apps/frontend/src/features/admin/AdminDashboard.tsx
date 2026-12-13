import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { confirmDialog, toast } from '../../store/uiStore';
import { ManagementLayout, Pager, RequestState } from '../management/shared';
import { errorText, useApi } from '../management/request';
import type { ManagedCourse, PageData } from '../management/shared';
import { QuestionBank } from '../management/QuestionBank';
import { TopicGraphPanel } from '../management/TopicGraphPanel';

type Status = 'ACTIVE' | 'PENDING' | 'LOCKED' | 'REJECTED';
interface SystemUser { id: string; fullName: string | null; email: string; role: string; status: Status }
function Users() {
  const [page, setPage] = useState(1);
  const users = useApi<PageData<SystemUser>>('/users?page=' + page + '&limit=10');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function update(user: SystemUser, status: Status) {
    if (!await confirmDialog({ title: 'Đổi trạng thái tài khoản?', message: user.email + ' → ' + status, confirmLabel: 'Xác nhận', tone: status === 'ACTIVE' ? 'default' : 'danger' })) return;
    setBusy(true); setError('');
    try { await api.patch('/users/' + user.id + '/status', { status }); users.refresh(); toast.success('Đã cập nhật tài khoản'); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  return <section><h2>Tài khoản người dùng</h2><p className="manage-muted">Duyệt giảng viên chờ kích hoạt hoặc khóa tài khoản vi phạm. Không thể tự vô hiệu hóa tài khoản quản trị đang dùng.</p>
    {error && <p role="alert" className="manage-state manage-error">{error}</p>}
    <RequestState {...users} retry={users.refresh} empty={users.data?.items.length === 0 ? 'Chưa có người dùng.' : undefined}>
      <div className="manage-table stack"><table><thead><tr><th>Họ tên / Email</th><th>Vai trò</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{users.data?.items.map((user) => <tr key={user.id}><td data-label="Họ tên / Email">{user.fullName || 'Chưa đặt tên'}<br /><span className="cell-email">{user.email}</span></td><td className="cell-nowrap" data-label="Vai trò">{user.role}</td><td className="cell-nowrap" data-label="Trạng thái">{user.status}</td><td data-label="Thao tác"><div className="manage-actions">
        {user.status === 'PENDING' || user.status === 'REJECTED' ? <><button disabled={busy} onClick={() => update(user, 'ACTIVE')}>Duyệt</button>{user.status === 'PENDING' && <button disabled={busy} onClick={() => update(user, 'REJECTED')}>Từ chối</button>}</> : <button disabled={busy} onClick={() => update(user, user.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE')}>{user.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}</button>}
      </div></td></tr>)}</tbody></table></div>
    </RequestState><Pager page={page} total={users.data?.total ?? 0} onChange={setPage} /></section>;
}
function Courses() {
  const [page, setPage] = useState(1);
  const data = useApi<PageData<ManagedCourse>>('/admin/courses?page=' + page + '&limit=10');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function moderate(course: ManagedCourse, status: ManagedCourse['status']) {
    if (!await confirmDialog({ title: status === 'PUBLISHED' ? 'Duyệt xuất bản khóa học?' : 'Đổi trạng thái khóa học?', message: course.title + ' → ' + status, confirmLabel: 'Xác nhận' })) return;
    setBusy(true); setError('');
    try { await api.patch('/admin/courses/' + course.id + '/status', { status }); data.refresh(); toast.success('Đã cập nhật khóa học'); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  return <section><h2>Duyệt khóa học</h2><p className="manage-muted">Kiểm tra nội dung trước khi xuất bản. Mọi lần đổi trạng thái đều được lưu trong nhật ký quản trị.</p>
    {error && <p role="alert" className="manage-state manage-error">{error}</p>}
    <RequestState {...data} retry={data.refresh} empty={data.data?.items.length === 0 ? 'Chưa có khóa học để duyệt.' : undefined}>
      {data.data?.items.map((course) => <article className="manage-card" key={course.id}><h3 className="font-bold">{course.title}</h3><p>{course.description}</p><p className="manage-muted">{course.status} · {course._count.enrollments} học viên</p><div className="manage-actions">
        <Link className="underline" to={'/courses/' + course.id}>Xem nội dung</Link>
        {(['PUBLISHED', 'DRAFT', 'HIDDEN'] as const).filter((status) => status !== course.status).map((status) => <button key={status} disabled={busy} onClick={() => moderate(course, status)}>{status === 'PUBLISHED' ? 'Duyệt xuất bản' : status === 'HIDDEN' ? 'Ẩn khóa học' : 'Chuyển bản nháp'}</button>)}
      </div></article>)}
    </RequestState><Pager page={page} total={data.data?.total ?? 0} onChange={setPage} /></section>;
}
interface Audit { id: string; action: string; details: string | null; createdAt: string; admin: { fullName: string | null } | null }
const labels = { users: 'Người dùng', courses: 'Khóa học', questions: 'Câu hỏi', submittedAttempts: 'Bài đã nộp', enrollments: 'Lượt ghi danh', unresolvedReports: 'Báo cáo chờ xử lý' };
function Stats() {
  const stats = useApi<Record<keyof typeof labels, number>>('/admin/stats');
  const [page, setPage] = useState(1);
  const audit = useApi<PageData<Audit>>('/admin/audit-logs?page=' + page + '&limit=10');
  return <section><h2>Thống kê hệ thống</h2><RequestState {...stats} retry={stats.refresh}>
    <div className="manage-stats">{stats.data && (Object.keys(labels) as (keyof typeof labels)[]).map((key) => <article key={key}>{labels[key]}<strong>{stats.data![key]}</strong></article>)}</div>
    </RequestState><h2>Nhật ký quản trị</h2><RequestState {...audit} retry={audit.refresh} empty={audit.data?.items.length === 0 ? 'Chưa có thao tác quản trị được ghi nhận.' : undefined}>
      <div className="manage-table"><table><thead><tr><th>Thời gian / Người thực hiện</th><th>Hành động</th><th>Chi tiết</th></tr></thead><tbody>{audit.data?.items.map((row) => <tr key={row.id}><td>{new Date(row.createdAt).toLocaleString('vi-VN')}<br />{row.admin?.fullName || 'Tài khoản không còn tồn tại'}</td><td>{row.action}</td><td>{row.details}</td></tr>)}</tbody></table></div>
    </RequestState><Pager page={page} total={audit.data?.total ?? 0} onChange={setPage} /></section>;
}
interface Report { id: string; reason: string; targetType: string; targetId: string; isResolved: boolean; createdAt: string }
function Reports() {
  const [page, setPage] = useState(1);
  const reports = useApi<PageData<Report>>('/admin/reports?page=' + page + '&limit=10');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function resolve(id: string) {
    if (!await confirmDialog({ title: 'Đánh dấu báo cáo đã xử lý?', confirmLabel: 'Đã xử lý' })) return;
    setBusy(true); setError('');
    try { await api.patch('/admin/reports/' + id + '/resolve'); reports.refresh(); toast.success('Đã xử lý báo cáo'); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  return <section><h2>Báo cáo nội dung</h2>{error && <p role="alert" className="manage-state manage-error">{error}</p>}
    <RequestState {...reports} retry={reports.refresh} empty={reports.data?.items.length === 0 ? 'Chưa có báo cáo nội dung.' : undefined}>
      {reports.data?.items.map((row) => <article className="manage-card" key={row.id}><p>{row.reason}</p><p className="manage-muted">{row.targetType}: {row.targetId} · {new Date(row.createdAt).toLocaleString('vi-VN')}</p>{row.isResolved ? <p>Đã xử lý</p> : <button disabled={busy} onClick={() => resolve(row.id)}>Đánh dấu đã xử lý</button>}</article>)}
    </RequestState><Pager page={page} total={reports.data?.total ?? 0} onChange={setPage} /></section>;
}
const tabs = [{ id: 'users', label: 'Người dùng' }, { id: 'courses', label: 'Duyệt khóa học' }, { id: 'questions', label: 'Ngân hàng câu hỏi' }, { id: 'topics', label: 'Đồ thị chủ đề' }, { id: 'reports', label: 'Báo cáo nội dung' }, { id: 'stats', label: 'Thống kê và nhật ký' }];
export function AdminDashboard() {
  const [params, setParams] = useSearchParams();
  const active = tabs.some((tab) => tab.id === params.get('tab')) ? params.get('tab')! : 'users';
  return <ManagementLayout title="Bảng điều khiển quản trị" tabs={tabs} active={active} onTab={(tab) => setParams({ tab })}>
    {active === 'users' && <Users />}{active === 'courses' && <Courses />}{active === 'questions' && <QuestionBank />}{active === 'topics' && <TopicGraphPanel />}{active === 'reports' && <Reports />}{active === 'stats' && <Stats />}
  </ManagementLayout>;
}
