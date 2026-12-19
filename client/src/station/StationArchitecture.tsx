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
import type { StationInteractableId } from './stationLayout.js';
import {
  createCorkBoardTexture,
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
 * Dark painted-steel 3-piece door frame (left jamb, right jamb, top lintel).
 * By default it has no neon border; only when `highlighted` is true (player is near
 * this door) does it display a soft amber proximity highlight.
 *
 * @param props - Door width, height, and whether the player is currently near this door.
 * @returns Door frame Three.js group.
 */
function LitDoorFrame({
  width,
  height,
  highlighted = false,
}: {
  width: number;
  height: number;
  highlighted?: boolean;
}) {
  const frameThick = 0.085;
  const frameDepth = 0.13;
  const trimThick = 0.022;
  return (
    <group position={[0, 0, 0.02]}>
      {/* Left jamb */}
      <mesh position={[-(width / 2 + frameThick / 2), height / 2, 0]}>
        <boxGeometry args={[frameThick, height + frameThick, frameDepth]} />
        <meshStandardMaterial
          color={highlighted ? '#3a3c44' : '#262d3b'}
          roughness={0.58}
          metalness={0.42}
        />
      </mesh>
      {/* Right jamb */}
      <mesh position={[width / 2 + frameThick / 2, height / 2, 0]}>
        <boxGeometry args={[frameThick, height + frameThick, frameDepth]} />
        <meshStandardMaterial
          color={highlighted ? '#3a3c44' : '#262d3b'}
          roughness={0.58}
          metalness={0.42}
        />
      </mesh>
      {/* Top lintel */}
      <mesh position={[0, height + frameThick / 2, 0]}>
        <boxGeometry args={[width + frameThick * 2, frameThick, frameDepth]} />
        <meshStandardMaterial
          color={highlighted ? '#3a3c44' : '#262d3b'}
          roughness={0.58}
          metalness={0.42}
        />
      </mesh>
      {/* Soft amber highlight shown ONLY on the door the player is near */}
      {highlighted && (
        <>
          <mesh position={[-(width / 2 + 0.004), height / 2, 0.068]}>
            <boxGeometry args={[trimThick, height, 0.014]} />
            <meshStandardMaterial
              color="#F2B33D"
              emissive="#F2B33D"
              emissiveIntensity={0.34}
              transparent
              opacity={0.68}
            />
          </mesh>
          <mesh position={[width / 2 + 0.004, height / 2, 0.068]}>
            <boxGeometry args={[trimThick, height, 0.014]} />
            <meshStandardMaterial
              color="#F2B33D"
              emissive="#F2B33D"
              emissiveIntensity={0.34}
              transparent
              opacity={0.68}
            />
          </mesh>
          <mesh position={[0, height + 0.004, 0.068]}>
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
 * Painted metal door nameplate mounted above a precinct door (dark steel plate with
 * off-white typography and a thin coloured stripe; non-neon matte metallic response).
 *
 * @param props - Procedural sign texture, plate width/height, Y offset, and optional Z/rotation.
 * @returns Physical painted metal sign mesh group.
 */
function PaintedDoorSign({
  texture,
  width,
  height,
  y = 2.58,
  z = 0.035,
  rotationY = 0,
}: {
  texture: THREE.CanvasTexture;
  width: number;
  height: number;
  y?: number;
  z?: number;
  rotationY?: number;
}) {
  return (
    <group position={[0, y, z]} rotation={[0, rotationY, 0]}>
      {/* Dark painted metal backing plate */}
      <mesh position={[0, 0, -0.014]} castShadow>
        <boxGeometry args={[width + 0.04, height + 0.04, 0.026]} />
        <meshStandardMaterial color="#181d26" roughness={0.62} metalness={0.55} />
      </mesh>
      {/* Front painted face */}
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
 * Compact precinct door status beacon mounted above a door nameplate:
 * red = locked, amber = occupied/ready, blue = observation.
 *
 * @param props - Status bulb color, lit state, and vertical offset.
 * @returns Hooded status bulb mesh group with tiny localized light spill.
 */
function DoorStatusLight({
  color,
  lit = true,
  y = 2.94,
  z = 0.055,
}: {
  color: string;
  lit?: boolean;
  y?: number;
  z?: number;
}) {
  return (
    <group position={[0, y, z]}>
      {/* Dark steel wall mount bracket & protective hood */}
      <mesh position={[0, 0.02, -0.02]}>
        <boxGeometry args={[0.2, 0.09, 0.08]} />
        <meshStandardMaterial color="#1a202b" roughness={0.55} metalness={0.5} />
      </mesh>
      {/* Rounded status glass bulb */}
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
      {lit && <pointLight position={[0, -0.02, 0.14]} color={color} intensity={1.1} distance={1.4} decay={2} />}
    </group>
  );
}

import type { EavesdropPhase } from './useEavesdropScene.js';

interface StationArchitectureProps {
  eavesdropPhase: EavesdropPhase;
  eavesdropSpeaker: 'INSPECTOR' | 'ROHAN' | null;
  nearbyInteractableId: StationInteractableId | null;
  rohanEnterProgress: number;
  rohanExitProgress: number;
  inInterrogationMode: boolean;
  inspectorAudioRef?: MutableRefObject<LiveAudioBridge>;
}

/**
 * Renders the complete 3D noir police station geometry, painted metal door signs with
 * status lights, frosted translucent glass on Door 01 exposing blurred silhouettes of the
 * real Inspector & Rohan models inside Room 01, right-wall hallway furnishings (cork board
 * with photos & red string, wooden bench, water cooler, second dim ceiling lamp), blocky
 * Rohan NPC, Room 02 Inspector Deshmukh with live audio gestures, and noir lighting.
 *
 * @param props - Eavesdrop state, nearby interactable ID, Rohan progress, Room 02 flag, and audio bridge.
 * @returns Three.js group containing Waiting Area, Hallway, Room 01 staging, and Room 02.
 */
export function StationArchitecture({
  eavesdropPhase,
  eavesdropSpeaker,
  nearbyInteractableId,
  rohanEnterProgress,
  rohanExitProgress,
  inInterrogationMode,
  inspectorAudioRef,
}: StationArchitectureProps) {
  logCall('StationArchitecture.render', { eavesdropPhase, nearbyInteractableId, inInterrogationMode });

  const mapTexture = useMemo(() => createTownMapTexture(), []);
  const corkBoardTexture = useMemo(() => createCorkBoardTexture(), []);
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
      corkBoardTexture.dispose();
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
    corkBoardTexture,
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
      {/* Primary hallway lamp centered near interrogation & observation doors */}
      <OverheadLamp x={0} z={-1.75} intensity={64} distance={11.0} angle={0.68} />
      {/* Second dimmer ceiling lamp over right-side corridor props so no area falls pitch-black */}
      <OverheadLamp x={0.95} z={0.85} intensity={40} distance={9.5} angle={0.68} />

      {/* Hallway West Wall */}
      <WallBox position={[-2.7, WALL_HEIGHT / 2, -1.0]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.2]} />
      {/* Hallway East Wall */}
      <WallBox position={[2.7, WALL_HEIGHT / 2, -1.0]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.2]} />

      {/* Right Hallway Wall: Investigation Cork Board with Photos & Red String */}
      <group position={[2.56, 1.82, -1.55]} rotation={[0, -Math.PI / 2, 0]}>
        {/* Dark walnut wood frame */}
        <mesh position={[0, 0, -0.025]} castShadow>
          <boxGeometry args={[2.06, 1.18, 0.05]} />
          <meshStandardMaterial color="#36271d" roughness={0.78} flatShading />
        </mesh>
        {/* Cork board surface with polaroids & red string */}
        <mesh position={[0, 0, 0.005]}>
          <planeGeometry args={[1.92, 1.04]} />
          <meshStandardMaterial map={corkBoardTexture} roughness={0.88} metalness={0.04} />
        </mesh>
        {/* Chalk/pin tray ledge along bottom */}
        <mesh position={[0, -0.59, 0.045]} castShadow>
          <boxGeometry args={[2.02, 0.04, 0.09]} />
          <meshStandardMaterial color="#2a1e17" roughness={0.75} />
        </mesh>
      </group>

      {/* Right Hallway Wall: Wooden Waiting Bench beneath Cork Board (grounded y = 0) */}
      <group position={[2.28, 0, -1.55]} rotation={[0, -Math.PI / 2, 0]}>
        {/* Warm aged wood seat planks */}
        <mesh position={[0, 0.46, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.64, 0.08, 0.56]} />
          <meshStandardMaterial color="#5e412c" roughness={0.82} flatShading />
        </mesh>
        {/* Wooden backrest slats */}
        <mesh position={[0, 0.86, -0.22]} castShadow receiveShadow>
          <boxGeometry args={[1.64, 0.16, 0.06]} />
          <meshStandardMaterial color="#533825" roughness={0.84} flatShading />
        </mesh>
        <mesh position={[0, 0.67, -0.22]} castShadow receiveShadow>
          <boxGeometry args={[1.64, 0.12, 0.06]} />
          <meshStandardMaterial color="#4b3221" roughness={0.84} flatShading />
        </mesh>
        {/* Grounded steel legs & backrest uprights */}
        {[-0.68, 0.68].map((lx) => (
          <group key={`hb-${lx}`}>
            <mesh position={[lx, 0.21, 0.2]} castShadow>
              <boxGeometry args={[0.07, 0.42, 0.07]} />
              <meshStandardMaterial color="#1a202b" roughness={0.65} metalness={0.45} />
            </mesh>
            <mesh position={[lx, 0.48, -0.22]} castShadow>
              <boxGeometry args={[0.07, 0.96, 0.07]} />
              <meshStandardMaterial color="#1a202b" roughness={0.65} metalness={0.45} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Right Hallway Wall: Precinct Water Cooler (grounded y = 0) */}
      <group position={[2.28, 0, 0.85]} rotation={[0, -Math.PI / 2, 0]}>
        {/* Cabinet body */}
        <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.46, 1.04, 0.46]} />
          <meshStandardMaterial color="#87919e" roughness={0.62} metalness={0.18} flatShading />
        </mesh>
        {/* Dark base plinth grounded at y = 0 */}
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[0.48, 0.08, 0.48]} />
          <meshStandardMaterial color="#1c212c" roughness={0.7} />
        </mesh>
        {/* Recessed dispensing alcove */}
        <mesh position={[0, 0.78, 0.205]}>
          <boxGeometry args={[0.3, 0.26, 0.08]} />
          <meshStandardMaterial color="#252c38" roughness={0.75} />
        </mesh>
        {/* Drip tray */}
        <mesh position={[0, 0.65, 0.25]}>
          <boxGeometry args={[0.32, 0.03, 0.09]} />
          <meshStandardMaterial color="#181d26" roughness={0.6} />
        </mesh>
        {/* Cold (blue) & Hot (red) spigots */}
        <mesh position={[-0.07, 0.84, 0.24]}>
          <boxGeometry args={[0.04, 0.05, 0.06]} />
          <meshStandardMaterial color="#4e8ee0" roughness={0.4} />
        </mesh>
        <mesh position={[0.07, 0.84, 0.24]}>
          <boxGeometry args={[0.04, 0.05, 0.06]} />
          <meshStandardMaterial color="#d84d4d" roughness={0.4} />
        </mesh>
        {/* Side paper cup dispenser tube */}
        <mesh position={[0.265, 0.86, 0.04]} castShadow>
          <cylinderGeometry args={[0.045, 0.045, 0.36, 10]} />
          <meshStandardMaterial color="#cad2dd" roughness={0.45} transparent opacity={0.8} />
        </mesh>
        {/* Bottle collar */}
        <mesh position={[0, 1.07, 0]}>
          <cylinderGeometry args={[0.15, 0.17, 0.08, 12]} />
          <meshStandardMaterial color="#262e3c" roughness={0.5} />
        </mesh>
        {/* Translucent 20L water jug */}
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
        {/* Water fill core inside jug */}
        <mesh position={[0, 1.25, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.26, 12]} />
          <meshStandardMaterial
            color="#4a88c2"
            transparent
            opacity={0.62}
            roughness={0.18}
          />
        </mesh>
      </group>

      {/* Evidence Room Locked Door (West wall) — painted metal sign + red locked status light */}
      <group position={[-2.56, 0, -0.5]} rotation={[0, Math.PI / 2, 0]}>
        <LitDoorFrame width={1.15} height={2.24} highlighted={nearbyInteractableId === 'evidence-door'} />
        <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.15, 2.24, 0.09]} />
          <meshStandardMaterial color="#232936" roughness={0.68} metalness={0.28} />
        </mesh>
        {/* Handle */}
        <mesh position={[0.38, 1.05, 0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial color="#8c96a8" metalness={0.7} roughness={0.32} />
        </mesh>
        {/* Painted metal sign plate + red locked status light */}
        <PaintedDoorSign texture={evidenceSignTexture} width={1.34} height={0.42} />
        <DoorStatusLight color="#E5484D" lit />
      </group>

      {/* OBSERVATION ROOM Door (Hallway West Wall, Z = -2.25) — blue status light */}
      <group position={[-2.56, 0, -2.25]} rotation={[0, Math.PI / 2, 0]}>
        <LitDoorFrame width={1.1} height={2.24} highlighted={nearbyInteractableId === 'observation-door'} />
        <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.1, 2.24, 0.09]} />
          <meshStandardMaterial color="#1f2735" roughness={0.66} metalness={0.32} />
        </mesh>
        <mesh position={[0.38, 1.05, 0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial color="#8c96a8" metalness={0.72} roughness={0.3} />
        </mesh>
        <PaintedDoorSign texture={observationDoorSign} width={1.38} height={0.42} />
        <DoorStatusLight color="#4E8EE0" lit />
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

      {/* INTERROGATION 01 Door (Left, X = -1.3) — Double-frosted glass showing silhouettes only */}
      <group position={[-1.3, 0, -3.88]}>
        <LitDoorFrame
          width={1.2}
          height={2.24}
          highlighted={nearbyInteractableId === 'interrogation-01-door'}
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
          <meshStandardMaterial color="#9aa4b5" metalness={0.72} roughness={0.3} />
        </mesh>
        {/* Inner milky frosted diffuser layer so figures read strictly as silhouettes */}
        <mesh position={[0, 1.55, -0.025]}>
          <planeGeometry args={[0.84, 0.94]} />
          <meshStandardMaterial
            map={frostedGlassTexture}
            color="#c3cedd"
            transparent
            opacity={eavesdropPhase === 'running' ? 0.64 : 0.78}
            roughness={0.98}
            metalness={0.02}
            emissive={eavesdropPhase === 'running' ? '#d9a44b' : '#1b2230'}
            emissiveIntensity={eavesdropPhase === 'running' ? 0.16 : 0.04}
            depthWrite={false}
          />
        </mesh>
        {/* Outer frosted glass pane */}
        <mesh position={[0, 1.55, 0.02]}>
          <planeGeometry args={[0.84, 0.94]} />
          <meshStandardMaterial
            map={frostedGlassTexture}
            color="#d2dce8"
            transparent
            opacity={eavesdropPhase === 'running' ? 0.48 : 0.62}
            roughness={0.96}
            metalness={0.04}
            emissive={eavesdropPhase === 'running' ? '#F2B33D' : '#18202c'}
            emissiveIntensity={eavesdropPhase === 'running' ? 0.12 : 0.04}
            depthWrite={false}
          />
        </mesh>
        {/* Subtle center mullion bar for authentic precinct door look */}
        <mesh position={[0, 1.55, 0.032]}>
          <boxGeometry args={[0.03, 0.94, 0.03]} />
          <meshStandardMaterial color="#1d222e" roughness={0.6} />
        </mesh>
        <PaintedDoorSign
          texture={eavesdropPhase === 'running' ? door01OccupiedSign : door01VacantSign}
          width={1.48}
          height={0.44}
        />
        {/* Amber occupied status light */}
        <DoorStatusLight color="#F2B33D" lit={eavesdropPhase === 'running'} />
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
          highlighted={nearbyInteractableId === 'interrogation-door'}
        />
        <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.2, 2.24, 0.08]} />
          <meshStandardMaterial color="#262d3b" roughness={0.66} metalness={0.3} />
        </mesh>
        {/* Brushed steel handle */}
        <mesh position={[0.4, 1.05, 0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial color="#9aa4b5" metalness={0.72} roughness={0.3} />
        </mesh>
        {/* Subtle dark frosted view slit (non-neon) */}
        <mesh position={[0, 1.62, 0.044]}>
          <planeGeometry args={[0.62, 0.26]} />
          <meshStandardMaterial
            map={frostedGlassTexture}
            color="#313c4e"
            roughness={0.92}
            metalness={0.12}
          />
        </mesh>
        <PaintedDoorSign
          texture={room02Unlocked ? door02UnlockedSign : door02LockedSign}
          width={1.48}
          height={0.44}
        />
        {/* Red while locked, amber when unlocked/ready */}
        <DoorStatusLight color={room02Unlocked ? '#F2B33D' : '#E5484D'} lit />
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
            <LitDoorFrame
              width={1.05}
              height={2.2}
              highlighted={nearbyInteractableId === 'observation-exit'}
            />
            <mesh position={[0, 1.1, 0]}>
              <boxGeometry args={[1.05, 2.2, 0.08]} />
              <meshStandardMaterial color="#1e2533" roughness={0.68} />
            </mesh>
            <PaintedDoorSign
              texture={observationExitSign}
              width={1.22}
              height={0.36}
              y={2.52}
              z={-0.05}
              rotationY={Math.PI}
            />
            <DoorStatusLight color="#4E8EE0" lit y={2.86} z={-0.06} />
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
