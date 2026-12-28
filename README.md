# Hathcock Labs (`hathcocklabs.io`)

Public website for **Hathcock Labs** (Dover, DE): local-first iOS apps, Local AI Homelab Kits, and selective on-premise AI / infrastructure consulting.

## Stack

- **Astro 5** (strict TypeScript, `output: 'static'`, `trailingSlash: 'always'`, Content Layer with Zod schemas)
- **Tailwind CSS v4** (`@tailwindcss/vite`) with a 3-tier W3C DTCG token source in `src/styles/tokens.json`, mapped at runtime through `src/styles/tokens.css`
- **Obsidian dark** (default) and **warm-stone light** themes, applied before paint by `public/theme-init.js`
- **Self-hosted latin WOFF2 fonts** in `public/fonts/` (Space Grotesk, Inter, JetBrains Mono) with `font-display: swap` — no Google Fonts or other font CDNs
- **Zero third-party runtime JS** (build-time inline SVG icons; no CDN script dependencies)
- **Cloudflare Workers static assets** (`wrangler.jsonc`, strict CSP/HSTS in `public/_headers`, `@astrojs/sitemap`, `public/robots.txt`)

## Content

Zod-typed collections in `src/data/`:

- `apps.json` — SonoPrep Pro, FamilySplit, and Local AI Homelab Kits, including gallery, specs, legal, and support metadata
- `capabilities.json` — consulting practice areas rendered on `/consulting/`

## Commands

```bash
pnpm install        # Install dependencies (pnpm v12 allowBuilds in pnpm-workspace.yaml)
pnpm run dev        # Local Astro dev server
pnpm run check      # TypeScript + Astro template validation
pnpm run build      # astro check && astro build -> dist/
pnpm run preview    # Local Astro static preview
pnpm run preview:cf # Local Cloudflare runtime preview via Wrangler
pnpm run deploy     # Build and deploy dist/ to Cloudflare
```

## Cloning as a Baseline for New Sites

1. Update `site` in `astro.config.mjs`, `name` in `wrangler.jsonc`, and `Sitemap:` in `public/robots.txt`.
2. Replace `public/logo.svg`, `public/favicon.svg`, `public/fonts/`, and the token files in `src/styles/`.
3. Update Zod-typed data files in `src/data/` (`apps.json`, `capabilities.json`).
4. Set `PUBLIC_WEB3FORMS_KEY` (or swap `ContactForm.astro` to a Cloudflare Pages Function).
5. If a future site needs server-side routes/SSR, add `@astrojs/cloudflare`.
6. Keep CSP `script-src 'self'` and serve fonts from `'self'` after any visual restyle.
