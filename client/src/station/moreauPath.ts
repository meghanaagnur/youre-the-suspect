/**
 * Inspector Moreau Turn-Walk-Turn Path Controller (`client/src/station/moreauPath.ts`)
 *
 * Feature:
 *   Replaces sideways sin-wave strafing with a grounded finite-state walker around
 *   Moreau's side of the interrogation table. Before moving, Moreau turns in place
 *   to face his walking direction, walks forward at `1.0 m/s` with a synced walk cycle,
 *   and turns back to face the player before leaning on the table with both hands.
 *
 * Use cases:
 *   - Tier 3 (`Prime suspect`): paces cleanly around the chair behind the West side of
 *     the table, pausing at the north and south corners to lean in toward the suspect.
 *   - Tier 4 (`Final warning` / `arrest`): walks out of the chair, steps beside the
 *     table edge, turns to face the player, and leans forward intensely over the handcuffs.
 */

import { CONFIG } from '../../../shared/config.js';

/** Waypoint along Moreau's West-side pacing loop around his chair & table edge. */
interface MoreauWaypoint {
  x: number;
  z: number;
  /** Seconds to pause facing the player with a table-lean stance (`0` = pass straight through). */
  pauseSeconds: number;
  /** Whether to brace hands on the table edge while paused at this waypoint. */
  leanOnTable: boolean;
}

/** Finite-state locomotion phase. */
export type MoreauWalkerPhase =
  | 'turning-to-walk'
  | 'walking'
  | 'turning-to-player'
  | 'pausing';

/** Mutable walker state owned by `InterrogationInspector` across animation frames. */
export interface MoreauWalkerState {
  x: number;
  z: number;
  rotY: number;
  waypointIndex: number;
  phase: MoreauWalkerPhase;
  pauseRemaining: number;
}

/** Frame output consumed by `updateCharacterAnimation()`. */
export interface MoreauWalkerFrame {
  x: number;
  z: number;
  rotY: number;
  mode: 'idle' | 'walk' | 'talk';
  speed: number;
  tableLean: boolean;
}

/** Ordered loop keeping Moreau clear of his chair (`-1.52, -2.65`) and the table (`X >= -1.19`). */
export const MOREAU_PACING_WAYPOINTS: readonly MoreauWaypoint[] = [
  { x: -1.44, z: -3.42, pauseSeconds: 3.2, leanOnTable: true },
  { x: -1.96, z: -3.42, pauseSeconds: 0, leanOnTable: false },
  { x: -1.96, z: -1.92, pauseSeconds: 0, leanOnTable: false },
  { x: -1.44, z: -1.92, pauseSeconds: 3.2, leanOnTable: true },
  { x: -1.96, z: -1.92, pauseSeconds: 0, leanOnTable: false },
  { x: -1.96, z: -3.42, pauseSeconds: 0, leanOnTable: false },
];

/** Stand-off spot beside the table edge facing the player for Tier 4 / closing drama. */
export const MOREAU_FINAL_STAND_SPOT = { x: -1.44, z: -2.02 } as const;

/** Yaw facing `+X` straight across the table toward the seated player. */
const PLAYER_FACING_YAW = Math.PI / 2;

/** Normalizes angle delta into `[-π, π]`. */
function shortestAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Rotates `current` toward `target` by at most `maxStep` radians. */
function stepAngleToward(current: number, target: number, maxStep: number): {
  next: number;
  arrived: boolean;
} {
  const diff = shortestAngleDiff(target, current);
  if (Math.abs(diff) <= maxStep) {
    return { next: target, arrived: true };
  }
  return { next: current + Math.sign(diff) * maxStep, arrived: false };
}

/**
 * Creates a fresh `MoreauWalkerState` positioned at Moreau's chair edge facing the player.
 *
 * @returns Initialized walker state.
 */
export function createMoreauWalkerState(): MoreauWalkerState {
  return {
    x: -1.52,
    z: -2.65,
    rotY: PLAYER_FACING_YAW,
    waypointIndex: 0,
    phase: 'turning-to-walk',
    pauseRemaining: 0,
  };
}

/**
 * Advances Moreau one frame using strict turn-in-place -> forward walk -> turn-to-player rules.
 * Never strafes or slides sideways.
 *
 * @param walker - Mutable walker state.
 * @param dt - Clamped frame delta in seconds.
 * @param targetOverride - Optional single target spot (e.g., Tier 4 stand-off spot); loops pacing when omitted.
 * @param isLiveTalking - True when Gemini Live audio is actively playing.
 * @returns Next transform and procedural animation flags.
 */
export function stepMoreauWalker(
  walker: MoreauWalkerState,
  dt: number,
  targetOverride: { x: number; z: number; leanOnTable: boolean } | null,
  isLiveTalking: boolean
): MoreauWalkerFrame {
  const walkSpeed = CONFIG.CHARACTERS.MOREAU_WALK_SPEED;
  const turnSpeed = CONFIG.CHARACTERS.MOREAU_TURN_SPEED;
  const wp: MoreauWaypoint = targetOverride
    ? { x: targetOverride.x, z: targetOverride.z, pauseSeconds: 999, leanOnTable: targetOverride.leanOnTable }
    : MOREAU_PACING_WAYPOINTS[walker.waypointIndex];

  const dx = wp.x - walker.x;
  const dz = wp.z - walker.z;
  const dist = Math.hypot(dx, dz);

  // If holding at the final stand-off spot and already close, transition cleanly to face/lean.
  if (targetOverride && dist <= 0.05 && walker.phase !== 'pausing' && walker.phase !== 'turning-to-player') {
    walker.x = wp.x;
    walker.z = wp.z;
    walker.phase = 'turning-to-player';
  }

  switch (walker.phase) {
    case 'turning-to-walk': {
      if (dist <= 0.05) {
        walker.x = wp.x;
        walker.z = wp.z;
        walker.phase = wp.pauseSeconds > 0 ? 'turning-to-player' : 'walking';
        break;
      }
      const desiredYaw = Math.atan2(dx, dz);
      const turned = stepAngleToward(walker.rotY, desiredYaw, turnSpeed * dt);
      walker.rotY = turned.next;
      if (turned.arrived) {
        walker.phase = 'walking';
      }
      return {
        x: walker.x,
        z: walker.z,
        rotY: walker.rotY,
        mode: isLiveTalking ? 'talk' : 'idle',
        speed: 0,
        tableLean: false,
      };
    }

    case 'walking': {
      const desiredYaw = Math.atan2(dx, dz);
      const maxMove = walkSpeed * dt;
      if (dist <= maxMove + 0.02) {
        walker.x = wp.x;
        walker.z = wp.z;
        if (wp.pauseSeconds > 0) {
          walker.phase = 'turning-to-player';
          walker.pauseRemaining = wp.pauseSeconds;
        } else {
          walker.waypointIndex = (walker.waypointIndex + 1) % MOREAU_PACING_WAYPOINTS.length;
          walker.phase = 'turning-to-walk';
        }
        return {
          x: walker.x,
          z: walker.z,
          rotY: walker.rotY,
          mode: 'idle',
          speed: 0,
          tableLean: false,
        };
      }
      // Always advance strictly along the facing heading (zero sideways drift).
      walker.rotY = stepAngleToward(walker.rotY, desiredYaw, turnSpeed * dt * 1.4).next;
      walker.x += Math.sin(walker.rotY) * maxMove;
      walker.z += Math.cos(walker.rotY) * maxMove;
      return {
        x: walker.x,
        z: walker.z,
        rotY: walker.rotY,
        mode: 'walk',
        speed: 1.9,
        tableLean: false,
      };
    }

    case 'turning-to-player': {
      const turned = stepAngleToward(walker.rotY, PLAYER_FACING_YAW, turnSpeed * dt);
      walker.rotY = turned.next;
      if (turned.arrived) {
        walker.phase = 'pausing';
        walker.pauseRemaining = wp.pauseSeconds;
      }
      return {
        x: walker.x,
        z: walker.z,
        rotY: walker.rotY,
        mode: isLiveTalking ? 'talk' : 'idle',
        speed: 0,
        tableLean: false,
      };
    }

    case 'pausing': {
      if (!targetOverride) {
        walker.pauseRemaining -= dt;
        if (walker.pauseRemaining <= 0) {
          walker.waypointIndex = (walker.waypointIndex + 1) % MOREAU_PACING_WAYPOINTS.length;
          walker.phase = 'turning-to-walk';
        }
      }
      return {
        x: walker.x,
        z: walker.z,
        rotY: PLAYER_FACING_YAW,
        mode: isLiveTalking ? 'talk' : 'idle',
        speed: 0,
        tableLean: wp.leanOnTable,
      };
    }
  }

  return {
    x: walker.x,
    z: walker.z,
    rotY: walker.rotY,
    mode: isLiveTalking ? 'talk' : 'idle',
    speed: 0,
    tableLean: false,
  };
}
