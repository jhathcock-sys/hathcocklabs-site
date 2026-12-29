/** Shared SEO copy, Schema.org helpers, and per-route metadata. */

export const SITE_URL = 'https://hathcocklabs.io';

export const ORGANIZATION_DESCRIPTION =
  'Independent software studio and AI lab in Dover, Delaware, shipping local-first iOS apps, Local AI Homelab Kits, and selective on-premise consulting.';

export const FOUNDER_YOUTUBE = 'https://www.youtube.com/@racktelemetry';
export const FOUNDER_GITHUB = 'https://github.com/jhathcock-sys';
export const FOUNDER_ID = `${SITE_URL}/#james-hathcock`;
export const FOUNDER_URL = `${SITE_URL}/#founder`;

export const ORGANIZATION_SAME_AS = [
  'https://apps.apple.com/us/app/sonoprep-rvt-spi/id6842083353',
  'https://apps.apple.com/us/app/familysplit-bills-chores/id6842083626',
  'https://hathcocklabs.gumroad.com',
  FOUNDER_YOUTUBE,
  FOUNDER_GITHUB,
] as const;

export const IAP_DISCLOSURE = 'Free to download, with optional in-app purchases';
export const IAP_PILL = 'Free · In-App Purchases';

export const PAGE_SEO = {
  home: {
    title: 'Hathcock Labs — Local-First iOS Apps & Private AI Lab',
    description:
      'Hathcock Labs ships local-first iOS apps, Local AI Homelab Kits, and private on-premise AI consulting so records and models stay on your hardware.',
    ogImageAlt: 'Hathcock Labs studio preview for local-first iOS apps and private on-premise AI',
  },
  consulting: {
    title: 'Private AI Consulting — Hathcock Labs, Dover DE',
    description:
      'On-premise local LLM deployment, HIPAA and PCI architecture, Azure and Microsoft 365 hardening, and disaster recovery engineering in Dover, Delaware.',
    ogImageAlt: 'Hathcock Labs private AI and infrastructure consulting preview',
  },
  contact: {
    title: 'Contact Hathcock Labs — Dover, Delaware',
    description:
      'Contact Hathcock Labs about SonoPrep, FamilySplit, IronSpot, Local AI Homelab Kits, or selective consulting in Dover, Delaware.',
    ogImageAlt: 'Hathcock Labs contact preview for product and consulting inquiries',
  },
  privacy: {
    title: 'Privacy Policy — Hathcock Labs',
    description:
      'Website privacy policy for hathcocklabs.io: zero tracking cookies, Cloudflare edge delivery, and direct handling of contact inquiries by Hathcock Labs.',
    ogImageAlt: 'Hathcock Labs website privacy policy preview',
  },
  terms: {
    title: 'Terms of Use — Hathcock Labs',
    description:
      'Website terms of use for hathcocklabs.io, including informational content, intellectual property, and links to Hathcock Labs product-specific terms.',
    ogImageAlt: 'Hathcock Labs website terms of use preview',
  },
  notFound: {
    title: '404 — Page Not Found | Hathcock Labs',
    description:
      'The page you requested is not on hathcocklabs.io. Return to Hathcock Labs for local-first iOS apps, Local AI Homelab Kits, and private consulting.',
    ogImageAlt: 'Hathcock Labs page not found preview',
  },
} as const;

export const APP_SEO = {
  sonoprep: {
    title: 'SonoPrep RVT & SPI — ARDMS Exam Prep App for iOS',
    description:
      'SonoPrep RVT & SPI is ARDMS exam prep for iPhone and iPad, with 421 practice questions, timed mocks, Doppler waveforms, and study data that stays on device.',
    ogImageAlt: 'SonoPrep hero with Train for RVT & SPI, a readiness dashboard phone, and a carotid criteria phone',
    privacyTitle: 'SonoPrep RVT & SPI Privacy — Hathcock Labs',
    privacyDescription:
      'Privacy policy for SonoPrep RVT & SPI by Hathcock Labs: 100% local-first iOS storage, no accounts, and no personal or health data sent off device.',
    termsTitle: 'SonoPrep RVT & SPI Terms — Hathcock Labs',
    termsDescription:
      'Terms of use for SonoPrep RVT & SPI by Hathcock Labs, including educational use, ARDMS trademark notice, App Store license, and liability limits.',
    supportTitle: 'SonoPrep RVT & SPI Support — Hathcock Labs',
    supportDescription:
      'Direct engineering support and FAQ for SonoPrep RVT & SPI by Hathcock Labs, covering Doppler audio, StoreKit restore, and clinical question fixes.',
  },
  familysplit: {
    title: 'FamilySplit: Bills & Chores — Fair Chore & Bill Split App',
    description:
      'FamilySplit: Bills & Chores splits household bills to the cent on iOS and the web, with fair chores, a kid kiosk, and a co-parent ledger.',
    ogImageAlt: 'FamilySplit: Bills & Chores hero with exact-cent expenses and the Today household view',
    privacyTitle: 'FamilySplit Privacy Policy — Hathcock Labs',
    privacyDescription:
      'Privacy policy for FamilySplit: Bills & Chores by Hathcock Labs, covering household records, COPPA-conscious kid profiles, and in-app account deletion.',
    termsTitle: 'FamilySplit Terms of Use — Hathcock Labs',
    termsDescription:
      'Terms of use for FamilySplit: Bills & Chores by Hathcock Labs, covering the App Store license, Household Pass subscriptions, and informal ledger limits.',
    supportTitle: 'FamilySplit Bills & Chores Support — Hathcock Labs',
    supportDescription:
      'Direct engineering support and FAQ for FamilySplit: Bills & Chores by Hathcock Labs, covering Household Pass restore, kiosk setup, and account deletion.',
  },
  ironspot: {
    title: 'IronSpot — Strength Log, Plate Math & AI Gym Buddy for iOS',
    description:
      'IronSpot is an iOS strength tracker with adaptive splits, Olympic plate math, rest timers, and an AI gym buddy with instant offline fallback.',
    ogImageAlt:
      'IronSpot hero with Train with an AI Spotter, a workout phone logging Barbell Bench Press, and a Barbell Plate Calculator phone showing 225 lb',
    privacyTitle: 'IronSpot Privacy Policy — Hathcock Labs',
    privacyDescription:
      'Privacy policy for IronSpot by Hathcock Labs: on-device workout vault, optional anonymized AI check-ins, optional Apple HealthKit sync, and zero ad SDKs.',
    termsTitle: 'IronSpot Terms of Use — Hathcock Labs',
    termsDescription:
      'Terms of use for IronSpot by Hathcock Labs, covering StoreKit 2 subscriptions, Apple Standard EULA, fitness disclaimers, and AI check-in limits.',
    supportTitle: 'IronSpot Support — Hathcock Labs',
    supportDescription:
      'Direct engineering support and FAQ for IronSpot by Hathcock Labs, covering offline gym logging, AI Gym Buddy, Free vs Pro plans, and data export.',
  },
  'local-ai-kits': {
    title: 'Local AI Homelab Kits — VRAM Sizing & Private LLM Blueprints',
    description:
      'Local AI Homelab Kits from Hathcock Labs include VRAM sizing charts, private LLM hardware blueprints, and zero-trust Docker and Tailscale stacks.',
    ogImageAlt: 'Local AI Homelab Kits VRAM sizing and private LLM blueprint preview',
    privacyTitle: 'Local AI Homelab Kits Privacy — Hathcock Labs',
    privacyDescription:
      'Privacy policy for Local AI Homelab Kits by Hathcock Labs: static blueprints with zero telemetry, plus Gumroad checkout for digital kit delivery.',
    termsTitle: 'Local AI Homelab Kits Terms — Hathcock Labs',
    termsDescription:
      'Terms of use for Local AI Homelab Kits by Hathcock Labs, including digital license scope, self-hosted infrastructure duty, and the refund policy.',
    supportTitle: 'Local AI Homelab Kits Support — Hathcock Labs',
    supportDescription:
      'Direct support and FAQ for Local AI Homelab Kits by Hathcock Labs, covering download links, invoices, hardware BOMs, and team licensing questions.',
  },
} as const;

export type AppSeoSlug = keyof typeof APP_SEO;

export function isAppSeoSlug(slug: string): slug is AppSeoSlug {
  return slug in APP_SEO;
}

export function absoluteUrl(path: string): string {
  const hashIndex = path.indexOf('#');
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : '';
  const pathname = hashIndex >= 0 ? path.slice(0, hashIndex) || '/' : path;
  if (pathname === '/') return `${SITE_URL}/${hash}`;
  const normalized = pathname.endsWith('/') ? pathname : `${pathname}/`;
  const withSlash = normalized.startsWith('/') ? normalized : `/${normalized}`;
  return `${SITE_URL}${withSlash}${hash}`;
}

export function organizationRef(): Record<string, unknown> {
  return {
    '@type': 'Organization',
    name: 'Hathcock Labs',
    url: `${SITE_URL}/`,
  };
}

export function personSchema(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': FOUNDER_ID,
    name: 'James Hathcock',
    jobTitle: 'Founder',
    url: FOUNDER_URL,
    sameAs: [FOUNDER_YOUTUBE, FOUNDER_GITHUB],
  };
}

export function websiteSchema(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Hathcock Labs',
    url: `${SITE_URL}/`,
    publisher: organizationRef(),
  };
}

export function breadcrumbSchema(
  items: Array<{ name: string; path: string }>,
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function paidOffer(name: string, price: string, url?: string): Record<string, unknown> {
  return {
    '@type': 'Offer',
    name,
    price,
    priceCurrency: 'USD',
    availability: 'https://schema.org/InStock',
    ...(url ? { url } : {}),
  };
}
