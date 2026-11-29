import { MasteryService, updateAfterGrading } from './mastery.service';
import { unmetPrerequisites } from './prerequisites';
import { updateRating } from './elo';

describe('mastery and recommendations', () => {
  const edges = [{ topicId: 'advanced', prerequisiteId: 'middle' }, { topicId: 'middle', prerequisiteId: 'basic' }];
  it('checks transitive prerequisites, including unknown ratings', () => {
    expect(unmetPrerequisites('advanced', edges, new Map([['middle', 1500]]))).toEqual(['basic']);
  });
  it('allows prerequisites exactly at the threshold', () => {
    expect(unmetPrerequisites('advanced', edges, new Map([['middle', 1300], ['basic', 1300]]))).toEqual([]);
  });
  it('terminates and fails closed on a cycle', () => {
    expect(unmetPrerequisites('a', [{ topicId: 'a', prerequisiteId: 'b' }, { topicId: 'b', prerequisiteId: 'a' }], new Map([['a', 2000], ['b', 2000]]))).toContain('a');
  });
  it('updates sequential answers from existing mastery under a user lock', async () => {
    const tx: any = { $queryRaw: jest.fn(), topicMastery: { findMany: jest.fn().mockResolvedValue([{ topicId: 't', masteryScore: 1200 }]), upsert: jest.fn() } };
    await updateAfterGrading(tx, 'u', [{ topicId: 't', difficulty: 0.5, correct: true }, { topicId: 't', difficulty: 0.5, correct: false }]);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    // Keep user IDs parameterized and avoid returning PostgreSQL's void type.
    const [sql, userId] = tx.$queryRaw.mock.calls[0];
    expect(sql.join('?')).toBe('SELECT pg_advisory_xact_lock(hashtextextended(?, 4401))::text AS lock_result');
    expect(userId).toBe('u');
    expect(tx.topicMastery.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { masteryScore: updateRating(updateRating(1200, 0.5, true), 0.5, false), attempts: { increment: 2 } } }));
  });
  it('initializes a new topic at 1200 before applying the first answer', async () => {
    const tx: any = { $queryRaw: jest.fn(), topicMastery: { findMany: jest.fn().mockResolvedValue([]), upsert: jest.fn() } };
    await updateAfterGrading(tx, 'u', [{ topicId: 't', difficulty: 0.8, correct: true }]);
    expect(tx.topicMastery.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { userId: 'u', topicId: 't', masteryScore: updateRating(1200, 0.8, true), attempts: 1 } }));
  });
  function fixture(rows: any[] = []) {
    const prisma: any = {
      topic: { findMany: jest.fn().mockResolvedValue([{ id: 'basic', name: 'Basic' }, { id: 'advanced', name: 'Advanced' }]) },
      topicMastery: { findMany: jest.fn().mockResolvedValue(rows) },
      topicPrerequisite: { findMany: jest.fn().mockResolvedValue([{ topicId: 'advanced', prerequisiteId: 'basic' }]) },
      question: { groupBy: jest.fn().mockResolvedValue([{ topicId: 'basic', _count: { _all: 20 } }, { topicId: 'advanced', _count: { _all: 10 } }]) },
    };
    return { prisma, service: new MasteryService(prisma) };
  }
  it('recommends foundations to a student with no history', async () => {
    const { service, prisma } = fixture();
    const result = await service.recommendations('u', 10);
    expect(result.items.map((r) => r.topicId)).toEqual(['basic']);
    expect(result.items[0]).toMatchObject({ hasHistory: false, recommendedQuestionCount: 5 });
    expect(result.blocked[0].prerequisites[0].topicId).toBe('basic');
    expect(prisma.question.groupBy).toHaveBeenCalledTimes(1);
  });
  it('unlocks advanced topics and ranks lower mastery first', async () => {
    const { service } = fixture([{ topicId: 'basic', masteryScore: 1700, attempts: 20 }]);
    const result = await service.recommendations('u');
    expect(result.items.map((r) => r.topicId)).toEqual(['advanced', 'basic']);
  });
  it('returns maintenance practice when all topics are strong', async () => {
    const { service } = fixture([{ topicId: 'basic', masteryScore: 1800, attempts: 20 }, { topicId: 'advanced', masteryScore: 1900, attempts: 30 }]);
    expect((await service.recommendations('u')).items.every((r) => r.reason.includes('Ôn tập'))).toBe(true);
  });
  it('does not recommend a topic without questions', async () => {
    const { service, prisma } = fixture();
    prisma.question.groupBy.mockResolvedValue([]);
    expect((await service.recommendations('u')).items).toEqual([]);
  });
  it('returns 404 for an unknown topic', async () => {
    await expect(fixture().service.detail('u', 'missing')).rejects.toThrow('Không tìm thấy chủ đề');
  });
});
