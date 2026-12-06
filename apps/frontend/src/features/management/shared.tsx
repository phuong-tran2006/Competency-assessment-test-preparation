import { Link, useNavigate } from 'react-router-dom';
import { authService } from '../../services/auth.service';
import { useAuthStore } from '../../store/authStore';
import './management.css';

export interface PageData<T> { items: T[]; total: number; page: number; limit: number }
export interface Topic { id: string; name: string }
export interface ManagedCourse { id: string; title: string; description: string | null; status: 'DRAFT' | 'PUBLISHED' | 'HIDDEN'; _count: { enrollments: number; chapters: number } }
export function Pager({ page, total, limit = 10, onChange }: { page: number; total: number; limit?: number; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return <div className="manage-pager" aria-label="Phân trang"><span>{total} kết quả · Trang {page}/{pages}</span>
    <button disabled={page <= 1} onClick={() => onChange(page - 1)}>Trước</button>
    <button disabled={page >= pages} onClick={() => onChange(page + 1)}>Sau</button></div>;
}
export function RequestState({ loading, error, empty, retry, children }: { loading: boolean; error: string; empty?: string; retry: () => void; children: React.ReactNode }) {
  if (loading) return <p role="status" className="manage-state">Đang tải dữ liệu...</p>;
  if (error) return <div role="alert" className="manage-state manage-error"><p>{error}</p><button onClick={retry}>Thử lại</button></div>;
  if (empty) return <p className="manage-state">{empty}</p>;
  return <>{children}</>;
}
export function ManagementLayout({ title, tabs, active, onTab, children }: { title: string; tabs: { id: string; label: string }[]; active: string; onTab: (id: string) => void; children: React.ReactNode }) {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  return <div className="manage-shell"><aside className="manage-sidebar">
    <Link to="/" className="manage-brand">V-ACT</Link><p>{user?.fullName || user?.name || user?.email}</p>
    <nav aria-label="Quản lý">{tabs.map((tab) => <button key={tab.id} aria-current={active === tab.id ? 'page' : undefined} onClick={() => onTab(tab.id)}>{tab.label}</button>)}</nav>
    <button onClick={async () => { await authService.logout(); navigate('/login', { replace: true }); }}>Đăng xuất</button>
  </aside><main className="manage-main"><h1>{title}</h1>
    <details className="manage-help"><summary>Hướng dẫn sử dụng</summary><p>Chọn mục quản lý bên trái hoặc phía trên trên điện thoại. Dữ liệu được lưu khi máy chủ xác nhận thành công. Dùng nút Trước/Sau để xem các trang tiếp theo. Nếu kết nối lỗi, bấm Thử lại.</p></details>
    {children}</main></div>;
}
