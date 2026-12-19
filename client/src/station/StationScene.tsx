/**
 * 3D Station Canvas Wrapper (`client/src/station/StationScene.tsx`)
 *
 * Feature:
 *   Hosts the `@react-three/fiber` `<Canvas>` containing atmospheric noir fog,
 *   ambient fill light, `StationArchitecture`, and `PlayerController`.
 *
 * Use cases:
 *   - Isolate Three.js rendering behind a clean React component boundary.
 *   - Support both the walkable third-person camera and fixed `CAM 02` CCTV mode.
 */

import type { MutableRefObject } from 'react';
import { Canvas } from '@react-three/fiber';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import { PlayerController } from './PlayerController.js';
import { StationArchitecture } from './StationArchitecture.js';
import type { StationInteractable } from './stationLayout.js';
import type { StationMachineState } from './stationStateMachine.js';
import type { MovementKeysState } from './useStationControls.js';

interface StationSceneProps {
  machineState: StationMachineState;
  keysRef: MutableRefObject<MovementKeysState>;
  spawnRequest: { id: number; x: number; z: number } | null;
  onNearbyChange: (interactable: StationInteractable | null) => void;
}

/**
 * Renders the full-viewport R3F 3D scene for the walkable police station.
 *
 * @param props - State machine, movement keys ref, teleport target, and proximity handler.
 * @returns Full-screen WebGL canvas container JSX.
 */
export function StationScene({
  machineState,
  keysRef,
  spawnRequest,
  onNearbyChange,
}: StationSceneProps) {
  logCall('StationScene.render', { mode: machineState.mode });

  return (
    <div className="station-canvas-host" aria-label="3D Police Station">
      <Canvas
        shadows
        camera={{
          fov: 52,
          near: 0.1,
          far: 60,
          position: [
            CONFIG.STATION.SPAWN_POSITION.x,
            CONFIG.STATION.CAMERA_HEIGHT,
            CONFIG.STATION.SPAWN_POSITION.z + CONFIG.STATION.CAMERA_DISTANCE,
          ],
        }}
      >
        <color attach="background" args={[CONFIG.STATION.FLOOR_COLOR]} />
        <fog attach="fog" args={[CONFIG.STATION.FLOOR_COLOR, 9, 25]} />
        <ambientLight intensity={0.44} color="#b7c2d9" />

        <StationArchitecture />
        <PlayerController
          machineState={machineState}
          keysRef={keysRef}
          spawnRequest={spawnRequest}
          onNearbyChange={onNearbyChange}
        />
      </Canvas>
    </div>
  );
}
