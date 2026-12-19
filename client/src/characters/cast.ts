/**
 * Cast Specifications (`client/src/characters/cast.ts`)
 *
 * Feature:
 *   Central data file defining Inspector Deshmukh, Rohan, and the three selectable
 *   player presets ("Amber dupatta", "Denim jacket", "Red kurta"), plus persistence
 *   helpers for saving the player's chosen preset in `localStorage`.
 *
 * Use cases:
 *   - Supply consistent character visuals across the Title screen preview cards,
 *     walkable 3D station, Room 01 frosted glass silhouette, and Room 02 CCTV view.
 *   - Swap or tune any character's palette/accessories from one single file.
 */

import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import type { CharacterSpec, PlayerPresetId } from './characterTypes.js';

/** Inspector Deshmukh (50s, Pune Police, khaki uniform, moustache, cap, glasses). */
export const INSPECTOR_SPEC: CharacterSpec = {
  id: 'inspector-deshmukh',
  displayName: 'Inspector Deshmukh',
  outfitSummary: 'Khaki uniform, rolled sleeves, cap & moustache',
  signatureColor: '#b7a069',
  skinColor: '#b97c52',
  hairColor: '#1e1c1a',
  templeGreyColor: '#a3aab5',
  hairStyle: 'inspector-grey-temples',
  torsoColor: '#b7a069',
  sleeveColor: '#b7a069',
  trousersColor: '#988352',
  shoeColor: '#26211d',
  accessories: {
    policeCap: true,
    capColor: '#aa935c',
    badgeColor: '#f2b33d',
    moustache: true,
    foreheadGlasses: true,
    rolledSleeves: true,
    beltColor: '#583721',
  },
};

/** Rohan (late 20s, messy black hair, grey hoodie over white kurta, jeans, phone). */
export const ROHAN_SPEC: CharacterSpec = {
  id: 'rohan',
  displayName: 'Rohan',
  outfitSummary: 'Grey hoodie over white kurta, jeans & phone',
  signatureColor: '#6a717f',
  skinColor: '#c1875c',
  hairColor: '#18181c',
  hairStyle: 'messy-blocks',
  torsoColor: '#6a717f',
  sleeveColor: '#6a717f',
  trousersColor: '#2d4363',
  shoeColor: '#252932',
  accessories: {
    outerLayerColor: '#6a717f',
    innerShirtColor: '#ece7db',
    longKurtaHem: true,
    backpackStrapColor: '#2e2924',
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
