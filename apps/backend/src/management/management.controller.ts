import { Body, Controller, Get, Param, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role, CourseStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ManagementService } from './management.service';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
export class PageQuery {
  @ApiPropertyOptional({ minimum: 1, default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
}
export class ModerateCourseDto { @ApiProperty({ enum: CourseStatus }) @IsEnum(CourseStatus) status!: CourseStatus; }
@Controller('admin')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.ADMIN)
export class AdminController {
  constructor(private readonly management: ManagementService) {}
  @Get('stats') stats() { return this.management.stats(); }
  @Get('audit-logs') audit(@Query() query: PageQuery) { return this.management.audit(query.page, query.limit); }
  @Get('reports') reports(@Query() query: PageQuery) { return this.management.reports(query.page, query.limit); }
  @Patch('reports/:id/resolve') resolve(@Param('id') id: string, @Req() req: any) { return this.management.resolve(id, req.user.id); }
  @Get('courses') courses(@Query() query: PageQuery) { return this.management.courses(query.page, query.limit); }
  @Patch('courses/:id/status') moderate(@Param('id') id: string, @Body() dto: ModerateCourseDto, @Req() req: any) { return this.management.moderate(id, dto.status, req.user.id); }
}
@Controller('instructor')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.INSTRUCTOR, Role.ADMIN)
export class InstructorController {
  constructor(private readonly management: ManagementService) {}
  @Get('courses') courses(@Req() req: any, @Query() query: PageQuery) { return this.management.courses(query.page, query.limit, req.user.id); }
  @Get('courses/:id/students') students(@Param('id') id: string, @Req() req: any, @Query() query: PageQuery) { return this.management.students(id, req.user, query.page, query.limit); }
  @Get('courses/:id/results') results(@Param('id') id: string, @Req() req: any, @Query() query: PageQuery) { return this.management.results(id, req.user, query.page, query.limit); }
}
