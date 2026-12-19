/**
 * Walkable Station Experience Shell (`client/src/station/StationExperience.tsx`)
 *
 * Feature:
 *   Top-level wrapper hosting the 3D police station scene, state machine,
 *   fade transitions, Town Map overlay, CCTV overlay, and the unmodified
 *   black-box `<InterrogationScreen>` / `<VerdictScreen>` components.
 *
 * Use cases:
 *   - Spawn players in the Waiting Area next to the bench after Case Briefing.
 *   - Fade into the fixed `CAM 02` CCTV angle and mount `<InterrogationScreen>` untouched.
 *   - Fade cleanly back to the hallway in `EXPLORING` mode when leaving Room 02 or
 *     closing the Verdict screen.
 */

import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { GameState } from '../../../shared/types.js';
import { InterrogationScreen } from '../screens/InterrogationScreen.js';
import { VerdictScreen } from '../screens/VerdictScreen.js';
import type { GameAction } from '../state/gameReducer.js';
import { logCall } from '../utils/logger.js';
import { CctvOverlay } from './CctvOverlay.js';
import { StationHud } from './StationHud.js';
import { logStationLayoutReady, type StationInteractable } from './stationLayout.js';
import { StationScene } from './StationScene.js';
import {
  createInitialStationMachineState,
  stationStateReducer,
} from './stationStateMachine.js';
import { TownMapOverlay } from './TownMapOverlay.js';
import { useStationControls } from './useStationControls.js';

interface StationExperienceProps {
  gameState: GameState;
  gameDispatch: Dispatch<GameAction>;
}

/**
 * Mounts the 3D walkable police station wrapping the unmodified interrogation screen.
 *
 * @param props - Shared interrogation `GameState` and `gameDispatch` passed as black-box props.
 * @returns Full-viewport station shell JSX.
 */
export function StationExperience({ gameState, gameDispatch }: StationExperienceProps) {
  const [machineState, machineDispatch] = useReducer(
    stationStateReducer,
    undefined,
    createInitialStationMachineState
  );
  const [nearby, setNearby] = useState<StationInteractable | null>(null);
  const [spawnRequest, setSpawnRequest] = useState<{ id: number; x: number; z: number } | null>(
    null
  );

  const nearbyRef = useRef<StationInteractable | null>(null);
  const lockedTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const spawnCounterRef = useRef(0);

  nearbyRef.current = nearby;

  useEffect(() => {
    logStationLayoutReady();
    return () => {
      if (lockedTimerRef.current !== null) window.clearTimeout(lockedTimerRef.current);
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const handleCloseMap = useCallback(() => {
    logCall('StationExperience.handleCloseMap', {});
    machineDispatch({ type: 'CLOSE_MAP' });
  }, []);

  const handleEnterInterrogation = useCallback(() => {
    logCall('StationExperience.handleEnterInterrogation', {});
    machineDispatch({ type: 'START_ENTER_INTERROGATION' });

    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      // Mount the existing black-box InterrogationScreen fresh with the same suspect names.
      gameDispatch({ type: 'RESET_GAME', keepNames: true });
      gameDispatch({ type: 'SET_SCREEN', screen: 'interrogation' });
      machineDispatch({ type: 'COMPLETE_ENTER_INTERROGATION' });
    }, CONFIG.STATION.TRANSITION_FADE_MS);
  }, [gameDispatch]);

  const handleLeaveRoom = useCallback(() => {
    logCall('StationExperience.handleLeaveRoom', {});
    machineDispatch({ type: 'START_LEAVE_INTERROGATION' });

    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      // Unmount InterrogationScreen cleanly (triggers its own Live API/mic cleanup).
      gameDispatch({ type: 'RESET_GAME', keepNames: true });
      spawnCounterRef.current += 1;
      setSpawnRequest({
        id: spawnCounterRef.current,
        x: CONFIG.STATION.HALLWAY_RETURN_POSITION.x,
        z: CONFIG.STATION.HALLWAY_RETURN_POSITION.z,
      });
      machineDispatch({ type: 'COMPLETE_LEAVE_INTERROGATION' });
    }, CONFIG.STATION.TRANSITION_FADE_MS);
  }, [gameDispatch]);

  const handleInteract = useCallback(() => {
    const target = nearbyRef.current;
    logCall('StationExperience.handleInteract', { targetId: target?.id ?? null });
    if (!target) return;

    if (target.id === 'town-map') {
      machineDispatch({ type: 'OPEN_MAP' });
      return;
    }

    if (target.id === 'evidence-door') {
      machineDispatch({
        type: 'SHOW_LOCKED_MESSAGE',
        message: 'Locked: investigators only',
      });
      if (lockedTimerRef.current !== null) {
        window.clearTimeout(lockedTimerRef.current);
      }
      lockedTimerRef.current = window.setTimeout(() => {
        machineDispatch({ type: 'CLEAR_LOCKED_MESSAGE' });
      }, CONFIG.STATION.LOCKED_TOAST_MS);
      return;
    }

    if (target.id === 'interrogation-door') {
      handleEnterInterrogation();
    }
  }, [handleEnterInterrogation]);

  const keysRef = useStationControls({
    machineState,
    onInteract: handleInteract,
    onCloseMap: handleCloseMap,
  });

  const canLeaveRoom =
    !gameState.isInspectorSpeaking && gameState.activeSpeaker === null;

  return (
    <div className="station-root">
      <StationScene
        machineState={machineState}
        keysRef={keysRef}
        spawnRequest={spawnRequest}
        onNearbyChange={setNearby}
      />

      {machineState.mode === 'INTERROGATION' && (
        <>
          <CctvOverlay />
          <div className="station-interrogation-overlay">
            {gameState.screen === 'verdict' ? (
              <VerdictScreen state={gameState} onPlayAgain={handleLeaveRoom} />
            ) : (
              <InterrogationScreen state={gameState} dispatch={gameDispatch} />
            )}
          </div>
        </>
      )}

      <TownMapOverlay open={machineState.isMapOpen} onClose={handleCloseMap} />

      <StationHud
        machineState={machineState}
        nearby={nearby}
        canLeaveRoom={canLeaveRoom}
        showLeaveButton={gameState.screen !== 'verdict'}
        onLeaveRoom={handleLeaveRoom}
      />
    </div>
  );
}
