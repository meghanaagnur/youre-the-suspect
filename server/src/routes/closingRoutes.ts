/**
 * Closing Follow-Up & Verdict Line Routes (`server/src/routes/closingRoutes.ts`)
 *
 * Feature:
 *   Exposes `POST /api/closing/final-question` and `POST /api/closing/verdict-line`
 *   so the client can request the post-Round-5 weakest-point question and the
 *   outcome-matched Inspector Deshmukh closing line from Gemini 4 Neon.
 *
 * Use cases:
 *   - Request ONE targeted follow-up question after Round 5 completes.
 *   - Fetch an accusation (`ARRESTED`) or release (`WALK FREE`) quote decided by game rules.
 */

import { Router, type Request, type Response } from 'express';
import type {
  ClosingLineRequest,
  ClosingOutcome,
  FinalFollowUpRequest,
} from '../../../shared/types.js';
import { generateClosingLine, generateFinalFollowUp } from '../services/closingService.js';
import { MissingApiKeyError } from '../services/geminiClient.js';
import { logCall, logError } from '../utils/logger.js';

export const closingRouter = Router();

/**
 * Handles `POST /api/closing/final-question` after Round 5.
 *
 * @param req - Express request containing suspects, caseSummary, revealedEvidence, and statements.
 * @param res - Express response returning `{ question, weakPoint }` or an error JSON.
 */
async function handleFinalQuestion(
  req: Request<unknown, unknown, Partial<FinalFollowUpRequest>>,
  res: Response
): Promise<void> {
  const body = req.body;
  logCall('closingRoutes.handleFinalQuestion', {
    statementCount: Array.isArray(body?.statements) ? body.statements.length : 0,
    revealedEvidenceCount: Array.isArray(body?.revealedEvidence) ? body.revealedEvidence.length : 0,
  });

  if (
    !body ||
    !body.suspects?.suspect1 ||
    !body.suspects?.suspect2 ||
    !body.caseSummary ||
    !Array.isArray(body.statements)
  ) {
    res.status(400).json({
      error: 'Invalid closing final-question payload. Required: suspects, caseSummary, statements.',
    });
    return;
  }

  try {
    const result = await generateFinalFollowUp({
      suspects: body.suspects,
      caseSummary: body.caseSummary,
      revealedEvidence: Array.isArray(body.revealedEvidence) ? body.revealedEvidence : [],
      statements: body.statements,
    });
    res.json(result);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: error.message,
      });
      return;
    }

    logError('Final follow-up generation failed', error);
    res.status(500).json({
      code: 'FINAL_QUESTION_FAILED',
      error:
        error instanceof Error
          ? error.message
          : 'Failed to generate final follow-up question.',
    });
  }
}

/**
 * Handles `POST /api/closing/verdict-line` for the decided ending outcome.
 *
 * @param req - Express request containing outcome, suspicion, suspects, statements, and contradictions.
 * @param res - Express response returning `{ outcome, line, citedContradiction }` or an error JSON.
 */
async function handleVerdictLine(
  req: Request<unknown, unknown, Partial<ClosingLineRequest>>,
  res: Response
): Promise<void> {
  const body = req.body;
  const rawOutcome = body?.outcome;
  const validOutcome: ClosingOutcome | null =
    rawOutcome === 'ARRESTED' || rawOutcome === 'WALK FREE' ? rawOutcome : null;

  logCall('closingRoutes.handleVerdictLine', {
    outcome: validOutcome,
    suspicion: body?.suspicion,
    contradictionCount: Array.isArray(body?.contradictions) ? body.contradictions.length : 0,
  });

  if (
    !body ||
    !validOutcome ||
    typeof body.suspicion !== 'number' ||
    !body.suspects?.suspect1 ||
    !body.suspects?.suspect2 ||
    !Array.isArray(body.statements)
  ) {
    res.status(400).json({
      error:
        'Invalid closing verdict-line payload. Required: outcome ("ARRESTED"|"WALK FREE"), suspicion, suspects, statements.',
    });
    return;
  }

  try {
    const result = await generateClosingLine({
      outcome: validOutcome,
      suspicion: body.suspicion,
      suspects: body.suspects,
      statements: body.statements,
      contradictions: Array.isArray(body.contradictions) ? body.contradictions : [],
    });
    res.json(result);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: error.message,
      });
      return;
    }

    logError('Closing verdict-line generation failed', error);
    res.status(500).json({
      code: 'CLOSING_LINE_FAILED',
      error:
        error instanceof Error
          ? error.message
          : 'Failed to generate closing verdict line.',
    });
  }
}

closingRouter.post('/final-question', handleFinalQuestion);
closingRouter.post('/verdict-line', handleVerdictLine);
