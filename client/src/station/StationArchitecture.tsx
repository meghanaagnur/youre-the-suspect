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
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import { createSignTexture, createTownMapTexture } from './stationTextures.js';

const WALL_HEIGHT = 3.4;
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
 * Simple hanging overhead amber lamp fixture + one point light per room.
 *
 * @param props - World X/Z center of the room and light intensity/distance.
 * @returns Lamp fixture mesh and warm `#F2B33D` point light.
 */
function OverheadLamp({
  x,
  z,
  intensity = 18,
  distance = 13,
}: {
  x: number;
  z: number;
  intensity?: number;
  distance?: number;
}) {
  return (
    <group position={[x, WALL_HEIGHT - 0.1, z]}>
      {/* Cord */}
      <mesh position={[0, -0.14, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.28, 8]} />
        <meshStandardMaterial color="#2a2f3a" />
      </mesh>
      {/* Shade */}
      <mesh position={[0, -0.32, 0]}>
        <cylinderGeometry args={[0.16, 0.4, 0.14, 16]} />
        <meshStandardMaterial color="#151921" roughness={0.6} metalness={0.35} />
      </mesh>
      {/* Glowing amber bulb */}
      <mesh position={[0, -0.4, 0]}>
        <sphereGeometry args={[0.09, 12, 12]} />
        <meshBasicMaterial color={CONFIG.STATION.LIGHT_COLOR} />
      </mesh>
      <pointLight
        position={[0, -0.6, 0]}
        color={CONFIG.STATION.LIGHT_COLOR}
        intensity={intensity}
        distance={distance}
        decay={1.5}
        castShadow
      />
    </group>
  );
}

/**
 * Renders the complete 3D noir police station geometry and lighting.
 *
 * @returns Three.js group containing Waiting Area, Hallway, and Interrogation Room.
 */
export function StationArchitecture() {
  logCall('StationArchitecture.render', {});

  const mapTexture = useMemo(() => createTownMapTexture(), []);
  const evidenceSignTexture = useMemo(
    () => createSignTexture('INVESTIGATORS ONLY', 'EVIDENCE ROOM · LOCKED', '#E5484D'),
    []
  );
  const interrogationSignTexture = useMemo(
    () => createSignTexture('INTERROGATION 02', 'PRESS [E] TO ENTER', '#F2B33D'),
    []
  );

  useEffect(() => {
    return () => {
      mapTexture.dispose();
      evidenceSignTexture.dispose();
      interrogationSignTexture.dispose();
    };
  }, [mapTexture, evidenceSignTexture, interrogationSignTexture]);

  return (
    <group>
      {/* Continuous dark floor slab */}
      <mesh position={[0, 0, -0.75]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 21]} />
        <meshStandardMaterial color={CONFIG.STATION.FLOOR_COLOR} roughness={0.86} metalness={0.08} />
      </mesh>

      {/* Ceiling slab */}
      <mesh position={[0, WALL_HEIGHT, -0.75]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, 21]} />
        <meshStandardMaterial color="#0d1016" roughness={0.95} />
      </mesh>

      {/* ================= WAITING AREA (X: -4.5..4.5, Z: 2.0..8.5) ================= */}
      <OverheadLamp x={0} z={5.4} intensity={24} distance={14} />

      {/* South wall */}
      <WallBox position={[0, WALL_HEIGHT / 2, 8.6]} args={[9.4, WALL_HEIGHT, WALL_THICKNESS]} />
      {/* West wall */}
      <WallBox position={[-4.6, WALL_HEIGHT / 2, 5.25]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.7]} />
      {/* East wall */}
      <WallBox position={[4.6, WALL_HEIGHT / 2, 5.25]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.7]} />
      {/* North split walls flanking hallway doorway (X: -1.6..1.6 open) */}
      <WallBox position={[-3.1, WALL_HEIGHT / 2, 2.0]} args={[3.0, WALL_HEIGHT, WALL_THICKNESS]} />
      <WallBox position={[3.1, WALL_HEIGHT / 2, 2.0]} args={[3.0, WALL_HEIGHT, WALL_THICKNESS]} />

      {/* Waiting Area Bench at (-2.3, 6.2) */}
      <group position={[-2.3, 0, 6.2]}>
        {/* Seat */}
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.0, 0.12, 0.68]} />
          <meshStandardMaterial color="#3c2b1e" roughness={0.85} />
        </mesh>
        {/* Backrest */}
        <mesh position={[0, 0.88, 0.28]} castShadow receiveShadow>
          <boxGeometry args={[2.0, 0.62, 0.1]} />
          <meshStandardMaterial color="#312217" roughness={0.85} />
        </mesh>
        {/* Legs */}
        {[-0.82, 0.82].map((lx) => (
          <mesh key={lx} position={[lx, 0.22, 0]} castShadow>
            <boxGeometry args={[0.1, 0.44, 0.56]} />
            <meshStandardMaterial color="#1f232c" roughness={0.7} metalness={0.3} />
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

      {/* ================= SHORT HALLWAY (X: -1.6..1.6, Z: -4.0..2.0) ================= */}
      <OverheadLamp x={0} z={-0.3} intensity={18} distance={11} />

      {/* Hallway West Wall */}
      <WallBox position={[-1.7, WALL_HEIGHT / 2, -1.0]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.2]} />
      {/* Hallway East Wall */}
      <WallBox position={[1.7, WALL_HEIGHT / 2, -1.0]} args={[WALL_THICKNESS, WALL_HEIGHT, 6.2]} />

      {/* Evidence Room Locked Door (West wall) + Sign */}
      <group position={[-1.56, 0, -1.0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.15, 2.24, 0.09]} />
          <meshStandardMaterial color="#272c38" roughness={0.7} metalness={0.25} />
        </mesh>
        {/* Handle */}
        <mesh position={[0.38, 1.05, 0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial color="#E5484D" metalness={0.6} roughness={0.35} />
        </mesh>
        {/* Sign: INVESTIGATORS ONLY */}
        <mesh position={[0, 2.6, 0.02]}>
          <planeGeometry args={[1.38, 0.44]} />
          <meshBasicMaterial map={evidenceSignTexture} />
        </mesh>
      </group>

      {/* Interrogation Room Dividing Wall (Z = -4.0) with door */}
      <WallBox position={[-2.85, WALL_HEIGHT / 2, -4.0]} args={[2.5, WALL_HEIGHT, WALL_THICKNESS]} />
      <WallBox position={[2.85, WALL_HEIGHT / 2, -4.0]} args={[2.5, WALL_HEIGHT, WALL_THICKNESS]} />
      <WallBox position={[0, WALL_HEIGHT / 2, -4.0]} args={[3.4, WALL_HEIGHT, WALL_THICKNESS]} color="#161a22" />

      {/* Interrogation Room Door on North End of Hallway */}
      <group position={[0, 0, -3.88]}>
        <mesh position={[0, 1.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.25, 2.24, 0.08]} />
          <meshStandardMaterial color="#2d3340" roughness={0.68} metalness={0.28} />
        </mesh>
        {/* Door handle */}
        <mesh position={[0.42, 1.05, 0.07]}>
          <boxGeometry args={[0.14, 0.05, 0.06]} />
          <meshStandardMaterial color="#F2B33D" metalness={0.7} roughness={0.3} />
        </mesh>
        {/* Wired glass window slit */}
        <mesh position={[0, 1.62, 0.05]}>
          <planeGeometry args={[0.62, 0.28]} />
          <meshBasicMaterial color="#F2B33D" opacity={0.22} transparent />
        </mesh>
        {/* Door Sign */}
        <mesh position={[0, 2.6, 0.04]}>
          <planeGeometry args={[1.56, 0.48]} />
          <meshBasicMaterial map={interrogationSignTexture} />
        </mesh>
      </group>

      {/* ================= INTERROGATION ROOM (X: -4..4, Z: -10..-4) ================= */}
      <OverheadLamp x={0} z={-7.0} intensity={26} distance={14} />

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
