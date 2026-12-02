import { defineCollection, z } from 'astro:content';
import { file } from 'astro/loaders';

const iconNameSchema = z.enum([
  'bot',
  'server',
  'cloud',
  'headphones',
  'life-buoy',
  'shield-check',
  'zap',
  'arrow-right',
  'map-pin',
  'shield',
  'trending-up',
  'check',
  'send',
  'menu',
  'x',
]);

const services = defineCollection({
  loader: file('src/data/services.json'),
  schema: z.object({
    id: z.string(),
    order: z.number().int().positive(),
    icon: iconNameSchema,
    title: z.string(),
    description: z.string(),
    tags: z.array(z.string()).min(1),
  }),
});

const pricing = defineCollection({
  loader: file('src/data/pricing.json'),
  schema: z.object({
    id: z.string(),
    order: z.number().int().positive(),
    tierLabel: z.string(),
    name: z.string(),
    description: z.string(),
    priceAmount: z.string(),
    pricePeriod: z.string().optional(),
    priceNote: z.string(),
    featured: z.boolean().default(false),
    badge: z.string().optional(),
    features: z.array(
      z.object({
        text: z.string(),
        emphasis: z.boolean().default(false),
      })
    ),
    ctaLabel: z.string(),
    ctaStyle: z.enum(['primary', 'ghost']),
  }),
});

const hourlyRates = defineCollection({
  loader: file('src/data/hourly.json'),
  schema: z.object({
    id: z.string(),
    order: z.number().int().positive(),
    rate: z.string(),
    label: z.string(),
    note: z.string(),
  }),
});

export const collections = {
  services,
  pricing,
  hourlyRates,
};
