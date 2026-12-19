/**
 * Root Application Router (`client/src/App.tsx`)
 *
 * Feature:
 *   Wires `gameReducer` state across the four game screens: Title, Case Briefing,
 *   Interrogation, and Verdict.
 *
 * Use cases:
 *   - Maintain one serializable source of truth for game progression.
 *   - Cleanly swap screens without losing suspect names on replay.
 */

import { useCallback, useReducer } from 'react';
import type { SuspectsPair } from '../../shared/types.js';
import { CaseBriefingScreen } from './screens/CaseBriefingScreen.js';
import { InterrogationScreen } from './screens/InterrogationScreen.js';
import { TitleScreen } from './screens/TitleScreen.js';
import { VerdictScreen } from './screens/VerdictScreen.js';
import { createInitialGameState, gameReducer } from './state/gameReducer.js';
import { logCall } from './utils/logger.js';

/**
 * Top-level React component managing game screen routing and state dispatch.
 *
 * @returns Active screen wrapped in the noir application shell.
 */
export function App() {
  const [state, dispatch] = useReducer(gameReducer, undefined, () =>
    createInitialGameState()
  );

  logCall('App.render', { screen: state.screen });

  const handleStartBriefing = useCallback((suspects: SuspectsPair) => {
    logCall('App.handleStartBriefing', { ...suspects });
    dispatch({ type: 'SET_SUSPECTS', suspects });
    dispatch({ type: 'SET_SCREEN', screen: 'briefing' });
  }, []);

  const handleBeginInterrogation = useCallback(() => {
    logCall('App.handleBeginInterrogation', {});
    dispatch({ type: 'SET_SCREEN', screen: 'interrogation' });
  }, []);

  const handlePlayAgain = useCallback(() => {
    logCall('App.handlePlayAgain', {});
    dispatch({ type: 'RESET_GAME', keepNames: true });
  }, []);

  return (
    <div className="app-shell">
      {state.screen === 'title' && (
        <TitleScreen
          initialSuspects={state.suspects}
          onStart={handleStartBriefing}
        />
      )}

      {state.screen === 'briefing' && (
        <CaseBriefingScreen
          suspects={state.suspects}
          onContinue={handleBeginInterrogation}
        />
      )}

      {state.screen === 'interrogation' && (
        <InterrogationScreen state={state} dispatch={dispatch} />
      )}

      {state.screen === 'verdict' && (
        <VerdictScreen state={state} onPlayAgain={handlePlayAgain} />
      )}
    </div>
  );
}
