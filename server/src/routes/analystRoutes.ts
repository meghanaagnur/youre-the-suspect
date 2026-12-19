/**
 * Analyst Agent Routes (`server/src/routes/analystRoutes.ts`)
 *
 * Feature:
 *   Exposes `POST /api/analyst/check` to invoke the server-side Gemini 4 Neon
 *   Contradiction Analyst after every suspect answer.
 *
 * Use cases:
 *   - Evaluate the full chronological statement log against revealed evidence and case facts.
 *   - Return structured JSON contradiction verdicts for notebook highlighting and suspicion scoring.
 */

import { Router, type Request, type Response } from 'express';
import type { AnalystCheckRequest } from '../../../shared/types.js';
import { analyzeStatements } from '../services/analystService.js';
import { MissingApiKeyError } from '../services/geminiClient.js';
import { logCall, logError } from '../utils/logger.js';

export const analystRouter = Router();

/**
 * Validates that an incoming payload matches the required `AnalystCheckRequest` fields.
 *
 * @param body - Parsed JSON request body.
 * @returns True if payload contains suspects, caseSummary, statements, and latestSpeaker.
 */
function isValidAnalystPayload(body: unknown): body is AnalystCheckRequest {
  if (!body || typeof body !== 'object') {
    return false;
  }
  const candidate = body as Partial<AnalystCheckRequest>;
  return Boolean(
    candidate.suspects?.suspect1 &&
      candidate.suspects?.suspect2 &&
      typeof candidate.caseSummary === 'string' &&
      Array.isArray(candidate.revealedEvidence) &&
      Array.isArray(candidate.statements) &&
      typeof candidate.latestSpeaker === 'string'
  );
}

/**
 * Handles `POST /api/analyst/check` requests.
 *
 * @param req - Express request containing `AnalystCheckRequest`.
 * @param res - Express response returning `AnalystCheckResponse` or structured error JSON.
 */
async function handleAnalystCheck(req: Request, res: Response): Promise<void> {
  const payload = req.body;
  logCall('analystRoutes.handleAnalystCheck', {
    latestSpeaker: (payload as Partial<AnalystCheckRequest>)?.latestSpeaker,
    statementCount: Array.isArray((payload as Partial<AnalystCheckRequest>)?.statements)
      ? (payload as AnalystCheckRequest).statements.length
      : 0,
  });

  if (!isValidAnalystPayload(payload)) {
    res.status(400).json({
      error: 'Invalid analyst check payload. Expected suspects, caseSummary, revealedEvidence, statements, and latestSpeaker.',
    });
    return;
  }

  try {
    const result = await analyzeStatements(payload);
    res.json(result);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: error.message,
      });
      return;
    }

    logError('Analyst contradiction check failed', error);
    res.status(500).json({
      code: 'ANALYST_FAILED',
      error: error instanceof Error ? error.message : 'Analyst check failed.',
    });
  }
}

analystRouter.post('/check', handleAnalystCheck);
