/**
 * Eavesdrop TTS Route (`server/src/routes/ttsRoutes.ts`)
 *
 * Feature:
 *   Exposes `POST /api/tts/line` to synthesize one line of Leo's interrogation
 *   using Gemini 3.8 Flash-Lite TTS with Moreau's or Leo's matching Live voice.
 *
 * Use cases:
 *   - Keep API keys strictly server-side (never exposed to browser clients).
 *   - Allow parallel background prefetching of individual dialogue lines with
 *     clean HTTP validation and graceful error codes.
 */

import { Router, type Request, type Response } from 'express';
import type { TtsLineRequest, TtsSpeaker } from '../../../shared/types.js';
import { MissingApiKeyError } from '../services/geminiClient.js';
import { synthesizeEavesdropLine } from '../services/ttsService.js';
import { logCall, logError } from '../utils/logger.js';

/** Maximum character length accepted for a single eavesdrop dialogue line. */
const MAX_TTS_TEXT_LENGTH = 500;

export const ttsRouter = Router();

/**
 * Validates whether a raw value is a supported TTS speaker identifier.
 *
 * @param value - Unknown request field.
 * @returns True if value is `'INSPECTOR'` or `'LEO'`.
 */
function isValidSpeaker(value: unknown): value is TtsSpeaker {
  return value === 'INSPECTOR' || value === 'LEO';
}

/**
 * Handles `POST /api/tts/line`.
 *
 * @param req - Express request carrying `{ speaker, text }`.
 * @param res - Express response returning `{ audioBase64, mimeType }`.
 */
async function handleSynthesizeLine(
  req: Request<unknown, unknown, Partial<TtsLineRequest>>,
  res: Response
): Promise<void> {
  const speaker = req.body?.speaker;
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

  logCall('ttsRoutes.handleSynthesizeLine', {
    speaker: typeof speaker === 'string' ? speaker : null,
    textLength: text.length,
  });

  if (!isValidSpeaker(speaker)) {
    res.status(400).json({ error: 'speaker must be "INSPECTOR" or "LEO".' });
    return;
  }
  if (!text || text.length > MAX_TTS_TEXT_LENGTH) {
    res.status(400).json({
      error: `text must be a non-empty string up to ${MAX_TTS_TEXT_LENGTH} characters.`,
    });
    return;
  }

  try {
    const result = await synthesizeEavesdropLine({ speaker, text });
    res.json(result);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(503).json({ code: 'MISSING_API_KEY', error: error.message });
      return;
    }
    logError('Eavesdrop TTS synthesis failed', error, { speaker, textLength: text.length });
    res.status(500).json({
      code: 'TTS_FAILED',
      error: error instanceof Error ? error.message : 'Failed to synthesize eavesdrop audio.',
    });
  }
}

ttsRouter.post('/line', handleSynthesizeLine);
