import { AttemptStatus } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';
export class HistoryQueryDto {
  @IsOptional() @IsEnum(AttemptStatus) status: AttemptStatus = AttemptStatus.SUBMITTED;
}
