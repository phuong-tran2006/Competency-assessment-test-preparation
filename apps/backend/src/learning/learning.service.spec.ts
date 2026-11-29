import { LearningService } from './learning.service';
describe('learning access', () => {
  function fixture() {
    const prisma: any = {
      course: { findUnique: jest.fn().mockResolvedValue({ id: 'c', status: 'PUBLISHED', instructorId: 'owner', courseTopics: [{ topicId: 'advanced' }], prerequisites: [] }) },
      topicPrerequisite: { findMany: jest.fn().mockResolvedValue([{ topicId: 'advanced', prerequisiteId: 'basic' }]) },
      coursePrerequisite: { findMany: jest.fn().mockResolvedValue([]) },
      topicMastery: { findMany: jest.fn().mockResolvedValue([]) },
      lessonProgress: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), upsert: jest.fn() },
      enrollment: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn().mockResolvedValue({ id: 'e' }) },
      lesson: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(null) },
    };
    return { prisma, service: new LearningService(prisma) };
  }
  const student = { id: 's', role: 'STUDENT' };
  it('blocks enrollment when a prerequisite topic is unknown', async () => {
    const { service, prisma } = fixture();
    await expect(service.enroll('c', student)).rejects.toThrow('Chưa đạt kiến thức tiên quyết');
    expect(prisma.enrollment.upsert).not.toHaveBeenCalled();
  });
  it('enrolls idempotently when prerequisites are met', async () => {
    const { service, prisma } = fixture();
    prisma.topicMastery.findMany.mockResolvedValue([{ topicId: 'basic', masteryScore: 1300 }]);
    await expect(service.enroll('c', student)).resolves.toEqual({ id: 'e' });
    expect(prisma.enrollment.upsert).toHaveBeenCalledTimes(1);
  });
  it('requires enrollment for resume', async () => {
    const { service, prisma } = fixture();
    prisma.topicMastery.findMany.mockResolvedValue([{ topicId: 'basic', masteryScore: 1400 }]);
    await expect(service.resume('c', student)).rejects.toThrow('Cần ghi danh');
  });
  it('allows the instructor owner to read their course', async () => {
    await expect(fixture().service.assertCourseAccess('c', { id: 'owner', role: 'INSTRUCTOR' })).resolves.toMatchObject({ id: 'c' });
  });
  it('denies unpublished courses to students', async () => {
    const { service, prisma } = fixture();
    prisma.course.findUnique.mockResolvedValue({ status: 'DRAFT', instructorId: 'owner' });
    await expect(service.enroll('c', student)).rejects.toThrow('chưa xuất bản');
  });
  it('does not consider an empty prerequisite course completed', async () => {
    const { service, prisma } = fixture();
    prisma.topicMastery.findMany.mockResolvedValue([{ topicId: 'basic', masteryScore: 1400 }]);
    prisma.coursePrerequisite.findMany.mockResolvedValue([{ courseId: 'c', prerequisiteId: 'previous' }]);
    await expect(service.enroll('c', student)).rejects.toThrow('Cần hoàn thành khóa học tiên quyết');
  });
  it('returns 404 for unknown lessons', async () => {
    await expect(fixture().service.lesson('missing', student)).rejects.toThrow('Không tìm thấy bài học');
  });
});
