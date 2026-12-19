/**
 * One-Way Observation Mirror Component (`client/src/station/OneWayMirror.tsx`)
 *
 * Feature:
 *   Classic police interrogation observation window (`2.5 m × 1.2 m` at standing eye
 *   height with brushed dark metal frame and interior ledge).
 *
 * Use cases:
 *   - `side="mirror"` (Room 02 interior): renders a real lightweight Three.js `Reflector`
 *     (`256×128`) behind a dark tinted glass overlay so suspects see a dim reflection of
 *     the room, plus a dim officer silhouette that occasionally lingers behind the glass.
 *   - `side="observation"` (Observation Room): renders clear dark-tinted see-through glass
 *     allowing players to watch Room 01 live.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';

interface OneWayMirrorProps {
  /** `'mirror'` = dark reflective pane from interrogation side; `'observation'` = see-through glass. */
  side: 'mirror' | 'observation';
  /** World position of the pane center. */
  position: [number, number, number];
  /** World rotation so local `+Z` faces the viewer. */
  rotation?: [number, number, number];
  /** Enables the periodic dim officer silhouette behind Room 02's mirror. */
  showSilhouette?: boolean;
}

/**
 * Renders a framed `2.5 m × 1.2 m` one-way mirror or observation window.
 *
 * @param props - Side mode, transform, and optional silhouette visibility toggle.
 * @returns Three.js group containing metal frame, ledge, mirror/glass, and optional alcove figure.
 */
export function OneWayMirror({
  side,
  position,
  rotation = [0, 0, 0],
  showSilhouette = false,
}: OneWayMirrorProps) {
  logCall('OneWayMirror.render', { side, showSilhouette });

  const width = CONFIG.MIRROR.PANE_WIDTH;
  const height = CONFIG.MIRROR.PANE_HEIGHT;
  const frameThick = 0.08;
  const frameDepth = 0.22;

  const silhouetteMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const headMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const capMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const rimMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  // Build real lightweight Three.js Reflector strictly for the interrogation mirror side.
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
      const mat = reflector.material as THREE.ShaderMaterial;
      mat.transparent = true;
      mat.opacity = 0.54;
      mat.depthWrite = false;
      return reflector;
    } catch {
      return null;
    }
  }, [side, width, height]);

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

  // Periodically fade a dim watching officer silhouette in and out behind Room 02's mirror.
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
    // Offset so the silhouette appears reliably shortly after entering Room 02.
    const t = (state.clock.elapsedTime + cycle - 2.5) % cycle;

    let strength = 0;
    if (t < vis) {
      const fadeIn = Math.min(1, t / 1.4);
      const fadeOut = Math.min(1, (vis - t) / 1.5);
      strength = Math.min(fadeIn, fadeOut);
    }

    if (silhouetteMatRef.current) {
      silhouetteMatRef.current.opacity = strength * 0.92;
    }
    if (headMatRef.current) {
      headMatRef.current.opacity = strength * 0.92;
    }
    if (capMatRef.current) {
      capMatRef.current.opacity = strength * 0.92;
    }
    if (rimMatRef.current) {
      rimMatRef.current.opacity = strength * 0.72;
    }
  });

  return (
    <group position={position} rotation={rotation}>
      {/* Brushed dark-steel perimeter frame */}
      <mesh position={[0, height / 2 + frameThick / 2, 0]} castShadow>
        <boxGeometry args={[width + frameThick * 2, frameThick, frameDepth]} />
        <meshStandardMaterial color="#4e5a70" metalness={0.55} roughness={0.35} flatShading />
      </mesh>
      <mesh position={[0, -(height / 2 + frameThick / 2), 0]} castShadow>
        <boxGeometry args={[width + frameThick * 2, frameThick, frameDepth]} />
        <meshStandardMaterial color="#4e5a70" metalness={0.55} roughness={0.35} flatShading />
      </mesh>
      <mesh position={[-(width / 2 + frameThick / 2), 0, 0]} castShadow>
        <boxGeometry args={[frameThick, height + frameThick * 2, frameDepth]} />
        <meshStandardMaterial color="#4e5a70" metalness={0.55} roughness={0.35} flatShading />
      </mesh>
      <mesh position={[width / 2 + frameThick / 2, 0, 0]} castShadow>
        <boxGeometry args={[frameThick, height + frameThick * 2, frameDepth]} />
        <meshStandardMaterial color="#4e5a70" metalness={0.55} roughness={0.35} flatShading />
      </mesh>

      {/* Protruding interior bottom window ledge */}
      <mesh position={[0, -(height / 2 + frameThick + 0.025), 0.1]} castShadow receiveShadow>
        <boxGeometry args={[width + frameThick * 2 + 0.1, 0.055, 0.22]} />
        <meshStandardMaterial color="#59667d" metalness={0.5} roughness={0.38} flatShading />
      </mesh>

      {side === 'mirror' ? (
        <>
          {/* Dark shallow alcove behind the glass */}
          <mesh position={[0, 0, -0.78]}>
            <planeGeometry args={[width + 0.3, height + 0.3]} />
            <meshBasicMaterial color="#181f2c" />
          </mesh>
          {/* Cool backlight glowing behind the watching officer silhouette */}
          <mesh position={[0.0, 0.04, -0.74]}>
            <planeGeometry args={[width * 0.78, height * 0.92]} />
            <meshBasicMaterial
              ref={rimMatRef}
              color="#9bb4d6"
              transparent
              opacity={0}
              depthWrite={false}
            />
          </mesh>
          {/* Dim blocky silhouette of an observing colleague behind Room 02's mirror */}
          <group position={[0.0, -0.18, -0.45]}>
            {/* Shoulders / torso */}
            <mesh position={[0, -0.14, 0]}>
              <boxGeometry args={[0.58, 0.56, 0.22]} />
              <meshBasicMaterial
                ref={silhouetteMatRef}
                color="#090c12"
                transparent
                opacity={0}
              />
            </mesh>
            {/* Head */}
            <mesh position={[0, 0.3, 0]}>
              <boxGeometry args={[0.3, 0.32, 0.24]} />
              <meshBasicMaterial ref={headMatRef} color="#090c12" transparent opacity={0} />
            </mesh>
            {/* Officer cap silhouette */}
            <mesh position={[0, 0.5, 0.04]}>
              <boxGeometry args={[0.38, 0.11, 0.3]} />
              <meshBasicMaterial ref={capMatRef} color="#090c12" transparent opacity={0} />
            </mesh>
          </group>

          {/* Dark glossy tint glass layered in front of the alcove */}
          <mesh position={[0, 0, 0.02]}>
            <planeGeometry args={[width, height]} />
            <meshStandardMaterial
              color="#1b2330"
              roughness={0.08}
              metalness={0.86}
              transparent
              opacity={reflectorObj ? 0.36 : 0.76}
              depthWrite={false}
            />
          </mesh>

          {/* Real lightweight Three.js Reflector giving a genuine dim room reflection */}
          {reflectorObj && (
            <primitive object={reflectorObj} position={[0, 0, 0.032]} />
          )}
        </>
      ) : (
        /* Observation side: dark-tinted see-through glass looking straight into Room 01 */
        <mesh position={[0, 0, 0.0]}>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial
            color="#1c2738"
            roughness={0.14}
            metalness={0.52}
            transparent
            opacity={0.22}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
}
