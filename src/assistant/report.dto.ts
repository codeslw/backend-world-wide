import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TOOLS } from './tools';
import type { Outcome } from './types';

export const OUTCOMES: Outcome[] = [
  'answered',
  'stopped',
  'unavailable',
  'too_many',
  'refused',
  'conversation_full',
];
export const LANGUAGES = ['uz', 'ru', 'en'];
const A_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

export class ReportRangeDto {
  @ApiProperty({ example: '2026-12-01', description: 'First day, in Tashkent' })
  @Matches(A_DAY)
  from: string;

  @ApiProperty({ example: '2026-12-28', description: 'Last day, in Tashkent' })
  @Matches(A_DAY)
  to: string;
}

class ReportListDto {
  @ApiPropertyOptional({ example: '2026-12-01' })
  @Transform(trimmed)
  @IsOptional()
  @Matches(A_DAY)
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-28' })
  @Transform(trimmed)
  @IsOptional()
  @Matches(A_DAY)
  to?: string;

  @ApiPropertyOptional({ description: 'Words in the text' })
  @Transform(trimmed)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @ApiPropertyOptional({ enum: LANGUAGES })
  @Transform(trimmed)
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}

export class ConversationListDto extends ReportListDto {}

export class QuestionListDto extends ReportListDto {
  @ApiPropertyOptional({ enum: [...OUTCOMES, 'failed'] })
  @Transform(trimmed)
  @IsOptional()
  @IsIn([...OUTCOMES, 'failed'])
  outcome?: Outcome | 'failed';

  @ApiPropertyOptional({ enum: Object.keys(TOOLS) })
  @Transform(trimmed)
  @IsOptional()
  @IsIn(Object.keys(TOOLS))
  tool?: string;
}
