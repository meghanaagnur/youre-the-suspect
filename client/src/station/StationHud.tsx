/**
 * Station HUD Overlay (`client/src/station/StationHud.tsx`)
 *
 * Feature:
 *   Displays the top-left compact Case File card (`C` to expand), Hall controls hint,
 *   contextual `[E]` interaction prompts, seated bench stand-up hint, locked-door toast,
 *   bottom-right live/frozen structured `AgreedStoryCard`, fade-to-black curtain, and
 *   floating `"Leave room"` button during interrogation.
 *
 * Use cases:
 *   - Keep the Hall bench voice alibi and exploration clean and clutter-free.
 *   - Keep the frozen Agreed Story card visible throughout the rest of the game.
 */

import { CONFIG } from '../../../shared/config.js';
import type { AgreedStoryData } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';
import { AgreedStoryCard } from './AgreedStoryCard.js';
import { CaseFileMiniCard } from './CaseFileMiniCard.js';
import type { StationMachineState } from './stationStateMachine.js';

interface StationHudProps {
  machineState: StationMachineState;
  playerName: string;
  alibiPrepActive: boolean;
  caseFileExpanded: boolean;
  onToggleCaseFile: () => void;
  interrogationStoryOpen: boolean;
  onToggleInterrogationStory: () => void;
  nearbyPrompt: string | null;
  unlockNotice: string | null;
  transitionSubtitle?: string | null;
  agreedStory: AgreedStoryData;
  isExtractingStory: boolean;
  isStoryFrozen: boolean;
  isLiveVoiceAlibi: boolean;
  isGeneratingScript: boolean;
  canLeaveRoom: boolean;
  showLeaveButton: boolean;
  onLeaveRoom: () => void;
}

/**
 * Renders top-left Case File mini card, controls, prompts, bottom-right Agreed Story card,
 * leave button, and fade curtain.
 *
 * @param props - Station state, player name, alibi/story state, and callbacks.
 * @returns Station HUD JSX.
 */
export function StationHud({
  machineState,
  playerName,
  alibiPrepActive,
  caseFileExpanded,
  onToggleCaseFile,
  interrogationStoryOpen,
  onToggleInterrogationStory,
  nearbyPrompt,
  unlockNotice,
  transitionSubtitle = null,
  agreedStory,
  isExtractingStory,
  isStoryFrozen,
  isLiveVoiceAlibi,
  isGeneratingScript,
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
          <div className="hall-top-left-stack">
            {!alibiPrepActive ? (
              <div className="station-controls-hint">
                <span>WASD</span> Move &nbsp;·&nbsp; <span>E</span> Interact &nbsp;·&nbsp;{' '}
                <span>C</span> Case &nbsp;·&nbsp; <span>M</span> Map &nbsp;·&nbsp; <span>R</span>{' '}
                Restart
              </div>
            ) : (
              <div className="station-controls-hint">
                <span>SPACE</span> Talk to Leo &nbsp;·&nbsp; <span>C</span> Case &nbsp;·&nbsp;{' '}
                <span>M</span> Map &nbsp;·&nbsp; <span>R</span> Restart
              </div>
            )}
            <CaseFileMiniCard expanded={caseFileExpanded} onToggle={onToggleCaseFile} />
          </div>

          {isGeneratingScript && !alibiPrepActive && (
            <div className="station-unlock-toast" role="status">
              Moreau is reviewing your file before questioning Leo…
            </div>
          )}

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

          {!alibiPrepActive &&
            (machineState.isSeatedOnBench ? (
              <div className="station-prompt-pill" role="status">
                [E] or [ESC] Stand up
              </div>
            ) : (
              nearbyPrompt && (
                <div className="station-prompt-pill" role="status">
                  {nearbyPrompt}
                </div>
              )
            ))}
        </>
      )}

      {!machineState.isMapOpen && machineState.mode === 'EXPLORING' && (
        <AgreedStoryCard
          playerName={playerName}
          agreedStory={agreedStory}
          isLiveUpdating={alibiPrepActive && isLiveVoiceAlibi}
          isExtracting={isExtractingStory}
          isFrozen={isStoryFrozen}
        />
      )}

      {!machineState.isMapOpen && machineState.mode === 'INTERROGATION' && (
        <>
          <button
            type="button"
            className={`interrogation-story-toggle ${interrogationStoryOpen ? 'active' : ''}`}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleInterrogationStory();
            }}
            aria-expanded={interrogationStoryOpen}
          >
            [C] {interrogationStoryOpen ? 'Hide story' : 'Agreed story'}
          </button>
          {interrogationStoryOpen && (
            <AgreedStoryCard
              playerName={playerName}
              agreedStory={agreedStory}
              isLiveUpdating={false}
              isExtracting={false}
              isFrozen={isStoryFrozen}
              topLeftOverlay={true}
            />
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
              ? 'Stand up and return to the hall'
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
      >
        {transitionSubtitle && (
          <div className="station-fade-subtitle" role="status">
            {transitionSubtitle}
          </div>
        )}
      </div>
    </>
  );
}
