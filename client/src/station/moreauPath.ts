/**
 * Inspector Moreau Behind-Chair Walker (`client/src/station/moreauPath.ts`)
 *
 * Feature:
 *   Keeps Inspector Moreau strictly on his side behind his chair (`X <= -2.18` when
 *   standing/pacing behind the backrest and draped trench coat). Always turns in place
 *   to face his walking direction, walks forward at `0.85 m/s` with a synced leg/arm
 *   stride, and turns back to face the player before resting or leaning on the chair back.
 *
 * Use cases:
 *   - Suspicious (`30..59`): walks cleanly around the south side of his chair to
 *     `MOREAU_BEHIND_CHAIR_CENTER`, turns toward the player, and rests both hands on the backrest.
 *   - Angry (`60+` or closing drama): paces slowly left and right behind the chair
 *     (2–3 steps each way), turning before every move, then pauses centered behind the
 *     chair leaning forward over the backrest toward the player.
 */

import { CONFIG } from '../../../shared/config.js';

/** Waypoint behind Moreau's chair (strictly clear of backrest and trench coat). */
interface MoreauWaypoint {
  x: number;
  z: number;
  /** Seconds to pause facing the player (`0` = pass straight through). */
  pauseSeconds: number;
  /** Whether to lean firmly over the chair back while paused at this waypoint. */
  leanOverChair: boolean;
  /** Whether to rest hands calmly on the chair back while paused here. */
  restOnChair: boolean;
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
  /** Initial exit steps so standing up from the chair NEVER clips through the backrest. */
  exitStage: 0 | 1 | 2;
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
  chairRest: boolean;
  chairLean: boolean;
}

/** Seated chair center coordinates. */
export const MOREAU_CHAIR_SEAT = { x: -1.52, z: -2.65 } as const;

/** Safe standing spot centered directly behind Moreau's chair & trench coat. */
export const MOREAU_BEHIND_CHAIR_CENTER = { x: -2.22, z: -2.65 } as const;

/** Step-out waypoints routing cleanly around the south side of his chair. */
const MOREAU_CHAIR_EXIT_WAYPOINT = { x: -1.52, z: -2.02 } as const;
const MOREAU_BEHIND_ENTRY_WAYPOINT = { x: -2.22, z: -2.02 } as const;

/** Slow left/right pacing loop strictly behind the chair (2–3 steps each way). */
export const MOREAU_ANGRY_PACE_WAYPOINTS: readonly MoreauWaypoint[] = [
  { x: -2.26, z: -3.45, pauseSeconds: 1.4, leanOverChair: false, restOnChair: false },
  { x: -2.22, z: -2.65, pauseSeconds: 3.4, leanOverChair: true, restOnChair: false },
  { x: -2.26, z: -1.85, pauseSeconds: 1.4, leanOverChair: false, restOnChair: false },
  { x: -2.22, z: -2.65, pauseSeconds: 3.4, leanOverChair: true, restOnChair: false },
];

/** Yaw facing `+X` straight across the chair and table toward the seated player. */
const PLAYER_FACING_YAW = Math.PI / 2;

/** Normalizes angle delta into `[-π, π]`. */
function shortestAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Rotates `current` toward `target` by at most `maxStep` radians. */
function stepAngleToward(
  current: number,
  target: number,
  maxStep: number
): { next: number; arrived: boolean } {
  const diff = shortestAngleDiff(target, current);
  if (Math.abs(diff) <= maxStep) {
    return { next: target, arrived: true };
  }
  return { next: current + Math.sign(diff) * maxStep, arrived: false };
}

/**
 * Creates a fresh `MoreauWalkerState` starting at the chair seat before stepping out
 * cleanly around the south side of the chair.
 *
 * @returns Initialized walker state.
 */
export function createMoreauWalkerState(): MoreauWalkerState {
  return {
    x: MOREAU_CHAIR_SEAT.x,
    z: MOREAU_CHAIR_SEAT.z,
    rotY: PLAYER_FACING_YAW,
    exitStage: 0,
    waypointIndex: 0,
    phase: 'turning-to-walk',
    pauseRemaining: 0,
  };
}

/**
 * Advances Moreau one frame using strict turn-in-place -> forward walk -> turn-to-player rules.
 * Never strafes, never slides sideways, and never clips through his chair.
 *
 * @param walker - Mutable walker state.
 * @param dt - Clamped frame delta in seconds.
 * @param stance - `'suspicious'` holds behind chair resting hands; `'angry'` paces left/right & leans over chair back.
 * @param isLiveTalking - True when Gemini Live audio is actively playing.
 * @returns Next world transform and procedural animation flags.
 */
export function stepMoreauWalker(
  walker: MoreauWalkerState,
  dt: number,
  stance: 'suspicious' | 'angry',
  isLiveTalking: boolean
): MoreauWalkerFrame {
  const walkSpeed = CONFIG.CHARACTERS.MOREAU_WALK_SPEED;
  const turnSpeed = CONFIG.CHARACTERS.MOREAU_TURN_SPEED;

  // Determine active target waypoint (routing around chair south side first when leaving seat).
  let wp: MoreauWaypoint;
  let isExitStep = false;
  if (walker.exitStage === 0) {
    isExitStep = true;
    wp = {
      x: MOREAU_CHAIR_EXIT_WAYPOINT.x,
      z: MOREAU_CHAIR_EXIT_WAYPOINT.z,
      pauseSeconds: 0,
      leanOverChair: false,
      restOnChair: false,
    };
  } else if (walker.exitStage === 1) {
    isExitStep = true;
    wp = {
      x: MOREAU_BEHIND_ENTRY_WAYPOINT.x,
      z: MOREAU_BEHIND_ENTRY_WAYPOINT.z,
      pauseSeconds: 0,
      leanOverChair: false,
      restOnChair: false,
    };
  } else if (stance === 'suspicious') {
    wp = {
      x: MOREAU_BEHIND_CHAIR_CENTER.x,
      z: MOREAU_BEHIND_CHAIR_CENTER.z,
      pauseSeconds: 999,
      leanOverChair: false,
      restOnChair: true,
    };
  } else {
    wp = MOREAU_ANGRY_PACE_WAYPOINTS[walker.waypointIndex];
  }

  const dx = wp.x - walker.x;
  const dz = wp.z - walker.z;
  const dist = Math.hypot(dx, dz);

  // If switching from angry pacing back to suspicious rest while already behind the chair, go straight to center.
  if (
    !isExitStep &&
    stance === 'suspicious' &&
    dist <= 0.05 &&
    walker.phase !== 'pausing' &&
    walker.phase !== 'turning-to-player'
  ) {
    walker.x = wp.x;
    walker.z = wp.z;
    walker.phase = 'turning-to-player';
  } else if (
    !isExitStep &&
    stance === 'suspicious' &&
    walker.phase === 'pausing' &&
    dist > 0.08
  ) {
    walker.phase = 'turning-to-walk';
  }

  switch (walker.phase) {
    case 'turning-to-walk': {
      if (dist <= 0.05) {
        walker.x = wp.x;
        walker.z = wp.z;
        if (isExitStep) {
          walker.exitStage = (walker.exitStage + 1) as 0 | 1 | 2;
        } else {
          walker.phase = wp.pauseSeconds > 0 ? 'turning-to-player' : 'walking';
        }
        return {
          x: walker.x,
          z: walker.z,
          rotY: walker.rotY,
          mode: isLiveTalking ? 'talk' : 'idle',
          speed: 0,
          chairRest: false,
          chairLean: false,
        };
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
        chairRest: false,
        chairLean: false,
      };
    }

    case 'walking': {
      const desiredYaw = Math.atan2(dx, dz);
      const maxMove = walkSpeed * dt;
      if (dist <= maxMove + 0.025) {
        walker.x = wp.x;
        walker.z = wp.z;
        if (isExitStep) {
          walker.exitStage = (walker.exitStage + 1) as 0 | 1 | 2;
          walker.phase = 'turning-to-walk';
        } else if (wp.pauseSeconds > 0) {
          walker.phase = 'turning-to-player';
          walker.pauseRemaining = wp.pauseSeconds;
        } else {
          walker.waypointIndex = (walker.waypointIndex + 1) % MOREAU_ANGRY_PACE_WAYPOINTS.length;
          walker.phase = 'turning-to-walk';
        }
        return {
          x: walker.x,
          z: walker.z,
          rotY: walker.rotY,
          mode: 'idle',
          speed: 0,
          chairRest: false,
          chairLean: false,
        };
      }
      // Strictly forward locomotion along facing heading (zero sideways drift).
      walker.rotY = stepAngleToward(walker.rotY, desiredYaw, turnSpeed * dt * 1.4).next;
      walker.x += Math.sin(walker.rotY) * maxMove;
      walker.z += Math.cos(walker.rotY) * maxMove;
      return {
        x: walker.x,
        z: walker.z,
        rotY: walker.rotY,
        mode: 'walk',
        speed: 1.75,
        chairRest: false,
        chairLean: false,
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
        chairRest: false,
        chairLean: false,
      };
    }

    case 'pausing': {
      if (stance === 'angry') {
        walker.pauseRemaining -= dt;
        if (walker.pauseRemaining <= 0) {
          walker.waypointIndex = (walker.waypointIndex + 1) % MOREAU_ANGRY_PACE_WAYPOINTS.length;
          walker.phase = 'turning-to-walk';
        }
      }
      return {
        x: walker.x,
        z: walker.z,
        rotY: PLAYER_FACING_YAW,
        mode: isLiveTalking ? 'talk' : 'idle',
        speed: 0,
        chairRest: wp.restOnChair,
        chairLean: wp.leanOverChair,
      };
    }
  }
}
