import type { CollectionEntry } from 'astro:content';

export type ArticleEntry = CollectionEntry<'articles'>;
export type GatheringEntry = CollectionEntry<'gatherings'>;
export type ProgrammeId =
  | 'formal-reasoning'
  | 'efficient-intelligence'
  | 'scientific-computing';

export interface ResearchProgramme {
  id: ProgrammeId;
  code: string;
  title: string;
  shortTitle: string;
  description: string;
}

export const RESEARCH_PROGRAMMES: ResearchProgramme[] = [
  {
    id: 'formal-reasoning',
    code: 'I',
    title: 'Formal Reasoning & Verification',
    shortTitle: 'Formal Reasoning',
    description:
      'Understanding mathematical reasoning, formal theorem proving, proof repair and machine-verifiable correctness.',
  },
  {
    id: 'efficient-intelligence',
    code: 'II',
    title: 'Efficient Machine Intelligence',
    shortTitle: 'Efficient Intelligence',
    description:
      'Investigating adaptive test-time computation, internal representations, quantization and compute-efficient reasoning.',
  },
  {
    id: 'scientific-computing',
    code: 'III',
    title: 'Scientific Computing',
    shortTitle: 'Scientific Computing',
    description:
      'Exploring AI-generated numerical algorithms, mathematical guarantees, numerical stability and computational physics.',
  },
];

export const PROGRAMME_MAP: Record<ProgrammeId, ResearchProgramme> = Object.fromEntries(
  RESEARCH_PROGRAMMES.map((p) => [p.id, p])
) as Record<ProgrammeId, ResearchProgramme>;

const WORDS_PER_MINUTE = 220;

export function getArticleUrl(article: ArticleEntry): string {
  if (article.data.permalink) {
    return article.data.permalink;
  }
  return `/articles/${article.id}`;
}

export function getPublishedMemos(entries: ArticleEntry[]): ArticleEntry[] {
  return sortPublishedArticles(entries).filter(
    (entry) => entry.data.permalink !== '/manifesto'
  );
}

/**
 * Returns published memos annotated with a stable memo identifier.
 * Explicit frontmatter `memoNumber` wins; otherwise derived chronologically (01, 02, ...).
 */
export function getNumberedMemos(
  entries: ArticleEntry[]
): Array<{ entry: ArticleEntry; memoNumber: string }> {
  const newestFirst = getPublishedMemos(entries);
  const total = newestFirst.length;
  return newestFirst.map((entry, idx) => ({
    entry,
    memoNumber: entry.data.memoNumber ?? String(total - idx).padStart(2, '0'),
  }));
}

export function getSelectedResearch(
  entries: ArticleEntry[]
): Array<{ entry: ArticleEntry; memoNumber: string }> {
  return getNumberedMemos(entries)
    .filter(({ entry }) => entry.data.featured)
    .sort((a, b) => {
      const rankA = a.entry.data.featuredRank ?? Number.MAX_SAFE_INTEGER;
      const rankB = b.entry.data.featuredRank ?? Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) return rankA - rankB;
      return b.entry.data.pubDate.valueOf() - a.entry.data.pubDate.valueOf();
    });
}

export function getProgrammeMemos(
  entries: ArticleEntry[],
  programmeId: ProgrammeId
): Array<{ entry: ArticleEntry; memoNumber: string; isPrimary: boolean }> {
  return getNumberedMemos(entries)
    .filter(
      ({ entry }) =>
        entry.data.programme === programmeId ||
        (entry.data.secondaryProgrammes?.includes(programmeId) ?? false)
    )
    .map(({ entry, memoNumber }) => ({
      entry,
      memoNumber,
      isPrimary: entry.data.programme === programmeId,
    }));
}

export function getProgrammeShortLabel(entry: ArticleEntry): string {
  if (entry.data.programme && PROGRAMME_MAP[entry.data.programme]) {
    return PROGRAMME_MAP[entry.data.programme].shortTitle;
  }
  return entry.data.subject ?? 'Research';
}

export function getProgrammeTitle(entry: ArticleEntry): string {
  if (entry.data.programme && PROGRAMME_MAP[entry.data.programme]) {
    return PROGRAMME_MAP[entry.data.programme].title;
  }
  return entry.data.subject ?? 'Research';
}

export function formatMonthYear(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function estimateReadingTime(article: ArticleEntry): string {
  if (article.data.readingTime) {
    return article.data.readingTime;
  }
  const raw = article.body ?? '';
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]+\$/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_`>~|-]/g, ' ');
  const words = cleaned.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  return `${minutes} min read`;
}

export function formatArticleDate(article: ArticleEntry): string {
  if (article.data.displayDate) {
    return article.data.displayDate;
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(article.data.pubDate);
}

export function formatFullDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatGatheringDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function sortPublishedArticles(entries: ArticleEntry[]): ArticleEntry[] {
  return entries
    .filter((entry) => !entry.data.draft)
    .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export function partitionGatherings(
  entries: GatheringEntry[],
  referenceDate: Date = new Date()
): { upcoming: GatheringEntry[]; past: GatheringEntry[] } {
  const startOfTodayUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate()
  );

  const published = entries.filter((entry) => !entry.data.draft);

  const upcoming = published
    .filter((entry) => entry.data.date.valueOf() >= startOfTodayUtc)
    .sort((a, b) => a.data.date.valueOf() - b.data.date.valueOf());

  const past = published
    .filter((entry) => entry.data.date.valueOf() < startOfTodayUtc)
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());

  return { upcoming, past };
}
