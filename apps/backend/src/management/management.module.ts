import { Module } from '@nestjs/common';
import { AdminController, InstructorController } from './management.controller';
import { ManagementService } from './management.service';
@Module({ controllers: [AdminController, InstructorController], providers: [ManagementService] })
export class ManagementModule {}
