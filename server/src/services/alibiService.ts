/**
 * Live Alibi Extractor & Dynamic Leo Script Service (`server/src/services/alibiService.ts`)
 *
 * Feature:
 *   Server-side Gemini 4 Neon (`CONFIG.MODELS.ANALYST`) service powering:
 *   1. `extractAgreedStory`: turns the live bench conversation transcript with Leo
 *      into `{ player_alibi: { place, times, witnesses }, leo_alibi: { place, times, witnesses }, open_points: [...] }`.
 *   2. `generateLeoInterrogationScript`: builds a custom 10–12 line Inspector Moreau /
 *      Leo interrogation script grounded in the player's actual agreed story, including
 *      ONE marked key moment with NO-KNOCK (Leo vouches) and KNOCK (Leo stays disciplined) branches.
 *
 * Use cases:
 *   - Keep the bottom-right "AGREED STORY" HUD card updating live every ~10 seconds during prep.
 *   - Replace the static script with a bespoke Leo interrogation that reflects what you agreed.
 */

import { CONFIG } from '../../../shared/config.js';
import type {
  AgreedStoryData,
  AlibiExtractRequest,
  GeneratedInterrogationLine,
  GeneratedLeoScript,
  GenerateLeoScriptRequest,
} from '../../../shared/types.js';
import { getInspectorPublicCaseBrief } from '../../../story/case.js';
import { logCall, logGeminiCall } from '../utils/logger.js';
import { createInteractionsClient } from './geminiClient.js';

const ALIBI_PERSON_SCHEMA = {
  type: 'object',
  properties: {
    place: { type: 'string', description: 'Agreed museum location or "Not decided yet".' },
    times: { type: 'string', description: 'Agreed time window (e.g., "21:30–22:00") or "Not decided yet".' },
    witnesses: { type: 'string', description: 'Agreed witnesses/tasks or "None agreed yet".' },
  },
  required: ['place', 'times', 'witnesses'],
};

const AGREED_STORY_SCHEMA = {
  type: 'object',
  properties: {
    player_alibi: ALIBI_PERSON_SCHEMA,
    leo_alibi: ALIBI_PERSON_SCHEMA,
    open_points: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 3 short unresolved gaps or risks still to settle (under 10 words each).',
    },
  },
  required: ['player_alibi', 'leo_alibi', 'open_points'],
};

const GENERATED_LINE_SCHEMA = {
  type: 'object',
  properties: {
    speaker: { type: 'string', enum: ['INSPECTOR', 'LEO'] },
    text: { type: 'string', description: 'Short 1–2 sentence spoken interrogation line.' },
  },
  required: ['speaker', 'text'],
};

const GENERATED_SCRIPT_SCHEMA = {
  type: 'object',
  properties: {
    preKeyLines: {
      type: 'array',
      items: GENERATED_LINE_SCHEMA,
      description:
        '6 to 7 alternating INSPECTOR / LEO lines starting with INSPECTOR where Inspector Moreau presses Leo on the Mona Lisa switch and Leo sticks to his agreed alibi.',
    },
    keyQuestion: {
      type: 'string',
      description:
        'ONE pointed question spoken by Inspector Moreau asking Leo where the player was around 21:40.',
    },
    noKnockLines: {
      type: 'array',
      items: GENERATED_LINE_SCHEMA,
      description:
        'Exactly 3 lines: (1) LEO slips and vouches for the player by naming their agreed place ("<Name> was at <place>, I\'m sure"), (2) INSPECTOR pounces on the vouch ("For someone who was nowhere near them, you know a lot about where they were"), (3) INSPECTOR dismisses Leo and calls the player in.',
    },
    knockLines: {
      type: 'array',
      items: GENERATED_LINE_SCHEMA,
      description:
        'Exactly 3 lines: (1) INSPECTOR reacts to the glass knock ("...Was that someone at the glass?"), (2) LEO stays disciplined and refuses to vouch ("I can only tell you where I was, Inspector."), (3) INSPECTOR dismisses Leo and calls the player in.',
    },
  },
  required: ['preKeyLines', 'keyQuestion', 'noKnockLines', 'knockLines'],
};

/**
 * Extracts structured `{ player_alibi, leo_alibi, open_points }` from the live bench transcript.
 *
 * @param request - Player display name and chronological transcript entries so far.
 * @returns Structured `AgreedStoryData`.
 */
export async function extractAgreedStory(
  request: AlibiExtractRequest
): Promise<AgreedStoryData> {
  logCall('alibiService.extractAgreedStory', {
    playerName: request.playerName,
    lineCount: request.transcript.length,
    model: CONFIG.MODELS.ANALYST,
  });

  const startedAt = Date.now();
  const transcriptBlock =
    request.transcript.length > 0
      ? request.transcript
          .map((line, i) => `${i + 1}. ${line.speaker.toUpperCase()}: "${line.text}"`)
          .join('\n')
      : '(Conversation just began — nothing settled yet.)';

  const systemInstruction = [
    'You summarize a hurried live alibi-prep conversation between two Musée Lumière gala catering staff suspects (the player and Leo) into a concise structured JSON card.',
    'Extract ONLY what they have actually discussed or agreed so far:',
    '- player_alibi: { place, times, witnesses } (use "Not decided yet" if not yet agreed)',
    '- leo_alibi: { place, times, witnesses } (default Leo\'s proposed wine cellar alibi only once he mentions it, else "Not decided yet")',
    '- open_points: up to 3 short bullet strings (under 10 words each) listing what they still have NOT settled (e.g., "Player\'s exact times", "Who saw player on terrace", "Keycard excuse"). Remove an open point once settled.',
    'Keep every field crisp and scannable (under 12 words per field).',
    'Return ONLY valid JSON matching the schema.',
  ].join('\n');

  const prompt = [
    `PLAYER NAME: ${request.playerName}`,
    `CO-SUSPECT NAME: Leo`,
    ``,
    `BENCH CONVERSATION TRANSCRIPT SO FAR:`,
    transcriptBlock,
    ``,
    `Extract the current { player_alibi, leo_alibi, open_points } JSON.`,
  ].join('\n');

  const responseFormat = {
    type: 'text' as const,
    mime_type: 'application/json' as const,
    schema: AGREED_STORY_SCHEMA,
  };

  const client = createInteractionsClient();

  try {
    const interaction = await client.interactions.create({
      model: CONFIG.MODELS.ANALYST,
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      response_format: responseFormat,
    });

    const outputText = interaction.output_text?.trim() ?? '';
    if (!outputText) {
      throw new Error('Alibi extraction model returned empty output_text.');
    }

    const parsed = JSON.parse(outputText) as Partial<AgreedStoryData>;
    const normalized: AgreedStoryData = {
      player_alibi: {
        place: parsed.player_alibi?.place?.trim() || 'Not decided yet',
        times: parsed.player_alibi?.times?.trim() || 'Not decided yet',
        witnesses: parsed.player_alibi?.witnesses?.trim() || 'None agreed yet',
      },
      leo_alibi: {
        place: parsed.leo_alibi?.place?.trim() || 'Wine Cellar (proposed)',
        times: parsed.leo_alibi?.times?.trim() || '21:30–22:00',
        witnesses: parsed.leo_alibi?.witnesses?.trim() || 'Alone (counting cases)',
      },
      open_points: Array.isArray(parsed.open_points)
        ? parsed.open_points
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 3)
        : [],
    };

    logGeminiCall({
      scope: 'interactions.alibiExtract',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: {
        playerName: request.playerName,
        lineCount: request.transcript.length,
        promptChars: prompt.length,
      },
      config: { store: false, response_format: responseFormat },
      output: {
        hasPlayerPlace: Boolean(normalized.player_alibi.place),
        hasLeoPlace: Boolean(normalized.leo_alibi.place),
        openPointsCount: normalized.open_points.length,
      },
    });

    return normalized;
  } catch (error) {
    logGeminiCall({
      scope: 'interactions.alibiExtract',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: {
        playerName: request.playerName,
        lineCount: request.transcript.length,
        promptChars: prompt.length,
      },
      config: { store: false, response_format: responseFormat },
      error,
    });
    throw error;
  }
}

/**
 * Normalizes a generated array of dialogue lines to clean `{ speaker, text }` objects.
 *
 * @param raw - Raw array from JSON output.
 * @returns Validated `GeneratedInterrogationLine[]`.
 */
function sanitizeLines(raw: unknown): GeneratedInterrogationLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const obj = item as Partial<GeneratedInterrogationLine>;
      const speaker: 'INSPECTOR' | 'LEO' =
        obj.speaker === 'LEO' ? 'LEO' : 'INSPECTOR';
      const text = typeof obj.text === 'string' ? obj.text.trim() : '';
      return { speaker, text };
    })
    .filter((entry) => entry.text.length > 0);
}

/**
 * Generates a custom 10–12 line Inspector Moreau / Leo interrogation script from the
 * frozen `AgreedStoryData`, complete with a marked key moment and NO-KNOCK / KNOCK branches.
 *
 * @param request - Player name and frozen `AgreedStoryData`.
 * @returns Structured `GeneratedLeoScript`.
 */
export async function generateLeoInterrogationScript(
  request: GenerateLeoScriptRequest
): Promise<GeneratedLeoScript> {
  logCall('alibiService.generateLeoInterrogationScript', {
    playerName: request.playerName,
    playerPlace: request.agreedStory.player_alibi.place,
    leoPlace: request.agreedStory.leo_alibi.place,
    model: CONFIG.MODELS.ANALYST,
  });

  const startedAt = Date.now();
  const publicBrief = getInspectorPublicCaseBrief(request.playerName);
  const evidenceBlock = publicBrief.evidence
    .map((item) => `- ${item.id} (${item.label}): "${item.text}"`)
    .join('\n');

  const systemInstruction = [
    'You write a tight, noir 10–12 line interrogation scene between Inspector Moreau (Préfecture de Police, Paris — dry wit, unhurried, occasional French words like "Tiens", "c\'est curieux", "très bien") and Leo (nervous gala waiter) for "The Mona Lisa Switch".',
    'STRICT REQUIREMENTS:',
    '1. preKeyLines: 6 to 7 short alternating lines starting with INSPECTOR. Moreau questions Leo about the Mona Lisa forgery discovered at 23:10 and presses on one relevant clue (such as the empty wine cellar log E3 or museum walking times). Leo sticks faithfully to his agreed alibi (place, times, witnesses) and claims he was completely apart from the player.',
    '2. keyQuestion: ONE pointed line spoken by INSPECTOR asking Leo where the player was around 21:40.',
    '3. noKnockLines (EXACTLY 3 lines):',
    '   - Line 1 (LEO): Leo panics and VOUCHES for the player using the player\'s agreed place/alibi (e.g., "<Player> was on the terrace, I\'m sure — nowhere near the gallery").',
    '   - Line 2 (INSPECTOR): Moreau pounces dryly on the vouching slip ("For someone who was nowhere near them, Leo, you know a great deal about where they were. I am noting that down.").',
    '   - Line 3 (INSPECTOR): Moreau tells Leo to wait outside and send the player in.',
    '4. knockLines (EXACTLY 3 lines):',
    '   - Line 1 (INSPECTOR): "...Was that someone at the glass?"',
    '   - Line 2 (LEO): Leo catches himself and stays disciplined ("I can only tell you where I was, Inspector. We worked separate stations all night.").',
    '   - Line 3 (INSPECTOR): Moreau accepts it skeptically and sends Leo outside to call the player in.',
    'Keep every line punchy and readable as a subtitle (1–2 short sentences max).',
    'Return ONLY valid JSON matching the requested schema.',
  ].join('\n');

  const prompt = [
    `PLAYER NAME: ${request.playerName}`,
    `CO-SUSPECT: Leo`,
    `CASE: ${publicBrief.crime.title} (${publicBrief.crime.id}) — ${publicBrief.crime.summary}`,
    ``,
    `MUSEUM MAP WALKING TIMES:`,
    publicBrief.mapRoutesText,
    ``,
    `CASE EVIDENCE:`,
    evidenceBlock,
    ``,
    `THEIR AGREED STORY FROM THE BENCH:`,
    JSON.stringify(request.agreedStory, null, 2),
    ``,
    `Generate the custom Inspector Moreau / Leo interrogation script now.`,
  ].join('\n');

  const responseFormat = {
    type: 'text' as const,
    mime_type: 'application/json' as const,
    schema: GENERATED_SCRIPT_SCHEMA,
  };

  const client = createInteractionsClient();

  try {
    const interaction = await client.interactions.create({
      model: CONFIG.MODELS.ANALYST,
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      response_format: responseFormat,
    });

    const outputText = interaction.output_text?.trim() ?? '';
    if (!outputText) {
      throw new Error('Leo script generation model returned empty output_text.');
    }

    const parsed = JSON.parse(outputText) as Partial<GeneratedLeoScript>;
    const preKeyLines = sanitizeLines(parsed.preKeyLines);
    const noKnockLines = sanitizeLines(parsed.noKnockLines);
    const knockLines = sanitizeLines(parsed.knockLines);
    const keyQuestion =
      typeof parsed.keyQuestion === 'string' && parsed.keyQuestion.trim()
        ? parsed.keyQuestion.trim()
        : `And your colleague ${request.playerName} — where were they around 21:40?`;

    if (preKeyLines.length < 4 || noKnockLines.length < 2 || knockLines.length < 2) {
      throw new Error('Generated Leo interrogation script was incomplete.');
    }

    const result: GeneratedLeoScript = {
      preKeyLines,
      keyQuestion,
      noKnockLines,
      knockLines,
    };

    logGeminiCall({
      scope: 'interactions.generateLeoScript',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: {
        playerName: request.playerName,
        promptChars: prompt.length,
      },
      config: { store: false, response_format: responseFormat },
      output: {
        preKeyCount: result.preKeyLines.length,
        hasKeyQuestion: Boolean(result.keyQuestion),
        noKnockCount: result.noKnockLines.length,
        knockCount: result.knockLines.length,
      },
    });

    return result;
  } catch (error) {
    logGeminiCall({
      scope: 'interactions.generateLeoScript',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: {
        playerName: request.playerName,
        promptChars: prompt.length,
      },
      config: { store: false, response_format: responseFormat },
      error,
    });
    throw error;
  }
}
