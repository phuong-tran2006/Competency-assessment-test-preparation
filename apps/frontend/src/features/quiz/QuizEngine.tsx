import DOMPurify from 'dompurify';
import React, { useEffect, useState, useRef } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useQuizStore } from "../../store/quizStore";
import { attemptService } from "../../services/attempt.service";
import { confirmDialog, toast } from "../../store/uiStore";
import { BackButton } from "../../components/BackButton";

export const QuizEngine = () => {
  const {
    questions,
    answers,
    reviewList,
    setAnswer,
    toggleReview,
    jumpToQuestion,
    submitQuiz,
    setResultData,
    resultData,
    currentStep,
    setStep,
    attemptId,
    timeLeft,
    setTimeLeft,
  } = useQuizStore();
  const navigate = useNavigate();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const questionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const hasSubmittedRef = useRef(false);
  const lastInteractionRef = useRef<number | null>(null);
  useEffect(() => { lastInteractionRef.current = performance.now(); }, []);
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const [saveError, setSaveError] = useState('');

  const isReviewMode = currentStep === "review";

  const handleSubmit = async (isAutoSubmit = false) => {
    if (!isAutoSubmit) {
      const unanswered = questions.length - Object.keys(answers).length;
      const ok = await confirmDialog({
        title: "Nộp bài thi?",
        message:
          unanswered > 0
            ? `Bạn còn ${unanswered} câu chưa trả lời. Sau khi nộp sẽ không sửa được đáp án.`
            : "Bạn đã trả lời hết các câu. Sau khi nộp sẽ không sửa được đáp án.",
        confirmLabel: "Nộp bài",
        cancelLabel: "Làm tiếp",
        tone: unanswered > 0 ? "danger" : "default",
      });
      if (!ok) return;
    }

    if (!attemptId) {
      toast.error(
        "Không tìm thấy lượt làm bài",
        "Vui lòng tải lại trang để bắt đầu lại.",
      );
      return;
    }

    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;
    let submitStage = "kiểm tra lượt làm bài";

    try {
      setIsSubmitting(true);

      // Never silently submit a partial upload on a manual submission.
      const detail = await attemptService.getAttempt(attemptId);
      if (detail.status !== 'SUBMITTED') {
        submitStage = "đồng bộ đáp án";
        await saveQueue.current;
        await Promise.all(
          Object.entries(useQuizStore.getState().answers).map(([questionId, optionId]) =>
            attemptService.saveAnswer(attemptId, questionId, [optionId]),
          ),
        );
      }

      submitStage = "chấm và nộp bài";
      await attemptService.submit(attemptId);
      submitStage = "tải kết quả";
      const results = await attemptService.getResults(attemptId);
      setResultData(results);
      submitQuiz();
      toast.success(
        isAutoSubmit ? "Hết giờ, đã nộp bài tự động" : "Nộp bài thành công",
        `Bạn đạt ${results.score}/${results.total} câu đúng.`,
      );
      navigate(`/results/${attemptId}`);
    } catch (error) {
      // Timeout worker may win the race while the client flushes answers.
      try {
        const current = await attemptService.getAttempt(attemptId);
        if (current.status === 'SUBMITTED') {
          navigate(`/results/${attemptId}`);
          return;
        }
      } catch { /* Preserve local answers and show the original submit failure. */ }
      console.error("Lỗi khi nộp bài:", error);
      hasSubmittedRef.current = false;
      let failureMessage = "Lỗi không xác định. Đáp án trên máy vẫn được giữ lại.";
      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const message = error.response?.data?.message;
        const serverMessage = Array.isArray(message) ? message.join("; ") : message;
        failureMessage = error.response
          ? `HTTP ${status}: ${typeof serverMessage === "string" ? serverMessage : "Yêu cầu bị máy chủ từ chối."}`
          : "Không nhận được phản hồi từ máy chủ. Kiểm tra backend và kết nối.";
      }
      toast.error(
        "Không nộp được bài",
        `Lỗi ở bước ${submitStage}. ${failureMessage}`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (isReviewMode) return;
    if (timeLeft <= 0) {
      setTimeout(() => {
        handleSubmit(true);
      }, 0);
      return;
    }
    const timer = setInterval(
      () => setTimeLeft((prev: number) => prev - 1),
      1000,
    );
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, isReviewMode]);

  // Cảnh báo khi còn 5 phút và 1 phút. Dùng ref để mỗi mốc chỉ nhắc một lần.
  const warnedRef = useRef<Record<number, boolean>>({});
  useEffect(() => {
    if (isReviewMode || timeLeft <= 0) return;

    for (const mark of [300, 60]) {
      if (timeLeft <= mark && !warnedRef.current[mark]) {
        warnedRef.current[mark] = true;
        toast.warning(
          `Còn ${mark / 60} phút`,
          "Hết giờ hệ thống sẽ tự động nộp bài.",
        );
        break;
      }
    }
  }, [timeLeft, isReviewMode]);

  // Rời khỏi bài thi giữa giờ: xác nhận trước vì đáp án đã lưu nhưng bài chưa nộp
  const handleExit = async () => {
    const ok = await confirmDialog({
      title: "Thoát khỏi bài thi?",
      message:
        "Đáp án đã chọn vẫn được lưu, nhưng bài chưa được nộp và đồng hồ vẫn tiếp tục chạy.",
      confirmLabel: "Thoát",
      cancelLabel: "Ở lại làm bài",
      tone: "danger",
    });
    if (ok) navigate("/exams");
  };

  const formatTime = (totalSeconds: number) => {
    const safe = Math.max(0, totalSeconds);
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const seconds = safe % 60;

    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  };

  // Lưu đáp án lên server ngay khi chọn, kèm thời gian đã dùng cho câu đó
  const handleSelect = (questionId: string, optionId: string, now: number) => {
    if (!attemptId || isSubmitting || timeLeft <= 0) return;


    const last = lastInteractionRef.current ?? now;
    lastInteractionRef.current = now;
    const timeSpent = Math.min(
      600,
      Math.max(0, Math.round((now - last) / 1000)),
    );

    // Serialize writes so rapid answer changes cannot arrive out of order.
    saveQueue.current = saveQueue.current.then(() =>
      attemptService.saveAnswer(attemptId, questionId, [optionId], timeSpent),
    ).catch(() => {
      setSaveError('Một số đáp án chưa đồng bộ. Đáp án vẫn lưu trên máy; khi nộp sẽ thử gửi lại.');
    });
  };

  const handleScrollToQuestion = (index: number) => {
    jumpToQuestion(index);
    setNavOpen(false);
    questionRefs.current[index]?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const answeredCount = Object.keys(answers).length;

  // Section header động theo topic của câu hỏi, thay vì hardcode mốc index.
  // Các câu liên tiếp cùng topic được gom chung một header.
  const getSectionTitles = (index: number) => {
    const topic = questions[index]?.topic;
    if (!topic) return [];
    if (index > 0 && questions[index - 1]?.topic === topic) return [];
    const sectionLabels: Record<string, string> = {
      "Toán": "Toán học",
      "Logic - Suy luận": "Logic, phân tích số liệu",
    };
    return [{ type: "main" as const, text: (sectionLabels[String(topic)] ?? String(topic)).toUpperCase() }];
  };

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (currentStep === "playing") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [currentStep]);

  const timeClass =
    !isReviewMode && timeLeft <= 60
      ? "text-red-600 animate-pulse"
      : !isReviewMode && timeLeft <= 300
        ? "text-amber-600"
        : "text-slate-600";

  const questionNavButtons = (colSpan: string) =>
    questions.map((q, idx) => {
      const isAnswered = !!answers[q.id];
      const isReviewed = !!reviewList[q.id];
      const sectionTitles = getSectionTitles(idx);

      let btnStyle =
        "w-full min-h-11 aspect-square rounded-full flex items-center justify-center font-bold text-sm border transition-all ";

      if (isReviewMode) {
        const selectedOptionId = answers[q.id];
        const questionDetail = resultData?.details?.find(
          (d) => String(d.questionId) === String(q.id),
        );
        const correctOption = q.options.find(
          (opt) =>
            opt.isCorrect === true ||
            opt.isCorrect === "true" ||
            opt.isCorrect === 1,
        );

        const isUserCorrect =
          !!selectedOptionId &&
          ((correctOption &&
            String(correctOption.id) === String(selectedOptionId)) ||
            questionDetail?.isCorrect === true ||
            questionDetail?.correctOptionIds?.includes(selectedOptionId));

        if (isUserCorrect) {
          btnStyle += "bg-green-500 border-green-500 text-white";
        } else {
          btnStyle += "bg-red-500 border-red-500 text-white";
        }
      } else if (isReviewed) {
        btnStyle += "bg-purple-500 border-purple-500 text-white";
      } else if (isAnswered) {
        btnStyle += "bg-green-500 border-green-500 text-white";
      } else {
        btnStyle += "bg-white border-gray-200 text-gray-700 hover:bg-gray-100";
      }

      return (
        <React.Fragment key={`nav-${q.id}`}>
          {sectionTitles.map((title, i) => (
            <div
              key={`title-${idx}-${i}`}
              className={`${colSpan} text-left border-b pb-1 ${
                title.type === "main"
                  ? "mt-4 mb-1 text-[11px] font-bold text-blue-700 uppercase border-blue-200"
                  : "mt-2 mb-1 text-[10px] font-bold text-gray-500 border-gray-100"
              }`}
            >
              {title.text}
            </div>
          ))}
          <button type="button" onClick={() => handleScrollToQuestion(idx)} className={btnStyle}>
            {idx + 1}
          </button>
        </React.Fragment>
      );
    });

  return (
    <div className="flex flex-col lg:flex-row gap-6 max-w-7xl mx-auto">
      <div className="lg:hidden sticky top-0 z-30 -mx-4 px-4 py-2 bg-[#fdfbf7]/95 backdrop-blur border-b border-gray-200">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-bold text-gray-500 uppercase">Đã làm</p>
            <p className="text-lg font-black text-gray-800">
              {answeredCount}/{questions.length}
            </p>
          </div>
          <div className="flex-1 min-w-0 text-center">
            <p className="text-[11px] font-bold text-gray-500 uppercase">Còn lại</p>
            <p className={`text-lg font-black ${timeClass}`}>{formatTime(timeLeft)}</p>
          </div>
          {isReviewMode ? (
            <button
              type="button"
              onClick={() => setStep("result")}
              className="min-h-11 px-4 rounded-full bg-blue-600 text-white text-xs font-extrabold"
            >
              Kết quả
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={isSubmitting}
              className="min-h-11 px-4 rounded-full bg-amber-500 disabled:bg-amber-300 text-white text-xs font-extrabold"
            >
              {isSubmitting ? "..." : "NỘP BÀI"}
            </button>
          )}
        </div>
        <button
          type="button"
          className="mt-2 w-full min-h-11 rounded-xl border border-gray-200 bg-white text-sm font-bold text-gray-700"
          aria-expanded={navOpen}
          onClick={() => setNavOpen((open) => !open)}
        >
          {navOpen ? "Ẩn phiếu trả lời" : "Phiếu trả lời"}
        </button>
        {navOpen && (
          <div className="mt-2 max-h-[40dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
            <div className="grid grid-cols-6 gap-2">{questionNavButtons("col-span-6")}</div>
          </div>
        )}
      </div>

      {/* CỘT TRÁI */}
      <div className="flex-1 space-y-6 lg:max-h-[calc(100vh-40px)] lg:overflow-y-auto lg:pr-2">
        <div className="flex items-center gap-3">
          {saveError && <p role="alert" className="text-sm text-red-700">{saveError}</p>}
          {isReviewMode ? (
            <BackButton to="/exams" label="Danh sách đề" />
          ) : (
            <button
              type="button"
              onClick={handleExit}
              className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-white border border-gray-200 text-gray-700 shadow-sm hover:border-amber-400 hover:text-amber-600 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
            >
              <span className="transition-transform group-hover:-translate-x-0.5">
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 19l-7-7 7-7"
                  />
                </svg>
              </span>
              Thoát
            </button>
          )}

          <h1 className="flex-1 text-center text-base sm:text-xl font-black text-amber-600 uppercase tracking-wide py-3 bg-amber-50 rounded-xl border border-amber-200">
            BÀI THI THỬ
          </h1>
        </div>

        {questions.map((q, idx) => {
          const sectionTitles = getSectionTitles(idx);

          const questionDetail = resultData?.details?.find(
            (d) => String(d.questionId) === String(q.id),
          );
          const explanation = questionDetail?.explanation || q.explanation;
          const selectedOptionId = answers[q.id];

          const correctOption = q.options.find(
            (opt) =>
              opt.isCorrect === true ||
              opt.isCorrect === "true" ||
              opt.isCorrect === 1,
          );

          // Bắt buộc phải có selectedOptionId mới chấm là ĐÚNG
          const isUserCorrect =
            !!selectedOptionId &&
            ((correctOption &&
              String(correctOption.id) === String(selectedOptionId)) ||
              questionDetail?.isCorrect === true ||
              questionDetail?.correctOptionIds?.includes(selectedOptionId));

          return (
            <div key={q.id}>
              {sectionTitles.map((title, i) => (
                <h2
                  key={i}
                  className={
                    title.type === "main"
                      ? "text-xl font-black text-blue-800 mt-8 mb-4 border-b-2 border-blue-800 pb-2 uppercase tracking-wide"
                      : "text-lg font-bold text-gray-700 mt-4 mb-4"
                  }
                >
                  {title.text}
                </h2>
              ))}

              <div
                ref={(el) => {
                  questionRefs.current[idx] = el;
                }}
                className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm mb-6"
              >
                <div className="flex justify-between items-start mb-4">
                  <h3 className="text-lg font-bold text-gray-800">
                    Câu {idx + 1}
                  </h3>
                  <span className="px-3 py-1 bg-green-600 text-white text-xs font-semibold rounded-md shadow-sm">
                    Trắc nghiệm
                  </span>
                </div>

                <div
                  className="text-left text-gray-700 text-base mb-6 leading-relaxed font-medium"
                  dangerouslySetInnerHTML={{
                    // Keep the current question number in the card header only.
                    __html: DOMPurify.sanitize(q.content.replace(
                      /^((?:\s|&nbsp;|<[^>]+>)*)Câu\s*\d+\s*[:.)-]?\s*/iu,
                      "$1",
                    )),
                  }}
                />

                <div className="space-y-3 pl-2">
                  {q.options.map((opt) => {
                    const isSelected = selectedOptionId === opt.id;

                    const isThisOptionCorrect =
                      opt.isCorrect === true ||
                      opt.isCorrect === "true" ||
                      opt.isCorrect === 1 ||
                      (isReviewMode && questionDetail && opt.id !== undefined
                        ? questionDetail.correctOptionIds.includes(opt.id)
                        : false);

                    let itemClass =
                      "bg-white border-transparent hover:bg-gray-50 cursor-pointer";

                    if (isReviewMode) {
                      if (isThisOptionCorrect) {
                        itemClass =
                          "bg-green-100 border-green-500 text-green-900 cursor-default font-bold";
                      } else if (isSelected) {
                        itemClass =
                          "bg-red-100 border-red-500 text-red-900 cursor-default";
                      } else {
                        itemClass = "bg-gray-50 opacity-50 cursor-default";
                      }
                    } else if (isSelected) {
                      itemClass = "bg-blue-50 border-blue-400 cursor-pointer";
                    }

                    return (
                      <label
                        key={opt.id}
                        className={`flex items-start p-3 rounded-lg border transition-all ${itemClass}`}
                      >
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={isSelected}
                          onChange={(event) => {
                            if (isReviewMode || isSubmitting || timeLeft <= 0) return;
                            setAnswer(q.id, opt.id);
                            handleSelect(q.id, opt.id, event.timeStamp);
                          }}
                          disabled={isReviewMode || isSubmitting || timeLeft <= 0}
                          readOnly={isReviewMode}
                          className={`mt-1 w-4 h-4 ${isReviewMode ? "cursor-default" : "cursor-pointer"} text-blue-600`}
                        />
                        <span className="ml-3 font-medium">{opt.text}</span>
                      </label>
                    );
                  })}
                </div>

                {/* KHỐI HIỂN THỊ TRẠNG THÁI & GIẢI THÍCH (LUÔN HIỆN KHI XEM LẠI) */}
                {isReviewMode && (
                  <div
                    className={`mt-4 p-4 rounded-lg text-sm border ${
                      isUserCorrect
                        ? "bg-green-50 border-green-200 text-green-900"
                        : "bg-red-50 border-red-200 text-red-900"
                    }`}
                  >
                    <div
                      className={`font-bold text-base mb-1 ${isUserCorrect ? "text-green-700" : "text-red-700"}`}
                    >
                      {isUserCorrect
                        ? "✅ Chính xác!"
                        : !selectedOptionId
                          ? "⚠️ Bạn chưa làm câu này!"
                          : "❌ Sai!"}
                    </div>
                    {explanation && (
                      <div className="mt-1">
                        <span className="font-semibold">Giải thích: </span>
                        <span
                          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(explanation) }}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end mt-4 pt-4 border-t border-gray-100">
                  <button
                    onClick={() => toggleReview(q.id)}
                    className="flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-purple-600 transition"
                  >
                    <span>Lát kiểm tra lại</span>
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                        reviewList[q.id]
                          ? "border-purple-600 bg-purple-600"
                          : "border-gray-300 bg-transparent"
                      }`}
                    >
                      {reviewList[q.id] && (
                        <span className="w-2 h-2 rounded-full bg-white"></span>
                      )}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* CỘT PHẢI */}
      <div className="hidden lg:block w-full lg:w-[320px]">
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-md sticky top-6">
          <div className="grid grid-cols-2 gap-4 text-center border-b pb-4 mb-5">
            <div>
              <span className="text-gray-500 text-xs font-bold block mb-1">
                Số câu đã làm
              </span>
              <span className="text-2xl font-black text-gray-800">
                {answeredCount}/{questions.length}
              </span>
            </div>
            <div className="border-l border-gray-100">
              <span className="text-gray-500 text-xs font-bold block mb-1">
                Thời gian còn lại
              </span>
              <span className={`text-2xl font-black ${timeClass}`}>
                {formatTime(timeLeft)}
              </span>
            </div>
          </div>

          <div className="max-h-[min(500px,50dvh)] overflow-y-auto mb-6 pr-1">
            <div className="grid grid-cols-5 gap-2">{questionNavButtons("col-span-5")}</div>
          </div>

          {isReviewMode ? (
            <button
              onClick={() => setStep("result")}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-base rounded-full shadow-md transition-all mb-6 uppercase"
            >
              Về bảng kết quả
            </button>
          ) : (
            <button
              onClick={() => handleSubmit(false)}
              disabled={isSubmitting}
              className="w-full py-3 bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white font-extrabold text-base rounded-full shadow-md transition-all mb-6 uppercase"
            >
              {isSubmitting ? "ĐANG NỘP BÀI..." : "NỘP BÀI"}
            </button>
          )}

          <div className="space-y-2 border-t pt-4">
            <div className="flex items-center gap-3">
              <span className="w-4 h-4 rounded-full bg-green-500 inline-block"></span>
              <span className="text-xs font-semibold text-gray-600">
                {isReviewMode ? "Câu làm đúng" : "Câu đã làm"}
              </span>
            </div>
            {isReviewMode ? (
              <div className="flex items-center gap-3">
                <span className="w-4 h-4 rounded-full bg-red-500 inline-block"></span>
                <span className="text-xs font-semibold text-gray-600">
                  Câu làm sai hoặc chưa làm
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <span className="w-4 h-4 rounded-full border border-gray-300 bg-white inline-block"></span>
                  <span className="text-xs font-semibold text-gray-600">
                    Câu chưa làm
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-4 h-4 rounded-full bg-purple-500 inline-block"></span>
                  <span className="text-xs font-semibold text-gray-600">
                    Câu cần kiểm tra lại
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
