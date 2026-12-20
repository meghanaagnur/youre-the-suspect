/**
 * Ephemeral Token Service (`server/src/services/ephemeralTokenService.ts`)
 *
 * Feature:
 *   Mints single-use `v1beta` ephemeral authentication tokens for the browser
 *   to connect directly to Gemini 4 Live (`gemini-4-live`) without ever exposing
 *   `GEMINI_API_KEY`.
 *
 * Use cases:
 *   - Keep the real Gemini API key strictly inside the server process.
 *   - Lock the Live API model, Inspector Deshmukh system prompt, tools, voice,
 *     audio transcription, and manual push-to-talk VAD config server-side.
 *   - Log token issuance metadata without ever printing the token value itself.
 */

import { CONFIG } from '../../../shared/config.js';
import type { LiveTokenResponse } from '../../../shared/types.js';
import { logCall, logGeminiCall } from '../utils/logger.js';
import { createLiveV1BetaClient } from './geminiClient.js';
import { buildInspectorLiveConfig } from './inspectorPromptBuilder.js';
import { buildLeoLiveConfig } from './leoPromptBuilder.js';

/**
 * Mints a locked ephemeral token for one interrogation session.
 *
 * @param suspect1 - Display name of Suspect 1.
 * @param suspect2 - Display name of Suspect 2.
 * @param resumptionHandle - Optional previous session resumption handle to restore context.
 * @returns Ephemeral token payload (`token`, `model`, `expiresAt`).
 */
export async function mintLiveEphemeralToken(
  suspect1: string,
  suspect2: string,
  resumptionHandle?: string
): Promise<LiveTokenResponse> {
  logCall('ephemeralTokenService.mintLiveEphemeralToken', {
    suspect1,
    suspect2,
    hasResumptionHandle: Boolean(resumptionHandle),
  });

  const startedAt = Date.now();
  const liveConfig = buildInspectorLiveConfig(suspect1, suspect2, resumptionHandle);
  const expireTime = new Date(Date.now() + CONFIG.LIVE_API.EPHEMERAL_TOKEN_TTL_MS).toISOString();
  const newSessionExpireTime = new Date(Date.now() + CONFIG.LIVE_API.NEW_SESSION_TTL_MS).toISOString();

  const client = createLiveV1BetaClient();

  try {
    const authToken = await client.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
        liveConnectConstraints: {
          model: CONFIG.MODELS.INSPECTOR,
          config: liveConfig,
        },
      },
    });

    if (!authToken?.name) {
      throw new Error('Gemini authTokens.create returned an empty token name.');
    }

    logGeminiCall({
      scope: 'authTokens.create',
      model: CONFIG.MODELS.INSPECTOR,
      durationMs: Date.now() - startedAt,
      prompt: `Mint ephemeral Live token for suspects: ${suspect1} & ${suspect2}`,
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
        liveConnectConstraints: {
          model: CONFIG.MODELS.INSPECTOR,
          config: liveConfig,
        },
      },
      output: {
        tokenIssued: true,
        expiresAt: expireTime,
      },
    });

    return {
      token: authToken.name,
      model: CONFIG.MODELS.INSPECTOR,
      expiresAt: expireTime,
    };
  } catch (error) {
    logGeminiCall({
      scope: 'authTokens.create',
      model: CONFIG.MODELS.INSPECTOR,
      durationMs: Date.now() - startedAt,
      prompt: `Mint ephemeral Live token for suspects: ${suspect1} & ${suspect2}`,
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
      },
      error,
    });
    throw error;
  }
}

/**
 * Mints a locked single-use `v1beta` ephemeral token for Leo's 90-second bench voice alibi.
 *
 * @param playerName - Active player display name.
 * @returns Ephemeral token payload (`token`, `model`, `expiresAt`).
 */
export async function mintLeoLiveEphemeralToken(playerName: string): Promise<LiveTokenResponse> {
  logCall('ephemeralTokenService.mintLeoLiveEphemeralToken', { playerName });

  const startedAt = Date.now();
  const liveConfig = buildLeoLiveConfig(playerName);
  const expireTime = new Date(Date.now() + CONFIG.LIVE_API.EPHEMERAL_TOKEN_TTL_MS).toISOString();
  const newSessionExpireTime = new Date(Date.now() + CONFIG.LIVE_API.NEW_SESSION_TTL_MS).toISOString();

  const client = createLiveV1BetaClient();

  try {
    const authToken = await client.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
        liveConnectConstraints: {
          model: CONFIG.MODELS.INSPECTOR,
          config: liveConfig,
        },
      },
    });

    if (!authToken?.name) {
      throw new Error('Gemini authTokens.create returned an empty Leo token name.');
    }

    logGeminiCall({
      scope: 'authTokens.create.leo',
      model: CONFIG.MODELS.INSPECTOR,
      durationMs: Date.now() - startedAt,
      prompt: `Mint ephemeral Leo Live token for player: ${playerName}`,
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
        liveConnectConstraints: {
          model: CONFIG.MODELS.INSPECTOR,
          config: liveConfig,
        },
      },
      output: {
        tokenIssued: true,
        expiresAt: expireTime,
      },
    });

    return {
      token: authToken.name,
      model: CONFIG.MODELS.INSPECTOR,
      expiresAt: expireTime,
    };
  } catch (error) {
    logGeminiCall({
      scope: 'authTokens.create.leo',
      model: CONFIG.MODELS.INSPECTOR,
      durationMs: Date.now() - startedAt,
      prompt: `Mint ephemeral Leo Live token for player: ${playerName}`,
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
      },
      error,
    });
    throw error;
  }
}
