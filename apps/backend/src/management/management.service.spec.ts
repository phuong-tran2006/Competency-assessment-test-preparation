import { ManagementService } from './management.service';
describe('management access and auditing', () => {
  it('rejects a different instructor before querying students', async () => {
    const prisma: any = { course: { findUnique: jest.fn().mockResolvedValue({ instructorId: 'owner' }) }, enrollment: { findMany: jest.fn() } };
    await expect(new ManagementService(prisma).students('c', { id: 'other', role: 'INSTRUCTOR' }, 1, 20)).rejects.toThrow('Không có quyền');
    expect(prisma.enrollment.findMany).not.toHaveBeenCalled();
  });
  it('moderates and writes an audit record in one transaction', async () => {
    const tx: any = { course: { findUnique: jest.fn().mockResolvedValue({ status: 'DRAFT' }), update: jest.fn().mockResolvedValue({ id: 'c', status: 'PUBLISHED' }) }, auditLog: { create: jest.fn() } };
    const prisma: any = { $transaction: jest.fn((callback: (client: any) => unknown) => callback(tx)) };
    await new ManagementService(prisma).moderate('c', 'PUBLISHED', 'admin');
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: { adminId: 'admin', action: 'MODERATE_COURSE', details: JSON.stringify({ courseId: 'c', before: 'DRAFT', status: 'PUBLISHED' }) } });
  });
  it('returns 404 rather than creating an audit record for an unknown course', async () => {
    const tx: any = { course: { findUnique: jest.fn().mockResolvedValue(null) }, auditLog: { create: jest.fn() } };
    const prisma: any = { $transaction: jest.fn((callback: (client: any) => unknown) => callback(tx)) };
    await expect(new ManagementService(prisma).moderate('missing', 'PUBLISHED', 'admin')).rejects.toThrow('Không tìm thấy khóa học');
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
});
