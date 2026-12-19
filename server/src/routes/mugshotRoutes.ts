/**
 * Live Mugshot API Routes (`server/src/routes/mugshotRoutes.ts`)
 *
 * Feature:
 *   Exposes `POST /api/mugshot/generate` to convert one memory-only webcam frame
 *   into a B&W 1970s mugshot portrait using Nano Banana 2.1 (`gemini-nano-banana-2.1`).
 *
 * Use cases:
 *   - Accept a single downscaled JPEG/PNG/WebP base64 snapshot from Room 02.
 *   - Return `{ portraitBase64, mimeType }` without saving anything to disk or logs.
 */

import { Router, type Request, type Response } from 'express';
import type {
  MugshotGenerateRequest,
  MugshotInputMimeType,
} from '../../../shared/types.js';
import { MissingApiKeyError } from '../services/geminiClient.js';
import { generateMugshotPortrait } from '../services/mugshotService.js';
import { logCall, logError } from '../utils/logger.js';

export const mugshotRouter = Router();

const ALLOWED_MIME_TYPES = new Set<MugshotInputMimeType>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

/**
 * Handles `POST /api/mugshot/generate` with strict memory-only cleanup.
 *
 * @param req - Express request carrying `{ imageBase64, mimeType }`.
 * @param res - Express response returning `{ portraitBase64, mimeType }` or error JSON.
 */
async function handleGenerateMugshot(
  req: Request<unknown, unknown, Partial<MugshotGenerateRequest>>,
  res: Response
): Promise<void> {
  const rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
  const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
  const validMime = ALLOWED_MIME_TYPES.has(rawMime as MugshotInputMimeType)
    ? (rawMime as MugshotInputMimeType)
    : null;

  logCall('mugshotRoutes.handleGenerateMugshot', {
    mimeType: validMime ?? 'invalid',
    inputChars: rawBase64.length,
  });

  // Immediately clear the body reference so Express retains nothing extra.
  if (req.body && typeof req.body === 'object') {
    req.body.imageBase64 = '';
  }

  if (!rawBase64 || !validMime) {
    res.status(400).json({
      error:
        'Invalid mugshot payload. Required: non-empty imageBase64 and mimeType ("image/jpeg" | "image/png" | "image/webp").',
    });
    return;
  }

  const requestPayload: MugshotGenerateRequest = {
    imageBase64: rawBase64,
    mimeType: validMime,
  };

  try {
    const result = await generateMugshotPortrait(requestPayload);
    res.json(result);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: error.message,
      });
      return;
    }

    logError('Mugshot portrait generation failed', error, { mimeType: validMime });
    res.status(500).json({
      code: 'MUGSHOT_FAILED',
      error:
        error instanceof Error
          ? error.message
          : 'Failed to generate live mugshot portrait.',
    });
  } finally {
    requestPayload.imageBase64 = '';
  }
}

mugshotRouter.post('/generate', handleGenerateMugshot);
