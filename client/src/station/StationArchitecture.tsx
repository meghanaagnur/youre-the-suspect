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

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import { createSignTexture, createTownMapTexture } from './stationTextures.js';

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
  rohanEnterProgress: number;
  rohanExitProgress: number;
}

/**
 * Renders the complete 3D noir police station geometry, dual interrogation doors,
 * Rohan NPC (seated on bench -> walking into Room 01 -> walking back out), and lighting.
 *
 * @param props - Active Room 01 eavesdrop phase and Rohan entry/exit progress (`0..1`).
 * @returns Three.js group containing Waiting Area, Hallway, and Interrogation Rooms.
 */
export function StationArchitecture({
  eavesdropPhase,
  rohanEnterProgress,
  rohanExitProgress,
}: StationArchitectureProps) {
  logCall('StationArchitecture.render', { eavesdropPhase });

  const mapTexture = useMemo(() => createTownMapTexture(), []);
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

  useEffect(() => {
    return () => {
      mapTexture.dispose();
      evidenceSignTexture.dispose();
      door01OccupiedSign.dispose();
      door01VacantSign.dispose();
      door02LockedSign.dispose();
      door02UnlockedSign.dispose();
    };
  }, [
    mapTexture,
    evidenceSignTexture,
    door01OccupiedSign,
    door01VacantSign,
    door02LockedSign,
    door02UnlockedSign,
  ]);

  const room02Unlocked = eavesdropPhase === 'unlocked';
  const showRohanMesh = eavesdropPhase !== 'running';

  // Compute Rohan NPC capsule world position across all station phases.
  let rohanX: number = CONFIG.ALIBI_PREP.BENCH_SIT_POSITION.x;
  let rohanY: number = CONFIG.ALIBI_PREP.BENCH_SIT_POSITION.y;
  let rohanZ: number = CONFIG.ALIBI_PREP.BENCH_SIT_POSITION.z;
  let rohanRotY = Math.PI * 0.5;

  if (eavesdropPhase === 'rohan-entering') {
    rohanX = -2.3 + rohanEnterProgress * 1.0;
    rohanY = 0.85;
    rohanZ = 6.15 + rohanEnterProgress * -9.5;
    rohanRotY = Math.PI;
  } else if (eavesdropPhase === 'rohan-exiting' || eavesdropPhase === 'unlocked') {
    rohanX = -1.3 + rohanExitProgress * -0.5;
    rohanY = 0.85;
    rohanZ = -3.35 + rohanExitProgress * 8.4;
    rohanRotY = 0;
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

      {/* Interrogation Rooms Dividing Wall (Z = -4.0) */}
      <WallBox position={[-3.35, WALL_HEIGHT / 2, -4.0]} args={[1.5, WALL_HEIGHT, WALL_THICKNESS]} />
      <WallBox position={[3.35, WALL_HEIGHT / 2, -4.0]} args={[1.5, WALL_HEIGHT, WALL_THICKNESS]} />
      <WallBox position={[0, WALL_HEIGHT / 2, -4.0]} args={[5.4, WALL_HEIGHT, WALL_THICKNESS]} color="#212836" />

      {/* INTERROGATION 01 Door (Left, X = -1.3) — Rohan's Room */}
      <group position={[-1.3, 0, -3.88]}>
        <LitDoorFrame
          width={1.2}
          height={2.24}
          accentColor={eavesdropPhase === 'running' ? '#F2B33D' : '#556078'}
          emissiveIntensity={eavesdropPhase === 'running' ? 0.42 : 0.14}
        />
        <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.2, 2.24, 0.08]} />
          <meshStandardMaterial color="#252c3b" roughness={0.66} metalness={0.3} />
        </mesh>
        <mesh position={[0.4, 1.05, 0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial color="#F2B33D" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.62, 0.05]}>
          <planeGeometry args={[0.6, 0.28]} />
          <meshBasicMaterial
            color="#F2B33D"
            opacity={eavesdropPhase === 'running' ? 0.34 : 0.08}
            transparent
          />
        </mesh>
        <mesh position={[0, 2.66, 0.05]}>
          <planeGeometry args={[1.56, 0.48]} />
          <meshBasicMaterial
            map={eavesdropPhase === 'running' ? door01OccupiedSign : door01VacantSign}
          />
        </mesh>
      </group>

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

      {/* Scripted NPC Rohan: seated on bench during prep, walking to/from Room 01 */}
      {showRohanMesh && (
        <group position={[rohanX, rohanY, rohanZ]} rotation={[0, rohanRotY, 0]}>
          <mesh castShadow>
            <capsuleGeometry args={[0.29, 0.88, 8, 14]} />
            <meshStandardMaterial color="#c99b66" roughness={0.68} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.4, 0.26]}>
            <boxGeometry args={[0.24, 0.09, 0.08]} />
            <meshStandardMaterial color="#202530" />
          </mesh>
        </group>
      )}

      {/* ================= INTERROGATION ROOM (X: -4..4, Z: -10..-4) ================= */}
      <OverheadLamp x={0} z={-7.0} intensity={82} distance={11.5} angle={0.7} />

      {/* Back North wall */}
      <WallBox position={[0, WALL_HEIGHT / 2, -10.1]} args={[8.4, WALL_HEIGHT, WALL_THICKNESS]} />
      {/* West wall */}
      <WallBox position={[-4.1, WALL_HEIGHT / 2, -7.0]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.4]} />
      {/* East wall */}
      <WallBox position={[4.1, WALL_HEIGHT / 2, -7.0]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.4]} />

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
        <mesh position={[0.25, 0.835, -0.05]} rotation={[0, 0.25, 0]}>
          <boxGeometry args={[0.42, 0.025, 0.54]} />
          <meshStandardMaterial color="#8f6b29" roughness={0.85} />
        </mesh>
      </group>

      {/* Two Suspect Chairs (facing Inspector at -Z) */}
      {[-0.45, 0.55].map((cx) => (
        <group key={cx} position={[cx, 0, -6.1]}>
          <mesh position={[0, 0.44, 0]} castShadow>
            <boxGeometry args={[0.52, 0.07, 0.5]} />
            <meshStandardMaterial color="#242934" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.74, 0.21]} castShadow>
            <boxGeometry args={[0.52, 0.54, 0.07]} />
            <meshStandardMaterial color="#202530" roughness={0.8} />
          </mesh>
        </group>
      ))}

      {/* Inspector Deshmukh simple seated figure across the table */}
      <group position={[0, 0, -7.85]}>
        <mesh position={[0, 0.44, 0]} castShadow>
          <boxGeometry args={[0.58, 0.08, 0.55]} />
          <meshStandardMaterial color="#1d222c" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.96, 0]} castShadow>
          <capsuleGeometry args={[0.27, 0.55, 8, 12]} />
          <meshStandardMaterial color="#0b0d12" roughness={0.85} />
        </mesh>
        {/* Cap brim glint */}
        <mesh position={[0, 1.48, 0.05]}>
          <cylinderGeometry args={[0.22, 0.24, 0.12, 12]} />
          <meshStandardMaterial color="#12161e" roughness={0.7} />
        </mesh>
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
