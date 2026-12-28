/** Append first-party campaign params to outbound Gumroad URLs. */
export function withSiteUtm(url: string, campaign: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set('utm_source', 'hathcocklabs');
  parsed.searchParams.set('utm_medium', 'site');
  parsed.searchParams.set('utm_campaign', campaign);
  return parsed.toString();
}

export const GUMROAD_STOREFRONT = 'https://hathcocklabs.gumroad.com';
export const VRAM_WALL_CHART = 'https://hathcocklabs.gumroad.com/l/vram-wall-chart';
export const RACK_TELEMETRY = 'https://www.youtube.com/@racktelemetry';
