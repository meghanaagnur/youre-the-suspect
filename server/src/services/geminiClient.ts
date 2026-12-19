/**
 * Gemini SDK Client Factory (`server/src/services/geminiClient.ts`)
 *
 * Feature:
 *   Reads `GEMINI_API_KEY` solely from `server/.env` and constructs properly
 *   versioned `@google/genai` client instances for both Interactions API and
 *   Live API ephemeral token minting.
 *
 * Use cases:
 *   - Prevent the API key from ever leaving the server process or appearing in logs.
 *   - Provide a `v1` client for the Gemini 4 Neon Analyst agent (`ai.interactions.create`).
 *   - Provide an explicit `v1beta` client for `ai.authTokens.create` (required by Live API).
 */

import { GoogleGenAI } from '@google/genai';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';

/**
 * Domain error thrown when `GEMINI_API_KEY` is missing from the server environment.
 */
export class MissingApiKeyError extends Error {
  /**
   * Creates a MissingApiKeyError instance with a user-actionable message.
   */
  constructor() {
    super(
      'GEMINI_API_KEY is not configured in server/.env. Add your key to server/.env and restart the backend.'
    );
    this.name = 'MissingApiKeyError';
  }
}

/**
 * Checks whether a non-empty, non-placeholder Gemini API key is configured.
 *
 * @returns True if `GEMINI_API_KEY` appears configured on the server.
 */
export function hasConfiguredApiKey(): boolean {
  const raw = process.env.GEMINI_API_KEY?.trim() ?? '';
  const configured = raw.length > 0 && raw !== 'your_gemini_api_key_here';
  logCall('geminiClient.hasConfiguredApiKey', { configured });
  return configured;
}

/**
 * Reads `GEMINI_API_KEY` from the server environment without ever logging its value.
 *
 * @returns Validated API key string.
 * @throws {MissingApiKeyError} When the environment variable is missing or blank.
 */
function getApiKey(): string {
  logCall('geminiClient.getApiKey', { keyLengthCheckOnly: true });
  const key = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!key || key === 'your_gemini_api_key_here') {
    throw new MissingApiKeyError();
  }
  return key;
}

/**
 * Creates a `@google/genai` client targeting the default stable `v1` API
 * for the Interactions API Analyst agent (`gemini-4-neon`).
 *
 * @returns Configured `GoogleGenAI` client instance.
 */
export function createInteractionsClient(): GoogleGenAI {
  logCall('geminiClient.createInteractionsClient', { apiVersion: 'v1' });
  return new GoogleGenAI({ apiKey: getApiKey() });
}

/**
 * Creates a `@google/genai` client explicitly targeting `v1beta`, which is
 * required by the Gemini Live API and `POST /v1beta/auth_tokens`.
 *
 * @returns Configured `v1beta` `GoogleGenAI` client instance.
 */
export function createLiveV1BetaClient(): GoogleGenAI {
  logCall('geminiClient.createLiveV1BetaClient', {
    apiVersion: CONFIG.LIVE_API.API_VERSION,
  });
  return new GoogleGenAI({
    apiKey: getApiKey(),
    httpOptions: { apiVersion: CONFIG.LIVE_API.API_VERSION },
  });
}
