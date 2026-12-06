import { IsOptional, IsString, MinLength, MaxLength } from 'class-validator';
export class CreateExamDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(150) id?: string;
  @IsString() @MinLength(3) @MaxLength(250) title!: string;
  @IsOptional() @IsString() description?: string;
}
