import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { SBI_MCLR_URL, fetchSbiMclr } from './scripts/sbi-mclr.mjs';

const CACHE_MS = 6 * 60 * 60 * 1000; // ask SBI at most every 6 hours

/**
 * Serves GET /api/sbi-mclr from the local dev/preview server: fetches SBI's MCLR history
 * on the page's behalf, because the browser is not allowed to read SBI's site directly.
 */
function sbiMclrApi(): Plugin {
  let cache: { at: number; body: string } | null = null;
  const handle = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/sbi-mclr')) return next();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!cache || Date.now() - cache.at > CACHE_MS) {
        const rows = await fetchSbiMclr();
        cache = { at: Date.now(), body: JSON.stringify({ source: SBI_MCLR_URL, fetchedAt: new Date().toISOString(), rows }) };
      }
      res.end(cache.body);
    } catch (e) {
      res.statusCode = 502;
      res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
    }
  };
  return {
    name: 'sbi-mclr-api',
    configureServer: (server) => void server.middlewares.use(handle),
    configurePreviewServer: (server) => void server.middlewares.use(handle),
  };
}

export default defineConfig({
  plugins: [react(), sbiMclrApi()],
  // Listen on IPv4 too, so both http://localhost:5173 and http://127.0.0.1:5173 work.
  server: { host: '127.0.0.1', port: 5173, open: true },
  preview: { host: '127.0.0.1' },
  // Relative asset paths: the same build works at / and under a sub-path such as GitHub Pages' /rera-interest/.
  base: './',
  build: { chunkSizeWarningLimit: 1000 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
