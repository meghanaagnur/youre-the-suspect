/**
 * 3D Character Types (`client/src/characters/characterTypes.ts`)
 *
 * Feature:
 *   Canonical TypeScript contracts for the blocky low-poly 3D character builder,
 *   named rig parts, cast specifications, player presets, and procedural animations.
 *
 * Use cases:
 *   - Keep `buildCharacter`, `animateCharacter`, `cast`, and R3F wrappers strongly typed.
 *   - Expose named body parts (`head`, `hair`, `torso`, `armL`, `armR`, `legL`, `legR`)
 *     for clean procedural animation without external models or rigs.
 */

import type * as THREE from 'three';

/** Selectable player character preset IDs shown on the Title screen. */
export type PlayerPresetId = 'amber-dupatta' | 'denim-jacket' | 'red-kurta';

/** Supported procedural animation states. */
export type CharacterAnimMode = 'idle' | 'walk' | 'sit' | 'talk';

/** Hairstyle geometry variants built from simple boxes and cylinders. */
export type HairStyleId =
  | 'inspector-grey-temples'
  | 'messy-blocks'
  | 'long-bob'
  | 'short-crop'
  | 'high-bun';

/** Optional outfit and prop accessories attached to the blocky rig. */
export interface CharacterAccessoriesSpec {
  /** Inspector khaki peaked cap with small gold badge. */
  policeCap?: boolean;
  /** Cap crown color override. */
  capColor?: string;
  /** Small gold badge color on the cap front. */
  badgeColor?: string;
  /** Thick black moustache under the nose. */
  moustache?: boolean;
  /** Reading glasses pushed up onto the forehead. */
  foreheadGlasses?: boolean;
  /** Rolled-up sleeves revealing lower skin forearms. */
  rolledSleeves?: boolean;
  /** Leather waist belt with small brass buckle. */
  beltColor?: string;
  /** Open outer jacket / hoodie color draped over `innerShirtColor`. */
  outerLayerColor?: string;
  /** Inner shirt or kurta panel visible inside an open jacket/hoodie. */
  innerShirtColor?: string;
  /** Long kurta hem skirt below the waist. */
  longKurtaHem?: boolean;
  /** Draped dupatta scarf over one shoulder (amber dupatta preset). */
  dupattaColor?: string;
  /** Backpack strap crossing one shoulder with a small back pack (Rohan). */
  backpackStrapColor?: string;
  /** Small crossbody shoulder bag (Red kurta preset). */
  shoulderBagColor?: string;
  /** Smartphone held in the right hand (Rohan). */
  holdsPhone?: boolean;
}

/** Complete data specification consumed by `buildCharacter(spec)`. */
export interface CharacterSpec {
  id: string;
  displayName: string;
  outfitSummary: string;
  signatureColor: string;
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyleId;
  templeGreyColor?: string;
  torsoColor: string;
  sleeveColor: string;
  trousersColor: string;
  shoeColor: string;
  accessories: CharacterAccessoriesSpec;
}

/** Named Three.js rig parts returned by `buildCharacter(spec)`. */
export interface CharacterParts {
  head: THREE.Group;
  hair: THREE.Group;
  torso: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  accessories: THREE.Group;
}

/** Built procedural character handle with geometry/material disposal. */
export interface BuiltCharacter {
  group: THREE.Group;
  parts: CharacterParts;
  dispose: () => void;
}

/** Per-frame input state passed to `updateCharacterAnimation()`. */
export interface CharacterAnimationState {
  mode: CharacterAnimMode;
  /** Horizontal walking speed in meters/second for syncing walk stride frequency. */
  speed?: number;
  /** Normalized `[0..1]` audio amplitude driving head nods and hand gestures during `talk`. */
  audioLevel?: number;
  /** Enables subtle fidgets (foot tapping, periodic phone check) during `idle` or `sit`. */
  fidget?: boolean;
  /** If true while `talk`, keeps legs in a seated pose instead of standing. */
  seated?: boolean;
  /** If true, snaps rig transforms immediately without smoothing (initial mount / seat transition). */
  snap?: boolean;
  /** Optional Checkpoint 5B hint: leans torso forward while speaking/questioning. */
  leanIn?: boolean;
  /** Optional Checkpoint 5B hint: periodically glances toward the one-way mirror (`-X`). */
  glanceAtMirror?: boolean;
}
