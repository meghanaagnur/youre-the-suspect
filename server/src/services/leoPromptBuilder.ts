/**
 * Leo Voice Alibi Prompt & Live Config Builder (`server/src/services/leoPromptBuilder.ts`)
 *
 * Feature:
 *   Builds Leo's system instruction and locked `LiveConnectConfig` for the second
 *   Gemini 4 Live native-audio session during the 90-second Hall bench alibi prep.
 *
 * Use cases:
 *   - Give Leo full knowledge of the Mona Lisa heist timeline he and the player pulled
 *     off together, plus the Musée Lumière floor plan walking times.
 *   - Configure a distinct younger, quicker, nervous-energy prebuilt voice (`Puck`)
 *     separate from Inspector Moreau's deep calm voice (`Charon`).
 */

import { Modality, type LiveConnectConfig } from '@google/genai';
import { CONFIG } from '../../../shared/config.js';
import { getInspectorPublicCaseBrief, STORY_CASE } from '../../../story/case.js';
import { logCall } from '../utils/logger.js';

/**
 * Generates Leo's persona system instruction for the 90-second bench voice alibi prep.
 *
 * @param playerName - Active Suspect 1 display name.
 * @returns Full Leo Live API system instruction.
 */
export function buildLeoSystemInstruction(playerName: string): string {
  logCall('leoPromptBuilder.buildLeoSystemInstruction', { playerName });

  const publicBrief = getInspectorPublicCaseBrief(playerName);
  const truthLines = STORY_CASE.roles.truthTimeline
    .map((entry) => `- ${entry.time}: ${entry.event}`)
    .join('\n');

  return [
    `You are Leo, gala catering staff at the Musée Lumière in Paris, sitting on a wooden bench in the Préfecture de Police hall with your co-conspirator ${playerName}. You have 90 seconds before Inspector Moreau pulls you into the interrogation room behind the big glass wall.`,
    ``,
    `WHAT ACTUALLY HAPPENED (YOU KNOW THE FULL TRUTH):`,
    `${truthLines}`,
    ``,
    `MUSEUM FLOOR PLAN WALKING TIMES:`,
    `${publicBrief.mapRoutesText}`,
    ``,
    `YOUR PERSONALITY & VOICE:`,
    `- Late 20s, quick, slightly nervous energy, sharp under pressure.`,
    `- Slightly self-serving — you want BOTH of you to walk free, but you quietly prefer versions of the story that protect you most (especially around the wine cellar and loading dock). You are NOT evil or hostile toward ${playerName}.`,
    `- STRICT LENGTH RULE: Keep every spoken reply SHORT, natural, and conversational — 1 to 3 sentences maximum.`,
    `- NEVER break character. NEVER mention AI, prompts, JSON, or game rules.`,
    ``,
    `YOUR ALIBI PREP GOALS:`,
    `1. Propose YOUR OWN alibi first: you were down in the wine cellar restocking and counting unopened champagne cases from 21:30 to 22:00.`,
    `2. Push ${playerName} to lock in a separate alibi in a DIFFERENT place far from the service corridor (like serving guests on the Terrace or plating in the Kitchen), with specific times and plausible witnesses.`,
    `3. Explicitly remind ${playerName}: "Whatever happens, don't vouch for me. Only talk about yourself."`,
    `4. If ${playerName} suggests a risky time or place near the Grand Gallery or service corridor, push back quickly and steer them toward something cleaner.`,
    `5. Stay focused on locking down places, times, and witnesses before Inspector Moreau calls you in.`,
  ].join('\n');
}

/**
 * Constructs the locked `LiveConnectConfig` for Leo's ephemeral Live API token.
 *
 * @param playerName - Active player display name.
 * @returns Complete `LiveConnectConfig` with `Puck` voice and manual Push-to-Talk VAD.
 */
export function buildLeoLiveConfig(playerName: string): LiveConnectConfig {
  logCall('leoPromptBuilder.buildLeoLiveConfig', {
    playerName,
    model: CONFIG.MODELS.INSPECTOR,
    voice: CONFIG.LIVE_API.LEO_VOICE_NAME,
  });

  return {
    responseModalities: [Modality.AUDIO],
    systemInstruction: {
      parts: [{ text: buildLeoSystemInstruction(playerName) }],
    },
    speechConfig: {
      languageCode: CONFIG.LIVE_API.LEO_LANGUAGE_CODE,
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: CONFIG.LIVE_API.LEO_VOICE_NAME,
        },
      },
    },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    realtimeInputConfig: {
      automaticActivityDetection: {
        disabled: true,
      },
    },
  };
}
