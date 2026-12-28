import { AssistantService, MOST_TURNS } from './assistant.service';
import { answerLanguage } from './prompt';
import { costOf } from './costs';
import { ToolError } from './knowledge.service';
import type { AssistantEvent, Card } from './types';

const usage = {
  input_tokens: 10,
  output_tokens: 5,
  cache_read_input_tokens: 100,
  cache_creation_input_tokens: null,
};
const say = (text: string) => ({ type: 'text', text });
const call = (id: string, name: string, input: object = {}) => ({
  type: 'tool_use',
  id,
  name,
  input,
});
const reply = (content: any[], stop_reason = 'end_turn') => ({
  content,
  stop_reason,
  usage,
});

const card = { kind: 'university', id: 'u1', name: 'Alpha' } as Card;

/** A service whose Claude gives the prepared replies one after another. */
function setUp(
  replies: any[],
  {
    env = {},
    questions = 1,
    use = async (): Promise<any> => ({ result: {} }),
  } = {},
) {
  const requests: any[] = [];
  const prisma = {
    assistantConversation: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    assistantDay: { upsert: jest.fn().mockResolvedValue({ questions }) },
    assistantQuestion: { create: jest.fn(), updateMany: jest.fn() },
  };
  const knowledge = {
    vocabulary: async () => ({ countries: ['Turkey'], fields: ['law'] }),
    describeAnswers: async () => null,
    use: jest.fn(use),
  };
  const service = new AssistantService(
    prisma as any,
    knowledge as any,
    { get: (key: string) => env[key] } as any,
  );
  (service as any).logger = { error: jest.fn(), warn: jest.fn() };
  (service as any).client = {
    beta: {
      messages: {
        stream: (request: any) => {
          // As it is at this moment: the list goes on growing.
          requests.push({ ...request, messages: [...request.messages] });
          const next = replies.shift();
          let onText: (text: string) => void = () => {};
          return {
            on: (_: string, listener: typeof onText) => (onText = listener),
            finalMessage: async () => {
              if (next instanceof Error) throw next;
              for (const block of next.content) {
                if (block.type === 'text') onText(block.text);
              }
              return next;
            },
          };
        },
      },
    },
  };
  const events: AssistantEvent[] = [];
  const ask = (over: object = {}, left = new AbortController().signal) =>
    service.answer(
      { id: 'c', messages: [], transcript: [], turns: 0, ...over } as any,
      { message: ' What do you suggest? ', language: 'en' } as any,
      (event) => events.push(event),
      left,
    );
  const saved = () =>
    prisma.assistantConversation.updateMany.mock.calls.at(-1)[0].data;
  const logged = () =>
    prisma.assistantQuestion.create.mock.calls.at(-1)[0].data;
  return { service, prisma, knowledge, requests, events, ask, saved, logged };
}

describe('the assistant', () => {
  it('looks things up, answers and keeps the conversation', async () => {
    const t = setUp(
      [
        reply(
          [
            { type: 'thinking', thinking: '', signature: 's' },
            say('One moment.'),
            call('1', 'search_universities'),
            call('2', 'get_country'),
          ],
          'tool_use',
        ),
        reply([say('Here:\n[[university:u1]]')]),
      ],
      { use: async () => ({ result: { a: 1 }, cards: [card] }) },
    );
    await t.ask();

    expect(t.events.map((event) => event.type)).toEqual([
      'start',
      'text',
      'looking',
      'looking',
      'cards',
      'cards',
      'text',
      'done',
    ]);
    // Both results go back in one message, and the thinking comes along.
    const [question, thought, results] = t.requests[1].messages;
    expect(question.content[1].text).toBe('What do you suggest?');
    expect(thought.content[0].signature).toBe('s');
    expect(results.content.map((r: any) => r.tool_use_id)).toEqual([
      '1',
      '2',
      undefined,
    ]);
    // The results are in English, so the language is said once more.
    expect(results.content[2].text).toMatch(/whole answer in English/);

    const { messages, transcript } = t.saved();
    expect(messages).toHaveLength(4);
    expect(transcript[1]).toEqual({
      role: 'assistant',
      text: 'One moment.\n\nHere:\n[[university:u1]]',
      cards: [card],
    });
  });

  it('only adds to what the model has seen before', async () => {
    const before = [
      { role: 'user', content: [say('a')] },
      { role: 'assistant', content: [say('b')] },
    ];
    const t = setUp([reply([say('c')])]);
    await t.ask({ messages: before, turns: 1 });
    expect(t.requests[0].messages.slice(0, 2)).toEqual(before);
    expect(t.saved().messages.slice(0, 2)).toEqual(before);
  });

  it('tells the model about a mistake in a call instead of failing', async () => {
    const t = setUp(
      [reply([call('1', 'get_country')], 'tool_use'), reply([say('ok')])],
      {
        use: async () => {
          throw new ToolError('No such country');
        },
      },
    );
    await t.ask();
    expect(t.requests[1].messages[2].content[0]).toMatchObject({
      is_error: true,
      content: 'No such country',
    });
    expect(t.events.at(-1)).toEqual({ type: 'done' });
  });

  it.each([
    ['refused', reply([say('I')], 'refusal')],
    ['unavailable', new Error('network')],
    // Cut off in the middle of a call: it must not run.
    ['unavailable', reply([call('1', 'get_country')], 'max_tokens')],
  ])('keeps nothing of a failed answer: %s', async (code, answer) => {
    const t = setUp([answer]);
    await t.ask();
    expect(t.events.at(-1)).toEqual({ type: 'error', code });
    expect(t.saved()).toEqual({ busyUntil: null });
    expect(t.knowledge.use).not.toHaveBeenCalled();
  });

  it('stops looking things up at some point', async () => {
    const t = setUp(
      Array.from({ length: 20 }, (_, i) =>
        reply([call(`${i}`, 'get_country')], 'tool_use'),
      ),
    );
    await t.ask();
    expect(t.requests).toHaveLength(8);
    expect(t.requests[7].tool_choice).toEqual({ type: 'none' });
    expect(t.events.at(-1)).toEqual({ type: 'error', code: 'unavailable' });
  });

  it('has a limit for the day and for a conversation', async () => {
    const day = setUp([], {
      env: { ASSISTANT_DAILY_QUESTIONS: '3' },
      questions: 4,
    });
    await day.ask();
    expect(day.events.at(-1)).toEqual({ type: 'error', code: 'too_many' });

    const long = setUp([]);
    await long.ask({ turns: MOST_TURNS });
    expect(long.events.at(-1)).toEqual({
      type: 'error',
      code: 'conversation_full',
    });
    expect([...day.requests, ...long.requests]).toEqual([]);
  });

  it('keeps an answer the visitor stopped as far as it got', async () => {
    const left = new AbortController();
    const cut = {
      ...reply([say('Turkey is')]),
    };
    const t = setUp([cut]);
    t.events.push = ((event: AssistantEvent) => {
      if (event.type === 'text') {
        left.abort();
        throw new Error('aborted');
      }
      return 0;
    }) as any;
    await t.ask({}, left.signal);
    expect(t.saved().messages[1]).toEqual({
      role: 'assistant',
      content: [say('Turkey is')],
    });
  });

  it('answers Uzbek in the alphabet it was asked in', async () => {
    const { requests, service } = setUp([
      reply([say('ok')]),
      reply([say('ok')]),
    ]);
    const ask = (message: string) =>
      service.answer(
        { id: 'c', messages: [], transcript: [], turns: 0 } as any,
        { message, language: 'uz' } as any,
        () => {},
        new AbortController().signal,
      );
    await ask('Архитектура ўқимоқчиман');
    await ask('Хочу изучать дизайн');
    const [uzbek, russian] = requests.map(({ messages }) =>
      JSON.stringify(messages),
    );
    expect(uzbek).toContain('Cyrillic alphabet');
    expect(russian).toContain('Russian');
  });

  it.each([
    [
      'Vistula universiteti haqida qisqacha aytib bering',
      'uz',
      /^Uzbek, Latin/,
    ],
    ['Vistula universiteti haqida aytib bering', 'ru', /^Uzbek, Latin/],
    ['Vistula University', 'uz', /^Uzbek, Latin/],
    ['Tell me about Vistula University', 'uz', /^English/],
    ['Tell me about Vistula University', 'en', /^English$/],
    ['Польша ҳақида', 'ru', /^Uzbek, Cyrillic/],
    ['Расскажите про Польшу', 'uz', /Russian/],
    ['IELTS', 'ru', /^Russian/],
  ] as const)('answers %p on the %s site in the right language', (...row) => {
    expect(answerLanguage(row[0], row[1])).toMatch(row[2]);
  });

  it('runs on Haiku, without the fallback Haiku does not have', async () => {
    const usual = setUp([reply([say('ok')])]);
    await usual.ask();
    expect(usual.requests[0].model).toBe('claude-haiku-5-5');
    expect(usual.requests[0]).not.toHaveProperty('fallbacks');
    expect(usual.requests[0].betas).toHaveLength(1);

    const other = setUp([reply([say('ok')])], {
      env: { ASSISTANT_MODEL: 'claude-sonnet-5-6' },
    });
    await other.ask();
    expect(other.requests[0].fallbacks).toBe('default');
    expect(other.requests[0].betas).toHaveLength(2);
  });

  it('is on only with a key, and can be switched off', () => {
    const on = (env: object) => setUp([], { env }).service.enabled;
    expect(on({})).toBe(false);
    expect(on({ ANTHROPIC_API_KEY: '' })).toBe(false);
    expect(on({ ANTHROPIC_API_KEY: 'k' })).toBe(true);
    expect(on({ ANTHROPIC_API_KEY: 'k', ASSISTANT_ENABLED: 'false' })).toBe(
      false,
    );
  });
});

describe('the log of questions', () => {
  it('counts what an answer took and showed', async () => {
    const t = setUp(
      [
        reply(
          [call('1', 'search_universities'), call('2', 'get_country')],
          'tool_use',
        ),
        reply([
          say('Here:\n[[university:u1]]\n[[university:made-up]]'),
          say('[[consultation]]'),
        ]),
      ],
      {
        use: jest
          .fn()
          .mockResolvedValueOnce({ result: {}, cards: [card] })
          .mockRejectedValueOnce(new ToolError('No such country')),
      },
    );
    await t.ask({ turns: 2 });
    expect(t.logged()).toMatchObject({
      conversationId: 'c',
      text: 'What do you suggest?',
      turn: 3,
      language: 'en',
      signedIn: false,
      outcome: 'answered',
      model: 'claude-haiku-5-5',
      rounds: 2,
      tools: ['search_universities', 'get_country'],
      toolErrors: 1,
      // Only what the visitor saw, and nothing that was made up.
      cards: ['university:u1'],
      offeredCall: true,
      inputTokens: 20,
      cacheReadTokens: 200,
      outputTokens: 10,
    });
    // 20 × 0.1 + 200 × 0.01 + 10 × 0.5 dollars for a million
    expect(t.logged().costUsd).toBeCloseTo(9e-6, 10);
    expect(t.logged().firstWordMs).toBeGreaterThanOrEqual(0);
  });

  it.each([
    [reply([say('I')], 'refusal'), 'refused', /refused/],
    [new Error('network'), 'unavailable', /network/],
    [reply([], 'max_tokens'), 'unavailable', /max_tokens/],
  ])('says why there was no answer', async (answer, outcome, detail) => {
    const t = setUp([answer]);
    await t.ask();
    expect(t.logged()).toMatchObject({
      outcome,
      detail: expect.stringMatching(detail),
      text: 'What do you suggest?',
    });
  });

  it('knows the daily limit and an answer the visitor stopped', async () => {
    const full = setUp([], { questions: 501 });
    await full.ask();
    expect(full.logged()).toMatchObject({ outcome: 'too_many', rounds: 0 });

    const left = new AbortController();
    left.abort();
    const t = setUp([new Error('aborted')]);
    await t.ask({}, left.signal);
    expect(t.logged().outcome).toBe('stopped');
  });

  it('keeps no words of a conversation that is gone', async () => {
    const t = setUp([reply([say('ok')])]);
    t.prisma.assistantConversation.updateMany.mockResolvedValue({ count: 0 });
    await t.ask();
    expect(t.logged()).toMatchObject({ outcome: 'answered', text: null });

    (t.prisma.assistantConversation as any).deleteMany = jest.fn();
    await t.service.forget('c');
    expect(t.prisma.assistantQuestion.updateMany).toHaveBeenCalledWith({
      where: { conversationId: 'c' },
      data: { text: null },
    });
  });

  it('answers also when the log cannot be written', async () => {
    const t = setUp([reply([say('ok')])]);
    t.prisma.assistantQuestion.create.mockRejectedValue(new Error('full'));
    await t.ask();
    expect(t.events.at(-1)).toEqual({ type: 'done' });
  });
});

describe('the cost of a request', () => {
  const tokens = {
    inputTokens: 1000,
    cacheReadTokens: 10_000,
    cacheWriteTokens: 2000,
    outputTokens: 400,
  };
  it('follows the price list of the model', () => {
    expect(costOf('claude-haiku-5-5', tokens)).toBeCloseTo(0.00065, 8);
    expect(costOf('claude-opus-5-6', tokens)).toBeCloseTo(0.024, 8);
    expect(costOf('another-model', tokens)).toBeNull();
  });
  it('is five times as high for a long prompt on Haiku', () => {
    const long = { ...tokens, cacheReadTokens: 100_000 };
    expect(costOf('claude-haiku-5-5', long)).toBeCloseTo(0.00775, 8);
  });
});
