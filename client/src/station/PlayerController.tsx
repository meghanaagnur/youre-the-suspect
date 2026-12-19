/**
 * Player Capsule & Dual Camera Controller (`client/src/station/PlayerController.tsx`)
 *
 * Feature:
 *   Controls the capsule player avatar, wall-sliding movement in `EXPLORING` mode,
 *   smooth third-person follow camera, proximity interactable detection, and the
 *   fixed corner `CAM 02` CCTV angle in `INTERROGATION` mode.
 *
 * Use cases:
 *   - Move cleanly with WASD / Arrow keys without clipping through walls or the bench.
 *   - Smoothly follow behind and above the player capsule using central config values.
 *   - Snap to a seated pose and fixed CCTV corner camera while inside Room 02.
 */

import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import {
  distanceToDoor01,
  findNearestInteractable,
  resolvePlayerMovement,
  type StationInteractable,
} from './stationLayout.js';
import {
  canMove,
  isInterrogationMode,
  type StationMachineState,
} from './stationStateMachine.js';
import type { MovementKeysState } from './useStationControls.js';
import { logCall } from '../utils/logger.js';

interface PlayerControllerProps {
  machineState: StationMachineState;
  keysRef: MutableRefObject<MovementKeysState>;
  spawnRequest: { id: number; x: number; z: number } | null;
  onNearbyChange: (interactable: StationInteractable | null) => void;
  onDoor01DistanceChange?: (distance: number) => void;
}

const _desiredCamPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _cctvPos = new THREE.Vector3(
  CONFIG.STATION.CCTV_CAMERA_POSITION.x,
  CONFIG.STATION.CCTV_CAMERA_POSITION.y,
  CONFIG.STATION.CCTV_CAMERA_POSITION.z
);
const _cctvTarget = new THREE.Vector3(
  CONFIG.STATION.CCTV_CAMERA_TARGET.x,
  CONFIG.STATION.CCTV_CAMERA_TARGET.y,
  CONFIG.STATION.CCTV_CAMERA_TARGET.z
);

/**
 * Renders the player capsule and runs the 60fps camera/movement update loop.
 *
 * @param props - State machine, live movement keys ref, optional teleport request, and proximity callback.
 * @returns Player capsule Three.js group.
 */
export function PlayerController({
  machineState,
  keysRef,
  spawnRequest,
  onNearbyChange,
  onDoor01DistanceChange,
}: PlayerControllerProps) {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group | null>(null);
  const posRef = useRef<{ x: number; z: number }>({
    x: CONFIG.STATION.SPAWN_POSITION.x,
    z: CONFIG.STATION.SPAWN_POSITION.z,
  });
  const facingRef = useRef(Math.PI); // Facing north (-Z) toward hallway
  const lastNearbyIdRef = useRef<string | null>(null);
  const lastDoor01DistRef = useRef<number>(-1);
  const initializedCamRef = useRef(false);

  // Teleport player when leaving interrogation back to hallway.
  useEffect(() => {
    if (!spawnRequest) return;
    logCall('PlayerController.teleport', { x: spawnRequest.x, z: spawnRequest.z });
    posRef.current.x = spawnRequest.x;
    posRef.current.z = spawnRequest.z;
    facingRef.current = 0; // Facing south (+Z) or slightly back toward hallway
    initializedCamRef.current = false;
  }, [spawnRequest]);

  useFrame((_state, delta) => {
    const dt = Math.min(delta, 0.05);
    const group = groupRef.current;
    if (!group) return;

    if (isInterrogationMode(machineState)) {
      // Seat capsule at the interrogation table facing Inspector Deshmukh (-Z).
      group.position.set(
        CONFIG.STATION.SEATED_POSITION.x,
        0.58,
        CONFIG.STATION.SEATED_POSITION.z
      );
      group.rotation.y = Math.PI;

      camera.position.copy(_cctvPos);
      camera.lookAt(_cctvTarget);

      if (lastNearbyIdRef.current !== null) {
        lastNearbyIdRef.current = null;
        onNearbyChange(null);
      }
      return;
    }

    // Exploring / Transition camera & movement.
    let dx = 0;
    let dz = 0;
    if (canMove(machineState)) {
      const k = keysRef.current;
      if (k.forward) dz -= 1;
      if (k.backward) dz += 1;
      if (k.left) dx -= 1;
      if (k.right) dx += 1;
    }

    if (dx !== 0 || dz !== 0) {
      const len = Math.hypot(dx, dz);
      dx = (dx / len) * CONFIG.STATION.WALK_SPEED * dt;
      dz = (dz / len) * CONFIG.STATION.WALK_SPEED * dt;

      const resolved = resolvePlayerMovement(
        posRef.current.x,
        posRef.current.z,
        dx,
        dz,
        CONFIG.STATION.PLAYER_RADIUS
      );
      posRef.current.x = resolved.x;
      posRef.current.z = resolved.z;

      const targetYaw = Math.atan2(dx, dz);
      let yawDiff = targetYaw - facingRef.current;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      facingRef.current += yawDiff * Math.min(1, dt * 10);
    }

    group.position.set(posRef.current.x, 0.85, posRef.current.z);
    group.rotation.y = facingRef.current;

    // Over-the-shoulder third-person follow camera positioned behind (+Z), higher,
    // and slightly right (+X) so the player capsule sits lower-left of center with
    // the path ahead clearly visible — strictly clamped inside room walls.
    const rawCamX = posRef.current.x + CONFIG.STATION.CAMERA_SHOULDER_OFFSET_X;
    const rawCamZ = posRef.current.z + CONFIG.STATION.CAMERA_DISTANCE;
    const clampedCamZ = Math.min(rawCamZ, 9.1);
    const inHallwayView = posRef.current.z < 1.5;
    const clampedCamX = inHallwayView
      ? Math.max(-2.05, Math.min(2.05, rawCamX))
      : Math.max(-4.0, Math.min(4.0, rawCamX));

    _desiredCamPos.set(clampedCamX, CONFIG.STATION.CAMERA_HEIGHT, clampedCamZ);
    _lookTarget.set(
      posRef.current.x + CONFIG.STATION.CAMERA_LOOK_OFFSET_X,
      CONFIG.STATION.CAMERA_LOOK_AHEAD_Y,
      posRef.current.z - CONFIG.STATION.CAMERA_LOOK_AHEAD_Z
    );

    if (!initializedCamRef.current) {
      camera.position.copy(_desiredCamPos);
      initializedCamRef.current = true;
    } else {
      const alpha = 1 - Math.exp(-CONFIG.STATION.CAMERA_SMOOTHNESS * dt);
      camera.position.lerp(_desiredCamPos, alpha);
    }
    camera.lookAt(_lookTarget);

    // Check interactive proximity only when state changes to avoid React re-render spam.
    const nearby = canMove(machineState)
      ? findNearestInteractable(
          posRef.current.x,
          posRef.current.z,
          CONFIG.STATION.INTERACTION_DISTANCE
        )
      : null;
    const nextId = nearby?.id ?? null;
    if (nextId !== lastNearbyIdRef.current) {
      lastNearbyIdRef.current = nextId;
      onNearbyChange(nearby);
    }

    // Report quantized distance to Door 01 for smooth proximity eavesdrop subtitles.
    if (onDoor01DistanceChange) {
      const dist = Math.round(distanceToDoor01(posRef.current.x, posRef.current.z) * 10) / 10;
      if (dist !== lastDoor01DistRef.current) {
        lastDoor01DistRef.current = dist;
        onDoor01DistanceChange(dist);
      }
    }
  });

  return (
    <group
      ref={groupRef}
      position={[CONFIG.STATION.SPAWN_POSITION.x, 0.85, CONFIG.STATION.SPAWN_POSITION.z]}
    >
      {/* Simple capsule suspect character */}
      <mesh castShadow>
        <capsuleGeometry args={[0.3, 0.9, 8, 16]} />
        <meshStandardMaterial color="#8fa1bd" roughness={0.6} metalness={0.12} />
      </mesh>
      {/* Amber front marker so facing direction is unmistakable */}
      <mesh position={[0, 0.42, 0.28]}>
        <boxGeometry args={[0.28, 0.1, 0.08]} />
        <meshStandardMaterial color={CONFIG.STATION.LIGHT_COLOR} emissive={CONFIG.STATION.LIGHT_COLOR} emissiveIntensity={0.45} />
      </mesh>
    </group>
  );
}
