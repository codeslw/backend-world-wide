import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { Role } from '../common/enum/roles.enum';
import { UniversitiesService } from '../universities/universities.service';
import { UniversityProgramsService } from '../university-programs/university-programs.service';
import { readAnswers } from './answers';
import {
  AnswersDto,
  MatchedCatalogDto,
  MatchedProgramsDto,
  ProgramScoresDto,
} from './dto';
import { MatchingService } from './matching.service';
import { languageOf } from './view';

/** Only clients have a profile that says something about them as students. */
const clientId = (req: any): string | undefined =>
  req.user?.role === Role.CLIENT ? req.user.userId : undefined;

/**
 * Universities for one person, from the answers sent along. Nothing is stored
 * or read by these endpoints except, for a signed-in client, their profile: its
 * certificates and grades count as well.
 */
@ApiTags('Matches')
@Controller('matches')
@UseGuards(OptionalJwtAuthGuard)
// The form asks for a count after every answer, and a whole class may sit
// behind one address.
@Throttle({ default: { limit: 600, ttl: 60000 } })
export class MatchingController {
  constructor(
    private readonly matching: MatchingService,
    private readonly universities: UniversitiesService,
    private readonly universityPrograms: UniversityProgramsService,
  ) {}

  @Get('options')
  @ApiOperation({
    summary: 'Fields, countries, levels and starts to choose from',
  })
  options(@Headers('accept-language') language?: string) {
    return this.matching.options(languageOf(language));
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Recommended universities with suitability and eligibility',
  })
  list(
    @Req() req: any,
    @Body() { answers }: AnswersDto,
    @Headers('accept-language') language?: string,
  ) {
    return this.matching.list(
      readAnswers(answers),
      languageOf(language),
      clientId(req),
    );
  }

  @Post('preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'How many universities suit the answers so far' })
  preview(@Req() req: any, @Body() { answers }: AnswersDto) {
    return this.matching.preview(readAnswers(answers), clientId(req));
  }

  @Post('scores')
  @HttpCode(200)
  @ApiOperation({
    summary: 'University id -> [suitability, eligibility], null when unknown',
  })
  scores(@Req() req: any, @Body() { answers }: AnswersDto) {
    return this.matching.scores(readAnswers(answers), clientId(req));
  }

  @Post('catalog')
  @HttpCode(200)
  @ApiOperation({
    summary: 'GET /universities with the best match first',
  })
  async catalog(
    @Req() req: any,
    @Body() { answers, filters }: MatchedCatalogDto,
    @Headers('accept-language') language?: string,
  ) {
    const order = await this.matching.order(
      readAnswers(answers),
      clientId(req),
    );
    return this.universities.findAll(
      filters ?? {},
      languageOf(language),
      order,
    );
  }

  @Post('program-catalog')
  @HttpCode(200)
  @ApiOperation({
    summary: 'GET /university-programs with the best match first',
  })
  async programCatalog(
    @Req() req: any,
    @Body() { answers, filters }: MatchedProgramsDto,
    @Headers('accept-language') language?: string,
  ) {
    const order = await this.matching.programOrder(
      readAnswers(answers),
      clientId(req),
    );
    return this.universityPrograms.findAll(
      filters ?? {},
      languageOf(language),
      order,
    );
  }

  @Post('universities/:id')
  @HttpCode(200)
  @ApiOperation({ summary: 'How one university and its programs match' })
  university(
    @Req() req: any,
    @Param('id') id: string,
    @Body() { answers }: AnswersDto,
    @Headers('accept-language') language?: string,
  ) {
    return this.matching.university(
      id,
      readAnswers(answers),
      languageOf(language),
      clientId(req),
    );
  }

  @Post('programs')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Program id -> [suitability, eligibility] for the rows of a list',
  })
  programs(@Req() req: any, @Body() { answers, ids }: ProgramScoresDto) {
    return this.matching.programScores(
      ids,
      readAnswers(answers),
      clientId(req),
    );
  }

  @Post('programs/:idOrSlug')
  @HttpCode(200)
  @ApiOperation({
    summary: 'How one program matches, requirement by requirement',
  })
  program(
    @Req() req: any,
    @Param('idOrSlug') idOrSlug: string,
    @Body() { answers }: AnswersDto,
  ) {
    return this.matching.program(idOrSlug, readAnswers(answers), clientId(req));
  }
}
