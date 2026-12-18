import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';

// Same build settings as https://duvoux.net: static pages, no inlined scripts (the site's CSP forbids them)
export default defineConfig({
  integrations: [tailwind({ applyBaseStyles: false })],
  output: 'static',
  vite: { build: { assetsInlineLimit: 0 } },
  build: { format: 'file' },
});
