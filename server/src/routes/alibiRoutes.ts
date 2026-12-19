/**
 * Alibi Extraction & Leo Script Generation Routes (`server/src/routes/alibiRoutes.ts`)
 *
 * Feature:
 *   Exposes:
 *   - `POST /api/alibi/extract` — extracts live `{ player_alibi, leo_alibi, open_points }`
 *     from the player + Leo bench voice conversation every ~10 seconds.
 *   - `POST /api/alibi/generate-script` — generates a 10–12 line custom Inspector Moreau /
 *     Leo interrogation script from the frozen agreed story.
 *
 * Use cases:
 *   - Keep all Gemini 4 Neon Interactions API calls strictly server-side.
 */

import { Router, type Request, type Response } from 'express';
import type { AlibiExtractRequest, GenerateLeoScriptRequest } from '../../../shared/types.js';
import {
  extractAgreedStory,
  generateLeoInterrogationScript,
} from '../services/alibiService.js';
import { MissingApiKeyError } from '../services/geminiClient.js';
import { logCall, logError } from '../utils/logger.js';

export const alibiRouter = Router();

/**
 * Handles `POST /api/alibi/extract`.
 *
 * @param req - Express request carrying `{ playerName, transcript }`.
 * @param res - Express response returning `AgreedStoryData`.
 */
async function handleExtractAlibi(
  req: Request<unknown, unknown, Partial<AlibiExtractRequest>>,
  res: Response
): Promise<void> {
  const playerName = typeof req.body?.playerName === 'string' ? req.body.playerName.trim() : '';
  const transcript = Array.isArray(req.body?.transcript) ? req.body.transcript : [];

  logCall('alibiRoutes.handleExtractAlibi', { playerName, lineCount: transcript.length });

  if (!playerName) {
    res.status(400).json({ error: 'playerName is required.' });
    return;
  }

  try {
    const result = await extractAgreedStory({ playerName, transcript });
    res.json(result);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(503).json({ code: 'MISSING_API_KEY', error: error.message });
      return;
    }
    logError('Alibi extraction failed', error);
    res.status(500).json({
      code: 'ALIBI_EXTRACT_FAILED',
      error: error instanceof Error ? error.message : 'Failed to extract agreed story.',
    });
  }
}

/**
 * Handles `POST /api/alibi/generate-script`.
 *
 * @param req - Express request carrying `{ playerName, agreedStory }`.
 * @param res - Express response returning `GeneratedLeoScript`.
 */
async function handleGenerateLeoScript(
  req: Request<unknown, unknown, Partial<GenerateLeoScriptRequest>>,
  res: Response
): Promise<void> {
  const playerName = typeof req.body?.playerName === 'string' ? req.body.playerName.trim() : '';
  const agreedStory = req.body?.agreedStory;

  logCall('alibiRoutes.handleGenerateLeoScript', {
    playerName,
    hasAgreedStory: Boolean(agreedStory),
  });

  if (!playerName || !agreedStory?.player_alibi || !agreedStory?.leo_alibi) {
    res.status(400).json({ error: 'playerName and valid agreedStory are required.' });
    return;
  }

  try {
    const script = await generateLeoInterrogationScript({ playerName, agreedStory });
    res.json(script);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(503).json({ code: 'MISSING_API_KEY', error: error.message });
      return;
    }
    logError('Leo interrogation script generation failed', error);
    res.status(500).json({
      code: 'LEO_SCRIPT_FAILED',
      error: error instanceof Error ? error.message : 'Failed to generate Leo interrogation script.',
    });
  }
}

alibiRouter.post('/extract', handleExtractAlibi);
alibiRouter.post('/generate-script', handleGenerateLeoScript);
