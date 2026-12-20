/**
 * Station V2 Experience Shell (`client/src/station/StationExperience.tsx`)
 *
 * Feature:
 *   Top-level wrapper hosting the Station V2 two-space 3D police station (dim Hall +
 *   bright Interrogation Room separated by one huge 6 m glass wall), the 90-second
 *   Hall bench Voice Alibi with Leo (second Gemini Live session + live Agreed Story
 *   card + 3-choice fallback), top-left expandable Case File mini card (`C`), dynamic
 *   Leo interrogation + glass knock (`+10` vouching if un-knocked), Museum Floor Plan
 *   (`E` or `M`), escalation effects, character mugshot, and endings.
 *
 * Use cases:
 *   - Coordinate your alibi with Leo by live voice on the Hall bench, watch him walk
 *     into the room and get questioned on what you actually agreed, eavesdrop at the door,
 *     knock on the glass during the key moment, then enter via `[E] Your turn`.
 */

import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from 'react';
import { CONFIG } from '../../../shared/config.js';
import { getEscalationTier } from '../../../shared/escalation.js';
import type { EscalationTierId, GameState } from '../../../shared/types.js';
import { resumeSharedAudioContext } from '../audio/sharedAudioContext.js';
import type { LiveAudioBridge } from '../characters/CharacterFigure.js';
import type { CharacterSpec } from '../characters/characterTypes.js';
import { EndingExperience } from '../endings/EndingExperience.js';
import { useMugshotSession } from '../mugshot/useMugshotSession.js';
import { InterrogationScreen } from '../screens/InterrogationScreen.js';
import type { GameAction } from '../state/gameReducer.js';
import { logCall } from '../utils/logger.js';
import { AlibiPrepOverlay } from './AlibiPrepOverlay.js';
import { CctvOverlay } from './CctvOverlay.js';
import { EavesdropSubtitles } from './EavesdropSubtitles.js';
import { playFileSlamSound } from './fileSlamAudio.js';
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
  playerSpec: CharacterSpec;
  onRestartFromBriefing: () => void;
}

/**
 * Mounts the Station V2 walkable Hall + single Interrogation Room with Leo's live
 * voice alibi prep, dynamic Leo interrogation, escalation tiers, character mugshots,
 * and endings.
 *
 * @param props - Shared interrogation `GameState`, `gameDispatch`, player spec, and restart callback.
 * @returns Full-viewport station shell JSX.
 */
export function StationExperience({
  gameState,
  gameDispatch,
  playerSpec,
  onRestartFromBriefing,
}: StationExperienceProps) {
  const [machineState, machineDispatch] = useReducer(
    stationStateReducer,
    undefined,
    createInitialStationMachineState
  );
  const [nearby, setNearby] = useState<StationInteractable | null>(null);
  const [doorDistance, setDoorDistance] = useState<number>(99);
  const [caseFileExpanded, setCaseFileExpanded] = useState(false);
  const [interrogationStoryOpen, setInterrogationStoryOpen] = useState(false);
  const [transitionSubtitle, setTransitionSubtitle] = useState<string | null>(null);
  const [spawnRequest, setSpawnRequest] = useState<{ id: number; x: number; z: number } | null>(
    null
  );
  const [fileSlamTrigger, setFileSlamTrigger] = useState(0);

  const inspectorAudioRef = useRef<LiveAudioBridge>({ level: 0, isSpeaking: false });
  const leoAudioRef = useRef<LiveAudioBridge>({ level: 0, isSpeaking: false });

  const escalationTier = getEscalationTier(gameState.suspicion);
  const lastTierIdRef = useRef<EscalationTierId>(escalationTier.id);

  // Trigger file slam sound + 3D folder slam + CCTV shake upon entering Tier 3 ("Prime suspect").
  useEffect(() => {
    const prevTier = lastTierIdRef.current;
    lastTierIdRef.current = escalationTier.id;
    if (
      machineState.mode === 'INTERROGATION' &&
      gameState.screen === 'interrogation' &&
      escalationTier.id === 'tier3' &&
      prevTier !== 'tier3'
    ) {
      playFileSlamSound();
      setFileSlamTrigger((n) => n + 1);
    }
  }, [escalationTier.id, machineState.mode, gameState.screen]);

  const alibiPrep = useAlibiPrep(gameState.suspects.suspect1, leoAudioRef);
  const eavesdrop = useEavesdropScene(
    !alibiPrep.isActive,
    gameState.suspects.suspect1,
    alibiPrep.generatedTimeline,
    alibiPrep.isGeneratingScript,
    doorDistance,
    machineState.isSeatedOnBench,
    machineState.mode === 'EXPLORING' && !machineState.isMapOpen
  );
  // Legacy background Nano Banana request disabled now that arrests capture live 3D booking photos directly.
  const mugshot = useMugshotSession({
    isClosingForArrest: false,
    screen: gameState.screen,
    verdictIsArrested: false,
    playerSpec,
  });

  const nearbyRef = useRef<StationInteractable | null>(null);
  const eavesdropRef = useRef(eavesdrop);
  const machineRef = useRef(machineState);
  const transitionTimerRef = useRef<number | null>(null);
  const spawnCounterRef = useRef(0);

  nearbyRef.current = nearby;
  eavesdropRef.current = eavesdrop;
  machineRef.current = machineState;

  useEffect(() => {
    void resumeSharedAudioContext('hall-mount');
    logStationLayoutReady();
    return () => {
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    };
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

  const handleToggleCaseFile = useCallback(() => {
    logCall('StationExperience.handleToggleCaseFile', { mode: machineRef.current.mode });
    if (machineRef.current.mode === 'INTERROGATION') {
      setInterrogationStoryOpen((prev) => !prev);
    } else {
      setCaseFileExpanded((prev) => !prev);
    }
  }, []);

  const handleStandFromBench = useCallback(() => {
    logCall('StationExperience.handleStandFromBench', {});
    machineDispatch({ type: 'STAND_FROM_BENCH' });
  }, []);

  const handleEnterInterrogation = useCallback(() => {
    const knockCost = eavesdropRef.current.knockSuspicionPenalty;
    const vouchCost = eavesdropRef.current.vouchingSuspicionPenalty;
    const suspectName = gameState.suspects.suspect1.trim() || CONFIG.DEFAULTS.SUSPECT_1_PLACEHOLDER;
    logCall('StationExperience.handleEnterInterrogation', {
      knockSucceeded: eavesdropRef.current.knockSucceeded,
      leoVouched: eavesdropRef.current.leoVouched,
      knockCost,
      vouchCost,
      suspectName,
    });
    setCaseFileExpanded(false);
    setInterrogationStoryOpen(false);
    void resumeSharedAudioContext('enter-interrogation');
    setTransitionSubtitle(`Moreau: "${suspectName}. Entrez."`);
    machineDispatch({ type: 'START_ENTER_INTERROGATION' });

    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      void resumeSharedAudioContext('enter-interrogation');
      gameDispatch({ type: 'RESET_GAME', keepNames: true });
      if (knockCost > 0) {
        gameDispatch({
          type: 'ADD_SUSPICION',
          amount: knockCost,
          reason: 'knock heard',
        });
      }
      if (vouchCost > 0) {
        gameDispatch({
          type: 'ADD_SUSPICION',
          amount: vouchCost,
          reason: 'Leo vouched for you',
        });
      }
      gameDispatch({ type: 'SET_SCREEN', screen: 'interrogation' });
      setTransitionSubtitle(null);
      machineDispatch({ type: 'COMPLETE_ENTER_INTERROGATION' });
    }, CONFIG.EAVESDROP.AUTO_ENTER_SUBTITLE_MS);
  }, [gameDispatch, gameState.suspects.suspect1]);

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

  const handleInteract = useCallback(() => {
    const target = nearbyRef.current;
    const ev = eavesdropRef.current;
    logCall('StationExperience.handleInteract', {
      targetId: target?.id ?? null,
      eavesdropPhase: ev.phase,
      isKnockWindowOpen: ev.isKnockWindowOpen,
    });
    if (!target) return;

    if (target.id === 'town-map') {
      machineDispatch({ type: 'OPEN_MAP' });
      return;
    }

    if (target.id === 'hall-bench') {
      machineDispatch({ type: 'SIT_ON_BENCH' });
      return;
    }

    if (target.id === 'glass-wall') {
      if (ev.isKnockWindowOpen) {
        ev.triggerKnock();
      }
      return;
    }
  }, []);

  const handleRestart = useCallback(() => {
    logCall('StationExperience.handleRestart', {});
    mugshot.discard();
    eavesdropRef.current.resetScene();
    onRestartFromBriefing();
  }, [mugshot.discard, onRestartFromBriefing]);

  const keysRef = useStationControls({
    machineState,
    alibiPrepActive: alibiPrep.isActive,
    alibiFallbackActive: alibiPrep.mode === 'fallback',
    onInteract: handleInteract,
    onCloseMap: handleCloseMap,
    onToggleMap: handleToggleMap,
    onToggleCaseFile: handleToggleCaseFile,
    onAlibiChoice: alibiPrep.selectChoice,
    onFinishAlibiPrep: alibiPrep.finishPrep,
    onStandFromBench: handleStandFromBench,
    onRestartFromBriefing: handleRestart,
  });

  const canLeaveRoom =
    !gameState.isInspectorSpeaking && gameState.activeSpeaker === null;

  // Resolve dynamic contextual `[E]` prompt text for Station V2 interactables.
  let nearbyPrompt: string | null = null;
  if (nearby) {
    if (nearby.id === 'glass-wall') {
      nearbyPrompt = eavesdrop.isKnockWindowOpen ? '[E] Knock on the glass' : null;
    } else {
      nearbyPrompt = nearby.prompt;
    }
  }

  return (
    <div className="station-root">
      {gameState.screen !== 'verdict' && (
        <StationScene
          playerSpec={playerSpec}
          machineState={machineState}
          alibiPrepActive={alibiPrep.isActive}
          keysRef={keysRef}
          spawnRequest={spawnRequest}
          nearbyInteractableId={nearby?.id ?? null}
          eavesdropPhase={eavesdrop.phase}
          eavesdropSpeaker={
            eavesdrop.currentLine?.speaker === 'INSPECTOR' || eavesdrop.currentLine?.speaker === 'LEO'
              ? eavesdrop.currentLine.speaker
              : null
          }
          isKnockWindowOpen={eavesdrop.isKnockWindowOpen}
          isDoorUnlocked={eavesdrop.phase === 'unlocked'}
          rohanEnterProgress={eavesdrop.rohanEnterProgress}
          rohanExitProgress={eavesdrop.rohanExitProgress}
          cctvBlackAndWhite={
            machineState.mode === 'INTERROGATION' &&
            escalationTier.cctvActive
          }
          escalationTierId={escalationTier.id}
          suspicion={gameState.suspicion}
          closingDramaActive={gameState.closingDramaActive}
          fileSlamTrigger={fileSlamTrigger}
          inspectorAudioRef={inspectorAudioRef}
          leoAudioRef={leoAudioRef}
          onNearbyChange={setNearby}
          onDoorDistanceChange={setDoorDistance}
          onAutoEnterDoor={handleEnterInterrogation}
        />
      )}

      <AlibiPrepOverlay
        prep={alibiPrep}
        playerName={gameState.suspects.suspect1}
        hidden={machineState.isMapOpen || machineState.mode !== 'EXPLORING'}
      />

      {/* Muffled eavesdrop audio + captions fade from 1 m to 4 m of the glass, or fixed 50% on the bench */}
      <EavesdropSubtitles
        line={eavesdrop.currentLine}
        distanceToDoor={doorDistance}
        visible={machineState.mode === 'EXPLORING' && !machineState.isMapOpen}
        isSeatedOnBench={machineState.isSeatedOnBench}
      />

      {machineState.mode === 'INTERROGATION' &&
        (gameState.screen === 'verdict' ? (
          <EndingExperience
            gameState={gameState}
            playerSpec={playerSpec}
            knockUsed={eavesdrop.knockUsed}
            knockSucceeded={eavesdrop.knockSucceeded}
            leoVouched={eavesdrop.leoVouched}
            mugshotPortraitUrl={mugshot.resolvedPortraitUrl}
            isWaitingForPortrait={mugshot.isWaitingForPortrait}
            onPlayAgain={handleRestart}
          />
        ) : (
          <>
            {escalationTier.cctvActive && <CctvOverlay />}
            <div className="station-interrogation-overlay">
              <InterrogationScreen
                state={gameState}
                dispatch={gameDispatch}
                priorStatements={eavesdrop.priorStatements}
                inspectorAudioRef={inspectorAudioRef}
                onLeaveRoom={handleLeaveRoom}
                canLeaveRoom={canLeaveRoom}
              />
            </div>
          </>
        ))}

      <TownMapOverlay open={machineState.isMapOpen} onClose={handleCloseMap} />

      {gameState.screen !== 'verdict' && (
        <StationHud
          machineState={machineState}
          playerName={gameState.suspects.suspect1}
          alibiPrepActive={alibiPrep.isActive}
          caseFileExpanded={caseFileExpanded}
          onToggleCaseFile={handleToggleCaseFile}
          interrogationStoryOpen={interrogationStoryOpen}
          onToggleInterrogationStory={handleToggleCaseFile}
          nearbyPrompt={alibiPrep.isActive ? null : nearbyPrompt}
          unlockNotice={
            eavesdrop.unlockNoticeVisible ? 'Your turn. Walk to the door to enter.' : null
          }
          transitionSubtitle={transitionSubtitle}
          agreedStory={alibiPrep.agreedStory}
          isExtractingStory={alibiPrep.isExtracting}
          isStoryFrozen={alibiPrep.isFrozen}
          isLiveVoiceAlibi={alibiPrep.mode === 'voice'}
          isGeneratingScript={alibiPrep.isGeneratingScript}
          canLeaveRoom={canLeaveRoom}
          showLeaveButton={false}
          onLeaveRoom={handleLeaveRoom}
        />
      )}
    </div>
  );
}
