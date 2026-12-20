/**
 * Backend HTTP API Client (`client/src/services/backendApi.ts`)
 *
 * Feature:
 *   Typed fetch wrappers for communicating with the local Express backend
 *   (`/api/health`, `/api/live/token`, `/api/live/leo-token`, `/api/alibi/*`,
 *   `/api/analyst/check`, `/api/closing/*`, `/api/mugshot/generate`).
 *
 * Use cases:
 *   - Check backend and `GEMINI_API_KEY` readiness on the Title screen.
 *   - Mint single-use `v1beta` ephemeral tokens for Inspector Moreau and Leo.
 *   - Extract live Agreed Story JSON and generate Leo's custom interrogation script.
 *   - Submit full statement logs to the Gemini 4 Neon Analyst agent.
 */

import { CONFIG } from '../../../shared/config.js';
import type {
  AgreedStoryData,
  AlibiExtractRequest,
  AnalystCheckRequest,
  AnalystCheckResponse,
  ClosingLineRequest,
  ClosingLineResponse,
  FinalFollowUpRequest,
  FinalFollowUpResponse,
  GeneratedLeoScript,
  GenerateLeoScriptRequest,
  HealthResponse,
  LiveTokenResponse,
  MugshotGenerateRequest,
  MugshotGenerateResponse,
  TtsLineRequest,
  TtsLineResponse,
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
 * Requests a single-use locked `v1beta` ephemeral token for Inspector Moreau's Live session.
 *
 * @param suspect1 - Display name of Suspect 1.
 * @param suspect2 - Display name of Suspect 2.
 * @param resumptionHandle - Optional previous session resumption handle to restore context.
 * @returns `LiveTokenResponse` containing `{ token, model, expiresAt }`.
 */
export async function requestLiveToken(
  suspect1: string,
  suspect2: string,
  resumptionHandle?: string
): Promise<LiveTokenResponse> {
  logCall('backendApi.requestLiveToken', {
    suspect1,
    suspect2,
    hasResumptionHandle: Boolean(resumptionHandle),
  });
  const body = resumptionHandle
    ? { suspect1, suspect2, resumptionHandle }
    : { suspect1, suspect2 };
  const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/live/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await parseJsonOrThrow<LiveTokenResponse>(response);
  logGeminiCall({
    scope: 'backend.liveToken',
    model: payload.model,
    prompt: { suspect1, suspect2, hasResumptionHandle: Boolean(resumptionHandle) },
    output: { tokenIssued: true, expiresAt: payload.expiresAt },
  });
  return payload;
}

/**
 * Requests a single-use locked `v1beta` ephemeral token for Leo's bench voice alibi session.
 *
 * @param playerName - Display name of the player.
 * @returns `LiveTokenResponse` containing `{ token, model, expiresAt }`.
 */
export async function requestLeoLiveToken(playerName: string): Promise<LiveTokenResponse> {
  logCall('backendApi.requestLeoLiveToken', { playerName });
  const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/live/leo-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerName }),
  });
  const payload = await parseJsonOrThrow<LiveTokenResponse>(response);
  logGeminiCall({
    scope: 'backend.leoLiveToken',
    model: payload.model,
    prompt: { playerName },
    output: { tokenIssued: true, expiresAt: payload.expiresAt },
  });
  return payload;
}

/**
 * Sends the live bench alibi transcript to Gemini 4 Neon to extract the structured Agreed Story card.
 *
 * @param request - `{ playerName, transcript }`.
 * @returns Structured `AgreedStoryData`.
 */
export async function requestAlibiExtract(
  request: AlibiExtractRequest
): Promise<AgreedStoryData> {
  logCall('backendApi.requestAlibiExtract', {
    playerName: request.playerName,
    lineCount: request.transcript.length,
  });
  const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/alibi/extract`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  const result = await parseJsonOrThrow<AgreedStoryData>(response);
  logGeminiCall({
    scope: 'backend.alibiExtract',
    model: CONFIG.MODELS.ANALYST,
    prompt: { playerName: request.playerName, lineCount: request.transcript.length },
    output: {
      hasPlayerPlace: Boolean(result.player_alibi.place),
      hasLeoPlace: Boolean(result.leo_alibi.place),
      openPointsCount: result.open_points.length,
    },
  });
  return result;
}

/**
 * Generates Leo's 10–12 line custom interrogation script from the frozen Agreed Story.
 *
 * @param request - `{ playerName, agreedStory }`.
 * @returns Structured `GeneratedLeoScript`.
 */
export async function requestGenerateLeoScript(
  request: GenerateLeoScriptRequest
): Promise<GeneratedLeoScript> {
  logCall('backendApi.requestGenerateLeoScript', {
    playerName: request.playerName,
    playerPlace: request.agreedStory.player_alibi.place,
    leoPlace: request.agreedStory.leo_alibi.place,
  });
  const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/alibi/generate-script`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  const result = await parseJsonOrThrow<GeneratedLeoScript>(response);
  logGeminiCall({
    scope: 'backend.generateLeoScript',
    model: CONFIG.MODELS.ANALYST,
    prompt: { playerName: request.playerName },
    output: {
      preKeyCount: result.preKeyLines.length,
      noKnockCount: result.noKnockLines.length,
      knockCount: result.knockLines.length,
    },
  });
  return result;
}

/**
 * Sends the full interrogation statement log to the server-side Analyst agent.
 *
 * @param request - Chronological statements, revealed evidence, case summary, and suspects.
 * @returns Structured JSON contradiction/vouching report from Gemini 4 Neon.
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
      output: {
        contradiction: result.contradiction,
        type: result.type,
        severity: result.severity,
        speaker: result.speaker,
      },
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
 * Requests ONE final follow-up question targeting the weakest point in the transcript.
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
      output: {
        questionChars: result.question.length,
        weakPointChars: result.weakPoint.length,
      },
    });
    return result;
  } catch (error) {
    logError('Final follow-up API call failed', error);
    throw error;
  }
}

/**
 * Requests Inspector Moreau's closing accusation or release line matched to the outcome.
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
      output: {
        outcome: result.outcome,
        lineChars: result.line.length,
        hasCitedContradiction: Boolean(result.citedContradiction),
      },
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
 * Sends a single in-memory 3D character render to the backend Nano Banana 2.1 endpoint.
 * Logs strictly metadata/lengths — never image data.
 *
 * @param request - Character render `{ imageBase64, mimeType }`.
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

/**
 * Requests server-side Gemini 3.8 Flash-Lite TTS synthesis for one eavesdrop dialogue line.
 * Logs strictly metadata — never raw base64 audio bytes.
 *
 * @param request - `{ speaker, text }` describing the spoken line.
 * @param signal - Optional `AbortSignal` to cancel prefetching on exit or restart.
 * @returns Complete WAV audio payload `{ audioBase64, mimeType }`.
 */
export async function requestEavesdropLineAudio(
  request: TtsLineRequest,
  signal?: AbortSignal
): Promise<TtsLineResponse> {
  logCall('backendApi.requestEavesdropLineAudio', {
    speaker: request.speaker,
    textChars: request.text.length,
  });

  try {
    const response = await fetch(`${CONFIG.NETWORK.API_PREFIX}/tts/line`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    });
    const result = await parseJsonOrThrow<TtsLineResponse>(response);
    logGeminiCall({
      scope: 'backend.ttsLine',
      model: CONFIG.MODELS.TTS,
      prompt: {
        speaker: request.speaker,
        textChars: request.text.length,
      },
      output: {
        mimeType: result.mimeType,
        audioChars: result.audioBase64.length,
      },
    });
    return result;
  } catch (error) {
    logError('Eavesdrop TTS API call failed', error, {
      speaker: request.speaker,
    });
    throw error;
  }
}
