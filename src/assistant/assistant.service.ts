import Anthropic from '@anthropic-ai/sdk';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../db/prisma.service';
import type { Language } from '../matching/view';
import type { AskDto } from './dto';
import { AssistantKnowledge, ToolError } from './knowledge.service';
import { instructions, pageContext } from './prompt';
import { TOOL_DEFINITIONS } from './tools';
import type { AssistantEvent, Card, ErrorCode, TranscriptEntry } from './types';

type Message = Anthropic.Beta.BetaMessageParam;
type Effort = Anthropic.Beta.BetaOutputConfig['effort'];

/** Questions in one conversation. Each one costs more than the last. */
export const MOST_TURNS = 40;
/** Rounds of looking things up for one answer. */
const MOST_ROUNDS = 8;
/** An answer that takes longer than this is given up. */
const LONGEST_ANSWER_MS = 150_000;
const KEPT_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;
const TASHKENT = 5 * 60 * 60 * 1000;

export const USUAL_MODEL = 'claude-haiku-5-5';

/** A refused request runs again on another model. Haiku has no such fallback. */
const fallbackOf = (model: string) =>
  model.includes('haiku')
    ? { betas: [] }
    : {
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default' as const,
      };

/** Why an answer ended before it was finished. */
class Stopped extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

interface Question extends AskDto {
  language: Language;
  /** Only of a signed-in client: their profile counts in the matching. */
  userId?: string;
}

/** Today's date in Tashkent, as Prisma wants it for a date column. */
const today = (now = new Date()) =>
  new Date(
    new Date(now.getTime() + TASHKENT).toISOString().slice(0, 10) +
      'T00:00:00Z',
  );

const text = (content: string): Anthropic.Beta.BetaTextBlockParam => ({
  type: 'text',
  text: content,
});

/**
 * The AI assistant of the website: Claude with tools that read our catalog.
 * How it works, what it costs and how to switch it on: docs/assistant.md.
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);
  private client?: Anthropic;

  constructor(
    private readonly prisma: PrismaService,
    private readonly knowledge: AssistantKnowledge,
    private readonly config: ConfigService,
  ) {}

  /**
   * On when there is a key. ASSISTANT_ENABLED=false turns it off all the same,
   * and `true` is for a developer who is signed in with `ant auth login`.
   */
  get enabled(): boolean {
    const wish = this.config.get<string>('ASSISTANT_ENABLED');
    if (wish === 'false') return false;
    return wish === 'true' || Boolean(this.config.get('ANTHROPIC_API_KEY'));
  }

  async transcript(id: string): Promise<{ entries: TranscriptEntry[] }> {
    const row = await this.prisma.assistantConversation.findUnique({
      where: { id },
      select: { transcript: true },
    });
    if (!row) throw new NotFoundException('Conversation not found');
    return { entries: row.transcript as unknown as TranscriptEntry[] };
  }

  async forget(id: string): Promise<void> {
    await this.prisma.assistantConversation.deleteMany({ where: { id } });
  }

  /**
   * Everything that can go wrong before the first word: the caller still
   * answers with a normal HTTP status. Returns the conversation, reserved for
   * this one question.
   */
  async open({ conversationId }: AskDto) {
    if (!this.enabled) {
      throw new ServiceUnavailableException('The assistant is switched off');
    }
    if (!conversationId) {
      return this.prisma.assistantConversation.create({
        data: { busyUntil: this.busyUntil() },
      });
    }
    const { count } = await this.prisma.assistantConversation.updateMany({
      where: {
        id: conversationId,
        OR: [{ busyUntil: null }, { busyUntil: { lt: new Date() } }],
      },
      data: { busyUntil: this.busyUntil() },
    });
    const conversation = await this.prisma.assistantConversation.findUnique({
      where: { id: conversationId },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    if (!count) throw new ConflictException('An answer is being written');
    return conversation;
  }

  /**
   * Answers one question. Never throws: a failure is the last event. A question
   * that was not answered leaves no trace, so asking it again starts clean; an
   * answer the visitor stopped stays as far as it got.
   */
  async answer(
    conversation: Awaited<ReturnType<AssistantService['open']>>,
    question: Question,
    emit: (event: AssistantEvent) => void,
    left: AbortSignal,
  ): Promise<void> {
    const { id } = conversation;
    const history = conversation.messages as unknown as Message[];
    const cards = new Map<string, Card>();
    let said = '';
    let added: Message[] | null = null;

    const giveUp = new AbortController();
    const timer = setTimeout(() => giveUp.abort(), LONGEST_ANSWER_MS);
    const stop = AbortSignal.any([left, giveUp.signal]);
    let asked: Message | undefined;

    try {
      emit({ type: 'start', conversationId: id });
      if (conversation.turns >= MOST_TURNS) {
        throw new Stopped('conversation_full');
      }
      await this.countQuestion();
      asked = {
        role: 'user',
        content: [
          text(await this.contextOf(question)),
          text(question.message.trim()),
        ],
      };
      added = await this.converse(
        [...history, asked],
        question,
        (event) => {
          if (event.type === 'text') said += event.text;
          if (event.type === 'cards') {
            for (const card of event.cards) {
              const key = `${card.kind}:${card.id}`;
              const before = cards.get(key);
              // The percentages stay on a card that is looked up again.
              cards.set(key, { ...before, ...card } as Card);
            }
          }
          emit(event);
        },
        stop,
      );
    } catch (error) {
      if (left.aborted) {
        if (asked && said.trim()) {
          added = [asked, { role: 'assistant', content: [text(said.trim())] }];
        }
      } else {
        const code = this.codeOf(error);
        emit({ type: 'error', code });
      }
    } finally {
      clearTimeout(timer);
    }

    try {
      await this.keep(conversation, question, added, said, cards);
      if (added && !left.aborted) emit({ type: 'done' });
    } catch (error) {
      this.logger.error(`Could not save conversation ${id}: ${error}`);
      if (added && !left.aborted) emit({ type: 'done' });
    }
  }

  /** Asks the model, looks up what it wants to know, and asks again. */
  private async converse(
    messages: Message[],
    { language, userId }: Question,
    emit: (event: AssistantEvent) => void,
    signal: AbortSignal,
  ): Promise<Message[]> {
    const start = messages.length - 1;
    const system = instructions(await this.knowledge.vocabulary());
    const model = this.config.get('ASSISTANT_MODEL') || USUAL_MODEL;
    const { betas, ...fallback } = fallbackOf(model);
    let spoken = false;

    for (let round = 1; round <= MOST_ROUNDS; round += 1) {
      const stream = this.anthropic().beta.messages.stream(
        {
          model,
          max_tokens: 16_000,
          // The second one is for `block_binding` below.
          betas: [...betas, 'thinking-binding-controls-2026-08-01'],
          ...fallback,
          output_config: {
            effort: (this.config.get('ASSISTANT_EFFORT') as Effort) || 'medium',
          },
          thinking: {
            type: 'adaptive',
            // The instructions change with a release or a new country in the
            // catalog. Conversations from before go on without old thoughts
            // instead of failing.
            block_binding: { prefix_mismatch_behavior: 'drop_block' },
          },
          system: [
            {
              type: 'text',
              text: system,
              cache_control: { type: 'ephemeral' },
            },
          ],
          tools: TOOL_DEFINITIONS,
          // In the last round it has to answer with what it has.
          ...(round === MOST_ROUNDS && { tool_choice: { type: 'none' } }),
          cache_control: { type: 'ephemeral' },
          messages,
        },
        { signal },
      );
      let first = true;
      stream.on('text', (delta) => {
        // Words before and after a look into the catalog are two paragraphs.
        emit({ type: 'text', text: first && spoken ? `\n\n${delta}` : delta });
        first = false;
        spoken = true;
      });
      const message = await stream.finalMessage();
      await this.countTokens(message.usage);

      if (message.stop_reason === 'refusal') throw new Stopped('refused');
      const calls = message.content.filter(
        (block): block is Anthropic.Beta.BetaToolUseBlock =>
          block.type === 'tool_use',
      );
      messages.push({ role: 'assistant', content: message.content });

      if (message.stop_reason !== 'tool_use' || !calls.length) {
        // A call that was cut off is never run, and never kept without a result.
        if (calls.length || !spoken) throw new Stopped('unavailable');
        return messages.slice(start);
      }

      for (const name of new Set(calls.map((call) => call.name))) {
        emit({ type: 'looking', tool: name });
      }
      const results = await Promise.all(
        calls.map((call) => this.lookUp(call, { language, userId }, emit)),
      );
      messages.push({ role: 'user', content: results });
    }
    throw new Stopped('unavailable');
  }

  private async lookUp(
    call: Anthropic.Beta.BetaToolUseBlock,
    who: { language: Language; userId?: string },
    emit: (event: AssistantEvent) => void,
  ): Promise<Anthropic.Beta.BetaToolResultBlockParam> {
    const reply = (content: string, is_error = false) => ({
      type: 'tool_result' as const,
      tool_use_id: call.id,
      content,
      ...(is_error && { is_error }),
    });
    try {
      const { result, cards } = await this.knowledge.use(
        call.name,
        call.input,
        who,
      );
      // The browser has the cards before the text that points to them.
      if (cards?.length) emit({ type: 'cards', cards });
      return reply(JSON.stringify(result));
    } catch (error) {
      if (error instanceof ToolError) return reply(error.message, true);
      this.logger.error(`Tool ${call.name} failed: ${error}`);
      return reply('This could not be looked up right now.', true);
    }
  }

  private async contextOf(question: Question): Promise<string> {
    return pageContext({
      today: today().toISOString().slice(0, 10),
      site_language: question.language,
      // Left to itself the model answers Uzbek Cyrillic in Latin now and then.
      visitor_writes_in: /[ўқғҳ]/i.test(question.message)
        ? 'Uzbek, Cyrillic alphabet: answer in the same alphabet'
        : undefined,
      page: question.page,
      signed_in: Boolean(question.userId),
      quick_form:
        (question.answers &&
          (await this.knowledge.describeAnswers(question.answers))) ||
        undefined,
    });
  }

  private async keep(
    conversation: Awaited<ReturnType<AssistantService['open']>>,
    question: Question,
    added: Message[] | null,
    said: string,
    cards: Map<string, Card>,
  ) {
    const { id } = conversation;
    if (!added) {
      // Free again, so that the visitor can repeat the question.
      await this.prisma.assistantConversation.updateMany({
        where: { id },
        data: { busyUntil: null },
      });
      return;
    }
    const answer = said.trim();
    const transcript: TranscriptEntry[] = [
      ...(conversation.transcript as unknown as TranscriptEntry[]),
      { role: 'user', text: question.message.trim() },
      { role: 'assistant', text: answer, cards: [...cards.values()] },
    ];
    // updateMany: the visitor may have deleted the conversation meanwhile.
    await this.prisma.assistantConversation.updateMany({
      where: { id },
      data: {
        messages: [
          ...(conversation.messages as unknown as Message[]),
          ...added,
        ] as unknown as Prisma.InputJsonValue,
        transcript: transcript as unknown as Prisma.InputJsonValue,
        turns: { increment: 1 },
        busyUntil: null,
      },
    });
  }

  /** A limit for the whole site, so that nobody can run up a bill. */
  private async countQuestion() {
    const day = today();
    const { questions } = await this.prisma.assistantDay.upsert({
      where: { day },
      create: { day, questions: 1 },
      update: { questions: { increment: 1 } },
    });
    const limit = Number(this.config.get('ASSISTANT_DAILY_QUESTIONS')) || 500;
    if (questions > limit) {
      if (questions === limit + 1) {
        this.logger.warn(`The daily limit of ${limit} questions is reached`);
      }
      throw new Stopped('too_many');
    }
  }

  private async countTokens(usage: Anthropic.Beta.BetaUsage) {
    const used = {
      inputTokens: usage.input_tokens,
      cacheReadTokens: usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
      outputTokens: usage.output_tokens,
    };
    const day = today();
    try {
      await this.prisma.assistantDay.upsert({
        where: { day },
        create: { day, ...used },
        update: {
          inputTokens: { increment: used.inputTokens },
          cacheReadTokens: { increment: used.cacheReadTokens },
          cacheWriteTokens: { increment: used.cacheWriteTokens },
          outputTokens: { increment: used.outputTokens },
        },
      });
    } catch (error) {
      this.logger.error(`Could not count tokens: ${error}`);
    }
  }

  private codeOf(error: unknown): ErrorCode {
    if (error instanceof Stopped) return error.code;
    if (error instanceof Anthropic.RateLimitError) {
      this.logger.warn('The Claude API is limiting our requests');
      return 'too_many';
    }
    if (error instanceof Anthropic.AuthenticationError) {
      this.logger.error('The Claude API refuses our key: ANTHROPIC_API_KEY');
    } else if (error instanceof Anthropic.APIError) {
      this.logger.error(`Claude API ${error.status}: ${error.message}`);
    } else {
      this.logger.error(`The assistant failed: ${error}`);
    }
    return 'unavailable';
  }

  private anthropic(): Anthropic {
    return (this.client ??= new Anthropic({ timeout: 60_000, maxRetries: 2 }));
  }

  private busyUntil = () => new Date(Date.now() + LONGEST_ANSWER_MS + 30_000);

  @Cron('45 22 * * *') // 03:45 in Tashkent
  async cleanUp(now = new Date()) {
    try {
      const { count } = await this.prisma.assistantConversation.deleteMany({
        where: { updatedAt: { lt: new Date(now.getTime() - KEPT_DAYS * DAY) } },
      });
      if (count) this.logger.log(`Deleted ${count} old conversations`);
    } catch (error) {
      this.logger.error(`Could not delete old conversations: ${error}`);
    }
  }
}
