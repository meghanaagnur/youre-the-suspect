/**
 * Contradiction Analyst Service (`server/src/services/analystService.ts`)
 *
 * Feature:
 *   Server-side second AI agent powered by Gemini 4 Neon (`CONFIG.MODELS.ANALYST`)
 *   using the modern `@google/genai` Interactions API with structured JSON output.
 *
 * Use cases:
 *   - Inspect the full chronological statement log after every suspect reply.
 *   - Catch factual contradictions between Suspect 1 and Suspect 2, within a single
 *     suspect's own statements, or against the case facts and revealed evidence.
 *   - Flag impossible or tight journeys against the Town Map walking times as
 *     `type: "travel_time"` (`severity: 1`) so the Inspector asks a follow-up instead
 *     of instantly penalizing guilt.
 *   - Return strict JSON `{ contradiction, type, speaker, earlier_quote, new_quote, explanation, severity }`.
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
      description: 'True if a clear factual contradiction OR an impossible/tight travel-time journey exists in the latest statement.',
    },
    type: {
      type: 'string',
      enum: ['contradiction', 'travel_time', 'none'],
      description: '"travel_time" for impossible or too-tight journeys between map locations (always severity 1), "contradiction" for factual clashes, or "none" when contradiction is false.',
    },
    speaker: {
      type: 'string',
      description: 'Name of the suspect who just uttered the flagged statement.',
    },
    earlier_quote: {
      type: 'string',
      description: 'Exact or concise earlier quote (from a suspect, case fact, map walking time, or evidence) that conflicts.',
    },
    new_quote: {
      type: 'string',
      description: 'Exact or concise quote from the latest suspect answer that triggers the flag.',
    },
    explanation: {
      type: 'string',
      description: 'Brief 1-sentence forensic note for Inspector Deshmukh. For travel_time, state the exact walking minutes and suggest asking how they got there.',
    },
    severity: {
      type: 'integer',
      enum: [1, 2, 3],
      description: 'Always 1 for travel_time. For contradiction: 1 = minor inconsistency, 2 = clear alibi/timeline clash, 3 = direct major lie.',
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
 * Builds the system instruction for the forensic Contradiction Analyst agent.
 *
 * @returns System prompt text guiding strict contradiction detection.
 */
function buildAnalystSystemInstruction(): string {
  logCall('analystService.buildAnalystSystemInstruction', {});
  return [
    'You are the forensic Contradiction Analyst assisting Inspector Deshmukh of Pune Police.',
    'Review the full interrogation transcript, the case summary, the Town Map walking times, and all evidence revealed so far.',
    'Evaluate the LATEST suspect statement using these exact rules:',
    '1. TRAVEL-TIME CHECK (highest priority for location+time statements):',
    '   - Compare claimed locations and timestamps against the TOWN MAP WALKING TIMES.',
    '   - If a statement implies an impossible or impossibly tight journey on foot (for example: at the chai stall at 8:55 and at the pandal at 9:00 when the walk is 8 minutes, or leaving a place with fewer minutes than the walking time requires), set contradiction: true, type: "travel_time", and severity: 1.',
    '   - In explanation, cite the EXACT walking time in minutes from the map and frame it as a follow-up question prompt (e.g., "Chai stall to pandal is an 8-minute walk, so 8:55 to 9:00 is too tight on foot — ask how they got there.").',
    '   - Put the relevant map route fact (e.g., "Chai stall to Pandal: 8 min walk") in earlier_quote, and the suspect\'s travel claim in new_quote.',
    '   - Do NOT mark a pure travel-time squeeze as severity 2 or 3 — it MUST be type "travel_time" with severity 1 so the Inspector follows up first instead of presuming guilt.',
    '2. FACTUAL CONTRADICTIONS (type: "contradiction"):',
    '   - Contradicting what the other suspect previously claimed (time, place, who ordered/paid, route, clothing, people present).',
    '   - Contradicting something the same suspect previously claimed.',
    '   - Directly contradicting a known case fact or a revealed piece of evidence.',
    '3. UNRELATED PERSONAL SECRET (NOT PROOF OF THEFT):',
    '   - Evasive, cagey, or nervous answers about unrelated personal matters — such as work, skipping the office, calling in sick, or lying to their boss — MUST NOT be treated as proof of the modak theft.',
    '   - Unless an office/work claim directly contradicts a sworn alibi time or place in the transcript, return contradiction: false, type: "none".',
    '4. Ignore vague answers, nervousness, minor phrasing differences, jokes, or pure denials without a factual clash.',
    '5. Never invent quotes that are not present in the transcript, case facts, map routes, or revealed evidence.',
    '6. If there is NO contradiction and NO travel-time issue, set contradiction: false, type: "none", severity: 1, and empty strings for quotes/explanation.',
    'Severity guide (for type "contradiction" only):',
    '- 1: Small detail mismatch (e.g., dish ordered, slight minute drift).',
    '- 2: Clear location, timeline, or companion mismatch.',
    '- 3: Direct, undeniable lie contradicting hard evidence or an explicit earlier admission.',
    'Return ONLY valid JSON matching the requested schema.',
  ].join('\n');
}

/**
 * Formats the case file, revealed evidence, and chronological statements into the prompt.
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
    `TOWN MAP WALKING TIMES (minutes on foot):`,
    publicBrief.mapRoutesText,
    ``,
    `REVEALED EVIDENCE SO FAR:`,
    evidenceBlock,
    ``,
    `FULL STATEMENT LOG (chronological):`,
    statementBlock,
    ``,
    `LATEST SPEAKER TO EVALUATE: ${request.latestSpeaker}`,
    `Did ${request.latestSpeaker}'s latest statement imply an impossible/tight travel-time journey on the Town Map OR contradict any earlier statement, case fact, or revealed evidence?`,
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

  const contradiction = Boolean(raw.contradiction);
  const rawType = typeof raw.type === 'string' ? raw.type.trim().toLowerCase() : '';
  let type: AnalystFlagType = 'none';
  if (contradiction) {
    type = rawType === 'travel_time' ? 'travel_time' : 'contradiction';
  }

  const severityNum = Number(raw.severity);
  const severity: ContradictionSeverity =
    type === 'travel_time'
      ? 1
      : severityNum === 3
        ? 3
        : severityNum === 2
          ? 2
          : 1;

  return {
    contradiction,
    type,
    speaker: typeof raw.speaker === 'string' && raw.speaker.trim() ? raw.speaker.trim() : fallbackSpeaker,
    earlier_quote: typeof raw.earlier_quote === 'string' ? raw.earlier_quote.trim() : '',
    new_quote: typeof raw.new_quote === 'string' ? raw.new_quote.trim() : '',
    explanation: typeof raw.explanation === 'string' ? raw.explanation.trim() : '',
    severity,
  };
}

/**
 * Calls Gemini 4 Neon via the Interactions API to check for contradictions.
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
      prompt: { systemInstruction, input: prompt },
      config: { store: false, response_format: responseFormat },
      output: normalized,
    });

    return normalized;
  } catch (error) {
    logGeminiCall({
      scope: 'interactions.analyst',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: { systemInstruction, input: prompt },
      config: { store: false, response_format: responseFormat },
      error,
    });
    throw error;
  }
}
