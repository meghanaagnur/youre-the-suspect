/**
 * Custom Player Look Model & Persistence (`client/src/characters/playerLook.ts`)
 *
 * Feature:
 *   Manages the player's customized blocky character (`PlayerLook`): generating
 *   random looks (for default first-visit & RANDOMIZE), resetting to the baseline
 *   gala look, validating and persisting looks in `localStorage` (wrapped in
 *   `try/catch`), and converting any `PlayerLook` into a `CharacterSpec` for
 *   `buildCharacter()`.
 *
 * Use cases:
 *   - Let players skip the Character Creator entirely and still start with a
 *     distinctive, cohesive random character.
 *   - Render the exact same customized player in the Title preview, Character
 *     Creator, Hall, Interrogation Room, and arrest mugshot pipeline.
 */

import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import type {
  CharacterAccessoriesSpec,
  CharacterSpec,
  CustomAccessoryId,
  CustomBottomStyle,
  CustomHairStyle,
  CustomTopStyle,
  PlayerLook,
} from './characterTypes.js';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const VALID_HAIR_STYLES = new Set<CustomHairStyle>(
  CONFIG.CHARACTER_CREATOR.HAIR_STYLES.map((item) => item.id)
);
const VALID_TOP_STYLES = new Set<CustomTopStyle>(
  CONFIG.CHARACTER_CREATOR.TOP_STYLES.map((item) => item.id)
);
const VALID_BOTTOM_STYLES = new Set<CustomBottomStyle>(
  CONFIG.CHARACTER_CREATOR.BOTTOM_STYLES.map((item) => item.id)
);
const VALID_ACCESSORIES = new Set<CustomAccessoryId>(
  CONFIG.CHARACTER_CREATOR.ACCESSORIES.map((item) => item.id)
);

/** Picks a uniform random element from a non-empty readonly array. */
function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** Validates a 6-digit `#rrggbb` hex colour, falling back to `fallback` if invalid. */
function sanitizeHex(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value) ? value.toLowerCase() : fallback;
}

/**
 * Returns the deterministic default player look used by the `RESET` button.
 *
 * @returns Copy of `CONFIG.CHARACTER_CREATOR.DEFAULT_LOOK`.
 */
export function createDefaultPlayerLook(): PlayerLook {
  logCall('playerLook.createDefaultPlayerLook', {});
  return { ...CONFIG.CHARACTER_CREATOR.DEFAULT_LOOK };
}

/**
 * Generates a fresh randomized `PlayerLook` across all creator palettes and styles.
 *
 * @returns Newly randomized `PlayerLook`.
 */
export function createRandomPlayerLook(): PlayerLook {
  const {
    SKIN_SWATCHES,
    HAIR_STYLES,
    HAIR_COLORS,
    TOP_STYLES,
    TOP_QUICK_COLORS,
    BOTTOM_STYLES,
    BOTTOM_QUICK_COLORS,
    ACCESSORIES,
  } = CONFIG.CHARACTER_CREATOR;

  const look: PlayerLook = {
    skinColor: pickRandom(SKIN_SWATCHES).hex,
    hairStyle: pickRandom(HAIR_STYLES).id,
    hairColor: pickRandom(HAIR_COLORS).hex,
    topStyle: pickRandom(TOP_STYLES).id,
    topColor: pickRandom(TOP_QUICK_COLORS),
    bottomStyle: pickRandom(BOTTOM_STYLES).id,
    bottomColor: pickRandom(BOTTOM_QUICK_COLORS),
    accessory: pickRandom(ACCESSORIES).id,
  };

  logCall('playerLook.createRandomPlayerLook', {
    hairStyle: look.hairStyle,
    topStyle: look.topStyle,
    bottomStyle: look.bottomStyle,
    accessory: look.accessory,
  });
  return look;
}

/**
 * Validates and normalizes an untrusted parsed JSON object into a safe `PlayerLook`.
 *
 * @param candidate - Unknown parsed value from `localStorage`.
 * @returns Validated `PlayerLook` or `null` if not a valid object.
 */
function parseStoredLook(candidate: unknown): PlayerLook | null {
  if (!candidate || typeof candidate !== 'object') {
    return null;
  }
  const raw = candidate as Record<string, unknown>;
  const defaults = CONFIG.CHARACTER_CREATOR.DEFAULT_LOOK;

  const hairStyle = VALID_HAIR_STYLES.has(raw.hairStyle as CustomHairStyle)
    ? (raw.hairStyle as CustomHairStyle)
    : null;
  const topStyle = VALID_TOP_STYLES.has(raw.topStyle as CustomTopStyle)
    ? (raw.topStyle as CustomTopStyle)
    : null;
  const bottomStyle = VALID_BOTTOM_STYLES.has(raw.bottomStyle as CustomBottomStyle)
    ? (raw.bottomStyle as CustomBottomStyle)
    : null;
  const accessory = VALID_ACCESSORIES.has(raw.accessory as CustomAccessoryId)
    ? (raw.accessory as CustomAccessoryId)
    : null;

  if (!hairStyle || !topStyle || !bottomStyle || !accessory) {
    return null;
  }

  return {
    skinColor: sanitizeHex(raw.skinColor, defaults.skinColor),
    hairStyle,
    hairColor: sanitizeHex(raw.hairColor, defaults.hairColor),
    topStyle,
    topColor: sanitizeHex(raw.topColor, defaults.topColor),
    bottomStyle,
    bottomColor: sanitizeHex(raw.bottomColor, defaults.bottomColor),
    accessory,
  };
}

/**
 * Loads the player's saved `PlayerLook` from `localStorage` (wrapped in `try/catch`).
 * When no valid look is saved yet, returns a random look so players can skip the
 * creator completely.
 *
 * @returns Saved or freshly randomized `PlayerLook`.
 */
export function loadSavedPlayerLook(): PlayerLook {
  logCall('playerLook.loadSavedPlayerLook', {});
  try {
    const raw = window.localStorage.getItem(CONFIG.CHARACTER_CREATOR.STORAGE_KEY);
    if (raw) {
      const parsed = parseStoredLook(JSON.parse(raw));
      if (parsed) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read / JSON parse errors in restricted environments.
  }
  return createRandomPlayerLook();
}

/**
 * Persists the player's `PlayerLook` in `localStorage`, safely wrapped in `try/catch`.
 *
 * @param look - Custom look to save.
 */
export function savePlayerLook(look: PlayerLook): void {
  logCall('playerLook.savePlayerLook', {
    hairStyle: look.hairStyle,
    topStyle: look.topStyle,
    bottomStyle: look.bottomStyle,
    accessory: look.accessory,
  });
  try {
    window.localStorage.setItem(CONFIG.CHARACTER_CREATOR.STORAGE_KEY, JSON.stringify(look));
  } catch {
    // Ignore storage write errors in private / quota-limited environments.
  }
}

/**
 * Builds a concise human-readable label summarizing the player's customized outfit.
 *
 * @param look - Player's current `PlayerLook`.
 * @returns Short descriptive string (e.g. `"Waiter Vest · Trousers · Glasses"`).
 */
export function describePlayerLook(look: PlayerLook): string {
  const topLabel =
    CONFIG.CHARACTER_CREATOR.TOP_STYLES.find((t) => t.id === look.topStyle)?.label ??
    look.topStyle;
  const bottomLabel =
    CONFIG.CHARACTER_CREATOR.BOTTOM_STYLES.find((b) => b.id === look.bottomStyle)?.label ??
    look.bottomStyle;
  const accLabel =
    CONFIG.CHARACTER_CREATOR.ACCESSORIES.find((a) => a.id === look.accessory)?.label ??
    look.accessory;

  return look.accessory === 'none'
    ? `${topLabel} · ${bottomLabel}`
    : `${topLabel} · ${bottomLabel} · ${accLabel}`;
}

/**
 * Converts a `PlayerLook` into a complete `CharacterSpec` consumed by `buildCharacter()`.
 *
 * @param look - Player's customized appearance choices.
 * @returns `CharacterSpec` ready for 3D rendering and mugshot generation.
 */
export function playerLookToSpec(look: PlayerLook): CharacterSpec {
  logCall('playerLook.playerLookToSpec', {
    hairStyle: look.hairStyle,
    topStyle: look.topStyle,
    bottomStyle: look.bottomStyle,
    accessory: look.accessory,
  });

  const accessories: CharacterAccessoriesSpec = {
    bottomStyle: look.bottomStyle,
  };

  let sleeveColor = look.topColor;
  let shoeColor = '#1c1d22';

  // Top style mapping
  switch (look.topStyle) {
    case 't-shirt':
      accessories.shortSleeves = true;
      break;
    case 'shirt':
      accessories.shirtCollar = true;
      break;
    case 'jacket':
      accessories.outerLayerColor = look.topColor;
      accessories.innerShirtColor = '#ede9df';
      break;
    case 'hoodie':
      accessories.hoodieStyle = true;
      break;
    case 'long-coat':
      accessories.outerLayerColor = look.topColor;
      accessories.innerShirtColor = '#ece7dc';
      accessories.longCoatHem = true;
      break;
    case 'waiter-vest':
      accessories.waiterVest = true;
      accessories.outerLayerColor = look.topColor;
      accessories.innerShirtColor = '#f2eee4';
      sleeveColor = '#f2eee4';
      break;
  }

  // Bottom style shoe pairings
  if (look.bottomStyle === 'jeans') {
    shoeColor = '#dcd6c8';
  } else if (look.bottomStyle === 'skirt') {
    shoeColor = '#282325';
  } else {
    shoeColor = '#191a20';
  }

  // Accessory mapping
  switch (look.accessory) {
    case 'glasses':
      accessories.eyeGlasses = true;
      break;
    case 'cap':
      accessories.casualCapColor = '#232833';
      break;
    case 'scarf':
      accessories.scarfColor = '#f2b33d';
      break;
    case 'earrings':
      accessories.earringsColor = '#f2b33d';
      break;
    case 'bag':
      accessories.shoulderBagColor = '#7d4f2b';
      break;
    case 'none':
      break;
  }

  // Unique deterministic id per look combination so memoized specs rebuild cleanly.
  const id = `custom:${look.skinColor}:${look.hairStyle}:${look.hairColor}:${look.topStyle}:${look.topColor}:${look.bottomStyle}:${look.bottomColor}:${look.accessory}`;

  return {
    id,
    displayName: 'Custom Suspect',
    outfitSummary: describePlayerLook(look),
    signatureColor: look.topColor,
    skinColor: look.skinColor,
    hairColor: look.hairColor,
    hairStyle: look.hairStyle,
    torsoColor: look.topColor,
    sleeveColor,
    trousersColor: look.bottomColor,
    shoeColor,
    accessories,
  };
}
