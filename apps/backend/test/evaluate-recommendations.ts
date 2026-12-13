/**
 * Reproducible offline evaluation for the V-ACT Advanced Component:
 * Personalized Learning Paths & Recommendations (Elo Mastery + Prerequisite DAG).
 *
 * Uses production Elo formulas (`src/mastery/elo.ts`), prerequisite DAG enforcement
 * (`src/mastery/prerequisites.ts`), and the real 492-question V-ACT dataset
 * (`prisma/lib/question-bank.ts`) with a deterministic PRNG seed so every number
 * in the report is 100% reproducible without needing a live PostgreSQL instance.
 *
 * Usage:
 *   npm --prefix apps/backend run eval:recommendations
 *   npm --prefix apps/backend run eval:recommendations -- --learners=500 --seed=2612026
 */
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  INITIAL_RATING,
  K_FACTOR,
  expectedScore,
  questionRating,
  recommendedDifficultyRange,
  updateRating,
} from '../src/mastery/elo';
import { unmetPrerequisites } from '../src/mastery/prerequisites';
import {
  BankQ,
  TOPIC_NAMES,
  TOPIC_PREREQUISITES,
  readBanks,
  readCatalog,
} from '../prisma/lib/question-bank';

type Edge = { topicId: string; prerequisiteId: string };

type ModelName =
  | 'Random'
  | 'B1_MostAttempted'
  | 'B2_LowestAccuracy'
  | 'Elo_Only'
  | 'Elo_Prerequisite_Prod';

interface MetricSummary {
  mean: number;
  sd: number;
  ci95Half: number;
}

interface PairedTest {
  delta: number;
  tStat: number;
  pValue: number;
}

interface ModelMetrics {
  model: ModelName;
  label: string;
  precisionAt1: MetricSummary;
  precisionAt2: MetricSummary;
  precisionAt3: MetricSummary;
  ndcgAt3: MetricSummary;
  prerequisiteViolationAt3: MetricSummary;
  vsB1_ndcg3?: PairedTest;
  vsB2_ndcg3?: PairedTest;
  vsB1_p3?: PairedTest;
  vsB2_p3?: PairedTest;
}

interface ScenarioResult {
  id: string;
  title: string;
  description: string;
  topicCount: number;
  learners: number;
  historyRegime: 'realistic_skewed' | 'uniform_controlled';
  responseModel: 'logistic_elo' | 'noisy_mcq_4choice';
  groundTruthType: 'actionable_prerequisite_aware' | 'unconstrained_weakness';
  models: ModelMetrics[];
}

interface TopicBankStat {
  topic: string;
  totalQuestions: number;
  historyPool: number;
  heldOutPool: number;
  minDifficulty: number;
  maxDifficulty: number;
  meanDifficulty: number;
  meanQuestionRating: number;
}

interface GridPoint {
  initialRating: number;
  kFactor: number;
  brier: number;
  logLoss: number;
  accuracyAt05: number;
  brierSkillVsB0: number;
  abilityCorr: number;
  abilityMae: number;
}

interface EvaluationReport {
  generatedAt: string;
  seed: number;
  learnersPerScenario: number;
  productionConfig: {
    initialRating: number;
    kFactor: number;
    prerequisiteThreshold: number;
    topicCount: number;
    topics: readonly string[];
    prerequisites: ReadonlyArray<{ topic: string; prerequisite: string }>;
  };
  questionBank: {
    totalQuestions: number;
    byTopic: TopicBankStat[];
  };
  scenarios: ScenarioResult[];
  predictiveEvaluation: {
    totalEvents: number;
    baseRate: number;
    models: Array<{
      name: string;
      brier: number;
      logLoss: number;
      accuracyAt05: number;
      brierSkillVsB0: number;
    }>;
    abilityRecovery: {
      pearsonR: number;
      maeElo: number;
      rmseElo: number;
    };
    coldStartGrid: GridPoint[];
  };
  adaptiveDifficultyCheck: {
    samples: number;
    zpdTargetRange: [number, number];
    randomSelectionInZpdRate: number;
    productionAdaptiveInZpdRate: number;
    meanAbsProbErrorFrom055Random: number;
    meanAbsProbErrorFrom055Adaptive: number;
  };
}

// ============================================================================
// Deterministic PRNG & Statistical Helpers
// ============================================================================

function createRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = (mean = 0, sd = 1) => {
    const u1 = Math.max(1e-12, next());
    const u2 = next();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return mean + z * sd;
  };
  const int = (min: number, maxInclusive: number) =>
    min + Math.floor(next() * (maxInclusive - min + 1));
  const shuffle = <T>(arr: readonly T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  return { next, normal, int, shuffle };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function summarize(values: number[]): MetricSummary {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance =
    n > 1
      ? values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1)
      : 0;
  const sd = Math.sqrt(variance);
  const ci95Half = 1.96 * (sd / Math.sqrt(n));
  return {
    mean: round4(mean),
    sd: round4(sd),
    ci95Half: round4(ci95Half),
  };
}

/** Two-sided p-value from standard normal approximation (accurate for n >= 100). */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function pairedTTest(a: number[], b: number[]): PairedTest {
  assert.equal(a.length, b.length);
  const diffs = a.map((v, i) => v - b[i]);
  const n = diffs.length;
  const mean = diffs.reduce((acc, d) => acc + d, 0) / n;
  const variance =
    diffs.reduce((acc, d) => acc + (d - mean) ** 2, 0) / Math.max(1, n - 1);
  const se = Math.sqrt(variance / n);
  if (se < 1e-12) {
    return {
      delta: round4(mean),
      tStat: mean === 0 ? 0 : Math.sign(mean) * 999,
      pValue: mean === 0 ? 1 : 0,
    };
  }
  const tStat = mean / se;
  const pValue = Math.max(0, Math.min(1, 1 - erf(Math.abs(tStat) / Math.SQRT2)));
  return {
    delta: round4(mean),
    tStat: Math.round(tStat * 100) / 100,
    pValue: Number(pValue.toExponential(2)),
  };
}

// ============================================================================
// Standard Information Retrieval Metrics (Precision@k, NDCG@k) + Self-Tests
// ============================================================================

export function precisionAtK(
  ranked: readonly string[],
  relevant: ReadonlySet<string>,
  k: number,
): number {
  const top = ranked.slice(0, k);
  if (!top.length) return 0;
  const hits = top.filter((id) => relevant.has(id)).length;
  return hits / k;
}

export function dcgAtK(
  ranked: readonly string[],
  gains: ReadonlyMap<string, number>,
  k: number,
): number {
  let sum = 0;
  for (let i = 0; i < Math.min(k, ranked.length); i += 1) {
    const rel = gains.get(ranked[i]) ?? 0;
    sum += (Math.pow(2, rel) - 1) / Math.log2(i + 2);
  }
  return sum;
}

export function ndcgAtK(
  ranked: readonly string[],
  gains: ReadonlyMap<string, number>,
  k: number,
): number {
  const idealOrder = [...gains.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
  const idcg = dcgAtK(idealOrder, gains, k);
  if (idcg <= 0) return 0;
  return dcgAtK(ranked, gains, k) / idcg;
}

function brierScore(preds: number[], actuals: number[]): number {
  return (
    preds.reduce((acc, p, i) => acc + (p - actuals[i]) ** 2, 0) / preds.length
  );
}

function logLossScore(preds: number[], actuals: number[]): number {
  const eps = 1e-12;
  return (
    preds.reduce((acc, p, i) => {
      const q = clamp(p, eps, 1 - eps);
      return acc - (actuals[i] * Math.log(q) + (1 - actuals[i]) * Math.log(1 - q));
    }, 0) / preds.length
  );
}

function accuracyAt05(preds: number[], actuals: number[]): number {
  const hits = preds.filter((p, i) => (p >= 0.5 ? 1 : 0) === actuals[i]).length;
  return hits / preds.length;
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    cov += dx * dy;
    vx += dx * dx;
    vy += dy * dy;
  }
  return cov / Math.sqrt(vx * vy);
}

function verifyMetricImplementations() {
  const gains = new Map([
    ['t1', 3],
    ['t2', 2],
    ['t3', 1],
    ['t4', 0],
    ['t5', 0],
  ]);
  const relevant = new Set(['t1', 't2', 't3']);
  assert.equal(precisionAtK(['t1', 't2', 't3'], relevant, 3), 1);
  assert.equal(precisionAtK(['t4', 't5', 't1'], relevant, 3), 1 / 3);
  assert.equal(ndcgAtK(['t1', 't2', 't3'], gains, 3), 1);
  assert.ok(ndcgAtK(['t3', 't2', 't1'], gains, 3) < 1);
  assert.ok(ndcgAtK(['t3', 't2', 't1'], gains, 3) > ndcgAtK(['t4', 't5', 't3'], gains, 3));
  assert.equal(ndcgAtK(['t4', 't5'], gains, 2), 0);
}

// ============================================================================
// Question Bank & Multi-Subtopic Catalog Setup
// ============================================================================

interface QuestionItem {
  topicId: string;
  difficulty: number;
}

function loadRealVactQuestions(): {
  all: QuestionItem[];
  historyByTopic: Map<string, QuestionItem[]>;
  heldOutByTopic: Map<string, QuestionItem[]>;
  stats: TopicBankStat[];
} {
  const raw: BankQ[] = [
    ...readBanks().flatMap((b) => b.items),
    ...readCatalog().flatMap((e) => e.questions),
  ];
  const all: QuestionItem[] = raw.map((q) => ({
    topicId: q.topicId,
    difficulty: q.difficulty,
  }));
  const splitRng = createRng(991001);
  const historyByTopic = new Map<string, QuestionItem[]>();
  const heldOutByTopic = new Map<string, QuestionItem[]>();
  const stats: TopicBankStat[] = [];

  for (const topic of TOPIC_NAMES) {
    const items = all.filter((q) => q.topicId === topic);
    const shuffled = splitRng.shuffle(items);
    const heldOutCount = Math.max(10, Math.round(shuffled.length * 0.3));
    const heldOut = shuffled.slice(0, heldOutCount);
    const history = shuffled.slice(heldOutCount);
    historyByTopic.set(topic, history);
    heldOutByTopic.set(topic, heldOut);
    const diffs = items.map((q) => q.difficulty);
    const meanDiff = diffs.reduce((a, b) => a + b, 0) / diffs.length;
    stats.push({
      topic,
      totalQuestions: items.length,
      historyPool: history.length,
      heldOutPool: heldOut.length,
      minDifficulty: Math.min(...diffs),
      maxDifficulty: Math.max(...diffs),
      meanDifficulty: round4(meanDiff),
      meanQuestionRating: Math.round(questionRating(meanDiff)),
    });
  }
  return { all, historyByTopic, heldOutByTopic, stats };
}

/**
 * Secondary 12-subtopic V-ACT scalability benchmark (resolves the 3/5 = 0.60
 * random Precision@3 floor of the 5-topic catalog while keeping V-ACT structure).
 */
const SUBTOPICS_12 = [
  { id: 'toan-dai-so', parentSection: 'Toán', prereqs: [] as string[] },
  { id: 'toan-ham-so', parentSection: 'Toán', prereqs: ['toan-dai-so'] },
  { id: 'toan-giai-tich', parentSection: 'Toán', prereqs: ['toan-ham-so'] },
  { id: 'toan-xac-suat', parentSection: 'Toán', prereqs: ['toan-dai-so'] },
  { id: 'tv-ngu-phap', parentSection: 'Tiếng Việt', prereqs: [] as string[] },
  { id: 'tv-doc-hieu', parentSection: 'Tiếng Việt', prereqs: ['tv-ngu-phap'] },
  { id: 'ta-ngu-phap', parentSection: 'Tiếng Anh', prereqs: [] as string[] },
  { id: 'ta-doc-hieu', parentSection: 'Tiếng Anh', prereqs: ['ta-ngu-phap'] },
  { id: 'logic-menh-de', parentSection: 'Logic - Suy luận', prereqs: ['toan-dai-so'] },
  { id: 'logic-du-lieu', parentSection: 'Logic - Suy luận', prereqs: ['toan-xac-suat', 'logic-menh-de'] },
  { id: 'kh-vat-ly', parentSection: 'Suy luận khoa học', prereqs: ['toan-ham-so', 'logic-du-lieu'] },
  { id: 'kh-hoa-sinh', parentSection: 'Suy luận khoa học', prereqs: ['logic-du-lieu'] },
] as const;

function buildSubtopicPools(realByTopic: Map<string, QuestionItem[]>) {
  const rng = createRng(772026);
  const historyByTopic = new Map<string, QuestionItem[]>();
  const heldOutByTopic = new Map<string, QuestionItem[]>();
  const edges: Edge[] = [];
  const topicIds = SUBTOPICS_12.map((s) => s.id);

  for (const sub of SUBTOPICS_12) {
    for (const pre of sub.prereqs) {
      edges.push({ topicId: sub.id, prerequisiteId: pre });
    }
    const sourceDiffs = (realByTopic.get(sub.parentSection) ?? []).map((q) => q.difficulty);
    const makeItems = (count: number): QuestionItem[] =>
      Array.from({ length: count }, (_, idx) => {
        const base = sourceDiffs[idx % sourceDiffs.length] ?? 0.5;
        // Spread difficulties across [0.1, 0.95] anchored to the real section bank
        const d = clamp(base + (rng.next() - 0.5) * 0.4, 0.05, 0.95);
        return { topicId: sub.id, difficulty: Math.round(d * 20) / 20 };
      });
    historyByTopic.set(sub.id, makeItems(40));
    heldOutByTopic.set(sub.id, makeItems(15));
  }
  return { topicIds, edges, historyByTopic, heldOutByTopic };
}

// ============================================================================
// Learner Simulation & Ranking Models
// ============================================================================

interface LearnerTopicHistory {
  attempts: number;
  correct: number;
  elo: number;
}

interface SimulatedEvent {
  learnerId: number;
  topicId: string;
  difficulty: number;
  correct: boolean;
}

function answerProbability(
  trueAbility: number,
  difficulty: number,
  responseModel: 'logistic_elo' | 'noisy_mcq_4choice',
): number {
  const logistic = expectedScore(trueAbility, difficulty);
  if (responseModel === 'logistic_elo') return logistic;
  // 4-choice MCQ model: 25% random guessing floor, 5% careless slip ceiling
  return 0.25 + 0.7 * logistic;
}

function generateTrueAbilities(
  topics: readonly string[],
  edges: readonly Edge[],
  rng: ReturnType<typeof createRng>,
): Map<string, number> {
  const prereqsOf = new Map<string, string[]>();
  for (const e of edges) {
    const list = prereqsOf.get(e.topicId) ?? [];
    list.push(e.prerequisiteId);
    prereqsOf.set(e.topicId, list);
  }
  // Topological order (guaranteed acyclic)
  const visited = new Set<string>();
  const order: string[] = [];
  const visit = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    for (const p of prereqsOf.get(id) ?? []) visit(p);
    order.push(id);
  };
  for (const t of topics) visit(t);

  const baseline = 1080 + rng.next() * 540; // learner general proficiency ~[1080, 1620]
  const abilities = new Map<string, number>();
  for (const t of order) {
    const parents = prereqsOf.get(t) ?? [];
    const independent = baseline + rng.normal(0, 230);
    let raw = independent;
    if (parents.length > 0) {
      const parentMean =
        parents.reduce((acc, p) => acc + (abilities.get(p) ?? baseline), 0) /
        parents.length;
      // Soft domain correlation (0.50 parent influence + 0.50 independent aptitude)
      raw = 0.5 * parentMean + 0.5 * independent;
    }
    abilities.set(t, clamp(Math.round(raw), 900, 1850));
  }
  return abilities;
}

function sampleFromPool(
  pool: readonly QuestionItem[],
  count: number,
  rng: ReturnType<typeof createRng>,
  difficultyPreference: 'any' | 'easy' | 'hard',
): QuestionItem[] {
  let candidates = [...pool];
  if (difficultyPreference === 'easy') {
    const sorted = [...pool].sort((a, b) => a.difficulty - b.difficulty);
    candidates = sorted.slice(0, Math.max(4, Math.ceil(sorted.length * 0.5)));
  } else if (difficultyPreference === 'hard') {
    const sorted = [...pool].sort((a, b) => b.difficulty - a.difficulty);
    candidates = sorted.slice(0, Math.max(4, Math.ceil(sorted.length * 0.5)));
  }
  const picked: QuestionItem[] = [];
  for (let i = 0; i < count; i += 1) {
    picked.push(candidates[rng.int(0, candidates.length - 1)]);
  }
  return picked;
}

function rankByModels(
  topics: readonly string[],
  edges: readonly Edge[],
  history: Map<string, LearnerTopicHistory>,
  rng: ReturnType<typeof createRng>,
): Record<ModelName, string[]> {
  const ratings = new Map(topics.map((t) => [t, history.get(t)?.elo ?? INITIAL_RATING]));

  const randomOrder = rng.shuffle(topics);

  // B1: Most-attempted topics (descending attempt count)
  const b1 = [...topics].sort((a, b) => {
    const diff = (history.get(b)?.attempts ?? 0) - (history.get(a)?.attempts ?? 0);
    return diff !== 0 ? diff : a.localeCompare(b);
  });

  // B2: Lowest-accuracy topics (ascending raw accuracy correct/attempts)
  const accOf = (t: string) => {
    const h = history.get(t);
    return !h || h.attempts === 0 ? 0.5 : h.correct / h.attempts;
  };
  const b2 = [...topics].sort((a, b) => {
    const diff = accOf(a) - accOf(b);
    return Math.abs(diff) > 1e-12 ? diff : a.localeCompare(b);
  });

  // Elo-Only (ablation without prerequisite gate)
  const eloOnly = [...topics].sort((a, b) => {
    const diff = (ratings.get(a) ?? INITIAL_RATING) - (ratings.get(b) ?? INITIAL_RATING);
    return Math.abs(diff) > 1e-12 ? diff : a.localeCompare(b);
  });

  // Production Elo + Prerequisite DAG (exact MasteryService.recommendations sort)
  const eligibleMap = new Map(
    topics.map((t) => [t, unmetPrerequisites(t, [...edges], ratings, 1300).length === 0]),
  );
  const eloProd = [...topics].sort((a, b) => {
    const eligDiff = Number(eligibleMap.get(b)) - Number(eligibleMap.get(a));
    if (eligDiff !== 0) return eligDiff;
    const eloDiff = (ratings.get(a) ?? INITIAL_RATING) - (ratings.get(b) ?? INITIAL_RATING);
    return Math.abs(eloDiff) > 1e-12 ? eloDiff : a.localeCompare(b);
  });

  return {
    Random: randomOrder,
    B1_MostAttempted: b1,
    B2_LowestAccuracy: b2,
    Elo_Only: eloOnly,
    Elo_Prerequisite_Prod: eloProd,
  };
}

const MODEL_META: ReadonlyArray<{ key: ModelName; label: string }> = [
  { key: 'Random', label: 'Random (Chance Floor)' },
  { key: 'B1_MostAttempted', label: 'B1: Most-Attempted Topics' },
  { key: 'B2_LowestAccuracy', label: 'B2: Lowest-Accuracy Topics' },
  { key: 'Elo_Only', label: 'Elo-Only (Ablation, No DAG)' },
  { key: 'Elo_Prerequisite_Prod', label: 'Elo + Prerequisite DAG (Production)' },
];

// ============================================================================
// Core Scenario Runner
// ============================================================================

function runScenario(params: {
  id: string;
  title: string;
  description: string;
  topics: readonly string[];
  edges: readonly Edge[];
  historyByTopic: Map<string, QuestionItem[]>;
  heldOutByTopic: Map<string, QuestionItem[]>;
  learners: number;
  seed: number;
  historyRegime: 'realistic_skewed' | 'uniform_controlled';
  responseModel: 'logistic_elo' | 'noisy_mcq_4choice';
  groundTruthType: 'actionable_prerequisite_aware' | 'unconstrained_weakness';
  collectPrequential?: boolean;
}): {
  result: ScenarioResult;
  events: SimulatedEvent[];
  finalEstimates: Array<{ trueAbility: number; estimatedElo: number }>;
} {
  const rng = createRng(params.seed);
  const scores: Record<
    ModelName,
    { p1: number[]; p2: number[]; p3: number[]; ndcg3: number[]; viol3: number[] }
  > = {
    Random: { p1: [], p2: [], p3: [], ndcg3: [], viol3: [] },
    B1_MostAttempted: { p1: [], p2: [], p3: [], ndcg3: [], viol3: [] },
    B2_LowestAccuracy: { p1: [], p2: [], p3: [], ndcg3: [], viol3: [] },
    Elo_Only: { p1: [], p2: [], p3: [], ndcg3: [], viol3: [] },
    Elo_Prerequisite_Prod: { p1: [], p2: [], p3: [], ndcg3: [], viol3: [] },
  };

  const events: SimulatedEvent[] = [];
  const finalEstimates: Array<{ trueAbility: number; estimatedElo: number }> = [];
  const placementPerTopic = params.topics.length <= 5 ? 6 : 4;
  const heldOutPerTopic = 10;

  for (let u = 0; u < params.learners; u += 1) {
    const trueAbilities = generateTrueAbilities(params.topics, params.edges, rng);
    const history = new Map<string, LearnerTopicHistory>();
    for (const t of params.topics) {
      history.set(t, { attempts: 0, correct: 0, elo: INITIAL_RATING });
    }

    // ---- Phase 1: Placement + Prior Study History (strictly from History Pool) ----
    const sessionQuestions: QuestionItem[] = [];
    for (const t of params.topics) {
      const pool = params.historyByTopic.get(t)!;
      const theta = trueAbilities.get(t)!;
      if (params.historyRegime === 'uniform_controlled') {
        sessionQuestions.push(...sampleFromPool(pool, 12, rng, 'any'));
      } else {
        // Placement baseline (unbiased sample from topic history pool)
        sessionQuestions.push(...sampleFromPool(pool, placementPerTopic, rng, 'any'));
        // Realistic self-study practice:
        // - Learners tend to practice comfortable/strong topics more often (frequency skew)
        // - Strong topics often draw harder sets (e.g. bank_adv100), weak topics draw easier sets
        const isStrong = theta >= 1400;
        const isWeak = theta <= 1220;
        const extraCount = isStrong
          ? rng.int(6, 16)
          : isWeak
            ? rng.int(0, 6)
            : rng.int(2, 10);
        const pref: 'any' | 'easy' | 'hard' =
          isStrong && rng.next() < 0.75
            ? 'hard'
            : isWeak && rng.next() < 0.75
              ? 'easy'
              : 'any';
        if (extraCount > 0) {
          sessionQuestions.push(...sampleFromPool(pool, extraCount, rng, pref));
        }
      }
    }

    for (const q of rng.shuffle(sessionQuestions)) {
      const theta = trueAbilities.get(q.topicId)!;
      const p = answerProbability(theta, q.difficulty, params.responseModel);
      const correct = rng.next() < p;
      const h = history.get(q.topicId)!;
      h.attempts += 1;
      if (correct) h.correct += 1;
      h.elo = updateRating(h.elo, q.difficulty, correct);
      if (params.collectPrequential) {
        events.push({ learnerId: u, topicId: q.topicId, difficulty: q.difficulty, correct });
      }
    }

    for (const t of params.topics) {
      finalEstimates.push({
        trueAbility: trueAbilities.get(t)!,
        estimatedElo: history.get(t)!.elo,
      });
    }

    // ---- Phase 2: Held-Out Quiz Evaluation (strictly unseen Held-Out Pool) ----
    // Difficulty-adjusted held-out weakness:
    //   mean_{q in H_t} (expectedScore(1400, d_q) - R_{u,q})
    // Computed purely from held-out quiz outcomes while neutralizing cross-topic
    // question-bank difficulty differences (e.g., Logic/Science mean d=0.725 vs Math 0.476).
    const heldOutWeakness = new Map<string, number>();
    for (const t of params.topics) {
      const pool = params.heldOutByTopic.get(t)!;
      const heldOutItems = sampleFromPool(pool, heldOutPerTopic, rng, 'any');
      const theta = trueAbilities.get(t)!;
      let deficitSum = 0;
      for (const q of heldOutItems) {
        const p = answerProbability(theta, q.difficulty, params.responseModel);
        const correct = rng.next() < p ? 1 : 0;
        deficitSum += expectedScore(1400, q.difficulty) - correct;
      }
      heldOutWeakness.set(t, deficitSum / heldOutItems.length);
    }

    // True prerequisite readiness (based on latent mastery >= 1300)
    const trueEligible = new Set(
      params.topics.filter(
        (t) => unmetPrerequisites(t, [...params.edges], trueAbilities, 1300).length === 0,
      ),
    );

    const candidateGroundTruthTopics =
      params.groundTruthType === 'actionable_prerequisite_aware'
        ? params.topics.filter((t) => trueEligible.has(t))
        : [...params.topics];

    // Sort descending by held-out weakness -> top 3 are the ground-truth weak points
    const idealWeakOrder = [...candidateGroundTruthTopics].sort((a, b) => {
      const diff = (heldOutWeakness.get(b) ?? 0) - (heldOutWeakness.get(a) ?? 0);
      return Math.abs(diff) > 1e-12 ? diff : a.localeCompare(b);
    });

    const relevantTop3 = new Set(idealWeakOrder.slice(0, 3));
    const gains = new Map<string, number>();
    for (const t of params.topics) gains.set(t, 0);
    idealWeakOrder.slice(0, 3).forEach((t, idx) => gains.set(t, 3 - idx)); // rel in {3, 2, 1}

    // ---- Phase 3: Score All 5 Rankers ----
    const rankings = rankByModels(params.topics, params.edges, history, rng);
    for (const { key } of MODEL_META) {
      const ranked = rankings[key];
      const top3 = ranked.slice(0, 3);
      const violations = top3.filter((t) => !trueEligible.has(t)).length / 3;
      scores[key].p1.push(precisionAtK(ranked, new Set(idealWeakOrder.slice(0, 1)), 1));
      scores[key].p2.push(precisionAtK(ranked, new Set(idealWeakOrder.slice(0, 2)), 2));
      scores[key].p3.push(precisionAtK(ranked, relevantTop3, 3));
      scores[key].ndcg3.push(ndcgAtK(ranked, gains, 3));
      scores[key].viol3.push(violations);
    }
  }

  const models: ModelMetrics[] = MODEL_META.map(({ key, label }) => {
    const row: ModelMetrics = {
      model: key,
      label,
      precisionAt1: summarize(scores[key].p1),
      precisionAt2: summarize(scores[key].p2),
      precisionAt3: summarize(scores[key].p3),
      ndcgAt3: summarize(scores[key].ndcg3),
      prerequisiteViolationAt3: summarize(scores[key].viol3),
    };
    if (key === 'Elo_Only' || key === 'Elo_Prerequisite_Prod') {
      row.vsB1_p3 = pairedTTest(scores[key].p3, scores.B1_MostAttempted.p3);
      row.vsB2_p3 = pairedTTest(scores[key].p3, scores.B2_LowestAccuracy.p3);
      row.vsB1_ndcg3 = pairedTTest(scores[key].ndcg3, scores.B1_MostAttempted.ndcg3);
      row.vsB2_ndcg3 = pairedTTest(scores[key].ndcg3, scores.B2_LowestAccuracy.ndcg3);
    }
    return row;
  });

  return {
    result: {
      id: params.id,
      title: params.title,
      description: params.description,
      topicCount: params.topics.length,
      learners: params.learners,
      historyRegime: params.historyRegime,
      responseModel: params.responseModel,
      groundTruthType: params.groundTruthType,
      models,
    },
    events,
    finalEstimates,
  };
}

// ============================================================================
// Predictive Accuracy, Cold-Start Grid & Adaptive Difficulty Alignment
// ============================================================================

function evaluatePredictiveAndGrid(
  events: SimulatedEvent[],
  finalEstimates: Array<{ trueAbility: number; estimatedElo: number }>,
  realQuestions: readonly QuestionItem[],
  seed: number,
) {
  const actuals: number[] = events.map((e) => (e.correct ? 1 : 0));
  const baseRate = actuals.reduce((a, b) => a + b, 0) / actuals.length;
  const b0Preds = actuals.map(() => baseRate);
  const b1DiffPreds = events.map((e) => 1 - clamp(e.difficulty, 0, 1));

  const replayPrequential = (initial: number, k: number) => {
    const r = new Map<string, number>();
    const preds: number[] = [];
    for (const e of events) {
      const key = `${e.learnerId}::${e.topicId}`;
      const cur = r.get(key) ?? initial;
      const p = expectedScore(cur, e.difficulty);
      preds.push(p);
      r.set(key, Math.round((cur + k * ((e.correct ? 1 : 0) - p)) * 100) / 100);
    }
    return { preds, finalRatings: r };
  };

  const prod = replayPrequential(INITIAL_RATING, K_FACTOR);
  const b0Brier = brierScore(b0Preds, actuals);

  const models = [
    { name: 'B-0: Global Base-Rate', preds: b0Preds },
    { name: 'B-1: Static Question Difficulty (1 - d)', preds: b1DiffPreds },
    { name: `Elo Production (init=${INITIAL_RATING}, K=${K_FACTOR})`, preds: prod.preds },
  ].map((m) => {
    const b = brierScore(m.preds, actuals);
    return {
      name: m.name,
      brier: round4(b),
      logLoss: round4(logLossScore(m.preds, actuals)),
      accuracyAt05: round4(accuracyAt05(m.preds, actuals)),
      brierSkillVsB0: round4((b0Brier - b) / b0Brier),
    };
  });

  const truths = finalEstimates.map((x) => x.trueAbility);
  const ests = finalEstimates.map((x) => x.estimatedElo);
  const absErrors = truths.map((t, i) => Math.abs(t - ests[i]));
  const sqErrors = truths.map((t, i) => (t - ests[i]) ** 2);
  const abilityRecovery = {
    pearsonR: round4(pearsonCorrelation(truths, ests)),
    maeElo: Math.round((absErrors.reduce((a, b) => a + b, 0) / absErrors.length) * 10) / 10,
    rmseElo:
      Math.round(Math.sqrt(sqErrors.reduce((a, b) => a + b, 0) / sqErrors.length) * 10) / 10,
  };

  // Grid sensitivity analysis over (initialRating, K) on simulated ability recovery & prequential Brier
  const gridRng = createRng(seed + 55);
  const simLearners = 250;
  const simItems = 30;
  const simProfiles = Array.from({ length: simLearners }, () => {
    const truth = 950 + gridRng.next() * 850;
    const seq = Array.from({ length: simItems }, () => {
      const q = realQuestions[gridRng.int(0, realQuestions.length - 1)];
      const correct = gridRng.next() < expectedScore(truth, q.difficulty);
      return { difficulty: q.difficulty, correct };
    });
    return { truth, seq };
  });

  const coldStartGrid: GridPoint[] = [];
  for (const initial of [1200, 1300, 1400, 1500]) {
    for (const k of [16, 24, 32, 48]) {
      const { preds } = replayPrequential(initial, k);
      const b = brierScore(preds, actuals);
      const simTruths: number[] = [];
      const simEsts: number[] = [];
      for (const p of simProfiles) {
        let est = initial;
        for (const ev of p.seq) {
          est = est + k * ((ev.correct ? 1 : 0) - expectedScore(est, ev.difficulty));
        }
        simTruths.push(p.truth);
        simEsts.push(est);
      }
      const mae =
        simTruths.reduce((acc, t, i) => acc + Math.abs(t - simEsts[i]), 0) / simTruths.length;
      coldStartGrid.push({
        initialRating: initial,
        kFactor: k,
        brier: round4(b),
        logLoss: round4(logLossScore(preds, actuals)),
        accuracyAt05: round4(accuracyAt05(preds, actuals)),
        brierSkillVsB0: round4((b0Brier - b) / b0Brier),
        abilityCorr: round4(pearsonCorrelation(simTruths, simEsts)),
        abilityMae: Math.round(mae * 10) / 10,
      });
    }
  }
  coldStartGrid.sort((a, b) => a.brier - b.brier);

  // Adaptive difficulty alignment check (`recommendedDifficultyRange` vs random bank selection)
  const zpdRng = createRng(seed + 88);
  const samples = 2000;
  let randomInZpd = 0;
  let adaptiveInZpd = 0;
  let randomErrSum = 0;
  let adaptiveErrSum = 0;
  for (let i = 0; i < samples; i += 1) {
    const ability = 900 + zpdRng.next() * 950;
    const range = recommendedDifficultyRange(ability);
    const matching = realQuestions.filter(
      (q) => q.difficulty >= range.difficultyMin && q.difficulty <= range.difficultyMax,
    );
    const randQ = realQuestions[zpdRng.int(0, realQuestions.length - 1)];
    const adapQ = matching[zpdRng.int(0, matching.length - 1)];
    const pRand = expectedScore(ability, randQ.difficulty);
    const pAdap = expectedScore(ability, adapQ.difficulty);
    if (pRand >= 0.4 && pRand <= 0.75) randomInZpd += 1;
    if (pAdap >= 0.4 && pAdap <= 0.75) adaptiveInZpd += 1;
    randomErrSum += Math.abs(pRand - 0.55);
    adaptiveErrSum += Math.abs(pAdap - 0.55);
  }

  return {
    predictiveEvaluation: {
      totalEvents: events.length,
      baseRate: round4(baseRate),
      models,
      abilityRecovery,
      coldStartGrid,
    },
    adaptiveDifficultyCheck: {
      samples,
      zpdTargetRange: [0.4, 0.75] as [number, number],
      randomSelectionInZpdRate: round4(randomInZpd / samples),
      productionAdaptiveInZpdRate: round4(adaptiveInZpd / samples),
      meanAbsProbErrorFrom055Random: round4(randomErrSum / samples),
      meanAbsProbErrorFrom055Adaptive: round4(adaptiveErrSum / samples),
    },
  };
}

// ============================================================================
// CSV Export & CLI Entrypoint
// ============================================================================

function toCsv(report: EvaluationReport): string {
  const header = [
    'scenario_id',
    'topic_count',
    'learners',
    'history_regime',
    'response_model',
    'ground_truth',
    'model',
    'p_at_1',
    'p_at_2',
    'p_at_3',
    'p_at_3_ci95',
    'ndcg_at_3',
    'ndcg_at_3_ci95',
    'prereq_violation_at_3',
    'delta_ndcg3_vs_b1',
    'p_ndcg3_vs_b1',
    'delta_ndcg3_vs_b2',
    'p_ndcg3_vs_b2',
  ].join(',');
  const rows: string[] = [header];
  for (const s of report.scenarios) {
    for (const m of s.models) {
      rows.push(
        [
          s.id,
          s.topicCount,
          s.learners,
          s.historyRegime,
          s.responseModel,
          s.groundTruthType,
          m.model,
          m.precisionAt1.mean,
          m.precisionAt2.mean,
          m.precisionAt3.mean,
          m.precisionAt3.ci95Half,
          m.ndcgAt3.mean,
          m.ndcgAt3.ci95Half,
          m.prerequisiteViolationAt3.mean,
          m.vsB1_ndcg3?.delta ?? '',
          m.vsB1_ndcg3?.pValue ?? '',
          m.vsB2_ndcg3?.delta ?? '',
          m.vsB2_ndcg3?.pValue ?? '',
        ].join(','),
      );
    }
  }
  return rows.join('\n') + '\n';
}

function parseArg(prefix: string, fallback: number): number {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  if (!hit) return fallback;
  const val = Number(hit.slice(prefix.length));
  return Number.isInteger(val) && val > 0 ? val : fallback;
}

function main() {
  verifyMetricImplementations();

  const learners = parseArg('--learners=', 500);
  const seed = parseArg('--seed=', 2612026);
  const outArg = process.argv.find((a) => a.startsWith('--out='));
  const repoRoot = path.resolve(__dirname, '../../..');
  const outDir = outArg
    ? path.resolve(outArg.slice('--out='.length))
    : path.join(repoRoot, 'docs', 'evaluation');

  const bank = loadRealVactQuestions();
  const prodEdges: Edge[] = TOPIC_PREREQUISITES.map((e) => ({
    topicId: e.topic,
    prerequisiteId: e.prerequisite,
  }));
  const subtopics = buildSubtopicPools(bank.historyByTopic);

  // ---- Benchmark 1A: Production 5-Topic Catalog, Actionable Weak Points (Realistic History) ----
  const s1a = runScenario({
    id: 'S1A_vact5_actionable_realistic',
    title: 'V-ACT 5 Topics — Prerequisite-Actionable Weak Points (Realistic Practice)',
    description:
      'Production 5-topic catalog & 492 real questions; placement + realistic mixed-difficulty practice; ground truth = top-3 weakest prerequisite-ready topics on unseen held-out quiz.',
    topics: TOPIC_NAMES,
    edges: prodEdges,
    historyByTopic: bank.historyByTopic,
    heldOutByTopic: bank.heldOutByTopic,
    learners,
    seed,
    historyRegime: 'realistic_skewed',
    responseModel: 'logistic_elo',
    groundTruthType: 'actionable_prerequisite_aware',
    collectPrequential: true,
  });

  // ---- Benchmark 1B: Production 5-Topic Catalog, Unconstrained Weakness (Isolates Elo vs B2) ----
  const s1b = runScenario({
    id: 'S1B_vact5_unconstrained_realistic',
    title: 'V-ACT 5 Topics — Unconstrained Weak Points (Realistic Practice)',
    description:
      'Same history as S1A, scored against unconstrained held-out weakness across all 5 topics to isolate difficulty-aware Elo vs raw-accuracy B2 and show the DAG trade-off.',
    topics: TOPIC_NAMES,
    edges: prodEdges,
    historyByTopic: bank.historyByTopic,
    heldOutByTopic: bank.heldOutByTopic,
    learners,
    seed,
    historyRegime: 'realistic_skewed',
    responseModel: 'logistic_elo',
    groundTruthType: 'unconstrained_weakness',
  });

  // ---- Benchmark 1C: Model-Mismatch Robustness (Noisy 4-Choice MCQ: c=0.25, s=0.05) ----
  const s1c = runScenario({
    id: 'S1C_vact5_actionable_noisy_mcq',
    title: 'V-ACT 5 Topics — Noisy 4-Choice MCQ Stress Test (c=0.25 guessing, s=0.05 slip)',
    description:
      'Stress test where learner answers violate pure Elo logistic assumptions via 25% random MCQ guessing and 5% careless slips.',
    topics: TOPIC_NAMES,
    edges: prodEdges,
    historyByTopic: bank.historyByTopic,
    heldOutByTopic: bank.heldOutByTopic,
    learners,
    seed: seed + 1,
    historyRegime: 'realistic_skewed',
    responseModel: 'noisy_mcq_4choice',
    groundTruthType: 'actionable_prerequisite_aware',
  });

  // ---- Benchmark 1D: Controlled Uniform History (No Attempt/Difficulty Skew) ----
  const s1d = runScenario({
    id: 'S1D_vact5_actionable_uniform',
    title: 'V-ACT 5 Topics — Controlled Uniform History (12 Q/Topic)',
    description:
      'Control benchmark with equal attempt count (12/topic) and unbiased random sampling from the real 492-question bank.',
    topics: TOPIC_NAMES,
    edges: prodEdges,
    historyByTopic: bank.historyByTopic,
    heldOutByTopic: bank.heldOutByTopic,
    learners,
    seed: seed + 2,
    historyRegime: 'uniform_controlled',
    responseModel: 'logistic_elo',
    groundTruthType: 'actionable_prerequisite_aware',
  });

  // ---- Benchmark 2A: 12-Subtopic V-ACT Scalability (Actionable, Random P@3 = 0.25) ----
  const s2a = runScenario({
    id: 'S2A_vact12_actionable_realistic',
    title: 'V-ACT 12 Sub-Topics — Prerequisite-Actionable Scalability (Realistic Practice)',
    description:
      'Expanded 12-subtopic V-ACT DAG (random Precision@3 floor = 0.250) testing fine-grained recommendation accuracy and prerequisite safety.',
    topics: subtopics.topicIds,
    edges: subtopics.edges,
    historyByTopic: subtopics.historyByTopic,
    heldOutByTopic: subtopics.heldOutByTopic,
    learners,
    seed: seed + 3,
    historyRegime: 'realistic_skewed',
    responseModel: 'logistic_elo',
    groundTruthType: 'actionable_prerequisite_aware',
  });

  // ---- Benchmark 2B: 12-Subtopic V-ACT Scalability (Unconstrained Weakness) ----
  const s2b = runScenario({
    id: 'S2B_vact12_unconstrained_realistic',
    title: 'V-ACT 12 Sub-Topics — Unconstrained Weak Points (Realistic Practice)',
    description:
      'Expanded 12-subtopic benchmark scored on unconstrained held-out weakness across all 12 sub-topics.',
    topics: subtopics.topicIds,
    edges: subtopics.edges,
    historyByTopic: subtopics.historyByTopic,
    heldOutByTopic: subtopics.heldOutByTopic,
    learners,
    seed: seed + 3,
    historyRegime: 'realistic_skewed',
    responseModel: 'logistic_elo',
    groundTruthType: 'unconstrained_weakness',
  });

  const { predictiveEvaluation, adaptiveDifficultyCheck } = evaluatePredictiveAndGrid(
    s1a.events,
    s1a.finalEstimates,
    bank.all,
    seed,
  );

  const report: EvaluationReport = {
    generatedAt: new Date().toISOString(),
    seed,
    learnersPerScenario: learners,
    productionConfig: {
      initialRating: INITIAL_RATING,
      kFactor: K_FACTOR,
      prerequisiteThreshold: 1300,
      topicCount: TOPIC_NAMES.length,
      topics: TOPIC_NAMES,
      prerequisites: TOPIC_PREREQUISITES,
    },
    questionBank: {
      totalQuestions: bank.all.length,
      byTopic: bank.stats,
    },
    scenarios: [s1a.result, s1b.result, s1c.result, s1d.result, s2a.result, s2b.result],
    predictiveEvaluation,
    adaptiveDifficultyCheck,
  };

  fs.mkdirSync(outDir, { recursive: true });
  const jsonPath = path.join(outDir, 'recommendation-evaluation.json');
  const csvPath = path.join(outDir, 'recommendation-evaluation-summary.csv');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  fs.writeFileSync(csvPath, toCsv(report), 'utf8');

  console.log('=== V-ACT ADVANCED COMPONENT EVALUATION (Precision@3 & NDCG@3) ===');
  console.log(`Seed: ${seed} | Learners/scenario: ${learners} | Real questions: ${bank.all.length}\n`);
  for (const s of report.scenarios) {
    console.log(`--- ${s.id}: ${s.title} ---`);
    console.table(
      s.models.map((m) => ({
        Model: m.label,
        'P@1': m.precisionAt1.mean.toFixed(4),
        'P@2': m.precisionAt2.mean.toFixed(4),
        'P@3': `${m.precisionAt3.mean.toFixed(4)} ± ${m.precisionAt3.ci95Half.toFixed(4)}`,
        'NDCG@3': `${m.ndcgAt3.mean.toFixed(4)} ± ${m.ndcgAt3.ci95Half.toFixed(4)}`,
        'PrereqViol@3': `${(m.prerequisiteViolationAt3.mean * 100).toFixed(1)}%`,
      })),
    );
  }
  console.log('--- Predictive Quality (Prequential Elo on S1A) ---');
  console.table(predictiveEvaluation.models);
  console.log('Ability recovery:', predictiveEvaluation.abilityRecovery);
  console.log('Adaptive difficulty ZPD check:', adaptiveDifficultyCheck);
  console.log(`\nSaved JSON: ${jsonPath}`);
  console.log(`Saved CSV:  ${csvPath}`);
}

main();
