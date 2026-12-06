import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { MasteryService } from './mastery.service';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class RecommendationQuery {
  @ApiPropertyOptional({ minimum: 1, maximum: 180, default: 30, type: Number })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(180)
  minutes = 30;
}

@Controller('users/me')
@UseGuards(AuthGuard('jwt'))
export class MasteryController {
  constructor(private readonly mastery: MasteryService) {}
  @Get('mastery') list(@Req() req: any) { return this.mastery.list(req.user.id); }
  @Get('mastery/:topicId') detail(@Req() req: any, @Param('topicId') id: string) { return this.mastery.detail(req.user.id, id); }
  @Get('recommendations') recommendations(@Req() req: any, @Query() query: RecommendationQuery) { return this.mastery.recommendations(req.user.id, query.minutes); }
  @Get('recommendations/:topicId') recommendation(@Req() req: any, @Param('topicId') id: string, @Query() query: RecommendationQuery) { return this.mastery.recommendation(req.user.id, id, query.minutes); }
}

/** Compatibility routes used by earlier API plans. */
@Controller('mastery')
@UseGuards(AuthGuard('jwt'))
export class MasteryCompatibilityController {
  constructor(private readonly mastery: MasteryService) {}
  @Get('me') list(@Req() req: any) { return this.mastery.list(req.user.id); }
  @Get('recommendations') recommendations(@Req() req: any, @Query() query: RecommendationQuery) { return this.mastery.recommendations(req.user.id, query.minutes); }
}
