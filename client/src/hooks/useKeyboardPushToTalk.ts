/**
 * Keyboard Push-to-Talk Hook (`client/src/hooks/useKeyboardPushToTalk.ts`)
 *
 * Feature:
 *   Binds `Space` (Suspect 1) and `Enter` (Suspect 2) hold-to-talk controls
 *   while the Interrogation screen is active.
 *
 * Use cases:
 *   - Allow two players sharing one laptop to press and hold their assigned key.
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
 * Attaches global keydown/keyup/blur listeners for Space and Enter Push-to-Talk.
 *
 * @param options - Enable flag and press/release handlers receiving `'suspect1'` or `'suspect2'`.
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
      if (code === 'Enter' || code === 'NumpadEnter') {
        return 'suspect2';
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

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [enabled]);
}
