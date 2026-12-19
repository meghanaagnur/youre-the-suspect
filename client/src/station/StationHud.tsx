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
  canLeaveRoom: boolean;
  showLeaveButton: boolean;
  onLeaveRoom: () => void;
}

/**
 * Renders contextual prompts, locked toast, unlock notice, leave button, and fade curtain.
 *
 * @param props - Station state, resolved prompt text, unlock notice, leave availability, and handler.
 * @returns Station HUD JSX.
 */
export function StationHud({
  machineState,
  nearbyPrompt,
  unlockNotice,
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
            <span>WASD / ARROWS</span> Move &nbsp;·&nbsp; <span>E</span> Interact &nbsp;·&nbsp; <span>R</span> Restart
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

          {nearbyPrompt && (
            <div className="station-prompt-pill" role="status">
              {nearbyPrompt}
            </div>
          )}
        </>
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
