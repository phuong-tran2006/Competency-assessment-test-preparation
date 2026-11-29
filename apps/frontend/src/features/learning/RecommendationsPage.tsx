import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { learningService } from '../../services/learning.service';
import type {
  RecommendationItem,
  RecommendationResponse,
} from '../../services/learning.service';
import { toast } from '../../store/uiStore';

function masteryPercent(score: number): number {
  const min = 800;
  const max = 2000;
  return Math.max(0, Math.min(100, Math.round(((score - min) / (max - min)) * 100)));
}

const LEVEL_CLASS: Record<string, string> = {
  'Yếu': 'bg-red-100 text-red-700 border-red-300',
  'Trung bình': 'bg-amber-100 text-amber-800 border-amber-300',
  'Khá': 'bg-blue-100 text-blue-800 border-blue-300',
  'Tốt': 'bg-green-100 text-green-700 border-green-300',
};

function RecommendationCard({
  item,
  blocked,
  onPractice,
  practicing,
}: {
  item: RecommendationItem;
  blocked: boolean;
  onPractice: (item: RecommendationItem) => void;
  practicing: boolean;
}) {
  const missing = item.prerequisites.filter(
    (req) => req.masteryScore < req.requiredRating,
  );
  return (
    <div
      className={`rounded-2xl border bg-white p-6 shadow-sm ${
        blocked ? 'border-gray-200 opacity-90' : 'border-amber-200'
      }`}
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
            {blocked ? 'Chủ đề cần điều kiện' : 'Chủ đề nên luyện'}
          </p>
          <h3 className="mt-1 text-xl font-extrabold text-gray-900">
            {item.topicName}
          </h3>
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-bold ${LEVEL_CLASS[item.level] ?? 'bg-gray-100 text-gray-600 border-gray-300'}`}
        >
          {item.level} • {Math.round(item.masteryScore)}
        </span>
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-xs font-bold text-gray-500">
          <span>Mức thành thạo</span>
          <span>{masteryPercent(item.masteryScore)}%</span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
          <div
            className="h-full rounded-full bg-amber-500"
            role="progressbar"
            aria-valuenow={masteryPercent(item.masteryScore)}
            aria-valuemin={0}
            aria-valuemax={100}
            style={{ width: `${masteryPercent(item.masteryScore)}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-gray-500">
          {item.hasHistory
            ? `Đã có ${item.attempts} câu làm bằng chứng`
            : 'Chưa có lịch sử làm bài cho chủ đề này'}
          {' • '}
          {item.questionCount} câu luyện tập khả dụng
        </p>
      </div>

      <p className="mt-4 text-sm font-medium text-gray-700">{item.reason}</p>

      {missing.length > 0 && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-bold text-amber-800">
            Cần củng cố kiến thức tiên quyết
          </p>
          <ul className="mt-2 space-y-1 text-sm text-amber-900">
            {missing.map((req) => (
              <li key={req.topicId}>
                {req.topicName} — {Math.round(req.masteryScore)}/
                {req.requiredRating}
                <Link
                  to={`/recommendations/${encodeURIComponent(req.topicId)}`}
                  className="ml-2 font-bold underline"
                  aria-label={`Xem gợi ý củng cố ${req.topicName}`}
                >
                  Luyện trước
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {item.eligible && item.practice ? (
          <button
            type="button"
            disabled={practicing}
            onClick={() => onPractice(item)}
            className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-amber-600 disabled:opacity-50"
          >
            {practicing ? 'Đang tạo bài...' : `Bắt đầu luyện ${item.recommendedQuestionCount} câu • ${item.minutes} phút`}
          </button>
        ) : (
          <span className="text-sm font-semibold text-gray-500">
            Chưa đủ điều kiện để luyện trực tiếp chủ đề này.
          </span>
        )}
        <span className="text-xs text-gray-500">
          ID chủ đề: {item.topicId}
        </span>
      </div>
    </div>
  );
}

export const RecommendationsPage = () => {
  const navigate = useNavigate();
  const [minutes, setMinutes] = useState(30);
  const [data, setData] = useState<RecommendationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [practicingId, setPracticingId] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    learningService
      .getRecommendations(minutes)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        console.error('Lỗi tải gợi ý:', err);
        if (!cancelled) {
          setError(
            err.response?.data?.message ??
              'Không tải được gợi ý luyện tập. Vui lòng đăng nhập và thử lại.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [minutes]);

  const refresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      const result = await learningService.getRecommendations(minutes);
      setData(result);
      toast.success('Đã cập nhật gợi ý', 'Điểm mastery mới đã được dùng cho lần đề xuất này.');
    } catch (err: any) {
      console.error('Lỗi làm mới gợi ý:', err);
      setError(
        err.response?.data?.message ??
          'Không làm mới được gợi ý. Vui lòng thử lại.',
      );
    } finally {
      setRefreshing(false);
    }
  };

  const startPractice = async (item: RecommendationItem) => {
    if (!item.practice) return;
    setPracticingId(item.topicId);
    try {
      const attempt = await learningService.startTopicPractice(item);
      const attemptId = attempt.attemptId ?? attempt.id;
      if (!attemptId) throw new Error('Máy chủ không trả về lượt làm bài');
      navigate(`/practice-topic/${attemptId}`);
    } catch (err: any) {
      console.error('Lỗi tạo bài luyện:', err);
      toast.error(
        'Không tạo được bài luyện',
        err.response?.data?.message ?? 'Vui lòng kiểm tra kho câu hỏi và thử lại.',
      );
    } finally {
      setPracticingId('');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <BackButton to="/" label="Về trang chủ" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-gray-900">
              Gợi ý luyện tập cá nhân
            </h1>
            <p className="mt-2 text-sm text-gray-600">
              Dựa trên mastery hiện tại, hệ thống ưu tiên chủ đề yếu và chặn các
              chủ đề khi kiến thức tiên quyết chưa đạt{' '}
              {data ? `ngưỡng ${data.prerequisiteThreshold}` : 'ngưỡng yêu cầu'}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-bold text-gray-700" htmlFor="minutes">
              Thời gian luyện
            </label>
            <select
              id="minutes"
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-800"
            >
              {[15, 30, 45, 60].map((value) => (
                <option key={value} value={value}>
                  {value} phút
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing || loading}
              className="rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              {refreshing ? 'Đang cập nhật...' : 'Cập nhật sau luyện tập'}
            </button>
          </div>
        </div>

        {loading && (
          <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center" aria-busy="true">
            <p className="text-lg font-semibold text-gray-500">Đang tải gợi ý luyện tập...</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="font-bold text-red-600">{error}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={refresh}
                className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-700"
              >
                Thử lại
              </button>
              <Link
                to="/mastery"
                className="rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50"
              >
                Xem mastery chi tiết
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && data && (
          <>
            <section aria-label="Chủ đề được đề xuất" className="space-y-4">
              <h2 className="text-lg font-bold text-gray-800">
                Nên luyện tiếp theo ({data.items.length})
              </h2>
              {data.items.length === 0 ? (
                <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center">
                  <p className="font-bold text-gray-700">
                    Hiện chưa có chủ đề đủ điều kiện luyện.
                  </p>
                  <p className="mt-2 text-sm text-gray-500">
                    Hãy làm thêm bài thi hoặc củng cố kiến thức tiên quyết, rồi
                    bấm cập nhật gợi ý.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {data.items.map((item) => (
                    <RecommendationCard
                      key={item.topicId}
                      item={item}
                      blocked={false}
                      onPractice={startPractice}
                      practicing={practicingId === item.topicId}
                    />
                  ))}
                </div>
              )}
            </section>

            {data.blocked.length > 0 && (
              <section aria-label="Chủ đề chưa đủ điều kiện" className="space-y-4">
                <h2 className="text-lg font-bold text-gray-800">
                  Chưa đủ kiến thức tiên quyết ({data.blocked.length})
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {data.blocked.map((item) => (
                    <RecommendationCard
                      key={item.topicId}
                      item={item}
                      blocked
                      onPractice={startPractice}
                      practicing={false}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};
