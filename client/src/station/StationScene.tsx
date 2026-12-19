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
import type { LiveAudioBridge } from '../characters/CharacterFigure.js';
import type { PlayerPresetId } from '../characters/characterTypes.js';
import { logCall } from '../utils/logger.js';
import { PlayerController } from './PlayerController.js';
import { StationArchitecture } from './StationArchitecture.js';
import type { StationInteractable, StationInteractableId } from './stationLayout.js';
import type { StationMachineState } from './stationStateMachine.js';
import type { MovementKeysState } from './useStationControls.js';

import type { EavesdropPhase } from './useEavesdropScene.js';

interface StationSceneProps {
  playerPreset: PlayerPresetId;
  machineState: StationMachineState;
  keysRef: MutableRefObject<MovementKeysState>;
  spawnRequest: { id: number; x: number; z: number } | null;
  nearbyInteractableId: StationInteractableId | null;
  eavesdropPhase: EavesdropPhase;
  eavesdropSpeaker: 'INSPECTOR' | 'ROHAN' | null;
  rohanEnterProgress: number;
  rohanExitProgress: number;
  cctvBlackAndWhite: boolean;
  inspectorAudioRef?: MutableRefObject<LiveAudioBridge>;
  onNearbyChange: (interactable: StationInteractable | null) => void;
  onDoor01DistanceChange?: (distance: number) => void;
}

/**
 * Renders the full-viewport R3F 3D scene for the walkable police station.
 *
 * @param props - Chosen player preset, state machine, movement ref, eavesdrop state, CCTV flag, and callbacks.
 * @returns Full-screen WebGL canvas container JSX.
 */
export function StationScene({
  playerPreset,
  machineState,
  keysRef,
  spawnRequest,
  nearbyInteractableId,
  eavesdropPhase,
  eavesdropSpeaker,
  rohanEnterProgress,
  rohanExitProgress,
  cctvBlackAndWhite,
  inspectorAudioRef,
  onNearbyChange,
  onDoor01DistanceChange,
}: StationSceneProps) {
  logCall('StationScene.render', { mode: machineState.mode, cctvBlackAndWhite, playerPreset });

  return (
    <div
      className={`station-canvas-host ${cctvBlackAndWhite ? 'cctv-bw-mode' : ''}`}
      aria-label="3D Police Station"
    >
      <Canvas
        shadows
        camera={{
          fov: 52,
          near: 0.1,
          far: 60,
          position: [
            CONFIG.STATION.SPAWN_POSITION.x + CONFIG.STATION.CAMERA_SHOULDER_OFFSET_X,
            CONFIG.STATION.CAMERA_HEIGHT,
            Math.min(CONFIG.STATION.SPAWN_POSITION.z + CONFIG.STATION.CAMERA_DISTANCE, 9.1),
          ],
        }}
      >
        <color attach="background" args={[CONFIG.STATION.FOG_COLOR]} />
        <fog
          attach="fog"
          args={[CONFIG.STATION.FOG_COLOR, CONFIG.STATION.FOG_NEAR, CONFIG.STATION.FOG_FAR]}
        />
        {/* Cool blue-grey noir fill keeps #1A1E27 walls and #12141A floor clearly readable instead of black */}
        <hemisphereLight args={['#9bb3db', '#2c374c', 1.85]} />
        <ambientLight intensity={0.82} color="#8ba2c9" />
        <directionalLight position={[2.5, 9, 6]} intensity={0.68} color="#a9c0e6" />

        <StationArchitecture
          eavesdropPhase={eavesdropPhase}
          eavesdropSpeaker={eavesdropSpeaker}
          nearbyInteractableId={nearbyInteractableId}
          rohanEnterProgress={rohanEnterProgress}
          rohanExitProgress={rohanExitProgress}
          inInterrogationMode={machineState.mode === 'INTERROGATION'}
          inspectorAudioRef={inspectorAudioRef}
        />
        <PlayerController
          playerPreset={playerPreset}
          machineState={machineState}
          keysRef={keysRef}
          spawnRequest={spawnRequest}
          onNearbyChange={onNearbyChange}
          onDoor01DistanceChange={onDoor01DistanceChange}
        />
      </Canvas>
    </div>
  );
}
