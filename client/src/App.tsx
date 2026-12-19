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

import { useCallback, useReducer, useState } from 'react';
import type { SuspectsPair } from '../../shared/types.js';
import { loadSavedPlayerPreset, savePlayerPreset } from './characters/cast.js';
import type { PlayerPresetId } from './characters/characterTypes.js';
import './characters/characters.css';
import './endings/endings.css';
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
  const [sessionKey, setSessionKey] = useState(0);
  const [playerPreset, setPlayerPreset] = useState<PlayerPresetId>(() =>
    loadSavedPlayerPreset()
  );

  logCall('App.render', { screen: state.screen, inStation, playerPreset });

  const handleSelectPreset = useCallback((id: PlayerPresetId) => {
    logCall('App.handleSelectPreset', { id });
    savePlayerPreset(id);
    setPlayerPreset(id);
  }, []);

  /** Goes straight from Title Screen into the 3D Hall bench alibi prep with Leo. */
  const handleStartInHall = useCallback((suspects: SuspectsPair) => {
    logCall('App.handleStartInHall', { ...suspects });
    dispatch({ type: 'SET_SUSPECTS', suspects });
    dispatch({ type: 'SET_SCREEN', screen: 'briefing' });
    setSessionKey((k) => k + 1);
    setInStation(true);
  }, []);

  /** Restarts cleanly back at the Hall bench 90s alibi prep (`R` or Play Again). */
  const handleRestartFromHall = useCallback(() => {
    logCall('App.handleRestartFromHall', {});
    dispatch({ type: 'RESET_GAME', keepNames: true });
    dispatch({ type: 'SET_SCREEN', screen: 'briefing' });
    setSessionKey((k) => k + 1);
    setInStation(true);
  }, []);

  return (
    <div className="app-shell">
      {!inStation && state.screen === 'title' && (
        <TitleScreen
          initialSuspects={state.suspects}
          selectedPreset={playerPreset}
          onSelectPreset={handleSelectPreset}
          onStart={handleStartInHall}
        />
      )}

      {inStation && (
        <StationExperience
          key={sessionKey}
          gameState={state}
          gameDispatch={dispatch}
          playerPreset={playerPreset}
          onRestartFromBriefing={handleRestartFromHall}
        />
      )}
    </div>
  );
}
