import { defineCollection, z } from 'astro:content';
import { file } from 'astro/loaders';

const iconNameSchema = z.enum([
  'zap',
  'arrow-right',
  'arrow-left',
  'arrow-up-right',
  'map-pin',
  'shield',
  'trending-up',
  'bot',
  'server',
  'cloud',
  'headphones',
  'life-buoy',
  'shield-check',
  'check',
  'send',
  'menu',
  'x',
  'cpu',
  'lock',
  'activity',
  'scale',
  'terminal',
  'layers',
]);

const apps = defineCollection({
  loader: file('src/data/apps.json'),
  schema: z.object({
    id: z.string(),
    slug: z.string(),
    order: z.number().int().positive(),
    name: z.string(),
    tagline: z.string(),
    category: z.string(),
    platform: z.string(),
    status: z.string(),
    featured: z.boolean().default(false),
    previewType: z.enum(['sonoprep', 'fairshare', 'local-ai']),
    summary: z.string(),
    problem: z.string(),
    highlights: z.array(
      z.object({
        title: z.string(),
        detail: z.string(),
      })
    ),
    specs: z.array(
      z.object({
        label: z.string(),
        value: z.string(),
      })
    ),
    tags: z.array(z.string()).min(1),
    ctaLabel: z.string(),
    ctaTopic: z.string(),
  }),
});

const capabilities = defineCollection({
  loader: file('src/data/capabilities.json'),
  schema: z.object({
    id: z.string(),
    order: z.number().int().positive(),
    icon: iconNameSchema,
    title: z.string(),
    description: z.string(),
    tags: z.array(z.string()).min(1),
  }),
});

export const collections = {
  apps,
  capabilities,
};
