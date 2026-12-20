/**
 * Intro Session Persistence (`client/src/intro/introSession.ts`)
 *
 * Feature:
 *   Tracks whether the player has already seen the Pull-the-Lamp intro during
 *   the current browser session using `sessionStorage` (safely wrapped in
 *   `try/catch`), and skips the intro automatically when `?test=1` is active.
 *
 * Use cases:
 *   - Auto-play the intro once per fresh browser tab/session.
 *   - Skip the intro on same-session reloads and `?test=1` debug runs.
 *   - Allow the "Replay intro" button on the Title screen to play it again on demand.
 */

import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import { isTestModeEnabled } from '../utils/testMode.js';

/**
 * Checks whether the Pull-the-Lamp intro has already played in this browser session.
 *
 * @returns True if `sessionStorage` records the intro as seen; false otherwise or on error.
 */
export function hasSeenIntroThisSession(): boolean {
  let seen = false;
  if (typeof window !== 'undefined') {
    try {
      seen = window.sessionStorage.getItem(CONFIG.INTRO.SESSION_STORAGE_KEY) === '1';
    } catch {
      seen = false;
    }
  }
  logCall('introSession.hasSeenIntroThisSession', { seen });
  return seen;
}

/**
 * Marks the Pull-the-Lamp intro as seen for the remainder of this browser session.
 */
export function markIntroSeenThisSession(): void {
  logCall('introSession.markIntroSeenThisSession', {
    key: CONFIG.INTRO.SESSION_STORAGE_KEY,
  });
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(CONFIG.INTRO.SESSION_STORAGE_KEY, '1');
  } catch {
    // Ignore restricted storage environments (e.g. private browsing / blocked storage).
  }
}

/**
 * Determines whether the Pull-the-Lamp intro should play automatically on initial load.
 * Returns false in `?test=1` mode or when already seen during this browser session.
 *
 * @returns True when the intro should be rendered before the Title screen.
 */
export function shouldPlayIntroOnLoad(): boolean {
  const testMode = isTestModeEnabled();
  const seen = hasSeenIntroThisSession();
  const shouldPlay = !testMode && !seen;
  logCall('introSession.shouldPlayIntroOnLoad', { testMode, seen, shouldPlay });
  return shouldPlay;
}
