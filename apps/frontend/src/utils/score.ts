export function scoreOutOfTen(score: number, total: number): number {
  return total > 0 ? (score / total) * 10 : 0;
}
