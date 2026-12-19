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
 *   - Return strict JSON `{ contradiction, speaker, earlier_quote, new_quote, explanation, severity }`.
 */

import { CONFIG } from '../../../shared/config.js';
import type {
  AnalystCheckRequest,
  AnalystCheckResponse,
  ContradictionSeverity,
} from '../../../shared/types.js';
import { logCall, logGeminiCall } from '../utils/logger.js';
import { createInteractionsClient } from './geminiClient.js';

/** JSON schema enforced by `response_format` in `ai.interactions.create`. */
const ANALYST_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    contradiction: {
      type: 'boolean',
      description: 'True only if a clear factual contradiction exists in the latest statement.',
    },
    speaker: {
      type: 'string',
      description: 'Name of the suspect who just uttered the contradicting statement.',
    },
    earlier_quote: {
      type: 'string',
      description: 'Exact or concise earlier quote (from a suspect, case fact, or evidence) that conflicts.',
    },
    new_quote: {
      type: 'string',
      description: 'Exact or concise quote from the latest suspect answer that contradicts the earlier quote.',
    },
    explanation: {
      type: 'string',
      description: 'Brief 1-sentence forensic note explaining the mismatch for Inspector Deshmukh.',
    },
    severity: {
      type: 'integer',
      enum: [1, 2, 3],
      description: '1 = minor inconsistency, 2 = clear alibi/timeline clash, 3 = direct major lie.',
    },
  },
  required: ['contradiction', 'speaker', 'earlier_quote', 'new_quote', 'explanation', 'severity'],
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
    'Review the full interrogation transcript, the case summary, and all evidence revealed so far.',
    'Focus on whether the LATEST suspect statement introduces a clear factual contradiction:',
    '1. Contradicting what the other suspect previously claimed (time, place, who ordered/paid, route, clothing, people present).',
    '2. Contradicting something the same suspect previously claimed.',
    '3. Directly contradicting a known case fact or a revealed piece of evidence.',
    'Ignore vague answers, nervousness, minor phrasing differences, jokes, or pure denials without a factual clash.',
    'Never invent quotes that are not present in the transcript, case facts, or revealed evidence.',
    'If there is NO contradiction, set contradiction to false, severity to 1, and empty strings for quotes/explanation.',
    'Severity guide:',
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
    `REVEALED EVIDENCE SO FAR:`,
    evidenceBlock,
    ``,
    `FULL STATEMENT LOG (chronological):`,
    statementBlock,
    ``,
    `LATEST SPEAKER TO EVALUATE: ${request.latestSpeaker}`,
    `Did ${request.latestSpeaker}'s latest statement contradict any earlier statement, case fact, or revealed evidence?`,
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
    severity: raw.severity,
  });

  const contradiction = Boolean(raw.contradiction);
  const severityNum = Number(raw.severity);
  const severity: ContradictionSeverity =
    severityNum === 3 ? 3 : severityNum === 2 ? 2 : 1;

  return {
    contradiction,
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
