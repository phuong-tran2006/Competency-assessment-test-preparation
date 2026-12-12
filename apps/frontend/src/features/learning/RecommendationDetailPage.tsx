import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { learningService } from '../../services/learning.service';
import type { MasteryItem, RecommendationItem } from '../../services/learning.service';
import { toast } from '../../store/uiStore';
import { errorText, useApi } from '../management/request';
import { masteryProgressPercent } from '../../utils/score';

export const RecommendationDetailPage = () => {
  const { topicId } = useParams();
  const navigate = useNavigate();
  const [minutes, setMinutes] = useState(30);
  const [practicing, setPracticing] = useState(false);
  const [masteryDetail, setMasteryDetail] = useState<MasteryItem | null>(null);

  const request = useApi<RecommendationItem>(
    topicId ? `/users/me/recommendations/${encodeURIComponent(topicId)}?minutes=${minutes}` : null,
  );
  const item = request.data;
  const loading = request.loading;
  const error = topicId ? request.error : 'Không tìm thấy mã chủ đề.';

  useEffect(() => {
    if (!topicId) return;
    let cancelled = false;
    learningService
      .getMasteryDetail(topicId)
      .then((detail) => {
        if (!cancelled) setMasteryDetail(detail);
      })
      .catch(() => {
        if (!cancelled) setMasteryDetail(null);
      });
    return () => {
      cancelled = true;
    };
  }, [topicId]);

  const startPractice = async () => {
    if (!item?.eligible || !item.practice) return;
    setPracticing(true);
    try {
      const attempt = await learningService.startTopicPractice(item);
      const attemptId = attempt.attemptId ?? attempt.id;
      if (!attemptId) throw new Error('Máy chủ không trả về lượt làm bài');
      navigate(`/practice-topic/${attemptId}`);
    } catch (err) {
      toast.error('Không tạo được bài luyện', errorText(err));
    } finally {
      setPracticing(false);
    }
  };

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

  const prereqList = item.allPrerequisites ?? item.prerequisites;
  const masteryScore = masteryDetail?.masteryScore ?? item.masteryScore;
  const masteryLevel = masteryDetail?.level ?? item.level;
  const updatedAt = masteryDetail?.updatedAt ?? item.updatedAt;
  const hasHistory = masteryDetail?.hasHistory ?? item.hasHistory;

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <BackButton to="/recommendations" label="Về danh sách gợi ý" />
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                Gợi ý chi tiết
              </p>
              <h1 className="mt-1 text-3xl font-extrabold text-gray-900">{item.topicName}</h1>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm font-bold text-gray-700" htmlFor="detail-minutes">
                Thời gian
              </label>
              <select
                id="detail-minutes"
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
            </div>
          </div>

          <p className="mt-3 text-gray-700">{item.reason}</p>

          <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-gray-50 p-4">
              <dt className="text-xs font-bold uppercase text-gray-500">Tiến độ</dt>
              <dd className="mt-1 text-2xl font-black text-gray-900">
                {hasHistory ? `${masteryProgressPercent(masteryScore)}%` : '—'}
              </dd>
              <dd className="text-sm font-semibold text-gray-600">
                {hasHistory ? masteryLevel : 'Chưa có tiến độ'}
                {hasHistory && updatedAt ? ` • ${new Date(updatedAt).toLocaleDateString('vi-VN')}` : ''}
              </dd>
            </div>
            <div className="rounded-xl bg-gray-50 p-4">
              <dt className="text-xs font-bold uppercase text-gray-500">Câu khả dụng</dt>
              <dd className="mt-1 text-2xl font-black text-gray-900">{item.questionCount}</dd>
              <dd className="text-sm font-semibold text-gray-600">
                Đề xuất {item.recommendedQuestionCount} câu
                {item.recommendedDifficulty
                  ? ` (độ khó ${item.recommendedDifficulty.difficultyMin}–${item.recommendedDifficulty.difficultyMax})`
                  : ''}
              </dd>
            </div>
            <div className="rounded-xl bg-gray-50 p-4">
              <dt className="text-xs font-bold uppercase text-gray-500">Trạng thái</dt>
              <dd className="mt-1 text-2xl font-black text-gray-900">
                {item.eligible ? 'Đủ điều kiện' : 'Chưa đủ điều kiện'}
              </dd>
              <dd className="text-sm font-semibold text-gray-600">
                {item.hasHistory ? `${item.attempts} câu đã dùng` : 'Chưa có lịch sử'}
              </dd>
            </div>
          </dl>

          <h2 className="mt-8 text-lg font-bold text-gray-800">Kiến thức tiên quyết</h2>
          {prereqList.length === 0 ? (
            <p className="mt-2 text-sm text-gray-600">Chủ đề nền tảng — không yêu cầu kiến thức tiên quyết.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {prereqList.map((req) => {
                const met = req.met ?? req.masteryScore >= req.requiredRating;
                return (
                  <li
                    key={req.topicId}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm ${
                      met
                        ? 'border-green-200 bg-green-50 text-green-900'
                        : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    <div>
                      <span className="font-bold">{req.topicName}</span>
                      <span>
                        {met ? ' — đã đạt' : ' — cần luyện trước'}
                      </span>
                    </div>
                    <Link
                      to={`/recommendations/${encodeURIComponent(req.topicId)}`}
                      className="font-bold underline"
                    >
                      {met ? 'Xem chủ đề' : 'Luyện trước'}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {item.relatedCourses && item.relatedCourses.length > 0 && (
            <div className="mt-6">
              <h2 className="text-lg font-bold text-gray-800">Khóa học liên quan</h2>
              <ul className="mt-3 space-y-2">
                {item.relatedCourses.map((course) => (
                  <li
                    key={course.courseId}
                    className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm"
                  >
                    <span className="font-semibold text-gray-800">{course.title}</span>
                    <Link
                      to={`/courses/${encodeURIComponent(course.courseId)}`}
                      className="font-bold text-amber-600 hover:underline"
                    >
                      Mở khóa học →
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {item.eligible && item.practice ? (
              <button
                type="button"
                disabled={practicing}
                onClick={startPractice}
                className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-600 disabled:opacity-50"
              >
                {practicing
                  ? 'Đang tạo bài...'
                  : `Bắt đầu luyện ${item.recommendedQuestionCount} câu • ${item.minutes} phút`}
              </button>
            ) : (
              <span className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm font-semibold text-gray-500">
                Cần đạt kiến thức tiên quyết trước khi luyện chủ đề này
              </span>
            )}
            <Link
              to="/mastery"
              className="rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50"
            >
              Xem tất cả mastery
            </Link>
            <Link
              to="/recommendations"
              className="rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50"
            >
              Danh sách gợi ý
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
