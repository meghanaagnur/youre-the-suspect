/**
 * Client Story Re-Export (`client/src/story/case.ts`)
 *
 * Feature:
 *   Re-exports the single authoritative root case file (`/story/case.ts`) so
 *   existing client imports stay concise and both server and client share identical
 *   crime facts, map routes, evidence, and Rohan dialogue.
 *
 * Use cases:
 *   - Keep `/story/case.ts` as the single editable source of truth for the mystery.
 */

export * from '../../../story/case.js';
