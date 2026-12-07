import { IsBoolean, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';

export interface QuestionOptionInput {
  content: string;
  isCorrect: boolean;
  order?: number;
}

export class QuestionOptionDto implements QuestionOptionInput {
  @IsString()
  @MinLength(1)
  content: string;

  @IsBoolean()
  isCorrect: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  order?: number;
}
