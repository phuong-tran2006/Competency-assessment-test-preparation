import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { learningService } from '../../services/learning.service';
import type { RecommendationItem } from '../../services/learning.service';

export const RecommendationDetailPage = () => {
  const { topicId } = useParams();
  const [item, setItem] = useState<RecommendationItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!topicId) {
      setError('Không tìm thấy mã chủ đề.');
      setLoading(false);
      return;
    }
    learningService
      .getRecommendationDetail(topicId)
      .then(setItem)
      .catch((err) => {
        console.error('Lỗi tải gợi ý chi tiết:', err);
        setError(err.response?.data?.message ?? 'Không tải được gợi ý cho chủ đề này.');
      })
      .finally(() => setLoading(false));
  }, [topicId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="text-lg font-semibold text-gray-500">Đang tải gợi ý chi tiết...</p>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gray-50 px-4">
        <p className="text-center text-lg font-semibold text-red-500">{error}</p>
        <BackButton to="/recommendations" label="Về danh sách gợi ý" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <BackButton to="/recommendations" label="Về danh sách gợi ý" />
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm md:p-8">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
            Gợi ý chi tiết
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-gray-900">{item.topicName}</h1>
          <p className="mt-3 text-gray-700">{item.reason}</p>

          <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-gray-50 p-4">
              <dt className="text-xs font-bold uppercase text-gray-500">Mastery</dt>
              <dd className="mt-1 text-2xl font-black text-gray-900">{Math.round(item.masteryScore)}</dd>
              <dd className="text-sm font-semibold text-gray-600">{item.level}</dd>
            </div>
            <div className="rounded-xl bg-gray-50 p-4">
              <dt className="text-xs font-bold uppercase text-gray-500">Câu khả dụng</dt>
              <dd className="mt-1 text-2xl font-black text-gray-900">{item.questionCount}</dd>
              <dd className="text-sm font-semibold text-gray-600">Đề xuất {item.recommendedQuestionCount} câu</dd>
            </div>
            <div className="rounded-xl bg-gray-50 p-4">
              <dt className="text-xs font-bold uppercase text-gray-500">Trạng thái</dt>
              <dd className="mt-1 text-2xl font-black text-gray-900">{item.eligible ? 'Đủ điều kiện' : 'Chưa đủ điều kiện'}</dd>
              <dd className="text-sm font-semibold text-gray-600">{item.hasHistory ? `${item.attempts} câu đã dùng` : 'Chưa có lịch sử'}</dd>
            </div>
          </dl>

          <h2 className="mt-8 text-lg font-bold text-gray-800">Kiến thức tiên quyết</h2>
          {item.prerequisites.length === 0 ? (
            <p className="mt-2 text-sm text-gray-600">Chủ đề này không yêu cầu củng cố thêm.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {item.prerequisites.map((req) => (
                <li key={req.topicId} className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm">
                  <span className="font-bold text-gray-800">{req.topicName}</span>
                  <span className="text-gray-600">
                    {' '}— {Math.round(req.masteryScore)}/{req.requiredRating}
                    {req.masteryScore < req.requiredRating ? ' • cần luyện trước' : ' • đã đạt'}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/mastery" className="rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50">
              Xem tất cả mastery
            </Link>
            <Link to="/recommendations" className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-600">
              Bắt đầu luyện từ danh sách
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
