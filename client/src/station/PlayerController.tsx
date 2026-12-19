/**
 * Player Character & Dual Camera Controller (`client/src/station/PlayerController.tsx`)
 *
 * Feature:
 *   Mounts the player's chosen blocky low-poly 3D character (`buildCharacter`),
 *   drives wall-sliding movement with speed-matched walk/idle animations in
 *   `EXPLORING` mode, smooth over-the-shoulder follow camera, proximity detection,
 *   and the seated pose + fixed corner `CAM 02` CCTV angle in `INTERROGATION` mode.
 *
 * Use cases:
 *   - Walk around the Waiting Area and Hallway as the chosen Title screen preset.
 *   - Sit facing Inspector Deshmukh across the interrogation table under CCTV.
 */

import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { updateCharacterAnimation } from '../characters/animateCharacter.js';
import { buildCharacter } from '../characters/buildCharacter.js';
import { getPlayerPresetSpec } from '../characters/cast.js';
import type { PlayerPresetId } from '../characters/characterTypes.js';
import {
  distanceToDoor01,
  findNearestInteractable,
  isInsideObservationRoom,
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
  playerPreset: PlayerPresetId;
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
const _obsCamPos = new THREE.Vector3(
  CONFIG.MIRROR.OBSERVATION_CAMERA_POSITION.x,
  CONFIG.MIRROR.OBSERVATION_CAMERA_POSITION.y,
  CONFIG.MIRROR.OBSERVATION_CAMERA_POSITION.z
);
const _obsCamTarget = new THREE.Vector3(
  CONFIG.MIRROR.OBSERVATION_CAMERA_TARGET.x,
  CONFIG.MIRROR.OBSERVATION_CAMERA_TARGET.y,
  CONFIG.MIRROR.OBSERVATION_CAMERA_TARGET.z
);

/**
 * Renders the player's chosen blocky 3D character and runs the 60fps camera/movement loop.
 *
 * @param props - Chosen preset ID, station machine state, movement keys ref, teleport request, and callbacks.
 * @returns Player character Three.js group.
 */
export function PlayerController({
  playerPreset,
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
  const lastInterrogationModeRef = useRef<boolean | null>(null);

  const built = useMemo(
    () => buildCharacter(getPlayerPresetSpec(playerPreset)),
    [playerPreset]
  );

  useEffect(() => {
    return () => {
      built.dispose();
    };
  }, [built]);

  // Teleport player when leaving interrogation back to hallway.
  useEffect(() => {
    if (!spawnRequest) return;
    logCall('PlayerController.teleport', { x: spawnRequest.x, z: spawnRequest.z });
    posRef.current.x = spawnRequest.x;
    posRef.current.z = spawnRequest.z;
    facingRef.current = 0; // Facing south (+Z) into hallway
    initializedCamRef.current = false;
  }, [spawnRequest]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const group = groupRef.current;
    if (!group) return;

    const inInterrogation = isInterrogationMode(machineState);
    const modeChanged = lastInterrogationModeRef.current !== inInterrogation;
    lastInterrogationModeRef.current = inInterrogation;

    if (inInterrogation) {
      // Seat blocky character flush on the Room 02 suspect chair top surface (y = 0.475).
      group.position.set(
        CONFIG.STATION.SEATED_POSITION.x,
        CONFIG.STATION.SUSPECT_CHAIR_SEAT_TOP_Y,
        CONFIG.STATION.SEATED_POSITION.z
      );
      group.rotation.y = Math.PI;
      updateCharacterAnimation(
        built,
        { mode: 'sit', snap: modeChanged },
        state.clock.elapsedTime,
        dt
      );

      camera.position.copy(_cctvPos);
      camera.lookAt(_cctvTarget);

      if (lastNearbyIdRef.current !== null) {
        lastNearbyIdRef.current = null;
        onNearbyChange(null);
      }
      return;
    }

    // Fixed behind-the-shoulder view looking through the Observation Room glass into Room 01.
    if (machineState.isObservingGlass) {
      group.position.set(
        CONFIG.MIRROR.OBSERVATION_GLASS_STAND.x,
        0,
        CONFIG.MIRROR.OBSERVATION_GLASS_STAND.z
      );
      group.rotation.y = Math.PI / 2;
      updateCharacterAnimation(built, { mode: 'idle' }, state.clock.elapsedTime, dt);

      const obsAlpha = 1 - Math.exp(-CONFIG.STATION.CAMERA_SMOOTHNESS * dt);
      camera.position.lerp(_obsCamPos, obsAlpha);
      camera.lookAt(_obsCamTarget);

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

    let actualSpeed = 0;
    if (dx !== 0 || dz !== 0) {
      const prevX = posRef.current.x;
      const prevZ = posRef.current.z;
      const len = Math.hypot(dx, dz);
      dx = (dx / len) * CONFIG.STATION.WALK_SPEED * dt;
      dz = (dz / len) * CONFIG.STATION.WALK_SPEED * dt;

      const resolved = resolvePlayerMovement(
        prevX,
        prevZ,
        dx,
        dz,
        CONFIG.STATION.PLAYER_RADIUS
      );
      posRef.current.x = resolved.x;
      posRef.current.z = resolved.z;

      const movedDist = Math.hypot(resolved.x - prevX, resolved.z - prevZ);
      actualSpeed = dt > 0 ? movedDist / dt : 0;

      const targetYaw = Math.atan2(dx, dz);
      let yawDiff = targetYaw - facingRef.current;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      facingRef.current += yawDiff * Math.min(1, dt * 10);
    }

    group.position.set(posRef.current.x, 0, posRef.current.z);
    group.rotation.y = facingRef.current;

    updateCharacterAnimation(
      built,
      {
        mode: actualSpeed > 0.25 ? 'walk' : 'idle',
        speed: actualSpeed,
        snap: modeChanged,
      },
      state.clock.elapsedTime,
      dt
    );

    // Over-the-shoulder third-person follow camera clamped neatly inside whichever room holds the player.
    const inObsRoom = isInsideObservationRoom(posRef.current.x, posRef.current.z);
    if (inObsRoom) {
      const clampedObsX = Math.max(-5.45, Math.min(-3.2, posRef.current.x - 1.35));
      const clampedObsZ = Math.max(-6.95, Math.min(-3.75, posRef.current.z + 1.45));
      _desiredCamPos.set(clampedObsX, 2.35, clampedObsZ);
      _lookTarget.set(posRef.current.x + 1.1, 1.15, posRef.current.z - 0.15);
    } else {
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
    }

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
      position={[CONFIG.STATION.SPAWN_POSITION.x, 0, CONFIG.STATION.SPAWN_POSITION.z]}
    >
      <primitive object={built.group} />
    </group>
  );
}
