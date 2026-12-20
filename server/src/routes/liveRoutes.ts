/**
 * Live API Token Routes (`server/src/routes/liveRoutes.ts`)
 *
 * Feature:
 *   Exposes `POST /api/live/token` to mint locked `v1beta` ephemeral tokens
 *   for the Inspector Deshmukh Gemini Live API session.
 *
 * Use cases:
 *   - Allow the React browser client to establish a low-latency WebSocket Live API
 *     connection directly without ever receiving `GEMINI_API_KEY`.
 */

import { Router, type Request, type Response } from 'express';
import type { LeoLiveTokenRequest, LiveTokenRequest } from '../../../shared/types.js';
import {
  mintLeoLiveEphemeralToken,
  mintLiveEphemeralToken,
} from '../services/ephemeralTokenService.js';
import { MissingApiKeyError } from '../services/geminiClient.js';
import { logCall, logError } from '../utils/logger.js';

export const liveRouter = Router();

/**
 * Handles `POST /api/live/token` to mint a locked ephemeral token.
 *
 * @param req - Express request carrying `{ suspect1, suspect2 }`.
 * @param res - Express response returning `{ token, model, expiresAt }` or an error JSON.
 */
async function handleCreateLiveToken(
  req: Request<unknown, unknown, Partial<LiveTokenRequest>>,
  res: Response
): Promise<void> {
  const suspect1 = typeof req.body?.suspect1 === 'string' ? req.body.suspect1.trim() : '';
  const suspect2 = typeof req.body?.suspect2 === 'string' ? req.body.suspect2.trim() : '';
  const resumptionHandle =
    typeof req.body?.resumptionHandle === 'string' && req.body.resumptionHandle.trim()
      ? req.body.resumptionHandle.trim()
      : undefined;

  logCall('liveRoutes.handleCreateLiveToken', {
    suspect1,
    suspect2,
    hasResumptionHandle: Boolean(resumptionHandle),
  });

  if (!suspect1 || !suspect2) {
    res.status(400).json({
      error: 'Both suspect1 and suspect2 names are required.',
    });
    return;
  }

  try {
    const tokenPayload = await mintLiveEphemeralToken(suspect1, suspect2, resumptionHandle);
    res.json(tokenPayload);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: error.message,
      });
      return;
    }

    logError('Failed to mint Live API ephemeral token', error, { suspect1, suspect2 });
    res.status(500).json({
      code: 'LIVE_TOKEN_FAILED',
      error:
        error instanceof Error
          ? error.message
          : 'Failed to create Gemini Live ephemeral token.',
    });
  }
}

/**
 * Handles `POST /api/live/leo-token` to mint a locked ephemeral token for Leo's bench voice session.
 *
 * @param req - Express request carrying `{ playerName }`.
 * @param res - Express response returning `{ token, model, expiresAt }` or an error JSON.
 */
async function handleCreateLeoLiveToken(
  req: Request<unknown, unknown, Partial<LeoLiveTokenRequest>>,
  res: Response
): Promise<void> {
  const playerName = typeof req.body?.playerName === 'string' ? req.body.playerName.trim() : '';
  logCall('liveRoutes.handleCreateLeoLiveToken', { playerName });

  if (!playerName) {
    res.status(400).json({ error: 'playerName is required.' });
    return;
  }

  try {
    const tokenPayload = await mintLeoLiveEphemeralToken(playerName);
    res.json(tokenPayload);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: error.message,
      });
      return;
    }

    logError('Failed to mint Leo Live API ephemeral token', error, { playerName });
    res.status(500).json({
      code: 'LEO_LIVE_TOKEN_FAILED',
      error:
        error instanceof Error
          ? error.message
          : 'Failed to create Leo Gemini Live ephemeral token.',
    });
  }
}

liveRouter.post('/token', handleCreateLiveToken);
liveRouter.post('/leo-token', handleCreateLeoLiveToken);
