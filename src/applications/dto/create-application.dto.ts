import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsDateString,
  IsNumber,
  IsNotEmpty,
  Min,
  Max,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { IntakeSeason, ApplicationStatus } from '@prisma/client';
import { ServiceType } from '../../agency-services/service-choice';

export class ApplicationServiceChoiceDto {
  @ApiProperty({
    enum: ServiceType,
    description: 'FREE_APPLY, or TARIFF with the tariff of the university',
  })
  @IsEnum(ServiceType)
  type: ServiceType;

  @ApiPropertyOptional({
    description: "Id of one of the university's agencyService.tariffs",
  })
  @ValidateIf((choice) => choice.type === ServiceType.TARIFF)
  @IsString()
  @IsNotEmpty()
  tariffId?: string;
}

export class CreateApplicationDto {
  // Fields moved to Profile DTO
  // All personal information, passport information, education, language proficiency and document fields
  // have been moved to Profile entity

  // University Preferences
  @ApiProperty({ required: true, description: 'Preferred country for study' })
  @IsString()
  preferredCountry: string;

  @ApiProperty({
    required: true,
    description: 'Preferred university for study',
  })
  @IsString()
  preferredUniversity: string;

  @ApiProperty({ required: true, description: 'Preferred program of study' })
  @IsString()
  preferredProgram: string;

  @ApiProperty({
    enum: IntakeSeason,
    required: true,
    description: 'Preferred intake season',
  })
  @IsEnum(IntakeSeason)
  intakeSeason: IntakeSeason;

  @ApiProperty({ required: true, description: 'Year of intended intake' })
  @IsNumber()
  @Min(new Date().getFullYear())
  @Max(new Date().getFullYear() + 5)
  intakeYear: number;

  @ApiProperty({
    required: false,
    description: 'Exact intake, when the program has several in the season',
  })
  @IsOptional()
  @IsString()
  intakeId?: string;

  @ApiPropertyOptional({
    type: ApplicationServiceChoiceDto,
    description:
      'The service chosen for this university. Left out, it is Free Apply where the university allows it',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ApplicationServiceChoiceDto)
  service?: ApplicationServiceChoiceDto;

  // Meta
  @ApiProperty({
    enum: ApplicationStatus,
    required: false,
    description: 'Status of the application',
  })
  @IsOptional()
  @IsEnum(ApplicationStatus)
  applicationStatus?: ApplicationStatus;

  @ApiProperty({
    required: false,
    description: 'Submission date in ISO format',
  })
  @IsOptional()
  @IsDateString()
  submittedAt?: string;
}
