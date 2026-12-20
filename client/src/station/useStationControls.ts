/**
 * Station Keyboard Controls Hook (`client/src/station/useStationControls.ts`)
 *
 * Feature:
 *   Tracks WASD/Arrow movement keys in a mutable ref (zero React re-renders per frame)
 *   and strictly enforces the `stationStateMachine` input-mode rules.
 *
 * Use cases:
 *   - `EXPLORING`: WASD/Arrows move (when map closed), `E` interacts, `Esc` closes map,
 *     and `Space` is swallowed (`preventDefault`) so it never scrolls or moves the player.
 *   - `TRANSITION`: ignores all input while fading.
 *   - `INTERROGATION`: clears movement keys and leaves `Space`/`Enter` completely untouched
 *     so the existing black-box `InterrogationScreen` Push-to-Talk works unchanged.
 */

import { useEffect, useRef, type MutableRefObject } from 'react';
import {
  canInteract,
  canMove,
  type StationMachineState,
} from './stationStateMachine.js';
import { logCall } from '../utils/logger.js';

/** Live keyboard movement vector flags read inside R3F `useFrame`. */
export interface MovementKeysState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

interface UseStationControlsOptions {
  machineState: StationMachineState;
  alibiPrepActive?: boolean;
  alibiFallbackActive?: boolean;
  onInteract: () => void;
  onCloseMap: () => void;
  onToggleMap?: () => void;
  onToggleCaseFile?: () => void;
  onAlibiChoice?: (key: '1' | '2' | '3') => void;
  onFinishAlibiPrep?: () => void;
  onStandFromBench?: () => void;
  onRestartFromBriefing?: () => void;
}

/**
 * Manages station keyboard listeners synchronized with the current input mode.
 *
 * @param options - Station machine state, Alibi Prep flag, and action callbacks.
 * @returns Mutable ref holding active movement key flags.
 */
export function useStationControls({
  machineState,
  alibiPrepActive = false,
  alibiFallbackActive = false,
  onInteract,
  onCloseMap,
  onToggleMap,
  onToggleCaseFile,
  onAlibiChoice,
  onFinishAlibiPrep,
  onStandFromBench,
  onRestartFromBriefing,
}: UseStationControlsOptions): MutableRefObject<MovementKeysState> {
  const keysRef = useRef<MovementKeysState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
  });

  const stateRef = useRef(machineState);
  const alibiActiveRef = useRef(alibiPrepActive);
  const alibiFallbackRef = useRef(alibiFallbackActive);
  const onInteractRef = useRef(onInteract);
  const onCloseMapRef = useRef(onCloseMap);
  const onToggleMapRef = useRef(onToggleMap);
  const onToggleCaseFileRef = useRef(onToggleCaseFile);
  const onAlibiChoiceRef = useRef(onAlibiChoice);
  const onFinishAlibiRef = useRef(onFinishAlibiPrep);
  const onStandFromBenchRef = useRef(onStandFromBench);
  const onRestartRef = useRef(onRestartFromBriefing);

  stateRef.current = machineState;
  alibiActiveRef.current = alibiPrepActive;
  alibiFallbackRef.current = alibiFallbackActive;
  onInteractRef.current = onInteract;
  onCloseMapRef.current = onCloseMap;
  onToggleMapRef.current = onToggleMap;
  onToggleCaseFileRef.current = onToggleCaseFile;
  onAlibiChoiceRef.current = onAlibiChoice;
  onFinishAlibiRef.current = onFinishAlibiPrep;
  onStandFromBenchRef.current = onStandFromBench;
  onRestartRef.current = onRestartFromBriefing;

  useEffect(() => {
    logCall('useStationControls.modeSync', {
      mode: machineState.mode,
      isMapOpen: machineState.isMapOpen,
      isSeatedOnBench: machineState.isSeatedOnBench,
    });
    if (!canMove(machineState)) {
      keysRef.current.forward = false;
      keysRef.current.backward = false;
      keysRef.current.left = false;
      keysRef.current.right = false;
    }
  }, [machineState.mode, machineState.isMapOpen, machineState.isSeatedOnBench]);

  useEffect(() => {
    const isEditable = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || target.isContentEditable;
    };

    const setMovementFlag = (code: string, pressed: boolean): boolean => {
      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          keysRef.current.forward = pressed;
          return true;
        case 'KeyS':
        case 'ArrowDown':
          keysRef.current.backward = pressed;
          return true;
        case 'KeyA':
        case 'ArrowLeft':
          keysRef.current.left = pressed;
          return true;
        case 'KeyD':
        case 'ArrowRight':
          keysRef.current.right = pressed;
          return true;
        default:
          return false;
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (isEditable(event.target)) {
        return;
      }
      const current = stateRef.current;

      // Demo helper: R restarts cleanly from the Case Briefing screen.
      if (event.code === 'KeyR' && !event.repeat && onRestartRef.current) {
        event.preventDefault();
        onRestartRef.current();
        return;
      }

      // In INTERROGATION mode, swallow Space scroll (let PTT receive Space) and allow C to toggle Agreed Story.
      if (current.mode === 'INTERROGATION') {
        if (event.code === 'Space') {
          // Do NOT stopPropagation so existing window listener still receives Space!
          event.preventDefault();
        } else if (event.code === 'KeyC' && !event.repeat && onToggleCaseFileRef.current) {
          event.preventDefault();
          onToggleCaseFileRef.current();
        }
        return;
      }

      // In TRANSITION mode, block all station controls and prevent Space page scroll.
      if (current.mode === 'TRANSITION') {
        if (event.code === 'Space' || event.code.startsWith('Arrow')) {
          event.preventDefault();
        }
        return;
      }

      // EXPLORING mode rules:
      if (event.code === 'Space') {
        // Never scroll the page; during live Voice Alibi Prep, `useAlibiPrep` also receives Space for PTT.
        event.preventDefault();
        return;
      }

      if (event.code === 'KeyC' && !event.repeat && onToggleCaseFileRef.current) {
        event.preventDefault();
        onToggleCaseFileRef.current();
        return;
      }

      if (event.code === 'KeyM' && !event.repeat && onToggleMapRef.current) {
        event.preventDefault();
        onToggleMapRef.current();
        return;
      }

      if (event.code === 'Escape' && current.isMapOpen) {
        event.preventDefault();
        onCloseMapRef.current();
        return;
      }

      if (current.isSeatedOnBench && !event.repeat && (event.code === 'Escape' || event.code === 'KeyE')) {
        event.preventDefault();
        onStandFromBenchRef.current?.();
        return;
      }

      // Hall Alibi Prep controls: Enter finishes prep; 1-3 pick fallback choices when in fallback mode.
      if (alibiActiveRef.current && !current.isMapOpen && !event.repeat) {
        if (
          alibiFallbackRef.current &&
          (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3')
        ) {
          event.preventDefault();
          const key = event.code.replace('Digit', '') as '1' | '2' | '3';
          onAlibiChoiceRef.current?.(key);
          return;
        }
        if (event.code === 'Enter' || event.code === 'NumpadEnter') {
          event.preventDefault();
          onFinishAlibiRef.current?.();
          return;
        }
      }

      // Player stays seated beside Leo on the bench while Alibi Prep is active.
      if (alibiActiveRef.current) {
        return;
      }

      if (event.code === 'KeyE' && !event.repeat && canInteract(current)) {
        event.preventDefault();
        if (current.isMapOpen) {
          onCloseMapRef.current();
        } else {
          onInteractRef.current();
        }
        return;
      }

      if (canMove(current) && setMovementFlag(event.code, true)) {
        event.preventDefault();
      }
    };

    const handleKeyUp = (event: KeyboardEvent): void => {
      setMovementFlag(event.code, false);
    };

    const handleBlur = (): void => {
      keysRef.current.forward = false;
      keysRef.current.backward = false;
      keysRef.current.left = false;
      keysRef.current.right = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  return keysRef;
}
