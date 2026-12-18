import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsInt,
  Min,
  Max,
  IsString,
  IsNumber,
  IsEnum,
  IsArray,
  IsUUID,
  IsBoolean,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { UniversityType } from '../../common/enum/university-type.enum';
import { StudyLevel } from '../../common/enum/study-level.enum';
import { Currency } from '../../common/enum/currency.enum';

export class UniversityFilterDto {
  @ApiProperty({ description: 'Search query', required: false })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiProperty({ description: 'Country code', required: false })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  countryCode?: number;

  @ApiProperty({ description: 'City ID', required: false })
  @IsOptional()
  @IsString()
  cityId?: string;

  @ApiProperty({ description: 'University ID', required: false })
  @IsOptional()
  @IsString()
  universityId?: string;

  @ApiProperty({
    description: 'University type',
    required: false,
    enum: UniversityType,
  })
  @IsOptional()
  @IsEnum(UniversityType)
  type?: string;

  @ApiProperty({ description: 'Minimum university ranking', required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  minRanking?: number;

  @ApiProperty({ description: 'Maximum university ranking', required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  maxRanking?: number;

  @ApiProperty({ description: 'Minimum establishment year', required: false })
  @IsOptional()
  @IsInt()
  @Min(1000)
  @Type(() => Number)
  minEstablished?: number;

  @ApiProperty({ description: 'Maximum establishment year', required: false })
  @IsOptional()
  @IsInt()
  @Min(1000)
  @Type(() => Number)
  maxEstablished?: number;

  @ApiProperty({
    description: 'Minimum acceptance rate (percentage)',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  minAcceptanceRate?: number;

  @ApiProperty({
    description: 'Maximum acceptance rate (percentage)',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  maxAcceptanceRate?: number;

  @ApiProperty({ description: 'Minimum application fee', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  minApplicationFee?: number;

  @ApiProperty({ description: 'Maximum application fee', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  maxApplicationFee?: number;

  @ApiProperty({
    description: 'Application fee currency',
    required: false,
    enum: Currency,
  })
  @IsOptional()
  @IsEnum(Currency)
  applicationFeeCurrency?: Currency;

  @ApiProperty({ description: 'Minimum tuition fee', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  minTuitionFee?: number;

  @ApiProperty({ description: 'Maximum tuition fee', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  maxTuitionFee?: number;

  @ApiProperty({
    description: 'Tuition fee currency',
    required: false,
    enum: Currency,
  })
  @IsOptional()
  @IsEnum(Currency)
  tuitionFeeCurrency?: Currency;

  @ApiProperty({
    description: 'Study level',
    required: false,
    enum: StudyLevel,
  })
  @IsOptional()
  @IsEnum(StudyLevel)
  studyLevel?: StudyLevel;

  @ApiProperty({
    description: 'Filter by intake ID',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  intake?: string;

  @ApiProperty({ description: 'Study language', required: false })
  @IsOptional()
  @IsString()
  studyLanguage?: string;

  @ApiProperty({ description: 'Field to sort by', required: false })
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiProperty({
    description: 'Sort direction',
    required: false,
    enum: ['asc', 'desc'],
  })
  @IsOptional()
  @IsString()
  sortDirection?: 'asc' | 'desc';

  @ApiProperty({
    description: 'Filter by program IDs',
    required: false,
    isArray: true,
    type: [String],
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      return value.split(',').filter((id) => id);
    }
    return value;
  })
  @IsArray()
  @IsUUID('4', { each: true })
  programs?: string[];

  @ApiProperty({ description: 'Minimum IELTS total score (0–9)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  @Type(() => Number)
  minIeltsTotal?: number;

  @ApiProperty({ description: 'Maximum IELTS total score (0–9)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  @Type(() => Number)
  maxIeltsTotal?: number;

  @ApiProperty({ description: 'Minimum IELTS reading score (0–9)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  @Type(() => Number)
  minIeltsReading?: number;

  @ApiProperty({ description: 'Maximum IELTS reading score (0–9)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  @Type(() => Number)
  maxIeltsReading?: number;

  @ApiProperty({ description: 'Minimum IELTS writing score (0–9)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  @Type(() => Number)
  minIeltsWriting?: number;

  @ApiProperty({ description: 'Maximum IELTS writing score (0–9)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  @Type(() => Number)
  maxIeltsWriting?: number;

  @ApiProperty({ description: 'Minimum IELTS speaking score (0–9)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  @Type(() => Number)
  minIeltsSpeaking?: number;

  @ApiProperty({ description: 'Maximum IELTS speaking score (0–9)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  @Type(() => Number)
  maxIeltsSpeaking?: number;

  @ApiProperty({ description: 'Minimum IELTS listening score (0–9)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  @Type(() => Number)
  minIeltsListening?: number;

  @ApiProperty({ description: 'Maximum IELTS listening score (0–9)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(9)
  @Type(() => Number)
  maxIeltsListening?: number;

  @ApiProperty({ description: 'Minimum GPA required (e.g. 2.5)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(4.5)
  @Type(() => Number)
  minGpa?: number;

  @ApiProperty({ description: 'Maximum GPA required (e.g. 4.5)', required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(4.5)
  @Type(() => Number)
  maxGpa?: number;

  @ApiProperty({ description: 'Filter by scholarship availability', required: false })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  hasScholarship?: boolean;

  @ApiProperty({ description: 'Filter by full (100%) scholarship availability', required: false })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  hasFullScholarship?: boolean;

  @ApiProperty({ description: 'Filter by universities accepting applications without language certificates', required: false })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  canApplyWithoutLanguageCert?: boolean;

  @ApiProperty({ description: 'Only universities with the TOP label', required: false })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  isTop?: boolean;

  @ApiProperty({ description: 'Page number', required: false })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  page?: number;

  @ApiProperty({ description: 'Items per page', required: false })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  limit?: number;

  @ApiPropertyOptional({
    description:
      'Filter by faculty. Accepts a repeated param or a comma-separated list.',
    isArray: true,
    type: [String],
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',').filter(Boolean) : value,
  )
  @IsArray()
  @IsUUID('4', { each: true })
  facultyId?: string[];

  @ApiPropertyOptional({
    description:
      'Filter by department. Accepts a repeated param or a comma-separated list.',
    isArray: true,
    type: [String],
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',').filter(Boolean) : value,
  )
  @IsArray()
  @IsUUID('4', { each: true })
  departmentId?: string[];
}
