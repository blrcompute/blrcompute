import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getCollection } from 'astro:content';
import { getArticleUrl, sortPublishedArticles } from '../lib/content';

export async function GET(context: APIContext) {
  const articles = sortPublishedArticles(await getCollection('articles'));

  return rss({
    title: 'blrcompute — Articles',
    description:
      'Original writing on computation, mathematics, systems engineering, high-performance computing, and independent research from blrcompute.',
    site: context.site ?? 'https://blrcompute.in',
    items: articles.map((article) => ({
      title: article.data.title,
      description: article.data.description,
      pubDate: article.data.pubDate,
      author: article.data.author,
      categories: article.data.subject ? [article.data.subject] : undefined,
      link: getArticleUrl(article),
    })),
    customData: '<language>en-gb</language>',
  });
}
