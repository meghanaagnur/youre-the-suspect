/**
 * Inspector's Paper Notebook (`client/src/components/InspectorNotebook.tsx`)
 *
 * Feature:
 *   Displays a narrow aged-paper interrogation card (~300 px) anchored on the left
 *   that starts compact (showing only its title when empty) and grows smoothly as
 *   lines are recorded. Uses typewriter text and sketchy red-pen oval circles around
 *   contradictions caught by the Analyst.
 *
 * Use cases:
 *   - Provide an authentic noir case-notes record without covering the 3D scene.
 *   - Highlight contradictions unmistakably with red-pen ink and shake/flash feedback.
 */

import { useEffect, useRef } from 'react';
import type { TranscriptEntry } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface InspectorNotebookProps {
  entries: TranscriptEntry[];
  contradictionFlashId: string | null;
}

/**
 * Determines the CSS style class for each notebook entry based on kind and speaker.
 *
 * @param entry - Transcript entry to classify.
 * @returns CSS modifier class string.
 */
function getEntryClass(entry: TranscriptEntry): string {
  if (entry.kind === 'contradiction') return 'contradiction';
  if (entry.kind === 'evidence') return 'evidence';
  if (entry.kind === 'followup') return 'evidence';
  if (entry.kind === 'system') return 'system';
  return entry.speaker === 'INSPECTOR' ? 'inspector' : 'suspect';
}

/**
 * Strips raw markdown emphasis markers (`*text*`, `**text**`) from transcripts.
 *
 * @param text - Raw transcript or Analyst text.
 * @returns Cleaned plain display string.
 */
function stripMarkdownStars(text: string): string {
  return text.replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Condenses an Analyst contradiction entry into a crisp one-line red-pen note
 * (e.g., `"Contradiction: terrace vs keycard 21:41"`).
 *
 * @param rawText - Full contradiction log entry string.
 * @returns Short single-line summary for the compact bottom-right notebook.
 */
function formatShortNotebookText(entry: TranscriptEntry): string {
  const cleaned = stripMarkdownStars(entry.text);
  if (entry.kind === 'contradiction') {
    const match = cleaned.match(/CONTRADICTION:\s*"([^"]+)"\s*vs\s*"([^"]+)"/i);
    if (match) {
      const left = match[1].trim().split(/\s+/).slice(0, 4).join(' ');
      const right = match[2].trim().split(/\s+/).slice(0, 4).join(' ');
      return `${left} vs ${right}`;
    }
    return cleaned.replace(/^CONTRADICTION:\s*/i, '').slice(0, 62);
  }
  return cleaned;
}

/**
 * Renders the compact aged-paper notebook docked bottom-right (left of the suspicion meter).
 * Shows the last 4 entries immediately (older entries scroll inside) and max 2 lines each.
 * When empty, renders only its title header.
 *
 * @param props - Chronological notebook entries and active contradiction flash ID.
 * @returns Paper notebook JSX.
 */
export function InspectorNotebook({
  entries,
  contradictionFlashId,
}: InspectorNotebookProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  logCall('InspectorNotebook.render', {
    entryCount: entries.length,
    flashing: Boolean(contradictionFlashId),
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries]);

  const isEmpty = entries.length === 0;

  return (
    <aside
      className={`notebook-panel paper-notebook docked-br ${isEmpty ? 'is-empty' : ''} ${
        contradictionFlashId ? 'flash-contradiction' : ''
      }`}
      aria-label="Inspector's Notebook"
    >
      <div className="notebook-header">
        <span className="notebook-title">Inspector&apos;s Notebook</span>
        {!isEmpty && (
          <span className="notebook-count">
            {entries.length > 4 ? `last 4 / ${entries.length}` : entries.length}
          </span>
        )}
      </div>

      {!isEmpty && (
        <div className="notebook-scroll" ref={scrollRef}>
          {entries.map((entry) => {
            const cls = getEntryClass(entry);
            const isContradiction = entry.kind === 'contradiction';
            const displayText = formatShortNotebookText(entry);
            return (
              <div key={entry.id} className={`notebook-entry ${cls}`}>
                {isContradiction ? (
                  <span className="entry-oneline-flag">
                    Contradiction: {displayText}
                  </span>
                ) : (
                  <>
                    <span className="entry-speaker">{entry.speaker}:</span>
                    <span className="entry-text clamped-2">{displayText}</span>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
