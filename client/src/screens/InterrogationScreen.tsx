/**
 * Interrogation Screen (`client/src/screens/InterrogationScreen.tsx`)
 *
 * Feature:
 *   The signature dark police-noir interrogation room lit by an overhead amber lamp:
 *   Inspector Deshmukh silhouette top-center, notebook on the left, vertical suspicion
 *   meter on the right, dramatic evidence overlay, and Push-to-Talk buttons bottom.
 *
 * Use cases:
 *   - Host the complete real-time voice interrogation loop.
 *   - Surface connection errors (e.g., missing `GEMINI_API_KEY` or denied mic) gracefully.
 */

import type { Dispatch, MutableRefObject } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { AnalystStatementItem, GameState } from '../../../shared/types.js';
import type { LiveAudioBridge } from '../characters/CharacterFigure.js';
import { EvidenceCardOverlay } from '../components/EvidenceCardOverlay.js';
import { InspectorNotebook } from '../components/InspectorNotebook.js';
import { InspectorSilhouette } from '../components/InspectorSilhouette.js';
import { PushToTalkBar } from '../components/PushToTalkBar.js';
import { SuspicionMeter } from '../components/SuspicionMeter.js';
import { useInterrogationController } from '../hooks/useInterrogationController.js';
import { useKeyboardPushToTalk } from '../hooks/useKeyboardPushToTalk.js';
import type { GameAction } from '../state/gameReducer.js';
import { logCall } from '../utils/logger.js';

interface InterrogationScreenProps {
  state: GameState;
  dispatch: Dispatch<GameAction>;
  /** Optional co-suspect prior statements prepended for Analyst & Inspector context. */
  priorStatements?: AnalystStatementItem[];
  /** Optional mutable audio level bridge driving the 3D Inspector's talk animation. */
  inspectorAudioRef?: MutableRefObject<LiveAudioBridge>;
}

/**
 * Renders the full-viewport dark amber-lit interrogation room.
 *
 * @param props - Active `GameState`, reducer `dispatch`, optional `priorStatements`, and optional audio bridge.
 * @returns Interrogation screen JSX.
 */
export function InterrogationScreen({
  state,
  dispatch,
  priorStatements,
  inspectorAudioRef,
}: InterrogationScreenProps) {
  logCall('InterrogationScreen.render', {
    round: state.round,
    suspicion: state.suspicion,
    connectionStatus: state.connectionStatus,
    priorStatementCount: priorStatements?.length ?? 0,
  });

  const controller = useInterrogationController(
    state,
    dispatch,
    priorStatements,
    inspectorAudioRef
  );

  const pttDisabled =
    state.connectionStatus !== 'connected' ||
    state.isClosingForArrest ||
    state.isEndingInterrogation;

  useKeyboardPushToTalk({
    enabled: state.screen === 'interrogation' && !pttDisabled,
    onPress: controller.startTalking,
    onRelease: controller.stopTalking,
  });

  const statusLabel = state.isClosingForArrest
    ? 'Delivering arrest order...'
    : state.isEndingInterrogation
      ? 'Closing case file...'
      : state.connectionStatus === 'connecting'
        ? 'Connecting to Pune Police station...'
        : state.connectionStatus === 'error'
          ? 'Desk line disconnected'
          : state.isInspectorSpeaking
            ? 'Speaking...'
            : state.isInspectorThinking
              ? 'Studying your story...'
              : state.currentSuspect
                ? `Awaiting ${state.suspects[state.currentSuspect]}...`
                : 'Listening...';

  const connDotClass =
    state.connectionStatus === 'connected'
      ? 'ok'
      : state.connectionStatus === 'error'
        ? 'error'
        : 'warn';

  return (
    <main className="interrogation-room">
      <div className="room-lamp-cone" aria-hidden="true" />

      <header className="room-topbar">
        <div className="topbar-left">
          <div className="round-badge">
            {state.isFinalFollowUp
              ? 'FINAL QUESTION'
              : `ROUND ${state.round} / ${CONFIG.GAME_RULES.TOTAL_ROUNDS}`}
          </div>
          <span className="case-code-chip">
            CASE {CONFIG.CASE_FILE.id} · {CONFIG.CASE_FILE.title.toUpperCase()}
          </span>
        </div>

        <div className="topbar-right">
          {state.isAnalystChecking && (
            <span className="analyst-badge">ANALYST CHECKING...</span>
          )}
          <div className="conn-badge">
            <span className={`status-dot ${connDotClass}`} />
            <span>{state.connectionStatus.toUpperCase()}</span>
          </div>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '0.35rem 0.7rem', fontSize: '0.72rem' }}
            onClick={controller.triggerEmergencyExit}
          >
            End Early
          </button>
        </div>
      </header>

      <section className="room-main">
        <InspectorNotebook
          entries={state.transcript}
          contradictionFlashId={state.contradictionFlashId}
        />

        <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, alignItems: 'center' }}>
          <InspectorSilhouette
            isSpeaking={state.isInspectorSpeaking}
            isThinking={state.isInspectorThinking}
            audioLevel={controller.inspectorAudioLevel}
            revealedEvidence={state.revealedEvidence}
            statusLabel={statusLabel}
          />

          {state.connectionError && (
            <div className="error-banner" role="alert">
              <span>{state.connectionError}</span>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '0.35rem 0.7rem', fontSize: '0.72rem', whiteSpace: 'nowrap' }}
                onClick={controller.retryConnection}
              >
                Retry
              </button>
            </div>
          )}
        </div>

        <SuspicionMeter
          suspicion={state.suspicion}
          lastEvent={state.lastSuspicionEvent}
        />
      </section>

      <PushToTalkBar
        suspects={state.suspects}
        currentSuspect={state.currentSuspect}
        activeSpeaker={state.activeSpeaker}
        disabled={pttDisabled}
        micAudioLevel={controller.micAudioLevel}
        hesitationSecondsLeft={state.hesitationSecondsLeft}
        onPress={controller.startTalking}
        onRelease={controller.stopTalking}
      />

      <EvidenceCardOverlay
        evidenceId={state.activeEvidenceCard}
        suspects={state.suspects}
        onDismiss={controller.dismissEvidenceCard}
      />
    </main>
  );
}
