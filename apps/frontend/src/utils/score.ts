export function scoreOutOfTen(score: number, total: number): number {
  return total > 0 ? (score / total) * 10 : 0;
}

/** V-ACT uses 1200 for the whole exam, not each subject. */
export const VACT_TOTAL = 1200;
const ELO_MIN = 800;
const ELO_MAX = 2000;
/** Elo 800 → 400, Elo 1200 → ~633, Elo 2000 → 1100 (table in product notes). */
const VACT_AT_ELO_MIN = 400;
const VACT_SPAN = 700;

export function eloToVactTotal(elo: number): number {
  const clamped = Math.min(ELO_MAX, Math.max(ELO_MIN, elo));
  return VACT_AT_ELO_MIN + ((clamped - ELO_MIN) / (ELO_MAX - ELO_MIN)) * VACT_SPAN;
}

export function subjectVactMax(subjectCount: number): number {
  return subjectCount > 0 ? VACT_TOTAL / subjectCount : 0;
}

export function eloToVactSubject(elo: number, subjectCount: number): number {
  if (subjectCount <= 0) return 0;
  return eloToVactTotal(elo) / subjectCount;
}

/** Progress 0–100 on the internal 800–2000 band. Do not show the raw rating. */
export function masteryProgressPercent(elo: number): number {
  return Math.max(0, Math.min(100, Math.round(((elo - ELO_MIN) / (ELO_MAX - ELO_MIN)) * 100)));
}

export function vactProgressPercent(current: number, target: number): number {
  if (!(target > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((current / target) * 100)));
}
