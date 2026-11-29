import { BadRequestException } from '@nestjs/common';

export const EXAM_BLUEPRINT = [
  { topic: 'Tiếng Việt', weight: 30 },
  { topic: 'Tiếng Anh', weight: 30 },
  { topic: 'Toán', weight: 30 },
  { topic: 'Logic - Suy luận', weight: 12 },
  { topic: 'Suy luận khoa học', weight: 18 },
] as const;

// Largest-remainder allocation: always totals count, including shortened exams.
export function examQuotas(count: number) {
  const quotas = EXAM_BLUEPRINT.map((section, index) => ({
    ...section,
    index,
    count: Math.floor(count * section.weight / 120),
    remainder: (count * section.weight) % 120,
  }));
  const ranked = [...quotas].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  const remaining = count - quotas.reduce((sum, section) => sum + section.count, 0);
  for (let i = 0; i < remaining; i++) ranked[i].count++;
  return quotas;
}

export function selectProportionalQuestions(
  rows: { id: string; topic: { name: string } }[],
  count: number,
  shuffle: (ids: string[]) => string[],
): string[] {
  const quotas = examQuotas(count);
  const pools = quotas.map((section) => ({
    ...section,
    ids: rows.filter((row) => row.topic.name === section.topic).map((row) => row.id),
  }));
  const shortages = pools.filter((section) => section.ids.length < section.count);
  if (shortages.length) {
    throw new BadRequestException(
      `Không đủ câu hỏi theo cấu trúc đề: ${shortages.map((s) => `${s.topic} cần ${s.count}, có ${s.ids.length}`).join('; ')}`,
    );
  }
  return pools.flatMap((section) => shuffle(section.ids).slice(0, section.count));
}
