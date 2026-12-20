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

/** Selectable player character preset IDs (legacy compatibility). */
export type PlayerPresetId = 'amber-dupatta' | 'denim-jacket' | 'red-kurta';

/** Character Creator hair styles built from blocky boxes/cylinders. */
export type CustomHairStyle = 'short' | 'buzz' | 'curly' | 'long' | 'ponytail' | 'bald';

/** Character Creator top garment styles. */
export type CustomTopStyle =
  | 't-shirt'
  | 'shirt'
  | 'jacket'
  | 'hoodie'
  | 'long-coat'
  | 'waiter-vest';

/** Character Creator bottom garment styles. */
export type CustomBottomStyle = 'trousers' | 'jeans' | 'skirt';

/** Character Creator accessory options. */
export type CustomAccessoryId = 'none' | 'glasses' | 'cap' | 'scarf' | 'earrings' | 'bag';

/** Serializable custom player look persisted in `localStorage`. */
export interface PlayerLook {
  skinColor: string;
  hairStyle: CustomHairStyle;
  hairColor: string;
  topStyle: CustomTopStyle;
  topColor: string;
  bottomStyle: CustomBottomStyle;
  bottomColor: string;
  accessory: CustomAccessoryId;
}

/** Supported procedural animation states. */
export type CharacterAnimMode = 'idle' | 'walk' | 'sit' | 'talk';

/** Hairstyle geometry variants built from simple boxes and cylinders. */
export type HairStyleId =
  | 'inspector-grey-temples'
  | 'messy-blocks'
  | 'long-bob'
  | 'short-crop'
  | 'high-bun'
  | CustomHairStyle;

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
  /** Eyeglasses worn over the eyes (Character Creator). */
  eyeGlasses?: boolean;
  /** Casual peaked baseball/flat cap (Character Creator). */
  casualCapColor?: string;
  /** Cozy wrapped neck scarf with hanging front end (Character Creator). */
  scarfColor?: string;
  /** Pair of drop earrings hanging below both ears (Character Creator). */
  earringsColor?: string;
  /** Rolled-up sleeves revealing lower skin forearms. */
  rolledSleeves?: boolean;
  /** Short t-shirt sleeves exposing bare skin below upper arm. */
  shortSleeves?: boolean;
  /** Crisp shirt collar + button placket detail. */
  shirtCollar?: boolean;
  /** Hoodie hood resting behind the neck + kangaroo pocket. */
  hoodieStyle?: boolean;
  /** Long trench/overcoat hem & side flaps below the waist. */
  longCoatHem?: boolean;
  /** Formal catering waiter waistcoat with white shirt + bow tie. */
  waiterVest?: boolean;
  /** Three-piece suit waistcoat colour layered inside an open jacket over the shirt. */
  waistcoatColor?: string;
  /** Small gold pocket-watch chain colour draped across the waistcoat front. */
  pocketWatchChainColor?: string;
  /** Loosened necktie colour hanging slightly askew beneath the shirt collar. */
  loosenedTieColor?: string;
  /** Police shield badge clipped to the waist belt. */
  beltBadge?: boolean;
  /** Salt-and-pepper grey hair flecks blended through the crown, sides, and back. */
  saltAndPepperHair?: boolean;
  /** Bottom garment geometry mode (`trousers`, `jeans`, `skirt`). */
  bottomStyle?: CustomBottomStyle;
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
  /** Backpack strap crossing one shoulder with a small back pack (Leo/Rohan). */
  backpackStrapColor?: string;
  /** Small crossbody shoulder bag. */
  shoulderBagColor?: string;
  /** Smartphone held in the right hand (Leo). */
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
  /** Optional Polish Pass 2 hint: braces both hands forward onto the interrogation table edge. */
  tableLean?: boolean;
  /** Optional Fix Pass 3 hint: calm seated periodic right-hand tap on the case file. */
  tapFile?: boolean;
  /** Optional Fix Pass 3 hint: standing behind chair resting both hands calmly on the backrest top. */
  chairRest?: boolean;
  /** Optional Fix Pass 3 hint: standing behind chair leaning firmly forward over the backrest. */
  chairLean?: boolean;
  /** Optional Checkpoint 5B hint: periodically glances toward the one-way mirror (`-X`). */
  glanceAtMirror?: boolean;
}
