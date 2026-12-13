# System Test Report & Advanced-Component Evaluation

*(Final Submission Package — Item 6)*

| Metadata | Details |
| --- | --- |
| **Course** | CO3103 — Programming Integration Project (Software Engineering), Semester 261 |
| **Group** | Group 20 — Tran Thi Yen Phuong (2412794), Tran Ngoc Phuong Mai (2452720), Pham Minh Ky (2411820) |
| **Lecturer** | Tran Truong Tan Phat |
| **Project Title** | V-ACT Online Learning & Competency Assessment Test Preparation Platform |
| **Advanced Component** | Direction 2 — Personalized Learning Paths & Recommendations (Elo Mastery + Prerequisite Knowledge Graph) |
| **Verified Source Baseline** | Commit `cc57c90` on branch `main` |
| **Verification Date & Environment** | 2026-12-13 (Node.js `v24.22.1`, Windows; CI pipeline runs on Ubuntu 24.04 + PostgreSQL 16) |
| **Supporting Artifacts** | [recommendation-evaluation.json](evaluation/recommendation-evaluation.json) · [recommendation-evaluation-summary.csv](evaluation/recommendation-evaluation-summary.csv) · [test-verification-summary.json](evaluation/test-verification-summary.json) · [backend-delivery.md](../apps/backend/docs/backend-delivery.md) |

---

## Executive Summary

1. **System Testing (Part 1)**:
   - All standalone automated checks executed directly on the repository **PASS 100%**: Backend strict TypeScript check (`check:types`), **15/15 Jest unit test suites with 160/160 passing tests** (including **42 unit tests** dedicated to Mastery, Elo, Prerequisite DAG, and Recommendations), **1/1 HTTP smoke E2E test**, full question-bank integrity validation (**492 questions & 3 × 120-question V-ACT exams** via `validate:bank`), release secret generation verification (`release-env.test.mjs`), Frontend production build (**126 modules**), and ESLint (**0 errors, 0 warnings**).
   - PostgreSQL 16 integration suites, 50-concurrent-submission load/concurrency testing, cross-browser Playwright E2E tests (Chromium, Firefox, WebKit, iPhone 13 mobile), API v1 contract freeze verification, dependency security audits, and Docker Compose container smoke checks are fully automated in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (see Section 1.4 for exact scope, environment status, and reproduction commands).
2. **Advanced-Component Evaluation (Part 2)**:
   - Deterministic offline evaluation (`seed = 2612026`, `n = 500` simulated learners per scenario) built directly on the production Elo module ([`elo.ts`](../apps/backend/src/mastery/elo.ts)), prerequisite DAG engine ([`prerequisites.ts`](../apps/backend/src/mastery/prerequisites.ts)), and the real **492-question V-ACT dataset** split 70/30 per topic into disjoint history and held-out pools.
   - On the production **5-topic V-ACT catalog** (primary scenario `S1A`, prerequisite-actionable weak points): **Elo + Prerequisite DAG** achieves **`Precision@3 = 0.8047 ± 0.0196`**, **`NDCG@3 = 0.8070 ± 0.0195`**, and **`0.0%` prerequisite violations** — significantly outperforming both **B1 (Most-Attempted: `P@3 = 0.5520`, `NDCG@3 = 0.3497`, `17.0%` violations)** and **B2 (Lowest-Accuracy: `P@3 = 0.5713`, `NDCG@3 = 0.5392`, `27.0%` violations)** ($p < 10^{-15}$).
   - On the expanded **12-subtopic V-ACT scalability benchmark** (`S2A`, random chance floor `P@3 = 0.250`): **Elo + Prerequisite DAG** reaches **`P@3 = 0.6300`**, **`NDCG@3 = 0.6305`**, and **`0.1%` prerequisite violations** — **2.68× higher Precision@3** and **2.95× higher NDCG@3** than B2 (`0.2347` / `0.2140`, `48.4%` violations).
   - Under a **noisy 4-choice MCQ stress test** (`S1C`: 25% random guessing, 5% careless slip — intentionally violating Elo's logistic assumption), production Elo + DAG maintains **`P@3 = 0.8327`** and **`NDCG@3 = 0.7688`** (`+0.3159` NDCG@3 over B2, $p < 10^{-15}$).
   - In prequential online prediction across **32,992 answer events**, production Elo achieves **`LogLoss = 0.6253`**, **`Accuracy@0.5 = 68.35%`**, and strong latent ability recovery (**Pearson $r = 0.8659$**). The production adaptive difficulty selector ([`recommendedDifficultyRange`](../apps/backend/src/mastery/elo.ts)) raises the fraction of questions falling within the learner's Zone of Proximal Development ($P \in [0.40, 0.75]$) from **24.35%** (random selection) to **38.20%** (**+56.9% relative gain**).

---

## Part 1 — System Test Report

### 1.1. Testing Strategy & Verification Pyramid

The platform is verified across six complementary layers covering business logic, data quality, RBAC security, concurrency safety, cross-browser UI behavior, and deployment readiness:

| Layer | Tooling / Scripts | Verification Objectives |
| --- | --- | --- |
| **1. Static Analysis & Data Quality** | `tsc --noEmit`, `eslint`, `validate_bank.ts` | Strict TypeScript validation (`strict: true`), code linting, schema validation for all 492 questions, and V-ACT 120-question exam blueprint integrity. |
| **2. Unit Testing** | Jest (`apps/backend/src/**/*.spec.ts`) | Isolated verification of difficulty-weighted scoring, Elo updates, prerequisite DAG cycle/threshold rules, RBAC guards, exam blueprints, course sequencing, and admin services. |
| **3. HTTP Smoke E2E** | Jest E2E (`apps/backend/test/app.e2e-spec.ts`) | Verifies full NestJS `AppModule` bootstrap and HTTP listener responsiveness. |
| **4. PostgreSQL Integration & Load** | `seed-proof.ts`, `assessment-proof.ts`, `release-proof.cjs`, `submit-load.mjs` | Runs against disposable PostgreSQL 16 databases: idempotent seeding, immutable answer snapshots, all **82 frozen API v1 routes**, 401/403 RBAC, immediate locked-user JWT revocation, **50 concurrent submissions + retries**, and full-table backup/restore MD5 parity. |
| **5. Cross-Browser & Mobile E2E** | Playwright (`apps/frontend/tests/delivery.spec.ts`) | 7 end-to-end user journeys executed across 4 targets: Desktop Chrome, Firefox, Safari (WebKit), and iPhone 13 Mobile. |
| **6. Security, API Freeze & Container Smoke** | `release-env.test.mjs`, `check-api-freeze.mjs`, `npm audit`, Docker Compose + Caddy | Verifies staging/production secret isolation, OpenAPI v1 contract freeze (82 operations), high-severity dependency audits, production container builds, and Caddy HTTPS gateway validation. |

### 1.2. Directly Verified Local Checks

The following commands were executed directly on the verified source tree (`npm run verify`, `test:e2e`, `release-env.test.mjs`, and `eval:recommendations`). Machine-readable results are stored in [test-verification-summary.json](evaluation/test-verification-summary.json).

| Check | Command | Status | Verified Output |
| --- | --- | :---: | --- |
| Backend TypeScript Check | `npm --prefix apps/backend run check:types` | **PASS** | 0 errors across `src/`, `prisma/`, and `test/` (`strict: true`) |
| Backend Unit Test Suite | `npm --prefix apps/backend run test -- --runInBand` | **PASS** | **15/15 suites**, **160/160 tests passed** (13.17 s) |
| Backend Production Build | `npm --prefix apps/backend run build` | **PASS** | NestJS compilation (`dist/`) succeeded with 0 errors |
| Backend HTTP Smoke E2E | `npm --prefix apps/backend run test:e2e -- --runInBand` | **PASS** | **1/1 suite**, **1/1 test passed** (7.50 s) |
| Question Bank Validation | `npm run validate:bank` | **PASS** | 4 × 100 bank questions + 92 yearly exam questions = **492 valid questions**; 3 × 120-question exams matching blueprint; **90 unique English questions** across exams |
| Release Secrets Guard Test | `node --test scripts/release-env.test.mjs` | **PASS** | **1/1 test passed** (0.72 s): isolated staging/prod secrets, 64-hex `JWT_SECRET`, no stdout leakage, overwrite protection |
| Frontend Production Build | `npm --prefix apps/frontend run build` | **PASS** | `tsc -b && vite build` compiled **126 modules** (4.83 s) |
| Frontend Linting | `npm --prefix apps/frontend run lint` | **PASS** | `eslint .` — 0 errors, 0 warnings |
| Advanced-Component Evaluation | `npm run eval:recommendations` | **PASS** | 6 scenarios × 500 learners, built-in IR metric assertions passed, JSON + CSV exported |

### 1.3. Backend Unit Test Suite Breakdown (15/15 Suites, 160/160 PASS)

| # | Test Suite | Tests | Status | Duration | Primary Coverage Scope |
| --- | --- | ---: | :---: | ---: | --- |
| 1 | [`src/mastery/mastery.service.spec.ts`](../apps/backend/src/mastery/mastery.service.spec.ts) | 36 | PASS | 810 ms | Prerequisite DAG (ancestor cycles, self-cycles, valid diamonds, threshold `1300`), PostgreSQL advisory locks, recommendation ranking, practice duration boundaries (`1–180` min), `recommendedDifficulty`, deterministic tie-breaking by `topicId`. |
| 2 | [`src/attempts/attempts.service.spec.ts`](../apps/backend/src/attempts/attempts.service.spec.ts) | 34 | PASS | 805 ms | Placement/practice/exam attempt lifecycle, answer saving, server-side timer & auto-submit on expiry, idempotent submit retries, per-topic score/time analysis, transactional Elo mastery updates. |
| 3 | [`src/data-quality/question-bank.spec.ts`](../apps/backend/src/data-quality/question-bank.spec.ts) | 29 | PASS | 328 ms | Question schema validation, sequential unique indices, difficulty bounds `[0, 1]`, valid single-choice answers, and V-ACT 120-question blueprint constraints. |
| 4 | [`src/common/configure-app.spec.ts`](../apps/backend/src/common/configure-app.spec.ts) | 14 | PASS | 1,426 ms | Security headers (`X-Content-Type-Options: nosniff`), strict CORS origin validation, rejecting placeholder secrets in production, and disabling Swagger docs by default in production. |
| 5 | [`src/attempts/scoring.spec.ts`](../apps/backend/src/attempts/scoring.spec.ts) | 7 | PASS | 127 ms | Difficulty-weighted scoring (`questionWeight(d) = 1 + d`), score rounding (`roundScore`), and exact option-set correctness matching. |
| 6 | [`src/mastery/elo.spec.ts`](../apps/backend/src/mastery/elo.spec.ts) | 6 | PASS | 128 ms | Elo formula (`INITIAL_RATING = 1200`, `K = 32`), monotonic difficulty reward/penalty, mastery tier boundaries, clamping `NaN`/`Infinity`/out-of-range difficulties, and `recommendedDifficultyRange`. |
| 7 | [`src/attempts/passage-practice.spec.ts`](../apps/backend/src/attempts/passage-practice.spec.ts) | 6 | PASS | 147 ms | Keeping shared reading-comprehension `passage` groups intact during topic practice generation. |
| 8 | [`src/exams/exams.service.spec.ts`](../apps/backend/src/exams/exams.service.spec.ts) | 6 | PASS | 770 ms | Exam listing/detail queries and redacting sensitive fields (`isCorrect`, `explanation`) from public endpoints. |
| 9 | [`src/attempts/exam-blueprint.spec.ts`](../apps/backend/src/attempts/exam-blueprint.spec.ts) | 5 | PASS | 658 ms | Enforcing official V-ACT exam section distribution (30 Vietnamese + 30 English + 30 Mathematics + 30 Logic/Scientific Reasoning = 120 questions). |
| 10 | [`src/learning/learning.service.spec.ts`](../apps/backend/src/learning/learning.service.spec.ts) | 5 | PASS | 740 ms | Enrolling in `PUBLISHED` courses, course prerequisite checks, ordered lesson progression (403 on skipping lessons), and course resume state. |
| 11 | [`src/exams/exams.controller.spec.ts`](../apps/backend/src/exams/exams.controller.spec.ts) | 4 | PASS | 2,470 ms | Exam route wiring and controller-level access guards. |
| 12 | [`src/management/management.service.spec.ts`](../apps/backend/src/management/management.service.spec.ts) | 3 | PASS | 764 ms | Admin statistics, course moderation, report resolution, and `AuditLog` persistence. |
| 13 | [`src/health/health.controller.spec.ts`](../apps/backend/src/health/health.controller.spec.ts) | 2 | PASS | 766 ms | `/api/health` returning HTTP 200 when PostgreSQL is reachable and HTTP 503 when disconnected. |
| 14 | [`src/questions/questions.service.spec.ts`](../apps/backend/src/questions/questions.service.spec.ts) | 2 | PASS | 1,341 ms | Question bank CRUD operations and answer-key protection. |
| 15 | [`src/app.controller.spec.ts`](../apps/backend/src/app.controller.spec.ts) | 1 | PASS | 1,245 ms | Root application controller liveness endpoint. |
| | **Total** | **160** | **PASS** | **13.17 s** | **15/15 suites passing (100%)** |

### 1.4. PostgreSQL Integration, Concurrency/Load, Cross-Browser E2E & CI Suites

> **Environment Transparency Note:** During local report generation on this Windows machine, local PostgreSQL 16 (`127.0.0.1:5432`) and Docker were not running (`ECONNREFUSED`), so environment-dependent suites are **not** marked as locally executed. All of these suites are automated in GitHub Actions ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) on Ubuntu 24.04 + PostgreSQL 16 and upload verification artifacts (`database-verification`, `final-release-evidence`). They can also be reproduced locally using the commands in Section 3.2.

| Test Suite | Source File(s) | CI Job | Automated Verification Scope |
| --- | --- | --- | --- |
| **Seed Integration Proof** | [`apps/backend/test/seed-proof.ts`](../apps/backend/test/seed-proof.ts) | `backend-checks` | Double-run idempotency on a blank database, 3 roles + `bcrypt` password checks, 5 topics, 2 prerequisite edges, 492 questions, 3 × 120 exams, demo Elo parity with `updateRating`, FK `Restrict`, index/query-plan verification, schema drift check, `seed:production` mode, SHA-256 backup, and full restore. |
| **Assessment Integration Proof** | [`apps/backend/test/assessment-proof.ts`](../apps/backend/test/assessment-proof.ts) | `backend-checks` | Full HTTP completion of all 3 × 120-question exams, answer secrecy before submission, immutable answer snapshots after question edits/reseed, retry idempotency on mastery, and full-table MD5 restore fingerprint parity. |
| **Release API & RBAC Proof** | [`apps/backend/test/release-proof.cjs`](../apps/backend/test/release-proof.cjs) | `release-proof` | Live HTTP calls through production middleware covering **all 82 frozen API v1 operations** ([`api-operations.v1.json`](../apps/backend/docs/api-operations.v1.json)); verifies 401 without JWT, 403 when Student invokes Instructor/Admin routes, immediate JWT invalidation for `LOCKED` users, concurrent DAG cycle rejection, question/course CRUD, and `AuditLog` entries. |
| **Concurrency & Load Test (50 Submits)** | [`apps/backend/test/submit-load.mjs`](../apps/backend/test/submit-load.mjs) | `release-proof` | Fires **50 concurrent `POST /api/attempts/:id/submit` requests** for the same learner plus 50 concurrent retries of a single attempt; records `p50 / p95 / p99 / max` latency, asserts 0 failures, exact `+50` mastery attempt increments, and Elo parity with sequential grading (enforced via row lock + `pg_advisory_xact_lock`). |
| **Cross-Browser & Mobile E2E (28 Runs)** | [`apps/frontend/tests/delivery.spec.ts`](../apps/frontend/tests/delivery.spec.ts) | `release-proof` | **7 user-journey E2E tests × 4 Playwright projects** (`chromium`, `firefox`, `webkit`, `iPhone 13 mobile`): (1) live homepage exam/course metadata, (2) student sees ≥ 3 recommendations → starts practice → reloads page with preserved answer → submits, (3) instructor question CRUD persisted via API, (4) ordered lesson resume & running-attempt recovery from profile, (5) admin course approval + stats/audit logs + zero mobile horizontal overflow, (6) HTTP 503 error recovery & Retry buttons, (7) mastery page → recommendation detail → direct practice launch. |
| **API Freeze, Security Audit & Container Smoke** | [`scripts/check-api-freeze.mjs`](../scripts/check-api-freeze.mjs), [`scripts/smoke-release-containers.mjs`](../scripts/smoke-release-containers.mjs) | `frontend-checks`, `release-proof` | OpenAPI v1 operation diff against the 82 frozen routes; `npm audit --audit-level=high` for backend & frontend; Docker Compose production image build, maintenance seed, container smoke test, and `Caddyfile` validation. |

### 1.5. Proposal Acceptance Criteria Traceability Matrix

Mapped directly against the Key User Stories in the approved proposal (`group20_proposal.pdf`, Section 3.2):

| ID | User Story & Acceptance Criteria | Status | Automated Verification & Scope Notes |
| --- | --- | :---: | --- |
| **S1** | Register, set `targetScore`, complete placement quiz, enroll in courses, resume from latest lesson ("Continue"), view in-progress/completed lists | **Passed** | `attempts.service.spec.ts`, `learning.service.spec.ts`, `release-proof.cjs`, `delivery.spec.ts` (case #4: ordered lesson resume & running-attempt recovery). |
| **S2** | Generate timed practice set by subject/topic/difficulty/duration; server timer & auto-submit; difficulty-weighted grading; per-topic analysis, time per question & explanations | **Passed** | `attempts.service.spec.ts`, `scoring.spec.ts`, `passage-practice.spec.ts`, `assessment-proof.ts`, `delivery.spec.ts` (case #2). |
| **S3** | Receive ≥ 3 personalized recommendations with short reasons; changing available minutes updates recommended practice count; prerequisite enforcement | **Passed** | `mastery.service.spec.ts` (36 tests), `elo.spec.ts` (6 tests), `release-proof.cjs` (`items.length >= 3`), `delivery.spec.ts` (cases #2 & #7). |
| **T1** | Instructor creates/edits/hides courses, manages tagged question bank, views enrolled students & results | **Passed** | `questions.service.spec.ts`, `learning.service.spec.ts`, `release-proof.cjs`, `delivery.spec.ts` (case #3: Question CRUD). Note: transitioning courses from `DRAFT` to `PUBLISHED` is moderated by Admin for content quality control. |
| **A1** | Admin manages users (status/lock/unlock), moderates courses, resolves reports, views platform statistics and audit logs | **Passed** | `management.service.spec.ts`, `release-proof.cjs` (verifies `LOCKED` users immediately receive 401), `delivery.spec.ts` (case #5: course approval + `MODERATE_COURSE` audit entry). |
| **C1** | Report content, per-lesson discussions, notifications, and password reset via email link | **Partial** | Content report review/resolution is implemented and verified (`GET /api/admin/reports`, `PATCH /api/admin/reports/:id/resolve`). Ancillary features outside the core learning/assessment loop (lesson comments, notification center, SMTP email password recovery) were deferred from the frozen 82-endpoint API v1 scope and documented for future work. |
| **Overall** | RBAC authorization (403 on unauthorized API calls), hashed passwords (`bcrypt`), no secrets committed, automated tests covering grading/recommendations/permissions + full E2E flow | **Passed** | `configure-app.spec.ts`, `release-env.test.mjs`, `seed-proof.ts`, `release-proof.cjs`, `delivery.spec.ts`, `ci.yml`. Note: external production hosting/HTTPS provisioning, secret rotation, and off-host alert recipients are operational go-live gates tracked in [`operations.md`](../apps/backend/docs/operations.md). |

---

## Part 2 — Advanced-Component Evaluation

### 2.1. Algorithm Overview & Production Configuration

The advanced component (**Direction 2: Personalized Learning Paths & Recommendations**) combines a **one-sided per-topic Elo Rating System** with a **Prerequisite Knowledge Graph (DAG)** to drive a continuous *Assessment → Mastery Estimation → Prerequisite-Aware Recommendation → Adaptive Practice* loop:

- **Question Difficulty Mapping** ([`elo.ts`](../apps/backend/src/mastery/elo.ts)):

$$d_q \in [0, 1] \implies R_q = 800 + 1200 \cdot d_q \in [800, 2000]$$

- **Predicted Probability of a Correct Answer**:

$$P(\text{correct} \mid \theta_{u,t}, d_q) = \frac{1}{1 + 10^{(R_q - \theta_{u,t}) / 400}}$$

- **Transactional Elo Update** (applied to answered questions only; unanswered items affect exam score but not mastery; serialized per user via `pg_advisory_xact_lock`):

$$\theta_{u,t} \leftarrow \theta_{u,t} + K \cdot \bigl(R - P(\text{correct} \mid \theta_{u,t}, d_q)\bigr), \quad \text{where } \theta_{\text{init}} = 1200,\; K = 32$$

- **Fail-Closed Prerequisite DAG Gate** ([`prerequisites.ts`](../apps/backend/src/mastery/prerequisites.ts)):
  - Canonical V-ACT prerequisite edges: `Toán` (Mathematics) → `Logic - Suy luận` (Logic & Reasoning) → `Suy luận khoa học` (Scientific Reasoning); `Tiếng Việt` (Vietnamese) and `Tiếng Anh` (English) are independent foundation topics.
  - A topic is marked `eligible = true` only if **all transitive prerequisite ancestors** satisfy $\theta \ge 1300$ and the ancestor subgraph is acyclic (iterative DFS fails closed on any detected cycle).
- **Recommendation Ranking & Adaptive Difficulty** ([`mastery.service.ts`](../apps/backend/src/mastery/mastery.service.ts)):
  - Eligible topics are ranked ascending by `masteryScore` (weakest eligible topic first), tie-broken deterministically by `topicId`.
  - Recommended practice length for available time $m \in [1, 180]$ minutes: $\min(\text{available}, \max(1, \lfloor m/2 \rfloor))$.
  - Adaptive difficulty band via [`recommendedDifficultyRange`](../apps/backend/src/mastery/elo.ts): `< 1000 → [0, 0.5]`, `[1000, 1300) → [0.25, 0.75]`, `[1300, 1600) → [0.5, 1.0]`, `>= 1600 → [0.75, 1.0]`.

### 2.2. Dataset & Experimental Protocol

All experiments are implemented in [`apps/backend/test/evaluate-recommendations.ts`](../apps/backend/test/evaluate-recommendations.ts) using a fixed deterministic PRNG seed (`2612026`) and `n = 500` simulated learner profiles per scenario (exceeding the proposal's minimum requirement of 100 profiles).

#### Real V-ACT Question Bank Breakdown (492 Questions)

All 492 real questions are loaded via `readBanks()` and `readCatalog()` and deterministically split **70% History Pool / 30% Held-Out Pool** within each topic so no question ever appears in both training history and held-out evaluation:

| V-ACT Topic | Total Questions | History Pool (70%) | Held-Out Pool (30%) | Difficulty Range | Mean Difficulty | Mean `questionRating` |
| --- | ---: | ---: | ---: | :---: | ---: | ---: |
| `Toán` (Mathematics) | 207 | 145 | 62 | 0.00 – 1.00 | 0.4758 | 1371 |
| `Tiếng Việt` (Vietnamese) | 85 | 59 | 26 | 0.25 – 0.75 | 0.4706 | 1365 |
| `Tiếng Anh` (English) | 100 | 70 | 30 | 0.25 – 0.75 | 0.4800 | 1376 |
| `Logic - Suy luận` *(prereq: Toán)* | 40 | 28 | 12 | 0.50 – 1.00 | 0.7250 | 1670 |
| `Suy luận khoa học` *(prereq: Logic)* | 60 | 42 | 18 | 0.50 – 1.00 | 0.7250 | 1670 |
| **Total** | **492** | **344** | **148** | **0.00 – 1.00** | **0.5338** | **1441** |

> **Key Empirical Dataset Property:** Questions in `Logic - Suy luận` and `Suy luận khoa học` have substantially higher mean difficulty (`0.725`, `questionRating = 1670`) than the three foundation topics (`0.471–0.480`, `questionRating = 1365–1376`). Raw accuracy therefore systematically penalizes harder sections even for capable learners, causing difficulty-unaware baselines (B2) to misrank weak points and frequently recommend prerequisite-blocked topics.

#### Compared Models

1. **Random (Chance Floor)**: Uniform random topic ordering to anchor the statistical baseline (`Precision@3 = 3/5 = 0.600` for $N = 5$; `3/12 = 0.250` for $N = 12$).
2. **B1 — Most-Attempted Topics** *(Proposal Baseline 1)*: Recommends topics in descending order of historical attempt count.
3. **B2 — Lowest-Accuracy Topics** *(Proposal Baseline 2)*: Recommends topics in ascending order of historical raw accuracy (`correct / attempts`), ignoring both question difficulty and prerequisites.
4. **Elo-Only (Ablation, No DAG)**: Ascending production Elo rating with the prerequisite gate disabled — isolates the standalone value of difficulty-aware Elo over B2.
5. **Elo + Prerequisite DAG (Production)**: Exact production ranking logic from [`MasteryService.recommendations()`](../apps/backend/src/mastery/mastery.service.ts).

#### Ground Truth & IR Metrics

- On each learner's unseen **held-out quiz** (10 unseen questions per topic from the Held-Out Pool), difficulty-adjusted weakness is computed strictly from held-out responses $R_{u,q} \in \{0, 1\}$:

$$\text{Weakness}_{\text{adj}}(u, t) = \frac{1}{|H_t|} \sum_{q \in H_t} \Bigl(P(\text{correct} \mid 1400, d_q) - R_{u,q}\Bigr)$$

  The top-3 weakest ground-truth topics receive graded relevance $\text{rel} \in \{3, 2, 1\}$; all other topics receive `0`.
- **Precision@k**: Fraction of top-$k$ recommended topics matching the ground-truth top-$k$ weak topics.
- **NDCG@3**: Standard exponential-gain Normalized Discounted Cumulative Gain:

$$\text{DCG@3} = \sum_{i=1}^{3} \frac{2^{\text{rel}(r_i)} - 1}{\log_2(i + 1)}, \qquad \text{NDCG@3} = \frac{\text{DCG@3}}{\text{IDCG@3}}$$

- **PrereqViol@3**: Fraction of top-3 recommendations having at least one prerequisite ancestor with true latent mastery $\theta^* < 1300$ (pedagogical safety metric).
- **Statistical Significance**: Two-sided paired t-tests over per-learner score differences ($n = 500$) with 95% confidence intervals (95% CI).

---

### 2.3. Primary Results — Production 5-Topic V-ACT Catalog (`n = 500` Learners)

#### Scenario S1A (Primary): Prerequisite-Actionable Weak Points under Realistic Mixed-Difficulty Practice

*Learner history consists of a placement quiz (6 questions/topic) plus realistic self-study sessions with practice-frequency skew and mixed difficulty tiers (e.g., stronger students attempting advanced sets such as `bank_adv100`, weaker students practicing easier sets).*

| Model | P@1 | P@2 | Precision@3 (±95% CI) | NDCG@3 (±95% CI) | PrereqViol@3 |
| --- | ---: | ---: | :---: | :---: | ---: |
| Random (Chance Floor) | 0.2240 | 0.4220 | 0.6027 ± 0.0178 | 0.5151 ± 0.0237 | 17.4% |
| B1: Most-Attempted Topics | 0.0740 | 0.2780 | 0.5520 ± 0.0178 | 0.3497 ± 0.0215 | 17.0% |
| B2: Lowest-Accuracy Topics | 0.2220 | 0.3990 | 0.5713 ± 0.0199 | 0.5392 ± 0.0231 | 27.0% |
| Elo-Only (Ablation, No DAG) | 0.5300 | 0.6110 | 0.6753 ± 0.0182 | 0.7334 ± 0.0195 | 18.8% |
| **Elo + Prerequisite DAG (Production)** | **0.6040** | **0.7160** | **0.8047 ± 0.0196** | **0.8070 ± 0.0195** | **0.0%** |

- **Statistically Significant Gains of Production (Elo + DAG)**:
  - vs. **B1**: $\Delta\text{P@3} = +0.2527$ ($t = 19.43, p < 10^{-15}$), $\Delta\text{NDCG@3} = +0.4574$ ($t = 28.30, p < 10^{-15}$).
  - vs. **B2**: $\Delta\text{P@3} = +0.2333$ ($t = 13.13, p < 10^{-15}$), $\Delta\text{NDCG@3} = +0.2678$ ($t = 16.12, p < 10^{-15}$), while eliminating prerequisite violations (**27.0% → 0.0%**).
- **Ablation Breakdown**: Difficulty-aware **Elo-Only** alone gains `+0.1941` NDCG@3 over raw-accuracy B2 ($t = 18.34, p < 10^{-15}$); adding the **Prerequisite DAG** contributes a further `+0.1294` P@3, `+0.0736` NDCG@3, and drops prerequisite violations from `18.8%` to `0.0%`.

#### Scenario S1B (Ablation): Unconstrained Weak Points (Ignoring Prerequisites in Ground Truth)

*Identical history to S1A, but scored against unconstrained held-out weakness across all 5 topics regardless of prerequisite readiness.*

| Model | P@1 | P@2 | Precision@3 (±95% CI) | NDCG@3 (±95% CI) | PrereqViol@3 |
| --- | ---: | ---: | :---: | :---: | ---: |
| Random (Chance Floor) | 0.2260 | 0.4250 | 0.6033 ± 0.0173 | 0.5166 ± 0.0236 | 17.4% |
| B1: Most-Attempted Topics | 0.0760 | 0.2440 | 0.5087 ± 0.0166 | 0.3257 ± 0.0213 | 17.0% |
| B2: Lowest-Accuracy Topics | 0.2540 | 0.4840 | 0.6887 ± 0.0179 | 0.6115 ± 0.0217 | 27.0% |
| **Elo-Only (Ablation, No DAG)** | 0.5140 | **0.6470** | **0.7540 ± 0.0169** | **0.7635 ± 0.0188** | 18.8% |
| Elo + Prerequisite DAG (Production) | **0.5600** | 0.6390 | 0.6600 ± 0.0184 | 0.7273 ± 0.0212 | **0.0%** |

> **Pedagogical Trade-Off Analysis:** Under unconstrained weakness, **Elo-Only** achieves the highest overall accuracy (`P@3 = 0.7540`, `NDCG@3 = 0.7635`, beating B2 with $p = 5.98 \times 10^{-13}$ on P@3 and $p < 10^{-15}$ on NDCG@3). **Production (Elo + DAG)** still achieves the best top-1 precision (`P@1 = 0.5600`) and outperforms B2 by `+0.1158` on `NDCG@3` ($t = 6.98, p = 3.0 \times 10^{-12}$), while intentionally trading a small, statistically non-significant difference in unconstrained `P@3` (`0.6600` vs. B2 `0.6887`, $\Delta = -0.0287, p = 0.0658$) in order to withhold advanced topics (`Logic`, `Suy luận khoa học`) until `Toán` reaches `1300` — reducing prerequisite violations from **27.0% to 0.0%**.

#### Scenarios S1C (Noisy 4-Choice MCQ Stress Test) & S1D (Uniform Controlled History)

| Scenario | Model | P@1 | P@3 (±95% CI) | NDCG@3 (±95% CI) | PrereqViol@3 | Δ NDCG@3 vs. B2 ($p$) |
| --- | --- | ---: | :---: | :---: | ---: | :---: |
| **S1C — Noisy 4-Choice MCQ** *(25% guessing, 5% slip)* | B1: Most-Attempted | 0.1040 | 0.5673 ± 0.0180 | 0.4047 ± 0.0224 | 19.2% | — |
| | B2: Lowest-Accuracy | 0.1540 | 0.5320 ± 0.0178 | 0.4529 ± 0.0231 | 27.9% | — |
| | Elo-Only | 0.3740 | 0.6720 ± 0.0182 | 0.6592 ± 0.0225 | 17.8% | +0.2063 ($p < 10^{-15}$) |
| | **Elo + DAG (Prod)** | **0.4180** | **0.8327 ± 0.0181** | **0.7688 ± 0.0185** | **1.2%** | **+0.3159 ($p < 10^{-15}$)** |
| **S1D — Uniform History** *(12 random Q/topic, no skew)* | B1: Most-Attempted | 0.0560 | 0.5013 ± 0.0180 | 0.3501 ± 0.0215 | 31.3% | — |
| | B2: Lowest-Accuracy | 0.2160 | 0.5653 ± 0.0206 | 0.5282 ± 0.0236 | 29.2% | — |
| | Elo-Only | 0.5100 | 0.6593 ± 0.0185 | 0.7081 ± 0.0212 | 20.2% | +0.1799 ($p < 10^{-15}$) |
| | **Elo + DAG (Prod)** | **0.5880** | **0.7927 ± 0.0207** | **0.7905 ± 0.0203** | **0.1%** | **+0.2622 ($p < 10^{-15}$)** |

- **S1C** demonstrates robustness under **model mismatch**: even when learner answers follow a 4-choice MCQ guessing/slip process instead of a pure Elo logistic curve, Elo + DAG retains a `+0.3159` NDCG@3 advantage over B2. The slight `1.2%` prerequisite violation rate occurs when lucky 25% guesses briefly push estimated `Toán` Elo above `1300` while true ability remains below threshold.
- **S1D** proves that even with **zero practice-frequency or within-topic difficulty selection bias**, Elo + DAG still beats B2 by `+0.2622` NDCG@3 because B2 remains confounded by the real V-ACT question bank's cross-topic difficulty disparity (`0.725` vs. `0.475`).

---

### 2.4. Scalability Benchmark — 12 V-ACT Sub-Topics (`S2A`, `S2B`)

Because the production catalog currently contains $N = 5$ top-level topics, random selection already yields a high `Precision@3` floor (`3/5 = 0.600`). To test fine-grained top-3 selection where random chance is only **`3/12 = 0.250`**, we evaluated an expanded **12-subtopic V-ACT benchmark** organized into a 3-level prerequisite DAG anchored to the real section difficulty distributions:

| Scenario | Model | P@1 | P@2 | Precision@3 (±95% CI) | NDCG@3 (±95% CI) | PrereqViol@3 |
| --- | --- | ---: | ---: | :---: | :---: | ---: |
| **S2A — 12 Sub-Topics (Actionable)** | Random (Chance Floor) | 0.0820 | 0.1700 | 0.2487 ± 0.0188 | 0.2066 ± 0.0218 | 36.8% |
| | B1: Most-Attempted | 0.0220 | 0.0770 | 0.1833 ± 0.0179 | 0.1084 ± 0.0152 | 31.7% |
| | B2: Lowest-Accuracy | 0.0960 | 0.1550 | 0.2347 ± 0.0199 | 0.2140 ± 0.0232 | 48.4% |
| | Elo-Only (No DAG) | 0.2440 | 0.3180 | 0.3760 ± 0.0206 | 0.3940 ± 0.0267 | 39.2% |
| | **Elo + DAG (Production)** | **0.4160** | **0.5300** | **0.6300 ± 0.0265** | **0.6305 ± 0.0270** | **0.1%** |
| **S2B — 12 Sub-Topics (Unconstrained)** | Random (Chance Floor) | 0.0880 | 0.1640 | 0.2633 ± 0.0194 | 0.2077 ± 0.0217 | 36.8% |
| | B1: Most-Attempted | 0.0240 | 0.0570 | 0.1247 ± 0.0167 | 0.0821 ± 0.0149 | 31.7% |
| | B2: Lowest-Accuracy | 0.1080 | 0.2000 | 0.2927 ± 0.0207 | 0.2483 ± 0.0238 | 48.4% |
| | **Elo-Only (No DAG)** | 0.2480 | **0.3540** | **0.4433 ± 0.0216** | **0.4340 ± 0.0276** | 39.2% |
| | Elo + DAG (Production) | **0.2740** | 0.3340 | 0.3687 ± 0.0198 | 0.3983 ± 0.0271 | **0.1%** |

At 12-subtopic granularity, **both Elo-Only and Production Elo + DAG significantly beat B1 and B2 across every metric** ($p \le 5.35 \times 10^{-7}$ even in unconstrained `S2B`, and $p < 10^{-15}$ in `S2A`), while cutting prerequisite violations from **48.4% (B2)** down to **0.1%**.

---

### 2.5. Prequential Predictive Quality, Ability Recovery & Cold-Start Calibration

Strict prequential (online, no-leakage) evaluation over all **32,992 chronological answer events** in `S1A` (global correct rate `baseRate = 40.06%`):

| Predictive Model | Brier Score *(↓ better)* | LogLoss *(↓ better)* | Accuracy@0.5 *(↑ better)* | Brier Skill vs. B-0 |
| --- | ---: | ---: | ---: | ---: |
| B-0: Global Base-Rate | 0.2401 | 0.6733 | 59.94% | 0.0% |
| B-1: Static Question Difficulty (`1 - difficulty`) | 0.1958 | 0.8471 | 67.43% | +18.4% |
| **Elo Production (`init = 1200, K = 32`)** | **0.2089** | **0.6253** | **68.35%** | **+13.0%** |
| Best Grid-Calibrated Elo (`init = 1400, K = 48`) | **0.1813** | **0.5401** | **73.40%** | **+24.5%** |

- **Latent Ability Recovery (500 learners × 5 topics)**: Production Elo achieves **Pearson $r = 0.8659$**, `MAE = 158.1` Elo points, and `RMSE = 189.9` Elo points (improving to **$r = 0.9494$**, `MAE = 107.2` after 30 questions/topic in the calibration grid).
- **Hyperparameter Sensitivity Grid (`INITIAL_RATING × K`)**:

| Config (`init`, `K`) | Brier ↓ | LogLoss ↓ | Accuracy@0.5 ↑ | BSS vs. B-0 | Ability $r$ (30 Qs) | Ability MAE (30 Qs) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `(1400, 48)` — Best Brier/LogLoss | **0.1813** | **0.5401** | **73.40%** | +24.5% | 0.9457 | 75.0 |
| `(1300, 48)` | 0.1856 | 0.5542 | 71.82% | +22.7% | 0.9462 | **74.7** |
| `(1400, 32)` | 0.1856 | 0.5511 | 73.38% | +22.7% | 0.9489 | 98.1 |
| `(1200, 48)` | 0.2000 | 0.5995 | 69.98% | +16.7% | 0.9465 | 80.1 |
| **`(1200, 32)` — Current Production** | **0.2089** | **0.6253** | **68.35%** | **+13.0%** | **0.9494** | **107.2** |
| `(1200, 16)` | 0.2209 | 0.6609 | 67.26% | +8.0% | 0.9507 | 156.4 |

> **Design Rationale:** Because the real question bank averages `questionRating = 1441`, starting learners at `INITIAL_RATING = 1200` slightly underestimates strong learners on their earliest questions (yielding Brier `0.2089` vs. `0.1813` for `(1400, 48)`). However, production **deliberately retains `INITIAL_RATING = 1200 < 1300`** to enforce **fail-closed prerequisite safety**: brand-new learners must demonstrate mastery ($\ge 1300$) before unlocking advanced topics (`Logic`, `Suy luận khoa học`), rather than starting unlocked at `1400`. A principled next-version enhancement is a **decaying K-factor** (e.g., $K = 48$ during the initial placement quiz for fast cold-start convergence from `1200`, decaying to $K = 24\text{–}32$ thereafter).

### 2.6. Adaptive Difficulty Alignment (`recommendedDifficultyRange`)

Evaluated over **2,000 learner ability samples** ($\theta \in [900, 1850]$) selecting from the real 492-question bank, targeting the Zone of Proximal Development (ZPD, $P(\text{correct}) \in [0.40, 0.75]$, centered at `0.55`):

| Question Selection Strategy | In-ZPD Rate `[0.40, 0.75]` | Mean Absolute Deviation $\|P - 0.55\|$ |
| --- | ---: | ---: |
| Uniform Random Bank Selection | 24.35% | 0.3140 |
| **Production `recommendedDifficultyRange(rating)`** | **38.20%** *(+56.9% relative)* | **0.2669** *(-15.0% error)* |

### 2.7. Limitations & Future Work

1. **Simulated Learner Assumptions**: As explicitly acknowledged in Proposal Section 4.3, offline `Precision@3` and `NDCG@3` benchmarks rely on simulated learner profiles. Although we mitigated model-assumption bias through a mismatched 4-choice MCQ noise stress test (`S1C`) and a uniform-history control (`S1D`), simulation cannot fully replace longitudinal logs from real V-ACT candidates.
2. **Coarse 5-Topic Production Granularity**: With only 5 top-level sections, the random `Precision@3` floor is `0.600`. Tagging the question bank into finer sub-topics (as demonstrated in `S2A/S2B` with $N = 12$) unlocks much larger practical recommendation gains.
3. **One-Sided Item Difficulty Calibration**: Production holds instructor-assigned question difficulties $d_q$ fixed and updates only learner mastery $\theta_{u,t}$, since reliable two-sided item calibration requires roughly ≥ 100 real student responses per question to avoid parameter drift.
4. **Student Pilot Study (10–15 Users)**: Qualitative usefulness ratings (1–5 scale) from a live student pilot are not generated programmatically by the repository; any collected survey findings should be appended here or summarized in the Final Report PDF prior to defense.

---

## Part 3 — Reproduction Guide

Run all commands from the repository root (`Competency-assessment-test-preparation/`), requiring Node.js ≥ `22.22.3`:

### 3.1. Standalone Checks & Advanced-Component Benchmark (No PostgreSQL Required)

```powershell
# 1. Install dependencies
npm ci --prefix apps/backend
npm ci --prefix apps/frontend

# 2. Run typecheck, 160 unit tests, backend build, 492-question validation, frontend build & lint
npm run verify

# 3. Run backend HTTP smoke E2E test
$env:JWT_SECRET = "local-smoke-test-secret"
npm --prefix apps/backend run test:e2e -- --runInBand

# 4. Run release secret generation test
node --test scripts/release-env.test.mjs

# 5. Reproduce all Precision@3, NDCG@3, Brier/LogLoss & ZPD metrics (exports JSON + CSV)
npm run eval:recommendations
```

### 3.2. PostgreSQL Integration, 50-Concurrent Submit Load & Playwright Cross-Browser E2E

```powershell
# Start local PostgreSQL 16 (requires CREATE DATABASE privilege)
docker compose up -d postgres
$env:TEST_DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/postgres?schema=public"

# Run full database, assessment, release API & 50-concurrent submit proofs
npm --prefix apps/backend run test:seed:integration
npm --prefix apps/backend run test:assessment:integration
npm --prefix apps/backend run test:release:integration

# Run cross-browser & mobile Playwright E2E (Terminal 1: API fixture, Terminal 2: Playwright)
npm --prefix apps/backend run test:release:integration -- --serve
# Terminal 2:
cd apps/frontend
npx playwright install chromium firefox webkit
npm run test:e2e
```
