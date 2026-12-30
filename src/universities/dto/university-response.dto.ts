import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { UniversityType } from '../../common/enum/university-type.enum';
import { PaginatedResponseDto } from '../../common/dto/pagination-response.dto';
import { CountryResponseDto } from '../../countries/dto/country-response.dto';
import { CityResponseDto } from '../../cities/dto/city-response.dto';

import { Currency } from '../../common/enum/currency.enum';
import { StudyLevel } from '../../common/enum/study-level.enum';
import { IntakeResponseDto } from './intake-response.dto';
import { ScholarshipResponseDto } from 'src/scholarships/dto/scholarship-response.dto';
import { AdmissionRequirementResponseDto } from 'src/admission-requirements/dto/admission-requirement-response.dto';
import { CampusResponseDto } from 'src/campuses/dto/campus-response.dto';
import { AgencyServiceDto } from './agency-service.dto';

// DTO for representing program details within the university response
class UniversityProgramResponseDto {
  @ApiProperty({ description: 'University-program relationship ID' })
  id: string;

  @ApiProperty({ description: 'Program ID' })
  programId: string;

  @ApiProperty({ description: 'Program Title' })
  title: string;

  @ApiPropertyOptional({
    description:
      'Duration of the program in years. Can accept decimal values like 1.5 or 2.5.',
    example: 2.5,
  })
  duration?: number;

  @ApiPropertyOptional({
    description: 'The tuition fee after scholarship is applied.',
  })
  scholarshipAppliedTutionFee?: number;

  @ApiProperty({
    description: 'Tuition fee for this program at this university',
  })
  tuitionFee: number;

  @ApiProperty({
    description: 'Tuition fee type for this program at this university',
  })
  tuitionFeeType: string;

  @ApiProperty({ description: 'Tuition fee currency', enum: Currency })
  tuitionFeeCurrency: Currency;

  @ApiProperty({ description: 'Study level', enum: StudyLevel })
  studyLevel: StudyLevel;

  @ApiProperty({ description: 'Available intakes', type: [IntakeResponseDto] })
  intakes: IntakeResponseDto[];

  @ApiPropertyOptional({
    description: 'Whether this program has a scholarship',
  })
  hasScholarship?: boolean;

  @ApiPropertyOptional({
    description:
      'Rolling admissions: applications are accepted year-round, outside fixed intake deadlines',
  })
  hasRollingIntakes?: boolean;

  @ApiPropertyOptional({
    description: 'Campuses associated with this program',
    type: [CampusResponseDto],
  })
  @Type(() => CampusResponseDto)
  campuses?: CampusResponseDto[];

  @ApiPropertyOptional({
    description: 'Study Language for this program',
  })
  studyLanguage?: string;

  @ApiPropertyOptional({
    description: 'Study Language ID for this program',
  })
  studyLanguageId?: string;
}

export class UniversityResponseDto {
  @ApiProperty({ description: 'University ID' })
  id: string;

  @ApiProperty({ description: 'University name' })
  name: string;

  @ApiProperty({ description: 'Year of establishment' })
  established: number;

  @ApiProperty({ enum: UniversityType, description: 'Type of university' })
  type: UniversityType;

  @ApiPropertyOptional({ description: 'Average application fee' })
  avgApplicationFee?: number;

  @ApiPropertyOptional({
    description: 'Application fee currency',
    enum: Currency,
  })
  applicationFeeCurrency?: Currency;

  @ApiPropertyOptional({
    description: 'Whether the application fee is refundable',
  })
  isAdmissionFeeRefundable?: boolean;

  @ApiProperty({ description: 'Country Code' }) // Changed from countryId for clarity
  countryCode: number;

  @ApiProperty({ description: 'City ID' })
  cityId: string;

  @ApiProperty({ description: 'Description in Uzbek' })
  descriptionUz: string;

  @ApiProperty({ description: 'Description in Russian' })
  descriptionRu: string;

  @ApiProperty({ description: 'Description in English' })
  descriptionEn: string;

  @ApiPropertyOptional({
    description: 'Winter intake deadline (YYYY-MM-DD)',
    type: String,
  })
  winterIntakeDeadline?: string | null; // Allow string or null

  @ApiPropertyOptional({
    description: 'Autumn intake deadline (YYYY-MM-DD)',
    type: String,
  })
  autumnIntakeDeadline?: string | null; // Allow string or null

  @ApiPropertyOptional({ description: 'University ranking' })
  ranking?: number;

  @ApiPropertyOptional({ description: 'Number of students' })
  studentsCount?: number;

  @ApiPropertyOptional({ description: 'Acceptance rate (percentage)' })
  acceptanceRate?: number;

  @ApiPropertyOptional({ description: 'University website URL' })
  website?: string;

  @ApiProperty({ description: 'University email' })
  email: string;

  @ApiProperty({ description: 'University phone number' })
  phone: string;

  @ApiProperty({ description: 'University address' })
  address: string;

  @ApiPropertyOptional({ description: 'University photo URL' })
  photoUrl?: string;

  @ApiPropertyOptional({ description: 'University logo URL (64x64)' })
  logoUrl?: string;

  @ApiPropertyOptional({
    description: 'Additional URLs to photos of the university',
    type: [String],
  })
  additionalPhotoUrls?: string[];

  @ApiPropertyOptional({
    description: 'YouTube video URL for university preview',
  })
  youtubeVideoUrl?: string;

  @ApiProperty({ description: 'Whether this university is featured as main' })
  isMain: boolean;

  @ApiProperty({ description: 'Whether this university carries the TOP label' })
  isTop: boolean;

  @ApiProperty({
    description: 'Whether a student can apply here without a paid service',
  })
  freeApply: boolean;

  @ApiProperty({ description: 'Timestamp of creation' })
  createdAt: string;

  @ApiProperty({ description: 'Timestamp of last update' })
  updatedAt: string;

  @ApiProperty({ description: 'Country' })
  country: CountryResponseDto;

  @ApiProperty({ description: 'City' })
  city: CityResponseDto;

  @ApiProperty({
    type: [UniversityProgramResponseDto],
    description: 'Programs offered with specific tuition fees',
  })
  @Type(() => UniversityProgramResponseDto)
  universityPrograms: UniversityProgramResponseDto[];

  @ApiPropertyOptional({
    description: 'Admission requirements for the university',
    type: [AdmissionRequirementResponseDto],
  })
  @Type(() => AdmissionRequirementResponseDto)
  admissionRequirements?: AdmissionRequirementResponseDto[];

  @ApiProperty({
    description: 'Scholarship requirements for the university',
  })
  scholarshipRequirements?: string[];

  @ApiProperty({
    description: 'Whether this university has a scholarship',
  })
  hasScholarship?: boolean;

  @ApiPropertyOptional({
    description: 'Whether this university has a full (100%) scholarship',
  })
  hasFullScholarship?: boolean;

  @ApiPropertyOptional({
    description: 'Whether applicants can apply to this university without language certificates',
  })
  canApplyWithoutLanguageCert?: boolean;

  @ApiPropertyOptional({
    description: 'Additional expenses for the university, grouped per study level',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        studyLevel: { type: 'string' },
        expenses: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              amount: { type: 'string' },
            },
          },
        },
      },
    },
  })
  additionalExpenses?: {
    studyLevel: string;
    expenses: { label: string; amount: string }[];
  }[];

  @ApiProperty({
    description: 'Scholarships for this university',
    type: [ScholarshipResponseDto],
  })
  @Type(() => ScholarshipResponseDto)
  scholarships: ScholarshipResponseDto[];

  @ApiPropertyOptional({
    description: 'Campuses for this university',
    type: [CampusResponseDto],
  })
  @Type(() => CampusResponseDto)
  campuses?: CampusResponseDto[];

  @ApiPropertyOptional({
    description: 'Services provided by the agency for this university',
    type: AgencyServiceDto,
  })
  @Type(() => AgencyServiceDto)
  agencyService?: AgencyServiceDto;
}

export class PaginatedUniversityResponseDto extends PaginatedResponseDto<UniversityResponseDto> {
  @ApiProperty({ type: [UniversityResponseDto] })
  data: UniversityResponseDto[];
}
