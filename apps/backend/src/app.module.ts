import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { CoursesModule } from './courses/courses.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { QuestionsModule } from './questions/questions.module';
import { TopicsModule } from './topics/topics.module';
import { UsersModule } from './users/users.module';
import { ExamsModule } from './exams/exams.module';
import { AttemptsModule } from './attempts/attempts.module';
import { AssessmentsModule } from './assessments/assessments.module';
import { MasteryModule } from './mastery/mastery.module';
import { LearningModule } from './learning/learning.module';
import { ManagementModule } from './management/management.module';
import { ApiContractController } from './common/api-contract';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    PrismaModule,
    AuthModule,
    UsersModule,
    CoursesModule,
    TopicsModule,
    QuestionsModule,
    ExamsModule,
    AttemptsModule,
    AssessmentsModule,
    MasteryModule,
    LearningModule,
    ManagementModule,
  ],
  controllers: [AppController, HealthController, ApiContractController],
  providers: [AppService],
})
export class AppModule {}
