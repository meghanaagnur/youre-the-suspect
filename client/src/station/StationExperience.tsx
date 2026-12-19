/**
 * Walkable Station Experience Shell (`client/src/station/StationExperience.tsx`)
 *
 * Feature:
 *   Top-level wrapper hosting the 3D police station scene, Waiting Room Alibi Prep,
 *   Rohan's Room 01 eavesdrop + knock sequence, noir paper Town Map (`E` or `M`),
 *   fade transitions, CCTV overlay, and the black-box `<InterrogationScreen>` /
 *   `<VerdictScreen>` components.
 *
 * Use cases:
 *   - Arrive in the Waiting Area with the 60s Alibi Prep timer, Private Secret card,
 *     Rohan seated on the bench, and 3 reply choices (`1`–`3`, `Enter` to start).
 *   - Keep the persistent `"YOUR AGREED STORY"` card visible in the HUD afterwards.
 *   - Send Rohan into Room 01 for Checkpoint 2 eavesdrop + knock, then hand his
 *     actual `priorStatements` (and optional `+5` knock cost) into Room 02.
 */

import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { GameState, MugshotConsent } from '../../../shared/types.js';
import type { LiveAudioBridge } from '../characters/CharacterFigure.js';
import type { PlayerPresetId } from '../characters/characterTypes.js';
import { EndingExperience } from '../endings/EndingExperience.js';
import { CameraCaptureOverlay } from '../mugshot/CameraCaptureOverlay.js';
import { useMugshotSession } from '../mugshot/useMugshotSession.js';
import { InterrogationScreen } from '../screens/InterrogationScreen.js';
import type { GameAction } from '../state/gameReducer.js';
import { STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';
import { AlibiPrepOverlay } from './AlibiPrepOverlay.js';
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
import { useAlibiPrep } from './useAlibiPrep.js';
import { useEavesdropScene } from './useEavesdropScene.js';
import { useStationControls } from './useStationControls.js';

interface StationExperienceProps {
  gameState: GameState;
  gameDispatch: Dispatch<GameAction>;
  playerPreset: PlayerPresetId;
  mugshotConsent: MugshotConsent;
  onRestartFromBriefing: () => void;
}

/**
 * Mounts the 3D walkable police station with Checkpoint 5 live mugshots,
 * Checkpoint 4 blocky characters, Checkpoint 3A Alibi Prep & Map, and
 * Checkpoint 2 eavesdrop + knock flow.
 *
 * @param props - Shared interrogation `GameState`, `gameDispatch`, preset, consent, and restart callback.
 * @returns Full-viewport station shell JSX.
 */
export function StationExperience({
  gameState,
  gameDispatch,
  playerPreset,
  mugshotConsent,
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

  const alibiPrep = useAlibiPrep();
  const eavesdrop = useEavesdropScene(!alibiPrep.isActive, gameState.suspects.suspect1);
  const mugshot = useMugshotSession({
    consent: mugshotConsent,
    inRoom02Interrogation:
      machineState.mode === 'INTERROGATION' && gameState.screen === 'interrogation',
    screen: gameState.screen,
    verdictIsArrested: gameState.suspicion >= CONFIG.ENDINGS.ACCUSATION_THRESHOLD,
    playerPreset,
  });

  const nearbyRef = useRef<StationInteractable | null>(null);
  const eavesdropRef = useRef(eavesdrop);
  const machineRef = useRef(machineState);
  const lockedTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const spawnCounterRef = useRef(0);
  const inspectorAudioRef = useRef<LiveAudioBridge>({ level: 0, isSpeaking: false });

  nearbyRef.current = nearby;
  eavesdropRef.current = eavesdrop;
  machineRef.current = machineState;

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

  const handleToggleMap = useCallback(() => {
    const current = machineRef.current;
    if (current.mode !== 'EXPLORING') return;
    logCall('StationExperience.handleToggleMap', { willOpen: !current.isMapOpen });
    machineDispatch({ type: current.isMapOpen ? 'CLOSE_MAP' : 'OPEN_MAP' });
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
  }, [gameDispatch, mugshot.discard]);

  const handleLeaveRoom = useCallback(() => {
    logCall('StationExperience.handleLeaveRoom', {});
    mugshot.discard();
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
  }, [gameDispatch, mugshot.discard]);

  const handleEnterObservation = useCallback(() => {
    logCall('StationExperience.handleEnterObservation', {});
    machineDispatch({ type: 'START_ENTER_OBSERVATION' });
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      spawnCounterRef.current += 1;
      setSpawnRequest({
        id: spawnCounterRef.current,
        x: CONFIG.MIRROR.OBSERVATION_SPAWN.x,
        z: CONFIG.MIRROR.OBSERVATION_SPAWN.z,
      });
      machineDispatch({ type: 'COMPLETE_ENTER_OBSERVATION' });
    }, CONFIG.STATION.TRANSITION_FADE_MS);
  }, []);

  const handleLeaveObservation = useCallback(() => {
    logCall('StationExperience.handleLeaveObservation', {});
    machineDispatch({ type: 'START_LEAVE_OBSERVATION' });
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      spawnCounterRef.current += 1;
      setSpawnRequest({
        id: spawnCounterRef.current,
        x: CONFIG.MIRROR.OBSERVATION_HALLWAY_RETURN.x,
        z: CONFIG.MIRROR.OBSERVATION_HALLWAY_RETURN.z,
      });
      machineDispatch({ type: 'COMPLETE_LEAVE_OBSERVATION' });
    }, CONFIG.STATION.TRANSITION_FADE_MS);
  }, []);

  const handleExitGlassView = useCallback(() => {
    logCall('StationExperience.handleExitGlassView', {});
    machineDispatch({ type: 'EXIT_GLASS_VIEW' });
  }, []);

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

    if (target.id === 'observation-door') {
      handleEnterObservation();
      return;
    }

    if (target.id === 'observation-exit') {
      handleLeaveObservation();
      return;
    }

    if (target.id === 'observation-glass') {
      machineDispatch({ type: 'ENTER_GLASS_VIEW' });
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
  }, [handleEnterInterrogation, handleEnterObservation, handleLeaveObservation, showLockedToast]);

  const handleRestart = useCallback(() => {
    logCall('StationExperience.handleRestart', {});
    mugshot.discard();
    eavesdropRef.current.resetScene();
    onRestartFromBriefing();
  }, [mugshot.discard, onRestartFromBriefing]);

  const keysRef = useStationControls({
    machineState,
    alibiPrepActive: alibiPrep.isActive,
    onInteract: handleInteract,
    onCloseMap: handleCloseMap,
    onToggleMap: handleToggleMap,
    onAlibiChoice: alibiPrep.selectChoice,
    onFinishAlibiPrep: alibiPrep.finishPrep,
    onExitGlassView: handleExitGlassView,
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
        playerPreset={playerPreset}
        machineState={machineState}
        keysRef={keysRef}
        spawnRequest={spawnRequest}
        nearbyInteractableId={nearby?.id ?? null}
        eavesdropPhase={eavesdrop.phase}
        eavesdropSpeaker={
          eavesdrop.currentLine?.speaker === 'INSPECTOR' || eavesdrop.currentLine?.speaker === 'ROHAN'
            ? eavesdrop.currentLine.speaker
            : null
        }
        rohanEnterProgress={eavesdrop.rohanEnterProgress}
        rohanExitProgress={eavesdrop.rohanExitProgress}
        cctvBlackAndWhite={
          machineState.mode === 'INTERROGATION' && gameState.screen !== 'verdict'
        }
        inspectorAudioRef={inspectorAudioRef}
        onNearbyChange={setNearby}
        onDoor01DistanceChange={setDoor01Distance}
      />

      <AlibiPrepOverlay
        prep={alibiPrep}
        hidden={machineState.isMapOpen || machineState.mode !== 'EXPLORING'}
      />

      {/* Audio stays muted inside Observation Room — eavesdropping at Door 01 is the only way to hear lines */}
      <EavesdropSubtitles
        line={eavesdrop.currentLine}
        distanceToDoor01={door01Distance}
        visible={
          machineState.mode === 'EXPLORING' &&
          !machineState.isMapOpen &&
          !machineState.isInObservationRoom
        }
      />

      {machineState.mode === 'INTERROGATION' && (
        gameState.screen === 'verdict' ? (
          <EndingExperience
            gameState={gameState}
            knockUsed={eavesdrop.knockUsed}
            knockSucceeded={eavesdrop.knockSucceeded}
            mugshotPortraitUrl={mugshot.resolvedPortraitUrl}
            isWaitingForPortrait={mugshot.isWaitingForPortrait}
            onPlayAgain={handleRestart}
          />
        ) : (
          <>
            <CctvOverlay />
            <CameraCaptureOverlay
              isCameraOn={mugshot.isCameraOn}
              countdown={mugshot.countdownSeconds}
            />
            <div className="station-interrogation-overlay">
              <InterrogationScreen
                state={gameState}
                dispatch={gameDispatch}
                priorStatements={eavesdrop.priorStatements}
                inspectorAudioRef={inspectorAudioRef}
              />
            </div>
          </>
        )
      )}

      <TownMapOverlay open={machineState.isMapOpen} onClose={handleCloseMap} />

      {gameState.screen !== 'verdict' && (
        <StationHud
          machineState={machineState}
          nearbyPrompt={alibiPrep.isActive ? null : nearbyPrompt}
          unlockNotice={eavesdrop.unlockNoticeVisible ? STORY_CASE.door02UnlockedNotice : null}
          agreedStoryText={alibiPrep.agreedStoryText}
          showAgreedStory={true}
          canLeaveRoom={canLeaveRoom}
          showLeaveButton={true}
          onLeaveRoom={handleLeaveRoom}
        />
      )}
    </div>
  );
}
