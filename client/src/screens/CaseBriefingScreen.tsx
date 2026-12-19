/**
 * Case Briefing Screen (`client/src/screens/CaseBriefingScreen.tsx`)
 *
 * Feature:
 *   Shows the Kasba Peth Ganpati pandal silver modak case file, a 60-second
 *   countdown for both suspects to agree on their alibi, and a Skip button.
 *
 * Use cases:
 *   - Give two players sharing a laptop time to coordinate their story privately.
 *   - Automatically advance to the Interrogation screen when the timer hits 0 or Skip is clicked.
 */

import { useEffect, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { SuspectsPair } from '../../../shared/types.js';
import { formatAgreedStory, STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';

interface CaseBriefingScreenProps {
  suspects: SuspectsPair;
  onContinue: () => void;
}

/**
 * Renders the Case Briefing dossier screen with 60-second countdown and Skip control.
 *
 * @param props - Pair of suspect names and continuation callback.
 * @returns Case briefing screen JSX.
 */
export function CaseBriefingScreen({ suspects, onContinue }: CaseBriefingScreenProps) {
  const [secondsLeft, setSecondsLeft] = useState<number>(
    CONFIG.GAME_RULES.BRIEFING_DURATION_SECONDS
  );

  logCall('CaseBriefingScreen.render', { secondsLeft });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          onContinue();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [onContinue]);

  const urgent = secondsLeft <= 10;

  return (
    <main className="screen-frame briefing-screen">
      <section className="dossier-card" aria-labelledby="briefing-heading">
        <div className="dossier-header">
          <div>
            <div className="case-stamp">CONFIDENTIAL BRIEFING · {CONFIG.CASE_FILE.id}</div>
            <h1 id="briefing-heading" className="dossier-title">
              {CONFIG.CASE_FILE.title}
            </h1>
            <p className="dossier-meta">
              {CONFIG.CASE_FILE.location} · {CONFIG.CASE_FILE.timeWindow}
            </p>
          </div>
        </div>

        <p className="briefing-body">{CONFIG.CASE_FILE.summary}</p>

        <div className="briefing-instruction">
          You have 60 seconds to agree on your story. Then the Inspector will question you.
        </div>

        <div
          className="briefing-instruction"
          style={{
            marginTop: '0.9rem',
            background: 'rgba(18, 20, 26, 0.78)',
            borderColor: 'rgba(242, 239, 230, 0.22)',
            color: '#F2EFE6',
          }}
        >
          <div
            style={{
              fontSize: '0.74rem',
              letterSpacing: '0.14em',
              color: '#F2B33D',
              marginBottom: '0.35rem',
            }}
          >
            {STORY_CASE.agreedStoryTitle}
          </div>
          {formatAgreedStory('9:00', false)}
        </div>

        <div className="briefing-players">
          <div className="player-tag">
            <span>SUSPECT 1:</span>
            {suspects.suspect1} (Hold SPACE)
          </div>
          <div className="player-tag">
            <span>SUSPECT 2:</span>
            {suspects.suspect2} (Hold ENTER)
          </div>
        </div>

        <div className="briefing-footer">
          <div className="countdown-block">
            <span className={`countdown-digits ${urgent ? 'urgent' : ''}`}>
              {String(secondsLeft).padStart(2, '0')}s
            </span>
            <span className="countdown-label">Until interrogation begins</span>
          </div>

          <button type="button" className="btn-primary" onClick={onContinue}>
            Skip to Interrogation
          </button>
        </div>
      </section>
    </main>
  );
}
