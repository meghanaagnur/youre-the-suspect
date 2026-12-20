/**
 * Keyboard Push-to-Talk Hook (`client/src/hooks/useKeyboardPushToTalk.ts`)
 *
 * Feature:
 *   Binds `Space` hold-to-talk control while the Interrogation screen is active.
 *
 * Use cases:
 *   - Allow the player to press and hold `Space` to speak to Inspector Moreau.
 *   - Ignore repeated keydown events while held and release cleanly on blur/keyup.
 *   - Prevent accidental page scrolling on Spacebar presses.
 */

import { useEffect, useRef } from 'react';
import type { SuspectSlot } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface KeyboardPttOptions {
  enabled: boolean;
  onPress: (slot: SuspectSlot) => void;
  onRelease: (slot: SuspectSlot) => void;
}

/**
 * Attaches global keydown/keyup/blur listeners for `Space` Push-to-Talk.
 *
 * @param options - Enable flag and press/release handlers receiving `'suspect1'`.
 */
export function useKeyboardPushToTalk({
  enabled,
  onPress,
  onRelease,
}: KeyboardPttOptions): void {
  const activeKeyRef = useRef<SuspectSlot | null>(null);
  const onPressRef = useRef(onPress);
  const onReleaseRef = useRef(onRelease);

  onPressRef.current = onPress;
  onReleaseRef.current = onRelease;

  useEffect(() => {
    logCall('useKeyboardPushToTalk.effect', { enabled });
    if (!enabled) {
      if (activeKeyRef.current) {
        onReleaseRef.current(activeKeyRef.current);
        activeKeyRef.current = null;
      }
      return;
    }

    /**
     * Checks whether the keyboard event originated from a text input element.
     */
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) {
        return false;
      }
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || target.isContentEditable;
    };

    const mapCodeToSlot = (code: string): SuspectSlot | null => {
      if (code === 'Space') {
        return 'suspect1';
      }
      return null;
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (isEditableTarget(event.target)) {
        return;
      }
      const slot = mapCodeToSlot(event.code);
      if (!slot) {
        return;
      }
      event.preventDefault();
      if (
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body &&
        !isEditableTarget(document.activeElement)
      ) {
        document.activeElement.blur();
      }
      if (event.repeat || activeKeyRef.current !== null) {
        return;
      }
      activeKeyRef.current = slot;
      onPressRef.current(slot);
    };

    const handleKeyUp = (event: KeyboardEvent): void => {
      const slot = mapCodeToSlot(event.code);
      if (!slot || activeKeyRef.current !== slot) {
        return;
      }
      event.preventDefault();
      activeKeyRef.current = null;
      onReleaseRef.current(slot);
    };

    const handleBlur = (): void => {
      if (activeKeyRef.current) {
        const slot = activeKeyRef.current;
        activeKeyRef.current = null;
        onReleaseRef.current(slot);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('keyup', handleKeyUp, { capture: true });
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('keyup', handleKeyUp, { capture: true });
      window.removeEventListener('blur', handleBlur);
    };
  }, [enabled]);
}
