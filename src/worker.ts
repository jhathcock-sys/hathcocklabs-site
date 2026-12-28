interface AnalyticsEngineDataset {
  writeDataPoint: (event: {
    blobs?: string[];
    doubles?: number[];
    indexes?: string[];
  }) => void;
}

interface AssetFetcher {
  fetch: (request: Request) => Promise<Response>;
}

interface Env {
  ASSETS: AssetFetcher;
  ANALYTICS?: AnalyticsEngineDataset;
}

const clip = (value: unknown, max: number): string => String(value ?? '').slice(0, max);

const noContent = (): Response => new Response(null, { status: 204 });

async function handleEvent(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS' || request.method === 'HEAD') {
    return noContent();
  }

  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'POST, OPTIONS, HEAD' } });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    env.ANALYTICS?.writeDataPoint({
      blobs: [
        clip(body.event, 64),
        clip(body.path, 200),
        clip(body.target, 300),
        clip(body.utm_source, 80),
        clip(body.utm_medium, 80),
        clip(body.utm_campaign, 80),
      ],
      indexes: [clip(body.event, 32) || 'unknown'],
    });
  } catch {
    // Malformed payloads still succeed so the client never surfaces tracker errors.
  }

  return noContent();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/event' || url.pathname === '/api/event/') {
      return handleEvent(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
