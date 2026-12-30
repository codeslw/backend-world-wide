import {
  IsString,
  IsOptional,
  IsInt,
  IsUrl,
  IsEmail,
  IsPhoneNumber,
  IsDateString,
  IsArray,
  ArrayNotEmpty,
  ValidateNested,
  IsNotEmpty,
  IsEnum,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  ArrayMaxSize,
  ArrayMinSize,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UniversityType } from '../../common/enum/university-type.enum';
import { UniversityProgramDto } from './university-program.dto';
import { Type } from 'class-transformer';

import { Currency } from '../../common/enum/currency.enum';
import { StudyLevel } from '@prisma/client';
import { CreateAdmissionRequirementNestedDto } from '../../admission-requirements/dto/create-admission-requirement.dto';

export class AdditionalExpenseItemDto {
  @ApiProperty({ description: 'Expense label', example: 'Housing' })
  @IsString()
  label: string;

  @ApiProperty({ description: 'Expense amount', example: '500 EUR/month' })
  @IsString()
  amount: string;
}

export class AdditionalExpenseDto {
  @ApiProperty({ enum: StudyLevel, example: StudyLevel.BACHELOR })
  @IsEnum(StudyLevel)
  studyLevel: StudyLevel;

  @ApiProperty({
    description: 'Expenses for this study level',
    type: [AdditionalExpenseItemDto],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AdditionalExpenseItemDto)
  expenses: AdditionalExpenseItemDto[];
}

export class CreateUniversityDto {
  @ApiPropertyOptional({
    description: 'ID of the agency service template for this university',
    example: 'a8f6b6e4-9b1a-4b0e-8b0a-7b0c9b0a7b0c',
  })
  @IsOptional()
  @IsString()
  agencyServiceId?: string;

  @ApiProperty({
    description: 'Name of the univsersity',
    example: 'Toshkent Axborot Texnologiyalari Universiteti',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({
    description: 'Year the university was established',
    example: 1955,
  })
  @IsOptional()
  @IsInt()
  established?: number;

  @ApiProperty({
    enum: UniversityType,
    description: 'Type of the university (PUBLIC or PRIVATE)',
    example: UniversityType.PUBLIC,
  })
  @IsEnum(UniversityType)
  type: UniversityType;

  @ApiPropertyOptional({
    description: 'Description of the university in Uzbek',
  })
  @IsOptional()
  @IsString()
  descriptionUz?: string;

  @ApiPropertyOptional({
    description: 'Description of the university in Russian',
  })
  @IsOptional()
  @IsString()
  descriptionRu?: string;

  @ApiPropertyOptional({
    description: 'Description of the university in English',
  })
  @IsOptional()
  @IsString()
  descriptionEn?: string;

  @ApiPropertyOptional({
    description: 'Official website of the university',
    example: 'https://tuit.uz',
  })
  @IsOptional()
  @IsUrl()
  website?: string;

  @ApiPropertyOptional({
    description: 'Contact email of the university',
    example: 'info@tuit.uz',
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    description: 'Contact phone number of the university',
    example: '+998712386415',
  })
  @IsOptional()
  @IsPhoneNumber()
  phone?: string;

  @ApiProperty({
    description: 'Full address of the university',
    example: '108 Amir Temur Avenue, Tashkent, Uzbekistan',
  })
  @IsString()
  address: string;

  @ApiPropertyOptional({
    description: 'Deadline for winter intake applications',
    example: '2024-12-15',
  })
  @IsOptional()
  @IsDateString()
  winterIntakeDeadline?: string;

  @ApiPropertyOptional({
    description: 'Deadline for autumn intake applications',
    example: '2024-08-31',
  })
  @IsOptional()
  @IsDateString()
  autumnIntakeDeadline?: string;

  @ApiPropertyOptional({
    description: 'Global or national ranking of the university',
    example: 1500,
  })
  @IsOptional()
  @IsInt()
  ranking?: number;

  @ApiPropertyOptional({
    description: 'Total number of students',
    example: 25000,
  })
  @IsOptional()
  @IsInt()
  studentsCount?: number;

  @ApiPropertyOptional({
    description: 'Acceptance rate percentage',
    example: 45.5,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  acceptanceRate?: number;

  @ApiPropertyOptional({
    description: 'Average application fee',
    example: 50.0,
  })
  @IsOptional()
  @IsNumber()
  avgApplicationFee?: number;

  @ApiPropertyOptional({
    description: 'Currency for the application fee',
    example: Currency.USD,
    enum: Currency,
  })
  @IsOptional()
  @IsEnum(Currency)
  applicationFeeCurrency?: Currency;

  @ApiPropertyOptional({
    description: 'Whether the application fee is refundable',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isAdmissionFeeRefundable?: boolean;

  @ApiPropertyOptional({
    description: 'URL to a photo of the university',
    example: 'https://example.com/university.jpg',
  })
  @IsOptional()
  @IsUrl()
  photoUrl?: string;

  @ApiPropertyOptional({
    description: 'URL to the logo of the university (64x64)',
    example: 'https://example.com/university-logo.png',
  })
  @IsOptional()
  @IsUrl()
  logoUrl?: string;

  @ApiPropertyOptional({
    description: 'Additional URLs to photos of the university',
    example: '["https://example.com/university2.jpg"]',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(0)
  @ArrayMaxSize(4)
  @IsUrl({}, { each: true })
  additionalPhotoUrls?: string[];

  @ApiPropertyOptional({
    description: 'YouTube video URL for university preview (any format: watch, share, embed)',
    example: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  })
  @IsOptional()
  @IsString()
  youtubeVideoUrl?: string;

  @ApiPropertyOptional({
    description: 'Whether this university is featured as main (only 3 allowed)',
    example: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isMain?: boolean;

  @ApiPropertyOptional({
    description:
      'Whether this university carries the TOP label, can be filtered on and leads the default order',
    example: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isTop?: boolean;

  @ApiPropertyOptional({
    description:
      'Whether a student can apply here without a paid service ("Free Apply")',
    example: true,
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  freeApply?: boolean;

  @ApiProperty({
    description: 'ID of the city where the university is located',
    example: 'a8f6b6e4-9b1a-4b0e-8b0a-7b0c9b0a7b0c',
  })
  @IsString()
  cityId: string;

  @ApiProperty({
    description: 'Code of the country where the university is located',
    example: 860,
  })
  @IsInt()
  countryCode: number;

  @ApiProperty({
    type: [UniversityProgramDto],
    description: 'List of programs offered by the university with tuition fees',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => UniversityProgramDto)
  programs: UniversityProgramDto[];

  @ApiPropertyOptional({
    description: 'Whether the university offers scholarships',
    example: true,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  hasScholarship?: boolean;

  @ApiPropertyOptional({
    description: 'Whether the university offers full (100%) scholarships',
    example: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  hasFullScholarship?: boolean;

  @ApiPropertyOptional({
    description: 'Whether applicants can apply to this university without language certificates',
    example: true,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  canApplyWithoutLanguageCert?: boolean;

  @ApiPropertyOptional({
    description:
      'Additional expenses for the university, grouped per study level (e.g. housing, insurance)',
    example: [
      {
        studyLevel: 'BACHELOR',
        expenses: [{ label: 'Housing', amount: '500 EUR/month' }],
      },
    ],
    type: [AdditionalExpenseDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AdditionalExpenseDto)
  additionalExpenses?: AdditionalExpenseDto[];

  @ApiPropertyOptional({
    description: 'List of general scholarship requirements',
    example: ['IELTS 7.0', 'GPA 3.5'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scholarshipRequirements?: string[];

  @ApiPropertyOptional({
    description: 'List of admission requirements per program level',
    type: [CreateAdmissionRequirementNestedDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateAdmissionRequirementNestedDto)
  admissionRequirements?: CreateAdmissionRequirementNestedDto[];
}
