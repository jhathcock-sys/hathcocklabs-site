# Repository Map — `hathcocklabs-site`

- **Remote:** `git@github.com:jhathcock-sys/hathcocklabs-site.git` (`main`, preview branch `astro-v2`)
- **Cloudflare Worker:** `hathcocklabs` (`https://hathcocklabs.io`, Cloudflare Workers Static Assets `./dist`)
- **Design System:** Concept B — Warm Architectural Obsidian & Copper (`src/styles/tokens.css`, OKLCH tokens, Astro `<ClientRouter />` View Transitions)

## Layout

- `astro.config.mjs` — Static Astro 5 config (`@astrojs/sitemap`, `@tailwindcss/vite`, `assetsInlineLimit: 0`)
- `wrangler.jsonc` — Cloudflare Workers Static Assets config (`name: "hathcocklabs"`, `assets.directory: "./dist"`)
- `public/` — Static assets (`logo.svg`, `favicon.svg`), `robots.txt`, and Cloudflare `_headers` (strict CSP/HSTS)
- `src/content.config.ts` — Zod schemas for `apps` and `capabilities`
- `src/data/` — `apps.json` (SonoPrep Pro, FairShare, Local AI Homelab Kits) and `capabilities.json` (Consulting practice areas)
- `src/lib/icons.ts` — Build-time zero-JS SVG icon map
- `src/components/` — `Navbar`, `Hero`, `ProductBento`, `ProductPreview`, `ComplianceCallout`, `Process`, `About`, `ContactForm`, `Footer`, `Icon`
- `src/pages/` — `index.astro`, `apps/[slug].astro`, `consulting.astro`, `contact.astro`, `404.astro`

## Standard Commands

- **Check & Build:** `pnpm run build`
- **Dev Server:** `pnpm run dev`
- **Cloudflare Local Preview:** `pnpm run preview:cf`
- **Deploy:** `pnpm run deploy`
