import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { unmetPrerequisites } from '../mastery/prerequisites';

@Injectable()
export class LearningService {
  constructor(private readonly prisma: PrismaService) {}

  async assertCourseAccess(courseId: string, user: { id: string; role: string }, requireEnrollment = true) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId }, include: { courseTopics: true, prerequisites: true } });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học');
    if (user.role === 'ADMIN' || (user.role === 'INSTRUCTOR' && course.instructorId === user.id)) return course;
    if (course.status !== 'PUBLISHED') throw new NotFoundException('Khóa học chưa xuất bản');
    const [edges, rows, completed] = await Promise.all([
      this.prisma.topicPrerequisite.findMany(),
      this.prisma.topicMastery.findMany({ where: { userId: user.id } }),
      this.prisma.lessonProgress.findMany({ where: { userId: user.id, isCompleted: true }, select: { lessonId: true } }),
    ]);
    const ratings = new Map(rows.map((row) => [row.topicId, row.masteryScore]));
    const missing = new Set(course.courseTopics.flatMap((topic) => unmetPrerequisites(topic.topicId, edges, ratings)));
    if (missing.size) throw new ForbiddenException({ message: 'Chưa đạt kiến thức tiên quyết', missingTopicIds: [...missing] });
    // Check all ancestor courses, not only the immediately preceding course.
    const courseEdges = await this.prisma.coursePrerequisite.findMany();
    const ancestors = new Set<string>();
    const queue = courseEdges.filter((e) => e.courseId === courseId).map((e) => e.prerequisiteId);
    while (queue.length) {
      const id = queue.pop()!;
      if (id === courseId) throw new ForbiddenException('Đồ thị khóa học có chu trình');
      if (ancestors.has(id)) continue;
      ancestors.add(id);
      queue.push(...courseEdges.filter((e) => e.courseId === id).map((e) => e.prerequisiteId));
    }
    if (ancestors.size) {
      const lessons = await this.prisma.lesson.findMany({ where: { chapter: { courseId: { in: [...ancestors] } } }, select: { id: true, chapter: { select: { courseId: true } } } });
      const done = new Set(completed.map((row) => row.lessonId));
      for (const id of ancestors) {
        const required = lessons.filter((l) => l.chapter.courseId === id);
        if (!required.length || required.some((l) => !done.has(l.id))) throw new ForbiddenException('Cần hoàn thành khóa học tiên quyết');
      }
    }
    if (requireEnrollment) {
      const enrolled = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId } } });
      if (!enrolled) throw new ForbiddenException('Cần ghi danh khóa học trước');
    }
    return course;
  }

  async enroll(courseId: string, user: { id: string; role: string }) {
    await this.assertCourseAccess(courseId, user, false);
    return this.prisma.enrollment.upsert({ where: { userId_courseId: { userId: user.id, courseId } }, create: { userId: user.id, courseId }, update: {} });
  }

  list(userId: string) {
    return this.prisma.enrollment.findMany({ where: { userId }, include: { course: { select: { id: true, title: true, status: true } } }, orderBy: { enrolledAt: 'desc' } });
  }

  async resume(courseId: string, user: { id: string; role: string }) {
    await this.assertCourseAccess(courseId, user);
    const lessons = await this.prisma.lesson.findMany({ where: { chapter: { courseId } }, orderBy: [{ chapter: { order: 'asc' } }, { order: 'asc' }], select: { id: true, title: true } });
    const progress = await this.prisma.lessonProgress.findMany({ where: { userId: user.id, lessonId: { in: lessons.map((l) => l.id) }, isCompleted: true } });
    const completed = new Set(progress.map((p) => p.lessonId));
    return { courseId, totalLessons: lessons.length, completedLessons: completed.size, nextLesson: lessons.find((l) => !completed.has(l.id)) ?? null, isCompleted: lessons.length > 0 && completed.size === lessons.length };
  }

  async lesson(lessonId: string, user: { id: string; role: string }) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id: lessonId }, include: { chapter: true, materials: { orderBy: { order: 'asc' } } } });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học');
    await this.assertCourseAccess(lesson.chapter.courseId, user);
    if (user.role !== 'ADMIN') {
      const course = await this.prisma.course.findUnique({ where: { id: lesson.chapter.courseId } });
      if (course?.instructorId !== user.id) {
        const lessons = await this.prisma.lesson.findMany({ where: { chapter: { courseId: lesson.chapter.courseId } }, orderBy: [{ chapter: { order: 'asc' } }, { order: 'asc' }], select: { id: true } });
        const before = lessons.slice(0, lessons.findIndex((l) => l.id === lessonId));
        const count = await this.prisma.lessonProgress.count({ where: { userId: user.id, lessonId: { in: before.map((l) => l.id) }, isCompleted: true } });
        if (count !== before.length) throw new ForbiddenException('Cần hoàn thành bài học trước');
      }
    }
    return lesson;
  }

  async complete(lessonId: string, user: { id: string; role: string }) {
    await this.lesson(lessonId, user);
    return this.prisma.lessonProgress.upsert({ where: { userId_lessonId: { userId: user.id, lessonId } }, create: { userId: user.id, lessonId, isCompleted: true, completedAt: new Date() }, update: { isCompleted: true, completedAt: new Date() } });
  }
}
