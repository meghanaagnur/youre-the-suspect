/**
 * Backend HTTP API Client (`client/src/services/backendApi.ts`)
 *
 * Feature:
 *   Typed fetch wrappers for communicating with the local Express backend
 *   (`/api/health`, `/api/live/token`, `/api/analyst/check`, `/api/closing/*`).
 *
 * Use cases:
 *   - Check backend and `GEMINI_API_KEY` readiness on the Title screen.
 *   - Mint single-use `v1beta` ephemeral tokens for the Live API Inspector.
 *   - Submit full statement logs to the Gemini 4 Neon Analyst agent.
 *   - Request the post-Round-5 final follow-up question and closing verdict line.
 */

import { CONFIG } from '../../../shared/config.js';
import type {
  AnalystCheckRequest,
  AnalystCheckResponse,
  ClosingLineRequest,
  ClosingLineResponse,
  FinalFollowUpRequest,
  FinalFollowUpResponse,
  HealthResponse,
  LiveTokenResponse,
  MugshotGenerateRequest,
  MugshotGenerateResponse,
} from '../../../shared/types.js';
import { logCall, logError, logGeminiCall } from '../utils/logger.js';

/** Custom error carrying an optional backend error code (e.g., `MISSING_API_KEY`). */
export class BackendApiError extends Error {
  public readonly code?: string;
  public readonly status: number;

  /**
   * Creates a typed backend API error.
   *
   * @param message - User-readable error description.
   * @param status - HTTP status code returned by the server.
   * @param code - Optional machine-readable backend error code.
   */
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'BackendApiError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Parses a JSON response and throws `BackendApiError` on non-2xx HTTP status.
 *
 * @param response - Fetch `Response` object.
 * @returns Parsed JSON body typed as `T`.
 */
async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  logCall('backendApi.parseJsonOrThrow', { status: response.status, ok: response.ok });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const message =
      typeof data.error === 'string'
        ? data.error
        : `Request failed with HTTP ${response.status}.`;
    const code = typeof data.code === 'string' ? data.code : undefined;
    throw new BackendApiError(message, response.status, code);
  }
  return data as T;
}

/**
 * Fetches server health, API key readiness, and configured model identifiers.
 *
 * @returns `HealthResponse` object from `/api/health`.
 */
export async function fetchHealth(): Promise<HealthResponse> {
  logCall('backendApi.fetchHealth', {});
  const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/health`);
  return parseJsonOrThrow<HealthResponse>(response);
}

/**
 * Requests a single-use locked `v1beta` ephemeral token for Gemini 4 Live.
 *
 * @param suspect1 - Display name of Suspect 1.
 * @param suspect2 - Display name of Suspect 2.
 * @returns `LiveTokenResponse` containing `{ token, model, expiresAt }`.
 */
export async function requestLiveToken(
  suspect1: string,
  suspect2: string
): Promise<LiveTokenResponse> {
  logCall('backendApi.requestLiveToken', { suspect1, suspect2 });
  const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/live/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ suspect1, suspect2 }),
  });
  const payload = await parseJsonOrThrow<LiveTokenResponse>(response);
  logGeminiCall({
    scope: 'backend.liveToken',
    model: payload.model,
    prompt: { suspect1, suspect2 },
    output: { tokenIssued: true, expiresAt: payload.expiresAt },
  });
  return payload;
}

/**
 * Sends the full interrogation statement log to the server-side Analyst agent.
 *
 * @param request - Chronological statements, revealed evidence, case summary, and suspects.
 * @returns Structured JSON contradiction report from Gemini 4 Neon.
 */
export async function requestAnalystCheck(
  request: AnalystCheckRequest
): Promise<AnalystCheckResponse> {
  logCall('backendApi.requestAnalystCheck', {
    latestSpeaker: request.latestSpeaker,
    statementCount: request.statements.length,
    revealedEvidenceCount: request.revealedEvidence.length,
  });

  try {
    const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/analyst/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    const result = await parseJsonOrThrow<AnalystCheckResponse>(response);
    logGeminiCall({
      scope: 'backend.analystCheck',
      model: CONFIG.MODELS.ANALYST,
      prompt: {
        latestSpeaker: request.latestSpeaker,
        statementCount: request.statements.length,
      },
      output: result,
    });
    return result;
  } catch (error) {
    logError('Analyst check API call failed', error, {
      latestSpeaker: request.latestSpeaker,
    });
    throw error;
  }
}

/**
 * Requests ONE post-Round-5 final follow-up question targeting the weakest point
 * in the player's transcript from Gemini 4 Neon.
 *
 * @param request - Suspects, public case summary, revealed evidence, and transcript.
 * @returns Structured `{ question, weakPoint }` response.
 */
export async function requestFinalFollowUp(
  request: FinalFollowUpRequest
): Promise<FinalFollowUpResponse> {
  logCall('backendApi.requestFinalFollowUp', {
    suspect1: request.suspects.suspect1,
    statementCount: request.statements.length,
    revealedEvidenceCount: request.revealedEvidence.length,
  });

  try {
    const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/closing/final-question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    const result = await parseJsonOrThrow<FinalFollowUpResponse>(response);
    logGeminiCall({
      scope: 'backend.finalFollowUp',
      model: CONFIG.MODELS.ANALYST,
      prompt: {
        suspect1: request.suspects.suspect1,
        statementCount: request.statements.length,
      },
      output: result,
    });
    return result;
  } catch (error) {
    logError('Final follow-up API call failed', error);
    throw error;
  }
}

/**
 * Requests Inspector Deshmukh's closing accusation or release line matched to
 * the binary outcome decided by game logic.
 *
 * @param request - Outcome (`ARRESTED` | `WALK FREE`), suspicion, transcript, and contradictions.
 * @returns Structured `{ outcome, line, citedContradiction }` response.
 */
export async function requestClosingLine(
  request: ClosingLineRequest
): Promise<ClosingLineResponse> {
  logCall('backendApi.requestClosingLine', {
    outcome: request.outcome,
    suspicion: request.suspicion,
    contradictionCount: request.contradictions.length,
  });

  try {
    const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/closing/verdict-line`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    const result = await parseJsonOrThrow<ClosingLineResponse>(response);
    logGeminiCall({
      scope: 'backend.closingLine',
      model: CONFIG.MODELS.ANALYST,
      prompt: {
        outcome: request.outcome,
        suspicion: request.suspicion,
        contradictionCount: request.contradictions.length,
      },
      output: result,
    });
    return result;
  } catch (error) {
    logError('Closing verdict-line API call failed', error, {
      outcome: request.outcome,
    });
    throw error;
  }
}

/**
 * Sends a single memory-only webcam frame to the backend Nano Banana 2.1 endpoint.
 * Logs strictly metadata/lengths — never image data.
 *
 * @param request - Single webcam frame `{ imageBase64, mimeType }`.
 * @param signal - Optional `AbortSignal` to cancel generation on Walk Free / timeout / reset.
 * @returns Generated B&W portrait `{ portraitBase64, mimeType }`.
 */
export async function requestMugshotPortrait(
  request: MugshotGenerateRequest,
  signal?: AbortSignal
): Promise<MugshotGenerateResponse> {
  logCall('backendApi.requestMugshotPortrait', {
    mimeType: request.mimeType,
    inputChars: request.imageBase64.length,
  });

  try {
    const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/mugshot/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    });
    const result = await parseJsonOrThrow<MugshotGenerateResponse>(response);
    logGeminiCall({
      scope: 'backend.mugshotGenerate',
      model: CONFIG.MODELS.MUGSHOT,
      prompt: {
        mimeType: request.mimeType,
        inputChars: request.imageBase64.length,
      },
      output: {
        outputMimeType: result.mimeType,
        outputChars: result.portraitBase64.length,
      },
    });
    return result;
  } catch (error) {
    logError('Mugshot portrait API call failed', error, {
      mimeType: request.mimeType,
    });
    throw error;
  }
}
