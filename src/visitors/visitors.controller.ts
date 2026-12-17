import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { readAnswers } from '../matching/answers';
import {
  ChoosePreferencesDto,
  SavePreferencesDto,
  VisitorEventsDto,
  VisitorSessionDto,
} from './dto';
import { VisitorsService } from './visitors.service';

/**
 * The browser's own record, known by its cookie. Send credentials with these
 * requests. Mobile networks put many people behind one address, so the limits
 * are wide.
 */
@ApiTags('Visitors')
@Controller()
@UseGuards(OptionalJwtAuthGuard)
export class VisitorsController {
  constructor(private readonly visitors: VisitorsService) {}

  @Post('visitors/session')
  @HttpCode(200)
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  @ApiOperation({
    summary: 'A page was opened, or somebody signed in: who is it?',
  })
  session(
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
    @Body() dto: VisitorSessionDto,
  ) {
    return this.visitors.session(req, res, dto);
  }

  @Post('visitors/events')
  @HttpCode(204)
  @Throttle({ default: { limit: 600, ttl: 60000 } })
  @ApiOperation({ summary: 'Pages and universities opened, form shown' })
  events(@Req() req: any, @Body() { events }: VisitorEventsDto) {
    return this.visitors.record(req, events);
  }

  @Post('visitors/leave')
  @HttpCode(204)
  @ApiOperation({ summary: 'Logged out: the device goes to a new visitor' })
  leave(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    return this.visitors.leave(req, res);
  }

  @Delete('visitors/me')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete the answers and the history of visits' })
  forget(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    return this.visitors.forget(req, res);
  }

  @Put('preferences')
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  @ApiOperation({
    summary: "Save the answers, to the account's when signed in",
  })
  async save(@Req() req: any, @Body() dto: SavePreferencesDto) {
    return {
      saved: await this.visitors.save(req, readAnswers(dto.answers), dto),
    };
  }

  @Post('preferences/choose')
  @HttpCode(200)
  @ApiOperation({
    summary: "Keep the account's answers or those from this device",
  })
  choose(@Req() req: any, @Body() { keep }: ChoosePreferencesDto) {
    return this.visitors.choose(req, keep);
  }
}
