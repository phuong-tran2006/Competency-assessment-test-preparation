import { BadRequestException, Injectable } from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  me(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        targetScore: true,
        createdAt: true,
      },
    });
  }

  update(userId: string, dto: UpdateUserDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        targetScore: true,
        updatedAt: true,
      },
    });
  }

  async updateStatus(userId: string, status: UserStatus, adminId: string) {
    if (!Object.values(UserStatus).includes(status)) {
      throw new BadRequestException('Trạng thái không hợp lệ');
    }
    if (userId === adminId && status !== UserStatus.ACTIVE) throw new BadRequestException('Không thể tự vô hiệu hóa tài khoản quản trị');
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id: userId }, data: { status }, select: { id: true, email: true, fullName: true, role: true, status: true, updatedAt: true } });
      await tx.auditLog.create({ data: { adminId, action: 'UPDATE_USER_STATUS', details: JSON.stringify({ userId, status }) } });
      return user;
    });
  }

  async findAll(page?: number, limit = 20) {
    const items = await this.prisma.user.findMany({
      ...(page === undefined ? {} : { skip: (page - 1) * limit, take: limit }),
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return page === undefined ? items : { items, page, limit, total: await this.prisma.user.count() };
  }

  async toggleLock(userId: string, adminId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new BadRequestException('Không tìm thấy người dùng');
    }
    
    // Nếu đang ACTIVE thì đổi thành LOCKED, ngược lại thì cho về ACTIVE
    const newStatus = user.status === UserStatus.ACTIVE ? UserStatus.LOCKED : UserStatus.ACTIVE;
    
    if (user.status !== UserStatus.ACTIVE && user.status !== UserStatus.LOCKED) throw new BadRequestException('Cần duyệt tài khoản trước khi khóa/mở khóa');
    return this.updateStatus(userId, newStatus, adminId);
  }
}
