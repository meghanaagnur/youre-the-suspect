/**
 * Station Floor Plan, Collisions & Interactables (`client/src/station/stationLayout.ts`)
 *
 * Feature:
 *   Central geometry coordinates for the walkable 3D police station (Waiting Area,
 *   Hallway, and Interrogation Room), simple axis-aligned collision helpers, and
 *   nearest interactive object lookup.
 *
 * Use cases:
 *   - Keep 3D wall/furniture meshes and collision boundaries synchronized from one source.
 *   - Prevent the player capsule from walking through walls or the waiting-area bench.
 *   - Surface contextual `[E]` prompts using `CONFIG.STATION.INTERACTION_DISTANCE`.
 */

import { logCall } from '../utils/logger.js';

/** Identifier for every interactive object inside the 3D station. */
export type StationInteractableId =
  | 'town-map'
  | 'evidence-door'
  | 'observation-door'
  | 'observation-exit'
  | 'observation-glass'
  | 'interrogation-01-door'
  | 'interrogation-door';

/** Axis-aligned 2D rectangle on the XZ floor plane. */
export interface FloorBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Definition of an interactive station prop or door. */
export interface StationInteractable {
  id: StationInteractableId;
  prompt: string;
  x: number;
  z: number;
}

/** Waiting Area interior floor bounds. */
export const WAITING_AREA_BOUNDS: FloorBounds = {
  minX: -4.5,
  maxX: 4.5,
  minZ: 2.0,
  maxZ: 9.6,
};

/** Short Hallway connecting Waiting Area to Interrogation Rooms 01 and 02. */
export const HALLWAY_BOUNDS: FloorBounds = {
  minX: -2.6,
  maxX: 2.6,
  minZ: -4.0,
  maxZ: 2.0,
};

/** Interrogation Room interior bounds (camera view / seated scene only). */
export const INTERROGATION_ROOM_BOUNDS: FloorBounds = {
  minX: -4.0,
  maxX: 4.0,
  minZ: -10.0,
  maxZ: -4.0,
};

/** Small dark Observation Room off the west hallway overlooking Room 01. */
export const OBSERVATION_ROOM_BOUNDS: FloorBounds = {
  minX: -5.7,
  maxX: -2.9,
  minZ: -7.3,
  maxZ: -3.5,
};

/** Solid desk obstacle inside the Observation Room. */
export const OBSERVATION_DESK_OBSTACLE: FloorBounds = {
  minX: -5.55,
  maxX: -4.45,
  minZ: -6.55,
  maxZ: -5.25,
};

/** Wooden bench obstacle tucked against the East hallway wall. */
export const HALLWAY_BENCH_OBSTACLE: FloorBounds = {
  minX: 1.98,
  maxX: 2.6,
  minZ: -2.4,
  maxZ: -0.7,
};

/** Water cooler obstacle tucked against the East hallway wall. */
export const WATER_COOLER_OBSTACLE: FloorBounds = {
  minX: 2.0,
  maxX: 2.6,
  minZ: 0.55,
  maxZ: 1.15,
};

/** Solid bench obstacle inside the Waiting Area. */
export const BENCH_OBSTACLE: FloorBounds = {
  minX: -3.3,
  maxX: -1.3,
  minZ: 5.8,
  maxZ: 6.6,
};

/** Interactive station props and doors in world XZ coordinates. */
export const STATION_INTERACTABLES: readonly StationInteractable[] = [
  {
    id: 'town-map',
    prompt: '[E] Study the map',
    x: 3.7,
    z: 5.2,
  },
  {
    id: 'evidence-door',
    prompt: '[E] Evidence room (locked)',
    x: -2.05,
    z: -0.5,
  },
  {
    id: 'observation-door',
    prompt: '[E] Enter observation room',
    x: -2.05,
    z: -2.25,
  },
  {
    id: 'observation-exit',
    prompt: '[E] Return to hallway',
    x: -3.55,
    z: -3.95,
  },
  {
    id: 'observation-glass',
    prompt: '[E] Watch through glass',
    x: -3.35,
    z: -5.65,
  },
  {
    id: 'interrogation-01-door',
    prompt: '[E] Knock',
    x: -1.3,
    z: -3.2,
  },
  {
    id: 'interrogation-door',
    prompt: '[E] Enter interrogation room',
    x: 1.3,
    z: -3.2,
  },
] as const;

/**
 * Computes horizontal distance in meters from `(x, z)` to Door 01 center.
 *
 * @param x - Player world X coordinate.
 * @param z - Player world Z coordinate.
 * @returns Euclidean distance in meters on the XZ plane.
 */
export function distanceToDoor01(x: number, z: number): number {
  return Math.hypot(x - -1.3, z - -3.88);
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
 * Determines whether the player capsule center can occupy `(x, z)` without clipping
 * walls or furniture.
 *
 * @param x - Candidate world X coordinate.
 * @param z - Candidate world Z coordinate.
 * @param radius - Player capsule collision radius.
 * @returns True if the position is walkable.
 */
/**
 * Checks whether `(x, z)` lies inside the small Observation Room bounds.
 *
 * @param x - World X position.
 * @param z - World Z position.
 * @returns True if inside the Observation Room.
 */
export function isInsideObservationRoom(x: number, z: number): boolean {
  return (
    x >= OBSERVATION_ROOM_BOUNDS.minX &&
    x <= OBSERVATION_ROOM_BOUNDS.maxX &&
    z >= OBSERVATION_ROOM_BOUNDS.minZ &&
    z <= OBSERVATION_ROOM_BOUNDS.maxZ
  );
}

export function isPointWalkable(x: number, z: number, radius: number): boolean {
  if (hitsObstacle(x, z, BENCH_OBSTACLE, radius)) {
    return false;
  }
  if (hitsObstacle(x, z, OBSERVATION_DESK_OBSTACLE, radius)) {
    return false;
  }
  if (hitsObstacle(x, z, HALLWAY_BENCH_OBSTACLE, radius)) {
    return false;
  }
  if (hitsObstacle(x, z, WATER_COOLER_OBSTACLE, radius)) {
    return false;
  }

  const inWaiting = isInsideBounds(x, z, WAITING_AREA_BOUNDS, radius);
  const inHallway = isInsideBounds(x, z, HALLWAY_BOUNDS, radius);
  const inObservation = isInsideBounds(x, z, OBSERVATION_ROOM_BOUNDS, radius);
  // Allow smooth crossing right across the open doorway strip at Z = 2.0.
  const inDoorway =
    x >= HALLWAY_BOUNDS.minX + radius &&
    x <= HALLWAY_BOUNDS.maxX - radius &&
    z >= HALLWAY_BOUNDS.maxZ - radius - 0.1 &&
    z <= WAITING_AREA_BOUNDS.minZ + radius + 0.1;

  return inWaiting || inHallway || inDoorway || inObservation;
}

/**
 * Resolves candidate movement `(dx, dz)` with independent X/Z wall sliding.
 *
 * @param currentX - Current world X position.
 * @param currentZ - Current world Z position.
 * @param dx - Desired X displacement for this frame.
 * @param dz - Desired Z displacement for this frame.
 * @param radius - Player capsule collision radius.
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
 * Finds the closest interactive station object within `maxDistance` of the player.
 *
 * @param x - Player world X coordinate.
 * @param z - Player world Z coordinate.
 * @param maxDistance - Interaction radius from central config.
 * @returns Nearest `StationInteractable` or `null` if none are in range.
 */
export function findNearestInteractable(
  x: number,
  z: number,
  maxDistance: number
): StationInteractable | null {
  let nearest: StationInteractable | null = null;
  let nearestDist = maxDistance;

  for (const item of STATION_INTERACTABLES) {
    const dist = Math.hypot(item.x - x, item.z - z);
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
    interactableCount: STATION_INTERACTABLES.length,
  });
}
