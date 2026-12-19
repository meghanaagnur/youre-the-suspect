/**
 * Reusable R3F Character Component (`client/src/characters/CharacterFigure.tsx`)
 *
 * Feature:
 *   Mounts a `buildCharacter(spec)` rig inside React Three Fiber, runs procedural
 *   animations every frame via `useFrame`, and safely disposes GPU resources on unmount.
 *
 * Use cases:
 *   - Render Rohan, Inspector Deshmukh, and Title screen turntable previews cleanly.
 *   - Optionally read live audio RMS from a mutable `audioRef` so Inspector Deshmukh's
 *     head and hands animate smoothly with Live API speech at zero React re-render cost.
 */

import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { CONFIG } from '../../../shared/config.js';
import { updateCharacterAnimation } from './animateCharacter.js';
import { buildCharacter } from './buildCharacter.js';
import type { CharacterAnimMode, CharacterSpec } from './characterTypes.js';

/** Mutable audio bridge populated by `useInterrogationController`. */
export interface LiveAudioBridge {
  level: number;
  isSpeaking: boolean;
}

interface CharacterFigureProps {
  spec: CharacterSpec;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  mode?: CharacterAnimMode;
  speed?: number;
  audioLevel?: number;
  fidget?: boolean;
  seated?: boolean;
  leanIn?: boolean;
  glanceAtMirror?: boolean;
  /** Optional turntable rotation speed in rad/s (used on Title screen previews). */
  autoRotateSpeed?: number;
  /** Optional mutable Live API audio ref to drive `talk` gestures at 60fps. */
  audioRef?: MutableRefObject<LiveAudioBridge>;
}

/**
 * Renders an animated blocky low-poly 3D character inside an R3F `<Canvas>`.
 *
 * @param props - Character spec, transform, animation mode, and optional live audio bridge.
 * @returns R3F `<primitive>` hosting the character's `THREE.Group`.
 */
export function CharacterFigure({
  spec,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  mode = 'idle',
  speed = 0,
  audioLevel = 0,
  fidget = false,
  seated = false,
  leanIn = false,
  glanceAtMirror = false,
  autoRotateSpeed = 0,
  audioRef,
}: CharacterFigureProps) {
  const built = useMemo(() => buildCharacter(spec), [spec]);
  const lastSeatedRef = useRef<boolean | null>(null);

  useEffect(() => {
    lastSeatedRef.current = null;
    return () => {
      built.dispose();
    };
  }, [built]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const live = audioRef?.current;
    const isLiveTalking = Boolean(live && (live.isSpeaking || live.level > 0.02));

    const effectiveMode: CharacterAnimMode = isLiveTalking ? 'talk' : mode;
    const effectiveSeated = seated || mode === 'sit';
    const shouldSnap = lastSeatedRef.current !== effectiveSeated;
    lastSeatedRef.current = effectiveSeated;

    const effectiveAudioLevel = isLiveTalking
      ? Math.min(1, (live?.level ?? 0) * CONFIG.CHARACTERS.TALK_AUDIO_GAIN)
      : audioLevel;

    updateCharacterAnimation(
      built,
      {
        mode: effectiveMode,
        speed,
        audioLevel: effectiveAudioLevel,
        fidget,
        seated: effectiveSeated,
        snap: shouldSnap,
        leanIn,
        glanceAtMirror,
      },
      state.clock.elapsedTime,
      dt
    );

    if (autoRotateSpeed !== 0) {
      built.group.rotation.y += autoRotateSpeed * dt;
    }
  });

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <primitive object={built.group} />
    </group>
  );
}
