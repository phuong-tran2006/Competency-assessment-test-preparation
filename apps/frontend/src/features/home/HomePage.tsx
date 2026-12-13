import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { toast, confirmDialog } from "../../store/uiStore";
import { authService } from "../../services/auth.service";
import { RequestState } from "../management/shared";
import { useApi } from "../management/request";
import type { PageData } from "../management/shared";
import "./home.css";
import { BRAND, ROUTES, STR } from "./strings";
import ExamCard from "../../components/ExamCard";



/* ---------- sections ---------- */

function Navbar() {
  const { isAuthenticated, user } = useAuthStore();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  // Đăng xuất qua service: xóa phiên store lẫn token, tránh trạng thái treo
  const handleLogout = async () => {
    const ok = await confirmDialog({
      title: "Đăng xuất khỏi tài khoản?",
      message: "Bạn sẽ cần đăng nhập lại để tiếp tục luyện thi.",
      confirmLabel: "Đăng xuất",
      tone: "danger",
    });
    if (!ok) return;

    await authService.logout();
    toast.info("Đã đăng xuất", "Hẹn gặp lại bạn.");
    navigate("/login", { replace: true });
  };

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  const getProfileRoute = () => {
    if (user?.role === "INSTRUCTOR") return "/instructor";
    if (user?.role === "ADMIN") return "/admin/dashboard";
    return "/profile";
  };

  const closeMenu = () => setMenuOpen(false);

  const navLinkClass =
    "font-semibold text-gray-600 hover:text-amber-500 transition-colors min-h-11 flex items-center";

  const navLinks = user?.role === "INSTRUCTOR" ? (
    <>
      <Link to="/instructor?tab=courses" className={navLinkClass} onClick={closeMenu}>
        Quản lý Khóa học
      </Link>
      <Link to="/instructor?tab=questions" className={navLinkClass} onClick={closeMenu}>
        Ngân hàng Câu hỏi
      </Link>
      <Link to="/instructor?tab=results" className={navLinkClass} onClick={closeMenu}>
        Kết quả Học viên
      </Link>
    </>
  ) : (
    <>
      <a href="#courses" className={navLinkClass} onClick={closeMenu}>
        Khóa học
      </a>
      <Link to={ROUTES.exams} className={navLinkClass} onClick={closeMenu}>
        {STR.nav.exams}
      </Link>
      {isAuthenticated && (user?.role === "LEARNER" || user?.role === "STUDENT") && (
        <>
          <Link to="/mastery" className={navLinkClass} onClick={closeMenu}>
            Mức thành thạo
          </Link>
          <Link to="/recommendations" className={navLinkClass} onClick={closeMenu}>
            Gợi ý luyện tập
          </Link>
        </>
      )}
      <a href="#how" className={navLinkClass} onClick={closeMenu}>
        {STR.nav.how}
      </a>
      <a href="#structure" className={navLinkClass} onClick={closeMenu}>
        {STR.nav.structure}
      </a>
    </>
  );

  return (
    <header className="w-full bg-white border-b border-gray-100 sticky top-0 z-50">
      <div className="w-full px-4 lg:px-12 py-3 flex items-center justify-between gap-3 mx-auto">
        <Link
          to={ROUTES.home}
          className="text-xl sm:text-2xl font-black text-blue-900 tracking-wide hover:opacity-80 transition shrink-0"
          onClick={closeMenu}
        >
          {BRAND}
        </Link>

        <nav
          className="hidden md:flex gap-8 items-center"
          aria-label="Điều hướng chính"
        >
          {navLinks}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {isAuthenticated ? (
            <div className="flex items-center gap-2 sm:gap-4">
              <Link
                to={getProfileRoute()}
                className="flex items-center gap-2 min-h-11"
                aria-label="Hồ sơ"
              >
                <div className="w-9 h-9 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold shadow-sm">
                  {user?.name?.charAt(0)?.toUpperCase() || "U"}
                </div>
                <span className="hidden sm:inline font-bold text-gray-800 hover:text-amber-600">
                  {user?.name || "Học viên"}
                </span>
              </Link>

              <button
                onClick={handleLogout}
                className="min-h-11 px-2 text-sm font-medium text-red-600 hover:text-red-700"
                aria-label="Đăng xuất"
              >
                <span className="hidden sm:inline">Đăng xuất</span>
                <span className="sm:hidden" aria-hidden="true">✕</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 sm:gap-4">
              <Link
                to={ROUTES.login}
                className="min-h-11 flex items-center text-sm font-bold text-blue-900"
              >
                Đăng nhập
              </Link>
              <Link
                to={ROUTES.register}
                className="hidden sm:inline-flex min-h-11 px-5 items-center bg-amber-500 text-white text-sm font-bold rounded-lg shadow-md hover:bg-amber-600"
              >
                Đăng ký
              </Link>
            </div>
          )}

          <button
            type="button"
            className="md:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg border border-gray-200 text-gray-800"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? "Đóng menu" : "Mở menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              {menuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {menuOpen && (
        <div
          id="mobile-nav"
          className="md:hidden border-t border-gray-100 bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 flex flex-col gap-1"
        >
          {navLinks}
          {!isAuthenticated && (
            <Link
              to={ROUTES.register}
              className="mt-2 min-h-11 inline-flex items-center justify-center bg-amber-500 text-white text-sm font-bold rounded-lg"
              onClick={closeMenu}
            >
              Đăng ký
            </Link>
          )}
        </div>
      )}
    </header>
  );
}

function Hero() {
  const { isAuthenticated, user } = useAuthStore();
  const isInstructor = user?.role === "INSTRUCTOR";

  return (
    <section className="hero">
      <div className="container hero__inner">
        <span className="tag">
          {isInstructor ? "Khu vực Quản trị Giảng viên" : STR.hero.badge}
        </span>
        <h1 className="hero__title">
          {isInstructor
            ? `Xin chào, ${user?.name || "Giảng viên"}! Quản lý học tập hiệu quả.`
            : STR.hero.title}
        </h1>
        <p className="hero__subtitle">
          {isInstructor
            ? "Hệ thống hỗ trợ biên soạn khóa học, quản lý ngân hàng câu hỏi gắn thẻ (tags) và theo dõi kết quả đánh giá năng lực của học viên."
            : STR.hero.subtitle}
        </p>
        <div className="hero__cta">
          {isInstructor ? (
            <Link to="/instructor" className="btn btn--primary btn--lg">
              Vào Bảng điều khiển Quản trị
            </Link>
          ) : (
            <>
              <Link to={ROUTES.exams} className="btn btn--primary btn--lg">
                {STR.hero.ctaPrimary}
              </Link>
              {!isAuthenticated && (
                <Link to={ROUTES.register} className="btn btn--outline btn--lg">
                  {STR.hero.ctaSecondary}
                </Link>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const { user } = useAuthStore();
  if (user?.role === "INSTRUCTOR") return null;

  return (
    <section id="how" className="section section--tint">
      <div className="container">
        <h2 className="section__title">{STR.how.title}</h2>
        <ol className="grid grid--4 steps">
          {STR.how.steps.map((step, index) => (
            <li
              key={step.title}
              className={`card step ${step.available ? "" : "step--soon"}`}
            >
              <span className="step__number">{index + 1}</span>
              <h3 className="card__title">{step.title}</h3>
              <p className="card__text">{step.text}</p>
              {!step.available && <span className="badge">{STR.how.soon}</span>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function ExamStructure() {
  const { user } = useAuthStore();
  if (user?.role === "INSTRUCTOR") return null;

  return (
    <section id="structure" className="section">
      <div className="container">
        <h2 className="section__title">{STR.structure.title}</h2>
        <p className="section__lead">{STR.structure.summary}</p>
        <div className="grid grid--5">
          {STR.structure.sections.map((s) => (
            <div key={s.name} className="card stat">
              <span className="stat__number">{s.questions}</span>
              <span className="stat__unit">{STR.structure.unit}</span>
              <span className="stat__label">{s.name}</span>
            </div>
          ))}
        </div>
        <p className="note">{STR.structure.source}</p>
      </div>
    </section>
  );
}

function FeaturedExams() {
  const { user } = useAuthStore();
  const request = useApi<{ id: string; title: string; description: string | null; _count: { questions: number } }[]>('/exams');
  const exams = (request.data ?? []).slice(0, 3).map((exam) => ({ ...exam, description: exam.description ?? '', questionCount: exam._count.questions }));


  if (user?.role === "INSTRUCTOR") {
    return (
      <section className="section section--tint">
        <div className="container">
          <h2 className="section__title">
            Khóa học & Ngân hàng câu hỏi của tôi
          </h2>
          <p className="section__lead text-center mb-8">
            Truy cập nhanh vào các công cụ quản lý nội dung giảng dạy và theo
            dõi tiến độ của học viên.
          </p>
          <div className="grid grid--3">
            <div className="card exam">
              <h3 className="card__title">Quản lý Khóa học</h3>
              <p className="card__text">
                Tạo mới, chỉnh sửa đề cương, xuất bản hoặc ẩn các chương trình
                học.
              </p>
              <div className="exam__footer">
                <Link to="/instructor?tab=courses" className="btn btn--primary">
                  Truy cập
                </Link>
              </div>
            </div>
            <div className="card exam">
              <h3 className="card__title">Ngân hàng Câu hỏi</h3>
              <p className="card__text">
                Quản lý kho câu hỏi trắc nghiệm, gắn thẻ chủ đề và độ khó.
              </p>
              <div className="exam__footer">
                <Link
                  to="/instructor?tab=questions"
                  className="btn btn--primary"
                >
                  Quản lý kho đề
                </Link>
              </div>
            </div>
            <div className="card exam">
              <h3 className="card__title">Kết quả Học viên</h3>
              <p className="card__text">
                Xem danh sách học viên đăng ký, chấm điểm và phản hồi bài làm.
              </p>
              <div className="exam__footer">
                <Link to="/instructor?tab=results" className="btn btn--primary">
                  Xem thống kê
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-[#FFFDF5] py-20">
      <div className="max-w-7xl mx-auto px-4 text-center">
        <h2 className="text-3xl font-bold text-blue-900 mb-12">
          Bộ đề luyện tập
        </h2>

        <RequestState {...request} retry={request.refresh}>
        {exams.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
            {exams.map((exam) => (
              <ExamCard key={exam.id} exam={exam} />
            ))}
          </div>
        ) : (
          <p className="text-gray-500 mb-8">Chưa có bộ đề nào để hiển thị.</p>
        )}

        </RequestState>
        <Link to={ROUTES.exams}>
          <button className="border-2 border-orange-400 text-orange-500 hover:bg-orange-50 font-bold py-3 px-8 rounded-lg transition-colors">
            Xem tất cả bộ đề
          </button>
        </Link>
      </div>
    </section>
  );
}

function Courses() {
  const { user } = useAuthStore();
  const request = useApi<PageData<{ id: string; title: string; description: string | null }>>('/courses?limit=3');
  if (user?.role === 'INSTRUCTOR') return null;
  return <section id="courses" className="section"><div className="container">
    <h2 className="section__title text-center">Khóa học</h2>
    <RequestState {...request} retry={request.refresh} empty={request.data?.items.length === 0 ? 'Chưa có khóa học được xuất bản. Vui lòng quay lại sau.' : undefined}>
      <div className="grid grid--3">{request.data?.items.map((course) => <article key={course.id} className="card"><h3 className="card__title">{course.title}</h3><p className="card__text">{course.description}</p><Link to={'/courses/' + course.id} className="btn btn--primary">Xem khóa học</Link></article>)}</div>
    </RequestState></div></section>;
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <p>{STR.footer.project}</p>
        <p className="footer__disclaimer">{STR.footer.disclaimer}</p>
      </div>
    </footer>
  );
}

/* ---------- page ---------- */

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();

  useEffect(() => {
    if (user?.role === "ADMIN") {
      navigate("/admin/dashboard", { replace: true });
    } else if (user?.role === "INSTRUCTOR") {
      navigate("/instructor", { replace: true });
    }
  }, [user, navigate]);

  return (
    <div className="home">
      <Navbar />
      <main>
        <Hero />
        <HowItWorks />
        <ExamStructure />
        <Courses />
        <FeaturedExams />
      </main>
      <Footer />
    </div>
  );
}
