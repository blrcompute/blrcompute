import type { CollectionEntry } from 'astro:content';

export type ArticleEntry = CollectionEntry<'articles'>;
export type GatheringEntry = CollectionEntry<'gatherings'>;

const WORDS_PER_MINUTE = 220;

export function getArticleUrl(article: ArticleEntry): string {
  if (article.data.permalink) {
    return article.data.permalink;
  }
  return `/articles/${article.id}`;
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
