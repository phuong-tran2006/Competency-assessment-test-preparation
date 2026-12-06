import { useState } from 'react';
import api from '../../services/api';
import { confirmDialog, toast } from '../../store/uiStore';
import { Pager, RequestState } from './shared';
import { errorText, useApi } from './request';
import type { PageData, Topic } from './shared';

interface Question { id: string; content: string; difficulty: number; topic: Topic; explanation?: string | null; topicId?: string; options?: { content: string; isCorrect: boolean }[] }
interface Draft { id?: string; content: string; explanation: string; topicId: string; difficulty: number; options: { content: string; isCorrect: boolean }[] }
const blank = (): Draft => ({ content: '', explanation: '', topicId: '', difficulty: 0.5, options: Array.from({ length: 4 }, (_, index) => ({ content: '', isCorrect: index === 0 })) });
export function QuestionBank() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [topicId, setTopicId] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const topics = useApi<PageData<Topic>>('/topics?limit=100');
  const questions = useApi<PageData<Question>>('/questions?page=' + page + '&limit=10&search=' + encodeURIComponent(query) + (topicId ? '&topicId=' + encodeURIComponent(topicId) : ''));
  async function edit(id: string) {
    setBusy(true); setError('');
    try {
      const { data } = await api.get<Question>('/questions/' + id + '/edit');
      setDraft({ id, content: data.content, explanation: data.explanation ?? '', topicId: data.topicId ?? data.topic.id,
        difficulty: data.difficulty, options: data.options!.map(({ content, isCorrect }) => ({ content, isCorrect })) });
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true); setError('');
    const { id, ...fields } = draft;
    try {
      const body = { ...fields, type: 'MULTIPLE_CHOICE', options: fields.options.map((option, order) => ({ ...option, order })) };
      if (id) await api.patch('/questions/' + id, body); else await api.post('/questions', body);
      setDraft(null); questions.refresh(); toast.success(id ? 'Đã cập nhật câu hỏi' : 'Đã tạo câu hỏi');
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!await confirmDialog({ title: 'Xóa câu hỏi?', message: 'Câu hỏi đã dùng trong đề hoặc bài làm sẽ được giữ lại để bảo toàn dữ liệu.', tone: 'danger', confirmLabel: 'Xóa' })) return;
    setBusy(true); setError('');
    try { await api.delete('/questions/' + id); if ((questions.data?.items.length ?? 0) === 1 && page > 1) setPage(page - 1); else questions.refresh(); toast.success('Đã xóa câu hỏi'); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  return <section><h2>Ngân hàng câu hỏi</h2>
    <p className="manage-muted">Chọn chủ đề, nhập ít nhất hai lựa chọn và đánh dấu đúng một đáp án. Độ khó từ 0 đến 1.</p>
    <form className="manage-toolbar" onSubmit={(event) => { event.preventDefault(); setPage(1); setQuery(search); }}>
      <input aria-label="Tìm câu hỏi" placeholder="Tìm nội dung câu hỏi..." value={search} onChange={(event) => setSearch(event.target.value)} />
      <button type="submit">Tìm kiếm</button>
      <select aria-label="Lọc chủ đề" value={topicId} onChange={(event) => { setTopicId(event.target.value); setPage(1); }}><option value="">Tất cả chủ đề</option>{topics.data?.items.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}</select>
      <button type="button" className="primary" disabled={busy} onClick={() => { setError(''); setDraft(blank()); }}>Thêm câu hỏi</button>
    </form>
    {error && <p className="manage-state manage-error" role="alert">{error}</p>}
    {draft && <form className="manage-form" onSubmit={save}><h2>{draft.id ? 'Sửa câu hỏi' : 'Câu hỏi mới'}</h2>
      <label>Nội dung câu hỏi<textarea required minLength={5} value={draft.content} onChange={(event) => setDraft({ ...draft, content: event.target.value })} /></label>
      <label>Chủ đề<select aria-label="Chủ đề" required value={draft.topicId} onChange={(event) => setDraft({ ...draft, topicId: event.target.value })}><option value="">Chọn chủ đề</option>{topics.data?.items.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}</select></label>
      {topics.error && <div role="alert">{topics.error}<button type="button" onClick={topics.refresh}>Tải lại chủ đề</button></div>}
      <label>Độ khó<input type="number" required min="0" max="1" step="0.05" value={draft.difficulty} onChange={(event) => setDraft({ ...draft, difficulty: Number(event.target.value) })} /></label>
      <fieldset><legend>Đáp án · Chọn nút tròn ở đáp án đúng</legend>{draft.options.map((option, index) => <div className="manage-option" key={index}>
        <input type="radio" aria-label={'Đáp án đúng ' + (index + 1)} name="correct" checked={option.isCorrect} onChange={() => setDraft({ ...draft, options: draft.options.map((item, i) => ({ ...item, isCorrect: i === index })) })} />
        <input type="text" aria-label={'Lựa chọn ' + (index + 1)} required value={option.content} onChange={(event) => setDraft({ ...draft, options: draft.options.map((item, i) => i === index ? { ...item, content: event.target.value } : item) })} />
        {draft.options.length > 2 && <button type="button" aria-label={'Bỏ lựa chọn ' + (index + 1)} onClick={() => { const options = draft.options.filter((_, i) => i !== index); if (!options.some((item) => item.isCorrect)) options[0].isCorrect = true; setDraft({ ...draft, options }); }}>Bỏ</button>}
      </div>)}</fieldset>
      {draft.options.length < 8 && <button type="button" onClick={() => setDraft({ ...draft, options: [...draft.options, { content: '', isCorrect: false }] })}>Thêm lựa chọn</button>}
      <label>Giải thích<textarea aria-label="Giải thích" value={draft.explanation} onChange={(event) => setDraft({ ...draft, explanation: event.target.value })} /></label>
      <div className="manage-actions"><button className="primary" disabled={busy || topics.loading}>Lưu câu hỏi</button><button type="button" disabled={busy} onClick={() => setDraft(null)}>Hủy</button></div>
    </form>}
    <RequestState {...questions} retry={questions.refresh} empty={questions.data?.items.length === 0 ? 'Chưa có câu hỏi phù hợp. Hãy tạo câu hỏi mới hoặc đổi bộ lọc.' : undefined}>
      <div className="manage-table"><table><thead><tr><th>Nội dung</th><th>Chủ đề / Độ khó</th><th>Thao tác</th></tr></thead><tbody>{questions.data?.items.map((question) => <tr key={question.id}><td>{question.content.replace(/<[^>]*>/g, ' ').slice(0, 240)}</td><td>{question.topic.name}<br />{question.difficulty}</td><td><div className="manage-actions"><button disabled={busy} onClick={() => edit(question.id)}>Sửa</button><button className="danger" disabled={busy} onClick={() => remove(question.id)}>Xóa</button></div></td></tr>)}</tbody></table></div>
    </RequestState><Pager page={page} total={questions.data?.total ?? 0} onChange={setPage} />
  </section>;
}
