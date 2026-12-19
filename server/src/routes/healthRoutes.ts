/**
 * Health Check Routes (`server/src/routes/healthRoutes.ts`)
 *
 * Feature:
 *   Provides a lightweight readiness endpoint reporting server health,
 *   active model IDs from central config, and whether `GEMINI_API_KEY` is configured.
 *
 * Use cases:
 *   - Title screen readiness pill verifying the backend is reachable.
 *   - Automated smoke tests confirming active model configuration without leaking secrets.
 */

import { Router, type Request, type Response } from 'express';
import { CONFIG } from '../../../shared/config.js';
import type { HealthResponse } from '../../../shared/types.js';
import { hasConfiguredApiKey } from '../services/geminiClient.js';
import { logCall } from '../utils/logger.js';

export const healthRouter = Router();

/**
 * Handles `GET /api/health` requests with current service status.
 *
 * @param _req - Express request object.
 * @param res - Express response returning `HealthResponse`.
 */
function handleHealthCheck(_req: Request, res: Response<HealthResponse>): void {
  logCall('healthRoutes.handleHealthCheck', {});
  res.json({
    ok: true,
    apiKeyConfigured: hasConfiguredApiKey(),
    models: {
      inspector: CONFIG.MODELS.INSPECTOR,
      analyst: CONFIG.MODELS.ANALYST,
    },
    caseId: CONFIG.CASE_FILE.id,
    timestamp: new Date().toISOString(),
  });
}

healthRouter.get('/', handleHealthCheck);
