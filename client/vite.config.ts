/**
 * Vite Build & Dev Server Configuration (`client/vite.config.ts`)
 *
 * Feature:
 *   Configures Vite for the React + TypeScript noir frontend, enabling access
 *   to `../shared` modules and proxying `/api` requests to the local Express backend.
 *
 * Use cases:
 *   - Serve the frontend on port 5173 during development.
 *   - Route `/api/health`, `/api/live/token`, and `/api/analyst/check` to port 3001.
 *   - Resolve `.js` relative imports inside `../shared/*.ts` cleanly for browser bundles.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    fs: {
      allow: [path.resolve(__dirname, '..')],
    },
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET || 'http://localhost:8080',
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
