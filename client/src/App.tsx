/**
 * Root Application Router (`client/src/App.tsx`)
 *
 * Feature:
 *   Wires `gameReducer` state from the Title screen straight into the walkable 3D
 *   police station (`StationExperience`), where the compact Case File card (`C`)
 *   and 90-second Hall bench voice alibi with Leo happen directly in 3D before
 *   entering the Interrogation Room.
 *
 * Use cases:
 *   - Maintain one serializable source of truth for game progression.
 *   - Skip the old full-screen text briefing page in favor of the Hall bench + mini card.
 */

import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { SuspectsPair } from '../../shared/types.js';
import {
  installGlobalAudioUnlockListeners,
  resumeSharedAudioContext,
} from './audio/sharedAudioContext.js';
import type { PlayerLook } from './characters/characterTypes.js';
import {
  loadSavedPlayerLook,
  playerLookToSpec,
  savePlayerLook,
} from './characters/playerLook.js';
import './booking/booking.css';
import './characters/characters.css';
import './endings/endings.css';
import './intro/intro.css';
import { PullLampIntro } from './intro/PullLampIntro.js';
import {
  markIntroSeenThisSession,
  shouldPlayIntroOnLoad,
} from './intro/introSession.js';
import './mugshot/mugshot.css';
import { TitleScreen } from './screens/TitleScreen.js';
import { createInitialGameState, gameReducer } from './state/gameReducer.js';
import { StationExperience } from './station/StationExperience.js';
import './station/station.css';
import { logCall } from './utils/logger.js';

/**
 * Top-level React component managing game screen routing and station entry.
 *
 * @returns Title screen or full-viewport 3D station experience.
 */
export function App() {
  const [state, dispatch] = useReducer(gameReducer, undefined, () =>
    createInitialGameState()
  );
  const [inStation, setInStation] = useState(false);
  const [showIntro, setShowIntro] = useState<boolean>(() => shouldPlayIntroOnLoad());
  const [titleFromIntro, setTitleFromIntro] = useState(false);
  const [sessionKey, setSessionKey] = useState(0);
  const [playerLook, setPlayerLook] = useState<PlayerLook>(() => loadSavedPlayerLook());

  const playerSpec = useMemo(() => playerLookToSpec(playerLook), [playerLook]);

  useEffect(() => {
    installGlobalAudioUnlockListeners();
  }, []);

  logCall('App.render', {
    screen: state.screen,
    inStation,
    showIntro,
    playerLookId: playerSpec.id,
  });

  /** Marks the intro seen for this session and reveals the Title screen (optionally gliding the lamp left). */
  const handleIntroComplete = useCallback((handoff = false) => {
    logCall('App.handleIntroComplete', { handoff });
    markIntroSeenThisSession();
    setTitleFromIntro(handoff);
    setShowIntro(false);
  }, []);

  /** Replays the Pull-the-Lamp intro on demand from the Title screen corner button. */
  const handleReplayIntro = useCallback(() => {
    logCall('App.handleReplayIntro', {});
    setTitleFromIntro(false);
    setShowIntro(true);
  }, []);

  const handleSaveLook = useCallback((look: PlayerLook) => {
    logCall('App.handleSaveLook', {
      hairStyle: look.hairStyle,
      topStyle: look.topStyle,
      bottomStyle: look.bottomStyle,
      accessory: look.accessory,
    });
    savePlayerLook(look);
    setPlayerLook(look);
  }, []);

  /** Goes straight from Title Screen into the 3D Hall bench alibi prep with Leo. */
  const handleStartInHall = useCallback((suspects: SuspectsPair) => {
    logCall('App.handleStartInHall', { ...suspects });
    void resumeSharedAudioContext('enter-hall');
    dispatch({ type: 'SET_SUSPECTS', suspects });
    dispatch({ type: 'SET_SCREEN', screen: 'briefing' });
    setSessionKey((k) => k + 1);
    setInStation(true);
  }, []);

  /** Restarts cleanly back at the Hall bench 90s alibi prep (`R` or Play Again). */
  const handleRestartFromHall = useCallback(() => {
    logCall('App.handleRestartFromHall', {});
    void resumeSharedAudioContext('enter-hall');
    dispatch({ type: 'RESET_GAME', keepNames: true });
    dispatch({ type: 'SET_SCREEN', screen: 'briefing' });
    setSessionKey((k) => k + 1);
    setInStation(true);
  }, []);

  return (
    <div className="app-shell">
      {!inStation && state.screen === 'title' && showIntro && (
        <PullLampIntro onComplete={handleIntroComplete} />
      )}

      {!inStation && state.screen === 'title' && !showIntro && (
        <TitleScreen
          initialSuspects={state.suspects}
          playerLook={playerLook}
          playerSpec={playerSpec}
          fromIntro={titleFromIntro}
          onSaveLook={handleSaveLook}
          onReplayIntro={handleReplayIntro}
          onStart={handleStartInHall}
        />
      )}

      {inStation && (
        <StationExperience
          key={sessionKey}
          gameState={state}
          gameDispatch={dispatch}
          playerSpec={playerSpec}
          onRestartFromBriefing={handleRestartFromHall}
        />
      )}
    </div>
  );
}
