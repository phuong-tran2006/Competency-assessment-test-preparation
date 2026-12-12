import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Login } from "./features/auth/Login";
import { Register } from "./features/auth/Register";
import { HomePage } from "./features/home/HomePage";
import { ProtectedRoute } from "./features/auth/ProtectedRoute";
import { Toaster } from "./components/Toaster";
import { ConfirmDialog } from "./components/ConfirmDialog";

const CourseList = lazy(() => import("./features/courses/CourseList").then((m) => ({ default: m.CourseList })));
const CourseDetailPage = lazy(() => import("./features/courses/CourseDetailPage").then((m) => ({ default: m.CourseDetailPage })));
const LessonPlayer = lazy(() => import("./features/courses/LessonPlayer").then((m) => ({ default: m.LessonPlayer })));
const QuizPage = lazy(() => import("./features/quiz/QuizPage").then((m) => ({ default: m.QuizPage })));
const CreateExamPage = lazy(() => import("./features/admin/CreateExamPage").then((m) => ({ default: m.CreateExamPage })));
const AdminDashboard = lazy(() => import("./features/admin/AdminDashboard").then((m) => ({ default: m.AdminDashboard })));
const UserProfile = lazy(() => import("./features/profile/UserProfile").then((m) => ({ default: m.UserProfile })));
const InstructorDashboard = lazy(() => import("./features/instructor/InstructorDashboard").then((m) => ({ default: m.InstructorDashboard })));
const MasteryPage = lazy(() => import("./features/learning/MasteryPage").then((m) => ({ default: m.MasteryPage })));
const RecommendationsPage = lazy(() => import("./features/learning/RecommendationsPage").then((m) => ({ default: m.RecommendationsPage })));
const RecommendationDetailPage = lazy(() => import("./features/learning/RecommendationDetailPage").then((m) => ({ default: m.RecommendationDetailPage })));
const TopicPracticePage = lazy(() => import("./features/learning/TopicPracticePage").then((m) => ({ default: m.TopicPracticePage })));
const ExamList = lazy(() => import("./features/attempts/ExamList").then((m) => ({ default: m.ExamList })));
const ResultPage = lazy(() => import("./features/attempts/ResultPage").then((m) => ({ default: m.ResultPage })));
const HistoryPage = lazy(() => import("./features/attempts/HistoryPage").then((m) => ({ default: m.HistoryPage })));

function PageFallback() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-sm font-semibold text-gray-500" aria-busy="true">
      Đang tải trang…
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Toaster />
      <ConfirmDialog />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/" element={<HomePage />} />
          <Route path="/courses/:courseId" element={<CourseDetailPage />} />
          <Route path="/courses" element={<CourseList />} />
          <Route path="/exams" element={<ExamList />} />

          <Route element={<ProtectedRoute allowedRoles={["LEARNER"]} />}>
            <Route path="/profile" element={<UserProfile />} />
            <Route path="/courses/:courseId/lessons/:lessonId" element={<LessonPlayer />} />
            <Route path="/mastery" element={<MasteryPage />} />
            <Route path="/recommendations" element={<RecommendationsPage />} />
            <Route path="/recommendations/:topicId" element={<RecommendationDetailPage />} />
            <Route path="/practice-topic" element={<TopicPracticePage />} />
            <Route path="/practice-topic/:attemptId" element={<TopicPracticePage />} />
            <Route path="/practice/:examId" element={<QuizPage />} />
            <Route path="/results/:attemptId" element={<ResultPage />} />
            <Route path="/history" element={<HistoryPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={["INSTRUCTOR"]} />}>
            <Route path="/instructor" element={<InstructorDashboard />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={["ADMIN"]} />}>
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/create-exam" element={<CreateExamPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
