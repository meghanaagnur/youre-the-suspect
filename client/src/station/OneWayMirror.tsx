/**
 * Huge Glass Wall & One-Way Mirror Component (`client/src/station/OneWayMirror.tsx`)
 *
 * Feature:
 *   Station V2's signature 6 m wide dividing glass wall (`6.0 m × 3.15 m`, from
 *   waist height `0.9 m` to `4.05 m`) separating the dim Hall from the brightly lit
 *   Interrogation Room, framed in dark brushed steel with a Hall-side ledge.
 *
 * Use cases:
 *   - `side="hall"` (player in the Hall): crystal-clear glass with zero blur or frosting —
 *     just a very slight tint and one faint diagonal reflection streak so the Inspector and
 *     Rohan are completely sharp and readable.
 *   - `side="mirror"` (player inside the Interrogation Room / CCTV): dark glossy one-way
 *     mirror powered by a lightweight Three.js `Reflector`, hiding the Hall behind a dark
 *     backing with a dim reflection and occasional faint officer silhouette.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import { createGlassStreakTexture } from './stationTextures.js';

interface OneWayMirrorProps {
  /** `'hall'` = crystal-clear glass looking into the room; `'mirror'` = dark one-way mirror inside the room. */
  side: 'hall' | 'mirror';
  /** World position of the pane center. */
  position: [number, number, number];
  /** World rotation so local `+Z` faces the Hall. */
  rotation?: [number, number, number];
  /** Soft amber ledge highlight when the player is near the glass during the knock window. */
  highlighted?: boolean;
  /** Enables the periodic dim officer silhouette behind the mirror in interrogation CCTV mode. */
  showSilhouette?: boolean;
}

/**
 * Renders the huge 6 m dividing glass wall (clear from the Hall, dark one-way mirror from inside).
 *
 * @param props - Active side mode, world transform, knock highlight flag, and silhouette toggle.
 * @returns Three.js group containing steel perimeter frame, Hall-side ledge, and glass/mirror planes.
 */
export function OneWayMirror({
  side,
  position,
  rotation = [0, 0, 0],
  highlighted = false,
  showSilhouette = false,
}: OneWayMirrorProps) {
  logCall('OneWayMirror.render', { side, highlighted, showSilhouette });

  const width = CONFIG.MIRROR.PANE_WIDTH;
  const height = CONFIG.MIRROR.TOP_HEIGHT - CONFIG.MIRROR.SILL_HEIGHT;
  const frameThick = 0.09;
  const frameDepth = 0.24;

  const silhouetteMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const headMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const capMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const rimMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const glassStreakTexture = useMemo(() => createGlassStreakTexture(), []);

  // Build lightweight Three.js Reflector strictly when inside the interrogation room (mirror side).
  const reflectorObj = useMemo(() => {
    if (side !== 'mirror') {
      return null;
    }
    try {
      const geo = new THREE.PlaneGeometry(width, height);
      const reflector = new Reflector(geo, {
        clipBias: 0.003,
        textureWidth: CONFIG.MIRROR.REFLECTOR_TEXTURE_WIDTH,
        textureHeight: CONFIG.MIRROR.REFLECTOR_TEXTURE_HEIGHT,
        color: 0x3b4454,
      });
      // Face -Z into the Interrogation Room interior.
      reflector.rotation.y = Math.PI;
      const mat = reflector.material as THREE.ShaderMaterial;
      mat.transparent = true;
      mat.opacity = 0.56;
      mat.depthWrite = false;
      return reflector;
    } catch {
      return null;
    }
  }, [side, width, height]);

  useEffect(() => {
    return () => {
      glassStreakTexture.dispose();
    };
  }, [glassStreakTexture]);

  useEffect(() => {
    return () => {
      if (reflectorObj) {
        reflectorObj.geometry.dispose();
        const mat = reflectorObj.material as THREE.Material;
        mat.dispose();
        reflectorObj.getRenderTarget()?.dispose();
      }
    };
  }, [reflectorObj]);

  // Periodically fade a dim observing officer silhouette behind the mirror in CCTV view.
  useFrame((state) => {
    if (!showSilhouette || side !== 'mirror') {
      if (silhouetteMatRef.current) silhouetteMatRef.current.opacity = 0;
      if (headMatRef.current) headMatRef.current.opacity = 0;
      if (capMatRef.current) capMatRef.current.opacity = 0;
      if (rimMatRef.current) rimMatRef.current.opacity = 0;
      return;
    }

    const cycle = CONFIG.MIRROR.SILHOUETTE_CYCLE_SECONDS;
    const vis = CONFIG.MIRROR.SILHOUETTE_VISIBLE_SECONDS;
    const t = (state.clock.elapsedTime + cycle - 2.5) % cycle;

    let strength = 0;
    if (t < vis) {
      const fadeIn = Math.min(1, t / 1.4);
      const fadeOut = Math.min(1, (vis - t) / 1.5);
      strength = Math.min(fadeIn, fadeOut);
    }

    if (silhouetteMatRef.current) silhouetteMatRef.current.opacity = strength * 0.78;
    if (headMatRef.current) headMatRef.current.opacity = strength * 0.78;
    if (capMatRef.current) capMatRef.current.opacity = strength * 0.78;
    if (rimMatRef.current) rimMatRef.current.opacity = strength * 0.48;
  });

  return (
    <group position={position} rotation={rotation}>
      {/* Brushed dark-steel perimeter frame spanning the full 6 m width */}
      <mesh position={[0, height / 2 + frameThick / 2, 0]} castShadow>
        <boxGeometry args={[width + frameThick * 2, frameThick, frameDepth]} />
        <meshStandardMaterial color="#3c4658" metalness={0.58} roughness={0.38} flatShading />
      </mesh>
      <mesh position={[0, -(height / 2 + frameThick / 2), 0]} castShadow>
        <boxGeometry args={[width + frameThick * 2, frameThick, frameDepth]} />
        <meshStandardMaterial color="#3c4658" metalness={0.58} roughness={0.38} flatShading />
      </mesh>
      <mesh position={[-(width / 2 + frameThick / 2), 0, 0]} castShadow>
        <boxGeometry args={[frameThick, height + frameThick * 2, frameDepth]} />
        <meshStandardMaterial color="#3c4658" metalness={0.58} roughness={0.38} flatShading />
      </mesh>
      <mesh position={[width / 2 + frameThick / 2, 0, 0]} castShadow>
        <boxGeometry args={[frameThick, height + frameThick * 2, frameDepth]} />
        <meshStandardMaterial color="#3c4658" metalness={0.58} roughness={0.38} flatShading />
      </mesh>

      {/* Protruding metal ledge on the Hall side (+Z) at waist height */}
      <mesh position={[0, -(height / 2 + frameThick + 0.025), 0.14]} castShadow receiveShadow>
        <boxGeometry args={[width + frameThick * 2 + 0.08, 0.06, 0.28]} />
        <meshStandardMaterial color="#465165" metalness={0.52} roughness={0.4} flatShading />
      </mesh>

      {/* Soft amber ledge highlight strictly when player is near the glass during knock window */}
      {side === 'hall' && highlighted && (
        <mesh position={[0, -(height / 2 + 0.015), 0.135]}>
          <boxGeometry args={[width, 0.026, 0.02]} />
          <meshStandardMaterial
            color="#F2B33D"
            emissive="#F2B33D"
            emissiveIntensity={0.42}
            transparent
            opacity={0.75}
          />
        </mesh>
      )}

      {side === 'hall' ? (
        /* Hall side: crystal-clear plate glass with a very slight tint and ONE faint reflection streak */
        <mesh position={[0, 0, 0.01]}>
          <planeGeometry args={[width, height]} />
          <meshBasicMaterial
            map={glassStreakTexture}
            transparent
            opacity={0.95}
            depthWrite={false}
          />
        </mesh>
      ) : (
        /* Interrogation room side (-Z): opaque dark mirror backing + dim reflection + optional silhouette */
        <>
          {/* Dark opaque backing facing -Z so the Hall never bleeds through the one-way mirror */}
          <mesh position={[0, 0, 0.42]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[width + 0.2, height + 0.2]} />
            <meshBasicMaterial color="#10151f" />
          </mesh>
          {/* Subtle cool rim backlight behind watching officer silhouette */}
          <mesh position={[-0.35, -0.35, 0.36]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.9, 1.5]} />
            <meshBasicMaterial
              ref={rimMatRef}
              color="#8ba6cc"
              transparent
              opacity={0}
              depthWrite={false}
            />
          </mesh>
          {/* Occasional dim watching officer silhouette behind the mirror (peeks above raised sill) */}
          <group position={[-0.35, -(height / 2) + 0.55, 0.18]} rotation={[0, Math.PI, 0]}>
            <mesh position={[0, -0.14, 0]}>
              <boxGeometry args={[0.58, 0.56, 0.2]} />
              <meshBasicMaterial ref={silhouetteMatRef} color="#080b10" transparent opacity={0} />
            </mesh>
            <mesh position={[0, 0.3, 0]}>
              <boxGeometry args={[0.3, 0.32, 0.22]} />
              <meshBasicMaterial ref={headMatRef} color="#080b10" transparent opacity={0} />
            </mesh>
            <mesh position={[0, 0.5, 0.04]}>
              <boxGeometry args={[0.38, 0.11, 0.28]} />
              <meshBasicMaterial ref={capMatRef} color="#080b10" transparent opacity={0} />
            </mesh>
          </group>

          {/* Dark glossy tinted glass overlay facing -Z into the Interrogation Room */}
          <mesh position={[0, 0, -0.02]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[width, height]} />
            <meshStandardMaterial
              color="#18202c"
              roughness={0.08}
              metalness={0.86}
              transparent
              opacity={reflectorObj ? 0.38 : 0.78}
              depthWrite={false}
            />
          </mesh>

          {/* Real lightweight Three.js Reflector facing -Z giving a genuine dim room reflection */}
          {reflectorObj && <primitive object={reflectorObj} position={[0, 0, -0.032]} />}
        </>
      )}
    </group>
  );
}
