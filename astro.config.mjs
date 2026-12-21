import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  site: 'http://localhost:4321',
  output: 'server',
  adapter: node({
    mode: 'standalone',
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
