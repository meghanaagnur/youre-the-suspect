/**
 * Express Single-Port Server Entry Point (`server/src/index.ts`)
 *
 * Feature:
 *   Boots the Node.js + Express backend for "You're the Suspect", reading
 *   `GEMINI_API_KEY` from the runtime environment (falling back to local `.env` /
 *   `server/.env` via `dotenv` outside Cloud Run when unset),
 *   serving all `/api/*` routes and the built React client (`client/dist`) from
 *   one port (`process.env.PORT` or `8080`) bound to `0.0.0.0`.
 *
 * Use cases:
 *   - Run cleanly on Google Cloud Run behind HTTPS (`wss://` Live API directly via
 *     server-minted ephemeral tokens; same-origin `/api/*` and static assets).
 *   - Run identically locally via `npm run build && npm start`.
 *   - Fail fast with a clear error message if `GEMINI_API_KEY` is missing (never logs key).
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { CONFIG } from '../../shared/config.js';
import { alibiRouter } from './routes/alibiRoutes.js';
import { analystRouter } from './routes/analystRoutes.js';
import { closingRouter } from './routes/closingRoutes.js';
import { healthRouter } from './routes/healthRoutes.js';
import { liveRouter } from './routes/liveRoutes.js';
import { mugshotRouter } from './routes/mugshotRoutes.js';
import { ttsRouter } from './routes/ttsRoutes.js';
import { hasConfiguredApiKey } from './services/geminiClient.js';
import { logCall, logError, logInfo } from './utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Loads local `.env` / `server/.env` files via `dotenv` when running outside Cloud Run
 * (`K_SERVICE` unset) and `GEMINI_API_KEY` is not already supplied in the environment.
 * Works identically for `npm run dev` (`server/src/index.ts`) and `npm start`
 * (`server/dist/server/src/index.js`), including local `NODE_ENV=production` runs.
 */
function loadLocalEnvIfNeeded(): void {
  const isCloudRun = Boolean(process.env.K_SERVICE);
  const hadEnvKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  let loadedFromDotenv = false;

  if (!isCloudRun && !hadEnvKey) {
    const envCandidates = Array.from(
      new Set([
        path.resolve(process.cwd(), '.env'),
        path.resolve(process.cwd(), 'server/.env'),
        path.resolve(__dirname, '../.env'),
        path.resolve(__dirname, '../../.env'),
        path.resolve(__dirname, '../../../.env'),
        path.resolve(__dirname, '../../../../.env'),
      ])
    );

    for (const envPath of envCandidates) {
      if (!fs.existsSync(envPath)) {
        continue;
      }
      dotenv.config({ path: envPath });
      if (process.env.GEMINI_API_KEY?.trim()) {
        loadedFromDotenv = true;
        break;
      }
    }
  }

  logCall('server.loadLocalEnvIfNeeded', {
    isCloudRun,
    hadEnvKey,
    loadedFromDotenv,
  });
}

loadLocalEnvIfNeeded();

/**
 * Locates the built Vite frontend directory (`client/dist`) across compiled
 * (`server/dist/server/src/index.js`), dev (`server/src/index.ts`), and cwd layouts.
 *
 * @returns Absolute path to `client/dist` containing `index.html`, or `null` if unbuilt.
 */
function resolveClientDistDir(): string | null {
  const candidates = [
    path.resolve(__dirname, '../../../../client/dist'),
    path.resolve(__dirname, '../../client/dist'),
    path.resolve(process.cwd(), 'client/dist'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return null;
}

/**
 * Checks whether an incoming HTTP `Origin` header belongs to an allowed local dev
 * origin or same-origin host request (including HTTPS behind Cloud Run proxies).
 *
 * @param origin - Request `Origin` header value (undefined for same-origin requests).
 * @param callback - `cors` verification callback.
 */
const DEV_ALLOWED_ORIGINS = new Set<string>([
  `http://localhost:${CONFIG.NETWORK.CLIENT_PORT}`,
  `http://127.0.0.1:${CONFIG.NETWORK.CLIENT_PORT}`,
  `http://localhost:${CONFIG.NETWORK.SERVER_PORT}`,
  `http://127.0.0.1:${CONFIG.NETWORK.SERVER_PORT}`,
  'http://localhost:3001',
  'http://127.0.0.1:3001',
]);

/**
 * Logs each incoming HTTP request at INFO level with sanitized metadata.
 *
 * @param req - Express request object.
 * @param _res - Express response object.
 * @param next - Express next middleware callback.
 */
function requestLogger(req: Request, _res: Response, next: NextFunction): void {
  logCall('server.httpRequest', { method: req.method, path: req.path });
  next();
}

/**
 * Creates and configures the Express application instance serving both API routes
 * and the built frontend bundle from a single origin/port.
 *
 * @returns Configured Express application ready to bind to a port.
 */
export function createApp(): express.Express {
  const clientDistDir = resolveClientDistDir();
  logCall('server.createApp', { servingClient: Boolean(clientDistDir) });

  const app = express();
  // Trust Cloud Run's reverse proxy headers (`X-Forwarded-Proto`, `X-Forwarded-For`).
  app.set('trust proxy', 1);

  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      if (!origin || DEV_ALLOWED_ORIGINS.has(origin)) {
        callback(null, { origin: true, credentials: false });
        return;
      }
      // Allow same-origin requests matching the proxied host (Cloud Run `https://*.run.app`).
      const host = req.headers.host;
      const proto = (req.headers['x-forwarded-proto'] as string | undefined) || req.protocol;
      const sameOrigin = host ? `${proto}://${host}` : '';
      callback(null, { origin: origin === sameOrigin, credentials: false });
    })
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(requestLogger);

  app.use(`${CONFIG.NETWORK.API_PREFIX}/health`, healthRouter);
  app.use(`${CONFIG.NETWORK.API_PREFIX}/live`, liveRouter);
  app.use(`${CONFIG.NETWORK.API_PREFIX}/alibi`, alibiRouter);
  app.use(`${CONFIG.NETWORK.API_PREFIX}/analyst`, analystRouter);
  app.use(`${CONFIG.NETWORK.API_PREFIX}/closing`, closingRouter);
  app.use(`${CONFIG.NETWORK.API_PREFIX}/mugshot`, mugshotRouter);
  app.use(`${CONFIG.NETWORK.API_PREFIX}/tts`, ttsRouter);

  // Return JSON 404 for unknown `/api/*` paths so they never fall through to `index.html`.
  app.use(CONFIG.NETWORK.API_PREFIX, (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (clientDistDir) {
    app.use(express.static(clientDistDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  } else {
    app.get('/', (_req: Request, res: Response) => {
      res
        .status(503)
        .send('Frontend build not found. Run "npm run build" before starting the server.');
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    logError('Unhandled Express error', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

/**
 * Starts the HTTP server listening on `0.0.0.0` and `process.env.PORT` (default `8080`).
 * Fails immediately with a clear error message if `GEMINI_API_KEY` is missing.
 */
function startServer(): void {
  if (!hasConfiguredApiKey()) {
    logError(
      'Missing required environment variable GEMINI_API_KEY. Set GEMINI_API_KEY in the runtime environment before starting the server.'
    );
    process.exit(1);
  }

  const port = Number(process.env.PORT) || CONFIG.NETWORK.SERVER_PORT;
  const host = CONFIG.NETWORK.HOST;
  const clientDistDir = resolveClientDistDir();
  logCall('server.startServer', { host, port, servingClient: Boolean(clientDistDir) });

  const app = createApp();
  const server = http.createServer(app);

  server.listen(port, host, () => {
    logInfo(`You're the Suspect server listening on http://${host}:${port}`, {
      localUrl: `http://localhost:${port}`,
      servingClient: Boolean(clientDistDir),
      apiKeyConfigured: true,
      inspectorModel: CONFIG.MODELS.INSPECTOR,
      analystModel: CONFIG.MODELS.ANALYST,
      ttsModel: CONFIG.MODELS.TTS,
    });
  });

  const handleShutdown = (signal: string): void => {
    logInfo(`Received ${signal}; shutting down gracefully.`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));
}

startServer();
