/**
 * Verdict / Closing-Line Consistency Guard (`shared/verdictLine.ts`)
 *
 * Feature:
 *   Shared validator ensuring Inspector Moreau's displayed closing line ALWAYS
 *   matches the verdict decided by game logic (`ARRESTED` when suspicion >= 70,
 *   `WALK FREE` when suspicion < 70). If the Live model or text model drifts
 *   off-script (e.g., speaking a release line during an arrest), this guard rejects
 *   the mismatch so the scripted verdict fallback is used instead.
 *
 * Use cases:
 *   - Server-side `closingService.ts`: verify Gemini 4 Neon's closing line before returning.
 *   - Client-side `useInterrogationController.ts` & `EndingExperience.tsx`: guard
 *     `end_interrogation` tool quotes and final rendered quotes against mismatches.
 */

import type { ClosingOutcome } from './types.js';

/** Phrases indicating a release / walk-free line (invalid for an `ARRESTED` verdict). */
const RELEASE_LINE_PATTERN =
  /\b(walk\s*free|free\s*to\s*go|can'?t\s*hold\s*you|cannot\s*hold\s*you|let\s*you\s*go|release\s*you|don'?t\s*leave\s*paris|do\s*not\s*leave\s*paris|go\s+home|you\s+may\s+go|step\s+outside)\b|^\s*go[.,!\s]/i;

/** Phrases indicating an arrest line (invalid for a `WALK FREE` verdict). */
const ARREST_LINE_PATTERN =
  /\b(under\s*arrest|you\s*are\s*arrested|handcuffs|cuff\s*(him|her|them|you)|in\s*custody|book\s*(him|her|them|you)|lock\s*(him|her|them|you)\s*up|keep\s*you\s*overnight|take\s*(him|her|them|you)\s*away)\b/i;

/**
 * Checks whether a spoken/generated closing line matches the decided game outcome.
 *
 * @param outcome - Game-decided outcome (`'ARRESTED'` or `'WALK FREE'`).
 * @param line - Candidate closing line string.
 * @returns `true` if non-empty and free of opposite-verdict phrasing.
 */
export function doesClosingLineMatchVerdict(
  outcome: ClosingOutcome,
  line: string | null | undefined
): boolean {
  const trimmed = (line ?? '').trim();
  if (!trimmed) {
    return false;
  }
  if (outcome === 'ARRESTED') {
    return !RELEASE_LINE_PATTERN.test(trimmed);
  }
  return !ARREST_LINE_PATTERN.test(trimmed);
}

/**
 * Returns `candidateLine` (trimmed) if it matches `outcome`, otherwise `fallbackLine`.
 *
 * @param outcome - Game-decided outcome (`'ARRESTED'` or `'WALK FREE'`).
 * @param candidateLine - Optional line returned by Gemini Live / Neon.
 * @param fallbackLine - Scripted in-character fallback matching `outcome`.
 * @returns Guaranteed verdict-consistent closing line.
 */
export function resolveConsistentClosingLine(
  outcome: ClosingOutcome,
  candidateLine: string | null | undefined,
  fallbackLine: string
): string {
  if (doesClosingLineMatchVerdict(outcome, candidateLine)) {
    return (candidateLine ?? '').trim();
  }
  return fallbackLine;
}
