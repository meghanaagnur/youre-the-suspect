/**
 * Express Server Entry Point (`server/src/index.ts`)
 *
 * Feature:
 *   Boots the Node.js + Express backend for "You're the Suspect", loading
 *   environment secrets from `server/.env`, configuring CORS, and mounting
 *   health, Live token, and Analyst routes.
 *
 * Use cases:
 *   - Serve secure backend endpoints consumed by the React + Vite frontend.
 *   - Keep `GEMINI_API_KEY` isolated on the server with sanitized INFO logging.
 */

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

// Load server/.env relative to both source (src/index.ts) and compiled (dist/server/src/index.js) paths.
const envCandidates = [
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../server/.env'),
];
for (const envPath of envCandidates) {
  dotenv.config({ path: envPath });
}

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
 * Creates and configures the Express application instance.
 *
 * @returns Configured Express application ready to bind to a port.
 */
export function createApp(): express.Express {
  logCall('server.createApp', {});
  const app = express();

  app.use(
    cors({
      origin: [`http://localhost:${CONFIG.NETWORK.CLIENT_PORT}`, 'http://127.0.0.1:5173'],
      credentials: false,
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

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    logError('Unhandled Express error', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

/**
 * Starts the HTTP server listening on the configured port.
 */
function startServer(): void {
  const port = Number(process.env.PORT) || CONFIG.NETWORK.SERVER_PORT;
  logCall('server.startServer', { port });

  const app = createApp();
  app.listen(port, () => {
    logInfo(`You're the Suspect server listening on http://localhost:${port}`, {
      apiKeyConfigured: hasConfiguredApiKey(),
      inspectorModel: CONFIG.MODELS.INSPECTOR,
      analystModel: CONFIG.MODELS.ANALYST,
    });
  });
}

startServer();
