/**
 * Interrogation Escalation Tier Helpers (`shared/escalation.ts`)
 *
 * Feature:
 *   Pure shared helpers mapping the 0–100 suspicion score to its active
 *   escalation tier (`tier1`–`tier4` + `arrest`), case status label, hesitation
 *   timeout, CCTV status, and 3D handcuff table position from `shared/config.ts`.
 *
 * Use cases:
 *   - Keep UI status tags, Inspector context cues, hesitation timer speed, CCTV
 *     shutoff, and 3D animations/lighting strictly synchronized from one source.
 */

import { CONFIG } from './config.js';
import type { EscalationTierId } from './types.js';

/** Strongly typed metadata for one escalation tier. */
export interface EscalationTierSpec {
  readonly id: EscalationTierId;
  readonly tierNumber: number;
  readonly minSuspicion: number;
  readonly maxSuspicion: number;
  readonly label: string;
  readonly hesitationMs: number;
  readonly cctvActive: boolean;
  readonly inspectorCue: string;
}

/**
 * Resolves a numeric suspicion score (`0–100`) to its matching escalation tier.
 *
 * @param suspicion - Current shared suspicion value.
 * @returns Active `EscalationTierSpec` from `CONFIG.ESCALATION.TIERS`.
 */
export function getEscalationTier(suspicion: number): EscalationTierSpec {
  const clamped = Math.max(0, Math.min(CONFIG.GAME_RULES.MAX_SUSPICION, Math.round(suspicion)));
  for (const tier of CONFIG.ESCALATION.TIERS) {
    if (clamped >= tier.minSuspicion && clamped <= tier.maxSuspicion) {
      return tier;
    }
  }
  return CONFIG.ESCALATION.TIERS[0];
}

/**
 * Returns the 3D table local X coordinate for the handcuffs in the given tier.
 *
 * @param tierId - Active `EscalationTierId`.
 * @returns Table local X coordinate in meters (`-0.36` Inspector side -> `+0.38` Player side).
 */
export function getHandcuffTableX(tierId: EscalationTierId): number {
  return CONFIG.ESCALATION.HANDCUFF_TABLE_X[tierId];
}
