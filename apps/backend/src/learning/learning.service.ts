import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class LearningService {
  constructor(private readonly prisma: PrismaService) {}

  async assertCourseAccess(courseId: string, user: { id: string; role: string }, requireEnrollment = true) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học');
    if (user.role === 'ADMIN' || (user.role === 'INSTRUCTOR' && course.instructorId === user.id)) return course;
    if (course.status !== 'PUBLISHED') throw new NotFoundException('Khóa học chưa xuất bản');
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
