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
  'sun',
  'moon',
]);

const legalSectionSchema = z.object({
  heading: z.string(),
  paragraphs: z.array(z.string()).min(1),
});

const faqItemSchema = z.object({
  question: z.string(),
  answer: z.string(),
});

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
    isAppStoreProduct: z.boolean().default(false),
    useScreenshotCarousel: z.boolean().default(false),
    applicationCategory: z.string().optional(),
    operatingSystem: z.string().optional(),
    schemaOffers: z
      .array(
        z.object({
          name: z.string(),
          price: z.string(),
          url: z.string().url().optional(),
        })
      )
      .optional(),
    heroImage: z.string(),
    heroAlt: z.string(),
    appIcon: z.string().optional(),
    gallery: z
      .array(
        z.object({
          src: z.string(),
          src360: z.string().optional(),
          alt: z.string(),
          caption: z.string(),
          width: z.number().int().positive().optional(),
          height: z.number().int().positive().optional(),
        })
      )
      .optional(),
    previewType: z.enum(['sonoprep', 'familysplit', 'ironspot', 'local-ai']),
    summary: z.string(),
    releaseNote: z.string().optional(),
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
    liveUrl: z.string().url().optional(),
    liveLabel: z.string().optional(),
    webUrl: z.string().url().optional(),
    webLabel: z.string().optional(),
    storeTiers: z
      .array(
        z.object({
          tier: z.string(),
          name: z.string(),
          price: z.string(),
          description: z.string(),
          url: z.string().url(),
          ctaLabel: z.string(),
          featured: z.boolean().default(false),
        })
      )
      .optional(),
    comparison: z
      .object({
        heading: z.string(),
        subheading: z.string(),
        columns: z.array(z.string()).min(2),
        rows: z.array(
          z.object({
            feature: z.string(),
            values: z.array(z.string()).min(2),
          })
        ),
      })
      .optional(),
    compareGuides: z
      .array(
        z.object({
          title: z.string(),
          description: z.string(),
          href: z.string().url(),
          badge: z.string().optional(),
        })
      )
      .optional(),
    legal: z.object({
      effectiveDate: z.string(),
      bundleOrId: z.string(),
      dataSummary: z.string(),
      privacySections: z.array(legalSectionSchema).min(1),
      termsSections: z.array(legalSectionSchema).min(1),
      supportIntro: z.string(),
      supportEmail: z.string().email(),
      responseSla: z.string(),
      faqs: z.array(faqItemSchema).min(1),
    }),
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
