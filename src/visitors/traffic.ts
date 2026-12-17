/**
 * Where a visitor comes from and what they use, reduced to a few names that can
 * be counted. Nothing here tells one person from another.
 */

/** "CUBOT" is a phone, not a robot. */
const BOTS =
  /(?<!cu)bot\b|(?<!cu)bot[\/\-_;]|crawl|spider|slurp|mediapartners|externalhit|preview|headless|lighthouse|pagespeed|pingdom|uptime|monitor|scanner|curl|wget|python|java\/|okhttp|axios|node-fetch|undici|go-http|postman|phantom|selenium|puppeteer|playwright|^whatsapp/i;

export const isBot = (userAgent: string | undefined) =>
  !userAgent || userAgent.length < 20 || BOTS.test(userAgent);

/** The browser asks not to be tracked. Answers are still kept for its owner. */
export const asksForPrivacy = (
  headers: Record<string, string | string[] | undefined>,
) => headers['sec-gpc'] === '1' || headers['dnt'] === '1';

export interface DeviceInfo {
  device: 'mobile' | 'tablet' | 'desktop';
  browser: string;
  os: string;
}

// The first that fits. Every browser calls itself Safari, most also Chrome.
const BROWSERS: [RegExp, string][] = [
  [/Instagram/, 'Instagram'],
  [/FBAN|FBAV|FB_IAB/, 'Facebook'],
  [/Telegram/i, 'Telegram'],
  [/musical_ly|BytedanceWebview|TikTok/i, 'TikTok'],
  [/YaBrowser|YaApp|YaSearch/, 'Yandex'],
  [/SamsungBrowser/, 'Samsung'],
  [/OPR\/|Opera|OPiOS/, 'Opera'],
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/UCBrowser/, 'UC'],
  [/MiuiBrowser/, 'Mi'],
  [/Firefox|FxiOS/, 'Firefox'],
  [/Chrome|CriOS/, 'Chrome'],
  [/Safari/, 'Safari'],
];

const SYSTEMS: [RegExp, string][] = [
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Macintosh|Mac OS X/, 'macOS'],
  [/Linux/, 'Linux'],
];

const first = (rules: [RegExp, string][], text: string) =>
  rules.find(([pattern]) => pattern.test(text))?.[1] ?? 'other';

/** `touch`: the screen takes several fingers, which no Mac does but an iPad posing as one. */
export function readDevice(userAgent: string, touch = false): DeviceInfo {
  const iPad = /iPad/.test(userAgent) || (touch && /Macintosh/.test(userAgent));
  const tablet =
    iPad ||
    /Tablet|SM-T\d|SM-X\d/.test(userAgent) ||
    (/Android/.test(userAgent) && !/Mobile/.test(userAgent));
  return {
    device: tablet
      ? 'tablet'
      : /Mobi|iPhone|iPod|Android/.test(userAgent)
        ? 'mobile'
        : 'desktop',
    browser: first(BROWSERS, userAgent),
    os: iPad ? 'iOS' : first(SYSTEMS, userAgent),
  };
}

export const SOURCES = [
  'direct',
  'google',
  'yandex',
  'search',
  'instagram',
  'facebook',
  'telegram',
  'youtube',
  'tiktok',
  'linkedin',
  'vk',
  'x',
  'whatsapp',
  'ai',
  'email',
  'campaign',
  'referral',
  'hidden',
] as const;
export type Source = (typeof SOURCES)[number];

/** The first that fits: Gemini and Gmail also live on google.com. */
const HOSTS: [RegExp, Source][] = [
  [
    /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|deepseek\.com)$|^(gemini\.google|copilot\.microsoft)\.com$/,
    'ai',
  ],
  [
    /^(bing|duckduckgo|ecosia|[a-z.]*yahoo|baidu|search\.brave|qwant|startpage)\.[a-z.]+$|^go\.mail\.ru$/,
    'search',
  ],
  [/^([a-z]+\.)?mail\.|^outlook\./, 'email'],
  [
    /^google\.[a-z.]+$|googlesyndication|doubleclick|googlequicksearchbox/,
    'google',
  ],
  [/^(yandex|ya)\.[a-z.]+$/, 'yandex'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, 'facebook'],
  [/(^|\.)(t\.me|telegram\.(org|me))$|^org\.telegram/, 'telegram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)vk\.(com|ru)$/, 'vk'],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, 'x'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
];

/** What people write into utm_source. */
const NAMES: Record<string, Source> = {
  ig: 'instagram',
  insta: 'instagram',
  instagram: 'instagram',
  fb: 'facebook',
  facebook: 'facebook',
  meta: 'facebook',
  tg: 'telegram',
  telegram: 'telegram',
  google: 'google',
  googleads: 'google',
  adwords: 'google',
  yandex: 'yandex',
  ya: 'yandex',
  direct: 'yandex', // "Яндекс Директ"
  youtube: 'youtube',
  yt: 'youtube',
  tiktok: 'tiktok',
  tt: 'tiktok',
  linkedin: 'linkedin',
  vk: 'vk',
  twitter: 'x',
  x: 'x',
  whatsapp: 'whatsapp',
  wa: 'whatsapp',
  chatgpt: 'ai',
  'chatgpt.com': 'ai',
  perplexity: 'ai',
  email: 'email',
  newsletter: 'email',
  mail: 'email',
};

/** Parameters ad networks add to a link by themselves. */
const CLICK_IDS: [string, Source][] = [
  ['gclid', 'google'],
  ['gbraid', 'google'],
  ['wbraid', 'google'],
  ['yclid', 'yandex'],
  ['ttclid', 'tiktok'],
];

export interface Arrival {
  source: Source;
  referrerHost: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  landingPath: string | null;
}

const parse = (url: string | undefined, base?: string) => {
  try {
    return url ? new URL(url, base) : null;
  } catch {
    return null;
  }
};

export function readArrival({
  url,
  referrer,
  userAgent = '',
  siteHost,
}: {
  /** The page opened first. */
  url?: string;
  referrer?: string;
  userAgent?: string;
  /** The site's own host: coming from itself says nothing. */
  siteHost?: string;
}): Arrival {
  const page = parse(url, 'https://site.invalid');
  const query = page?.searchParams ?? new URLSearchParams();
  const tag = (name: string) =>
    query.get(name)?.trim().slice(0, 100).toLowerCase() || null;
  const utmSource = tag('utm_source');
  const clicked = CLICK_IDS.find(([name]) => query.has(name))?.[1];

  const from = parse(referrer);
  // Android apps send android-app://org.telegram.messenger/.
  const host = from?.hostname.toLowerCase().replace(/^www\./, '') || null;
  const own = siteHost
    ?.toLowerCase()
    .replace(/^www\./, '')
    .split(':')[0];
  const referrerHost = host && host !== own ? host.slice(0, 200) : null;

  const byHost = referrerHost
    ? (HOSTS.find(([pattern]) => pattern.test(referrerHost))?.[1] ?? 'referral')
    : null;
  const app = first(BROWSERS, userAgent).toLowerCase();
  const byApp = (['instagram', 'facebook', 'telegram', 'tiktok'] as const).find(
    (name) => name === app,
  );
  return {
    source: utmSource
      ? (NAMES[utmSource] ?? 'campaign')
      : (clicked ?? byHost ?? byApp ?? 'direct'),
    referrerHost,
    utmSource,
    utmMedium: tag('utm_medium') ?? (clicked ? 'cpc' : null),
    utmCampaign: tag('utm_campaign'),
    // Without the query: it can hold anything.
    landingPath: page ? page.pathname.slice(0, 300) : null,
  };
}

/** The day in Tashkent (UTC+5 all year), as a date column takes it. */
export const tashkentDay = (at: Date): Date =>
  new Date(
    new Date(at.getTime() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );
