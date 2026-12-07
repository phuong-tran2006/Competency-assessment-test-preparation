import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { QuestionType } from '@prisma/client';
import { QuestionOptionDto, QuestionOptionInput } from './question-option.dto';

export { QuestionOptionDto };
export type { QuestionOptionInput };

export class CreateQuestionDto {
  @IsString()
  @MinLength(5)
  content: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsEnum(QuestionType)
  type: QuestionType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  difficulty?: number;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  license?: string;

  @IsString()
  topicId: string;

  @ApiProperty({ type: () => [QuestionOptionDto], minItems: 2 })
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options: QuestionOptionInput[];
}
