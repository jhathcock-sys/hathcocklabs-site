# Hathcock Labs (`hathcocklabs.io`)

Public website for **Hathcock Labs** (Dover, DE) and the reusable **Astro 5 + Tailwind CSS v4 + Cloudflare Pages** static-first baseline.

## Stack

- **Astro 5** (strict TypeScript, `output: 'static'`, Content Layer with Zod schemas)
- **Tailwind CSS v4** (`@tailwindcss/vite`) + OKLCH design tokens (`src/styles/tokens.css`)
- **Zero third-party runtime JS** (build-time inline SVG icons; no CDN script dependencies)
- **Cloudflare Pages** (`wrangler.jsonc`, strict CSP/HSTS in `public/_headers`, `@astrojs/sitemap`, `public/robots.txt`)

## Commands

```bash
pnpm install        # Install dependencies (pnpm v12 allowBuilds in pnpm-workspace.yaml)
pnpm run dev        # Local Astro dev server
pnpm run check      # TypeScript + Astro template validation
pnpm run build      # astro check && astro build -> dist/
pnpm run preview    # Local Astro static preview
pnpm run preview:cf # Local Cloudflare Pages runtime preview via Wrangler
pnpm run deploy     # Build and deploy dist/ to Cloudflare Pages
```

## Cloning as a Baseline for New Sites

1. Update `site` in `astro.config.mjs`, `name` in `wrangler.jsonc`, and `Sitemap:` in `public/robots.txt`.
2. Replace `public/logo.svg`, `public/favicon.svg`, and `src/styles/tokens.css` palette tokens.
3. Update Zod-typed data files in `src/data/` (`services.json`, `pricing.json`, `hourly.json`).
4. Set `PUBLIC_WEB3FORMS_KEY` (or swap `ContactForm.astro` to a Cloudflare Pages Function).
5. If a future site needs server-side routes/SSR, add `@astrojs/cloudflare`.
