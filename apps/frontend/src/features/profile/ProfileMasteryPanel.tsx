import { errorText } from '../management/request';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { learningService } from '../../services/learning.service';
import type { MasteryItem } from '../../services/learning.service';
import { toast } from '../../store/uiStore';
import { eloToVactSubject, masteryProgressPercent, vactProgressPercent, VACT_TOTAL } from '../../utils/score';

function polarToCartesian(cx: number, cy: number, r: number, angle: number) {
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
}

function radarPath(values: number[]): string {
  const cx = 120;
  const cy = 120;
  const maxR = 90;
  const points = values.map((value, index) => {
    const angle = (Math.PI * 2 * index) / values.length - Math.PI / 2;
    const radius = Math.max(0, Math.min(1, value)) * maxR;
    return polarToCartesian(cx, cy, radius, angle);
  });
  return `M ${points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' L ')} Z`;
}

export const ProfileMasteryPanel = ({ targetScore = null }: { targetScore?: number | null }) => {
  const [items, setItems] = useState<MasteryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    learningService
      .getMastery()
      .then(setItems)
      .catch((err) => {
        console.error('Lỗi tải mastery trong hồ sơ:', err);
        setError(
          errorText(err),
        );
      })
      .finally(() => setLoading(false));
  }, []);

  const retry = async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await learningService.getMastery());
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-6" aria-busy="true">
        <p className="text-sm font-semibold text-gray-500">Đang tải biểu đồ mastery...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
        <p className="text-sm font-bold text-red-600">{error}</p>
        <button
          type="button"
          onClick={retry}
          className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
        >
          Tải lại mastery
        </button>
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-6 text-center">
        <p className="font-bold text-gray-700">Chưa có dữ liệu mastery</p>
        <p className="mt-2 text-sm text-gray-500">
          Làm bài đầu tiên để hệ thống đánh giá năng lực theo chủ đề.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Link to="/exams" className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-600">
            Làm bài đầu tiên
          </Link>
          <Link to="/recommendations" className="rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50">
            Xem gợi ý học
          </Link>
        </div>
      </div>
    );
  }

  const chart = items.slice(0, 8);
  const subjectCount = items.length;
  const scored = items.filter((item) => item.hasHistory);
  const totalVact = scored.reduce(
    (sum, item) => sum + eloToVactSubject(item.masteryScore, subjectCount),
    0,
  );
  const goal = targetScore && targetScore > 0 ? targetScore : VACT_TOTAL;
  const totalProgress = scored.length ? vactProgressPercent(totalVact, goal) : 0;
  const normalized = chart.map((item) =>
    item.hasHistory ? masteryProgressPercent(item.masteryScore) / 100 : 0,
  );
  const weakest = scored.length
    ? [...scored].sort((a, b) => a.masteryScore - b.masteryScore).slice(0, 3)
    : [];

  return (
    <section aria-label="Mastery và gợi ý" className="space-y-4">
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-800">Radar năng lực theo chủ đề</h2>
          {scored.length > 0 && (
            <p className="text-sm font-semibold text-gray-600">
              Tiến độ {totalProgress}%
              {targetScore ? ' so với mục tiêu' : ' so với thang bài thi'}
            </p>
          )}
          <button
            type="button"
            onClick={() => toast.info('Tiến độ cập nhật tự động', 'Mỗi bài nộp điều chỉnh mức thành thạo theo đúng/sai và độ khó câu.')}
            className="text-sm font-bold text-amber-600 hover:text-amber-700 hover:underline"
          >
            Tiến độ cập nhật thế nào?
          </button>
        </div>
        <div className="mt-4 grid grid-cols-1 items-center gap-6 md:grid-cols-2">
          {chart.length >= 3 ? <svg viewBox="0 0 240 240" role="img" aria-label="Biểu đồ radar tiến độ theo chủ đề" className="mx-auto w-full max-w-[260px]">
            <title>Tiến độ theo chủ đề</title>
            {[0.25, 0.5, 0.75, 1].map((ring) => (
              <polygon
                key={ring}
                points={chart
                  .map((_, index) => {
                    const angle = (Math.PI * 2 * index) / chart.length - Math.PI / 2;
                    const point = polarToCartesian(120, 120, 90 * ring, angle);
                    return `${point.x},${point.y}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#e5e7eb"
                strokeWidth="1"
              />
            ))}
            {chart.map((item, index) => {
              const angle = (Math.PI * 2 * index) / chart.length - Math.PI / 2;
              const point = polarToCartesian(120, 120, 104, angle);
              return (
                <text key={item.topicId} x={point.x} y={point.y} textAnchor="middle" fontSize="9" fill="#4b5563">
                  {item.topicName.slice(0, 14)}
                </text>
              );
            })}
            <path d={radarPath(normalized)} fill="rgba(245, 158, 11, 0.25)" stroke="#d97706" strokeWidth="2" />
          </svg> : <p className="text-sm text-gray-600">Cần ít nhất 3 chủ đề để hiển thị radar. Tiến độ nằm trong danh sách bên cạnh.</p>}
          <ul className="space-y-3">
            {chart.map((item) => (
              <li key={item.topicId} className="flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold text-gray-700">{item.topicName}</span>
                <span className="font-black text-gray-900">
                  {item.hasHistory
                    ? `${masteryProgressPercent(item.masteryScore)}% • ${item.level}`
                    : 'Chưa có tiến độ'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
        <h2 className="text-lg font-bold text-amber-900">3 chủ đề cần ưu tiên</h2>
        {weakest.length === 0 ? (
          <p className="mt-3 text-sm text-amber-900">Chưa có điểm môn nào. Làm bài để hệ thống ước tính năng lực.</p>
        ) : (
        <ul className="mt-3 space-y-2 text-sm text-amber-900">
          {weakest.map((item) => (
            <li key={item.topicId} className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{item.topicName} — {masteryProgressPercent(item.masteryScore)}% ({item.level})</span>
              <Link to={`/recommendations/${item.topicId}`} className="font-bold underline">
                Xem gợi ý
              </Link>
            </li>
          ))}
        </ul>
        )}
        <Link
          to="/recommendations"
          className="mt-4 inline-block rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-600"
        >
          Luyện theo gợi ý
        </Link>
      </div>
    </section>
  );
};
