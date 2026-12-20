/**
 * 3D Police Station Canvas Host (`client/src/station/StationScene.tsx`)
 *
 * Feature:
 *   Mounts the React Three Fiber `<Canvas>`, noir lighting, subtle depth fog,
 *   Station V2 architecture (dim Hall + brightly lit Interrogation Room separated by
 *   the huge 6 m glass wall), and the player character/camera controller.
 *
 * Use cases:
 *   - Provide the full-viewport 3D background across Hall exploration, bench watching,
 *     and fixed CCTV interrogation mode.
 *   - Apply a black-and-white CCTV CSS filter strictly to the 3D WebGL view in
 *     interrogation mode while keeping all 2D UI overlays in full color.
 */

import type { MutableRefObject } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import type { EscalationTierId } from '../../../shared/types.js';
import type { LiveAudioBridge } from '../characters/CharacterFigure.js';
import type { CharacterSpec } from '../characters/characterTypes.js';
import { logCall } from '../utils/logger.js';
import { PlayerController } from './PlayerController.js';
import { StationArchitecture } from './StationArchitecture.js';
import type { StationInteractable, StationInteractableId } from './stationLayout.js';
import type { StationMachineState } from './stationStateMachine.js';
import type { EavesdropPhase } from './useEavesdropScene.js';
import type { MovementKeysState } from './useStationControls.js';

interface StationSceneProps {
  playerSpec: CharacterSpec;
  machineState: StationMachineState;
  alibiPrepActive: boolean;
  keysRef: MutableRefObject<MovementKeysState>;
  spawnRequest: { id: number; x: number; z: number } | null;
  nearbyInteractableId: StationInteractableId | null;
  eavesdropPhase: EavesdropPhase;
  eavesdropSpeaker: 'INSPECTOR' | 'LEO' | null;
  isKnockWindowOpen: boolean;
  isDoorUnlocked: boolean;
  rohanEnterProgress: number;
  rohanExitProgress: number;
  cctvBlackAndWhite: boolean;
  escalationTierId: EscalationTierId;
  suspicion?: number;
  closingDramaActive?: boolean;
  fileSlamTrigger: number;
  inspectorAudioRef?: MutableRefObject<LiveAudioBridge>;
  leoAudioRef?: MutableRefObject<LiveAudioBridge>;
  onNearbyChange: (interactable: StationInteractable | null) => void;
  onDoorDistanceChange?: (distance: number) => void;
  onAutoEnterDoor?: () => void;
}

/**
 * Renders the Three.js WebGL canvas for the Station V2 noir police station.
 *
 * @param props - Chosen player preset, state machine, movement ref, eavesdrop state, CCTV flag, and callbacks.
 * @returns Full-screen WebGL canvas container JSX.
 */
export function StationScene({
  playerSpec,
  machineState,
  alibiPrepActive,
  keysRef,
  spawnRequest,
  nearbyInteractableId,
  eavesdropPhase,
  eavesdropSpeaker,
  isKnockWindowOpen,
  isDoorUnlocked,
  rohanEnterProgress,
  rohanExitProgress,
  cctvBlackAndWhite,
  escalationTierId,
  suspicion = 0,
  closingDramaActive = false,
  fileSlamTrigger,
  inspectorAudioRef,
  leoAudioRef,
  onNearbyChange,
  onDoorDistanceChange,
  onAutoEnterDoor,
}: StationSceneProps) {
  logCall('StationScene.render', {
    mode: machineState.mode,
    cctvBlackAndWhite,
    escalationTierId,
    playerSpecId: playerSpec.id,
  });

  // In Tier 4 ("Final warning") / arrest inside the room, dim room lights to ONLY the hanging lamp.
  const isLampOnlyMode =
    machineState.mode === 'INTERROGATION' &&
    (escalationTierId === 'tier4' || escalationTierId === 'arrest');

  const inInterrogation = machineState.mode === 'INTERROGATION';

  return (
    <div
      className={`station-canvas-host ${
        inInterrogation ? `noir-interrogation-grade tier-${escalationTierId}` : ''
      } ${cctvBlackAndWhite ? 'cctv-scan-active' : ''}`.trim()}
      aria-label="3D Police Station"
    >
      {inInterrogation && (
        <div
          className={`noir-room-vignette tier-${escalationTierId}`}
          aria-hidden="true"
        />
      )}
      <Canvas
        shadows
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: CONFIG.STATION.TONE_MAPPING_EXPOSURE,
        }}
        camera={{
          fov: 52,
          near: 0.1,
          far: 60,
          position: [
            CONFIG.STATION.SPAWN_POSITION.x + CONFIG.STATION.CAMERA_SHOULDER_OFFSET_X,
            CONFIG.STATION.CAMERA_HEIGHT,
            Math.min(CONFIG.STATION.SPAWN_POSITION.z + CONFIG.STATION.CAMERA_DISTANCE, 6.05),
          ],
        }}
      >
        <color attach="background" args={[CONFIG.STATION.FOG_COLOR]} />
        <fog
          attach="fog"
          args={[CONFIG.STATION.FOG_COLOR, CONFIG.STATION.FOG_NEAR, CONFIG.STATION.FOG_FAR]}
        />
        {/* Restrained cool blue-grey ambient fill keeping skin tones natural under ACES Filmic */}
        <hemisphereLight args={['#8ba6d1', '#252f42', isLampOnlyMode ? 0.14 : 0.85]} />
        <ambientLight intensity={isLampOnlyMode ? 0.08 : 0.36} color="#7f96be" />
        <directionalLight position={[2.5, 9, 5]} intensity={isLampOnlyMode ? 0 : 0.28} color="#a0b8e0" />

        <StationArchitecture
          eavesdropPhase={eavesdropPhase}
          eavesdropSpeaker={eavesdropSpeaker}
          isKnockWindowOpen={isKnockWindowOpen}
          nearbyInteractableId={nearbyInteractableId}
          rohanEnterProgress={rohanEnterProgress}
          rohanExitProgress={rohanExitProgress}
          inInterrogationMode={machineState.mode === 'INTERROGATION'}
          escalationTierId={escalationTierId}
          suspicion={suspicion}
          closingDramaActive={closingDramaActive}
          fileSlamTrigger={fileSlamTrigger}
          inspectorAudioRef={inspectorAudioRef}
          leoAudioRef={leoAudioRef}
        />
        <PlayerController
          playerSpec={playerSpec}
          machineState={machineState}
          alibiPrepActive={alibiPrepActive}
          isKnockWindowOpen={isKnockWindowOpen}
          isDoorUnlocked={isDoorUnlocked}
          fileSlamTrigger={fileSlamTrigger}
          keysRef={keysRef}
          spawnRequest={spawnRequest}
          onNearbyChange={onNearbyChange}
          onDoorDistanceChange={onDoorDistanceChange}
          onAutoEnterDoor={onAutoEnterDoor}
        />
      </Canvas>
    </div>
  );
}
