/**
 * Cast Specifications (`client/src/characters/cast.ts`)
 *
 * Feature:
 *   Central data file defining Inspector Moreau (Préfecture de Police, Paris),
 *   Leo (Musée Lumière gala catering staff), and the three selectable player presets
 *   ("Amber dupatta", "Denim jacket", "Red kurta"), plus persistence helpers for
 *   saving the player's chosen preset in `localStorage`.
 *
 * Use cases:
 *   - Supply consistent character visuals across the Title screen preview cards,
 *     walkable 3D Hall, clear 6 m glass wall view, and Room CCTV interrogation.
 *   - Swap or tune any character's palette/accessories from one single file.
 */

import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import type { CharacterSpec, PlayerPresetId } from './characterTypes.js';

/** Inspector Moreau (50s, Préfecture de Police Paris — charcoal three-piece suit, burgundy tie, salt-and-pepper hair, belt badge, moustache & glasses). */
export const INSPECTOR_SPEC: CharacterSpec = {
  id: 'inspector-moreau',
  displayName: 'Inspector Moreau',
  outfitSummary: 'Charcoal three-piece suit, burgundy tie, watch chain, belt badge, moustache & glasses',
  signatureColor: '#721f2d',
  skinColor: '#d9ac8a',
  hairColor: '#2a2e36',
  templeGreyColor: '#b8c0cc',
  hairStyle: 'inspector-grey-temples',
  torsoColor: '#2d333e',
  sleeveColor: '#2d333e',
  trousersColor: '#222731',
  shoeColor: '#181617',
  accessories: {
    outerLayerColor: '#2d333e',
    waistcoatColor: '#3d4554',
    innerShirtColor: '#f2eee6',
    pocketWatchChainColor: '#d8ab43',
    loosenedTieColor: '#721f2d',
    beltColor: '#261d17',
    beltBadge: true,
    saltAndPepperHair: true,
    moustache: true,
    foreheadGlasses: true,
  },
};

/** Leo (late 20s, Musée Lumière gala catering staff — black waistcoat over white shirt, dark trousers, phone). */
export const LEO_SPEC: CharacterSpec = {
  id: 'leo',
  displayName: 'Leo',
  outfitSummary: 'Black gala waistcoat over white shirt, dark trousers & phone',
  signatureColor: '#5c667a',
  skinColor: '#d4a684',
  hairColor: '#1c1816',
  hairStyle: 'messy-blocks',
  torsoColor: '#232833',
  sleeveColor: '#eeeae0',
  trousersColor: '#1a1e28',
  shoeColor: '#181a20',
  accessories: {
    outerLayerColor: '#232833',
    innerShirtColor: '#eeeae0',
    holdsPhone: true,
  },
};

/** Three selectable player character presets displayed on the Title screen. */
export const PLAYER_PRESETS: readonly CharacterSpec[] = [
  {
    id: 'amber-dupatta',
    displayName: 'Amber dupatta',
    outfitSummary: 'Deep teal kurta, light pyjama & amber dupatta',
    signatureColor: '#f2b33d',
    skinColor: '#b8794e',
    hairColor: '#1a120a',
    hairStyle: 'long-bob',
    torsoColor: '#165c64',
    sleeveColor: '#165c64',
    trousersColor: '#e8e2d0',
    shoeColor: '#3b2b20',
    accessories: {
      longKurtaHem: true,
      dupattaColor: '#f2b33d',
    },
  },
  {
    id: 'denim-jacket',
    displayName: 'Denim jacket',
    outfitSummary: 'Blue denim jacket over white tee',
    signatureColor: '#366cb5',
    skinColor: '#d8a17a',
    hairColor: '#1f1b18',
    hairStyle: 'short-crop',
    torsoColor: '#366cb5',
    sleeveColor: '#366cb5',
    trousersColor: '#232833',
    shoeColor: '#dcd8cf',
    accessories: {
      outerLayerColor: '#366cb5',
      innerShirtColor: '#f1ede2',
    },
  },
  {
    id: 'red-kurta',
    displayName: 'Red kurta',
    outfitSummary: 'Red kurta, white pyjama & shoulder bag',
    signatureColor: '#c7363e',
    skinColor: '#8a5436',
    hairColor: '#141317',
    hairStyle: 'high-bun',
    torsoColor: '#c7363e',
    sleeveColor: '#c7363e',
    trousersColor: '#eeeadf',
    shoeColor: '#4c3222',
    accessories: {
      longKurtaHem: true,
      shoulderBagColor: '#7a4c28',
    },
  },
] as const;

const PLAYER_PRESET_LOOKUP: Record<PlayerPresetId, CharacterSpec> = {
  'amber-dupatta': PLAYER_PRESETS[0],
  'denim-jacket': PLAYER_PRESETS[1],
  'red-kurta': PLAYER_PRESETS[2],
};

/**
 * Resolves a preset ID to its canonical `CharacterSpec`.
 *
 * @param id - Preset identifier chosen by the player.
 * @returns Matching `CharacterSpec` (falls back to default preset if invalid).
 */
export function getPlayerPresetSpec(id: PlayerPresetId): CharacterSpec {
  return PLAYER_PRESET_LOOKUP[id] ?? PLAYER_PRESET_LOOKUP[CONFIG.CHARACTERS.DEFAULT_PRESET_ID];
}

/**
 * Reads the last saved player preset from `localStorage`.
 *
 * @returns Saved `PlayerPresetId` or `CONFIG.CHARACTERS.DEFAULT_PRESET_ID`.
 */
export function loadSavedPlayerPreset(): PlayerPresetId {
  logCall('cast.loadSavedPlayerPreset', {});
  try {
    const raw = window.localStorage.getItem(CONFIG.CHARACTERS.STORAGE_KEY);
    if (raw === 'amber-dupatta' || raw === 'denim-jacket' || raw === 'red-kurta') {
      return raw;
    }
  } catch {
    // Ignore storage access errors in restricted/incognito browsers.
  }
  return CONFIG.CHARACTERS.DEFAULT_PRESET_ID;
}

/**
 * Persists the player's chosen character preset in `localStorage`.
 *
 * @param id - Selected `PlayerPresetId`.
 */
export function savePlayerPreset(id: PlayerPresetId): void {
  logCall('cast.savePlayerPreset', { id });
  try {
    window.localStorage.setItem(CONFIG.CHARACTERS.STORAGE_KEY, id);
  } catch {
    // Ignore storage write errors.
  }
}
