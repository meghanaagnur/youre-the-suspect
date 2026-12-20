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
 * Renders the narrow growing paper interrogation notebook on the left side of the screen.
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
      className={`notebook-panel paper-notebook ${isEmpty ? 'is-empty' : ''} ${
        contradictionFlashId ? 'flash-contradiction' : ''
      }`}
      aria-label="Inspector's Notebook"
    >
      <div className="notebook-header">
        <span className="notebook-title">Inspector&apos;s Notebook</span>
        {!isEmpty && <span className="notebook-count">{entries.length}</span>}
      </div>

      {!isEmpty && (
        <div className="notebook-scroll" ref={scrollRef}>
          {entries.map((entry) => {
            const cls = getEntryClass(entry);
            const isContradiction = entry.kind === 'contradiction';
            return (
              <div key={entry.id} className={`notebook-entry ${cls}`}>
                {isContradiction && (
                  <svg
                    className="red-pen-circle"
                    viewBox="0 0 260 96"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M14 48 C10 16, 78 6, 138 8 C206 10, 250 22, 248 50 C246 80, 188 90, 124 88 C60 86, 16 76, 14 46"
                      fill="none"
                      stroke="#E5484D"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
                <span className="entry-speaker">{entry.speaker}:</span>
                <span className="entry-text">{entry.text}</span>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
