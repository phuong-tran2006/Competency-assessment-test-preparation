import { BadRequestException } from '@nestjs/common';
import { EXAM_BLUEPRINT, examQuotas, selectProportionalQuestions } from './exam-blueprint';

describe('proportional exam blueprint', () => {
  it('allocates a 26-question exam as 7/6/6/3/4', () => {
    expect(examQuotas(26).map((s) => s.count)).toEqual([7, 6, 6, 3, 4]);
  });

  it('preserves the official 120-question quotas', () => {
    expect(examQuotas(120).map((s) => s.count)).toEqual([30, 30, 30, 12, 18]);
  });

  it('always allocates the requested total', () => {
    for (let count = 1; count <= 200; count++) {
      expect(examQuotas(count).reduce((sum, s) => sum + s.count, 0)).toBe(count);
    }
  });

  const rows = EXAM_BLUEPRINT.flatMap((section) =>
    Array.from({ length: 30 }, (_, i) => ({
      id: `${section.topic}-${i}`, topic: { name: section.topic },
    })),
  );

  it('selects unique questions grouped in blueprint order', () => {
    const ids = selectProportionalQuestions(rows, 26, (pool) => [...pool].reverse());
    expect(ids).toHaveLength(26);
    expect(new Set(ids).size).toBe(26);
    expect(ids[0]).toBe('Tiếng Việt-29');
    expect(ids[7]).toBe('Tiếng Anh-29');
    expect(ids[13]).toBe('Toán-29');
    expect(ids[19]).toBe('Logic - Suy luận-29');
    expect(ids[22]).toBe('Suy luận khoa học-29');
  });

  it('rejects shortages instead of filling from another subject', () => {
    expect(() => selectProportionalQuestions(
      rows.filter((row) => row.topic.name !== 'Suy luận khoa học'),
      26, (pool) => pool,
    )).toThrow(BadRequestException);
  });
});
