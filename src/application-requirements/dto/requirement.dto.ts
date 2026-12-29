import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FIELD_TYPES, FieldType, LIMITS } from '../form';

const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class RequirementFieldDto {
  @ApiPropertyOptional({ description: 'Of a question being kept in an edit.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  id?: string;

  @ApiProperty({ enum: FIELD_TYPES })
  @IsIn(FIELD_TYPES)
  type: FieldType;

  @ApiProperty()
  @IsString()
  @MaxLength(LIMITS.label)
  label: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LIMITS.label)
  hint?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMITS.options)
  @IsString({ each: true })
  @MaxLength(LIMITS.option, { each: true })
  options?: string[];
}

export class RequirementFileSlotDto {
  @ApiPropertyOptional({ description: 'Of a file being kept in an edit.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  id?: string;

  @ApiPropertyOptional({
    description: 'A code of GET /application-requirements/document-types.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  type?: string;

  @ApiPropertyOptional({
    description: 'The name, when it is not a listed type.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(LIMITS.label)
  name?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  required?: boolean;
}

class RequirementContentDto {
  @ApiProperty()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMITS.title)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LIMITS.description)
  description?: string;

  @ApiPropertyOptional({ type: [RequirementFieldDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMITS.fields)
  @ValidateNested({ each: true })
  @Type(() => RequirementFieldDto)
  fields?: RequirementFieldDto[];

  @ApiPropertyOptional({ type: [RequirementFileSlotDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMITS.fileSlots)
  @ValidateNested({ each: true })
  @Type(() => RequirementFileSlotDto)
  fileSlots?: RequirementFileSlotDto[];

  @ApiPropertyOptional({ description: 'The CRM user behind the change.' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  actorName?: string;
}

export class CreateRequirementDto extends RequirementContentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  partnerApplicationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  applicationId?: string;
}

export class UpdateRequirementDto extends RequirementContentDto {
  @ApiProperty({ description: 'The version the change was based on.' })
  @IsInt()
  version: number;
}

export const REVIEW_ACTIONS = ['approve', 'return', 'reopen'] as const;

export class ReviewRequirementDto {
  @ApiProperty()
  @IsInt()
  version: number;

  @ApiProperty({
    enum: REVIEW_ACTIONS,
    description:
      'approve; return with a note for the applicant; or reopen: take the last decision back.',
  })
  @IsIn(REVIEW_ACTIONS)
  action: (typeof REVIEW_ACTIONS)[number];

  @ApiPropertyOptional()
  @ValidateIf((dto) => dto.action === 'return')
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  note?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  actorName?: string;
}

export class SubmittedFileDto {
  @ApiPropertyOptional({ description: 'A file already sent, to keep.' })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiPropertyOptional({ description: 'Of a new file: POST /files/upload.' })
  @ValidateIf((dto) => !dto.id)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  storageKey?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(64)
  slotId: string;

  @ApiPropertyOptional()
  @ValidateIf((dto) => !dto.id)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  fileSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  mimeType?: string;
}

export class SubmitRequirementDto {
  @ApiProperty()
  @IsInt()
  version: number;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Answers by field id.',
  })
  @IsOptional()
  @IsObject()
  answers?: Record<string, unknown>;

  @ApiPropertyOptional({ type: [SubmittedFileDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMITS.fileSlots * LIMITS.filesPerSlot)
  @ValidateNested({ each: true })
  @Type(() => SubmittedFileDto)
  files?: SubmittedFileDto[];
}
