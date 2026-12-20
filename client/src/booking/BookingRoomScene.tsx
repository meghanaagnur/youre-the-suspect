/**
 * 3D Booking Room Animation Sequence (`client/src/booking/BookingRoomScene.tsx`)
 *
 * Feature:
 *   Full-viewport blocky 3D booking room sequence played on arrest (~12 s total;
 *   `Space` or click skips straight to the captured mugshot sheet):
 *   1. Suspect walks in from the left and stops on the yellow floor tape mark.
 *   2. Officer: `"Face the camera."` -> holds placard facing camera; shutter + flash + freeze.
 *   3. Officer: `"Turn left."` -> left profile, placard facing camera; shutter + flash + freeze.
 *   4. Officer: `"Turn right."` -> right profile, placard facing camera; shutter + flash + freeze.
 *   Captures all 3 photos straight from Three.js using the reusable
 *   `captureCharacterBookingPhotos(subject)` pipeline.
 *
 * Use cases:
 *   - Reusable for ANY character (`BookingSubject`), player now and Leo later.
 *   - Renders lightly desaturated real colour (NOT the noir interrogation grade).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { updateCharacterAnimation } from '../characters/animateCharacter.js';
import { buildCharacter } from '../characters/buildCharacter.js';
import { playShutterSound } from '../endings/shutterAudio.js';
import { logCall } from '../utils/logger.js';
import {
  createBookingPlacardTexture,
  createHeightChartWallTexture,
} from './bookingTextures.js';
import type { BookingSubject, CapturedMugshotPhotos } from './bookingTypes.js';
import { captureCharacterBookingPhotos } from './captureBookingPhotos.js';

interface BookingRoomSceneProps {
  subject: BookingSubject;
  onComplete: (photos: CapturedMugshotPhotos) => void;
}

type BookingCue =
  | 'walk-in'
  | 'face-prep'
  | 'flash-front'
  | 'turn-left'
  | 'flash-left'
  | 'turn-right'
  | 'flash-right';

/** Inner 3D scene driving the blocky suspect walk-in, rotations, and placard holding. */
function BookingStage3D({
  subject,
  cue,
}: {
  subject: BookingSubject;
  cue: BookingCue;
}) {
  const { camera } = useThree();
  const built = useMemo(() => buildCharacter(subject.spec), [subject.spec]);

  // Chest-up horizontal booking camera so head, hair, placard & height-chart lines fill the frame.
  useEffect(() => {
    camera.position.set(0, 1.18, 2.55);
    camera.lookAt(0, 1.18, 0);
  }, [camera]);
  const wallTex = useMemo(
    () => createHeightChartWallTexture({ includeEdgeLabels: true, labelInsetPx: 130 }),
    []
  );
  const placardTex = useMemo(
    () => createBookingPlacardTexture(subject.name, subject.caseCode, subject.dateStr),
    [subject.name, subject.caseCode, subject.dateStr]
  );

  const rootRef = useRef<THREE.Group | null>(null);
  const placardRef = useRef<THREE.Group | null>(null);
  const cuffLRef = useRef<THREE.Mesh | null>(null);
  const cuffRRef = useRef<THREE.Mesh | null>(null);
  const cueEnteredAtRef = useRef(0);
  const posXRef = useRef(-2.2);
  const yawRef = useRef(Math.PI / 2);

  useEffect(() => {
    cueEnteredAtRef.current = performance.now();
  }, [cue]);

  useEffect(() => {
    return () => {
      built.dispose();
      wallTex.dispose();
      placardTex.dispose();
    };
  }, [built, wallTex, placardTex]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const root = rootRef.current;
    const placard = placardRef.current;
    if (!root || !placard) return;

    const elapsedCueMs = performance.now() - cueEnteredAtRef.current;
    const isFrozen = cue === 'flash-front' || cue === 'flash-left' || cue === 'flash-right';
    const showPlacard = cue !== 'walk-in';

    let targetX = 0;
    let targetYaw = 0;
    let mode: 'walk' | 'idle' = 'idle';
    let walkSpeed = 0;

    if (cue === 'walk-in') {
      const p = Math.min(1, elapsedCueMs / CONFIG.BOOKING.WALK_IN_MS);
      targetX = -2.2 * (1 - p);
      targetYaw = p < 0.88 ? Math.PI / 2 : 0;
      mode = p < 0.94 ? 'walk' : 'idle';
      walkSpeed = p < 0.94 ? 2.8 : 0;
    } else if (cue === 'face-prep' || cue === 'flash-front') {
      targetX = 0;
      targetYaw = 0;
    } else if (cue === 'turn-left' || cue === 'flash-left') {
      targetX = 0;
      targetYaw = -Math.PI / 2;
    } else {
      targetX = 0;
      targetYaw = Math.PI / 2;
    }

    if (!isFrozen) {
      const alpha = 1 - Math.exp(-8.5 * dt);
      posXRef.current += (targetX - posXRef.current) * (cue === 'walk-in' ? 1 : alpha);
      let yawDiff = targetYaw - yawRef.current;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      yawRef.current += yawDiff * Math.min(1, dt * 6.5);
    } else {
      posXRef.current = targetX;
      yawRef.current = targetYaw;
    }

    root.position.set(posXRef.current, 0, 0);
    root.rotation.y = yawRef.current;

    updateCharacterAnimation(
      built,
      { mode, speed: walkSpeed, snap: isFrozen },
      isFrozen ? 0 : state.clock.elapsedTime,
      dt
    );

    const isProfile =
      cue === 'turn-left' ||
      cue === 'flash-left' ||
      cue === 'turn-right' ||
      cue === 'flash-right';

    if (showPlacard) {
      if (isProfile) {
        built.parts.armL.rotation.set(-0.38, 0, 0.06);
        built.parts.armR.rotation.set(-0.38, 0, -0.06);
      } else {
        built.parts.armL.rotation.set(-1.16, 0, 0.08);
        built.parts.armR.rotation.set(-1.16, 0, -0.08);
      }
    }

    if (cuffLRef.current) cuffLRef.current.visible = showPlacard && isProfile;
    if (cuffRRef.current) cuffRRef.current.visible = showPlacard && isProfile;

    placard.visible = showPlacard;
    placard.position.set(posXRef.current, 0.8, isProfile ? 0.38 : 0.34);
    placard.rotation.set(0, 0, 0);
  });

  return (
    <>
      <color attach="background" args={['#dad7cf']} />
      <hemisphereLight args={['#ffffff', '#9aa0aa', 1.45]} />
      <directionalLight position={[0.4, 2.5, 3.2]} intensity={1.15} color="#fffdf8" />
      <directionalLight position={[-1.6, 1.9, 2.2]} intensity={0.65} color="#edf1f8" />

      {/* Soft overhead studio fixture */}
      <group position={[0, 2.85, 0.3]}>
        <mesh>
          <boxGeometry args={[1.4, 0.08, 0.35]} />
          <meshStandardMaterial color="#d4d8df" emissive="#ffffff" emissiveIntensity={0.65} />
        </mesh>
      </group>

      {/* Full light grey-white backing plane behind height chart */}
      <mesh position={[0, 1.5, -0.59]}>
        <planeGeometry args={[6.0, 3.4]} />
        <meshBasicMaterial color="#dddad2" />
      </mesh>

      {/* Light grey-white height chart back wall (80–200 cm labels inset inside 16:9 frame) */}
      <mesh position={[0, 1.25, -0.58]} receiveShadow>
        <planeGeometry args={[4.6, 1.74]} />
        <meshStandardMaterial map={wallTex} roughness={0.92} metalness={0.02} />
      </mesh>

      {/* Booking room concrete floor + yellow floor tape mark */}
      <mesh position={[0, 0, 0.25]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6.4, 3.6]} />
        <meshStandardMaterial color="#9c9b97" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.004, 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.72, 0.075]} />
        <meshBasicMaterial color="#e6be4a" />
      </mesh>
      <mesh position={[0, 0.004, 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.075, 0.42]} />
        <meshBasicMaterial color="#e6be4a" />
      </mesh>

      {/* Player / Suspect blocky character */}
      <group ref={rootRef} position={[-2.2, 0, 0]}>
        <primitive object={built.group} />
      </group>

      {/* Physical 3D booking placard held in both hands at chest height */}
      <group ref={placardRef} visible={false} position={[0, 0.8, 0.34]}>
        <mesh>
          <boxGeometry args={[0.54, 0.24, 0.025]} />
          <meshStandardMaterial color="#141922" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0, 0.014]}>
          <planeGeometry args={[0.52, 0.22]} />
          <meshBasicMaterial map={placardTex} />
        </mesh>
        {/* Matching skin-tone hand grips on left/right edges */}
        <mesh position={[-0.285, 0, 0.008]}>
          <boxGeometry args={[0.105, 0.095, 0.075]} />
          <meshStandardMaterial color={subject.spec.skinColor} flatShading roughness={0.85} />
        </mesh>
        <mesh position={[0.285, 0, 0.008]}>
          <boxGeometry args={[0.105, 0.095, 0.075]} />
          <meshStandardMaterial color={subject.spec.skinColor} flatShading roughness={0.85} />
        </mesh>
        {/* Short angled sleeve cuffs tucked behind grips on profile poses */}
        <mesh ref={cuffLRef} position={[-0.285, -0.022, -0.082]} rotation={[0.22, 0, 0]} visible={false}>
          <boxGeometry args={[0.11, 0.09, 0.14]} />
          <meshStandardMaterial color={subject.spec.sleeveColor} flatShading roughness={0.86} />
        </mesh>
        <mesh ref={cuffRRef} position={[0.285, -0.022, -0.082]} rotation={[0.22, 0, 0]} visible={false}>
          <boxGeometry args={[0.11, 0.09, 0.14]} />
          <meshStandardMaterial color={subject.spec.sleeveColor} flatShading roughness={0.86} />
        </mesh>
      </group>
    </>
  );
}

/**
 * Plays the ~12-second 3D arrest booking sequence and emits all three captured photos.
 * Pressing `Space` or clicking skips directly to the result.
 *
 * @param props - `BookingSubject` and completion callback receiving `{ leftProfile, front, rightProfile }`.
 * @returns Full-viewport booking room scene JSX.
 */
export function BookingRoomScene({ subject, onComplete }: BookingRoomSceneProps) {
  const [cue, setCue] = useState<BookingCue>('walk-in');
  const [flashing, setFlashing] = useState(false);
  const completedRef = useRef(false);
  const photosRef = useRef<CapturedMugshotPhotos | null>(null);

  logCall('BookingRoomScene.render', { cue, name: subject.name });

  const ensurePhotos = useCallback((): CapturedMugshotPhotos => {
    if (!photosRef.current) {
      photosRef.current = captureCharacterBookingPhotos(subject);
    }
    return photosRef.current;
  }, [subject]);

  const finishBooking = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    const photos = ensurePhotos();
    onComplete(photos);
  }, [ensurePhotos, onComplete]);

  // Pre-capture all 3 exact render-to-texture frames right away so skip or end is instantaneous.
  useEffect(() => {
    const id = window.setTimeout(() => {
      ensurePhotos();
    }, 60);
    return () => window.clearTimeout(id);
  }, [ensurePhotos]);

  // Choreographed ~11.5s booking sequence timeline.
  useEffect(() => {
    const timers: number[] = [];
    const { WALK_IN_MS, FACE_PREP_MS, FREEZE_HOLD_MS, TURN_LEFT_MS, TURN_RIGHT_MS, FLASH_MS } =
      CONFIG.BOOKING;

    const triggerFlash = () => {
      playShutterSound();
      setFlashing(true);
      timers.push(window.setTimeout(() => setFlashing(false), FLASH_MS));
    };

    const tFace = WALK_IN_MS;
    const tFlash1 = tFace + FACE_PREP_MS;
    const tTurnLeft = tFlash1 + FREEZE_HOLD_MS;
    const tFlash2 = tTurnLeft + TURN_LEFT_MS;
    const tTurnRight = tFlash2 + FREEZE_HOLD_MS;
    const tFlash3 = tTurnRight + TURN_RIGHT_MS;
    const tDone = tFlash3 + FREEZE_HOLD_MS;

    timers.push(window.setTimeout(() => setCue('face-prep'), tFace));
    timers.push(
      window.setTimeout(() => {
        setCue('flash-front');
        triggerFlash();
      }, tFlash1)
    );
    timers.push(window.setTimeout(() => setCue('turn-left'), tTurnLeft));
    timers.push(
      window.setTimeout(() => {
        setCue('flash-left');
        triggerFlash();
      }, tFlash2)
    );
    timers.push(window.setTimeout(() => setCue('turn-right'), tTurnRight));
    timers.push(
      window.setTimeout(() => {
        setCue('flash-right');
        triggerFlash();
      }, tFlash3)
    );
    timers.push(window.setTimeout(finishBooking, tDone));

    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [finishBooking]);

  // Space or click skips straight to the mugshot sheet result.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        finishBooking();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finishBooking]);

  const subtitleText =
    cue === 'face-prep' || cue === 'flash-front'
      ? 'Face the camera.'
      : cue === 'turn-left' || cue === 'flash-left'
        ? 'Turn left.'
        : cue === 'turn-right' || cue === 'flash-right'
          ? 'Turn right.'
          : null;

  return (
    <div
      className="booking-room-shell"
      role="dialog"
      aria-label="Booking room photograph sequence"
      onClick={finishBooking}
    >
      <div className="booking-canvas-wrap">
        <Canvas
          camera={{ position: [0, 1.18, 2.55], fov: 32, near: 0.1, far: 20 }}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
        >
          <BookingStage3D subject={subject} cue={cue} />
        </Canvas>
      </div>

      {flashing && <div className="booking-flash-overlay" aria-hidden="true" />}

      {subtitleText && (
        <div className="booking-officer-subtitle" role="status">
          <span className="booking-officer-tag">OFFICER:</span> &ldquo;{subtitleText}&rdquo;
        </div>
      )}

      <div className="booking-skip-hint">Click or press SPACE to skip</div>
    </div>
  );
}
