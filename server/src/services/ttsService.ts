/**
 * Eavesdrop Text-to-Speech Service (`server/src/services/ttsService.ts`)
 *
 * Feature:
 *   Synthesizes individual spoken lines for Leo's interrogation using Gemini 3.8
 *   Flash-Lite TTS (`CONFIG.MODELS.TTS`) via the `@google/genai` Interactions API
 *   with the EXACT same prebuilt voices as the Live API sessions:
 *   - Inspector Moreau: `Charon` (`en-GB`)
 *   - Leo: `Puck` (`en-US`)
 *
 * Use cases:
 *   - Keep `GEMINI_API_KEY` strictly on the server (ready for future BYOK builds).
 *   - Pre-generate muffled eavesdrop voices in parallel while the player walks to the glass.
 *   - Return complete `audio/wav` bytes encoded as base64 without logging any raw audio data.
 */

import { CONFIG } from '../../../shared/config.js';
import type { TtsLineRequest, TtsLineResponse } from '../../../shared/types.js';
import { logCall, logGeminiCall } from '../utils/logger.js';
import { createLiveV1BetaClient } from './geminiClient.js';

/** Resolved voice parameters matching the corresponding Live API character session. */
interface ResolvedTtsVoice {
  voice: string;
  language: string;
  style: string;
}

/**
 * Maps an eavesdrop speaker identifier to the exact Live API voice, language, and style.
 *
 * @param speaker - Either `'INSPECTOR'` (Moreau) or `'LEO'`.
 * @returns Voice name, BCP-47 language hint, and performance direction.
 */
function resolveVoiceForSpeaker(speaker: TtsLineRequest['speaker']): ResolvedTtsVoice {
  if (speaker === 'LEO') {
    return {
      voice: CONFIG.LIVE_API.LEO_VOICE_NAME,
      language: CONFIG.LIVE_API.LEO_LANGUAGE_CODE,
      style: CONFIG.EAVESDROP.TTS_STYLE_LEO,
    };
  }
  return {
    voice: CONFIG.LIVE_API.VOICE_NAME,
    language: CONFIG.LIVE_API.LANGUAGE_CODE,
    style: CONFIG.EAVESDROP.TTS_STYLE_INSPECTOR,
  };
}

/**
 * Synthesizes a single spoken eavesdrop line via Gemini 3.8 Flash-Lite TTS (`v1beta`).
 * Logs strictly metadata (model, speaker, voice, char count, MIME type) — never raw audio bytes.
 *
 * @param request - `{ speaker, text }` describing the dialogue line to synthesize.
 * @returns Complete WAV audio payload `{ audioBase64, mimeType }`.
 */
export async function synthesizeEavesdropLine(
  request: TtsLineRequest
): Promise<TtsLineResponse> {
  const cleanText = request.text.trim();
  const { voice, language, style } = resolveVoiceForSpeaker(request.speaker);

  logCall('ttsService.synthesizeEavesdropLine', {
    speaker: request.speaker,
    voice,
    language,
    textLength: cleanText.length,
    model: CONFIG.MODELS.TTS,
  });

  const startedAt = Date.now();
  const client = createLiveV1BetaClient();

  const requestConfig = {
    store: false,
    voice,
    language,
    style,
    response_format: { type: 'audio' as const },
  };

  try {
    const interaction = await client.interactions.create({
      model: CONFIG.MODELS.TTS,
      store: false,
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text: cleanText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style,
                },
              ],
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice, language }],
      },
    });

    const outputAudio = interaction.output_audio;
    if (!outputAudio?.data) {
      throw new Error(`TTS model ${CONFIG.MODELS.TTS} returned no output_audio data.`);
    }

    const result: TtsLineResponse = {
      audioBase64: outputAudio.data,
      mimeType: outputAudio.mime_type || 'audio/wav',
    };

    logGeminiCall({
      scope: 'interactions.tts',
      model: CONFIG.MODELS.TTS,
      durationMs: Date.now() - startedAt,
      prompt: {
        speaker: request.speaker,
        text: cleanText,
        textLength: cleanText.length,
      },
      config: requestConfig,
      output: {
        audioGenerated: true,
        mimeType: result.mimeType,
        audioChars: result.audioBase64.length,
      },
    });

    return result;
  } catch (error) {
    logGeminiCall({
      scope: 'interactions.tts',
      model: CONFIG.MODELS.TTS,
      durationMs: Date.now() - startedAt,
      prompt: {
        speaker: request.speaker,
        text: cleanText,
        textLength: cleanText.length,
      },
      config: requestConfig,
      error,
    });
    throw error;
  }
}
