import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min, Max, IsEnum } from 'class-validator';
import { CourseStatus } from '@prisma/client';
export class ListQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional() @IsString() search?: string;
}
export class CourseQuery extends ListQuery {
  @IsOptional() @IsEnum(CourseStatus) status?: CourseStatus;
}
