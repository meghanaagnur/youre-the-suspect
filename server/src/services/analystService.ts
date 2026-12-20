/**
 * Contradiction & Vouching Analyst Service (`server/src/services/analystService.ts`)
 *
 * Feature:
 *   Server-side second AI agent powered by Gemini 4 Neon (`CONFIG.MODELS.ANALYST`)
 *   using the modern `@google/genai` Interactions API with structured JSON output.
 *
 * Use cases:
 *   - Inspect the full chronological statement log after every suspect reply.
 *   - Catch factual contradictions against earlier statements, Leo's testimony,
 *     case facts, or revealed evidence (`E1–E5`).
 *   - Flag impossible or tight journeys across the Musée Lumière Museum Map as
 *     `type: "travel_time"` (`severity: 1`) and grade weak follow-up answers as
 *     `type: "weak_travel_followup"`.
 *   - Flag suspicious partner vouching (`type: "vouching"`, `+10`) whenever a
 *     suspect who claims to have been apart from Leo claims to know where Leo was.
 *   - Score evasive (`+5`) and fully consistent (`-3`) answers cleanly.
 */

import { CONFIG } from '../../../shared/config.js';
import type {
  AnalystCheckRequest,
  AnalystCheckResponse,
  AnalystFlagType,
  ContradictionSeverity,
} from '../../../shared/types.js';
import { getInspectorPublicCaseBrief } from '../../../story/case.js';
import { logCall, logGeminiCall } from '../utils/logger.js';
import { createInteractionsClient } from './geminiClient.js';

/** JSON schema enforced by `response_format` in `ai.interactions.create`. */
const ANALYST_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    contradiction: {
      type: 'boolean',
      description:
        'True if a clear factual contradiction OR an impossible/tight travel-time journey exists in the latest statement.',
    },
    type: {
      type: 'string',
      enum: [
        'contradiction',
        'travel_time',
        'weak_travel_followup',
        'vouching',
        'evasive',
        'consistent',
        'none',
      ],
      description:
        '"travel_time" for impossible/tight museum map journeys (severity 1), "weak_travel_followup" for a weak answer to a travel-time follow-up, "vouching" when a suspect claims to know where their partner was despite claiming they were apart, "contradiction" for factual clashes (severity 1-3), "evasive" for dodging/deflecting without contradicting, "consistent" for a clear fully consistent answer, or "none" for non-substantive fragments.',
    },
    speaker: {
      type: 'string',
      description: 'Name of the suspect who just uttered the flagged statement.',
    },
    earlier_quote: {
      type: 'string',
      description:
        'Exact or concise earlier quote (from a suspect, case fact, museum map walking time, or evidence) that conflicts.',
    },
    new_quote: {
      type: 'string',
      description: 'Exact or concise quote from the latest suspect answer that triggers the flag.',
    },
    explanation: {
      type: 'string',
      description:
        'Brief 1-sentence forensic note for Inspector Moreau. For travel_time, state the exact walking minutes. For vouching, note that they claimed to know where their partner was despite claiming to be apart.',
    },
    severity: {
      type: 'integer',
      enum: [1, 2, 3],
      description:
        'Always 1 for travel_time, weak_travel_followup, vouching, evasive, consistent, and none. For contradiction: 1 = minor inconsistency, 2 = clear alibi/timeline clash, 3 = direct major lie.',
    },
  },
  required: [
    'contradiction',
    'type',
    'speaker',
    'earlier_quote',
    'new_quote',
    'explanation',
    'severity',
  ],
};

/**
 * Builds the system instruction for the forensic Contradiction & Vouching Analyst agent.
 *
 * @returns System prompt text guiding strict contradiction, map, and vouching detection.
 */
function buildAnalystSystemInstruction(): string {
  logCall('analystService.buildAnalystSystemInstruction', {});
  return [
    'You are the forensic Contradiction Analyst assisting Inspector Moreau of the Préfecture de Police in Paris on the Musée Lumière Mona Lisa Switch case.',
    'Review the full interrogation transcript, the case summary, the Museum Map walking times, and all evidence revealed so far.',
    'Evaluate the LATEST suspect statement using these exact rules:',
    '1. TRAVEL-TIME CHECK (for location+time statements):',
    '   - Compare claimed museum rooms and timestamps against the MUSEUM MAP WALKING TIMES.',
    '   - If a statement implies an impossible or impossibly tight journey on foot between rooms (for example: Wine Cellar at 21:40 and Grand Gallery at 21:43 when the walk is 6 minutes), set contradiction: true, type: "travel_time", and severity: 1.',
    '   - In explanation, cite the EXACT walking time in minutes from the museum map and suggest asking how they got there in time.',
    '   - Put the relevant map route fact in earlier_quote, and the suspect\'s travel claim in new_quote.',
    '   - Do NOT mark a pure travel-time squeeze as severity 2 or 3 — it MUST be type "travel_time" with severity 1.',
    '2. WEAK TRAVEL-TIME FOLLOW-UP ANSWER (when PENDING TRAVEL-TIME FOLLOW-UP is YES):',
    '   - If the suspect is answering a travel-time follow-up and their explanation for how they covered the distance in time is weak, vague, implausible, or dodges the math (without contradicting an earlier quote), set contradiction: false, type: "weak_travel_followup", severity: 1, with a short explanation.',
    '3. FACTUAL CONTRADICTIONS (type: "contradiction", contradiction: true):',
    '   - Contradicting what the other suspect (Leo) previously claimed (time, station, seeing each other, items carried).',
    '   - Contradicting something the same suspect previously claimed.',
    '   - Directly contradicting a known case fact or a revealed piece of evidence (E1 keycard at 21:41, E2 kitchen cart at 21:38, E3 empty cellar log 21:30–22:10, E4 terrace photo at 21:45, E5 loading dock crate at 21:55 with Leo\'s initials).',
    '4. PARTNER VOUCHING CHECK (type: "vouching", contradiction: false):',
    '   - Both suspects are gala catering staff claiming they worked APART the whole evening.',
    '   - If the latest statement claims to know where the other suspect was, vouches for their alibi, or asserts what the other suspect was doing (e.g., "Leo was in the cellar, I saw him", "Leo was busy taking inventory downstairs", "Leo never left the cellar"), set contradiction: false, type: "vouching", severity: 1.',
    '   - Put the vouching remark in new_quote and explain concisely that they vouched for a colleague they claim to have been nowhere near.',
    '   - Note: saying "I don\'t know where Leo was" or "We worked separate stations" is NOT vouching.',
    '5. EVASIVE ANSWERS (type: "evasive", contradiction: false):',
    '   - If there is no contradiction or vouching, yet the suspect clearly dodges the Inspector\'s question, stalls, deflects, or gives a cagey non-answer, set contradiction: false, type: "evasive", severity: 1, with a short explanation.',
    '6. FULLY CONSISTENT ANSWER (type: "consistent", contradiction: false):',
    '   - If the latest answer is direct, specific, non-evasive, does not vouch for the partner, and is fully consistent with earlier statements, the Museum Map, case facts, and revealed evidence, set contradiction: false, type: "consistent", severity: 1.',
    '7. Never invent quotes that are not present in the transcript, case facts, map routes, or revealed evidence.',
    '8. Use type: "none" only for very short/unclear fragments that cannot be scored as consistent or evasive.',
    'Severity guide (for type "contradiction" only):',
    '- 1: Small detail mismatch (e.g., minor timing drift or catering detail).',
    '- 2: Clear location, timeline, or partner statement mismatch.',
    '- 3: Direct, undeniable lie contradicting hard evidence (keycard log, camera, photo, delivery note) or an explicit earlier admission.',
    'Return ONLY valid JSON matching the requested schema.',
  ].join('\n');
}

/**
 * Formats the case file, revealed evidence, Museum Map, and chronological statements into the prompt.
 *
 * @param request - Incoming Analyst check request body.
 * @returns Formatted text prompt sent to Gemini 4 Neon.
 */
function buildAnalystPrompt(request: AnalystCheckRequest): string {
  logCall('analystService.buildAnalystPrompt', {
    latestSpeaker: request.latestSpeaker,
    statementCount: request.statements.length,
    revealedEvidenceCount: request.revealedEvidence.length,
  });

  const publicBrief = getInspectorPublicCaseBrief(request.suspects.suspect1);

  const evidenceBlock =
    request.revealedEvidence.length > 0
      ? request.revealedEvidence
          .map((item) => `- ${item.id} (${item.label}): "${item.text}"`)
          .join('\n')
      : '- None revealed yet.';

  const statementBlock = request.statements
    .map((entry, idx) => `${idx + 1}. ${entry.speaker.toUpperCase()}: "${entry.text}"`)
    .join('\n');

  return [
    `SUSPECTS: Suspect 1 = ${request.suspects.suspect1}, Suspect 2 = ${request.suspects.suspect2}`,
    `CASE SUMMARY: ${request.caseSummary}`,
    ``,
    `MUSEUM MAP WALKING TIMES (minutes on foot):`,
    publicBrief.mapRoutesText,
    ``,
    `REVEALED EVIDENCE SO FAR:`,
    evidenceBlock,
    ``,
    `FULL STATEMENT LOG (chronological):`,
    statementBlock,
    ``,
    `LATEST SPEAKER TO EVALUATE: ${request.latestSpeaker}`,
    `PENDING TRAVEL-TIME FOLLOW-UP: ${request.pendingTravelFollowUp ? 'YES (evaluate whether their travel explanation holds up or is weak_travel_followup)' : 'NO'}`,
    `Evaluate ${request.latestSpeaker}'s latest statement for travel-time issues, factual contradictions, partner vouching, evasiveness, or consistency.`,
  ].join('\n');
}

/**
 * Coerces parsed JSON into a strongly typed `AnalystCheckResponse`.
 *
 * @param raw - Unknown parsed object from model output text.
 * @param fallbackSpeaker - Speaker name to use if omitted.
 * @returns Normalized `AnalystCheckResponse`.
 */
function normalizeAnalystResponse(
  raw: Record<string, unknown>,
  fallbackSpeaker: string
): AnalystCheckResponse {
  logCall('analystService.normalizeAnalystResponse', {
    contradiction: raw.contradiction,
    type: raw.type,
    severity: raw.severity,
  });

  const rawType = typeof raw.type === 'string' ? raw.type.trim().toLowerCase() : '';
  let type: AnalystFlagType = 'none';
  if (rawType === 'travel_time') {
    type = 'travel_time';
  } else if (rawType === 'contradiction') {
    type = 'contradiction';
  } else if (rawType === 'weak_travel_followup') {
    type = 'weak_travel_followup';
  } else if (rawType === 'vouching') {
    type = 'vouching';
  } else if (rawType === 'evasive') {
    type = 'evasive';
  } else if (rawType === 'consistent') {
    type = 'consistent';
  } else if (Boolean(raw.contradiction)) {
    type = 'contradiction';
  }

  const contradiction = type === 'contradiction' || type === 'travel_time';

  const severityNum = Number(raw.severity);
  const severity: ContradictionSeverity =
    type !== 'contradiction'
      ? 1
      : severityNum === 3
        ? 3
        : severityNum === 2
          ? 2
          : 1;

  return {
    contradiction,
    type,
    speaker:
      typeof raw.speaker === 'string' && raw.speaker.trim() ? raw.speaker.trim() : fallbackSpeaker,
    earlier_quote: typeof raw.earlier_quote === 'string' ? raw.earlier_quote.trim() : '',
    new_quote: typeof raw.new_quote === 'string' ? raw.new_quote.trim() : '',
    explanation: typeof raw.explanation === 'string' ? raw.explanation.trim() : '',
    severity,
  };
}

/**
 * Calls Gemini 4 Neon via the Interactions API to check for contradictions and vouching.
 *
 * @param request - Full statement log, revealed evidence, suspects, and case summary.
 * @returns Structured JSON verdict from the Analyst agent.
 */
export async function analyzeStatements(
  request: AnalystCheckRequest
): Promise<AnalystCheckResponse> {
  logCall('analystService.analyzeStatements', {
    latestSpeaker: request.latestSpeaker,
    statementCount: request.statements.length,
    revealedEvidenceCount: request.revealedEvidence.length,
    model: CONFIG.MODELS.ANALYST,
  });

  const startedAt = Date.now();
  const systemInstruction = buildAnalystSystemInstruction();
  const prompt = buildAnalystPrompt(request);

  const responseFormat = {
    type: 'text' as const,
    mime_type: 'application/json' as const,
    schema: ANALYST_RESPONSE_SCHEMA,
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
      throw new Error('Analyst model returned empty output_text.');
    }

    const parsed = JSON.parse(outputText) as Record<string, unknown>;
    const normalized = normalizeAnalystResponse(parsed, request.latestSpeaker);

    logGeminiCall({
      scope: 'interactions.analyst',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: {
        latestSpeaker: request.latestSpeaker,
        statementCount: request.statements.length,
        revealedEvidenceCount: request.revealedEvidence.length,
        pendingTravelFollowUp: Boolean(request.pendingTravelFollowUp),
        promptChars: prompt.length,
      },
      config: { store: false, response_format: responseFormat },
      output: {
        contradiction: normalized.contradiction,
        type: normalized.type,
        severity: normalized.severity,
        speaker: normalized.speaker,
      },
    });

    return normalized;
  } catch (error) {
    logGeminiCall({
      scope: 'interactions.analyst',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: {
        latestSpeaker: request.latestSpeaker,
        statementCount: request.statements.length,
        revealedEvidenceCount: request.revealedEvidence.length,
        pendingTravelFollowUp: Boolean(request.pendingTravelFollowUp),
        promptChars: prompt.length,
      },
      config: { store: false, response_format: responseFormat },
      error,
    });
    throw error;
  }
}
