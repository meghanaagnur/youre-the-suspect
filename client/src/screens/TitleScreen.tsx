/**
 * Lamp-Lit Title Screen (`client/src/screens/TitleScreen.tsx`)
 *
 * Feature:
 *   Full-screen `#06070A` police-noir entry screen continuing seamlessly from the
 *   Pull-the-Lamp intro. Keeps the exact same hanging dome lamp and amber cone at
 *   top centre, frames the player's rotating 3D suspect in a floor pool on the left,
 *   collects the player's name on the right (with Leo fixed as the AI partner), and
 *   offers `"CUSTOMIZE"`, `"How to play"`, and `"Replay intro"` controls.
 *
 * Use cases:
 *   - Seamless visual cut straight from the Pull-the-Lamp intro into gameplay setup.
 *   - Customize skin, hair, outfit, and accessories before stepping into the Hall.
 *   - Alert the player discreetly in the bottom-right corner if the backend/API key is missing.
 */

import { useEffect, useState, type FormEvent } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { HealthResponse, SuspectsPair } from '../../../shared/types.js';
import { CharacterCreatorModal } from '../characters/CharacterCreatorModal.js';
import { CharacterCreatorPreview } from '../characters/CharacterCreatorPreview.js';
import type { CharacterSpec, PlayerLook } from '../characters/characterTypes.js';
import { fetchHealth } from '../services/backendApi.js';
import { logCall, logError } from '../utils/logger.js';

interface TitleScreenProps {
  initialSuspects: SuspectsPair;
  playerLook: PlayerLook;
  playerSpec: CharacterSpec;
  onSaveLook: (look: PlayerLook) => void;
  onReplayIntro?: () => void;
  onStart: (suspects: SuspectsPair) => void;
}

/**
 * Renders the full-screen lamp-lit noir Title Screen matching the Pull-the-Lamp intro.
 *
 * @param props - Initial suspect names, current custom look/spec, and navigation callbacks.
 * @returns Full-viewport title screen JSX.
 */
export function TitleScreen({
  initialSuspects,
  playerLook,
  playerSpec,
  onSaveLook,
  onReplayIntro,
  onStart,
}: TitleScreenProps) {
  const [playerName, setPlayerName] = useState(initialSuspects.suspect1);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  logCall('TitleScreen.render', {
    playerName,
    creatorOpen,
    howToPlayOpen,
    apiKeyConfigured: health?.apiKeyConfigured,
  });

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((res) => {
        if (active) {
          setHealth(res);
          setHealthError(null);
        }
      })
      .catch((error) => {
        if (active) {
          logError('Health check failed on TitleScreen', error);
          setHealthError('Backend unreachable (port 3001)');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!howToPlayOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHowToPlayOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [howToPlayOpen]);

  const canStart = playerName.trim().length > 0;

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    if (!canStart) {
      return;
    }
    const pair: SuspectsPair = {
      suspect1: playerName.trim(),
      suspect2: CONFIG.DEFAULTS.SUSPECT_2_PLACEHOLDER,
    };
    logCall('TitleScreen.handleSubmit', { ...pair });
    onStart(pair);
  };

  const statusText = healthError
    ? healthError
    : !health
      ? 'Checking server...'
      : health.apiKeyConfigured
        ? `Ready · Inspector: ${health.models.inspector} · Analyst: ${health.models.analyst}`
        : 'Server online · Add GEMINI_API_KEY in server/.env';

  return (
    <main className="screen-frame title-screen-noir">
      {/* Dark floor horizon band matching the Pull-the-Lamp intro */}
      <div className="title-floor" aria-hidden="true">
        <div className="title-floor-pool" />
      </div>

      {/* Exact same hanging dome lamp rig as PullLampIntro for a seamless cut */}
      <div className="title-lamp-rig" aria-hidden="true">
        <div className="title-wire" />
        <div className="title-lamp-shade-wrap">
          <svg className="title-lamp-svg" viewBox="0 0 180 76" width="180" height="76">
            <rect x="81" y="0" width="18" height="10" rx="3" fill="#232833" />
            <path d="M16 58 C18 24, 52 8, 90 8 C128 8, 162 24, 164 58 Z" fill="#1d222c" />
            <path
              d="M16 58 C18 24, 52 8, 90 8 C128 8, 162 24, 164 58 Z"
              fill="url(#titleShadeWarm)"
              opacity="0.9"
            />
            <rect x="14" y="54" width="152" height="5" rx="2.5" fill="#12151c" />
            <rect x="56" y="56" width="68" height="11" rx="5.5" fill="#F2B33D" />
            <defs>
              <linearGradient id="titleShadeWarm" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#262830" stopOpacity="0.45" />
                <stop offset="68%" stopColor="#52432b" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#8e6c31" stopOpacity="0.85" />
              </linearGradient>
            </defs>
          </svg>
          <div className="title-bulb-glow" />
        </div>
        <div className="title-light-cone" />
      </div>

      {/* Top-right Replay Intro button */}
      {onReplayIntro && (
        <button
          type="button"
          className="title-replay-intro-btn"
          onClick={() => {
            logCall('TitleScreen.replayIntro', {});
            onReplayIntro();
          }}
        >
          Replay intro
        </button>
      )}

      {/* Main full-screen content sitting inside the warm lamp cone */}
      <section className="title-noir-content">
        <header className="title-cone-header">
          <p className="title-case-eyebrow">
            PRÉFECTURE DE POLICE · PARIS · CASE FILE {CONFIG.CASE_FILE.id}
          </p>
          <h1 className="title-noir-heading">YOU&apos;RE THE SUSPECT</h1>
          <p className="title-noir-tagline">
            The Mona Lisa was switched tonight. You did it. Now convince the Inspector you
            didn&apos;t.
          </p>
        </header>

        <div className="title-columns">
          {/* Left column: 3D suspect in a floor pool of lamp light + summary + CUSTOMIZE */}
          <div className="title-character-col">
            <div className="title-spotlight-stage">
              {!creatorOpen && (
                <CharacterCreatorPreview
                  spec={playerSpec}
                  interactive={true}
                  variant="spotlight"
                  className="title-spotlight-canvas"
                />
              )}
            </div>
            <p className="title-character-summary-noir">{playerSpec.outfitSummary}</p>
            <button
              type="button"
              className="title-customize-btn title-customize-btn-noir"
              onClick={() => {
                logCall('TitleScreen.openCharacterCreator', {});
                setCreatorOpen(true);
              }}
            >
              CUSTOMIZE
            </button>
          </div>

          {/* Right column: single player name field + Start + How to play */}
          <form className="title-form-col" onSubmit={handleSubmit}>
            <div className="field-group title-name-group">
              <label htmlFor="suspect-1-input" className="field-label title-name-label">
                YOUR NAME FOR THE RECORD
              </label>
              <input
                id="suspect-1-input"
                type="text"
                className="text-input title-name-input"
                maxLength={24}
                placeholder={CONFIG.DEFAULTS.SUSPECT_1_PLACEHOLDER}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn-primary title-start-btn"
              disabled={!canStart}
            >
              START INTERROGATION
            </button>

            <button
              type="button"
              className="title-how-link"
              onClick={() => {
                logCall('TitleScreen.openHowToPlay', {});
                setHowToPlayOpen(true);
              }}
            >
              How to play
            </button>
          </form>
        </div>
      </section>

      {/* Tiny corner footer lines */}
      <p className="title-corner-left">Headphones recommended</p>
      <p className="title-corner-right" role="status">
        <span
          className={`status-dot title-corner-dot ${
            healthError
              ? 'error'
              : health?.apiKeyConfigured
                ? 'ok'
                : 'warn'
          }`}
        />
        <span>{statusText}</span>
      </p>

      {howToPlayOpen && (
        <div
          className="title-how-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="how-to-play-title"
          onClick={() => setHowToPlayOpen(false)}
        >
          <div className="title-how-modal" onClick={(e) => e.stopPropagation()}>
            <p className="title-case-eyebrow">CASE FILE {CONFIG.CASE_FILE.id} · BRIEFING</p>
            <h2 id="how-to-play-title" className="title-how-heading">
              HOW TO PLAY
            </h2>
            <ol className="title-how-list">
              <li>
                <strong>Coordinate your alibi</strong> with Leo on the Hall bench by voice (or quick
                choices). Keep your stories separate — never vouch for each other.
              </li>
              <li>
                <strong>Watch &amp; listen</strong> through the glass as Inspector Moreau questions
                Leo first. Press <strong>E</strong> at the glass during the key question to stop him
                from vouching.
              </li>
              <li>
                <strong>Step inside</strong> when your turn opens, hold <strong>SPACE</strong> to
                answer Inspector Moreau aloud, and check the museum floor plan (<strong>M</strong>).
              </li>
              <li>
                <strong>Stay below 70 suspicion</strong> after five rounds to walk free — hit 70 or
                higher and you&apos;re booked.
              </li>
            </ol>
            <button
              type="button"
              className="btn-secondary title-how-close"
              onClick={() => setHowToPlayOpen(false)}
            >
              GOT IT [ESC]
            </button>
          </div>
        </div>
      )}

      {creatorOpen && (
        <CharacterCreatorModal
          initialLook={playerLook}
          onDone={(nextLook) => {
            onSaveLook(nextLook);
            setCreatorOpen(false);
          }}
          onCancel={() => setCreatorOpen(false)}
        />
      )}
    </main>
  );
}
