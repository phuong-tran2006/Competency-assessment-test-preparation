import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { MaterialsService } from './materials.service';
import { CreateMaterialDto } from './dto/create-material.dto';
import { UpdateMaterialDto } from './dto/update-material.dto';
import { LearningService } from '../learning/learning.service';

@Controller()
export class MaterialsController {
  constructor(private readonly materials: MaterialsService, private readonly learning: LearningService) {}

  // ===== Public =====
  @UseGuards(AuthGuard('jwt'))
  @Get('lessons/:lessonId/materials')
  async findByLesson(@Param('lessonId') lessonId: string, @Req() req: any) {
    await this.learning.lesson(lessonId, req.user);
    return this.materials.findByLesson(lessonId);
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('materials/:id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const material = await this.materials.findOne(id);
    await this.learning.lesson(material.lessonId, req.user);
    return material;
  }

  // ===== Instructor / Admin =====
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @Post('lessons/:lessonId/materials')
  create(
    @Param('lessonId') lessonId: string,
    @Req() req: any,
    @Body() dto: CreateMaterialDto,
  ) {
    return this.materials.create(lessonId, req.user.id, req.user.role, dto);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @Patch('materials/:id')
  update(
    @Param('id') id: string,
    @Req() req: any,
    @Body() dto: UpdateMaterialDto,
  ) {
    return this.materials.update(id, req.user.id, req.user.role, dto);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.INSTRUCTOR, Role.ADMIN)
  @Delete('materials/:id')
  remove(@Param('id') id: string, @Req() req: any) {
    return this.materials.remove(id, req.user.id, req.user.role);
  }
}
