/**
 * Station V2 3D Police Station Architecture (`client/src/station/StationArchitecture.tsx`)
 *
 * Feature:
 *   Builds the streamlined two-space Station V2 layout facing each other across `Z = 0`:
 *   - THE HALL (`Z: 0..6.4`, dim lighting): long wooden bench facing the glass, framed
 *     Town Map on the West wall, decorative EXIT door, round wall clock, East-wall cork
 *     board with photos & red string, and grounded precinct water cooler.
 *   - THE INTERROGATION ROOM (`Z: -5.6..0`, brightly lit): overhead amber hanging lamp
 *     illuminating the table (perpendicular to the glass so both characters are clearly
 *     visible from the Hall), two grounded chairs, real 3D Inspector Deshmukh, real 3D
 *     Rohan during his scripted interrogation, and NE corner CCTV housing.
 *   - BETWEEN THEM (`Z = 0`): ONE huge 6 m clear glass / dark one-way mirror wall and a
 *     single painted-metal connecting door with status light.
 *
 * Use cases:
 *   - Watch Rohan's entire interrogation crystal-clearly through the 6 m glass from the Hall
 *     or seated on the bench, eavesdrop at the door, and knock on the glass.
 *   - Enter the same physical Interrogation Room for your turn under the fixed CCTV camera
 *     with the huge dark one-way mirror wall visible behind Inspector Deshmukh.
 */

import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { getHandcuffTableX } from '../../../shared/escalation.js';
import type { EscalationTierId } from '../../../shared/types.js';
import { updateCharacterAnimation } from '../characters/animateCharacter.js';
import { buildCharacter } from '../characters/buildCharacter.js';
import { INSPECTOR_SPEC, LEO_SPEC } from '../characters/cast.js';
import { CharacterFigure, type LiveAudioBridge } from '../characters/CharacterFigure.js';
import { logCall } from '../utils/logger.js';
import {
  createMoreauWalkerState,
  MOREAU_CHAIR_SEAT,
  stepMoreauWalker,
  type MoreauWalkerState,
} from './moreauPath.js';
import { OneWayMirror } from './OneWayMirror.js';
import type { StationInteractableId } from './stationLayout.js';
import {
  createCorkBoardTexture,
  createSignTexture,
  createTownMapTexture,
  createWallClockTexture,
} from './stationTextures.js';
import type { EavesdropPhase } from './useEavesdropScene.js';

const WALL_HEIGHT = 4.4;
const WALL_THICKNESS = 0.2;

/** Waypoints guiding Rohan smoothly from the Hall bench through the door to the suspect chair. */
const ROHAN_WALK_WAYPOINTS: readonly [number, number][] = [
  [-1.35, 2.72],
  [2.55, 2.72],
  [3.35, 0.55],
  [3.35, -1.6],
  [0.85, -2.85],
];

/**
 * Evaluates a piecewise-linear 2D path at normalized `progress` in `[0, 1]`,
 * returning world `(x, z)` and facing yaw `rotY`.
 *
 * @param points - Ordered `[x, z]` waypoints.
 * @param progress - Normalized progress `0..1`.
 * @returns Interpolated `{ x, z, rotY }`.
 */
function sampleWaypointPath(
  points: readonly [number, number][],
  progress: number
): { x: number; z: number; rotY: number } {
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const len = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
    segLengths.push(len);
    total += len;
  }

  let target = Math.max(0, Math.min(1, progress)) * total;
  for (let i = 0; i < segLengths.length; i += 1) {
    const segLen = segLengths[i];
    if (target <= segLen || i === segLengths.length - 1) {
      const t = segLen > 0 ? Math.max(0, Math.min(1, target / segLen)) : 0;
      const dx = points[i + 1][0] - points[i][0];
      const dz = points[i + 1][1] - points[i][1];
      return {
        x: points[i][0] + dx * t,
        z: points[i][1] + dz * t,
        rotY: Math.atan2(dx, dz),
      };
    }
    target -= segLen;
  }
  const last = points[points.length - 1];
  return { x: last[0], z: last[1], rotY: 0 };
}

/**
 * Simple wall segment helper positioned by center and box dimensions.
 *
 * @param props - Box position, dimensions `[width, height, depth]`, and optional color.
 * @returns Styled dark noir wall mesh.
 */
function WallBox({
  position,
  args,
  color = CONFIG.STATION.WALL_COLOR,
}: {
  position: [number, number, number];
  args: [number, number, number];
  color?: string;
}) {
  return (
    <mesh position={position} receiveShadow castShadow>
      <boxGeometry args={args} />
      <meshStandardMaterial color={color} roughness={0.92} metalness={0.05} />
    </mesh>
  );
}

/**
 * Slim gallery picture light mounted above wall boards (Floor Plan & Case Board),
 * casting a crisp warm amber wash across the dark charcoal display from across the Hall.
 */
function BoardPictureLight({
  width = 1.08,
  y,
  lit = true,
}: {
  width?: number;
  y: number;
  lit?: boolean;
}) {
  return (
    <group position={[0, y, 0.14]}>
      {/* Wall brackets */}
      <mesh position={[-width * 0.36, -0.02, -0.07]}>
        <boxGeometry args={[0.04, 0.04, 0.14]} />
        <meshStandardMaterial color="#1d222c" roughness={0.65} metalness={0.45} />
      </mesh>
      <mesh position={[width * 0.36, -0.02, -0.07]}>
        <boxGeometry args={[0.04, 0.04, 0.14]} />
        <meshStandardMaterial color="#1d222c" roughness={0.65} metalness={0.45} />
      </mesh>
      {/* Slim matte hood bar */}
      <mesh position={[0, 0.02, 0.04]} castShadow>
        <boxGeometry args={[width, 0.055, 0.1]} />
        <meshStandardMaterial color="#252932" roughness={0.55} metalness={0.48} />
      </mesh>
      {/* Warm amber diffuser strip on underside */}
      <mesh position={[0, -0.01, 0.035]}>
        <boxGeometry args={[width - 0.08, 0.016, 0.055]} />
        <meshBasicMaterial color={lit ? '#F2B33D' : '#3a3428'} />
      </mesh>
      {/* Gentle local warm illumination directly on board face */}
      {lit && (
        <pointLight
          position={[0, -0.25, 0.34]}
          color="#F2B33D"
          intensity={5.5}
          distance={3.6}
          decay={1.8}
        />
      )}
    </group>
  );
}

/**
 * Hanging overhead amber lamp fixture emitting a focused downward light pool.
 *
 * @param props - World X/Z center and spotlight intensity, distance, angle, and floor pool opacity.
 * @returns Lamp fixture mesh and downward `#F2B33D` spotlight.
 */
function OverheadLamp({
  x,
  z,
  intensity = 34,
  distance = 9.5,
  angle = 0.62,
  poolOpacity = 0.14,
  cordLength = 0.7,
  lightDropY,
  flicker = false,
  flickerOnceTrigger = 0,
}: {
  x: number;
  z: number;
  intensity?: number;
  distance?: number;
  angle?: number;
  poolOpacity?: number;
  cordLength?: number;
  lightDropY?: number;
  flicker?: boolean;
  flickerOnceTrigger?: number;
}) {
  const target = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, -WALL_HEIGHT, 0);
    return obj;
  }, []);
  const spotRef = useRef<THREE.SpotLight | null>(null);
  const bulbMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const flickerOnceRemainingRef = useRef(0);
  const lastFlickerTriggerRef = useRef(flickerOnceTrigger);

  useEffect(() => {
    if (flickerOnceTrigger !== lastFlickerTriggerRef.current) {
      lastFlickerTriggerRef.current = flickerOnceTrigger;
      flickerOnceRemainingRef.current = 0.48;
    }
  }, [flickerOnceTrigger]);

  useFrame((state, delta) => {
    const spot = spotRef.current;
    if (!spot) return;

    if (flickerOnceRemainingRef.current > 0) {
      flickerOnceRemainingRef.current = Math.max(0, flickerOnceRemainingRef.current - Math.min(delta, 0.05));
      const p = 1 - flickerOnceRemainingRef.current / 0.48;
      const dip = p < 0.25 ? 0.28 : p < 0.48 ? 1.0 : p < 0.68 ? 0.42 : 1.0;
      spot.intensity = intensity * dip;
      if (bulbMatRef.current) {
        bulbMatRef.current.color.set(dip < 0.6 ? '#855c18' : CONFIG.STATION.LIGHT_COLOR);
      }
      return;
    }

    if (!flicker) {
      spot.intensity = intensity;
      if (bulbMatRef.current) {
        bulbMatRef.current.color.set(CONFIG.STATION.LIGHT_COLOR);
      }
      return;
    }
    const t = state.clock.elapsedTime;
    const wave = Math.sin(t * 17.3) * Math.sin(t * 6.7);
    const dip = wave > 0.72 ? 0.62 : 0.92 + Math.sin(t * 29) * 0.08;
    spot.intensity = intensity * dip;
    if (bulbMatRef.current) {
      bulbMatRef.current.color.set(dip < 0.75 ? '#b38028' : CONFIG.STATION.LIGHT_COLOR);
    }
  });

  const shadeY = -(cordLength + 0.04);
  const bulbY = shadeY - 0.09;

  return (
    <group position={[x, WALL_HEIGHT - 0.1, z]}>
      {/* Cord */}
      <mesh position={[0, -cordLength / 2, 0]}>
        <cylinderGeometry args={[0.02, 0.02, cordLength, 8]} />
        <meshStandardMaterial color="#2a3140" />
      </mesh>
      {/* Shade */}
      <mesh position={[0, shadeY, 0]}>
        <cylinderGeometry args={[0.16, 0.44, 0.16, 16]} />
        <meshStandardMaterial color="#151923" roughness={0.6} metalness={0.38} />
      </mesh>
      {/* Glowing amber bulb */}
      <mesh position={[0, bulbY, 0]}>
        <sphereGeometry args={[0.095, 12, 12]} />
        <meshBasicMaterial ref={bulbMatRef} color={CONFIG.STATION.LIGHT_COLOR} />
      </mesh>
      <primitive object={target} />
      <spotLight
        ref={spotRef}
        position={[0, lightDropY ?? bulbY - 0.04, 0]}
        target={target}
        color={CONFIG.STATION.LIGHT_COLOR}
        intensity={intensity}
        distance={distance}
        angle={angle}
        penumbra={0.62}
        decay={1.6}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={0.8}
        shadow-camera-far={9.5}
        shadow-bias={CONFIG.STATION.SHADOW_BIAS}
        shadow-normalBias={CONFIG.STATION.SHADOW_NORMAL_BIAS}
      />
      {/* Floor light pool disc directly beneath the fixture */}
      <mesh position={[0, -WALL_HEIGHT + 0.115, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.65, 28]} />
        <meshBasicMaterial
          color={CONFIG.STATION.LIGHT_COLOR}
          transparent
          opacity={poolOpacity}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/**
 * Low-poly metallic handcuffs resting on the interrogation table that smoothly
 * slide closer to the player as the escalation tier climbs (ending right in front
 * of the player in Tier 4 "Final warning").
 *
 * @param props - Active escalation tier identifier.
 * @returns Animated 3D handcuffs group.
 */
function TableHandcuffs({ tierId }: { tierId: EscalationTierId }) {
  const groupRef = useRef<THREE.Group | null>(null);
  const currentXRef = useRef(getHandcuffTableX(tierId));

  useFrame((_, delta) => {
    const grp = groupRef.current;
    if (!grp) return;
    const targetX = getHandcuffTableX(tierId);
    const alpha = 1 - Math.exp(-5.5 * Math.min(delta, 0.05));
    currentXRef.current += (targetX - currentXRef.current) * alpha;
    grp.position.x = currentXRef.current;
  });

  return (
    <group ref={groupRef} position={[getHandcuffTableX(tierId), 0.832, 0.02]} rotation={[0, 0.32, 0]}>
      {/* Left steel cuff ring */}
      <mesh position={[-0.085, 0, -0.02]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.052, 0.011, 6, 14]} />
        <meshStandardMaterial color="#cfd7e3" metalness={0.85} roughness={0.22} flatShading />
      </mesh>
      {/* Right steel cuff ring */}
      <mesh position={[0.085, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.052, 0.011, 6, 14]} />
        <meshStandardMaterial color="#cfd7e3" metalness={0.85} roughness={0.22} flatShading />
      </mesh>
      {/* Center chain links */}
      <mesh position={[0, 0.002, 0]} rotation={[0, -0.22, 0]}>
        <boxGeometry args={[0.07, 0.012, 0.018]} />
        <meshStandardMaterial color="#b4bfce" metalness={0.82} roughness={0.28} flatShading />
      </mesh>
    </group>
  );
}

/**
 * Amber police case folder on the interrogation table that slams sharply down
 * whenever `slamTrigger` increments (entering Tier 3 "Prime suspect").
 *
 * @param props - Monotonic slam trigger counter.
 * @returns Animated case file mesh.
 */
function SlammableCaseFile({ slamTrigger }: { slamTrigger: number }) {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const animRef = useRef(0);
  const lastTriggerRef = useRef(slamTrigger);

  useEffect(() => {
    if (slamTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = slamTrigger;
      animRef.current = 0.36;
    }
  }, [slamTrigger]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (animRef.current > 0) {
      animRef.current = Math.max(0, animRef.current - Math.min(delta, 0.05));
      const p = 1 - animRef.current / 0.36; // 0 -> 1
      if (p < 0.35) {
        // Quick wind-up lift
        const up = p / 0.35;
        mesh.position.y = 0.835 + up * 0.24;
        mesh.rotation.z = up * 0.16;
      } else if (p < 0.58) {
        // Hard slam down onto the table
        const down = (p - 0.35) / 0.23;
        mesh.position.y = 0.835 + (1 - down * down) * 0.24;
        mesh.rotation.z = (1 - down) * 0.16;
      } else {
        // Micro-bounce settle
        const bounce = (p - 0.58) / 0.42;
        mesh.position.y = 0.835 + Math.sin(bounce * Math.PI) * 0.025;
        mesh.rotation.z = 0;
      }
      mesh.rotation.y = 0.28 - p * 0.18;
    } else {
      mesh.position.y = 0.835;
      mesh.rotation.z = 0;
    }
  });

  return (
    <mesh ref={meshRef} position={[-0.12, 0.835, 0.28]} rotation={[0, 0.28, 0]} castShadow>
      <boxGeometry args={[0.52, 0.028, 0.42]} />
      <meshStandardMaterial color="#8f6b29" roughness={0.85} flatShading />
    </mesh>
  );
}

/**
 * Escalation-aware 3D Inspector Deshmukh inside the Interrogation Room:
 * - Tier 1: seated calmly
 * - Tier 2: seated leaning forward across the table
 * - Tier 3 ("Prime suspect"): stands up and paces behind his side of the table
 * - Tier 4 ("Final warning") / arrest: stands close right at the table edge leaning in
 *
 * @param props - Escalation tier, interrogation active flag, eavesdrop speaker, and live audio bridge.
 * @returns Animated Inspector Deshmukh Three.js group.
 */
function InterrogationInspector({
  inInterrogationMode,
  suspicion,
  closingDramaActive,
  eavesdropPhase,
  eavesdropSpeaker,
  inspectorAudioRef,
}: {
  inInterrogationMode: boolean;
  suspicion: number;
  closingDramaActive: boolean;
  eavesdropPhase: EavesdropPhase;
  eavesdropSpeaker: 'INSPECTOR' | 'LEO' | null;
  inspectorAudioRef?: MutableRefObject<LiveAudioBridge>;
}) {
  const built = useMemo(() => buildCharacter(INSPECTOR_SPEC), []);
  const groupRef = useRef<THREE.Group | null>(null);
  const rimLightRef = useRef<THREE.PointLight | null>(null);
  const followLightRef = useRef<THREE.PointLight | null>(null);
  const lastSeatedRef = useRef<boolean | null>(null);
  const walkerRef = useRef<MoreauWalkerState>(createMoreauWalkerState());

  useEffect(() => {
    return () => {
      built.dispose();
    };
  }, [built]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const group = groupRef.current;
    if (!group) return;

    const live = inInterrogationMode ? inspectorAudioRef?.current : undefined;
    const isLiveTalking = Boolean(live && (live.isSpeaking || live.level > 0.02));
    const isRohanSceneTalking =
      !inInterrogationMode && eavesdropPhase === 'running' && eavesdropSpeaker === 'INSPECTOR';

    const effectiveSuspicion = inInterrogationMode
      ? closingDramaActive
        ? 100
        : suspicion
      : 0;
    const isAngry = effectiveSuspicion >= CONFIG.CHARACTERS.MOREAU_ANGRY_MIN;
    const isSuspicious =
      !isAngry && effectiveSuspicion >= CONFIG.CHARACTERS.MOREAU_SUSPICIOUS_MIN;
    const isSeated = !isAngry && !isSuspicious;
    const snap = lastSeatedRef.current !== isSeated;
    lastSeatedRef.current = isSeated;

    let posX: number = MOREAU_CHAIR_SEAT.x;
    let posY: number = CONFIG.STATION.INSPECTOR_CHAIR_SEAT_TOP_Y;
    let posZ: number = MOREAU_CHAIR_SEAT.z;
    let rotY = Math.PI / 2;
    let mode: 'sit' | 'talk' | 'walk' | 'idle' = isSeated ? 'sit' : 'idle';
    let speed = 0;
    let tapFile = false;
    let chairRest = false;
    let chairLean = false;

    if (!isSeated) {
      if (snap) {
        // Begin standing cleanly beside his seat before routing around the south side of the chair.
        walkerRef.current = createMoreauWalkerState();
      }
      const step = stepMoreauWalker(
        walkerRef.current,
        dt,
        isAngry ? 'angry' : 'suspicious',
        isLiveTalking
      );
      posX = step.x;
      posY = 0;
      posZ = step.z;
      rotY = step.rotY;
      mode = step.mode;
      speed = step.speed;
      chairRest = step.chairRest;
      chairLean = step.chairLean;

      // Apply exact turn-walk-turn heading & position with zero strafing drift.
      group.position.set(posX, posY, posZ);
      group.rotation.y = rotY;
    } else {
      // Calm seated at table; occasionally taps the case file when listening.
      mode = isLiveTalking || isRohanSceneTalking ? 'talk' : 'sit';
      tapFile = mode === 'sit';
      if (snap) {
        group.position.set(posX, posY, posZ);
        group.rotation.y = rotY;
      } else {
        const pAlpha = 1 - Math.exp(-7.5 * dt);
        group.position.x += (posX - group.position.x) * pAlpha;
        group.position.y += (posY - group.position.y) * pAlpha;
        group.position.z += (posZ - group.position.z) * pAlpha;
        let yawDiff = rotY - group.rotation.y;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        group.rotation.y += yawDiff * Math.min(1, dt * 9);
      }
    }

    const audioLevel = isLiveTalking
      ? Math.min(1, (live?.level ?? 0) * CONFIG.CHARACTERS.TALK_AUDIO_GAIN)
      : isRohanSceneTalking
        ? 0.75
        : 0;

    // Track Moreau continuously with a warm back-rim light + gentle overhead fill so he never leaves the light.
    if (rimLightRef.current) {
      rimLightRef.current.position.set(
        group.position.x - 0.72,
        group.position.y + 1.48,
        group.position.z - 0.32
      );
    }
    if (followLightRef.current) {
      followLightRef.current.position.set(
        group.position.x + 0.62,
        2.55,
        group.position.z - 0.12
      );
    }

    updateCharacterAnimation(
      built,
      {
        mode,
        speed,
        audioLevel,
        seated: isSeated,
        tapFile,
        chairRest,
        chairLean,
        glanceAtMirror: !inInterrogationMode && eavesdropPhase === 'running',
        snap,
      },
      state.clock.elapsedTime,
      dt
    );
  });

  return (
    <>
      <group
        ref={groupRef}
        position={[-1.52, CONFIG.STATION.INSPECTOR_CHAIR_SEAT_TOP_Y, -2.65]}
        rotation={[0, Math.PI / 2, 0]}
      >
        <primitive object={built.group} />
      </group>
      {/* Persistent rim & tracking lights strictly scoped to Moreau (never dim with suspicion tier, no shadows) */}
      <pointLight
        ref={rimLightRef}
        position={[-2.24, 1.96, -2.97]}
        color="#f2b33d"
        intensity={inInterrogationMode ? 9.5 : 0}
        distance={3.8}
        decay={1.5}
      />
      <pointLight
        ref={followLightRef}
        position={[-0.9, 2.55, -2.77]}
        color="#ffdfa6"
        intensity={inInterrogationMode ? 11.5 : 0}
        distance={5.2}
        decay={1.5}
      />
    </>
  );
}

/**
 * Dark painted-steel 3-piece door frame; displays a soft amber inner highlight
 * ONLY when `highlighted` is true (player is standing near this door).
 *
 * @param props - Door width, height, and proximity highlight flag.
 * @returns Door frame Three.js group.
 */
function DoorFrame({
  width,
  height,
  highlighted = false,
}: {
  width: number;
  height: number;
  highlighted?: boolean;
}) {
  const frameThick = 0.085;
  const frameDepth = 0.24;
  const trimThick = 0.022;
  return (
    <group>
      <mesh position={[-(width / 2 + frameThick / 2), height / 2, 0]}>
        <boxGeometry args={[frameThick, height + frameThick, frameDepth]} />
        <meshStandardMaterial
          color={highlighted ? '#3d3f48' : '#262d3b'}
          roughness={0.58}
          metalness={0.42}
        />
      </mesh>
      <mesh position={[width / 2 + frameThick / 2, height / 2, 0]}>
        <boxGeometry args={[frameThick, height + frameThick, frameDepth]} />
        <meshStandardMaterial
          color={highlighted ? '#3d3f48' : '#262d3b'}
          roughness={0.58}
          metalness={0.42}
        />
      </mesh>
      <mesh position={[0, height + frameThick / 2, 0]}>
        <boxGeometry args={[width + frameThick * 2, frameThick, frameDepth]} />
        <meshStandardMaterial
          color={highlighted ? '#3d3f48' : '#262d3b'}
          roughness={0.58}
          metalness={0.42}
        />
      </mesh>
      {highlighted && (
        <>
          <mesh position={[-(width / 2 + 0.004), height / 2, 0.125]}>
            <boxGeometry args={[trimThick, height, 0.014]} />
            <meshStandardMaterial
              color="#F2B33D"
              emissive="#F2B33D"
              emissiveIntensity={0.34}
              transparent
              opacity={0.68}
            />
          </mesh>
          <mesh position={[width / 2 + 0.004, height / 2, 0.125]}>
            <boxGeometry args={[trimThick, height, 0.014]} />
            <meshStandardMaterial
              color="#F2B33D"
              emissive="#F2B33D"
              emissiveIntensity={0.34}
              transparent
              opacity={0.68}
            />
          </mesh>
          <mesh position={[0, height + 0.004, 0.125]}>
            <boxGeometry args={[width + 0.028, trimThick, 0.014]} />
            <meshStandardMaterial
              color="#F2B33D"
              emissive="#F2B33D"
              emissiveIntensity={0.34}
              transparent
              opacity={0.68}
            />
          </mesh>
        </>
      )}
    </group>
  );
}

/**
 * Painted metal door nameplate mounted above a precinct door (dark steel plate,
 * off-white typography, thin coloured stripe — no neon glow).
 *
 * @param props - Procedural sign texture, dimensions, vertical/depth offsets.
 * @returns Physical painted metal sign group.
 */
function PaintedDoorSign({
  texture,
  width,
  height,
  y = 2.58,
  z = 0.125,
}: {
  texture: THREE.CanvasTexture;
  width: number;
  height: number;
  y?: number;
  z?: number;
}) {
  return (
    <group position={[0, y, z]}>
      <mesh position={[0, 0, -0.014]} castShadow>
        <boxGeometry args={[width + 0.04, height + 0.04, 0.026]} />
        <meshStandardMaterial color="#181d26" roughness={0.62} metalness={0.55} />
      </mesh>
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial
          map={texture}
          roughness={0.68}
          metalness={0.22}
          emissive="#d8d4c8"
          emissiveMap={texture}
          emissiveIntensity={0.22}
        />
      </mesh>
    </group>
  );
}

/**
 * Small hooded status beacon mounted above the Interrogation Room door.
 *
 * @param props - Bulb color, lit state, and vertical/depth offsets.
 * @returns Hooded status light group.
 */
function DoorStatusLight({
  color,
  lit = true,
  y = 2.94,
  z = 0.14,
}: {
  color: string;
  lit?: boolean;
  y?: number;
  z?: number;
}) {
  return (
    <group position={[0, y, z]}>
      <mesh position={[0, 0.02, -0.02]}>
        <boxGeometry args={[0.2, 0.09, 0.08]} />
        <meshStandardMaterial color="#1a202b" roughness={0.55} metalness={0.5} />
      </mesh>
      <mesh position={[0, -0.01, 0.02]}>
        <sphereGeometry args={[0.046, 12, 10]} />
        <meshStandardMaterial
          color={lit ? color : '#313948'}
          emissive={lit ? color : '#000000'}
          emissiveIntensity={lit ? 1.35 : 0}
          roughness={0.28}
          metalness={0.1}
        />
      </mesh>
      {lit && (
        <pointLight position={[0, -0.02, 0.16]} color={color} intensity={1.1} distance={1.5} decay={2} />
      )}
    </group>
  );
}

interface StationArchitectureProps {
  eavesdropPhase: EavesdropPhase;
  eavesdropSpeaker: 'INSPECTOR' | 'LEO' | null;
  isKnockWindowOpen: boolean;
  nearbyInteractableId: StationInteractableId | null;
  rohanEnterProgress: number;
  rohanExitProgress: number;
  inInterrogationMode: boolean;
  escalationTierId: EscalationTierId;
  suspicion?: number;
  closingDramaActive?: boolean;
  fileSlamTrigger: number;
  inspectorAudioRef?: MutableRefObject<LiveAudioBridge>;
  leoAudioRef?: MutableRefObject<LiveAudioBridge>;
}

/**
 * Renders the Station V2 two-space noir precinct: dim Hall + bright Interrogation Room
 * separated by ONE huge 6 m glass/one-way-mirror wall and connected by a single door.
 *
 * @param props - Eavesdrop phase/speaker, knock window flag, nearby interactable, Rohan walk progress, interrogation flag, escalation tier, slam trigger, and audio bridge.
 * @returns Complete Station V2 Three.js scene group.
 */
export function StationArchitecture({
  eavesdropPhase,
  eavesdropSpeaker,
  isKnockWindowOpen,
  nearbyInteractableId,
  rohanEnterProgress,
  rohanExitProgress,
  inInterrogationMode,
  escalationTierId,
  suspicion = 0,
  closingDramaActive = false,
  fileSlamTrigger,
  inspectorAudioRef,
  leoAudioRef,
}: StationArchitectureProps) {
  logCall('StationArchitecture.render', {
    eavesdropPhase,
    nearbyInteractableId,
    inInterrogationMode,
    escalationTierId,
  });

  const isLampOnlyMode =
    inInterrogationMode && (escalationTierId === 'tier4' || escalationTierId === 'arrest');
  const shouldLampFlicker =
    inInterrogationMode && (escalationTierId === 'tier2' || escalationTierId === 'tier3');
  const closingFlickerTrigger = closingDramaActive ? 1 : 0;

  const mapTexture = useMemo(() => createTownMapTexture(), []);
  const corkBoardTexture = useMemo(() => createCorkBoardTexture(), []);
  const clockTexture = useMemo(() => createWallClockTexture(), []);
  const doorOccupiedSign = useMemo(
    () => createSignTexture('INTERROGATION', 'OCCUPIED', '#E5484D'),
    []
  );
  const doorYourTurnSign = useMemo(
    () => createSignTexture('INTERROGATION', 'YOUR TURN · WALK IN', '#F2B33D'),
    []
  );
  const exitSignTexture = useMemo(
    () => createSignTexture('EXIT', 'PRÉFECTURE DE POLICE', '#6B7B8C'),
    []
  );

  useEffect(() => {
    return () => {
      mapTexture.dispose();
      corkBoardTexture.dispose();
      clockTexture.dispose();
      doorOccupiedSign.dispose();
      doorYourTurnSign.dispose();
      exitSignTexture.dispose();
    };
  }, [
    mapTexture,
    corkBoardTexture,
    clockTexture,
    doorOccupiedSign,
    doorYourTurnSign,
    exitSignTexture,
  ]);

  const isDoorUnlocked = eavesdropPhase === 'unlocked';
  const isRohanWalkingThroughDoor =
    (eavesdropPhase === 'rohan-entering' && rohanEnterProgress > 0.42 && rohanEnterProgress < 0.85) ||
    (eavesdropPhase === 'rohan-exiting' && rohanExitProgress > 0.15 && rohanExitProgress < 0.58);

  // Compute Leo's position & pose across all Station V2 phases.
  let rohanX: number = CONFIG.ALIBI_PREP.BENCH_SIT_POSITION.x;
  let rohanY: number = CONFIG.STATION.BENCH_SEAT_TOP_Y;
  let rohanZ: number = CONFIG.ALIBI_PREP.BENCH_SIT_POSITION.z;
  let rohanRotY = eavesdropPhase === 'waiting' ? Math.PI * 0.72 : Math.PI; // Angled toward player during bench alibi prep!
  let rohanMode: 'sit' | 'walk' | 'talk' | 'idle' = 'sit';
  let rohanSpeed = 0;
  let rohanFidget = true;
  let rohanAudioLevel = 0;

  if (eavesdropPhase === 'rohan-entering') {
    const sample = sampleWaypointPath(ROHAN_WALK_WAYPOINTS, rohanEnterProgress);
    rohanX = sample.x;
    rohanY = 0;
    rohanZ = sample.z;
    rohanRotY = sample.rotY;
    rohanMode = 'walk';
    rohanSpeed = 2.9;
    rohanFidget = false;
  } else if (eavesdropPhase === 'running') {
    // Seated inside the brightly lit Interrogation Room facing Inspector Moreau (-X)
    rohanX = CONFIG.STATION.SEATED_POSITION.x;
    rohanY = CONFIG.STATION.SUSPECT_CHAIR_SEAT_TOP_Y;
    rohanZ = CONFIG.STATION.SEATED_POSITION.z;
    rohanRotY = CONFIG.STATION.SEATED_ROTATION_Y;
    rohanMode = eavesdropSpeaker === 'LEO' ? 'talk' : 'sit';
    rohanFidget = eavesdropSpeaker !== 'LEO';
    rohanAudioLevel = eavesdropSpeaker === 'LEO' ? 0.72 : 0;
  } else if (eavesdropPhase === 'rohan-exiting') {
    const reversed = [...ROHAN_WALK_WAYPOINTS].reverse();
    const sample = sampleWaypointPath(reversed, rohanExitProgress);
    rohanX = sample.x;
    rohanY = 0;
    rohanZ = sample.z;
    rohanRotY = sample.rotY;
    rohanMode = 'walk';
    rohanSpeed = 2.8;
    rohanFidget = false;
  }

  return (
    <group>
      {/* Continuous dark floor slab spanning both spaces */}
      <mesh position={[0, 0, 0.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 14]} />
        <meshStandardMaterial color={CONFIG.STATION.FLOOR_COLOR} roughness={0.86} metalness={0.1} />
      </mesh>

      {/* Ceiling slab */}
      <mesh position={[0, WALL_HEIGHT, 0.4]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[10, 14]} />
        <meshStandardMaterial color="#0b0e14" roughness={0.95} />
      </mesh>

      {/* Outer perimeter walls enclosing Hall (Z: 0..6.4) + Interrogation Room (Z: -5.6..0) */}
      {/* South Wall (Hall back) */}
      <WallBox position={[0, WALL_HEIGHT / 2, 6.5]} args={[8.6, WALL_HEIGHT, WALL_THICKNESS]} />
      {/* North Wall (Interrogation Room back) */}
      <WallBox position={[0, WALL_HEIGHT / 2, -5.7]} args={[8.6, WALL_HEIGHT, WALL_THICKNESS]} />
      {/* West Wall */}
      <WallBox position={[-4.3, WALL_HEIGHT / 2, 0.4]} args={[WALL_THICKNESS, WALL_HEIGHT, 12.4]} />
      {/* East Wall */}
      <WallBox position={[4.3, WALL_HEIGHT / 2, 0.4]} args={[WALL_THICKNESS, WALL_HEIGHT, 12.4]} />

      {/* ================= DIVIDING WALL (Z = 0): HUGE 6 m GLASS + SINGLE DOOR ================= */}
      {(() => {
        const glassSillY = CONFIG.MIRROR.SILL_HEIGHT;
        const glassTopY = CONFIG.MIRROR.TOP_HEIGHT;
        const glassHeight = glassTopY - glassSillY;
        const glassCenterY = glassSillY + glassHeight / 2;
        const headerHeight = WALL_HEIGHT - glassTopY;
        return (
          <>
            {/* Left structural pier (X: -4.2 .. -3.6) */}
            <WallBox position={[-3.9, WALL_HEIGHT / 2, 0]} args={[0.62, WALL_HEIGHT, WALL_THICKNESS]} color="#1f2533" />
            {/* Solid lower wall under the raised glass window (same wall material & color) */}
            <WallBox position={[-0.6, glassSillY / 2, 0]} args={[6.0, glassSillY, WALL_THICKNESS]} color="#1f2533" />
            {/* Upper header above the glass window */}
            <WallBox position={[-0.6, glassTopY + headerHeight / 2, 0]} args={[6.0, headerHeight, WALL_THICKNESS]} color="#1f2533" />
            {/* Center-right pier between glass edge (+2.4) and door opening (+2.86) */}
            <WallBox position={[2.63, WALL_HEIGHT / 2, 0]} args={[0.46, WALL_HEIGHT, WALL_THICKNESS]} color="#1f2533" />
            {/* Far-right pier beyond door opening (+4.04 .. +4.2) */}
            <WallBox position={[4.12, WALL_HEIGHT / 2, 0]} args={[0.2, WALL_HEIGHT, WALL_THICKNESS]} color="#1f2533" />
            {/* Lintel above the Interrogation Room door (Y: 2.24..4.4, X: 2.86..4.04) */}
            <WallBox position={[3.45, 3.32, 0]} args={[1.18, 2.16, WALL_THICKNESS]} color="#1f2533" />

            {/* ONE HUGE 6 m GLASS WALL (clear from Hall, dark one-way mirror inside Room) */}
            <OneWayMirror
              side={inInterrogationMode ? 'mirror' : 'hall'}
              position={[CONFIG.MIRROR.PANE_CENTER_X, glassCenterY, 0]}
              highlighted={nearbyInteractableId === 'glass-wall' && isKnockWindowOpen}
              showSilhouette={true}
            />
          </>
        );
      })()}

      {/* SINGLE INTERROGATION ROOM DOOR (X = +3.45, Z = 0) */}
      <group position={[CONFIG.EAVESDROP.DOOR_POSITION.x, 0, 0]}>
        <DoorFrame
          width={1.16}
          height={2.24}
          highlighted={isDoorUnlocked}
        />
        {/* Door leaf swings slightly ajar while Rohan walks through */}
        <group
          position={[-0.58, 0, 0]}
          rotation={[0, isRohanWalkingThroughDoor ? -1.05 : 0, 0]}
        >
          <mesh position={[0.58, 1.12, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.16, 2.24, 0.08]} />
            <meshStandardMaterial color="#252c3b" roughness={0.66} metalness={0.32} />
          </mesh>
          {/* Steel handle on Hall side */}
          <mesh position={[0.98, 1.05, 0.075]}>
            <boxGeometry args={[0.14, 0.05, 0.06]} />
            <meshStandardMaterial color="#9aa4b5" metalness={0.72} roughness={0.3} />
          </mesh>
          {/* Steel handle on Room side */}
          <mesh position={[0.98, 1.05, -0.075]}>
            <boxGeometry args={[0.14, 0.05, 0.06]} />
            <meshStandardMaterial color="#9aa4b5" metalness={0.72} roughness={0.3} />
          </mesh>
        </group>
        {/* Painted metal sign plate & overhead status light facing the Hall */}
        <PaintedDoorSign
          texture={isDoorUnlocked ? doorYourTurnSign : doorOccupiedSign}
          width={1.36}
          height={0.42}
        />
        <DoorStatusLight
          color={isDoorUnlocked ? '#F2B33D' : eavesdropPhase === 'running' ? '#F2B33D' : '#E5484D'}
          lit
        />
      </group>

      {/* ================= THE HALL (DIM WAITING + WATCHING SPACE, Z: 0..6.4) ================= */}
      {/* Two dim Hall lamps (switched off in Tier 4 lamp-only mode) */}
      <OverheadLamp
        x={-1.4}
        z={3.4}
        intensity={isLampOnlyMode ? 0 : 30}
        distance={10}
        angle={0.72}
        poolOpacity={isLampOnlyMode ? 0 : 0.09}
      />
      <OverheadLamp
        x={2.4}
        z={3.9}
        intensity={isLampOnlyMode ? 0 : 24}
        distance={9.5}
        angle={0.72}
        poolOpacity={isLampOnlyMode ? 0 : 0.07}
      />

      {/* Long Wooden Bench facing the 6 m glass wall (seat top = 0.51, grounded at y = 0) */}
      <group position={[-0.6, 0, 3.55]}>
        {/* Wooden seat */}
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.2, 0.12, 0.64]} />
          <meshStandardMaterial color="#5e412c" roughness={0.82} flatShading />
        </mesh>
        {/* Backrest slats on +Z side so occupants face -Z toward the glass */}
        <mesh position={[0, 0.9, 0.27]} castShadow receiveShadow>
          <boxGeometry args={[3.2, 0.18, 0.07]} />
          <meshStandardMaterial color="#523724" roughness={0.84} flatShading />
        </mesh>
        <mesh position={[0, 0.68, 0.27]} castShadow receiveShadow>
          <boxGeometry args={[3.2, 0.14, 0.07]} />
          <meshStandardMaterial color="#4a3120" roughness={0.84} flatShading />
        </mesh>
        {/* Grounded steel legs & backrest posts */}
        {[-1.38, 0, 1.38].map((lx) => (
          <group key={`hall-bench-leg-${lx}`}>
            <mesh position={[lx, 0.205, -0.22]} castShadow>
              <boxGeometry args={[0.08, 0.41, 0.08]} />
              <meshStandardMaterial color="#1a202b" roughness={0.68} metalness={0.42} />
            </mesh>
            <mesh position={[lx, 0.49, 0.27]} castShadow>
              <boxGeometry args={[0.08, 0.98, 0.08]} />
              <meshStandardMaterial color="#1a202b" roughness={0.68} metalness={0.42} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Framed MUSÉE LUMIÈRE · FLOOR PLAN on the West Wall (charcoal board + amber picture light) */}
      <group position={[-4.16, 1.85, 3.05]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0, -0.04]} castShadow>
          <boxGeometry args={[2.6, 1.66, 0.08]} />
          <meshStandardMaterial color="#181b22" roughness={0.65} metalness={0.32} />
        </mesh>
        <mesh position={[0, 0, 0.01]}>
          <planeGeometry args={[2.42, 1.48]} />
          <meshStandardMaterial
            map={mapTexture}
            emissive="#fff7e8"
            emissiveMap={mapTexture}
            emissiveIntensity={isLampOnlyMode ? 0.08 : 0.42}
            roughness={0.88}
            metalness={0}
          />
        </mesh>
        <BoardPictureLight width={1.18} y={0.95} lit={!isLampOnlyMode} />
      </group>

      {/* Round Precinct Wall Clock on the West Wall near the glass */}
      <group position={[-4.17, 2.95, 1.15]} rotation={[0, Math.PI / 2, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.34, 0.36, 0.08, 24]} />
          <meshStandardMaterial color="#1b202b" roughness={0.5} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.045]}>
          <circleGeometry args={[0.31, 24]} />
          <meshStandardMaterial map={clockTexture} roughness={0.7} />
        </mesh>
      </group>

      {/* Decorative EXIT Door on the West Wall (South end, no prompt) */}
      <group position={[-4.16, 0, 5.35]} rotation={[0, Math.PI / 2, 0]}>
        <DoorFrame width={1.15} height={2.24} highlighted={false} />
        <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.15, 2.24, 0.08]} />
          <meshStandardMaterial color="#212734" roughness={0.7} metalness={0.28} />
        </mesh>
        {/* Panic push-bar decoration */}
        <mesh position={[0, 1.02, 0.075]}>
          <boxGeometry args={[0.78, 0.06, 0.06]} />
          <meshStandardMaterial color="#7d8798" metalness={0.7} roughness={0.35} />
        </mesh>
        <PaintedDoorSign texture={exitSignTexture} width={1.1} height={0.34} y={2.56} z={0.06} />
      </group>

      {/* Dark Charcoal Case Board with Empty Frame, 23:10 Note, Suspect Silhouettes & Red String on East Wall */}
      <group position={[4.16, 1.85, 3.85]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, 0, -0.025]} castShadow>
          <boxGeometry args={[2.18, 1.26, 0.06]} />
          <meshStandardMaterial color="#181b22" roughness={0.65} metalness={0.32} />
        </mesh>
        <mesh position={[0, 0, 0.01]}>
          <planeGeometry args={[2.04, 1.12]} />
          <meshStandardMaterial
            map={corkBoardTexture}
            emissive="#fff7e8"
            emissiveMap={corkBoardTexture}
            emissiveIntensity={isLampOnlyMode ? 0.08 : 0.42}
            roughness={0.88}
            metalness={0}
          />
        </mesh>
        <mesh position={[0, -0.63, 0.04]} castShadow>
          <boxGeometry args={[2.14, 0.036, 0.07]} />
          <meshStandardMaterial color="#1f232c" roughness={0.62} metalness={0.35} />
        </mesh>
        <BoardPictureLight width={1.06} y={0.75} lit={!isLampOnlyMode} />
      </group>

      {/* Precinct Water Cooler on the East Wall (grounded at y = 0, clear of door threshold) */}
      <group position={[3.82, 0, 2.65]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.46, 1.04, 0.46]} />
          <meshStandardMaterial color="#87919e" roughness={0.62} metalness={0.18} flatShading />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[0.48, 0.08, 0.48]} />
          <meshStandardMaterial color="#1c212c" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.78, 0.205]}>
          <boxGeometry args={[0.3, 0.26, 0.08]} />
          <meshStandardMaterial color="#252c38" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.65, 0.25]}>
          <boxGeometry args={[0.32, 0.03, 0.09]} />
          <meshStandardMaterial color="#181d26" roughness={0.6} />
        </mesh>
        <mesh position={[-0.07, 0.84, 0.24]}>
          <boxGeometry args={[0.04, 0.05, 0.06]} />
          <meshStandardMaterial color="#4e8ee0" roughness={0.4} />
        </mesh>
        <mesh position={[0.07, 0.84, 0.24]}>
          <boxGeometry args={[0.04, 0.05, 0.06]} />
          <meshStandardMaterial color="#d84d4d" roughness={0.4} />
        </mesh>
        <mesh position={[0.265, 0.86, 0.04]} castShadow>
          <cylinderGeometry args={[0.045, 0.045, 0.36, 10]} />
          <meshStandardMaterial color="#cad2dd" roughness={0.45} transparent opacity={0.8} />
        </mesh>
        <mesh position={[0, 1.07, 0]}>
          <cylinderGeometry args={[0.15, 0.17, 0.08, 12]} />
          <meshStandardMaterial color="#262e3c" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.33, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.18, 0.44, 14]} />
          <meshStandardMaterial
            color="#6ea8db"
            transparent
            opacity={0.56}
            roughness={0.22}
            metalness={0.08}
          />
        </mesh>
        <mesh position={[0, 1.25, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.26, 12]} />
          <meshStandardMaterial color="#4a88c2" transparent opacity={0.62} roughness={0.18} />
        </mesh>
      </group>

      {/* ================= THE INTERROGATION ROOM (BRIGHTLY LIT, Z: -5.6..0) ================= */}
      {/* Bright hanging overhead lamp centered directly over the table (flickers in Tier 2/3, sole light in Tier 4) */}
      <OverheadLamp
        x={-0.6}
        z={-2.8}
        intensity={
          isLampOnlyMode
            ? CONFIG.STATION.INTERROGATION_LAMP_TIER4_INTENSITY
            : CONFIG.STATION.INTERROGATION_LAMP_INTENSITY
        }
        distance={isLampOnlyMode ? 11.5 : 13.5}
        angle={isLampOnlyMode ? 0.88 : 0.92}
        poolOpacity={isLampOnlyMode ? 0.24 : 0.18}
        cordLength={CONFIG.STATION.INTERROGATION_LAMP_CORD_LENGTH}
        lightDropY={-1.05}
        flicker={shouldLampFlicker && !closingDramaActive}
        flickerOnceTrigger={closingFlickerTrigger}
      />
      {/* Tight warm table bounce + persistent player rim/fill (never dims with tier; zero wall smudge spill) */}
      <pointLight
        position={[-0.65, 1.2, -2.7]}
        color="#f2b33d"
        intensity={isLampOnlyMode ? 5.5 : 7.5}
        distance={3.2}
        decay={1.8}
      />
      {inInterrogationMode && (
        <>
          {/* Warm rim light behind the player character */}
          <pointLight
            position={[1.22, 1.58, -2.18]}
            color="#f2b33d"
            intensity={8.5}
            distance={3.8}
            decay={1.5}
          />
          {/* Subtle body fill so the player's outfit & outline always read in Tier 3 / Tier 4 */}
          <pointLight
            position={[0.12, 1.48, -2.85]}
            color="#f0d7a3"
            intensity={5.5}
            distance={2.9}
            decay={1.6}
          />
        </>
      )}

      {/* Interrogation Table (oriented perpendicular to glass so both faces are visible!) */}
      <group position={[-0.6, 0, -2.8]}>
        <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.18, 0.08, 2.15]} />
          <meshStandardMaterial color="#2c313d" roughness={0.62} metalness={0.22} />
        </mesh>
        {[-0.48, 0.48].map((lx) =>
          [-0.92, 0.92].map((lz) => (
            <mesh key={`tbl-${lx}-${lz}`} position={[lx, 0.39, lz]} castShadow>
              <boxGeometry args={[0.08, 0.78, 0.08]} />
              <meshStandardMaterial color="#181b22" roughness={0.7} metalness={0.4} />
            </mesh>
          ))
        )}

        {/* Slammable amber case folder on the table (slams down on Tier 3 "Prime suspect") */}
        <SlammableCaseFile slamTrigger={fileSlamTrigger} />

        {/* Metallic handcuffs that slide across the table toward the player by escalation tier / closing drama */}
        <TableHandcuffs
          tierId={
            inInterrogationMode
              ? closingDramaActive
                ? 'arrest'
                : escalationTierId
              : 'tier1'
          }
        />

        {/* Inspector Moreau's leather pocket notebook on the table */}
        <group position={[-0.2, 0.822, -0.58]} rotation={[0, 0.45, 0]}>
          <mesh position={[0, 0.014, 0]} castShadow>
            <boxGeometry args={[0.18, 0.026, 0.24]} />
            <meshStandardMaterial color="#1f232c" flatShading roughness={0.78} />
          </mesh>
          <mesh position={[0.095, 0.016, 0]}>
            <boxGeometry args={[0.012, 0.022, 0.22]} />
            <meshStandardMaterial color="#dcd5c3" flatShading roughness={0.85} />
          </mesh>
        </group>

        {/* Parisian porcelain espresso cup & saucer on the table */}
        <group position={[-0.22, 0.82, 0.68]}>
          {/* Porcelain saucer */}
          <mesh position={[0, 0.008, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.058, 0.014, 12]} />
            <meshStandardMaterial color="#ebe6da" flatShading roughness={0.35} />
          </mesh>
          {/* Demitasse cup */}
          <mesh position={[0, 0.052, 0]} castShadow>
            <cylinderGeometry args={[0.044, 0.032, 0.082, 10]} />
            <meshStandardMaterial color="#f2ede2" flatShading roughness={0.3} />
          </mesh>
          {/* Dark espresso inside */}
          <mesh position={[0, 0.088, 0]}>
            <cylinderGeometry args={[0.038, 0.038, 0.01, 10]} />
            <meshStandardMaterial color="#2a1a12" flatShading roughness={0.35} />
          </mesh>
        </group>
      </group>

      {/* Inspector's Grounded Chair (West side of table; matte backrest/coat with zero self-shadow striping) */}
      <group position={[-1.52, 0, -2.65]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.08, 0.58]} />
          <meshStandardMaterial color="#1d222c" roughness={1} metalness={0} flatShading />
        </mesh>
        <mesh position={[0, 0.78, -0.24]} castShadow>
          <boxGeometry args={[0.62, 0.64, 0.07]} />
          <meshStandardMaterial color="#181c26" roughness={1} metalness={0} flatShading />
        </mesh>
        {/* Beige trench coat cleanly offset behind backrest (zero coplanar overlap, matte, no receiveShadow) */}
        <group position={[0, 0, -0.32]}>
          <mesh position={[0, 0.68, -0.055]} castShadow>
            <boxGeometry args={[0.56, 0.72, 0.08]} />
            <meshStandardMaterial color="#c4af8a" roughness={1} metalness={0} flatShading />
          </mesh>
          <mesh position={[0, 1.11, 0.04]} castShadow>
            <boxGeometry args={[0.6, 0.1, 0.14]} />
            <meshStandardMaterial color="#b09a75" roughness={1} metalness={0} flatShading />
          </mesh>
          <mesh position={[-0.31, 0.76, -0.045]} rotation={[0, 0, 0.12]} castShadow>
            <boxGeometry args={[0.13, 0.52, 0.09]} />
            <meshStandardMaterial color="#bca682" roughness={1} metalness={0} flatShading />
          </mesh>
          <mesh position={[0.31, 0.76, -0.045]} rotation={[0, 0, -0.12]} castShadow>
            <boxGeometry args={[0.13, 0.52, 0.09]} />
            <meshStandardMaterial color="#bca682" roughness={1} metalness={0} flatShading />
          </mesh>
        </group>

        {[-0.24, 0.24].map((lx) =>
          [-0.22, 0.22].map((lz) => (
            <mesh key={`ic-${lx}-${lz}`} position={[lx, 0.2, lz]} castShadow>
              <boxGeometry args={[0.06, 0.4, 0.06]} />
              <meshStandardMaterial color="#141820" roughness={0.72} metalness={0.35} />
            </mesh>
          ))
        )}
      </group>

      {/* Real 3D Inspector Deshmukh driven by escalation tier (calm -> lean forward -> stand & pace -> intense close) */}
      <InterrogationInspector
        inInterrogationMode={inInterrogationMode}
        suspicion={suspicion}
        closingDramaActive={closingDramaActive}
        eavesdropPhase={eavesdropPhase}
        eavesdropSpeaker={eavesdropSpeaker}
        inspectorAudioRef={inspectorAudioRef}
      />

      {/* Suspect's Grounded Chair (East side of table, facing -X toward Inspector) */}
      <group
        position={[CONFIG.STATION.SEATED_POSITION.x, 0, CONFIG.STATION.SEATED_POSITION.z]}
        rotation={[0, CONFIG.STATION.SEATED_ROTATION_Y, 0]}
      >
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.52, 0.07, 0.5]} />
          <meshStandardMaterial color="#242934" roughness={0.8} flatShading />
        </mesh>
        <mesh position={[0, 0.74, -0.21]} castShadow>
          <boxGeometry args={[0.52, 0.54, 0.07]} />
          <meshStandardMaterial color="#202530" roughness={0.8} flatShading />
        </mesh>
        {[-0.21, 0.21].map((lx) =>
          [-0.2, 0.2].map((lz) => (
            <mesh key={`sc-${lx}-${lz}`} position={[lx, 0.2025, lz]} castShadow>
              <boxGeometry args={[0.05, 0.405, 0.05]} />
              <meshStandardMaterial color="#161a23" roughness={0.72} metalness={0.35} />
            </mesh>
          ))
        )}
      </group>

      {/* Real 3D Blocky Leo NPC (Hall bench live voice -> walks through door -> interrogation chair -> bench) */}
      {!inInterrogationMode && (
        <CharacterFigure
          spec={LEO_SPEC}
          position={[rohanX, rohanY, rohanZ]}
          rotation={[0, rohanRotY, 0]}
          mode={rohanMode}
          seated={rohanMode === 'sit' || rohanMode === 'talk'}
          speed={rohanSpeed}
          fidget={rohanFidget}
          audioLevel={rohanAudioLevel}
          audioRef={eavesdropPhase === 'waiting' ? leoAudioRef : undefined}
        />
      )}

      {/* NE Corner CCTV camera housing inside Interrogation Room */}
      <group position={[3.65, 3.15, -5.2]} rotation={[0.35, -2.4, 0]}>
        <mesh>
          <boxGeometry args={[0.18, 0.14, 0.36]} />
          <meshStandardMaterial color="#202530" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.19]}>
          <sphereGeometry args={[0.04, 8, 8]} />
          <meshBasicMaterial color="#E5484D" />
        </mesh>
      </group>
    </group>
  );
}
