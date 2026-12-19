/**
 * Mugshot Camera Consent Persistence (`client/src/mugshot/consentStorage.ts`)
 *
 * Feature:
 *   Reads and persists the player's explicit webcam consent choice (`"yes"` | `"no"`)
 *   for Checkpoint 5 live mugshot generation in `localStorage`.
 *
 * Use cases:
 *   - Remember the player's camera preference across reloads.
 *   - Guarantee the app never touches `getUserMedia` unless consent is explicitly `"yes"`.
 */

import { CONFIG } from '../../../shared/config.js';
import type { MugshotConsent } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

/**
 * Loads the player's stored mugshot camera consent state.
 *
 * @returns `'yes'`, `'no'`, or `'unset'` if the player has not answered yet.
 */
export function loadMugshotConsent(): MugshotConsent {
  logCall('consentStorage.loadMugshotConsent', {});
  try {
    const raw = window.localStorage.getItem(CONFIG.MUGSHOT.CONSENT_STORAGE_KEY);
    if (raw === 'yes' || raw === 'no') {
      return raw;
    }
  } catch {
    // Ignore storage read errors in restricted browsers.
  }
  return 'unset';
}

/**
 * Saves the player's explicit webcam consent choice (`'yes'` or `'no'`).
 *
 * @param choice - Consent answer selected on the Title screen card.
 */
export function saveMugshotConsent(choice: 'yes' | 'no'): void {
  logCall('consentStorage.saveMugshotConsent', { choice });
  try {
    window.localStorage.setItem(CONFIG.MUGSHOT.CONSENT_STORAGE_KEY, choice);
  } catch {
    // Ignore storage write errors.
  }
}
