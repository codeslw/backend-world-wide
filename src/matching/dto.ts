import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { UniversityFilterDto } from '../universities/dto/university-filter.dto';
import { UniversityProgramFilterDto } from '../university-programs/dto/university-program-filter.dto';

export class AnswersDto {
  @ApiProperty({
    type: Object,
    description:
      'Answers of the quick form (PreferenceAnswers in src/matching/answers.ts). A question left out counts as not answered.',
    example: {
      education: 'SCHOOL',
      level: 'BACHELOR',
      countries: [616, 276],
      budget: 6000,
      scholarship: 'nice',
      grade: { value: 4.5, scale: 5 },
      english: { test: 'IELTS', score: 6 },
    },
  })
  @IsObject()
  answers: Record<string, unknown>;
}

export class ProgramScoresDto extends AnswersDto {
  @ApiProperty({ type: [String], description: 'Programs on the page' })
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  ids: string[];
}

export class MatchedCatalogDto extends AnswersDto {
  @ApiPropertyOptional({
    type: () => UniversityFilterDto,
    description: 'The same filters and pages as GET /universities',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => UniversityFilterDto)
  filters?: UniversityFilterDto;
}

export class MatchedProgramsDto extends AnswersDto {
  @ApiPropertyOptional({
    type: () => UniversityProgramFilterDto,
    description: 'The same filters and pages as GET /university-programs',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => UniversityProgramFilterDto)
  filters?: UniversityProgramFilterDto;
}
