/**
 * Station Input-Mode State Machine (`client/src/station/stationStateMachine.ts`)
 *
 * Feature:
 *   Single source of truth governing player input modes inside the Station V2
 *   3D police station: `EXPLORING`, `INTERROGATION`, and `TRANSITION`, plus
 *   map modal, seated bench watching view, and locked-door toast state.
 *
 * Use cases:
 *   - Ensure WASD/Arrows and `E` only work in `EXPLORING` mode (and disable WASD while
 *     seated on the Hall bench watching through the 6 m glass wall).
 *   - Disable station movement/interaction completely during `TRANSITION` fades and `INTERROGATION`.
 *   - Allow `Space` and `Enter` to pass cleanly to the unmodified interrogation Push-to-Talk UI
 *     ONLY when `mode === 'INTERROGATION'`.
 */

import { logCall } from '../utils/logger.js';

/** Mutually exclusive input modes for the walkable station shell. */
export type StationInputMode = 'EXPLORING' | 'INTERROGATION' | 'TRANSITION';

/** Pending fade target executed midway through a `TRANSITION` fade curtain. */
export type StationPendingTransition =
  | 'enter-interrogation'
  | 'leave-interrogation'
  | null;

/** Serializable state for the station input-mode state machine. */
export interface StationMachineState {
  mode: StationInputMode;
  isMapOpen: boolean;
  isSeatedOnBench: boolean;
  lockedMessage: string | null;
  fadeVisible: boolean;
  pendingTransition: StationPendingTransition;
}

/** Discriminated union of all valid station state machine transitions. */
export type StationMachineAction =
  | { type: 'OPEN_MAP' }
  | { type: 'CLOSE_MAP' }
  | { type: 'SIT_ON_BENCH' }
  | { type: 'STAND_FROM_BENCH' }
  | { type: 'SHOW_LOCKED_MESSAGE'; message: string }
  | { type: 'CLEAR_LOCKED_MESSAGE' }
  | { type: 'START_ENTER_INTERROGATION' }
  | { type: 'COMPLETE_ENTER_INTERROGATION' }
  | { type: 'START_LEAVE_INTERROGATION' }
  | { type: 'COMPLETE_LEAVE_INTERROGATION' }
  | { type: 'FINISH_FADE_IN' };

/**
 * Creates the initial station machine state in `EXPLORING` mode.
 *
 * @returns Fresh `StationMachineState`.
 */
export function createInitialStationMachineState(): StationMachineState {
  logCall('stationStateMachine.createInitialStationMachineState', {});
  return {
    mode: 'EXPLORING',
    isMapOpen: false,
    isSeatedOnBench: false,
    lockedMessage: null,
    fadeVisible: false,
    pendingTransition: null,
  };
}

/**
 * Checks whether WASD / Arrow movement is currently permitted.
 *
 * @param state - Current station machine state.
 * @returns True only while exploring with the town map closed and not seated on the bench.
 */
export function canMove(state: StationMachineState): boolean {
  return state.mode === 'EXPLORING' && !state.isMapOpen && !state.isSeatedOnBench;
}

/**
 * Checks whether pressing `E` to interact is currently permitted.
 *
 * @param state - Current station machine state.
 * @returns True only in `EXPLORING` mode.
 */
export function canInteract(state: StationMachineState): boolean {
  return state.mode === 'EXPLORING';
}

/**
 * Checks whether the station is currently fading between scenes.
 *
 * @param state - Current station machine state.
 * @returns True in `TRANSITION` mode.
 */
export function isTransitioning(state: StationMachineState): boolean {
  return state.mode === 'TRANSITION';
}

/**
 * Checks whether the player is seated inside the interrogation room.
 *
 * @param state - Current station machine state.
 * @returns True in `INTERROGATION` mode.
 */
export function isInterrogationMode(state: StationMachineState): boolean {
  return state.mode === 'INTERROGATION';
}

/**
 * Pure reducer transitioning the station input-mode state machine.
 *
 * @param state - Current `StationMachineState`.
 * @param action - Transition event to apply.
 * @returns Next immutable `StationMachineState`.
 */
export function stationStateReducer(
  state: StationMachineState,
  action: StationMachineAction
): StationMachineState {
  logCall('stationStateMachine.reducer', { action: action.type, fromMode: state.mode });

  switch (action.type) {
    case 'OPEN_MAP':
      if (state.mode !== 'EXPLORING') return state;
      return { ...state, isMapOpen: true };

    case 'CLOSE_MAP':
      if (!state.isMapOpen) return state;
      return { ...state, isMapOpen: false };

    case 'SIT_ON_BENCH':
      if (state.mode !== 'EXPLORING') return state;
      return { ...state, isSeatedOnBench: true, isMapOpen: false, lockedMessage: null };

    case 'STAND_FROM_BENCH':
      if (!state.isSeatedOnBench) return state;
      return { ...state, isSeatedOnBench: false };

    case 'SHOW_LOCKED_MESSAGE':
      if (state.mode !== 'EXPLORING') return state;
      return { ...state, lockedMessage: action.message };

    case 'CLEAR_LOCKED_MESSAGE':
      return { ...state, lockedMessage: null };

    case 'START_ENTER_INTERROGATION':
      if (state.mode !== 'EXPLORING') return state;
      return {
        ...state,
        mode: 'TRANSITION',
        isMapOpen: false,
        isSeatedOnBench: false,
        lockedMessage: null,
        fadeVisible: true,
        pendingTransition: 'enter-interrogation',
      };

    case 'COMPLETE_ENTER_INTERROGATION':
      if (state.pendingTransition !== 'enter-interrogation') return state;
      return {
        ...state,
        mode: 'INTERROGATION',
        isMapOpen: false,
        isSeatedOnBench: false,
        lockedMessage: null,
        fadeVisible: false,
        pendingTransition: null,
      };

    case 'START_LEAVE_INTERROGATION':
      if (state.mode !== 'INTERROGATION') return state;
      return {
        ...state,
        mode: 'TRANSITION',
        fadeVisible: true,
        pendingTransition: 'leave-interrogation',
      };

    case 'COMPLETE_LEAVE_INTERROGATION':
      if (state.pendingTransition !== 'leave-interrogation') return state;
      return {
        ...state,
        mode: 'EXPLORING',
        isMapOpen: false,
        isSeatedOnBench: false,
        lockedMessage: null,
        fadeVisible: false,
        pendingTransition: null,
      };

    case 'FINISH_FADE_IN':
      return { ...state, fadeVisible: false };

    default:
      return state;
  }
}
