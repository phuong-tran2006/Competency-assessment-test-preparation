import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CourseStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
@Injectable()
export class ManagementService {
  constructor(private readonly prisma: PrismaService) {}
  async stats() {
    const [users, courses, questions, attempts, enrollments, unresolvedReports] = await Promise.all([
      this.prisma.user.count(), this.prisma.course.count(), this.prisma.question.count(),
      this.prisma.examAttempt.count({ where: { status: 'SUBMITTED' } }), this.prisma.enrollment.count(), this.prisma.report.count({ where: { isResolved: false } }),
    ]);
    return { users, courses, questions, submittedAttempts: attempts, enrollments, unresolvedReports };
  }
  async audit(page: number, limit: number) {
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({ skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { admin: { select: { id: true, fullName: true } } } }), this.prisma.auditLog.count(),
    ]);
    return { items, total, page, limit };
  }
  async reports(page: number, limit: number) {
    const [items, total] = await Promise.all([this.prisma.report.findMany({ skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }), this.prisma.report.count()]);
    return { items, total, page, limit };
  }
  async resolve(id: string, adminId: string) {
    return this.prisma.$transaction(async (tx) => {
      if (!await tx.report.findUnique({ where: { id } })) throw new NotFoundException('Không tìm thấy báo cáo');
      const report = await tx.report.update({ where: { id }, data: { isResolved: true } });
      await tx.auditLog.create({ data: { adminId, action: 'RESOLVE_REPORT', details: JSON.stringify({ reportId: id }) } });
      return report;
    });
  }
  async moderate(id: string, status: CourseStatus, adminId: string) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.course.findUnique({ where: { id } });
      if (!before) throw new NotFoundException('Không tìm thấy khóa học');
      const course = await tx.course.update({ where: { id }, data: { status } });
      await tx.auditLog.create({ data: { adminId, action: 'MODERATE_COURSE', details: JSON.stringify({ courseId: id, before: before.status, status }) } });
      return course;
    });
  }
  async courses(page: number, limit: number, instructorId?: string) {
    const where = instructorId ? { instructorId } : {};
    const [items, total] = await Promise.all([this.prisma.course.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { _count: { select: { enrollments: true, chapters: true } } } }), this.prisma.course.count({ where })]);
    return { items, total, page, limit };
  }
  private async own(id: string, user: { id: string; role: string }) {
    const course = await this.prisma.course.findUnique({ where: { id } });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học');
    if (user.role !== 'ADMIN' && course.instructorId !== user.id) throw new ForbiddenException('Không có quyền xem học viên khóa này');
  }
  async students(courseId: string, user: { id: string; role: string }, page: number, limit: number) {
    await this.own(courseId, user);
    const [items, total] = await Promise.all([this.prisma.enrollment.findMany({ where: { courseId }, skip: (page - 1) * limit, take: limit, orderBy: { id: 'asc' }, select: { id: true, enrolledAt: true, user: { select: { id: true, fullName: true, email: true } } } }), this.prisma.enrollment.count({ where: { courseId } })]);
    return { items, total, page, limit };
  }
  async results(courseId: string, user: { id: string; role: string }, page: number, limit: number) {
    await this.own(courseId, user);
    // Only expose course-related topic aggregates, never unrelated exam answers.
    const where = { topic: { courseTopics: { some: { courseId } } }, attempt: { status: 'SUBMITTED' as const, user: { enrollments: { some: { courseId } } } } };
    const [items, total] = await Promise.all([this.prisma.attemptTopicResult.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { attemptId: true, topicId: true, topic: { select: { name: true } }, correct: true, total: true, weightedScore: true, timeSpent: true, attempt: { select: { submittedAt: true, user: { select: { id: true, fullName: true } } } } } }), this.prisma.attemptTopicResult.count({ where })]);
    return { items, total, page, limit };
  }
}
