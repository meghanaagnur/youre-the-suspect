/**
 * 3D Booking & Mugshot Sheet Types (`client/src/booking/bookingTypes.ts`)
 *
 * Feature:
 *   Shared TypeScript interfaces for the reusable 3D booking room animation,
 *   render-to-texture pose capture, and landscape mugshot sheet composer.
 *
 * Use cases:
 *   - Book ANY blocky character (`CharacterSpec` + name + case code + date) — player
 *     now, Leo later — through the exact same booking pipeline.
 */

import type { CharacterSpec } from '../characters/characterTypes.js';

/** Subject passed into the reusable booking animation & photo capture functions. */
export interface BookingSubject {
  spec: CharacterSpec;
  name: string;
  caseCode: string;
  dateStr: string;
}

/** Three captured booking room photos (data URLs held strictly in memory). */
export interface CapturedMugshotPhotos {
  leftProfile: string;
  front: string;
  rightProfile: string;
}
