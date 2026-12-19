/**
 * URL Test-Mode Helper (`client/src/utils/testMode.ts`)
 *
 * Feature:
 *   Checks whether the app was opened with `?test=1` in the URL query string.
 *
 * Use cases:
 *   - Gate escalation debug shortcuts (`1`–`4` suspicion jumps, `T` skip to final question)
 *     and the compact tier/reason debug panel strictly behind `?test=1`.
 */

/**
 * Returns true if and only if the current page URL includes `?test=1`.
 *
 * @returns True when query param `test` equals `'1'`.
 */
export function isTestModeEnabled(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return new URLSearchParams(window.location.search).get('test') === '1';
  } catch {
    return false;
  }
}
