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

import { useEffect, useState, type Dispatch, type MutableRefObject } from 'react';
import { CONFIG } from '../../../shared/config.js';
import { getEscalationTier } from '../../../shared/escalation.js';
import type { AnalystStatementItem, EvidenceId, GameState } from '../../../shared/types.js';
import type { LiveAudioBridge } from '../characters/CharacterFigure.js';
import { EscalationDebugPanel } from '../components/EscalationDebugPanel.js';
import { EvidenceCardOverlay } from '../components/EvidenceCardOverlay.js';
import { EvidenceThumbnailRow } from '../components/EvidenceThumbnailRow.js';
import { InspectorNotebook } from '../components/InspectorNotebook.js';
import { InspectorSilhouette } from '../components/InspectorSilhouette.js';
import { PushToTalkBar } from '../components/PushToTalkBar.js';
import { SuspicionMeter } from '../components/SuspicionMeter.js';
import { useInterrogationController } from '../hooks/useInterrogationController.js';
import { useKeyboardPushToTalk } from '../hooks/useKeyboardPushToTalk.js';
import type { GameAction } from '../state/gameReducer.js';
import { logCall } from '../utils/logger.js';
import { isTestModeEnabled } from '../utils/testMode.js';

interface InterrogationScreenProps {
  state: GameState;
  dispatch: Dispatch<GameAction>;
  /** Optional co-suspect prior statements prepended for Analyst & Inspector context. */
  priorStatements?: AnalystStatementItem[];
  /** Optional mutable audio level bridge driving the 3D Inspector's talk animation. */
  inspectorAudioRef?: MutableRefObject<LiveAudioBridge>;
  /** Optional leave-room callback placed cleanly in the top-right action bar. */
  onLeaveRoom?: () => void;
  /** Whether Leave room is enabled between questions. */
  canLeaveRoom?: boolean;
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
  onLeaveRoom,
  canLeaveRoom = true,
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

  const testMode = isTestModeEnabled();
  const escalationTier = getEscalationTier(state.suspicion);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<EvidenceId | null>(null);
  const displayedEvidenceId = selectedEvidenceId ?? state.activeEvidenceCard;

  // Blur any button focused during transition/entry so Space always acts as Push-to-Talk.
  useEffect(() => {
    if (
      state.screen === 'interrogation' &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
    ) {
      document.activeElement.blur();
    }
  }, [state.screen]);

  // `?test=1` keyboard shortcuts: 1-4 jump suspicion to 10/30/60/90; T skips to final question.
  useEffect(() => {
    if (!testMode || state.screen !== 'interrogation') {
      return;
    }

    const handleTestKeyDown = (event: KeyboardEvent): void => {
      if (event.repeat) return;
      if (event.target instanceof HTMLElement) {
        const tag = event.target.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || event.target.isContentEditable) {
          return;
        }
      }

      if (
        event.code === 'Digit1' ||
        event.code === 'Digit2' ||
        event.code === 'Digit3' ||
        event.code === 'Digit4'
      ) {
        event.preventDefault();
        const key = event.code.replace('Digit', '') as '1' | '2' | '3' | '4';
        controller.jumpSuspicionForTest(CONFIG.ESCALATION.TEST_MODE_JUMPS[key]);
        return;
      }

      if (
        event.code === 'Digit5' ||
        event.code === 'Digit6' ||
        event.code === 'Digit7' ||
        event.code === 'Digit8' ||
        event.code === 'Digit9'
      ) {
        event.preventDefault();
        const key = event.code.replace('Digit', '') as '5' | '6' | '7' | '8' | '9';
        setSelectedEvidenceId(null);
        controller.revealEvidenceForTest(CONFIG.ESCALATION.TEST_MODE_EVIDENCE_KEYS[key]);
        return;
      }

      if (event.code === 'KeyT') {
        event.preventDefault();
        controller.skipToFinalQuestionForTest();
        return;
      }

      if (event.code === 'KeyM') {
        event.preventDefault();
        controller.jumpToBookingForTest();
        return;
      }

      if (event.code === 'KeyW') {
        event.preventDefault();
        controller.jumpToWalkFreeForTest();
        return;
      }

      if (event.code === 'KeyE') {
        event.preventDefault();
        controller.cycleEvidenceForTest();
      }
    };

    window.addEventListener('keydown', handleTestKeyDown);
    return () => window.removeEventListener('keydown', handleTestKeyDown);
  }, [
    testMode,
    state.screen,
    controller.jumpSuspicionForTest,
    controller.skipToFinalQuestionForTest,
    controller.jumpToBookingForTest,
    controller.jumpToWalkFreeForTest,
    controller.cycleEvidenceForTest,
    controller.revealEvidenceForTest,
  ]);

  const statusLabel = state.isClosingForArrest
    ? 'Delivering arrest order...'
    : state.isEndingInterrogation
      ? 'Closing case file...'
      : state.connectionStatus === 'connecting'
        ? 'Connecting to Préfecture de Police...'
        : state.connectionStatus === 'reconnecting'
          ? 'Reconnecting…'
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
            {state.isClosingForArrest || state.isEndingInterrogation
              ? 'CLOSING'
              : state.isFinalFollowUp
                ? 'FINAL QUESTION'
                : `ROUND ${state.round} / ${CONFIG.GAME_RULES.TOTAL_ROUNDS}`}
          </div>
          <span className="case-code-chip">
            CASE {CONFIG.CASE_FILE.id} · {CONFIG.CASE_FILE.title.toUpperCase()}
          </span>
          <span
            className={`case-status-tag tier-${escalationTier.id}`}
            role="status"
            aria-label={`Case status: ${escalationTier.label}`}
          >
            STATUS: {escalationTier.label.toUpperCase()}
          </span>
        </div>

        <div className="topbar-right">
          {state.isAnalystChecking && (
            <span className="analyst-badge">ANALYST...</span>
          )}
          {state.connectionStatus === 'reconnecting' ? (
            <div className="conn-badge reconnecting" role="status" aria-live="polite">
              <span className="status-dot warn pulsing" />
              <span>Reconnecting…</span>
            </div>
          ) : (
            <div className="conn-badge">
              <span className={`status-dot ${connDotClass}`} />
              <span>{state.connectionStatus.toUpperCase()}</span>
            </div>
          )}
          {onLeaveRoom && (
            <button
              type="button"
              className="btn-secondary topbar-action-btn"
              disabled={!canLeaveRoom}
              title={
                canLeaveRoom
                  ? 'Stand up and return to the hall'
                  : 'Available between questions'
              }
              onClick={(e) => {
                e.currentTarget.blur();
                onLeaveRoom();
              }}
            >
              Leave room
            </button>
          )}
          <button
            type="button"
            className="btn-secondary topbar-action-btn"
            disabled={state.isClosingForArrest || state.isEndingInterrogation}
            onClick={(e) => {
              e.currentTarget.blur();
              controller.triggerEmergencyExit();
            }}
          >
            End Early
          </button>
        </div>
      </header>

      <EvidenceThumbnailRow
        revealedEvidence={state.revealedEvidence}
        suspects={state.suspects}
        activeId={displayedEvidenceId}
        onSelectEvidence={(id) =>
          setSelectedEvidenceId((prev) => (prev === id ? null : id))
        }
      />

      <section className="room-main">
        <InspectorNotebook
          entries={state.transcript}
          contradictionFlashId={state.contradictionFlashId}
        />

        <div className="center-stage-col">
          <InspectorSilhouette
            isSpeaking={state.isInspectorSpeaking}
            isThinking={state.isInspectorThinking}
            audioLevel={controller.inspectorAudioLevel}
            revealedEvidence={state.revealedEvidence}
            statusLabel={statusLabel}
          />

          {controller.connectionLostExhausted && (
            <div className="error-banner connection-lost-banner" role="alert">
              <span>Connection lost</span>
              <div className="connection-lost-actions">
                <button
                  type="button"
                  className="btn-primary connection-lost-btn"
                  onClick={controller.retryConnection}
                >
                  Retry
                </button>
                <button
                  type="button"
                  className="btn-secondary connection-lost-btn"
                  onClick={controller.endAfterConnectionLost}
                >
                  End interrogation
                </button>
              </div>
            </div>
          )}

          {!controller.connectionLostExhausted &&
            state.connectionStatus !== 'reconnecting' &&
            state.connectionError && (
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
        activeSpeaker={state.activeSpeaker}
        disabled={pttDisabled}
        micAudioLevel={controller.micAudioLevel}
        hesitationSecondsLeft={state.hesitationSecondsLeft}
        onPress={controller.startTalking}
        onRelease={controller.stopTalking}
      />

      <EvidenceCardOverlay
        evidenceId={displayedEvidenceId}
        suspects={state.suspects}
        isInspectorSpeaking={selectedEvidenceId === null ? state.isInspectorSpeaking : true}
        onDismiss={() => {
          if (selectedEvidenceId !== null) {
            setSelectedEvidenceId(null);
          } else {
            controller.dismissEvidenceCard();
          }
        }}
      />

      {state.closingSubtitle && (
        <div className="closing-subtitle-bar" role="status" aria-live="assertive">
          <span className="closing-subtitle-speaker">INSPECTOR MOREAU:</span>{' '}
          <span>&ldquo;{state.closingSubtitle}&rdquo;</span>
        </div>
      )}

      <div
        className={`closing-fade-curtain ${state.isFadingToVerdict ? 'visible' : ''}`}
        style={{ transitionDuration: `${CONFIG.GAME_RULES.CLOSING_FADE_TO_BLACK_MS}ms` }}
        aria-hidden={!state.isFadingToVerdict}
      />

      {testMode && (
        <EscalationDebugPanel
          suspicion={state.suspicion}
          lastEvent={state.lastRecordedSuspicionEvent}
          onJumpSuspicion={controller.jumpSuspicionForTest}
          onSkipToFinalQuestion={controller.skipToFinalQuestionForTest}
          onJumpToBooking={controller.jumpToBookingForTest}
          onJumpToWalkFree={controller.jumpToWalkFreeForTest}
          onCycleEvidence={controller.cycleEvidenceForTest}
          onRevealEvidence={(id) => {
            setSelectedEvidenceId(null);
            controller.revealEvidenceForTest(id);
          }}
        />
      )}
    </main>
  );
}
