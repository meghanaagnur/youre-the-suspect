/**
 * Player Character & Multi-Mode Camera Controller (`client/src/station/PlayerController.tsx`)
 *
 * Feature:
 *   Mounts the player's chosen blocky low-poly 3D character (`buildCharacter`) and drives:
 *   - Hall exploration: WASD wall-sliding movement, speed-matched walk/idle animations,
 *     smooth over-the-shoulder follow camera clamped inside the Hall, and proximity checks.
 *   - Bench watching (`[E] Sit and watch`): seats the player on the long wooden bench
 *     with a fixed seated camera looking clearly through the 6 m glass wall.
 *   - Interrogation (`INTERROGATION`): seats the player across from Inspector Deshmukh
 *     under the fixed upper-corner `CAM 02` CCTV angle with the mirror wall behind him.
 *
 * Use cases:
 *   - Walk around the Hall, sit on the bench to watch Rohan through clear glass, listen at
 *     the door, knock on the glass, then enter the interrogation room for your turn.
 */

import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { updateCharacterAnimation } from '../characters/animateCharacter.js';
import { buildCharacter } from '../characters/buildCharacter.js';
import type { CharacterSpec } from '../characters/characterTypes.js';
import { logCall } from '../utils/logger.js';
import {
  distanceToGlassWall,
  distanceToInterrogationDoor,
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

interface PlayerControllerProps {
  playerSpec: CharacterSpec;
  machineState: StationMachineState;
  alibiPrepActive: boolean;
  isKnockWindowOpen: boolean;
  isDoorUnlocked: boolean;
  fileSlamTrigger: number;
  keysRef: MutableRefObject<MovementKeysState>;
  spawnRequest: { id: number; x: number; z: number } | null;
  onNearbyChange: (interactable: StationInteractable | null) => void;
  onDoorDistanceChange?: (distance: number) => void;
  onAutoEnterDoor?: () => void;
}

const _desiredCamPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _alibiCamPos = new THREE.Vector3(
  CONFIG.STATION.ALIBI_BENCH_CAMERA_POSITION.x,
  CONFIG.STATION.ALIBI_BENCH_CAMERA_POSITION.y,
  CONFIG.STATION.ALIBI_BENCH_CAMERA_POSITION.z
);
const _alibiCamTarget = new THREE.Vector3(
  CONFIG.STATION.ALIBI_BENCH_CAMERA_TARGET.x,
  CONFIG.STATION.ALIBI_BENCH_CAMERA_TARGET.y,
  CONFIG.STATION.ALIBI_BENCH_CAMERA_TARGET.z
);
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
const _benchCamPos = new THREE.Vector3(
  CONFIG.STATION.BENCH_WATCH_CAMERA_POSITION.x,
  CONFIG.STATION.BENCH_WATCH_CAMERA_POSITION.y,
  CONFIG.STATION.BENCH_WATCH_CAMERA_POSITION.z
);
const _benchCamTarget = new THREE.Vector3(
  CONFIG.STATION.BENCH_WATCH_CAMERA_TARGET.x,
  CONFIG.STATION.BENCH_WATCH_CAMERA_TARGET.y,
  CONFIG.STATION.BENCH_WATCH_CAMERA_TARGET.z
);

/**
 * Renders the player's chosen blocky 3D character and runs the 60fps camera & movement loop.
 *
 * @param props - Chosen preset ID, station machine state, movement keys ref, teleport request, and callbacks.
 * @returns Player character Three.js group.
 */
export function PlayerController({
  playerSpec,
  machineState,
  alibiPrepActive,
  isKnockWindowOpen,
  isDoorUnlocked,
  fileSlamTrigger,
  keysRef,
  spawnRequest,
  onNearbyChange,
  onDoorDistanceChange,
  onAutoEnterDoor,
}: PlayerControllerProps) {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group | null>(null);
  const posRef = useRef<{ x: number; z: number }>({
    x: CONFIG.STATION.SPAWN_POSITION.x,
    z: CONFIG.STATION.SPAWN_POSITION.z,
  });
  const facingRef = useRef(Math.PI); // Facing north (-Z) toward the glass wall
  const lastNearbyIdRef = useRef<string | null>(null);
  const lastGlassDistRef = useRef<number>(-1);
  const initializedCamRef = useRef(false);
  const lastPoseKeyRef = useRef<string | null>(null);
  const shakeRemainingRef = useRef(0);
  const lastSlamTriggerRef = useRef(fileSlamTrigger);
  const autoEnterFiredRef = useRef(false);

  // Re-arm auto-enter whenever the player returns to EXPLORING mode outside the door.
  useEffect(() => {
    if (machineState.mode === 'EXPLORING') {
      autoEnterFiredRef.current = false;
    }
  }, [machineState.mode]);

  useEffect(() => {
    if (fileSlamTrigger !== lastSlamTriggerRef.current) {
      lastSlamTriggerRef.current = fileSlamTrigger;
      shakeRemainingRef.current = CONFIG.ESCALATION.FILE_SLAM_SHAKE_SECONDS;
    }
  }, [fileSlamTrigger]);

  const built = useMemo(() => buildCharacter(playerSpec), [playerSpec]);

  useEffect(() => {
    return () => {
      built.dispose();
    };
  }, [built]);

  // Teleport player when leaving the interrogation room back to the Hall.
  useEffect(() => {
    if (!spawnRequest) return;
    logCall('PlayerController.teleport', { x: spawnRequest.x, z: spawnRequest.z });
    posRef.current.x = spawnRequest.x;
    posRef.current.z = spawnRequest.z;
    facingRef.current = 0; // Facing south (+Z) into the Hall
    initializedCamRef.current = false;
  }, [spawnRequest]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const group = groupRef.current;
    if (!group) return;

    const inInterrogation = isInterrogationMode(machineState);
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = inInterrogation ? CONFIG.STATION.CCTV_FOV : CONFIG.STATION.HALL_FOV;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
    }
    const poseKey = inInterrogation
      ? 'interrogation'
      : alibiPrepActive
        ? 'alibi-bench'
        : machineState.isSeatedOnBench
          ? 'bench'
          : 'hall';
    const poseChanged = lastPoseKeyRef.current !== poseKey;
    lastPoseKeyRef.current = poseKey;

    if (inInterrogation) {
      // Seat blocky character flush on the interrogation suspect chair (top y = 0.475).
      group.position.set(
        CONFIG.STATION.SEATED_POSITION.x,
        CONFIG.STATION.SUSPECT_CHAIR_SEAT_TOP_Y,
        CONFIG.STATION.SEATED_POSITION.z
      );
      group.rotation.y = CONFIG.STATION.SEATED_ROTATION_Y;
      updateCharacterAnimation(
        built,
        { mode: 'sit', snap: poseChanged },
        state.clock.elapsedTime,
        dt
      );

      camera.position.copy(_cctvPos);
      if (shakeRemainingRef.current > 0) {
        shakeRemainingRef.current = Math.max(0, shakeRemainingRef.current - dt);
        const ratio = shakeRemainingRef.current / CONFIG.ESCALATION.FILE_SLAM_SHAKE_SECONDS;
        const amp = CONFIG.ESCALATION.FILE_SLAM_SHAKE_INTENSITY * ratio * ratio;
        const t = state.clock.elapsedTime * 54;
        camera.position.x += Math.sin(t) * amp;
        camera.position.y += Math.cos(t * 1.37) * amp * 1.15;
        camera.position.z += Math.sin(t * 0.85) * amp * 0.5;
      }
      camera.lookAt(_cctvTarget);

      if (lastNearbyIdRef.current !== null) {
        lastNearbyIdRef.current = null;
        onNearbyChange(null);
      }
      return;
    }

    // During the 90-second Hall Voice Alibi Prep, seat the player right beside Leo on the bench.
    if (alibiPrepActive) {
      group.position.set(
        CONFIG.STATION.BENCH_PLAYER_SIT_POSITION.x,
        CONFIG.STATION.BENCH_SEAT_TOP_Y,
        CONFIG.STATION.BENCH_PLAYER_SIT_POSITION.z
      );
      group.rotation.y = -Math.PI * 0.72; // Angled slightly toward Leo on the left
      updateCharacterAnimation(
        built,
        { mode: 'sit', snap: poseChanged },
        state.clock.elapsedTime,
        dt
      );

      if (!initializedCamRef.current) {
        camera.position.copy(_alibiCamPos);
        initializedCamRef.current = true;
      } else {
        const alibiAlpha = 1 - Math.exp(-CONFIG.STATION.CAMERA_SMOOTHNESS * dt);
        camera.position.lerp(_alibiCamPos, alibiAlpha);
      }
      camera.lookAt(_alibiCamTarget);

      if (lastNearbyIdRef.current !== null) {
        lastNearbyIdRef.current = null;
        onNearbyChange(null);
      }
      return;
    }

    // Fixed seated view on the long wooden Hall bench watching clearly through the 6 m glass.
    if (machineState.isSeatedOnBench) {
      group.position.set(
        CONFIG.STATION.BENCH_PLAYER_SIT_POSITION.x,
        CONFIG.STATION.BENCH_SEAT_TOP_Y,
        CONFIG.STATION.BENCH_PLAYER_SIT_POSITION.z
      );
      group.rotation.y = Math.PI; // Facing -Z straight toward the glass wall
      updateCharacterAnimation(
        built,
        { mode: 'sit', snap: poseChanged },
        state.clock.elapsedTime,
        dt
      );

      const benchAlpha = 1 - Math.exp(-CONFIG.STATION.CAMERA_SMOOTHNESS * dt);
      camera.position.lerp(_benchCamPos, benchAlpha);
      camera.lookAt(_benchCamTarget);

      if (lastNearbyIdRef.current !== null) {
        lastNearbyIdRef.current = null;
        onNearbyChange(null);
      }
      if (onDoorDistanceChange) {
        const dist =
          Math.round(
            distanceToGlassWall(
              CONFIG.STATION.BENCH_PLAYER_SIT_POSITION.x,
              CONFIG.STATION.BENCH_PLAYER_SIT_POSITION.z
            ) * 10
          ) / 10;
        if (dist !== lastGlassDistRef.current) {
          lastGlassDistRef.current = dist;
          onDoorDistanceChange(dist);
        }
      }
      return;
    }

    // Hall exploration & transition movement.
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
        snap: poseChanged,
      },
      state.clock.elapsedTime,
      dt
    );

    // Smooth third-person over-the-shoulder follow camera, lifting slightly near the glass so the head never blocks it.
    const nearGlassT = Math.max(0, Math.min(1, (2.2 - posRef.current.z) / 1.5));
    const rawCamX =
      posRef.current.x +
      CONFIG.STATION.CAMERA_SHOULDER_OFFSET_X +
      nearGlassT * CONFIG.STATION.CAMERA_NEAR_GLASS_OFFSET_X;
    const rawCamZ = posRef.current.z + CONFIG.STATION.CAMERA_DISTANCE;
    const clampedCamX = Math.max(-3.65, Math.min(3.65, rawCamX));
    const clampedCamZ = Math.max(1.25, Math.min(6.05, rawCamZ));
    const desiredCamY =
      CONFIG.STATION.CAMERA_HEIGHT + nearGlassT * CONFIG.STATION.CAMERA_NEAR_GLASS_LIFT_Y;

    _desiredCamPos.set(clampedCamX, desiredCamY, clampedCamZ);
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

    // Check interactive proximity only when target changes to avoid React re-render spam.
    const nearby = canMove(machineState)
      ? findNearestInteractable(
          posRef.current.x,
          posRef.current.z,
          CONFIG.STATION.INTERACTION_DISTANCE,
          isKnockWindowOpen
        )
      : null;
    const nextId = nearby?.id ?? null;
    if (nextId !== lastNearbyIdRef.current) {
      lastNearbyIdRef.current = nextId;
      onNearbyChange(nearby);
    }

    // Report quantized distance to the 6 m glass wall for proximity eavesdropping (~3 m range).
    if (onDoorDistanceChange) {
      const dist =
        Math.round(distanceToGlassWall(posRef.current.x, posRef.current.z) * 10) / 10;
      if (dist !== lastGlassDistRef.current) {
        lastGlassDistRef.current = dist;
        onDoorDistanceChange(dist);
      }
    }

    // Auto-enter Interrogation Room once unlocked when player walks within 1.2 m of the door.
    if (
      isDoorUnlocked &&
      canMove(machineState) &&
      !autoEnterFiredRef.current &&
      onAutoEnterDoor &&
      distanceToInterrogationDoor(posRef.current.x, posRef.current.z) <=
        CONFIG.EAVESDROP.AUTO_ENTER_DISTANCE
    ) {
      autoEnterFiredRef.current = true;
      onAutoEnterDoor();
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
