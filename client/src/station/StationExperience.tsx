/**
 * Walkable Station Experience Shell (`client/src/station/StationExperience.tsx`)
 *
 * Feature:
 *   Top-level wrapper hosting the 3D police station scene, state machine,
 *   Rohan's Room 01 eavesdrop + knock sequence, fade transitions, Town Map overlay,
 *   CCTV overlay, and the black-box `<InterrogationScreen>` / `<VerdictScreen>` components
 *   (receiving only the optional `priorStatements` input).
 *
 * Use cases:
 *   - Spawn the player in the Waiting Area while Rohan is questioned inside Room 01.
 *   - Fade muted eavesdrop subtitles by proximity to Door 01 and allow one `[E] Knock`.
 *   - Keep Room 02 locked (`"Locked: wait for your turn"`) until Rohan exits.
 *   - Hand Rohan's actual `priorStatements` (and optional `+5` knock cost) into Room 02.
 */

import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { GameState } from '../../../shared/types.js';
import { InterrogationScreen } from '../screens/InterrogationScreen.js';
import { VerdictScreen } from '../screens/VerdictScreen.js';
import type { GameAction } from '../state/gameReducer.js';
import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';
import { CctvOverlay } from './CctvOverlay.js';
import { EavesdropSubtitles } from './EavesdropSubtitles.js';
import { StationHud } from './StationHud.js';
import { logStationLayoutReady, type StationInteractable } from './stationLayout.js';
import { StationScene } from './StationScene.js';
import {
  createInitialStationMachineState,
  stationStateReducer,
} from './stationStateMachine.js';
import { TownMapOverlay } from './TownMapOverlay.js';
import { useEavesdropScene } from './useEavesdropScene.js';
import { useStationControls } from './useStationControls.js';

interface StationExperienceProps {
  gameState: GameState;
  gameDispatch: Dispatch<GameAction>;
  onRestartFromBriefing: () => void;
}

/**
 * Mounts the 3D walkable police station with Checkpoint 2 eavesdrop + knock flow.
 *
 * @param props - Shared interrogation `GameState`, `gameDispatch`, and demo restart callback.
 * @returns Full-viewport station shell JSX.
 */
export function StationExperience({
  gameState,
  gameDispatch,
  onRestartFromBriefing,
}: StationExperienceProps) {
  const [machineState, machineDispatch] = useReducer(
    stationStateReducer,
    undefined,
    createInitialStationMachineState
  );
  const [nearby, setNearby] = useState<StationInteractable | null>(null);
  const [door01Distance, setDoor01Distance] = useState<number>(99);
  const [spawnRequest, setSpawnRequest] = useState<{ id: number; x: number; z: number } | null>(
    null
  );

  const eavesdrop = useEavesdropScene();

  const nearbyRef = useRef<StationInteractable | null>(null);
  const eavesdropRef = useRef(eavesdrop);
  const lockedTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const spawnCounterRef = useRef(0);

  nearbyRef.current = nearby;
  eavesdropRef.current = eavesdrop;

  useEffect(() => {
    logStationLayoutReady();
    return () => {
      if (lockedTimerRef.current !== null) window.clearTimeout(lockedTimerRef.current);
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const showLockedToast = useCallback((message: string) => {
    machineDispatch({ type: 'SHOW_LOCKED_MESSAGE', message });
    if (lockedTimerRef.current !== null) {
      window.clearTimeout(lockedTimerRef.current);
    }
    lockedTimerRef.current = window.setTimeout(() => {
      machineDispatch({ type: 'CLEAR_LOCKED_MESSAGE' });
    }, CONFIG.STATION.LOCKED_TOAST_MS);
  }, []);

  const handleCloseMap = useCallback(() => {
    logCall('StationExperience.handleCloseMap', {});
    machineDispatch({ type: 'CLOSE_MAP' });
  }, []);

  const handleEnterInterrogation = useCallback(() => {
    const knockCost = eavesdropRef.current.knockSuspicionPenalty;
    logCall('StationExperience.handleEnterInterrogation', {
      knockSucceeded: eavesdropRef.current.knockSucceeded,
      knockCost,
    });
    machineDispatch({ type: 'START_ENTER_INTERROGATION' });

    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      gameDispatch({ type: 'RESET_GAME', keepNames: true });
      if (knockCost > 0) {
        gameDispatch({
          type: 'ADD_SUSPICION',
          amount: knockCost,
          reason: 'knock heard',
        });
      }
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
    const ev = eavesdropRef.current;
    logCall('StationExperience.handleInteract', {
      targetId: target?.id ?? null,
      eavesdropPhase: ev.phase,
    });
    if (!target) return;

    if (target.id === 'town-map') {
      machineDispatch({ type: 'OPEN_MAP' });
      return;
    }

    if (target.id === 'evidence-door') {
      showLockedToast('Locked: investigators only');
      return;
    }

    if (target.id === 'interrogation-01-door') {
      if (ev.phase === 'running' && !ev.knockUsed) {
        ev.triggerKnock();
      }
      return;
    }

    if (target.id === 'interrogation-door') {
      if (ev.phase !== 'unlocked') {
        showLockedToast(STORY_CASE.door02LockedToast);
        return;
      }
      handleEnterInterrogation();
    }
  }, [handleEnterInterrogation, showLockedToast]);

  const handleRestart = useCallback(() => {
    logCall('StationExperience.handleRestart', {});
    eavesdropRef.current.resetScene();
    onRestartFromBriefing();
  }, [onRestartFromBriefing]);

  const keysRef = useStationControls({
    machineState,
    onInteract: handleInteract,
    onCloseMap: handleCloseMap,
    onRestartFromBriefing: handleRestart,
  });

  const canLeaveRoom =
    !gameState.isInspectorSpeaking && gameState.activeSpeaker === null;

  // Resolve dynamic prompt text based on current eavesdrop/knock state.
  let nearbyPrompt: string | null = null;
  if (nearby) {
    if (nearby.id === 'interrogation-01-door') {
      nearbyPrompt = eavesdrop.phase === 'running' && !eavesdrop.knockUsed ? '[E] Knock' : null;
    } else if (nearby.id === 'interrogation-door') {
      nearbyPrompt =
        eavesdrop.phase === 'unlocked'
          ? '[E] Enter interrogation room'
          : '[E] Interrogation 02 (locked)';
    } else {
      nearbyPrompt = nearby.prompt;
    }
  }

  return (
    <div className="station-root">
      <StationScene
        machineState={machineState}
        keysRef={keysRef}
        spawnRequest={spawnRequest}
        eavesdropPhase={eavesdrop.phase}
        rohanExitProgress={eavesdrop.rohanExitProgress}
        onNearbyChange={setNearby}
        onDoor01DistanceChange={setDoor01Distance}
      />

      <EavesdropSubtitles
        line={eavesdrop.currentLine}
        distanceToDoor01={door01Distance}
        visible={machineState.mode === 'EXPLORING' && !machineState.isMapOpen}
      />

      {machineState.mode === 'INTERROGATION' && (
        <>
          <CctvOverlay />
          <div className="station-interrogation-overlay">
            {gameState.screen === 'verdict' ? (
              <VerdictScreen state={gameState} onPlayAgain={handleLeaveRoom} />
            ) : (
              <InterrogationScreen
                state={gameState}
                dispatch={gameDispatch}
                priorStatements={eavesdrop.priorStatements}
              />
            )}
          </div>
        </>
      )}

      <TownMapOverlay open={machineState.isMapOpen} onClose={handleCloseMap} />

      <StationHud
        machineState={machineState}
        nearbyPrompt={nearbyPrompt}
        unlockNotice={eavesdrop.unlockNoticeVisible ? STORY_CASE.door02UnlockedNotice : null}
        canLeaveRoom={canLeaveRoom}
        showLeaveButton={gameState.screen !== 'verdict'}
        onLeaveRoom={handleLeaveRoom}
      />
    </div>
  );
}
