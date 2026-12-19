/**
 * 3D Police Station Architecture (`client/src/station/StationArchitecture.tsx`)
 *
 * Feature:
 *   Builds the small dark police-noir station using simple box geometry,
 *   one warm amber overhead light per room, procedural wall map & door signage,
 *   bench, locked evidence door, and the interrogation room interior.
 *
 * Use cases:
 *   - Provide the walkable Waiting Area and Hallway connecting to Room 02.
 *   - Render the furnished Interrogation Room seen from the fixed `CAM 02` CCTV angle.
 */

import { useEffect, useMemo, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { INSPECTOR_SPEC, ROHAN_SPEC } from '../characters/cast.js';
import { CharacterFigure, type LiveAudioBridge } from '../characters/CharacterFigure.js';
import { logCall } from '../utils/logger.js';
import { OneWayMirror } from './OneWayMirror.js';
import {
  createFrostedGlassTexture,
  createSignTexture,
  createTownMapTexture,
} from './stationTextures.js';

const WALL_HEIGHT = 4.4;
const WALL_THICKNESS = 0.2;

/**
 * Simple wall segment helper positioned by center and box dimensions.
 *
 * @param props - Box position and dimensions `[width, height, depth]`.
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
 * Simple hanging overhead amber lamp fixture emitting a focused downward light pool
 * directly under the fixture so surrounding walls remain cool dark blue-grey.
 *
 * @param props - World X/Z center of the room and spotlight intensity/angle/distance.
 * @returns Lamp fixture mesh and focused downward `#F2B33D` spotlight.
 */
function OverheadLamp({
  x,
  z,
  intensity = 34,
  distance = 9.5,
  angle = 0.56,
}: {
  x: number;
  z: number;
  intensity?: number;
  distance?: number;
  angle?: number;
}) {
  const target = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, -WALL_HEIGHT, 0);
    return obj;
  }, []);

  return (
    <group position={[x, WALL_HEIGHT - 0.1, z]}>
      {/* Cord */}
      <mesh position={[0, -0.35, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.7, 8]} />
        <meshStandardMaterial color="#2a3140" />
      </mesh>
      {/* Shade */}
      <mesh position={[0, -0.74, 0]}>
        <cylinderGeometry args={[0.16, 0.42, 0.16, 16]} />
        <meshStandardMaterial color="#151923" roughness={0.6} metalness={0.38} />
      </mesh>
      {/* Glowing amber bulb */}
      <mesh position={[0, -0.83, 0]}>
        <sphereGeometry args={[0.09, 12, 12]} />
        <meshBasicMaterial color={CONFIG.STATION.LIGHT_COLOR} />
      </mesh>
      <primitive object={target} />
      <spotLight
        position={[0, -0.86, 0]}
        target={target}
        color={CONFIG.STATION.LIGHT_COLOR}
        intensity={intensity}
        distance={distance}
        angle={angle}
        penumbra={0.65}
        decay={1.2}
        castShadow
      />
      {/* Subtle bright pool disc on the floor directly beneath the lamp */}
      <mesh position={[0, -WALL_HEIGHT + 0.115, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.55, 28]} />
        <meshBasicMaterial
          color={CONFIG.STATION.LIGHT_COLOR}
          transparent
          opacity={0.14}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/**
 * Slightly lit 3-piece door frame (left jamb, right jamb, top lintel) with subtle
 * emissive inner trim so doors read sharply against the dark `#1A1E27` walls.
 *
 * @param props - Door width, height, and subtle accent trim color.
 * @returns Door frame Three.js group.
 */
function LitDoorFrame({
  width,
  height,
  accentColor,
  emissiveIntensity = 0.36,
}: {
  width: number;
  height: number;
  accentColor: string;
  emissiveIntensity?: number;
}) {
  const frameThick = 0.08;
  const frameDepth = 0.13;
  const trimThick = 0.025;
  return (
    <group position={[0, 0, 0.02]}>
      {/* Left jamb */}
      <mesh position={[-(width / 2 + frameThick / 2), height / 2, 0]}>
        <boxGeometry args={[frameThick, height + frameThick, frameDepth]} />
        <meshStandardMaterial color="#2b3344" roughness={0.5} metalness={0.45} />
      </mesh>
      {/* Right jamb */}
      <mesh position={[width / 2 + frameThick / 2, height / 2, 0]}>
        <boxGeometry args={[frameThick, height + frameThick, frameDepth]} />
        <meshStandardMaterial color="#2b3344" roughness={0.5} metalness={0.45} />
      </mesh>
      {/* Top lintel */}
      <mesh position={[0, height + frameThick / 2, 0]}>
        <boxGeometry args={[width + frameThick * 2, frameThick, frameDepth]} />
        <meshStandardMaterial color="#2b3344" roughness={0.5} metalness={0.45} />
      </mesh>
      {/* Subtle lit inner perimeter trim */}
      <mesh position={[-(width / 2 + 0.005), height / 2, 0.068]}>
        <boxGeometry args={[trimThick, height, 0.015]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={emissiveIntensity}
        />
      </mesh>
      <mesh position={[width / 2 + 0.005, height / 2, 0.068]}>
        <boxGeometry args={[trimThick, height, 0.015]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={emissiveIntensity}
        />
      </mesh>
      <mesh position={[0, height + 0.005, 0.068]}>
        <boxGeometry args={[width + 0.03, trimThick, 0.015]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={emissiveIntensity}
        />
      </mesh>
    </group>
  );
}

import type { EavesdropPhase } from './useEavesdropScene.js';

interface StationArchitectureProps {
  eavesdropPhase: EavesdropPhase;
  eavesdropSpeaker: 'INSPECTOR' | 'ROHAN' | null;
  rohanEnterProgress: number;
  rohanExitProgress: number;
  inInterrogationMode: boolean;
  inspectorAudioRef?: MutableRefObject<LiveAudioBridge>;
}

/**
 * Renders the complete 3D noir police station geometry, dual interrogation doors
 * (with frosted translucent glass on Door 01 exposing real animated Inspector & Rohan
 * models inside Room 01), blocky Rohan NPC, Room 02 Inspector Deshmukh with live audio
 * gestures, table props (khaki cap + cutting-chai glass), and noir lighting.
 *
 * @param props - Eavesdrop state, Rohan entry/exit progress, Room 02 mode flag, and audio bridge.
 * @returns Three.js group containing Waiting Area, Hallway, Room 01 staging, and Room 02.
 */
export function StationArchitecture({
  eavesdropPhase,
  eavesdropSpeaker,
  rohanEnterProgress,
  rohanExitProgress,
  inInterrogationMode,
  inspectorAudioRef,
}: StationArchitectureProps) {
  logCall('StationArchitecture.render', { eavesdropPhase, inInterrogationMode });

  const mapTexture = useMemo(() => createTownMapTexture(), []);
  const frostedGlassTexture = useMemo(() => createFrostedGlassTexture(), []);
  const evidenceSignTexture = useMemo(
    () => createSignTexture('INVESTIGATORS ONLY', 'EVIDENCE ROOM · LOCKED', '#E5484D'),
    []
  );
  const door01OccupiedSign = useMemo(
    () => createSignTexture('INTERROGATION 01', 'OCCUPIED · ROHAN', '#F2B33D'),
    []
  );
  const door01VacantSign = useMemo(
    () => createSignTexture('INTERROGATION 01', 'VACANT', '#8A93A6'),
    []
  );
  const door02LockedSign = useMemo(
    () => createSignTexture('INTERROGATION 02', 'WAIT FOR YOUR TURN', '#E5484D'),
    []
  );
  const door02UnlockedSign = useMemo(
    () => createSignTexture('INTERROGATION 02', 'PRESS [E] TO ENTER', '#F2B33D'),
    []
  );
  const observationDoorSign = useMemo(
    () => createSignTexture('OBSERVATION', 'ROOM 01 · ONE-WAY VIEW', '#6F9ED6'),
    []
  );
  const observationExitSign = useMemo(
    () => createSignTexture('HALLWAY', 'PRESS [E] TO EXIT', '#6F9ED6'),
    []
  );

  useEffect(() => {
    return () => {
      mapTexture.dispose();
      frostedGlassTexture.dispose();
      evidenceSignTexture.dispose();
      door01OccupiedSign.dispose();
      door01VacantSign.dispose();
      door02LockedSign.dispose();
      door02UnlockedSign.dispose();
      observationDoorSign.dispose();
      observationExitSign.dispose();
    };
  }, [
    mapTexture,
    frostedGlassTexture,
    evidenceSignTexture,
    door01OccupiedSign,
    door01VacantSign,
    door02LockedSign,
    door02UnlockedSign,
    observationDoorSign,
    observationExitSign,
  ]);

  const room02Unlocked = eavesdropPhase === 'unlocked';
  const showRohanHallwayNpc = eavesdropPhase !== 'running' && !inInterrogationMode;

  // Compute Rohan blocky character position & animation mode across station phases.
  let rohanX: number = CONFIG.ALIBI_PREP.BENCH_SIT_POSITION.x;
  let rohanY: number = CONFIG.STATION.BENCH_SEAT_TOP_Y;
  let rohanZ: number = CONFIG.ALIBI_PREP.BENCH_SIT_POSITION.z;
  let rohanRotY = Math.PI;
  let rohanMode: 'sit' | 'walk' | 'idle' = 'sit';
  let rohanSpeed = 0;
  let rohanFidget = true;

  if (eavesdropPhase === 'rohan-entering') {
    rohanX = -2.3 + rohanEnterProgress * 1.0;
    rohanY = 0;
    rohanZ = 6.18 + rohanEnterProgress * -9.53;
    rohanRotY = Math.PI;
    rohanMode = 'walk';
    rohanSpeed = 3.1;
    rohanFidget = false;
  } else if (eavesdropPhase === 'rohan-exiting') {
    rohanX = -1.3 + rohanExitProgress * -1.0;
    rohanY = 0;
    rohanZ = -3.35 + rohanExitProgress * 9.15;
    rohanRotY = 0;
    rohanMode = 'walk';
    rohanSpeed = 2.8;
    rohanFidget = false;
  } else if (eavesdropPhase === 'unlocked') {
    rohanX = CONFIG.ALIBI_PREP.BENCH_SIT_POSITION.x;
    rohanY = CONFIG.STATION.BENCH_SEAT_TOP_Y;
    rohanZ = CONFIG.ALIBI_PREP.BENCH_SIT_POSITION.z;
    rohanRotY = Math.PI;
    rohanMode = 'sit';
    rohanFidget = true;
  }

  return (
    <group>
      {/* Continuous dark floor slab */}
      <mesh position={[0, 0, -0.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 22]} />
        <meshStandardMaterial color={CONFIG.STATION.FLOOR_COLOR} roughness={0.84} metalness={0.12} />
      </mesh>

      {/* Ceiling slab */}
      <mesh position={[0, WALL_HEIGHT, -0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, 22]} />
        <meshStandardMaterial color="#0b0e14" roughness={0.95} />
      </mesh>

      {/* ================= WAITING AREA (X: -4.5..4.5, Z: 2.0..9.6) ================= */}
      <OverheadLamp x={0} z={4.9} intensity={75} distance={11.5} angle={0.68} />

      {/* South wall */}
      <WallBox position={[0, WALL_HEIGHT / 2, 9.7]} args={[9.4, WALL_HEIGHT, WALL_THICKNESS]} />
      {/* West wall */}
      <WallBox position={[-4.6, WALL_HEIGHT / 2, 5.85]} args={[WALL_THICKNESS, WALL_HEIGHT, 7.9]} />
      {/* East wall */}
      <WallBox position={[4.6, WALL_HEIGHT / 2, 5.85]} args={[WALL_THICKNESS, WALL_HEIGHT, 7.9]} />
      {/* North split walls flanking wider hallway doorway (X: -2.6..2.6 open) */}
      <WallBox position={[-3.6, WALL_HEIGHT / 2, 2.0]} args={[2.2, WALL_HEIGHT, WALL_THICKNESS]} />
      <WallBox position={[3.6, WALL_HEIGHT / 2, 2.0]} args={[2.2, WALL_HEIGHT, WALL_THICKNESS]} />

      {/* Waiting Area Bench at (-2.3, 6.2) — cool dark slate */}
      <group position={[-2.3, 0, 6.2]}>
        {/* Seat */}
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.0, 0.12, 0.68]} />
          <meshStandardMaterial color="#232833" roughness={0.78} metalness={0.14} />
        </mesh>
        {/* Backrest */}
        <mesh position={[0, 0.88, 0.28]} castShadow receiveShadow>
          <boxGeometry args={[2.0, 0.62, 0.1]} />
          <meshStandardMaterial color="#1c202a" roughness={0.8} metalness={0.14} />
        </mesh>
        {/* Legs */}
        {[-0.82, 0.82].map((lx) => (
          <mesh key={lx} position={[lx, 0.22, 0]} castShadow>
            <boxGeometry args={[0.1, 0.44, 0.56]} />
            <meshStandardMaterial color="#161b24" roughness={0.68} metalness={0.35} />
          </mesh>
        ))}
      </group>

      {/* Large Framed TOWN MAP on East Wall */}
      <group position={[4.46, 1.75, 5.2]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, 0, -0.04]} castShadow>
          <boxGeometry args={[2.95, 1.9, 0.08]} />
          <meshStandardMaterial color="#252932" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0, 0.01]}>
          <planeGeometry args={[2.75, 1.72]} />
          <meshStandardMaterial map={mapTexture} emissive="#F2B33D" emissiveIntensity={0.08} roughness={0.7} />
        </mesh>
      </group>

      {/* ================= WIDER HALLWAY (X: -2.6..2.6, Z: -4.0..2.0) ================= */}
      <OverheadLamp x={0} z={-0.3} intensity={65} distance={10.5} angle={0.68} />

      {/* Hallway West Wall */}
      <WallBox position={[-2.7, WALL_HEIGHT / 2, -1.0]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.2]} />
      {/* Hallway East Wall */}
      <WallBox position={[2.7, WALL_HEIGHT / 2, -1.0]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.2]} />

      {/* Evidence Room Locked Door (West wall) + Slightly Lit Frame + Sign */}
      <group position={[-2.56, 0, -0.5]} rotation={[0, Math.PI / 2, 0]}>
        <LitDoorFrame width={1.15} height={2.24} accentColor="#E5484D" emissiveIntensity={0.38} />
        <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.15, 2.24, 0.09]} />
          <meshStandardMaterial color="#232936" roughness={0.68} metalness={0.28} />
        </mesh>
        {/* Handle */}
        <mesh position={[0.38, 1.05, 0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial color="#E5484D" metalness={0.6} roughness={0.35} />
        </mesh>
        {/* Sign: INVESTIGATORS ONLY */}
        <mesh position={[0, 2.66, 0.03]}>
          <planeGeometry args={[1.38, 0.44]} />
          <meshBasicMaterial map={evidenceSignTexture} />
        </mesh>
      </group>

      {/* OBSERVATION ROOM Door (Hallway West Wall, Z = -2.25) */}
      <group position={[-2.56, 0, -2.25]} rotation={[0, Math.PI / 2, 0]}>
        <LitDoorFrame width={1.1} height={2.24} accentColor="#6F9ED6" emissiveIntensity={0.38} />
        <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.1, 2.24, 0.09]} />
          <meshStandardMaterial color="#1f2735" roughness={0.66} metalness={0.32} />
        </mesh>
        <mesh position={[0.38, 1.05, 0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial color="#6F9ED6" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 2.66, 0.03]}>
          <planeGeometry args={[1.44, 0.44]} />
          <meshBasicMaterial map={observationDoorSign} />
        </mesh>
      </group>

      {/* Interrogation Rooms Dividing Wall (Z = -4.0) with true cutout behind Door 01 window */}
      <WallBox position={[-3.35, WALL_HEIGHT / 2, -4.0]} args={[1.5, WALL_HEIGHT, WALL_THICKNESS]} />
      <WallBox position={[3.35, WALL_HEIGHT / 2, -4.0]} args={[1.5, WALL_HEIGHT, WALL_THICKNESS]} />
      {/* Left pillar next to Door 01 window */}
      <WallBox position={[-2.21, WALL_HEIGHT / 2, -4.0]} args={[0.98, WALL_HEIGHT, WALL_THICKNESS]} color="#212836" />
      {/* Right solid dividing wall covering Door 02 */}
      <WallBox position={[0.91, WALL_HEIGHT / 2, -4.0]} args={[3.58, WALL_HEIGHT, WALL_THICKNESS]} color="#212836" />
      {/* Lower sill below Door 01 frosted window */}
      <WallBox position={[-1.3, 0.54, -4.0]} args={[0.84, 1.08, WALL_THICKNESS]} color="#212836" />
      {/* Upper lintel above Door 01 frosted window */}
      <WallBox position={[-1.3, 3.21, -4.0]} args={[0.84, 2.38, WALL_THICKNESS]} color="#212836" />

      {/* INTERROGATION 01 Door (Left, X = -1.3) — Frosted translucent glass over real models */}
      <group position={[-1.3, 0, -3.88]}>
        <LitDoorFrame
          width={1.2}
          height={2.24}
          accentColor={eavesdropPhase === 'running' ? '#F2B33D' : '#556078'}
          emissiveIntensity={eavesdropPhase === 'running' ? 0.42 : 0.14}
        />
        {/* Lower solid door panel */}
        <mesh position={[0, 0.54, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.2, 1.08, 0.08]} />
          <meshStandardMaterial color="#252c3b" roughness={0.66} metalness={0.3} />
        </mesh>
        {/* Top door rail */}
        <mesh position={[0, 2.13, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.2, 0.22, 0.08]} />
          <meshStandardMaterial color="#252c3b" roughness={0.66} metalness={0.3} />
        </mesh>
        {/* Left & right vertical door stiles framing the frosted glass */}
        <mesh position={[-0.51, 1.55, 0]} castShadow>
          <boxGeometry args={[0.18, 0.94, 0.08]} />
          <meshStandardMaterial color="#252c3b" roughness={0.66} metalness={0.3} />
        </mesh>
        <mesh position={[0.51, 1.55, 0]} castShadow>
          <boxGeometry args={[0.18, 0.94, 0.08]} />
          <meshStandardMaterial color="#252c3b" roughness={0.66} metalness={0.3} />
        </mesh>
        {/* Door handle */}
        <mesh position={[0.45, 1.0, 0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial color="#F2B33D" metalness={0.7} roughness={0.3} />
        </mesh>
        {/* Blurred translucent frosted glass pane */}
        <mesh position={[0, 1.55, 0.01]}>
          <planeGeometry args={[0.84, 0.94]} />
          <meshStandardMaterial
            map={frostedGlassTexture}
            color="#d8e2f0"
            transparent
            opacity={eavesdropPhase === 'running' ? 0.56 : 0.72}
            roughness={0.94}
            metalness={0.05}
            emissive={eavesdropPhase === 'running' ? '#F2B33D' : '#1b2230'}
            emissiveIntensity={eavesdropPhase === 'running' ? 0.2 : 0.06}
            depthWrite={false}
          />
        </mesh>
        {/* Subtle center mullion bar for authentic precinct door look */}
        <mesh position={[0, 1.55, 0.03]}>
          <boxGeometry args={[0.03, 0.94, 0.03]} />
          <meshStandardMaterial color="#1d222e" roughness={0.6} />
        </mesh>
        <mesh position={[0, 2.66, 0.05]}>
          <planeGeometry args={[1.56, 0.48]} />
          <meshBasicMaterial
            map={eavesdropPhase === 'running' ? door01OccupiedSign : door01VacantSign}
          />
        </mesh>
      </group>

      {/* Room 01 Staging behind Door 01 frosted glass (real Inspector + Rohan models) */}
      {!inInterrogationMode && (
        <group position={[-1.3, 0, -5.65]}>
          <pointLight
            position={[0, 2.7, 0.35]}
            color="#f2b33d"
            intensity={eavesdropPhase === 'running' ? 48 : 20}
            distance={7.5}
          />
          {/* Small Room 01 table silhouette */}
          <mesh position={[0, 0.76, 0]}>
            <boxGeometry args={[1.5, 0.08, 0.85]} />
            <meshStandardMaterial color="#252932" roughness={0.75} />
          </mesh>
          {/* Grounded Room 01 Inspector Chair */}
          <group position={[0, 0, -0.58]}>
            <mesh position={[0, 0.44, 0]}>
              <boxGeometry args={[0.58, 0.08, 0.54]} />
              <meshStandardMaterial color="#1d222c" roughness={0.8} flatShading />
            </mesh>
            {[-0.23, 0.23].map((lx) =>
              [-0.21, 0.21].map((lz) => (
                <mesh key={`r1i-${lx}-${lz}`} position={[lx, 0.2, lz]}>
                  <boxGeometry args={[0.055, 0.4, 0.055]} />
                  <meshStandardMaterial color="#141820" roughness={0.7} />
                </mesh>
              ))
            )}
          </group>
          {/* Real 3D Inspector Deshmukh seated flush on Room 01 chair top */}
          <CharacterFigure
            spec={INSPECTOR_SPEC}
            position={[0, CONFIG.STATION.INSPECTOR_CHAIR_SEAT_TOP_Y, -0.58]}
            rotation={[0, 0, 0]}
            mode={eavesdropPhase === 'running' && eavesdropSpeaker === 'INSPECTOR' ? 'talk' : 'sit'}
            seated
            leanIn={eavesdropPhase === 'running' && eavesdropSpeaker === 'INSPECTOR'}
            glanceAtMirror={eavesdropPhase === 'running'}
            audioLevel={eavesdropSpeaker === 'INSPECTOR' ? 0.75 : 0}
          />
          {/* Subtle Room 01 rear/east enclosure walls seen from the Observation Room */}
          <WallBox position={[0, WALL_HEIGHT / 2, -1.75]} args={[3.4, WALL_HEIGHT, 0.16]} color="#181e29" />
          <WallBox position={[1.75, WALL_HEIGHT / 2, 0]} args={[0.16, WALL_HEIGHT, 3.6]} color="#181e29" />
          {/* Real 3D Rohan seated flush on Room 01 chair during eavesdrop */}
          {eavesdropPhase === 'running' && (
            <>
              <group position={[0.12, 0, 0.56]}>
                <mesh position={[0, 0.44, 0]}>
                  <boxGeometry args={[0.52, 0.07, 0.5]} />
                  <meshStandardMaterial color="#242934" roughness={0.8} flatShading />
                </mesh>
                {[-0.21, 0.21].map((lx) =>
                  [-0.2, 0.2].map((lz) => (
                    <mesh key={`r1r-${lx}-${lz}`} position={[lx, 0.2025, lz]}>
                      <boxGeometry args={[0.05, 0.405, 0.05]} />
                      <meshStandardMaterial color="#141820" roughness={0.7} />
                    </mesh>
                  ))
                )}
              </group>
              <CharacterFigure
                spec={ROHAN_SPEC}
                position={[0.12, CONFIG.STATION.SUSPECT_CHAIR_SEAT_TOP_Y, 0.56]}
                rotation={[0, Math.PI, 0]}
                mode={eavesdropSpeaker === 'ROHAN' ? 'talk' : 'sit'}
                seated
                fidget={eavesdropSpeaker !== 'ROHAN'}
                audioLevel={eavesdropSpeaker === 'ROHAN' ? 0.7 : 0}
              />
            </>
          )}
        </group>
      )}

      {/* INTERROGATION 02 Door (Right, X = +1.3) — Player's Room */}
      <group position={[1.3, 0, -3.88]}>
        <LitDoorFrame
          width={1.2}
          height={2.24}
          accentColor={room02Unlocked ? '#F2B33D' : '#E5484D'}
          emissiveIntensity={room02Unlocked ? 0.48 : 0.32}
        />
        <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.2, 2.24, 0.08]} />
          <meshStandardMaterial color="#262d3b" roughness={0.66} metalness={0.3} />
        </mesh>
        <mesh position={[0.4, 1.05, 0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial
            color={room02Unlocked ? '#F2B33D' : '#E5484D'}
            metalness={0.7}
            roughness={0.3}
          />
        </mesh>
        <mesh position={[0, 1.62, 0.05]}>
          <planeGeometry args={[0.6, 0.28]} />
          <meshBasicMaterial
            color={room02Unlocked ? '#F2B33D' : '#E5484D'}
            opacity={room02Unlocked ? 0.32 : 0.16}
            transparent
          />
        </mesh>
        <mesh position={[0, 2.66, 0.05]}>
          <planeGeometry args={[1.56, 0.48]} />
          <meshBasicMaterial map={room02Unlocked ? door02UnlockedSign : door02LockedSign} />
        </mesh>
      </group>

      {/* Real 3D Blocky Rohan NPC: fidgets on bench, walks into Room 01, walks back out */}
      {showRohanHallwayNpc && (
        <CharacterFigure
          spec={ROHAN_SPEC}
          position={[rohanX, rohanY, rohanZ]}
          rotation={[0, rohanRotY, 0]}
          mode={rohanMode}
          speed={rohanSpeed}
          fidget={rohanFidget}
        />
      )}

      {/* ================= OBSERVATION ROOM (X: -5.8..-2.8, Z: -7.4..-3.4) ================= */}
      {!inInterrogationMode && (
        <group>
          {/* Dim covert floor */}
          <mesh position={[-4.3, 0.01, -5.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[3.1, 4.1]} />
            <meshStandardMaterial color="#181f2b" roughness={0.86} metalness={0.1} />
          </mesh>
          {/* Cool overhead observation fill so desk, chair, speaker & glass frame read clearly */}
          <pointLight position={[-4.35, 3.0, -5.3]} color="#9bbce8" intensity={28} distance={9} decay={1.2} />
          <pointLight position={[-4.3, 1.9, -4.1]} color="#7ea0cf" intensity={14} distance={6.5} decay={1.3} />

          {/* West, North, and South walls */}
          <WallBox position={[-5.8, WALL_HEIGHT / 2, -5.4]} args={[WALL_THICKNESS, WALL_HEIGHT, 4.2]} color="#1b2230" />
          <WallBox position={[-4.3, WALL_HEIGHT / 2, -7.4]} args={[3.2, WALL_HEIGHT, WALL_THICKNESS]} color="#1b2230" />
          <WallBox position={[-4.3, WALL_HEIGHT / 2, -3.4]} args={[3.2, WALL_HEIGHT, WALL_THICKNESS]} color="#1b2230" />

          {/* Shared East wall (X = -2.8) split cleanly around the 2.5m x 1.2m observation window */}
          <WallBox position={[-2.8, WALL_HEIGHT / 2, -3.9]} args={[0.16, WALL_HEIGHT, 1.0]} color="#202938" />
          <WallBox position={[-2.8, WALL_HEIGHT / 2, -7.15]} args={[0.16, WALL_HEIGHT, 0.5]} color="#202938" />
          <WallBox position={[-2.8, 0.525, -5.65]} args={[0.16, 1.05, 2.5]} color="#202938" />
          <WallBox position={[-2.8, 3.325, -5.65]} args={[0.16, 2.15, 2.5]} color="#202938" />

          {/* See-through tinted observation pane looking directly into Room 01 */}
          <OneWayMirror
            side="observation"
            position={[-2.8, CONFIG.MIRROR.PANE_CENTER_Y, -5.65]}
            rotation={[0, -Math.PI / 2, 0]}
          />

          {/* Desk */}
          <group position={[-5.0, 0, -5.9]}>
            <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.82, 0.07, 1.25]} />
              <meshStandardMaterial color="#1d222d" roughness={0.75} metalness={0.28} flatShading />
            </mesh>
            {[-0.35, 0.35].map((lx) =>
              [-0.55, 0.55].map((lz) => (
                <mesh key={`obs-d-${lx}-${lz}`} position={[lx, 0.36, lz]} castShadow>
                  <boxGeometry args={[0.06, 0.72, 0.06]} />
                  <meshStandardMaterial color="#141821" roughness={0.7} />
                </mesh>
              ))
            )}
          </group>

          {/* Chair grounded to y = 0 */}
          <group position={[-4.28, 0, -5.9]}>
            <mesh position={[0, 0.44, 0]} castShadow>
              <boxGeometry args={[0.48, 0.065, 0.48]} />
              <meshStandardMaterial color="#1c212c" roughness={0.82} flatShading />
            </mesh>
            <mesh position={[0.2, 0.72, 0]} castShadow>
              <boxGeometry args={[0.065, 0.52, 0.48]} />
              <meshStandardMaterial color="#181c25" roughness={0.82} flatShading />
            </mesh>
            {[-0.19, 0.19].map((lx) =>
              [-0.19, 0.19].map((lz) => (
                <mesh key={`obs-c-${lx}-${lz}`} position={[lx, 0.205, lz]}>
                  <boxGeometry args={[0.045, 0.41, 0.045]} />
                  <meshStandardMaterial color="#12161f" roughness={0.7} />
                </mesh>
              ))
            )}
          </group>

          {/* Old wall speaker box (OFF by default — eavesdropping at Door 01 stays the only way to hear) */}
          <group position={[-2.94, 1.9, -4.02]} rotation={[0, -Math.PI / 2, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.38, 0.46, 0.16]} />
              <meshStandardMaterial color="#252b36" roughness={0.72} metalness={0.3} flatShading />
            </mesh>
            <mesh position={[0, 0.04, 0.085]}>
              <planeGeometry args={[0.28, 0.28]} />
              <meshStandardMaterial color="#101319" roughness={0.9} />
            </mesh>
            {/* Unlit dark OFF indicator LED */}
            <mesh position={[0.12, -0.15, 0.086]}>
              <sphereGeometry args={[0.018, 8, 8]} />
              <meshBasicMaterial color="#3b2626" />
            </mesh>
          </group>

          {/* Exit door back to hallway */}
          <group position={[-3.55, 0, -3.52]}>
            <LitDoorFrame width={1.05} height={2.2} accentColor="#6F9ED6" emissiveIntensity={0.32} />
            <mesh position={[0, 1.1, 0]}>
              <boxGeometry args={[1.05, 2.2, 0.08]} />
              <meshStandardMaterial color="#1e2533" roughness={0.68} />
            </mesh>
            <mesh position={[0, 2.55, 0.06]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[1.25, 0.36]} />
              <meshBasicMaterial map={observationExitSign} />
            </mesh>
          </group>
        </group>
      )}

      {/* ================= INTERROGATION ROOM 02 (walls mounted only inside Room 02 so West wall never cuts Observation Room!) ================= */}
      {inInterrogationMode && (
        <>
          <OverheadLamp x={0} z={-7.0} intensity={82} distance={11.5} angle={0.7} />

          {/* Back North wall (Z = -10.1) split cleanly around Room 02's 2.5m x 1.2m one-way mirror centered in CAM 02 */}
          <WallBox position={[-3.75, WALL_HEIGHT / 2, -10.1]} args={[0.9, WALL_HEIGHT, WALL_THICKNESS]} />
          <WallBox position={[1.65, WALL_HEIGHT / 2, -10.1]} args={[5.1, WALL_HEIGHT, WALL_THICKNESS]} />
          <WallBox position={[-2.1, 0.45, -10.1]} args={[2.5, 0.9, WALL_THICKNESS]} />
          <WallBox position={[-2.1, 3.25, -10.1]} args={[2.5, 2.3, WALL_THICKNESS]} />
          <OneWayMirror
            side="mirror"
            position={[-2.1, 1.5, -10.02]}
            rotation={[0, 0, 0]}
            showSilhouette={true}
          />
          {/* West wall */}
          <WallBox position={[-4.1, WALL_HEIGHT / 2, -7.0]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.4]} />
          {/* East wall */}
          <WallBox position={[4.1, WALL_HEIGHT / 2, -7.0]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.4]} />
        </>
      )}

      {/* Interrogation Table */}
      <group position={[0, 0, -7.0]}>
        <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.3, 0.08, 1.15]} />
          <meshStandardMaterial color="#2a2d36" roughness={0.62} metalness={0.2} />
        </mesh>
        {[-0.98, 0.98].map((lx) =>
          [-0.45, 0.45].map((lz) => (
            <mesh key={`${lx}-${lz}`} position={[lx, 0.39, lz]} castShadow>
              <boxGeometry args={[0.08, 0.78, 0.08]} />
              <meshStandardMaterial color="#181b22" roughness={0.7} metalness={0.4} />
            </mesh>
          ))
        )}
        {/* Amber case folder on the table */}
        <mesh position={[0.22, 0.835, -0.05]} rotation={[0, 0.25, 0]}>
          <boxGeometry args={[0.42, 0.025, 0.54]} />
          <meshStandardMaterial color="#8f6b29" roughness={0.85} flatShading />
        </mesh>

        {/* Inspector's spare khaki cap resting on the interrogation table */}
        <group position={[-0.58, 0.82, -0.14]} rotation={[0, 0.42, 0]}>
          <mesh position={[0, 0.06, 0]} castShadow>
            <boxGeometry args={[0.28, 0.11, 0.26]} />
            <meshStandardMaterial color="#aa935c" flatShading roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.025, 0.16]} rotation={[0.12, 0, 0]} castShadow>
            <boxGeometry args={[0.27, 0.025, 0.14]} />
            <meshStandardMaterial color="#1d1e24" flatShading roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.075, 0.135]}>
            <boxGeometry args={[0.055, 0.055, 0.02]} />
            <meshStandardMaterial color="#f2b33d" flatShading roughness={0.35} metalness={0.7} />
          </mesh>
        </group>

        {/* Cutting-chai glass on the table */}
        <group position={[0.64, 0.82, -0.18]}>
          {/* Outer fluted glass */}
          <mesh position={[0, 0.075, 0]} castShadow>
            <cylinderGeometry args={[0.048, 0.036, 0.15, 8]} />
            <meshStandardMaterial
              color="#d7e1ea"
              transparent
              opacity={0.48}
              roughness={0.25}
              metalness={0.1}
            />
          </mesh>
          {/* Warm amber cutting chai inside */}
          <mesh position={[0, 0.055, 0]}>
            <cylinderGeometry args={[0.04, 0.032, 0.095, 8]} />
            <meshStandardMaterial color="#9e622b" flatShading roughness={0.45} />
          </mesh>
        </group>
      </group>

      {/* Two Grounded Suspect Chairs (seat top y = 0.475, legs grounded at y = 0) */}
      {[-0.45, 0.55].map((cx) => (
        <group key={cx} position={[cx, 0, -6.1]}>
          <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.52, 0.07, 0.5]} />
            <meshStandardMaterial color="#242934" roughness={0.8} flatShading />
          </mesh>
          <mesh position={[0, 0.74, 0.21]} castShadow>
            <boxGeometry args={[0.52, 0.54, 0.07]} />
            <meshStandardMaterial color="#202530" roughness={0.8} flatShading />
          </mesh>
          {[-0.21, 0.21].map((lx) =>
            [-0.2, 0.2].map((lz) => (
              <mesh key={`sc-${cx}-${lx}-${lz}`} position={[lx, 0.2025, lz]} castShadow>
                <boxGeometry args={[0.05, 0.405, 0.05]} />
                <meshStandardMaterial color="#161a23" roughness={0.72} metalness={0.35} />
              </mesh>
            ))
          )}
        </group>
      ))}

      {/* Inspector Deshmukh real 3D blocky character seated flush on grounded chair (top y = 0.48) */}
      <group position={[0, 0, -7.85]}>
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.08, 0.58]} />
          <meshStandardMaterial color="#1d222c" roughness={0.8} flatShading />
        </mesh>
        <mesh position={[0, 0.78, -0.24]} castShadow>
          <boxGeometry args={[0.62, 0.64, 0.08]} />
          <meshStandardMaterial color="#181c26" roughness={0.82} flatShading />
        </mesh>
        {[-0.24, 0.24].map((lx) =>
          [-0.22, 0.22].map((lz) => (
            <mesh key={`ic-${lx}-${lz}`} position={[lx, 0.2, lz]} castShadow>
              <boxGeometry args={[0.06, 0.4, 0.06]} />
              <meshStandardMaterial color="#141820" roughness={0.72} metalness={0.35} />
            </mesh>
          ))
        )}
        {inInterrogationMode && (
          <CharacterFigure
            spec={INSPECTOR_SPEC}
            position={[0, CONFIG.STATION.INSPECTOR_CHAIR_SEAT_TOP_Y, 0]}
            rotation={[0, 0, 0]}
            mode="sit"
            seated
            audioRef={inspectorAudioRef}
          />
        )}
      </group>

      {/* Corner CCTV housing prop */}
      <group position={[3.65, 2.95, -4.45]} rotation={[0.35, -2.35, 0]}>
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
