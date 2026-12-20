/**
 * Station V2 Floor Plan, Collisions & Interactables (`client/src/station/stationLayout.ts`)
 *
 * Feature:
 *   Central geometry coordinates for the streamlined two-space Station V2 layout:
 *   THE HALL (waiting + watching, `Z: 0..6.4`) and THE INTERROGATION ROOM (`Z: -5.6..0`),
 *   separated by ONE huge 6 m glass/mirror wall at `Z = 0` and connected by a single door.
 *
 * Use cases:
 *   - Keep 3D wall/furniture meshes and collision boundaries synchronized from one source.
 *   - Prevent the player character from walking through walls, the long wooden bench,
 *     or the water cooler.
 *   - Surface contextual `[E]` prompts for the town map, bench (`Sit and watch`),
 *     huge glass wall (`Knock on the glass`), and the interrogation room door.
 */

import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';

/** Identifier for every interactive object inside the Station V2 Hall. */
export type StationInteractableId =
  | 'town-map'
  | 'hall-bench'
  | 'glass-wall';

/** Axis-aligned 2D rectangle on the XZ floor plane. */
export interface FloorBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Definition of an interactive station prop, span, or door. */
export interface StationInteractable {
  id: StationInteractableId;
  prompt: string;
  x: number;
  z: number;
  /** Optional horizontal span `[minX..maxX]` for wide interactables like the 6 m glass or long bench. */
  minX?: number;
  maxX?: number;
}

/** Walkable Hall interior floor bounds (waiting + watching space facing the glass wall). */
export const HALL_BOUNDS: FloorBounds = {
  minX: -4.2,
  maxX: 4.2,
  minZ: 0.12,
  maxZ: 6.4,
};

/** Interrogation Room interior bounds (brightly lit room directly across the glass wall). */
export const INTERROGATION_ROOM_BOUNDS: FloorBounds = {
  minX: -4.2,
  maxX: 4.2,
  minZ: -5.6,
  maxZ: -0.12,
};

/** Long wooden bench in the Hall facing the huge glass wall. */
export const HALL_BENCH_OBSTACLE: FloorBounds = {
  minX: -2.25,
  maxX: 1.05,
  minZ: 3.22,
  maxZ: 3.92,
};

/** Precinct water cooler tucked against the East Hall wall, clear of the interrogation door threshold. */
export const WATER_COOLER_OBSTACLE: FloorBounds = {
  minX: 3.45,
  maxX: 4.2,
  minZ: 2.34,
  maxZ: 2.97,
};

/** Interactive Station V2 objects in world XZ coordinates. */
export const STATION_INTERACTABLES: readonly StationInteractable[] = [
  {
    id: 'town-map',
    prompt: '[E] Study museum floor plan',
    x: -3.55,
    z: 3.05,
  },
  {
    id: 'hall-bench',
    prompt: '[E] Sit and watch',
    x: -0.6,
    z: 3.1,
    minX: -1.8,
    maxX: 0.9,
  },
  {
    id: 'glass-wall',
    prompt: '[E] Knock on the glass',
    x: -0.6,
    z: 0.35,
    minX: -3.3,
    maxX: 2.1,
  },
] as const;

/**
 * Computes horizontal distance in meters from `(x, z)` to the huge 6 m glass wall segment.
 * Used for proximity eavesdrop subtitles anywhere within ~3 m of the glass.
 *
 * @param x - Player world X coordinate.
 * @param z - Player world Z coordinate.
 * @returns Euclidean distance in meters to the nearest point on the glass wall.
 */
export function distanceToGlassWall(x: number, z: number): number {
  const halfW = CONFIG.MIRROR.PANE_WIDTH / 2;
  const minX = CONFIG.MIRROR.PANE_CENTER_X - halfW;
  const maxX = CONFIG.MIRROR.PANE_CENTER_X + halfW;
  const clampedX = Math.max(minX, Math.min(maxX, x));
  return Math.hypot(clampedX - x, 0 - z);
}

/**
 * Computes horizontal distance in meters from `(x, z)` to the single Interrogation Room door.
 * Used for proximity eavesdrop subtitles (no sound passes through the glass).
 *
 * @param x - Player world X coordinate.
 * @param z - Player world Z coordinate.
 * @returns Euclidean distance in meters on the XZ plane.
 */
export function distanceToInterrogationDoor(x: number, z: number): number {
  return Math.hypot(
    x - CONFIG.EAVESDROP.DOOR_POSITION.x,
    z - CONFIG.EAVESDROP.DOOR_POSITION.z
  );
}

/**
 * Checks whether a point `(x, z)` lies strictly inside a floor rectangle inset by `padding`.
 *
 * @param x - World X position.
 * @param z - World Z position.
 * @param bounds - Floor rectangle bounds.
 * @param padding - Player radius inset distance.
 * @returns True if inside the inset bounds.
 */
function isInsideBounds(x: number, z: number, bounds: FloorBounds, padding: number): boolean {
  return (
    x >= bounds.minX + padding &&
    x <= bounds.maxX - padding &&
    z >= bounds.minZ + padding &&
    z <= bounds.maxZ - padding
  );
}

/**
 * Checks whether a point `(x, z)` collides with a solid obstacle expanded by `padding`.
 *
 * @param x - World X position.
 * @param z - World Z position.
 * @param obstacle - Solid furniture AABB.
 * @param padding - Player collision radius.
 * @returns True if overlapping the obstacle.
 */
function hitsObstacle(x: number, z: number, obstacle: FloorBounds, padding: number): boolean {
  return (
    x > obstacle.minX - padding &&
    x < obstacle.maxX + padding &&
    z > obstacle.minZ - padding &&
    z < obstacle.maxZ + padding
  );
}

/**
 * Determines whether the player character can occupy `(x, z)` inside the Hall
 * without clipping walls, the long wooden bench, or the water cooler.
 *
 * @param x - Candidate world X coordinate.
 * @param z - Candidate world Z coordinate.
 * @param radius - Player collision radius.
 * @returns True if the position is walkable.
 */
export function isPointWalkable(x: number, z: number, radius: number): boolean {
  if (hitsObstacle(x, z, HALL_BENCH_OBSTACLE, radius)) {
    return false;
  }
  if (hitsObstacle(x, z, WATER_COOLER_OBSTACLE, radius)) {
    return false;
  }
  return isInsideBounds(x, z, HALL_BOUNDS, radius);
}

/**
 * Resolves candidate movement `(dx, dz)` with independent X/Z wall sliding.
 *
 * @param currentX - Current world X position.
 * @param currentZ - Current world Z position.
 * @param dx - Desired X displacement for this frame.
 * @param dz - Desired Z displacement for this frame.
 * @param radius - Player collision radius.
 * @returns Collision-resolved `{ x, z }` position.
 */
export function resolvePlayerMovement(
  currentX: number,
  currentZ: number,
  dx: number,
  dz: number,
  radius: number
): { x: number; z: number } {
  let nextX = currentX;
  let nextZ = currentZ;

  if (dx !== 0 && isPointWalkable(currentX + dx, currentZ, radius)) {
    nextX = currentX + dx;
  }
  if (dz !== 0 && isPointWalkable(nextX, currentZ + dz, radius)) {
    nextZ = currentZ + dz;
  }

  return { x: nextX, z: nextZ };
}

/**
 * Computes horizontal distance from `(x, z)` to a point or horizontal-span interactable.
 *
 * @param x - Player world X coordinate.
 * @param z - Player world Z coordinate.
 * @param item - Target `StationInteractable`.
 * @returns Distance in meters.
 */
function distanceToInteractable(x: number, z: number, item: StationInteractable): number {
  const clampedX =
    item.minX !== undefined && item.maxX !== undefined
      ? Math.max(item.minX, Math.min(item.maxX, x))
      : item.x;
  return Math.hypot(clampedX - x, item.z - z);
}

/**
 * Finds the closest interactive Station V2 object within `maxDistance` of the player.
 *
 * @param x - Player world X coordinate.
 * @param z - Player world Z coordinate.
 * @param maxDistance - Interaction radius from central config.
 * @param glassKnockActive - Whether the 6 m glass knock window is currently open.
 * @returns Nearest `StationInteractable` or `null` if none are in range.
 */
export function findNearestInteractable(
  x: number,
  z: number,
  maxDistance: number,
  glassKnockActive = false
): StationInteractable | null {
  let nearest: StationInteractable | null = null;
  let nearestDist = maxDistance;

  for (const item of STATION_INTERACTABLES) {
    if (item.id === 'glass-wall' && !glassKnockActive) {
      continue;
    }
    const dist = distanceToInteractable(x, z, item);
    if (dist <= nearestDist) {
      nearest = item;
      nearestDist = dist;
    }
  }

  return nearest;
}

/**
 * Helper to log layout initialization once during scene mount.
 */
export function logStationLayoutReady(): void {
  logCall('stationLayout.ready', {
    version: 'v2',
    interactableCount: STATION_INTERACTABLES.length,
  });
}
