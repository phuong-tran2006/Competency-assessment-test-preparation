import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { attemptService } from '../../services/attempt.service';
import { useQuizStore } from '../../store/quizStore';
import { QuizEngine } from '../quiz/QuizEngine';
import type { Question } from '../../types/quiz.types';

interface RunningQuestion {
  questionId: string;
  content: string;
  topic?: { name: string };
  options: { id: string; content: string }[];
  selectedOptionIds: string[];
}

/** Recovery is GET-only: rendering or StrictMode must never create attempts. */
export const TopicPracticePage = () => {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(Boolean(attemptId));
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!attemptId) return;
    attemptService.getAttempt(attemptId).then((detail) => {
      if (cancelled) return;
      if (detail.status === 'SUBMITTED') {
        navigate(`/results/${attemptId}`, { replace: true });
        return;
      }
      const rows = detail.questions as RunningQuestion[];
      if (!rows?.length) throw new Error('Bài luyện không có câu hỏi.');
      const store = useQuizStore.getState();
      const local = store.attemptId === attemptId ? store.answers : {};
      const questions: Question[] = rows.map((q) => ({
        id: q.questionId, content: q.content, topic: q.topic?.name ?? '',
        options: q.options.map((o) => ({ id: o.id, text: o.content })),
      }));
      const answers: Record<string, string> = {};
      for (const q of rows) {
        const choice = local[q.questionId] ?? q.selectedOptionIds[0];
        if (choice && q.options.some((o) => o.id === choice)) answers[q.questionId] = choice;
      }
      useQuizStore.setState({
        attemptId, questions, answers, currentStep: 'playing',
        timeLeft: Math.max(0, detail.remainingSeconds ?? 0),
        resultData: null, reviewList: store.attemptId === attemptId ? store.reviewList : {},
      });
    }).catch(() => {
      if (!cancelled) setError('Không khôi phục được bài luyện. Kiểm tra kết nối rồi thử lại; bài trên máy chủ vẫn được giữ.');
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [attemptId, navigate, retry]);

  const displayError = !attemptId
    ? 'Chưa có mã lượt luyện tập. Hãy chọn chủ đề từ danh sách gợi ý để bắt đầu.'
    : error;

  if (attemptId && loading) return <div className="p-10 text-center" role="status">Đang khôi phục bài luyện...</div>;
  if (displayError) return <div className="mx-auto max-w-xl space-y-4 p-8 text-center">
    <p role="alert">{displayError}</p>
    {attemptId && <button onClick={() => { setLoading(true); setError(''); setRetry((n) => n + 1); }} className="rounded-xl border p-3">Thử lại</button>}
    <Link to="/recommendations" className="ml-4 underline">Về gợi ý</Link>
  </div>;
  return <main className="min-h-screen bg-gray-50 px-4 py-6"><QuizEngine key={attemptId} /></main>;
};
