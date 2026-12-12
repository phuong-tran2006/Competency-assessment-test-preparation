import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BackButton } from '../../components/BackButton';
import { learningService } from '../../services/learning.service';
import type { MasteryItem } from '../../services/learning.service';
import { masteryProgressPercent } from '../../utils/score';

const LEVEL_DESCRIPTION: Record<string, string> = {
  'Yếu': 'Cần luyện nền tảng và bổ sung câu cơ bản.',
  'Trung bình': 'Đã có nền tảng, cần luyện ổn định hơn.',
  'Khá': 'Khá vững, nên luyện câu nâng cao.',
  'Tốt': 'Duy trì bằng ôn tập định kỳ.',
};

export const MasteryPage = () => {
  const [items, setItems] = useState<MasteryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    learningService
      .getMastery()
      .then(setItems)
      .catch((err) => {
        console.error('Lỗi tải mastery:', err);
        setError(
          err.response?.data?.message ?? 'Không tải được mức độ thành thạo. Vui lòng đăng nhập lại.',
        );
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="text-lg font-semibold text-gray-500">Đang tải mức độ thành thạo...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gray-50 px-4">
        <p className="text-center text-lg font-semibold text-red-500">{error}</p>
        <BackButton to="/" label="Về trang chủ" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <BackButton to="/" label="Về trang chủ" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-extrabold text-gray-900">
              Mức độ thành thạo theo chủ đề
            </h1>
            <p className="mt-2 text-sm text-gray-600">
              Chỉ hiện tiến độ từng môn. Môn chưa làm bài sẽ không có tiến độ.
            </p>
          </div>
          <Link
            to="/recommendations"
            className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-600"
          >
            Xem gợi ý luyện tập
          </Link>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center">
            <p className="font-bold text-gray-700">Chưa có dữ liệu chủ đề.</p>
            <p className="mt-2 text-sm text-gray-500">
              Hãy làm bài đầu tiên để hệ thống đánh giá mastery ban đầu.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {items.map((item) => {
              const bar = item.hasHistory ? masteryProgressPercent(item.masteryScore) : 0;
              return (
              <div key={item.topicId} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-bold text-gray-900">{item.topicName}</h2>
                  {item.hasHistory && (
                  <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-gray-700">
                    {item.level}
                  </span>
                  )}
                </div>
                <p className="mt-1 text-3xl font-black text-gray-900">
                  {item.hasHistory ? `${bar}%` : '—'}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  {item.hasHistory
                    ? (LEVEL_DESCRIPTION[item.level] ?? 'Tiếp tục duy trì luyện tập.')
                    : 'Chưa làm bài môn này nên chưa có tiến độ.'}
                </p>
                <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    role="progressbar"
                    aria-valuenow={bar}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    style={{ width: `${bar}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  {item.hasHistory
                    ? `Đã dùng ${item.attempts} câu trả lời làm bằng chứng`
                    : 'Chưa có lịch sử: luyện bài đầu tiên để xác định trình độ'}
                </p>
                <Link
                  to={`/recommendations/${item.topicId}`}
                  className="mt-4 inline-block text-sm font-bold text-amber-600 hover:text-amber-700 hover:underline"
                >
                  Xem gợi ý chi tiết cho chủ đề →
                </Link>
              </div>
            );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
