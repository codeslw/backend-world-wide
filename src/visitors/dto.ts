import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class VisitorSessionDto {
  @ApiPropertyOptional({
    description: 'The second call of a first visit, after `confirm: true`',
  })
  @IsOptional()
  @IsBoolean()
  confirm?: boolean;

  @ApiPropertyOptional({ description: 'Address of the page opened first' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  url?: string;

  @ApiPropertyOptional({ description: 'document.referrer' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  referrer?: string;

  @ApiPropertyOptional({ enum: ['uz', 'ru', 'en'] })
  @IsOptional()
  @IsIn(['uz', 'ru', 'en'])
  locale?: string;

  @ApiPropertyOptional({ example: 'Asia/Tashkent' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @ApiPropertyOptional({ description: 'The screen takes several fingers' })
  @IsOptional()
  @IsBoolean()
  touch?: boolean;
}

export const VISITOR_EVENTS = [
  'page',
  'university',
  'quiz_shown',
  'quiz_started',
  'quiz_dismissed',
  'matches_viewed',
] as const;

export class VisitorEventDto {
  @ApiProperty({ enum: VISITOR_EVENTS })
  @IsIn(VISITOR_EVENTS)
  type: (typeof VISITOR_EVENTS)[number];

  @ApiPropertyOptional({ description: 'For `university`' })
  @IsOptional()
  @IsUUID()
  universityId?: string;
}

export class VisitorEventsDto {
  @ApiProperty({ type: [VisitorEventDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => VisitorEventDto)
  events: VisitorEventDto[];
}

export class SavePreferencesDto {
  @ApiProperty({
    type: Object,
    description: 'All answers so far (PreferenceAnswers)',
  })
  @IsObject()
  answers: Record<string, unknown>;

  @ApiProperty({ description: 'The furthest question reached, from 1' })
  @IsInt()
  @Min(0)
  @Max(20)
  step: number;

  @ApiPropertyOptional({ description: 'They asked to see the result' })
  @IsOptional()
  @IsBoolean()
  completed?: boolean;
}

export class ChoosePreferencesDto {
  @ApiProperty({
    enum: ['account', 'device'],
    description:
      'Which answers to keep when the account and this device have different ones',
  })
  @IsIn(['account', 'device'])
  keep: 'account' | 'device';
}

/** edu-crm reads visitors page by page, in the order they changed. */
export class CrmVisitorsDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  after?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  afterId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}
