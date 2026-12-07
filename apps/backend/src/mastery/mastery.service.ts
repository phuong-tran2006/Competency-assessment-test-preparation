import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { INITIAL_RATING, ratingToLevel, recommendedDifficultyRange, updateRating } from './elo';
import { prerequisiteGraph, unmetPrerequisites } from './prerequisites';

export type GradedEvent = { topicId: string; difficulty: number; correct: boolean };

/** Caller must hold the attempt row lock. User lock serializes different attempts. */
export async function updateAfterGrading(
  tx: Prisma.TransactionClient, userId: string, events: GradedEvent[],
): Promise<void> {
  // PostgreSQL returns void for this lock; Prisma cannot deserialize void.
  // Cast only the result, preserving the transaction-scoped user lock.
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 4401))::text AS lock_result`;
  const ids = [...new Set(events.map((e) => e.topicId))].sort();
  if (!ids.length) return;
  const rows = await tx.topicMastery.findMany({ where: { userId, topicId: { in: ids } } });
  const ratings = new Map(rows.map((r) => [r.topicId, r.masteryScore]));
  const counts = new Map<string, number>();
  for (const event of events) {
    ratings.set(event.topicId, updateRating(ratings.get(event.topicId) ?? INITIAL_RATING, event.difficulty, event.correct));
    counts.set(event.topicId, (counts.get(event.topicId) ?? 0) + 1);
  }
  for (const topicId of ids) {
    await tx.topicMastery.upsert({
      where: { userId_topicId: { userId, topicId } },
      create: { userId, topicId, masteryScore: ratings.get(topicId)!, attempts: counts.get(topicId)! },
      update: { masteryScore: ratings.get(topicId)!, attempts: { increment: counts.get(topicId)! } },
    });
  }
}

@Injectable()
export class MasteryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const [topics, rows] = await Promise.all([
      this.prisma.topic.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      this.prisma.topicMastery.findMany({ where: { userId } }),
    ]);
    const byTopic = new Map(rows.map((r) => [r.topicId, r]));
    return topics.map((topic) => {
      const row = byTopic.get(topic.id);
      const rating = row?.masteryScore ?? INITIAL_RATING;
      return { topicId: topic.id, topicName: topic.name, masteryScore: rating,
        level: ratingToLevel(rating), attempts: row?.attempts ?? 0,
        hasHistory: (row?.attempts ?? 0) > 0, updatedAt: row?.updatedAt ?? null };
    });
  }

  async detail(userId: string, topicId: string) {
    const row = (await this.list(userId)).find((r) => r.topicId === topicId);
    if (!row) throw new NotFoundException('Không tìm thấy chủ đề');
    return row;
  }

  async recommendations(userId: string, minutes = 30) {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) throw new BadRequestException('Thời gian luyện phải là số nguyên từ 1 đến 180 phút');
    // A constant number of queries: never one question query per topic.
    const [mastery, edges, counts, courseLinks] = await Promise.all([
      this.list(userId),
      this.prisma.topicPrerequisite.findMany({ select: { topicId: true, prerequisiteId: true } }),
      this.prisma.question.groupBy({ by: ['topicId', 'difficulty'], _count: { _all: true } }),
      this.prisma.courseTopic?.findMany
        ? this.prisma.courseTopic.findMany({
            where: { course: { status: 'PUBLISHED' } },
            select: { topicId: true, course: { select: { id: true, title: true } } },
            orderBy: { order: 'asc' },
          })
        : Promise.resolve([]),
    ]);
    const ratings = new Map(mastery.map((r) => [r.topicId, r.masteryScore]));
    const names = new Map(mastery.map((r) => [r.topicId, r.topicName]));
    const available = new Map<string, number>();
    const bucketsByTopic = new Map<string, Array<{ difficulty: number; count: number }>>();
    for (const row of counts as Array<{ topicId: string; difficulty?: number; _count: { _all: number } }>) {
      available.set(row.topicId, (available.get(row.topicId) ?? 0) + row._count._all);
      if (typeof row.difficulty === 'number' && Number.isFinite(row.difficulty)) {
        const list = bucketsByTopic.get(row.topicId) ?? [];
        list.push({ difficulty: row.difficulty, count: row._count._all });
        bucketsByTopic.set(row.topicId, list);
      }
    }
    const coursesByTopic = new Map<string, Array<{ courseId: string; title: string }>>();
    for (const link of courseLinks ?? []) {
      const list = coursesByTopic.get(link.topicId) ?? [];
      if (!list.some((item) => item.courseId === link.course.id)) {
        list.push({ courseId: link.course.id, title: link.course.title });
      }
      coursesByTopic.set(link.topicId, list);
    }
    const items = mastery.map((row) => {
      const missing = unmetPrerequisites(row.topicId, edges, ratings);
      const missingSet = new Set(missing);
      const ancestorIds = [...new Set([...prerequisiteGraph(row.topicId, edges).ancestors, ...missing])].sort();
      const questionCount = available.get(row.topicId) ?? 0;
      const eligible = missing.length === 0 && questionCount > 0;
      const recommendedQuestionCount = Math.min(questionCount, Math.max(1, Math.floor(minutes / 2)));
      const targetRange = recommendedDifficultyRange(row.masteryScore);
      const buckets = bucketsByTopic.get(row.topicId) ?? [];
      const inRangeCount = buckets
        .filter((bucket) => bucket.difficulty >= targetRange.difficultyMin && bucket.difficulty <= targetRange.difficultyMax)
        .reduce((sum, bucket) => sum + bucket.count, 0);
      const recommendedDifficulty = buckets.length > 0 && inRangeCount >= recommendedQuestionCount ? targetRange : null;
      const reason = missing.length
        ? 'Cần củng cố kiến thức tiên quyết trước'
        : !questionCount ? 'Chủ đề chưa có câu hỏi luyện tập'
        : !row.hasHistory ? 'Chưa có lịch sử; luyện tập để đánh giá năng lực ban đầu'
        : row.masteryScore < 1300 ? 'Mức thành thạo còn thấp, nên ưu tiên củng cố'
        : row.masteryScore < 1600 ? 'Luyện tập thêm để nâng cao mức thành thạo'
        : 'Ôn tập duy trì kiến thức đã thành thạo';
      return {
        ...row,
        eligible,
        reason,
        questionCount,
        recommendedQuestionCount,
        recommendedDifficulty,
        minutes,
        prerequisites: missing.map((id) => ({
          topicId: id,
          topicName: names.get(id) ?? id,
          masteryScore: ratings.get(id) ?? INITIAL_RATING,
          requiredRating: 1300,
        })),
        allPrerequisites: ancestorIds.map((id) => ({
          topicId: id,
          topicName: names.get(id) ?? id,
          masteryScore: ratings.get(id) ?? INITIAL_RATING,
          requiredRating: 1300,
          met: !missingSet.has(id),
        })),
        relatedCourses: coursesByTopic.get(row.topicId) ?? [],
        practice: eligible
          ? {
              method: 'POST',
              endpoint: '/api/attempts',
              body: {
                topicIds: [row.topicId],
                questionCount: recommendedQuestionCount,
                durationMin: minutes,
                ...(recommendedDifficulty ?? {}),
              },
            }
          : null,
      };
    });
    items.sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.masteryScore - b.masteryScore || a.topicId.localeCompare(b.topicId));
    return { items: items.filter((r) => r.eligible), blocked: items.filter((r) => !r.eligible), prerequisiteThreshold: 1300, minutes };
  }

  async recommendation(userId: string, topicId: string, minutes = 30) {
    const result = await this.recommendations(userId, minutes);
    const item = [...result.items, ...result.blocked].find((r) => r.topicId === topicId);
    if (!item) throw new NotFoundException('Không tìm thấy chủ đề');
    return item;
  }
}
