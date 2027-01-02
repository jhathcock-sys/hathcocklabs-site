import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://hathcocklabs.io',
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      lastmod: new Date(),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    build: {
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 500,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three/build/three.core.js')) {
              return 'three-core';
            }
            if (id.includes('node_modules/three/')) {
              return 'three-webgl';
            }
          },
        },
      },
    },
  },
});
