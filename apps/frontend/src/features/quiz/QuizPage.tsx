import type { RunningQuestion } from '../../services/attempt.service';
import { errorText } from '../management/request';
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuizStore } from "../../store/quizStore";
import { quizService } from "../../services/quiz.service";
import { attemptService } from "../../services/attempt.service";
import { QuizEngine } from "./QuizEngine";
import { BackButton } from "../../components/BackButton";
import { toast } from "../../store/uiStore";

function formatContent(html: string): string {
  if (!html) return "";
  if (/overflow-y:\s*auto/i.test(html)) return html;

  let excerptPart = "";
  let authorPart = "";
  let questionPart = "";

  const brSeparator = /<br\s*\/?>\s*<br\s*\/?>/i;
  const authorDivRegex = /(<div[^>]*text-align:\s*right[^>]*>[\s\S]*?<\/div>)/i;

  if (brSeparator.test(html)) {
    const parts = html.split(brSeparator);
    questionPart = parts.pop() ?? "";
    excerptPart = parts.join("<br/><br/>");
  } else if (authorDivRegex.test(html)) {
    const match = html.match(authorDivRegex);
    if (match && match.index !== undefined) {
      excerptPart = html.slice(0, match.index);
      authorPart = match[1];
      questionPart = html.slice(match.index + match[1].length);
    }
  } else {
    return html;
  }

  if (
    /<center|text-align:\s*center|^<div\b|^<table\b/i.test(excerptPart.trim())
  ) {
    return `${excerptPart}${authorPart}<div style="margin-top: 1rem;">${questionPart}</div>`;
  }

  const formattedExcerpt = excerptPart
    .split(/<br\s*\/?>/i)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return "";
      if (/^<i\b/i.test(trimmed)) {
        return `<div style="text-align: right; margin-top: 0.25rem;">${trimmed}</div>`;
      }
      if (/^<div\b/i.test(trimmed)) {
        return trimmed;
      }
      return `<p style="text-indent: 2rem; margin-bottom: 0.4rem; text-align: justify;">${trimmed}</p>`;
    })
    .join("");

  return `${formattedExcerpt}${authorPart}<div style="margin-top: 1rem;">${questionPart}</div>`;
}

function mapQuestions(data: RunningQuestion[]) {
  const sectionOrder = ['Tiếng Việt', 'Tiếng Anh', 'Toán', 'Logic - Suy luận', 'Suy luận khoa học'];
  const rank = (question: RunningQuestion) => { const index = sectionOrder.indexOf(question.topic?.name ?? ''); return index < 0 ? sectionOrder.length : index; };
  return [...data].sort((a,b) => rank(a)-rank(b)).map((question) => ({ id: question.questionId, content: formatContent(question.content), topic: question.topic?.name ?? '', options: question.options.map((option) => ({ id: option.id, text: option.content })) }));
}

// --- MÀN HÌNH 1: GIỚI THIỆU & CHỌN BẮT ĐẦU ĐỀ THI ---
// Dùng metadata đề thay vì preload toàn bộ câu hỏi (tránh lộ đáp án,
// tránh tải nặng khi đề lớn).
const QuizIntro = ({
  examMeta,
  onStart,
  starting,
  startError,
}: {
  examMeta: { title: string; questionCount: number } | null;
  onStart: () => void;
  starting: boolean;
  startError: string;
}) => {
  const questionCount = examMeta?.questionCount ?? 0;

  return (
    <div className="max-w-4xl mx-auto">
      <BackButton to="/exams" label="Chọn đề khác" />

      <div className="mt-6 p-8 bg-white rounded-2xl shadow-sm border border-gray-200">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-b pb-8 mb-8">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-blue-900 mb-3">
              {examMeta?.title ?? "Bộ đề Đánh Giá Năng Lực V-ACT"}
            </h1>
            <p className="text-gray-600 leading-relaxed text-sm md:text-base">
              Đề ôn luyện được biên soạn theo định hướng bài thi Đánh giá năng
              lực, giúp học sinh làm quen với cấu trúc đề và áp lực thời gian.
            </p>
          </div>
          <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl text-center min-w-[200px]">
            <span className="text-xs font-bold text-amber-600 uppercase tracking-wider block mb-1">
              V-ACT 2026
            </span>
            <span className="text-lg font-black text-gray-800">
              Chuẩn cấu trúc ĐHQG
            </span>
          </div>
        </div>

        <div className="bg-amber-50/50 border border-amber-200 rounded-2xl p-6 text-center max-w-xl mx-auto shadow-sm">
          <p className="text-gray-600 text-sm mb-4">
            Số câu:{" "}
            <strong className="text-gray-800">
              {questionCount > 0 ? `${questionCount} câu` : "Đang tải..."}
            </strong>{" "}
            &nbsp;|&nbsp; Thời gian làm bài được tính từ lúc bấm bắt đầu
          </p>
          {startError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg font-medium">
              {startError}
            </div>
          )}
          <button
            onClick={onStart}
            disabled={starting}
            className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white font-extrabold rounded-xl shadow-md transition duration-200 uppercase tracking-wider"
          >
            {starting ? "ĐANG TẠO LƯỢT THI..." : "BẮT ĐẦU LÀM BÀI"}
          </button>
        </div>
      </div>
    </div>
  );
};

// --- MÀN HÌNH 3: KẾT QUẢ ---
// Điểm chi tiết hiển thị ở trang /results/:attemptId (ResultPage).
// Màn này chỉ là bước chuyển tiếp khi người dùng quay lại từ trang khác.
const QuizResult = () => {
  const { resultData, resetQuiz, attemptId } = useQuizStore();

  return (
    <div className="max-w-xl mx-auto mt-20 p-8 bg-white rounded-2xl shadow-sm border text-center font-sans">
      <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl font-bold">
        ✓
      </div>
      <h1 className="text-2xl font-bold text-gray-800 mb-2">
        Đã Nộp Bài Thành Công!
      </h1>
      <p className="text-gray-600 mb-6">
        Kết quả của bạn đã được ghi nhận vào hệ thống.
      </p>

      {resultData?.summary && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 text-left">
          <div className="flex justify-between mb-2">
            <span className="text-gray-600 font-medium">Số câu đúng:</span>
            <span className="font-bold text-gray-800">
              {resultData.score} / {resultData.total}
            </span>
          </div>
          <div className="flex justify-between mb-2">
            <span className="text-gray-600 font-medium">Điểm có trọng số:</span>
            <span className="font-bold text-gray-800">
              {resultData.weightedScore} / {resultData.summary.maxWeightedScore}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600 font-medium">Tỷ lệ đạt được:</span>
            <span className="font-bold text-amber-600">
              {resultData.summary.percentage}%
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row justify-center gap-4">
        {attemptId && (
          <Link
            to={`/results/${attemptId}`}
            className="px-8 py-3 bg-blue-500 hover:bg-blue-600 text-white font-bold rounded-xl shadow transition uppercase tracking-wider"
          >
            Xem chi tiết kết quả
          </Link>
        )}
        <button
          onClick={resetQuiz}
          className="px-8 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl shadow transition uppercase tracking-wider"
        >
          Làm lại từ đầu
        </button>
      </div>
    </div>
  );
};

// --- COMPONENT TỔNG QUẢN LÝ ---
export const QuizPage = () => {
  const navigate = useNavigate();
  const {
    currentStep,
    setQuestions,
    setStep,
    setAttemptId,
    setTimeLeft,
  } = useQuizStore();
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const [examMeta, setExamMeta] = useState<{
    title: string;
    questionCount: number;
  } | null>(null);
  const { examId } = useParams();

  useEffect(() => {
    if (!examId) return;
    let cancelled = false;
    const saved = useQuizStore.getState();
    const savedExamId = localStorage.getItem('vact_active_exam_id');
    async function recover() {
      if (saved.attemptId && saved.currentStep === 'playing' && savedExamId === examId) {
        const detail = await attemptService.getAttempt(saved.attemptId);
        if (cancelled) return;
        if (detail.status === 'SUBMITTED') { navigate('/results/' + saved.attemptId, { replace: true }); return; }
        const answers: Record<string,string> = {};
        for (const question of detail.questions) {
          const selected = saved.answers[question.questionId] ?? question.selectedOptionIds[0];
          if (selected && question.options.some((option) => option.id === selected)) answers[question.questionId] = selected;
        }
        useQuizStore.setState({ answers, questions: mapQuestions(detail.questions), timeLeft: detail.remainingSeconds ?? 0 });
      } else {
        const metadata = await quizService.getExamMeta(examId!);
        if (cancelled) return;
        useQuizStore.getState().resetQuiz();
        localStorage.removeItem('vact_active_exam_id');
        setExamMeta(metadata);
      }
    }
    recover().catch((error: unknown) => { if (!cancelled) setStartError(errorText(error)); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [examId, navigate]);

  // Tạo ExamAttempt thật trên backend rồi mới vào phòng thi
  const handleStart = async () => {
    if (!examId) return;

    setStarting(true);
    setStartError("");
    try {
      // POST /attempts trả { attemptId, questionIds, timeLimit, ... }
      const created = await attemptService.start(examId);
      const newAttemptId = created.attemptId ?? created.id;
      setAttemptId(newAttemptId);

      // GET /attempts/:id trả đầy đủ nội dung câu hỏi kèm option id thật
      const detail = await attemptService.getAttempt(newAttemptId);
      if (Array.isArray(detail.questions) && detail.questions.length) {
        setQuestions(mapQuestions(detail.questions));
      }

      localStorage.setItem("vact_active_exam_id", examId);
      setTimeLeft(
        detail.remainingSeconds ?? created.timeLimit ?? (detail.questions?.length ?? 0) * 75,
      );
      setStep("playing");
      toast.info(
        "Bài thi đã bắt đầu",
        "Chúc bạn làm bài tốt. Hết giờ hệ thống sẽ tự nộp.",
      );
    } catch (err) {
      console.error("Lỗi tạo lượt làm bài:", err);
      const message =
        errorText(err);
      setStartError(message);
      // Lỗi ở đây đã hiển thị ngay trên màn hình, không cần toast
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <p className="text-gray-600 font-medium text-lg flex items-center gap-3">
          <span className="animate-spin w-5 h-5 border-4 border-amber-500 border-t-transparent rounded-full block"></span>
          Đang tải dữ liệu đề thi...
        </p>
      </div>
    );
  }

  if (!examId) {
    return (
      <div className="min-h-screen bg-[#fdfbf7] flex flex-col items-center justify-center gap-5 px-4">
        <p className="text-red-500 font-medium text-center">
          Không tìm thấy mã đề thi. Vui lòng quay lại trang danh sách.
        </p>
        <BackButton to="/exams" label="Về danh sách đề thi" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdfbf7] py-6 px-4">
      {currentStep === "intro" && (
        <QuizIntro
          examMeta={examMeta}
          onStart={handleStart}
          starting={starting}
          startError={startError}
        />
      )}
      {(currentStep === "playing" || currentStep === "review") && (
        <QuizEngine />
      )}
      {currentStep === "result" && <QuizResult />}
    </div>
  );
};
