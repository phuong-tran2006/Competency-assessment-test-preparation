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

  it.each([
    ['ancestor cycle', [{ topicId: 'a', prerequisiteId: 'b' }, { topicId: 'b', prerequisiteId: 'c' }, { topicId: 'c', prerequisiteId: 'b' }], new Map([['b',2000],['c',2000]]), ['b']],
    ['diamond is acyclic', [{ topicId:'a',prerequisiteId:'b' },{ topicId:'a',prerequisiteId:'c' },{ topicId:'b',prerequisiteId:'d' },{ topicId:'c',prerequisiteId:'d' }], new Map([['b',1300],['c',1300],['d',1300]]), []],
    ['self cycle', [{ topicId:'a',prerequisiteId:'a' }], new Map([['a',2000]]), ['a']],
    ['disconnected cycle', [{ topicId:'b',prerequisiteId:'c' },{ topicId:'c',prerequisiteId:'b' }], new Map(), []],
    ['duplicate edges', [{ topicId:'a',prerequisiteId:'b' },{ topicId:'a',prerequisiteId:'b' }], new Map(), ['b']],
    ['NaN rating', [{ topicId:'a',prerequisiteId:'b' }], new Map([['b',NaN]]), ['b']],
    ['infinite rating', [{ topicId:'a',prerequisiteId:'b' }], new Map([['b',Infinity]]), ['b']],
    ['just below threshold', [{ topicId:'a',prerequisiteId:'b' }], new Map([['b',1299.999]]), ['b']],
    ['at threshold', [{ topicId:'a',prerequisiteId:'b' }], new Map([['b',1300]]), []],
    ['unknown prerequisite', [{ topicId:'a',prerequisiteId:'b' }], new Map(), ['b']],
  ] as [string, {topicId:string;prerequisiteId:string}[], Map<string,number>, string[]][])(
    'rejects unsafe graphs and accepts valid graphs: %s', (_name, graph, ratings, expected) => {
      expect(unmetPrerequisites('a', graph, ratings)).toEqual(expected);
    });
  it.each([0,-1,181,1.5,NaN,Infinity])('rejects invalid practice minutes %s before querying', async (minutes) => {
    const { service, prisma } = fixture();
    await expect(service.recommendations('u', minutes)).rejects.toThrow('Thời gian luyện');
    expect(prisma.question.groupBy).not.toHaveBeenCalled();
  });
  it('returns one question for a one-minute session', async () => {
    expect((await fixture().service.recommendations('u', 1)).items[0].recommendedQuestionCount).toBe(1);
  });
  it('caps a long session at the available question count', async () => {
    expect((await fixture().service.recommendations('u', 180)).items[0].recommendedQuestionCount).toBe(20);
  });
  it('returns an honest empty state for an empty topic catalog', async () => {
    const { service, prisma } = fixture(); prisma.topic.findMany.mockResolvedValue([]);
    expect(await service.recommendations('u')).toMatchObject({ items: [], blocked: [] });
  });
  it('returns blocked detail without a practice payload', async () => {
    expect(await fixture().service.recommendation('u', 'advanced')).toMatchObject({ eligible: false, practice: null });
  });
  it('breaks equal mastery ties by topic id independently of database order', async () => {
    const { service, prisma } = fixture();
    prisma.topicPrerequisite.findMany.mockResolvedValue([]);
    expect((await service.recommendations('u')).items.map((item) => item.topicId)).toEqual(['advanced','basic']);
  });
});
