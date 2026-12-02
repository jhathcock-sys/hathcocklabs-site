# Repository Map — `hathcocklabs-site`

- **Remote:** `git@github.com:jhathcock-sys/hathcocklabs-site.git` (`main`)
- **Domain / Target:** `https://hathcocklabs.io` on Cloudflare Pages (`dist/`)
- **Role:** Hathcock Labs public consulting site & reusable Astro 5 + Tailwind v4 + Cloudflare Pages baseline.

## Layout

- `astro.config.mjs` — Static Astro 5 config (`@astrojs/sitemap`, `@tailwindcss/vite`)
- `wrangler.jsonc` — Cloudflare Pages local preview & deploy config (`./dist`)
- `public/` — Static assets (`logo.svg`, `favicon.svg`), `robots.txt`, and Cloudflare Pages `_headers` (strict CSP/HSTS)
- `src/content.config.ts` — Astro 5 Content Layer Zod schemas (`services`, `pricing`, `hourlyRates`)
- `src/data/` — Structured JSON datasets (`services.json`, `pricing.json`, `hourly.json`)
- `src/styles/tokens.css` — Tailwind v4 theme + OKLCH hairline design tokens
- `src/layouts/BaseLayout.astro` — SEO/OpenGraph meta, canonical URL, JSON-LD `ProfessionalService`
- `src/components/` — `Icon`, `Navbar`, `Hero`, `WhyUs`, `Services`, `ComplianceCallout`, `Process`, `Pricing`, `About`, `ContactForm`, `Footer`
- `src/pages/` — `index.astro`, `404.astro`

## Standard Commands

- **Check & Build:** `pnpm run build`
- **Dev Server:** `pnpm run dev`
- **Cloudflare Preview:** `pnpm run preview:cf`
- **Deploy:** `pnpm run deploy`
