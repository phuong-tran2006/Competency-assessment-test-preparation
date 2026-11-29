import { Link, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { BackButton } from '../../components/BackButton';
import api from '../../services/api';
import { learningService } from '../../services/learning.service';
import { toast } from '../../store/uiStore';

interface Material {
  id: string;
  title: string | null;
  type: string;
  content: string | null;
  url: string | null;
  order: number;
}

interface LessonDetail {
  id: string;
  title: string;
  content: string | null;
  chapter: { id: string; title: string; courseId: string };
  materials: Material[];
}

export const LessonPlayer = () => {
  const { lessonId } = useParams<{ courseId: string; lessonId: string }>();
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!lessonId) {
      setError('Không tìm thấy mã bài học.');
      setLoading(false);
      return undefined;
    }
    api.get<LessonDetail>(`/lessons/${lessonId}`)
      .then(({ data }) => {
        if (!cancelled) setLesson(data);
      })
      .catch((err) => {
        console.error('Lỗi tải bài học:', err);
        if (!cancelled) {
          setError(
            err.response?.data?.message ??
              'Không mở được bài học. Có thể bạn chưa ghi danh, chưa đủ kiến thức tiên quyết hoặc chưa học đúng thứ tự.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lessonId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="text-lg font-semibold text-gray-500">Đang tải bài học...</p>
      </div>
    );
  }

  if (error || !lesson) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gray-50 px-4">
        <p className="text-center text-lg font-semibold text-red-500">{error}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link to="/recommendations" className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-600">
            Củng cố chủ đề yếu
          </Link>
          <BackButton to="/courses" label="Về danh sách khóa học" variant="ghost" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <BackButton to={`/courses/${lesson.chapter.courseId}`} label="Về khóa học" />
        <article className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm md:p-8">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
            {lesson.chapter.title}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-gray-900 md:text-3xl">
            {lesson.title}
          </h1>
          <p className="mt-3 whitespace-pre-line leading-relaxed text-gray-700">
            {lesson.content || 'Bài học chưa có nội dung chi tiết.'}
          </p>

          <h2 className="mt-8 border-b border-gray-100 pb-2 text-lg font-bold text-gray-800">
            Tài liệu đính kèm
          </h2>
          {lesson.materials.length === 0 ? (
            <p className="mt-3 text-sm text-gray-500">Chưa có tài liệu cho bài học này.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {lesson.materials.map((material) => (
                <li key={material.id} className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <p className="font-bold text-gray-800">{material.title || `Tài liệu ${material.type}`}</p>
                  {material.type === 'TEXT' ? (
                    <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{material.content}</p>
                  ) : (
                    <a
                      href={material.url ?? '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-block text-sm font-bold text-blue-700 underline"
                    >
                      Mở tài liệu PDF
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="mt-6 rounded-xl bg-amber-500 px-5 py-3 font-bold text-white" onClick={async () => {
            try {
              await learningService.completeLesson(lesson.id);
              toast.success('Đã lưu hoàn thành bài học', 'Về khóa học để tiếp tục bài kế tiếp.');
            } catch {
              toast.error('Không lưu được tiến độ', 'Kiểm tra kết nối rồi thử lại.');
            }
          }}>Đánh dấu hoàn thành bài học</button>
        </article>
      </div>
    </div>
  );
};
