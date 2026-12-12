import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { selectProportionalQuestions } from './exam-blueprint';
import { selectPracticeSet } from './passage-practice';
import { CreateAttemptDto } from './dto/create-attempt.dto';
import { CreatePlacementDto } from './dto/create-placement.dto';
import { SubmitAnswerDto } from './dto/submit-answer.dto';
import { isAnswerCorrect, questionWeight, roundScore } from './scoring';
import { Prisma } from '@prisma/client';
import { GradedEvent, updateAfterGrading } from '../mastery/mastery.service';
import {
  answerQuestion,
  questionSnapshot,
  SnapshotQuestion,
} from './question-snapshot';

@Injectable()
export class AttemptsService {
  constructor(private readonly prisma: PrismaService) {}

  private resolveTimeLimit(dto: { timeLimit?: number; durationMin?: number }, questionCount: number) {
    if (dto.timeLimit !== undefined) return dto.timeLimit;
    if (dto.durationMin !== undefined) return dto.durationMin * 60;
    // Official pace: 150 minutes / 120 questions = 75 seconds per question.
    return questionCount * 75;
  }

  async startAttempt(userId: string | null, dto: CreateAttemptDto) {

    if (dto.examId) {
      const exam = await this.prisma.exam.findUnique({
        where: { id: dto.examId },
        include: { questions: { orderBy: [{ order: 'asc' }, { questionId: 'asc' }] } },
      });
      if (!exam) throw new NotFoundException('Không tìm thấy đề thi');

      const questionIds = exam.questions.map((q) => q.questionId);
      if (!questionIds.length) {
        throw new NotFoundException('Đề thi chưa có câu hỏi');
      }

      return this.createAttempt(
        userId,
        questionIds,
        dto.examId,
        this.resolveTimeLimit(dto, questionIds.length),
        questionIds.length,
      );
    }

    const requestedCount = dto.questionCount ?? 20;
    const questionIds = await this.pickRandomQuestions({
      userId: userId ?? undefined,
      topicIds: dto.topicIds,
      difficultyMin: dto.difficultyMin,
      difficultyMax: dto.difficultyMax,
      count: requestedCount,
    });

    if (!questionIds.length) {
      throw new NotFoundException('Không đủ câu hỏi để tạo đề');
    }

    return this.createAttempt(
      userId,
      questionIds,
      null,
      this.resolveTimeLimit(dto, questionIds.length),
      requestedCount,
    );
  }

  async startPlacement(userId: string, dto: CreatePlacementDto) {
    const requestedCount = dto.questionCount ?? 20;

    const topicIds = dto.topicIds?.length
      ? dto.topicIds
      : (await this.prisma.question.groupBy({ by: ['topicId'] })).map(
        (row) => row.topicId,
      );

    if (!topicIds.length) {
      throw new NotFoundException('Ngân hàng câu hỏi đang trống');
    }

    const questionIds = await this.pickBalancedQuestions(
      topicIds,
      requestedCount,
    );
    if (!questionIds.length) {
      throw new NotFoundException('Không đủ câu hỏi để tạo placement');
    }

    return this.createAttempt(
      userId,
      questionIds,
      null,
      this.resolveTimeLimit(dto, questionIds.length),
      requestedCount,
    );
  }

  private async createAttempt(
    userId: string | null,
    questionIds: string[],
    examId: string | null,
    timeLimit: number,
    requestedCount: number,
  ) {
    const startedAt = new Date();
    const deadlineAt = new Date(startedAt.getTime() + timeLimit * 1000);

    const attempt = await this.prisma.$transaction(async (tx) => {
      const questions = await tx.question.findMany({
        where: { id: { in: questionIds } },
        include: { options: { orderBy: { order: 'asc' } }, topic: { select: { id: true, name: true } } },
      });
      const byId = new Map(questions.map((question) => [question.id, question]));
      if (questions.length !== questionIds.length) throw new NotFoundException('Câu hỏi trong đề không còn tồn tại');
      return tx.examAttempt.create({
        data: {
          userId, examId, timeLimit, startedAt, deadlineAt,
          status: 'IN_PROGRESS', total: questionIds.length,
          answers: {
            create: questionIds.map((questionId) => ({
              questionId, selectedOptionIds: [],
              // Keep the topic referenced while the attempt is still in progress.
              topicIdAtSubmission: byId.get(questionId)!.topicId,
              difficultyAtSubmission: byId.get(questionId)!.difficulty,
              questionSnapshot: questionSnapshot(byId.get(questionId)!),
            }))
          },
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

    return {
      attemptId: attempt.id,
      status: attempt.status,
      startedAt: attempt.startedAt,
      deadlineAt: attempt.deadlineAt,
      timeLimit: attempt.timeLimit,
      totalQuestions: questionIds.length,
      requestedCount,
      shortfall: Math.max(0, requestedCount - questionIds.length),
      questionIds,
    };
  }

  private async pickRandomQuestions(filters: {
    userId?: string;
    topicIds?: string[];
    difficultyMin?: number;
    difficultyMax?: number;
    count: number;
  }): Promise<string[]> {
    if (
      filters.difficultyMin !== undefined &&
      filters.difficultyMax !== undefined &&
      filters.difficultyMin > filters.difficultyMax
    ) {
      throw new BadRequestException(
        'difficultyMin không được lớn hơn difficultyMax',
      );
    }

    const where: any = {};

    if (filters.topicIds?.length) {
      where.topicId = { in: filters.topicIds };
    }

    if (
      filters.difficultyMin !== undefined ||
      filters.difficultyMax !== undefined
    ) {
      where.difficulty = {};
      if (filters.difficultyMin !== undefined) {
        where.difficulty.gte = filters.difficultyMin;
      }
      if (filters.difficultyMax !== undefined) {
        where.difficulty.lte = filters.difficultyMax;
      }
    }

    // A full-bank practice exam follows the official subject proportions.
    // Explicit topic filters remain topic-specific practice, not a full exam.
    if (!filters.topicIds?.length) {
      const rows = await this.prisma.question.findMany({
        where,
        select: { id: true, content: true, topic: { select: { name: true } } },
      });
      const ranked = selectProportionalQuestions(rows, filters.count, (ids) => this.shuffle(ids));
      return selectPracticeSet(rows, ranked, filters.count);
    }

    const rows = await this.prisma.question.findMany({
      where,
      select: { id: true, content: true },
    });
    const limit = Math.max(0, filters.count);
    if (!filters.userId || rows.length <= limit) {
      return selectPracticeSet(rows, this.shuffle(rows.map((row) => row.id)), limit);
    }

    // Prioritize previously wrong, then unseen, then already-correct questions.
    const candidateIds = rows.map((row) => row.id);
    const history = (await this.prisma.examAnswer.findMany({
      where: {
        questionId: { in: candidateIds },
        attempt: { userId: filters.userId, status: 'SUBMITTED' },
      },
      select: { questionId: true, isCorrect: true, selectedOptionIds: true },
      orderBy: { attempt: { submittedAt: 'desc' } },
    })) ?? [];
    const latestOutcome = new Map<string, boolean>();
    for (const answer of history) {
      if (!answer.selectedOptionIds?.length || latestOutcome.has(answer.questionId)) continue;
      latestOutcome.set(answer.questionId, answer.isCorrect);
    }
    const wrong: string[] = [];
    const unseen: string[] = [];
    const mastered: string[] = [];
    for (const id of candidateIds) {
      if (!latestOutcome.has(id)) unseen.push(id);
      else if (!latestOutcome.get(id)) wrong.push(id);
      else mastered.push(id);
    }
    return selectPracticeSet(
      rows,
      [...this.shuffle(wrong), ...this.shuffle(unseen), ...this.shuffle(mastered)],
      limit,
    );
  }

  private async pickBalancedQuestions(
    topicIds: string[],
    requested: number,
  ): Promise<string[]> {
    const rows = await this.prisma.question.findMany({
      where: { topicId: { in: topicIds } },
      select: { id: true, content: true, topicId: true },
    });

    const byTopic = new Map<string, string[]>();
    for (const row of rows) {
      const list = byTopic.get(row.topicId) ?? [];
      list.push(row.id);
      byTopic.set(row.topicId, list);
    }

    const availableTopics = [...byTopic.entries()].filter(
      ([, ids]) => ids.length > 0,
    );
    if (!availableTopics.length) return [];

    const target = Math.min(requested, rows.length);
    const quotas = new Map<string, number>(
      availableTopics.map(([topicId]) => [topicId, 0]),
    );

    let remaining = target;
    let progressed = true;

    while (remaining > 0 && progressed) {
      progressed = false;
      for (const [topicId, ids] of availableTopics) {
        if (remaining === 0) break;

        const allocated = quotas.get(topicId) ?? 0;
        if (allocated < ids.length) {
          quotas.set(topicId, allocated + 1);
          remaining -= 1;
          progressed = true;
        }
      }
    }

    const selected: string[] = [];
    for (const [topicId, ids] of availableTopics) {
      const quota = quotas.get(topicId) ?? 0;
      selected.push(...this.shuffle(ids).slice(0, quota));
    }

    return selectPracticeSet(rows, this.shuffle(selected), target);
  }

  private shuffle<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  async saveAnswer(
    attemptId: string,
    questionId: string,
    dto: SubmitAnswerDto,
    userId: string,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "exam_attempts" WHERE "id" = ${attemptId} AND "userId" = ${userId} FOR UPDATE`;
      const attempt = await tx.examAttempt.findFirst({
        where: { id: attemptId, userId },
      });
      if (!attempt) throw new NotFoundException('Không tìm thấy lượt làm bài');
      if (attempt.status !== 'IN_PROGRESS') {
        throw new BadRequestException('Lượt làm bài đã kết thúc');
      }

      if (this.isExpired(attempt)) {
        return { expired: true as const };
      }

      const answer = await tx.examAnswer.findUnique({
        where: { attemptId_questionId: { attemptId, questionId } },
      });
      if (!answer) {
        throw new NotFoundException('Câu hỏi không thuộc lượt làm bài này');
      }

      const selectedOptionIds = [...new Set(dto.selectedOptionIds)];
      if (selectedOptionIds.length > 1) {
        throw new BadRequestException('Câu trắc nghiệm chỉ được chọn một đáp án');
      }
      if (selectedOptionIds.length) {
        const snapshot = answer.questionSnapshot as unknown as SnapshotQuestion | null;
        const validOptions = snapshot
          ? snapshot.options.filter((option) => selectedOptionIds.includes(option.id)).length
          : await tx.questionOption.count({
            where: { questionId, id: { in: selectedOptionIds } },
          });
        if (validOptions !== selectedOptionIds.length) {
          throw new BadRequestException('Có đáp án không thuộc câu hỏi này');
        }
      }

      const updated = await tx.examAnswer.update({
        where: { attemptId_questionId: { attemptId, questionId } },
        data: {
          selectedOptionIds,
          ...(dto.timeSpent !== undefined ? { timeSpent: dto.timeSpent } : {}),
        },
      });

      return {
        expired: false as const, answer: {
          id: updated.id,
          attemptId: updated.attemptId,
          questionId: updated.questionId,
          selectedOptionIds: updated.selectedOptionIds,
          timeSpent: updated.timeSpent,
        }
      };
    });
    if (result.expired) {
      await this.finalizeAttempt(attemptId);
      throw new BadRequestException('Đã hết thời gian làm bài, bài đã được nộp tự động');
    }
    return result.answer;
  }

  async submitAttempt(attemptId: string, userId: string) {
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, userId },
    });
    if (!attempt) throw new NotFoundException('Không tìm thấy lượt làm bài');
    // A retry returns the previously committed result without grading twice.
    return this.finalizeAttempt(attemptId);
  }

  async finalizeAttempt(attemptId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "exam_attempts" WHERE "id" = ${attemptId} FOR UPDATE`;
      return this.finalizeLockedAttempt(tx, attemptId);
    }, { timeout: 15000 });
  }

  private async finalizeLockedAttempt(tx: Prisma.TransactionClient, attemptId: string) {
    const attempt = await tx.examAttempt.findUnique({
      where: { id: attemptId },
      include: { answers: { orderBy: { id: 'asc' } } },
    });
    if (!attempt) throw new NotFoundException('Không tìm thấy bài làm');

    if (attempt.status !== 'IN_PROGRESS') {
      return {
        message: 'Bài thi đã được nộp trước đó',
        attemptId: attempt.id,
        status: attempt.status,
        score: attempt.score,
        weightedScore: attempt.weightedScore,
        total: attempt.total || attempt.answers.length,
        submittedAt: attempt.submittedAt,
      };
    }

    const now = new Date();
    const deadline = this.getDeadline(attempt);
    const submittedAt = deadline && now > deadline ? deadline : now;

    const questionIds = attempt.answers.map((a) => a.questionId);
    const questions = await tx.question.findMany({
      where: { id: { in: questionIds } },
      include: { options: true, topic: { select: { id: true, name: true } } },
    });

    const byQuestion = new Map(questions.map((question) => [question.id, question]));

    const masteryEvents: GradedEvent[] = [];
    let score = 0;
    let weightedScore = 0;
    const updates: Prisma.PrismaPromise<unknown>[] = [];

    const topicStats = new Map<
      string,
      {
        topicId: string;
        correct: number;
        total: number;
        weightedScore: number;
        timeSpent: number;
      }
    >();

    for (const answer of attempt.answers) {
      const live = byQuestion.get(answer.questionId);
      if (!live) throw new NotFoundException('Không tìm thấy câu hỏi của bài làm');
      const question = answerQuestion({ ...answer, question: live });

      const correctOptionIds = question.options
        .filter((o) => o.isCorrect)
        .map((o) => o.id);

      const isCorrect = isAnswerCorrect(
        answer.selectedOptionIds,
        correctOptionIds,
      );
      const weight = questionWeight(question.difficulty);
      // Blank answers affect the exam score, but are not Elo evidence.
      if (answer.selectedOptionIds.length) {
        masteryEvents.push({ topicId: question.topicId, difficulty: question.difficulty, correct: isCorrect });
      }

      const topic = topicStats.get(question.topicId) ?? {
        topicId: question.topicId,
        correct: 0,
        total: 0,
        weightedScore: 0,
        timeSpent: 0,
      };

      topic.total += 1;
      topic.timeSpent += answer.timeSpent;

      if (isCorrect) {
        score += 1;
        weightedScore += weight;
        topic.correct += 1;
        topic.weightedScore += weight;
      }

      topicStats.set(question.topicId, topic);

      updates.push(
        tx.examAnswer.update({
          where: { id: answer.id },
          data: { isCorrect, difficultyAtSubmission: question.difficulty, topicIdAtSubmission: question.topicId },
        }),
      );
    }

    const total = attempt.total || attempt.answers.length;
    const roundedWeightedScore = roundScore(weightedScore);

    const topicRows = [...topicStats.values()].map((row) => ({
      attemptId,
      topicId: row.topicId,
      correct: row.correct,
      total: row.total,
      weightedScore: roundScore(row.weightedScore),
      timeSpent: row.timeSpent,
    }));

    await Promise.all(updates);
    await tx.attemptTopicResult.deleteMany({ where: { attemptId } });
    if (topicRows.length) await tx.attemptTopicResult.createMany({ data: topicRows });
    if (attempt.userId && !attempt.masteryUpdatedAt) {
      await updateAfterGrading(tx, attempt.userId, masteryEvents);
    }
    await tx.examAttempt.update({
      where: { id: attemptId },
      data: {
        status: 'SUBMITTED',
        submittedAt,
        score,
        weightedScore: roundedWeightedScore,
        total,
        masteryUpdatedAt: attempt.userId ? now : null,
      },
    });

    return {
      message: 'Nộp bài thành công',
      attemptId,
      status: 'SUBMITTED',
      score,
      weightedScore: roundedWeightedScore,
      total,
      submittedAt,
    };
  }

  async autoSubmitExpired(limit = 100): Promise<number> {
    const expired = await this.prisma.examAttempt.findMany({
      where: {
        status: 'IN_PROGRESS',
        deadlineAt: { lte: new Date() },
      },
      select: { id: true },
      orderBy: { deadlineAt: 'asc' },
      take: limit,
    });

    let submitted = 0;
    for (const { id } of expired) {
      try {
        await this.finalizeAttempt(id);
        submitted += 1;
      } catch {
        continue;
      }
    }
    return submitted;
  }

  async getAttempt(attemptId: string, userId: string) {
    let attempt = await this.findAttemptDetail(attemptId, userId);
    if (!attempt) throw new NotFoundException('Không tìm thấy lượt làm bài');

    if (attempt.status === 'IN_PROGRESS' && this.isExpired(attempt)) {
      await this.finalizeAttempt(attemptId);
      attempt = await this.findAttemptDetail(attemptId, userId);
      if (!attempt) throw new NotFoundException('Không tìm thấy lượt làm bài');
    }

    const deadline = this.getDeadline(attempt);
    const remainingSeconds =
      attempt.status === 'SUBMITTED'
        ? 0
        : deadline
          ? Math.max(0, Math.floor((deadline.getTime() - Date.now()) / 1000))
          : null;

    return {
      id: attempt.id,
      status: attempt.status,
      exam: attempt.exam,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      timeLimit: attempt.timeLimit,
      deadlineAt: deadline,
      remainingSeconds,
      score: attempt.score,
      weightedScore: attempt.weightedScore,
      total: attempt.total,
      answeredCount: attempt.answers.filter(
        (a) => a.selectedOptionIds.length > 0,
      ).length,
      questions: attempt.answers.map((row) => {
        const a = { ...row, question: answerQuestion(row) };
        return ({
          questionId: a.questionId,
          content: a.question.content,
          type: a.question.type,
          difficulty: a.question.difficulty,
          topic: a.question.topic,
          options: a.question.options.map((o) => ({
            id: o.id,
            content: o.content,
            order: o.order,
          })),
          selectedOptionIds: a.selectedOptionIds,
          timeSpent: a.timeSpent,
        });
      }),
    };
  }

  async getResults(attemptId: string, userId: string) {
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, userId },
      include: {
        answers: {
          orderBy: { id: 'asc' },
          include: {
            question: {
              include: {
                options: true,
                topic: { select: { id: true, name: true } },
              },
            },
          },
        },
        topicResults: {
          include: { topic: { select: { id: true, name: true } } },
        },
      },
    });
    if (!attempt) throw new NotFoundException('Không tìm thấy bài làm');
    if (attempt.status !== 'SUBMITTED') {
      throw new BadRequestException('Bài làm chưa được nộp, chưa có kết quả');
    }

    const details = attempt.answers.map((row) => {
      const a = { ...row, question: answerQuestion(row) };
      return ({
        questionId: a.questionId,
        content: a.question.content,
        explanation: a.question.explanation,
        difficulty: a.question.difficulty,
        topic: a.question.topic,
        isCorrect: a.isCorrect,
        timeSpent: a.timeSpent,
        selectedOptionIds: a.selectedOptionIds,
        correctOptionIds: a.question.options
          .filter((o) => o.isCorrect)
          .map((o) => o.id),
        options: a.question.options,
      });
    });

    const total = attempt.total || details.length;
    const correctCount = details.filter((d) => d.isCorrect).length;
    const unansweredCount = details.filter(
      (d) => d.selectedOptionIds.length === 0,
    ).length;
    const wrongCount = details.filter(
      (d) => !d.isCorrect && d.selectedOptionIds.length > 0,
    ).length;
    const percentage = total > 0 ? roundScore((correctCount / total) * 100) : 0;

    const maxWeightedScore = roundScore(
      details.reduce((sum, d) => sum + questionWeight(d.difficulty), 0),
    );
    const weightedPercentage =
      maxWeightedScore > 0
        ? roundScore((attempt.weightedScore / maxWeightedScore) * 100)
        : 0;

    const topicSummary = attempt.topicResults.length
      ? attempt.topicResults.map((r) => ({
        topicId: r.topicId,
        name: r.topic.name,
        correct: r.correct,
        total: r.total,
        percentage: r.total > 0 ? roundScore((r.correct / r.total) * 100) : 0,
        weightedScore: r.weightedScore,
        timeSpent: r.timeSpent,
      }))
      : this.buildTopicSummary(details);

    return {
      attemptId: attempt.id,
      status: attempt.status,
      score: attempt.score,
      weightedScore: attempt.weightedScore,
      total,
      submittedAt: attempt.submittedAt,
      summary: {
        correctCount,
        wrongCount,
        unansweredCount,
        percentage,
        weightedPercentage,
        maxWeightedScore,
      },
      topicSummary,
      details,
    };
  }

  private buildTopicSummary(
    details: Array<{
      topic: { id: string; name: string };
      isCorrect: boolean;
      timeSpent: number;
      difficulty: number;
    }>,
  ) {
    const map = new Map<
      string,
      {
        topicId: string;
        name: string;
        correct: number;
        total: number;
        weightedScore: number;
        timeSpent: number;
      }
    >();

    for (const detail of details) {
      const row = map.get(detail.topic.id) ?? {
        topicId: detail.topic.id,
        name: detail.topic.name,
        correct: 0,
        total: 0,
        weightedScore: 0,
        timeSpent: 0,
      };

      row.total += 1;
      row.timeSpent += detail.timeSpent;

      if (detail.isCorrect) {
        row.correct += 1;
        row.weightedScore += questionWeight(detail.difficulty);
      }

      map.set(detail.topic.id, row);
    }

    return [...map.values()].map((row) => ({
      ...row,
      percentage:
        row.total > 0 ? roundScore((row.correct / row.total) * 100) : 0,
      weightedScore: roundScore(row.weightedScore),
    }));
  }

  async getAnalysis(attemptId: string, userId: string) {
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, userId },
    });
    if (!attempt) throw new NotFoundException('Không tìm thấy bài làm');
    if (attempt.status !== 'SUBMITTED') {
      throw new BadRequestException('Bài làm chưa được nộp, chưa có phân tích');
    }

    const answers = await this.prisma.examAnswer.findMany({
      where: { attemptId },
      include: {
        question: {
          include: {
            topic: { select: { id: true, name: true } },
            options: { orderBy: { order: 'asc' } },
          },
        },
      },
      orderBy: { id: 'asc' },
    });

    const persistedTopics = await this.prisma.attemptTopicResult.findMany({
      where: { attemptId },
      include: { topic: { select: { id: true, name: true } } },
    });

    const topicAnalysis = persistedTopics.length
      ? persistedTopics.map((r) => ({
        topicId: r.topicId,
        name: r.topic.name,
        correct: r.correct,
        total: r.total,
        totalTime: r.timeSpent,
      }))
      : this.buildTopicAnalysis(answers.map((answer) => ({ ...answer, question: answerQuestion(answer) })));

    const questionAnalysis = answers.map((row) => {
      const a = { ...row, question: answerQuestion(row) };
      return ({
        questionId: a.questionId,
        content: a.question.content,
        type: a.question.type,
        difficulty: a.question.difficulty,
        topic: a.question.topic,
        explanation: a.question.explanation,
        selectedOptionIds: a.selectedOptionIds,
        correctOptionIds: a.question.options
          .filter((o) => o.isCorrect)
          .map((o) => o.id),
        isCorrect: a.isCorrect,
        timeSpent: a.timeSpent,
      });
    });

    const totalTime = questionAnalysis.reduce((sum, q) => sum + q.timeSpent, 0);
    const answeredCount = questionAnalysis.filter(
      (q) => q.selectedOptionIds.length > 0,
    ).length;

    return {
      attemptId,
      score: attempt.score,
      weightedScore: attempt.weightedScore,
      total: attempt.total || answers.length,
      timeAnalysis: {
        totalTime,
        answeredCount,
        averageTimePerQuestion:
          answeredCount > 0 ? roundScore(totalTime / answeredCount) : 0,
      },
      topicAnalysis,
      questionAnalysis,
    };
  }

  private buildTopicAnalysis(
    answers: Array<{
      isCorrect: boolean;
      timeSpent: number;
      question: { topic: { id: string; name: string } };
    }>,
  ) {
    const map = new Map<
      string,
      { name: string; correct: number; total: number; totalTime: number }
    >();

    for (const answer of answers) {
      const topic = answer.question.topic;
      const row = map.get(topic.id) ?? {
        name: topic.name,
        correct: 0,
        total: 0,
        totalTime: 0,
      };

      row.total += 1;
      row.totalTime += answer.timeSpent;
      if (answer.isCorrect) row.correct += 1;

      map.set(topic.id, row);
    }

    return [...map.entries()].map(([topicId, row]) => ({
      topicId,
      ...row,
    }));
  }

  async getHistory(userId: string, status: 'SUBMITTED' | 'IN_PROGRESS' = 'SUBMITTED') {
    return this.prisma.examAttempt.findMany({
      where: { userId, status },
      orderBy: status === 'SUBMITTED' ? { submittedAt: 'desc' } : { startedAt: 'desc' },
      select: {
        id: true,
        score: true,
        weightedScore: true,
        total: true,
        startedAt: true,
        submittedAt: true,
        exam: { select: { id: true, title: true } },
      },
    });
  }

  private findAttemptDetail(attemptId: string, userId: string) {
    return this.prisma.examAttempt.findFirst({
      where: { id: attemptId, userId },
      include: {
        exam: { select: { id: true, title: true } },
        answers: {
          orderBy: { id: 'asc' },
          include: {
            question: {
              include: {
                topic: { select: { id: true, name: true } },
                options: { orderBy: { order: 'asc' } },
              },
            },
          },
        },
      },
    });
  }

  private getDeadline(attempt: {
    startedAt: Date;
    timeLimit: number | null;
    deadlineAt: Date | null;
  }): Date | null {
    if (attempt.deadlineAt) return attempt.deadlineAt;
    if (!attempt.timeLimit) return null;
    return new Date(attempt.startedAt.getTime() + attempt.timeLimit * 1000);
  }

  private isExpired(attempt: {
    startedAt: Date;
    timeLimit: number | null;
    deadlineAt: Date | null;
  }): boolean {
    const deadline = this.getDeadline(attempt);
    return deadline ? Date.now() >= deadline.getTime() : false;
  }
}
