/**
 * Interactive 3D Character Creator Preview (`client/src/characters/CharacterCreatorPreview.tsx`)
 *
 * Feature:
 *   Renders a large, rotating 3D preview of the player's blocky character inside a
 *   noir-lit R3F `<Canvas>`. Players can drag horizontally to spin the figure smoothly,
 *   and the turntable keeps gently rotating when idle while preserving its yaw angle
 *   across every live customization change.
 *
 * Use cases:
 *   - Left pane of the Character Creator modal (`interactive = true`).
 *   - Compact character portrait strip beside the `CUSTOMIZE` button on the Title screen
 *     (`interactive = false`).
 */

import { useRef, useState, type MutableRefObject, type PointerEvent } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { CharacterFigure } from './CharacterFigure.js';
import type { CharacterSpec } from './characterTypes.js';

interface CharacterCreatorPreviewProps {
  /** Current character specification rendered on the turntable. */
  spec: CharacterSpec;
  /** Enables click-and-drag horizontal spinning (default `true`). */
  interactive?: boolean;
  /** Visual backdrop variant: `'modal'` turntable pedestal or `'spotlight'` amber floor pool. */
  variant?: 'modal' | 'spotlight';
  /** Optional extra CSS class name for sizing (e.g. compact Title preview). */
  className?: string;
}

interface TurntableStageProps {
  spec: CharacterSpec;
  yawRef: MutableRefObject<number>;
  isDraggingRef: MutableRefObject<boolean>;
  variant: 'modal' | 'spotlight';
}

/**
 * Inner R3F stage applying smooth yaw rotation (drag + gentle auto-rotate) without
 * resetting the angle whenever `spec` updates.
 *
 * @param props - Character spec plus mutable yaw, dragging refs, and backdrop variant.
 * @returns R3F `<group>` containing pedestal or amber spotlight floor pool + blocky character.
 */
function TurntableStage({ spec, yawRef, isDraggingRef, variant }: TurntableStageProps) {
  const spinGroupRef = useRef<THREE.Group | null>(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!isDraggingRef.current) {
      yawRef.current += CONFIG.CHARACTER_CREATOR.AUTO_ROTATE_SPEED * dt;
    }
    if (spinGroupRef.current) {
      spinGroupRef.current.rotation.y = yawRef.current;
    }
  });

  return (
    <group position={[0, variant === 'spotlight' ? -0.78 : -0.82, 0]}>
      {variant === 'spotlight' ? null : (
        <>
          <mesh position={[0, -0.045, 0]} receiveShadow>
            <cylinderGeometry args={[0.58, 0.65, 0.09, 16]} />
            <meshStandardMaterial color="#1f2532" flatShading roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.48, 0.54, 24]} />
            <meshBasicMaterial color="#f2b33d" transparent opacity={0.32} />
          </mesh>
        </>
      )}

      <group ref={spinGroupRef}>
        <CharacterFigure spec={spec} mode="idle" />
      </group>
    </group>
  );
}

/**
 * Renders the 3D rotating blocky character preview with optional drag-to-spin interaction.
 *
 * @param props - Character spec, interactivity toggle, variant, and optional className.
 * @returns Preview container JSX hosting the R3F `<Canvas>`.
 */
export function CharacterCreatorPreview({
  spec,
  interactive = true,
  variant = 'modal',
  className = '',
}: CharacterCreatorPreviewProps) {
  const yawRef = useRef(0.32);
  const isDraggingRef = useRef(false);
  const lastPointerXRef = useRef(0);
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (!interactive) return;
    isDraggingRef.current = true;
    lastPointerXRef.current = event.clientX;
    setDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic pointer events without capture support.
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    if (!interactive || !isDraggingRef.current) return;
    const dx = event.clientX - lastPointerXRef.current;
    lastPointerXRef.current = event.clientX;
    yawRef.current += dx * CONFIG.CHARACTER_CREATOR.DRAG_SENSITIVITY;
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>): void => {
    if (!interactive || !isDraggingRef.current) return;
    isDraggingRef.current = false;
    setDragging(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore capture release errors.
    }
  };

  return (
    <div
      className={`creator-preview-canvas ${interactive ? 'is-interactive' : ''} ${
        dragging ? 'is-dragging' : ''
      } ${className}`.trim()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      role={interactive ? 'img' : undefined}
      aria-label={interactive ? `3D preview of your suspect: ${spec.outfitSummary}` : undefined}
    >
      <Canvas
        dpr={[1, 1.5]}
        camera={
          variant === 'spotlight'
            ? { position: [0, 0.06, 2.82], fov: 36, near: 0.1, far: 20 }
            : { position: [0, 0.24, 3.18], fov: 36, near: 0.1, far: 20 }
        }
        gl={{ antialias: true, alpha: true }}
      >
        {variant === 'spotlight' ? (
          /* Overhead lamp light only: warm glowing head & shoulders falling off to shadow at feet */
          <>
            <hemisphereLight args={['#8a652d', '#0b0c10', 0.58]} />
            <spotLight
              position={[0, 3.6, 1.05]}
              angle={0.56}
              penumbra={0.85}
              intensity={68}
              color="#f2b33d"
              distance={8.5}
              decay={1.8}
            />
            <directionalLight position={[0, 3.4, 1.5]} intensity={1.05} color="#ffe0a3" />
          </>
        ) : (
          <>
            <hemisphereLight args={['#c8d6f0', '#252a36', 1.5]} />
            <directionalLight position={[2.4, 4.2, 3.2]} intensity={1.38} color="#fff2d9" />
            <pointLight position={[-2.0, 2.2, 1.7]} intensity={6.5} color="#f2b33d" distance={7.5} />
            <directionalLight position={[0, 1.8, -2.8]} intensity={0.45} color="#8ba6d1" />
          </>
        )}

        <TurntableStage
          spec={spec}
          yawRef={yawRef}
          isDraggingRef={isDraggingRef}
          variant={variant}
        />
      </Canvas>
    </div>
  );
}
