/**
 * How close two fields of study are, for students who would also be at home in
 * a neighbouring one. Faculties are named by their slug; a pair that is not
 * listed has nothing in common.
 */
const NEIGHBOURS: [string, string, number][] = [
  ['business-management', 'economics-finance', 0.7],
  ['business-management', 'hospitality-tourism', 0.5],
  ['business-management', 'media-communication', 0.4],
  ['business-management', 'aviation-transport', 0.3],
  ['economics-finance', 'mathematics-statistics', 0.5],
  ['economics-finance', 'social-sciences', 0.4],
  ['computer-science-it', 'mathematics-statistics', 0.6],
  ['computer-science-it', 'engineering-technology', 0.6],
  ['engineering-technology', 'architecture-design', 0.4],
  ['engineering-technology', 'natural-sciences', 0.4],
  ['engineering-technology', 'mathematics-statistics', 0.4],
  ['engineering-technology', 'aviation-transport', 0.5],
  ['natural-sciences', 'medicine-health', 0.6],
  ['natural-sciences', 'agriculture-environment', 0.6],
  ['natural-sciences', 'mathematics-statistics', 0.5],
  ['medicine-health', 'agriculture-environment', 0.3],
  ['arts-humanities', 'media-communication', 0.5],
  ['arts-humanities', 'education', 0.5],
  ['arts-humanities', 'social-sciences', 0.5],
  ['arts-humanities', 'architecture-design', 0.4],
  ['social-sciences', 'law-political-science', 0.6],
  ['social-sciences', 'education', 0.5],
  ['social-sciences', 'media-communication', 0.4],
];

const CLOSENESS = new Map(
  NEIGHBOURS.flatMap(([a, b, value]) => [
    [`${a} ${b}`, value] as const,
    [`${b} ${a}`, value] as const,
  ]),
);

export const closeness = (a: string, b: string): number =>
  a === b ? 1 : (CLOSENESS.get(`${a} ${b}`) ?? 0);

/**
 * One program in six has no faculty yet. Its title says enough to place it; the
 * first rule that fits decides, so the narrow ones come first.
 */
const TITLE_RULES: [RegExp, string][] = [
  [/hotel|hospitality|touris|culinary|event manage/i, 'hospitality-tourism'],
  [
    /aviation|aerospace|pilot|logistic|transport|maritime|supply chain/i,
    'aviation-transport',
  ],
  [
    /architect|interior|urban plan|fashion|graphic design|product design/i,
    'architecture-design',
  ],
  [
    /comput|software|cyber|informati(cs|on (tech|syst))|data sc|data an|artificial|machine learning|\bIT\b|robotic|game/i,
    'computer-science-it',
  ],
  [
    /medic|nurs|pharma|dentist|dental|health|physiother|biomedic|veterin|surgery|midwif/i,
    'medicine-health',
  ],
  [
    /\blaw\b|legal|politic|international relation|diplomac|criminolog/i,
    'law-political-science',
  ],
  [
    /journalis|media|communicat|film|advertis|public relation/i,
    'media-communication',
  ],
  [/financ|econom|account|banking|audit/i, 'economics-finance'],
  [
    /business|manage|marketing|entrepreneur|human resource|\bMBA\b|commerce/i,
    'business-management',
  ],
  [/math|statistic|actuar/i, 'mathematics-statistics'],
  [
    /engineer|mechanic|electr|civil|construction|energy|automot|technolog/i,
    'engineering-technology',
  ],
  [/educat|teach|pedagog/i, 'education'],
  [
    /agricult|environment|ecolog|food sc|forest|sustainab/i,
    'agriculture-environment',
  ],
  [/biolog|chemi|physic|geolog|biotech|neurosc|genetic/i, 'natural-sciences'],
  [/psycholog|sociolog|social|anthropolog|geograph/i, 'social-sciences'],
  [
    /\bart|music|histor|philosoph|literature|language|linguist|theat|translation|philolog|english/i,
    'arts-humanities',
  ],
];

export const fieldFromTitle = (title: string): string | null =>
  TITLE_RULES.find(([pattern]) => pattern.test(title))?.[1] ?? null;
