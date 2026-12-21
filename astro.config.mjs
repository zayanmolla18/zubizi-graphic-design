import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  site: 'http://localhost:4321',
  output: 'server',
  session: false,
  adapter: cloudflare({
    imageService: 'passthrough',
  }),
  security: {
    checkOrigin: true,
  },
  server: {
    host: '127.0.0.1',
    port: 4321,
  },
  vite: {
    build: {
      target: 'es2022',
    },
  },
});
