import { useState } from 'react';
import api from '../../services/api';
import { confirmDialog, toast } from '../../store/uiStore';
import { errorText, useApi } from './request';
import { RequestState } from './shared';
import type { PageData } from './shared';

interface TopicSummary {
  id: string;
  name: string;
  description?: string | null;
  _count?: { questions: number; courseTopics: number; prerequisites: number };
}

interface TopicDetail {
  id: string;
  name: string;
  description?: string | null;
  prerequisites: Array<{ prerequisiteId: string; prerequisite: { id: string; name: string } }>;
  dependentTopics: Array<{ topicId: string; topic: { id: string; name: string } }>;
}

interface TopicGraphResponse {
  topicId: string;
  ancestors: Array<{ id: string; name: string; level: number }>;
  totalAncestors: number;
}

export function TopicGraphPanel() {
  const topics = useApi<PageData<TopicSummary>>('/topics?limit=100');
  const [selectedId, setSelectedId] = useState('');
  const activeId = selectedId || topics.data?.items[0]?.id || '';
  const detail = useApi<TopicDetail>(activeId ? `/topics/${encodeURIComponent(activeId)}` : null);
  const graph = useApi<TopicGraphResponse>(activeId ? `/topics/${encodeURIComponent(activeId)}/graph` : null);

  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [prereqId, setPrereqId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const allTopics = topics.data?.items ?? [];
  const directPrereqIds = new Set(detail.data?.prerequisites.map((p) => p.prerequisiteId) ?? []);
  const availablePrereqs = allTopics.filter((t) => t.id !== activeId && !directPrereqIds.has(t.id));

  async function createTopic(event: React.FormEvent) {
    event.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<TopicSummary>('/topics', {
        name: newName.trim(),
        ...(newDescription.trim() ? { description: newDescription.trim() } : {}),
      });
      setNewName('');
      setNewDescription('');
      setSelectedId(data.id);
      topics.refresh();
      toast.success('Đã tạo chủ đề mới', data.name);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function addPrerequisite(event: React.FormEvent) {
    event.preventDefault();
    if (!activeId || !prereqId) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/topics/${encodeURIComponent(activeId)}/prerequisites`, {
        prerequisiteId: prereqId,
      });
      setPrereqId('');
      topics.refresh();
      detail.refresh();
      graph.refresh();
      toast.success('Đã thêm kiến thức tiên quyết');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function removePrerequisite(prerequisiteId: string, name: string) {
    if (!activeId) return;
    const ok = await confirmDialog({
      title: 'Xóa quan hệ tiên quyết?',
      message: `Gỡ yêu cầu hoàn thành "${name}" trước chủ đề này?`,
      confirmLabel: 'Xóa',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    setError('');
    try {
      await api.delete(`/topics/${encodeURIComponent(activeId)}/prerequisites/${encodeURIComponent(prerequisiteId)}`);
      topics.refresh();
      detail.refresh();
      graph.refresh();
      toast.success('Đã xóa quan hệ tiên quyết');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>Đồ thị kiến thức & Tiên quyết</h2>
      <p className="manage-muted">
        Quản lý danh mục chủ đề và quan hệ kiến thức tiên quyết (DAG). Hệ thống tự động ngăn chu trình khi thêm cạnh mới.
      </p>

      {error && (
        <p role="alert" className="manage-state manage-error">
          {error}
        </p>
      )}

      <form className="manage-form" onSubmit={createTopic}>
        <h3>Thêm chủ đề kiến thức</h3>
        <label>
          Tên chủ đề
          <input
            required
            minLength={2}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="Ví dụ: Toán - Đạo hàm"
          />
        </label>
        <label>
          Mô tả (tùy chọn)
          <input
            value={newDescription}
            onChange={(event) => setNewDescription(event.target.value)}
            placeholder="Nội dung trọng tâm của chủ đề"
          />
        </label>
        <div className="manage-actions">
          <button className="primary" type="submit" disabled={busy}>
            Tạo chủ đề
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              topics.refresh();
              detail.refresh();
              graph.refresh();
            }}
          >
            Làm mới
          </button>
        </div>
      </form>

      <RequestState
        {...topics}
        retry={topics.refresh}
        empty={allTopics.length === 0 ? 'Chưa có chủ đề nào trong hệ thống.' : undefined}
      >
        <div className="manage-card">
          <label>
            Chọn chủ đề để xem đồ thị tiên quyết
            <select
              aria-label="Chọn chủ đề"
              value={activeId}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setPrereqId('');
                setError('');
              }}
            >
              {allTopics.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.name} ({topic._count?.questions ?? 0} câu • {topic._count?.prerequisites ?? 0} tiên quyết)
                </option>
              ))}
            </select>
          </label>

          {detail.data && (
            <div style={{ marginTop: '1rem' }}>
              <h3>Tiên quyết trực tiếp của "{detail.data.name}"</h3>
              {detail.data.prerequisites.length === 0 ? (
                <p className="manage-muted">Chủ đề nền tảng — chưa có kiến thức tiên quyết.</p>
              ) : (
                <ul>
                  {detail.data.prerequisites.map((row) => (
                    <li
                      key={row.prerequisiteId}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.5rem' }}
                    >
                      <span>{row.prerequisite.name}</span>
                      <button
                        type="button"
                        className="danger"
                        disabled={busy}
                        onClick={() => removePrerequisite(row.prerequisiteId, row.prerequisite.name)}
                      >
                        Gỡ tiên quyết
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={addPrerequisite} style={{ marginTop: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <select
                  aria-label="Chọn chủ đề tiên quyết"
                  value={prereqId}
                  onChange={(event) => setPrereqId(event.target.value)}
                  disabled={busy || availablePrereqs.length === 0}
                >
                  <option value="">-- Chọn kiến thức cần nắm trước --</option>
                  {availablePrereqs.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
                </select>
                <button type="submit" className="primary" disabled={busy || !prereqId}>
                  Thêm tiên quyết
                </button>
              </form>

              {graph.data && (
                <div style={{ marginTop: '1rem' }}>
                  <h3>Chuỗi tiên quyết đầy đủ (bắc cầu: {graph.data.totalAncestors})</h3>
                  {graph.data.ancestors.length === 0 ? (
                    <p className="manage-muted">Không có chủ đề tổ tiên.</p>
                  ) : (
                    <ul>
                      {graph.data.ancestors.map((ancestor) => (
                        <li key={ancestor.id}>
                          Tầng {ancestor.level}: <strong>{ancestor.name}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {detail.data.dependentTopics.length > 0 && (
                <div style={{ marginTop: '1rem' }}>
                  <h3>Chủ đề mở khóa tiếp theo</h3>
                  <ul>
                    {detail.data.dependentTopics.map((dep) => (
                      <li key={dep.topicId}>{dep.topic.name}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </RequestState>
    </section>
  );
}
