/**
 * Closing Follow-Up & Verdict Line Service (`server/src/services/closingService.ts`)
 *
 * Feature:
 *   Server-side Gemini 4 Neon (`CONFIG.MODELS.ANALYST`) service powering the
 *   post-Round-5 weakest-point final follow-up question and the accusation / release
 *   closing line written in Inspector Moreau's voice.
 *
 * Use cases:
 *   - Generate ONE pointed final question from the real transcript + public case brief
 *     (never leaking hidden roles, truth timeline, player secret, or key clue).
 *   - Write a 1–2 sentence closing line strictly matching the outcome decided by game
 *     logic (`ARRESTED` when suspicion >= 70, `WALK FREE` when suspicion < 70).
 */

import { CONFIG } from '../../../shared/config.js';
import { resolveConsistentClosingLine } from '../../../shared/verdictLine.js';
import type {
  ClosingLineRequest,
  ClosingLineResponse,
  FinalFollowUpRequest,
  FinalFollowUpResponse,
} from '../../../shared/types.js';
import { getInspectorPublicCaseBrief } from '../../../story/case.js';
import { logCall, logGeminiCall } from '../utils/logger.js';
import { createInteractionsClient } from './geminiClient.js';

/** JSON schema for the post-Round-5 final follow-up question. */
const FINAL_FOLLOWUP_SCHEMA = {
  type: 'object',
  properties: {
    question: {
      type: 'string',
      description:
        "ONE razor-sharp 1-2 sentence question in Inspector Moreau's dry French noir voice targeting the weakest point in the player's story.",
    },
    weakPoint: {
      type: 'string',
      description: 'Short label summarizing the specific weak point or gap targeted (under 12 words).',
    },
  },
  required: ['question', 'weakPoint'],
};

/** JSON schema for the accusation or release closing line. */
const CLOSING_LINE_SCHEMA = {
  type: 'object',
  properties: {
    line: {
      type: 'string',
      description:
        '1-2 crisp, dramatic sentences spoken by Inspector Moreau matching the required outcome.',
    },
    citedContradiction: {
      type: 'string',
      description: 'Short summary of the contradiction or story detail referenced (or empty string if none).',
    },
  },
  required: ['line', 'citedContradiction'],
};

/**
 * Formats a chronological statement array into numbered transcript lines.
 *
 * @param statements - Ordered `{ speaker, text }` transcript items.
 * @returns Multi-line formatted transcript string.
 */
function formatTranscript(statements: { speaker: string; text: string }[]): string {
  logCall('closingService.formatTranscript', { statementCount: statements.length });
  if (statements.length === 0) {
    return '(No spoken transcript recorded.)';
  }
  return statements
    .map((entry, idx) => `${idx + 1}. ${entry.speaker.toUpperCase()}: "${entry.text}"`)
    .join('\n');
}

/**
 * Generates ONE final follow-up question after Round 5 targeting the single weakest
 * point in the player's actual transcript, strictly using only public case facts.
 *
 * @param request - Transcript, suspects, revealed evidence, and public case summary.
 * @returns Structured `{ question, weakPoint }` JSON from Gemini 4 Neon.
 */
export async function generateFinalFollowUp(
  request: FinalFollowUpRequest
): Promise<FinalFollowUpResponse> {
  logCall('closingService.generateFinalFollowUp', {
    suspect1: request.suspects.suspect1,
    statementCount: request.statements.length,
    revealedEvidenceCount: request.revealedEvidence.length,
    model: CONFIG.MODELS.ANALYST,
  });

  const startedAt = Date.now();
  const publicBrief = getInspectorPublicCaseBrief(request.suspects.suspect1);

  const systemInstruction = [
    'You are Inspector Moreau of the Préfecture de Police in Paris preparing your ONE final question.',
    'Stay strictly in character: dry wit, unhurried, theatrical English seasoned with occasional French words ("Tiens", "voyons", "très bien", "c\'est curieux", "mon ami").',
    'Never break character and never claim to know hidden facts — only work from the transcript, public case facts, revealed evidence, and Museum Map walking times.',
    "Pick the SINGLE weakest point, gap, tight walking time, vouching slip, or shaky excuse in the suspect's actual story.",
    'Return ONE direct question (1 to 2 sentences maximum), addressing Suspect 1 by name.',
    'Return ONLY valid JSON matching the requested schema.',
  ].join('\n');

  const evidenceBlock =
    request.revealedEvidence.length > 0
      ? request.revealedEvidence
          .map((item) => `- ${item.id} (${item.label}): "${item.text}"`)
          .join('\n')
      : '- None revealed yet.';

  const prompt = [
    `SUSPECTS: Suspect 1 = ${request.suspects.suspect1}, Suspect 2 = ${request.suspects.suspect2}`,
    `CASE: ${publicBrief.crime.title} — ${request.caseSummary}`,
    ``,
    `MUSEUM MAP WALKING TIMES:`,
    publicBrief.mapRoutesText,
    ``,
    `REVEALED EVIDENCE:`,
    evidenceBlock,
    ``,
    `FULL TRANSCRIPT SO FAR:`,
    formatTranscript(request.statements),
    ``,
    `Generate Inspector Moreau's ONE final question targeting the single weakest point in ${request.suspects.suspect1}'s story.`,
  ].join('\n');

  const responseFormat = {
    type: 'text' as const,
    mime_type: 'application/json' as const,
    schema: FINAL_FOLLOWUP_SCHEMA,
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
      throw new Error('Closing follow-up model returned empty output_text.');
    }

    const parsed = JSON.parse(outputText) as Record<string, unknown>;
    const result: FinalFollowUpResponse = {
      question:
        typeof parsed.question === 'string' && parsed.question.trim()
          ? parsed.question.trim()
          : `${request.suspects.suspect1}, before I shut this file, explain the biggest gap in your timeline tonight.`,
      weakPoint:
        typeof parsed.weakPoint === 'string' && parsed.weakPoint.trim()
          ? parsed.weakPoint.trim()
          : 'Unresolved timeline gap',
    };

    logGeminiCall({
      scope: 'interactions.finalFollowUp',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: {
        statementCount: request.statements.length,
        revealedEvidenceCount: request.revealedEvidence.length,
        promptChars: prompt.length,
      },
      config: { store: false, response_format: responseFormat },
      output: {
        questionChars: result.question.length,
        weakPointChars: result.weakPoint.length,
      },
    });

    return result;
  } catch (error) {
    logGeminiCall({
      scope: 'interactions.finalFollowUp',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: {
        statementCount: request.statements.length,
        revealedEvidenceCount: request.revealedEvidence.length,
        promptChars: prompt.length,
      },
      config: { store: false, response_format: responseFormat },
      error,
    });
    throw error;
  }
}

/**
 * Generates Inspector Deshmukh's 1–2 sentence closing accusation or release line.
 * Game logic decides `request.outcome`; Gemini strictly supplies the words.
 *
 * @param request - Decided outcome (`ARRESTED` | `WALK FREE`), suspicion, transcript, and contradictions.
 * @returns Structured `{ outcome, line, citedContradiction }` JSON from Gemini 4 Neon.
 */
export async function generateClosingLine(
  request: ClosingLineRequest
): Promise<ClosingLineResponse> {
  logCall('closingService.generateClosingLine', {
    outcome: request.outcome,
    suspicion: request.suspicion,
    contradictionCount: request.contradictions.length,
    model: CONFIG.MODELS.ANALYST,
  });

  const startedAt = Date.now();
  const publicBrief = getInspectorPublicCaseBrief(request.suspects.suspect1);

  const outcomeInstructions =
    request.outcome === 'ARRESTED'
      ? [
          `OUTCOME DECIDED BY GAME LOGIC: ARRESTED (suspicion ${request.suspicion}/100).`,
          `Write a 1 to 2 sentence closing accusation directed at ${request.suspects.suspect1}.`,
          'Cite the strongest real contradiction from the list below (or the weakest alibi clash in the transcript if the list is empty).',
          'Never mention hidden facts or say another person did it — you are arresting Suspect 1.',
        ]
      : [
          `OUTCOME DECIDED BY GAME LOGIC: WALK FREE (suspicion ${request.suspicion}/100).`,
          'Write a 1 to 2 sentence reluctant release line in Inspector Moreau\'s dry Parisian voice (in the spirit of "I cannot hold you tonight. Yet." or "Their stories held. Barely.").',
          'Keep it sharp, noir, and memorable — suitable to print as a newspaper pull-quote.',
        ];

  const systemInstruction = [
    'You are Inspector Moreau of the Préfecture de Police in Paris delivering your final closing line at the end of an interrogation.',
    'Keep it strictly to 1 to 2 short, punchy sentences in crisp English with a subtle French noir cadence.',
    'Never break character and never reveal secret roles.',
    ...outcomeInstructions,
    'Return ONLY valid JSON matching the requested schema.',
  ].join('\n');

  const contradictionsBlock =
    request.contradictions.length > 0
      ? request.contradictions
          .map(
            (item, idx) =>
              `${idx + 1}. [sev ${item.severity}] "${item.earlier_quote}" vs "${item.new_quote}" — ${item.explanation}`
          )
          .join('\n')
      : '- None formally logged.';

  const prompt = [
    `SUSPECTS: Suspect 1 = ${request.suspects.suspect1}, Suspect 2 = ${request.suspects.suspect2}`,
    `CASE: ${publicBrief.crime.title} (${publicBrief.crime.id})`,
    `FINAL SUSPICION: ${request.suspicion} / 100`,
    `DECIDED OUTCOME: ${request.outcome}`,
    ``,
    `CAUGHT CONTRADICTIONS:`,
    contradictionsBlock,
    ``,
    `TRANSCRIPT:`,
    formatTranscript(request.statements),
    ``,
    `Write Inspector Moreau's closing line for ${request.outcome}.`,
  ].join('\n');

  const responseFormat = {
    type: 'text' as const,
    mime_type: 'application/json' as const,
    schema: CLOSING_LINE_SCHEMA,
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
      throw new Error('Closing verdict-line model returned empty output_text.');
    }

    const parsed = JSON.parse(outputText) as Record<string, unknown>;
    const fallbackLine =
      request.outcome === 'ARRESTED'
        ? CONFIG.ENDINGS.FALLBACK_ARREST_LINE
        : CONFIG.ENDINGS.FALLBACK_RELEASE_LINE;

    const result: ClosingLineResponse = {
      outcome: request.outcome,
      line: resolveConsistentClosingLine(
        request.outcome,
        typeof parsed.line === 'string' ? parsed.line : '',
        fallbackLine
      ),
      citedContradiction:
        typeof parsed.citedContradiction === 'string' ? parsed.citedContradiction.trim() : '',
    };

    logGeminiCall({
      scope: 'interactions.closingLine',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: {
        outcome: request.outcome,
        suspicion: request.suspicion,
        statementCount: request.statements.length,
        contradictionCount: request.contradictions.length,
        promptChars: prompt.length,
      },
      config: { store: false, response_format: responseFormat },
      output: {
        outcome: result.outcome,
        lineChars: result.line.length,
        hasCitedContradiction: Boolean(result.citedContradiction),
      },
    });

    return result;
  } catch (error) {
    logGeminiCall({
      scope: 'interactions.closingLine',
      model: CONFIG.MODELS.ANALYST,
      durationMs: Date.now() - startedAt,
      prompt: {
        outcome: request.outcome,
        suspicion: request.suspicion,
        statementCount: request.statements.length,
        contradictionCount: request.contradictions.length,
        promptChars: prompt.length,
      },
      config: { store: false, response_format: responseFormat },
      error,
    });
    throw error;
  }
}
