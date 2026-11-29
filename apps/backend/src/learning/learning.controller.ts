import { Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { LearningService } from './learning.service';
@Controller()
@UseGuards(AuthGuard('jwt'))
export class LearningController {
  constructor(private readonly learning: LearningService) {}
  @Get('users/me/enrollments') list(@Req() req: any) { return this.learning.list(req.user.id); }
  @Post('courses/:id/enroll') enroll(@Param('id') id: string, @Req() req: any) { return this.learning.enroll(id, req.user); }
  @Get('courses/:id/resume') resume(@Param('id') id: string, @Req() req: any) { return this.learning.resume(id, req.user); }
  @Post('lessons/:id/complete') complete(@Param('id') id: string, @Req() req: any) { return this.learning.complete(id, req.user); }
}
