import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  integrations: [react()],
  redirects: {
    '/': '/ar',
    '/lab/thermal': '/ar/lab/thermal',
    '/lab/type': '/ar/lab/type',
  },
});
