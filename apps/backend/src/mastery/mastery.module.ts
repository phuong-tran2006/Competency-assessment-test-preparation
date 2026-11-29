import { Module } from '@nestjs/common';
import { MasteryService } from './mastery.service';
import { MasteryController, MasteryCompatibilityController } from './mastery.controller';
@Module({ controllers: [MasteryController, MasteryCompatibilityController], providers: [MasteryService], exports: [MasteryService] })
export class MasteryModule {}
