import { useState } from 'react';
import api from '../../services/api';
import { confirmDialog, toast } from '../../store/uiStore';
import { Pager, RequestState } from './shared';
import { errorText, useApi } from './request';
import type { ManagedCourse, PageData, Topic } from './shared';

export function InstructorCourses() {
  const [page, setPage] = useState(1);
  const courses = useApi<PageData<ManagedCourse>>('/instructor/courses?page=' + page + '&limit=10');
  const topics = useApi<PageData<Topic>>('/topics?limit=100');
  const [draft, setDraft] = useState<{ id?: string; title: string; description: string; topicIds: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function edit(course: ManagedCourse) {
    setBusy(true); setError('');
    try {
      const { data } = await api.get<{ courseTopics: { topicId: string }[] }>('/courses/' + course.id + '/edit');
      setDraft({ id: course.id, title: course.title, description: course.description ?? '', topicIds: data.courseTopics.map((row) => row.topicId) });
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (!draft) return;
    setBusy(true); setError('');
    try {
      const { id, ...body } = draft;
      if (id) await api.patch('/courses/' + id, body); else await api.post('/courses', body);
      setDraft(null); courses.refresh(); toast.success('Đã lưu khóa học', 'Quản trị viên sẽ duyệt trước khi xuất bản.');
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  async function remove(course: ManagedCourse, hide = false) {
    if (!await confirmDialog({ title: hide ? 'Ẩn khóa học?' : 'Xóa khóa học?', message: 'Khóa học có học liệu hoặc học viên không thể xóa. Bạn có thể ẩn khóa học.', confirmLabel: hide ? 'Ẩn' : 'Xóa', tone: 'danger' })) return;
    setBusy(true); setError('');
    try {
      if (hide) await api.patch('/courses/' + course.id, { status: 'HIDDEN' }); else await api.delete('/courses/' + course.id);
      if (!hide && courses.data?.items.length === 1 && page > 1) setPage(page - 1); else courses.refresh();
      toast.success(hide ? 'Đã ẩn khóa học' : 'Đã xóa khóa học');
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  return <section><h2>Khóa học của tôi</h2><p className="manage-muted">Khóa mới ở trạng thái bản nháp. Chỉ quản trị viên được duyệt xuất bản.</p>
    <div className="manage-toolbar"><button className="primary" onClick={() => { setError(''); setDraft({ title: '', description: '', topicIds: [] }); }}>Tạo khóa học</button><button onClick={courses.refresh}>Làm mới</button></div>
    {error && <p role="alert" className="manage-state manage-error">{error}</p>}
    {draft && <form className="manage-form" onSubmit={save}><h2>{draft.id ? 'Sửa khóa học' : 'Khóa học mới'}</h2>
      <label>Tên khóa học<input required minLength={3} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
      <label>Mô tả<textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
      <fieldset><legend>Chủ đề của khóa học</legend>{topics.data?.items.map((topic) => <label key={topic.id} style={{ display: 'flex', alignItems: 'center' }}><input type="checkbox" checked={draft.topicIds.includes(topic.id)} onChange={(event) => setDraft({ ...draft, topicIds: event.target.checked ? [...draft.topicIds, topic.id] : draft.topicIds.filter((id) => id !== topic.id) })} />{topic.name}</label>)}</fieldset>
      {topics.error && <div role="alert">{topics.error}<button type="button" onClick={topics.refresh}>Tải lại chủ đề</button></div>}
      <div className="manage-actions"><button className="primary" disabled={busy || topics.loading}>Lưu khóa học</button><button type="button" disabled={busy} onClick={() => setDraft(null)}>Hủy</button></div>
    </form>}
    <RequestState {...courses} retry={courses.refresh} empty={courses.data?.items.length === 0 ? 'Chưa có khóa học. Bấm Tạo khóa học để bắt đầu.' : undefined}>
      {courses.data?.items.map((course) => <article key={course.id} className="manage-card"><h3 className="font-bold">{course.title}</h3><p>{course.description}</p><p className="manage-muted">{course.status} · {course._count.enrollments} học viên · {course._count.chapters} chương</p><div className="manage-actions"><button disabled={busy} onClick={() => edit(course)}>Sửa</button><button disabled={busy || course.status === 'HIDDEN'} onClick={() => remove(course, true)}>Ẩn</button><button className="danger" disabled={busy} onClick={() => remove(course)}>Xóa</button></div></article>)}
    </RequestState><Pager page={page} total={courses.data?.total ?? 0} onChange={setPage} />
  </section>;
}
interface StudentRow { id: string; enrolledAt: string; user: { fullName: string | null; email: string } }
interface ResultRow { attemptId: string; topicId: string; correct: number; total: number; weightedScore: number; timeSpent: number; topic: { name: string }; attempt: { submittedAt: string; user: { fullName: string | null } } }
function CourseResults({ courseId }: { courseId: string }) {
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState<'students' | 'results'>('students');
  const data = useApi<PageData<StudentRow | ResultRow>>('/instructor/courses/' + courseId + '/' + kind + '?page=' + page + '&limit=10');
  return <><div className="manage-toolbar"><button aria-pressed={kind === 'students'} onClick={() => { setKind('students'); setPage(1); }}>Danh sách học viên</button><button aria-pressed={kind === 'results'} onClick={() => { setKind('results'); setPage(1); }}>Kết quả học viên</button></div>
    <p className="manage-muted">Kết quả là tổng hợp chủ đề liên quan khóa học của học viên đã ghi danh; không phải điểm một bài thi riêng của khóa.</p>
    <RequestState {...data} retry={data.refresh} empty={data.data?.items.length === 0 ? 'Chưa có dữ liệu. Học viên cần ghi danh và nộp bài để xuất hiện kết quả.' : undefined}>
      <div className="manage-table"><table><thead><tr><th>Học viên</th><th>{kind === 'students' ? 'Email' : 'Chủ đề / Đúng'}</th><th>{kind === 'students' ? 'Ngày ghi danh' : 'Thời gian / Ngày nộp'}</th></tr></thead><tbody>{data.data?.items.map((row) => 'user' in row ? <tr key={row.id}><td>{row.user.fullName || 'Học viên'}</td><td>{row.user.email}</td><td>{new Date(row.enrolledAt).toLocaleDateString('vi-VN')}</td></tr> : <tr key={row.attemptId + row.topicId}><td>{row.attempt.user?.fullName || 'Học viên'}</td><td>{row.topic.name} · {row.correct}/{row.total}</td><td>{row.timeSpent} giây · {new Date(row.attempt.submittedAt).toLocaleDateString('vi-VN')}</td></tr>)}</tbody></table></div>
    </RequestState><Pager page={page} total={data.data?.total ?? 0} onChange={setPage} /></>;
}
export function InstructorStudents() {
  const courses = useApi<PageData<ManagedCourse>>('/instructor/courses?limit=100');
  const [selected, setSelected] = useState('');
  const courseId = selected || courses.data?.items[0]?.id;
  return <section><h2>Học viên và kết quả</h2><RequestState {...courses} retry={courses.refresh} empty={courses.data?.items.length === 0 ? 'Hãy tạo khóa học và ghi danh học viên trước khi xem kết quả.' : undefined}>
    <label>Chọn khóa học <select aria-label="Chọn khóa học" value={courseId ?? ''} onChange={(event) => setSelected(event.target.value)}>{courses.data?.items.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
    {courseId && <CourseResults key={courseId} courseId={courseId} />}
  </RequestState></section>;
}
