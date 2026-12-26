// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';

const isNode = process.env.DEPLOY_TARGET === 'node';

export default defineConfig({
  site: 'https://benchrix.com',
  output: 'server',
  build: {
    format: 'file',
  },
  adapter: isNode
    ? node({ mode: 'standalone' })
    : cloudflare({
        imageService: 'passthrough',
        prerenderEnvironment: 'node',
      }),
  vite: {
    plugins: [tailwindcss()],
  },
});
