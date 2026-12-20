/**
 * Live Structured Agreed Story Card (`client/src/station/AgreedStoryCard.tsx`)
 *
 * Feature:
 *   Bottom-right noir HUD card displaying the structured `{ player_alibi, leo_alibi,
 *   open_points }` extracted live from the player's bench voice conversation with Leo
 *   every ~10 seconds (or updated immediately from the 3-choice fallback). Freezes
 *   when Alibi Prep ends and stays visible for reference throughout the game.
 *
 * Use cases:
 *   - Give the player a scannable live summary of their agreed places, times, witnesses,
 *     and unresolved open points while talking to Leo.
 *   - Remain anchored cleanly in compact form during interrogation.
 */

import type { AgreedStoryData } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface AgreedStoryCardProps {
  playerName: string;
  agreedStory: AgreedStoryData;
  isLiveUpdating: boolean;
  isExtracting: boolean;
  isFrozen: boolean;
  compact?: boolean;
  /** When true (toggled via `C` inside Interrogation), anchors cleanly in the top-left corner. */
  topLeftOverlay?: boolean;
}

/**
 * Renders the live or frozen structured Agreed Story card.
 *
 * @param props - Player name, structured `AgreedStoryData`, live/frozen flags, and placement flags.
 * @returns Agreed Story HUD card JSX.
 */
export function AgreedStoryCard({
  playerName,
  agreedStory,
  isLiveUpdating,
  isExtracting,
  isFrozen,
  compact = false,
  topLeftOverlay = false,
}: AgreedStoryCardProps) {
  logCall('AgreedStoryCard.render', { isFrozen, isExtracting, compact, topLeftOverlay });

  return (
    <aside
      className={`agreed-story-hud live-card ${compact ? 'compact' : ''} ${
        topLeftOverlay ? 'top-left-overlay' : ''
      }`.trim()}
      aria-label="Agreed Story"
    >
      <div className="agreed-story-header-row">
        <span className="agreed-story-label">AGREED STORY</span>
        {isFrozen ? (
          <span className="agreed-story-chip frozen">LOCKED</span>
        ) : isExtracting ? (
          <span className="agreed-story-chip updating">UPDATING…</span>
        ) : isLiveUpdating ? (
          <span className="agreed-story-chip live">LIVE</span>
        ) : null}
      </div>

      <div className="agreed-story-section">
        <div className="agreed-story-who">{playerName.toUpperCase()} (YOU)</div>
        <div className="agreed-story-line">
          <span>Place:</span> {agreedStory.player_alibi.place}
        </div>
        <div className="agreed-story-line">
          <span>Times:</span> {agreedStory.player_alibi.times}
        </div>
        <div className="agreed-story-line">
          <span>Witnesses:</span> {agreedStory.player_alibi.witnesses}
        </div>
      </div>

      <div className="agreed-story-section">
        <div className="agreed-story-who">LEO</div>
        <div className="agreed-story-line">
          <span>Place:</span> {agreedStory.leo_alibi.place}
        </div>
        <div className="agreed-story-line">
          <span>Times:</span> {agreedStory.leo_alibi.times}
        </div>
        <div className="agreed-story-line">
          <span>Witnesses:</span> {agreedStory.leo_alibi.witnesses}
        </div>
      </div>

      {!compact && agreedStory.open_points.length > 0 && !isFrozen && (
        <div className="agreed-story-open">
          <div className="agreed-story-who warn">OPEN POINTS</div>
          <ul>
            {agreedStory.open_points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
