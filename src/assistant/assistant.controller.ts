import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { Role } from '../common/enum/roles.enum';
import { languageOf } from '../matching/view';
import { AssistantService } from './assistant.service';
import { AskDto } from './dto';
import type { AssistantEvent } from './types';

/** Proxies close a connection on which nothing happens for a minute. */
const PULSE_MS = 15_000;

/**
 * The AI assistant of the website. The id of a conversation is its key: 122
 * random bits that only the browser it was started in knows.
 */
@ApiTags('Assistant')
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Get()
  @ApiOperation({ summary: 'Whether the site should show the assistant' })
  status() {
    return { enabled: this.assistant.enabled };
  }

  @Get('conversations/:id')
  @ApiOperation({ summary: 'A conversation, to go on with it on another page' })
  transcript(@Param('id', ParseUUIDPipe) id: string) {
    return this.assistant.transcript(id);
  }

  @Delete('conversations/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a conversation' })
  forget(@Param('id', ParseUUIDPipe) id: string) {
    return this.assistant.forget(id);
  }

  @Post('messages')
  @UseGuards(OptionalJwtAuthGuard)
  // Several students may sit behind one address, but each answer costs money.
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({
    summary: 'Ask something. Answers with a stream of server-sent events',
  })
  async ask(
    @Req() req: any,
    @Res() res: Response,
    @Body() dto: AskDto,
    @Headers('accept-language') language?: string,
  ) {
    const conversation = await this.assistant.open(dto);

    res.status(200).set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      // no-transform: compression would hold the words back until the end.
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();

    const left = new AbortController();
    res.on('close', () => left.abort());
    const send = (chunk: string) => {
      if (!res.writableEnded && !res.destroyed) res.write(chunk);
    };
    const pulse = setInterval(() => send(': \n\n'), PULSE_MS);
    try {
      await this.assistant.answer(
        conversation,
        {
          ...dto,
          language: languageOf(language),
          userId: req.user?.role === Role.CLIENT ? req.user.userId : undefined,
        },
        (event: AssistantEvent) => send(`data: ${JSON.stringify(event)}\n\n`),
        left.signal,
      );
    } finally {
      clearInterval(pulse);
      res.end();
    }
  }
}
