/**
 * Root Application Router (`client/src/App.tsx`)
 *
 * Feature:
 *   Wires `gameReducer` state across Title, Case Briefing, and the Checkpoint 1
 *   walkable 3D police station (`StationExperience`), which mounts the existing
 *   black-box `InterrogationScreen` and `VerdictScreen` unchanged.
 *
 * Use cases:
 *   - Maintain one serializable source of truth for game progression.
 *   - Route players from Case Briefing into the 3D Waiting Area before entering Room 02.
 */

import { useCallback, useReducer, useState } from 'react';
import type { MugshotConsent, SuspectsPair } from '../../shared/types.js';
import { loadSavedPlayerPreset, savePlayerPreset } from './characters/cast.js';
import type { PlayerPresetId } from './characters/characterTypes.js';
import './characters/characters.css';
import { loadMugshotConsent, saveMugshotConsent } from './mugshot/consentStorage.js';
import './mugshot/mugshot.css';
import { CaseBriefingScreen } from './screens/CaseBriefingScreen.js';
import { TitleScreen } from './screens/TitleScreen.js';
import { createInitialGameState, gameReducer } from './state/gameReducer.js';
import { StationExperience } from './station/StationExperience.js';
import './station/station.css';
import './endings/endings.css';
import { logCall } from './utils/logger.js';

/**
 * Top-level React component managing game screen routing and station entry.
 *
 * @returns Active screen or walkable 3D station wrapped in the noir application shell.
 */
export function App() {
  const [state, dispatch] = useReducer(gameReducer, undefined, () =>
    createInitialGameState()
  );
  const [inStation, setInStation] = useState(false);
  const [playerPreset, setPlayerPreset] = useState<PlayerPresetId>(() =>
    loadSavedPlayerPreset()
  );
  const [mugshotConsent, setMugshotConsent] = useState<MugshotConsent>(() =>
    loadMugshotConsent()
  );

  logCall('App.render', { screen: state.screen, inStation, playerPreset, mugshotConsent });

  const handleSelectPreset = useCallback((id: PlayerPresetId) => {
    logCall('App.handleSelectPreset', { id });
    savePlayerPreset(id);
    setPlayerPreset(id);
  }, []);

  const handleSelectMugshotConsent = useCallback((choice: 'yes' | 'no') => {
    logCall('App.handleSelectMugshotConsent', { choice });
    saveMugshotConsent(choice);
    setMugshotConsent(choice);
  }, []);

  const handleStartBriefing = useCallback((suspects: SuspectsPair) => {
    logCall('App.handleStartBriefing', { ...suspects });
    dispatch({ type: 'SET_SUSPECTS', suspects });
    dispatch({ type: 'SET_SCREEN', screen: 'briefing' });
  }, []);

  const handleEnterStation = useCallback(() => {
    logCall('App.handleEnterStation', {});
    setInStation(true);
  }, []);

  const handleRestartFromBriefing = useCallback(() => {
    logCall('App.handleRestartFromBriefing', {});
    dispatch({ type: 'RESET_GAME', keepNames: true });
    dispatch({ type: 'SET_SCREEN', screen: 'briefing' });
    setInStation(false);
  }, []);

  return (
    <div className="app-shell">
      {!inStation && state.screen === 'title' && (
        <TitleScreen
          initialSuspects={state.suspects}
          selectedPreset={playerPreset}
          mugshotConsent={mugshotConsent}
          onSelectPreset={handleSelectPreset}
          onSelectMugshotConsent={handleSelectMugshotConsent}
          onStart={handleStartBriefing}
        />
      )}

      {!inStation && state.screen === 'briefing' && (
        <CaseBriefingScreen
          suspects={state.suspects}
          onContinue={handleEnterStation}
        />
      )}

      {inStation && (
        <StationExperience
          gameState={state}
          gameDispatch={dispatch}
          playerPreset={playerPreset}
          mugshotConsent={mugshotConsent}
          onRestartFromBriefing={handleRestartFromBriefing}
        />
      )}
    </div>
  );
}
