import { handOver } from './hand-over';
import { mayPrompt, PromptHistory } from './prompt';
import {
  asksForPrivacy,
  isBot,
  readArrival,
  readDevice,
  tashkentDay,
} from './traffic';
import { hashToken, newToken, readToken } from './visitor-token';

const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  android:
    'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  cubot:
    'Mozilla/5.0 (Linux; Android 11; CUBOT_X50) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  galaxyTab:
    'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  yandex:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 YaBrowser/24.6.0.0 Safari/537.36',
  instagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 336.0.0.27.90 (iPhone14,5; iOS 17_5)',
};

describe('the visitor cookie', () => {
  const read = (cookie?: string) => readToken({ headers: { cookie } } as any);

  it('is random and recognised among others', () => {
    const token = newToken();
    expect(token).toHaveLength(43);
    expect(token).not.toBe(newToken());
    expect(read(`a=1; ww_visitor=${token}; b=2`)).toBe(token);
    expect(read(`ww_visitor=${token}`)).toBe(token);
  });

  it('is ignored when somebody made it up', () => {
    expect(read('ww_visitor=admin')).toBeUndefined();
    expect(read(`xww_visitor=${newToken()}`)).toBeUndefined();
    expect(read(undefined)).toBeUndefined();
  });

  it('is never stored itself', () => {
    const token = newToken();
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toContain(token);
  });
});

describe('robots', () => {
  it.each([
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'TelegramBot (like TwitterBot)',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/126.0.0.0 Safari/537.36',
    'curl/8.4.0',
    '',
    undefined,
  ])('%s is one', (userAgent) => expect(isBot(userAgent)).toBe(true));

  it.each(Object.entries(UA))('%s is none', (_name, userAgent) =>
    expect(isBot(userAgent)).toBe(false),
  );
});

describe('devices', () => {
  it.each([
    [UA.iphone, false, 'mobile', 'Safari', 'iOS'],
    [UA.android, true, 'mobile', 'Chrome', 'Android'],
    [UA.galaxyTab, true, 'tablet', 'Chrome', 'Android'],
    [UA.mac, false, 'desktop', 'Safari', 'macOS'],
    // An iPad calls itself a Mac.
    [UA.mac, true, 'tablet', 'Safari', 'iOS'],
    [UA.yandex, false, 'desktop', 'Yandex', 'Windows'],
    [UA.instagram, true, 'mobile', 'Instagram', 'iOS'],
  ])('%s', (userAgent, touch, device, browser, os) =>
    expect(readDevice(userAgent, touch)).toEqual({ device, browser, os }),
  );
});

describe('where visitors come from', () => {
  const from = (
    referrer?: string,
    url = 'https://talabalink.uz/uz',
    userAgent = UA.android,
  ) => readArrival({ referrer, url, userAgent, siteHost: 'talabalink.uz' });

  it.each([
    [undefined, 'direct'],
    ['', 'direct'],
    ['not a url', 'direct'],
    ['https://www.google.com/', 'google'],
    ['https://google.co.uz/', 'google'],
    ['https://yandex.uz/search/?text=x', 'yandex'],
    ['https://ya.ru/', 'yandex'],
    ['https://duckduckgo.com/', 'search'],
    ['https://go.mail.ru/search', 'search'],
    ['https://e.mail.ru/inbox', 'email'],
    ['https://mail.google.com/mail', 'email'],
    ['https://gemini.google.com/app', 'ai'],
    ['https://chatgpt.com/', 'ai'],
    ['https://l.instagram.com/?u=x', 'instagram'],
    ['https://lm.facebook.com/', 'facebook'],
    ['https://t.me/worldwide', 'telegram'],
    ['android-app://org.telegram.messenger/', 'telegram'],
    ['https://docs.google.com/document/d/1', 'referral'],
    ['https://edu.uz/links', 'referral'],
    ['https://notgoogle.com/', 'referral'],
    // From one page of the site to another.
    ['https://talabalink.uz/uz/countries', 'direct'],
    ['https://www.talabalink.uz/', 'direct'],
  ])('%s is %s', (referrer, source) =>
    expect(from(referrer).source).toBe(source),
  );

  it('believes the link before the referrer', () => {
    const arrival = from(
      'https://l.instagram.com/',
      'https://talabalink.uz/ru?utm_source=tg&utm_medium=Post&utm_campaign=Fall%202027&token=secret',
    );
    expect(arrival).toEqual({
      source: 'telegram',
      referrerHost: 'l.instagram.com',
      utmSource: 'tg',
      utmMedium: 'post',
      utmCampaign: 'fall 2027',
      landingPath: '/ru',
    });
    expect(
      from(undefined, 'https://talabalink.uz/?utm_source=school42').source,
    ).toBe('campaign');
  });

  it('knows an advertisement by its click id', () => {
    expect(
      from('https://www.google.com/', 'https://talabalink.uz/?gclid=abc'),
    ).toMatchObject({ source: 'google', utmMedium: 'cpc' });
    expect(from(undefined, '/uz?yclid=1')).toMatchObject({
      source: 'yandex',
      utmMedium: 'cpc',
    });
  });

  it('knows an app that names no page before', () => {
    expect(from(undefined, undefined, UA.instagram).source).toBe('instagram');
  });

  it('hears the wish for privacy', () => {
    expect(asksForPrivacy({ 'sec-gpc': '1' })).toBe(true);
    expect(asksForPrivacy({ dnt: '1' })).toBe(true);
    expect(asksForPrivacy({ dnt: '0' })).toBe(false);
  });

  it('counts days as Tashkent does', () => {
    expect(
      tashkentDay(new Date('2026-12-16T18:59:00Z')).toISOString().slice(0, 10),
    ).toBe('2026-12-16');
    expect(
      tashkentDay(new Date('2026-12-16T19:00:00Z')).toISOString().slice(0, 10),
    ).toBe('2026-12-17');
  });
});

describe('opening the form by itself', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const ago = (days: number) =>
    new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const may = (history: Partial<PromptHistory>) =>
    mayPrompt(
      {
        quizShownAt: null,
        quizCompletedAt: null,
        quizDismissedAt: null,
        quizDismissals: 0,
        ...history,
      },
      now,
    );

  it('happens on the first visit', () => expect(may({})).toBe(true));

  it('never happens after it was filled in', () =>
    expect(may({ quizShownAt: ago(90), quizCompletedAt: ago(90) })).toBe(
      false,
    ));

  it('waits a week, then a month, then for ever', () => {
    const put = (times: number, days: number) =>
      may({
        quizShownAt: ago(days + 0.01),
        quizDismissedAt: ago(days),
        quizDismissals: times,
      });
    expect(put(1, 6)).toBe(false);
    expect(put(1, 7)).toBe(true);
    expect(put(2, 29)).toBe(false);
    expect(put(2, 30)).toBe(true);
    expect(put(3, 365)).toBe(false);
  });

  it('takes a closed page for a no', () => {
    expect(may({ quizShownAt: ago(0.1) })).toBe(false);
    expect(may({ quizShownAt: ago(8) })).toBe(true);
    // Put off once, shown again a week later, and the page closed.
    const again = {
      quizDismissals: 1,
      quizDismissedAt: ago(40),
    };
    expect(may({ ...again, quizShownAt: ago(10) })).toBe(false);
    expect(may({ ...again, quizShownAt: ago(31) })).toBe(true);
  });
});

describe('handing answers over to an account', () => {
  const done = new Date();
  const saved = (answers: object, completedAt: Date | null = done) => ({
    answers,
    completedAt,
  });

  it('gives them to an account that has none', () => {
    expect(handOver(saved({ level: 'MASTER' }), null)).toBe('move');
    expect(handOver(saved({ level: 'MASTER' }), saved({}))).toBe('move');
    expect(handOver(saved({ level: 'MASTER' }, null), null)).toBe('move');
  });

  it('asks only when both are finished and differ', () => {
    const device = saved({ level: 'MASTER' });
    expect(handOver(device, saved({ level: 'BACHELOR' }))).toBe('ask');
    expect(handOver(device, saved({ level: 'MASTER' }))).toBe('drop');
    expect(handOver(device, saved({ level: 'BACHELOR' }, null))).toBe('merge');
    expect(
      handOver(saved({ level: 'MASTER' }, null), saved({ level: 'PHD' })),
    ).toBe('drop');
    expect(handOver(saved({}), saved({ level: 'PHD' }))).toBe('drop');
  });
});
