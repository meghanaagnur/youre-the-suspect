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

import { useEffect, useMemo, useRef, useState } from 'react';
import type { TranscriptEntry } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

interface InspectorNotebookProps {
  entries: TranscriptEntry[];
  contradictionFlashId: string | null;
}

/** Normalizes text for consecutive duplicate detection. */
function normalizeText(text: string): string {
  return text.replace(/\*+/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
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
 * Returns true when an entry is an Analyst/penalty flag that should render as a
 * crisp one-line red-pen note instead of a multi-line paragraph.
 */
function isAnalystFlagEntry(entry: TranscriptEntry): boolean {
  if (entry.kind === 'contradiction' || entry.kind === 'followup') return true;
  if (entry.kind === 'system') {
    const sp = entry.speaker.toUpperCase();
    return (
      sp.includes('EVASIVE') ||
      sp.includes('TRAVEL TIME') ||
      sp.includes('VOUCHING') ||
      sp.includes('PENALTY')
    );
  }
  return false;
}

/**
 * Condenses an Analyst or penalty entry into a crisp one-line red-pen note
 * (e.g., `"Contradiction: terrace vs keycard 21:41"` or `"Evasive: dodged question (+5)"`).
 *
 * @param entry - Transcript entry to format.
 * @returns Short single-line summary for the compact bottom-right notebook.
 */
function formatShortNotebookText(entry: TranscriptEntry): string {
  const cleaned = stripMarkdownStars(entry.text);
  const sp = entry.speaker.toUpperCase();

  if (entry.kind === 'contradiction') {
    const match = cleaned.match(/CONTRADICTION:\s*"([^"]+)"\s*vs\s*"([^"]+)"/i);
    if (match) {
      const left = match[1].trim().split(/\s+/).slice(0, 4).join(' ');
      const right = match[2].trim().split(/\s+/).slice(0, 4).join(' ');
      return `Contradiction: ${left} vs ${right}`;
    }
    return `Contradiction: ${cleaned.replace(/^CONTRADICTION:\s*/i, '').slice(0, 44)}`;
  }

  if (sp.includes('EVASIVE')) {
    const pts = cleaned.match(/\([+-]?\d+\s*suspicion\)/i)?.[0] ?? '(+5)';
    const compactPts = pts.replace(/\s*suspicion/i, '');
    return `Evasive: dodged question ${compactPts}`;
  }

  if (sp.includes('VOUCHING')) {
    const pts = cleaned.match(/\([+-]?\d+\s*suspicion\)/i)?.[0] ?? '(+10)';
    const compactPts = pts.replace(/\s*suspicion/i, '');
    return `Vouching: spoke for Leo ${compactPts}`;
  }

  if (sp.includes('TRAVEL TIME')) {
    return 'Travel time: tight route';
  }

  if (sp.includes('PENALTY')) {
    const pts = cleaned.match(/\([+-]?\d+\s*suspicion\)/i)?.[0] ?? '(+5)';
    const compactPts = pts.replace(/\s*suspicion/i, '');
    if (cleaned.toLowerCase().includes('hesitat')) {
      return `Penalty: hesitated ${compactPts}`;
    }
    return `Penalty: ${cleaned.slice(0, 32)}`;
  }

  return cleaned;
}

/**
 * Formats the full un-truncated text shown when hovering or clicking a notebook entry.
 */
function formatFullNotebookText(entry: TranscriptEntry): string {
  const cleaned = stripMarkdownStars(entry.text);
  if (entry.kind === 'contradiction' && entry.meta?.explanation) {
    return `${cleaned} — ${stripMarkdownStars(entry.meta.explanation)}`;
  }
  return cleaned;
}

/**
 * Renders the compact aged-paper notebook docked bottom-right (left of the suspicion meter).
 * Deduplicates consecutive identical lines, shows the last 4 entries immediately (older scroll
 * inside), clamps entries to 2 lines (flags to 1 red-pen line), and expands any entry in full
 * on hover or click (`Esc` clears pinned click).
 *
 * @param props - Chronological notebook entries and active contradiction flash ID.
 * @returns Paper notebook JSX.
 */
export function InspectorNotebook({
  entries,
  contradictionFlashId,
}: InspectorNotebookProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [hoveredEntryId, setHoveredEntryId] = useState<string | null>(null);
  const [clickedEntryId, setClickedEntryId] = useState<string | null>(null);

  // Render-level consecutive dedupe safety guard so identical Moreau lines never appear twice.
  const dedupedEntries = useMemo(() => {
    const out: TranscriptEntry[] = [];
    for (const entry of entries) {
      const prev = out[out.length - 1];
      if (
        prev &&
        prev.speaker.toUpperCase() === entry.speaker.toUpperCase() &&
        normalizeText(prev.text) === normalizeText(entry.text)
      ) {
        continue;
      }
      out.push(entry);
    }
    return out;
  }, [entries]);

  logCall('InspectorNotebook.render', {
    entryCount: dedupedEntries.length,
    flashing: Boolean(contradictionFlashId),
  });

  useEffect(() => {
    if (scrollRef.current && !clickedEntryId) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [dedupedEntries, clickedEntryId]);

  useEffect(() => {
    if (!clickedEntryId) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code === 'Escape') {
        setClickedEntryId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clickedEntryId]);

  const isEmpty = dedupedEntries.length === 0;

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
            {dedupedEntries.length > 4
              ? `last 4 / ${dedupedEntries.length}`
              : dedupedEntries.length}
          </span>
        )}
      </div>

      {!isEmpty && (
        <div className="notebook-scroll" ref={scrollRef}>
          {dedupedEntries.map((entry) => {
            const cls = getEntryClass(entry);
            const isFlag = isAnalystFlagEntry(entry);
            const isExpanded = hoveredEntryId === entry.id || clickedEntryId === entry.id;
            const shortText = formatShortNotebookText(entry);
            const fullText = formatFullNotebookText(entry);
            return (
              <div
                key={entry.id}
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                title={fullText}
                className={`notebook-entry interactive-entry ${cls} ${
                  isFlag ? 'flag-line' : ''
                } ${isExpanded ? 'is-expanded' : ''}`}
                onMouseEnter={() => setHoveredEntryId(entry.id)}
                onMouseLeave={() =>
                  setHoveredEntryId((prev) => (prev === entry.id ? null : prev))
                }
                onClick={() =>
                  setClickedEntryId((prev) => (prev === entry.id ? null : entry.id))
                }
                onKeyDown={(e) => {
                  if (e.code === 'Enter' || e.code === 'Space') {
                    e.preventDefault();
                    setClickedEntryId((prev) => (prev === entry.id ? null : entry.id));
                  }
                }}
              >
                {isFlag ? (
                  <span
                    className={`entry-oneline-flag ${isExpanded ? 'expanded' : ''}`}
                  >
                    {isExpanded ? fullText : shortText}
                  </span>
                ) : (
                  <div className={isExpanded ? 'entry-expanded-full' : 'entry-clamped-2'}>
                    <span className="entry-speaker">{entry.speaker}:</span>
                    <span className="entry-text">
                      {isExpanded ? fullText : shortText}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
