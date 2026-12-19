/**
 * Station HUD Overlay (`client/src/station/StationHud.tsx`)
 *
 * Feature:
 *   Displays lightweight exploration controls, contextual `[E]` interaction prompts,
 *   locked evidence room feedback, the fade-to-black transition curtain, and the
 *   floating `"Leave room"` button during interrogation.
 *
 * Use cases:
 *   - Guide players walking around the 3D station with minimal clutter.
 *   - Let players cleanly leave Room 02 between questions to return to the hallway.
 */

import { CONFIG } from '../../../shared/config.js';
import type { StationMachineState } from './stationStateMachine.js';
import { logCall } from '../utils/logger.js';

interface StationHudProps {
  machineState: StationMachineState;
  nearbyPrompt: string | null;
  unlockNotice: string | null;
  agreedStoryText: string;
  showAgreedStory: boolean;
  canLeaveRoom: boolean;
  showLeaveButton: boolean;
  onLeaveRoom: () => void;
}

/**
 * Renders contextual prompts, persistent agreed story card, locked toast, unlock notice,
 * leave button, and fade curtain.
 *
 * @param props - Station state, resolved prompt text, unlock notice, agreed story, leave availability, and handler.
 * @returns Station HUD JSX.
 */
export function StationHud({
  machineState,
  nearbyPrompt,
  unlockNotice,
  agreedStoryText,
  showAgreedStory,
  canLeaveRoom,
  showLeaveButton,
  onLeaveRoom,
}: StationHudProps) {
  logCall('StationHud.render', {
    mode: machineState.mode,
    nearbyPrompt,
    fadeVisible: machineState.fadeVisible,
  });

  return (
    <>
      {machineState.mode === 'EXPLORING' && !machineState.isMapOpen && (
        <>
          <div className="station-controls-hint">
            <span>WASD</span> Move &nbsp;·&nbsp; <span>E</span> Interact &nbsp;·&nbsp;{' '}
            <span>M</span> Map &nbsp;·&nbsp; <span>R</span> Restart
          </div>

          {unlockNotice && (
            <div className="station-unlock-toast" role="status">
              {unlockNotice}
            </div>
          )}

          {machineState.lockedMessage && (
            <div className="station-locked-toast" role="alert">
              {machineState.lockedMessage}
            </div>
          )}

          {machineState.isInObservationRoom && (
            <div className="observation-speaker-badge" role="status">
              <span className="obs-speaker-dot" aria-hidden="true" />
              <span>SPEAKER OFF</span>
              <span className="obs-speaker-copy">
                You can see them, but the speaker is off
              </span>
            </div>
          )}

          {machineState.isObservingGlass ? (
            <div className="station-prompt-pill" role="status">
              [E] or [ESC] Step back
            </div>
          ) : (
            nearbyPrompt && (
              <div className="station-prompt-pill" role="status">
                {nearbyPrompt}
              </div>
            )
          )}
        </>
      )}

      {showAgreedStory && !machineState.isMapOpen && (
        <aside
          className={`agreed-story-hud ${
            machineState.mode === 'INTERROGATION' ? 'compact' : ''
          }`}
          aria-label="Your Agreed Story"
        >
          <div className="agreed-story-label">YOUR AGREED STORY</div>
          <div className="agreed-story-body">{agreedStoryText}</div>
        </aside>
      )}

      {showLeaveButton && machineState.mode === 'INTERROGATION' && (
        <button
          type="button"
          className="station-leave-btn"
          disabled={!canLeaveRoom}
          title={
            canLeaveRoom
              ? 'Stand up and return to the hallway'
              : 'Available between questions'
          }
          onClick={onLeaveRoom}
        >
          Leave room
        </button>
      )}

      <div
        className={`station-fade-curtain ${machineState.fadeVisible ? 'visible' : ''}`}
        style={{ transitionDuration: `${CONFIG.STATION.TRANSITION_FADE_MS}ms` }}
        aria-hidden={!machineState.fadeVisible}
      />
    </>
  );
}
