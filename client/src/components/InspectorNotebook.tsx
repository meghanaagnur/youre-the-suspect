/**
 * Inspector's Notebook Component (`client/src/components/InspectorNotebook.tsx`)
 *
 * Feature:
 *   Displays the left-side typewriter interrogation notebook recording live
 *   transcript lines ("INSPECTOR: ...", "MEGHANA: ..."), revealed evidence notes,
 *   system penalties, and red contradiction alerts with shake/flash animation.
 *
 * Use cases:
 *   - Give players an immediate live record of everything said by both suspects.
 *   - Highlight contradictions caught by the Gemini 4 Neon Analyst in red.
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
 * Renders the auto-scrolling typewriter notebook of the interrogation.
 *
 * @param props - Chronological notebook entries and active contradiction flash ID.
 * @returns Inspector's notebook panel JSX.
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

  return (
    <aside
      className={`notebook-panel ${contradictionFlashId ? 'flash-contradiction' : ''}`}
      aria-label="Inspector's Notebook"
    >
      <div className="notebook-header">
        <span className="notebook-title">Inspector&apos;s Notebook</span>
        <span className="notebook-count">{entries.length} lines</span>
      </div>

      <div className="notebook-scroll" ref={scrollRef}>
        {entries.length === 0 ? (
          <p className="notebook-empty">
            Waiting for Inspector Deshmukh to open the file...
            <br />
            Every word you speak will be logged here.
          </p>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className={`notebook-entry ${getEntryClass(entry)}`}>
              <span className="entry-speaker">{entry.speaker}:</span>
              <span>{entry.text}</span>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
