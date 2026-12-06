import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi, errorText } from '../management/request';
import { useAuthStore } from '../../store/authStore';
import { isAxiosError } from 'axios';
import type { Enrollment } from '../../services/learning.service';
import { BackButton } from '../../components/BackButton';
import { learningService } from '../../services/learning.service';
import type { ResumeInfo } from '../../services/learning.service';
import { toast } from '../../store/uiStore';

interface ApiLesson {
  id: string;
  title: string;
  order: number;
}

interface ApiChapter {
  id: string;
  title: string;
  order: number;
  lessons?: ApiLesson[];
}

interface ApiCourse {
  id: string;
  title: string;
  description: string | null;
  status: string;
  instructor?: { id: string; fullName: string | null; email: string };
  courseTopics?: { topic?: { id: string; name: string } }[];
  chapters?: ApiChapter[];
}

export const CourseDetailPage = () => {
  const { courseId } = useParams<{ courseId: string }>();
  const authenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const courseRequest = useApi<ApiCourse>(courseId ? '/courses/' + courseId : null);
  const enrollmentRequest = useApi<Enrollment[]>(authenticated ? '/users/me/enrollments' : null);
  const course = courseRequest.data;
  const canPreview = user?.role === 'ADMIN' || (user?.role === 'INSTRUCTOR' && course?.instructor?.id === user.id);
  const enrolled = enrollmentRequest.data?.some((row) => row.courseId === courseId) ?? false;
  const resumeRequest = useApi<ResumeInfo>(enrolled ? '/courses/' + courseId + '/resume' : null);
  const resume = resumeRequest.data;
  const loading = courseRequest.loading || enrollmentRequest.loading;
  const error = courseRequest.error || enrollmentRequest.error;
  const [working, setWorking] = useState(false);

  const handleEnroll = async () => {
    if (!courseId) return;
    setWorking(true);
    try {
      await learningService.enroll(courseId);
      enrollmentRequest.refresh();
      resumeRequest.refresh();
      toast.success('Ghi danh thành công', 'Bạn có thể bắt đầu học từ bài tiếp theo.');
    } catch (err) {
      console.error('Lỗi ghi danh:', err);
      const missing = isAxiosError(err) ? err.response?.data?.missingTopicIds : undefined;
      toast.error(
        'Chưa đủ điều kiện ghi danh',
        missing?.length
          ? `Cần củng cố ${missing.length} kiến thức tiên quyết trước.`
          : errorText(err),
      );
    } finally {
      setWorking(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fdfbf7]">
        <p className="text-lg font-medium text-gray-600">Đang tải chi tiết khóa học...</p>
      </div>
    );
  }

  if (error || !course || !courseId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#fdfbf7] px-4">
        <p className="text-center text-lg font-semibold text-red-600">{error || 'Không tìm thấy khóa học này.'}</p>
        <button type="button" onClick={() => { courseRequest.refresh(); enrollmentRequest.refresh(); }} className="font-bold text-amber-700 underline">Thử lại</button>
        <BackButton to="/courses" label="Về danh sách khóa học" />
      </div>
    );
  }

  const lessons = (course.chapters ?? []).flatMap((chapter) =>
    (chapter.lessons ?? []).map((lesson) => ({ ...lesson, chapterTitle: chapter.title })),
  );
  const nextId = resume?.nextLesson?.id;
  const progress = resume?.totalLessons
    ? Math.round((resume.completedLessons / resume.totalLessons) * 100)
    : 0;

  return (
    <div className="min-h-screen bg-[#fdfbf7] px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <BackButton to="/courses" label="Về danh sách khóa học" />

        <div className="flex flex-col justify-between gap-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm md:flex-row md:items-center md:p-8">
          <div>
            <h1 className="text-2xl font-extrabold text-blue-900 md:text-3xl">{course.title}</h1>
            <p className="mt-2 text-sm text-gray-600 md:text-base">
              {course.description || 'Khóa học luyện thi đánh giá năng lực.'}
            </p>
            <p className="mt-3 text-xs font-semibold text-gray-500">
              Trạng thái: {course.status}
              {course.instructor ? ` • Giảng viên: ${course.instructor.fullName || course.instructor.email}` : ''}
            </p>
            {course.courseTopics?.length ? (
              <p className="mt-2 text-sm text-gray-600">
                Chủ đề: {course.courseTopics.map((row) => row.topic?.name).filter(Boolean).join(', ')}
              </p>
            ) : null}
          </div>

          <div className="w-full rounded-xl border border-amber-200 bg-amber-50/70 p-4 md:w-72">
            {canPreview ? <p className="text-sm font-semibold">Chế độ xem học liệu để biên tập hoặc kiểm duyệt. Chọn bài bên dưới để đọc nội dung.</p> : enrolled && resumeRequest.loading ? (
              <p role="status" className="text-sm">Đang tải tiến độ học...</p>
            ) : enrolled && resumeRequest.error ? (
              <div role="alert" className="text-sm">
                <p className="text-red-700">{resumeRequest.error}</p>
                <button type="button" onClick={resumeRequest.refresh} className="mt-2 font-bold text-amber-700 underline">Thử lại tiến độ</button>
              </div>
            ) : enrolled ? (
              <>
                <div className="flex justify-between text-xs font-bold text-gray-700">
                  <span>Tiến độ học</span>
                  <span className="text-amber-600">{progress}%</span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-gray-200">
                  <div className="h-full bg-amber-500" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  Đã xong {resume?.completedLessons ?? 0}/{resume?.totalLessons ?? lessons.length} bài học
                </p>
                {nextId ? (
                  <Link to={`/courses/${courseId}/lessons/${nextId}`} className="mt-3 block rounded-xl bg-amber-500 px-4 py-2.5 text-center text-sm font-bold text-white">
                    Tiếp tục: {resume?.nextLesson?.title}
                  </Link>
                ) : resume?.isCompleted ? (
                  <Link
                    to="/recommendations"
                    className="mt-3 block w-full rounded-xl bg-green-600 px-4 py-2.5 text-center text-sm font-bold text-white hover:bg-green-700"
                  >
                    Đã xong khóa học • Luyện theo gợi ý
                  </Link>
                ) : <p className="mt-3 text-sm">Khóa học chưa có bài học để bắt đầu.</p>}
              </>
            ) : !authenticated ? <Link to="/login" className="font-bold text-amber-700 underline">Đăng nhập để ghi danh</Link> : (
              <>
                <p className="text-sm font-bold text-gray-800">Bạn chưa ghi danh khóa này</p>
                <p className="mt-1 text-xs text-gray-500">
                  Hệ thống kiểm tra khóa xuất bản và kiến thức tiên quyết trước khi ghi danh.
                </p>
                <button
                  type="button"
                  disabled={working}
                  onClick={handleEnroll}
                  className="mt-3 w-full rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-50"
                >
                  {working ? 'Đang ghi danh...' : 'Ghi danh và bắt đầu học'}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm md:p-8">
          <h2 className="border-b border-gray-100 pb-3 text-lg font-bold text-blue-900">
            Nội dung khóa học
          </h2>
          {lessons.length === 0 ? (
            <p className="py-8 text-center text-gray-500">Khóa học chưa có bài học.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {lessons.map((lesson, index) => {
                const done = resume?.isCompleted || (nextId
                  ? lessons.findIndex((row) => row.id === nextId) > index
                  : false);
                const isNext = lesson.id === nextId;
                return (
                  <li
                    key={lesson.id}
                    className={`rounded-xl border p-4 text-sm ${
                      isNext ? 'border-amber-400 bg-amber-50' : 'border-gray-200 bg-gray-50/50'
                    }`}
                  >
                    <p className="font-bold text-gray-800">
                      Bài {index + 1}: {lesson.title}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">{lesson.chapterTitle}</p>
                    <p className="mt-2 text-xs font-semibold text-gray-600">
                      {done ? '✓ Đã hoàn thành' : isNext ? 'Bài tiếp theo cần học' : enrolled ? 'Chưa mở: hãy học theo thứ tự' : 'Ghi danh để mở nội dung chi tiết'}
                    </p>
                    {(canPreview || (enrolled && (done || isNext))) && <Link to={`/courses/${courseId}/lessons/${lesson.id}`} className="mt-2 inline-block font-bold text-amber-700 underline">Mở bài học</Link>}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
};
