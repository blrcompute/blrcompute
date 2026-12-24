import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

export const programmeIdSchema = z.enum([
  'formal-reasoning',
  'efficient-intelligence',
  'scientific-computing',
]);

const articles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/articles' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    author: z.string(),
    pubDate: z.coerce.date(),
    displayDate: z.string().optional(),
    updatedDate: z.coerce.date().optional(),
    subject: z.string().optional(),
    memoNumber: z.string().optional(),
    programme: programmeIdSchema.optional(),
    secondaryProgrammes: z.array(programmeIdSchema).optional(),
    featured: z.boolean().default(false),
    featuredRank: z.number().int().positive().optional(),
    featuredCategory: z.string().optional(),
    featuredSummary: z.string().optional(),
    readingTime: z.string().optional(),
    permalink: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

const gatherings = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/gatherings' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    time: z.string().optional(),
    timezone: z.string().default('IST'),
    speaker: z.string().optional(),
    host: z.string().optional(),
    description: z.string(),
    location: z.string(),
    format: z.enum(['in-person', 'virtual', 'hybrid']).optional(),
    registrationUrl: z.url().optional(),
    recordingUrl: z.url().optional(),
    slidesUrl: z.url().optional(),
    codeUrl: z.url().optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { articles, gatherings };
