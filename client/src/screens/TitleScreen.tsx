/**
 * Split Lamp-Lit Title Screen (`client/src/screens/TitleScreen.tsx`)
 *
 * Feature:
 *   Full-screen `#06070A` split-layout entry screen continuing seamlessly from the
 *   Pull-the-Lamp intro. On natural handoff, the hanging lamp glides smoothly from
 *   centre (`50%`) to the left half (`26.5%`, `≈ x=340` at `1280px`) over 1 s while
 *   the player's overhead-lit 3D suspect fades in below it and the case-file form
 *   fades in on the right half (`≈ x=660`, `520px` wide).
 *
 * Use cases:
 *   - Showcase the player's customized 3D suspect under a single dramatic overhead lamp.
 *   - Collect the player's name (with Leo fixed as the AI partner) and launch the Hall.
 *   - Offer `CUSTOMIZE`, `How to play`, and `REPLAY INTRO` without visual clutter.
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
  /** True when transitioning straight from the Pull-the-Lamp intro (triggers 1 s lamp glide). */
  fromIntro?: boolean;
  onSaveLook: (look: PlayerLook) => void;
  onReplayIntro?: () => void;
  onStart: (suspects: SuspectsPair) => void;
}

/**
 * Renders the full-screen split lamp-lit Title Screen matching the intro theme.
 *
 * @param props - Suspect names, custom look/spec, intro-handoff flag, and callbacks.
 * @returns Full-viewport split Title Screen JSX.
 */
export function TitleScreen({
  initialSuspects,
  playerLook,
  playerSpec,
  fromIntro = false,
  onSaveLook,
  onReplayIntro,
  onStart,
}: TitleScreenProps) {
  const [playerName, setPlayerName] = useState(initialSuspects.suspect1);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [glideSettled, setGlideSettled] = useState(!fromIntro);

  logCall('TitleScreen.render', {
    playerName,
    fromIntro,
    glideSettled,
    creatorOpen,
    howToPlayOpen,
    apiKeyConfigured: health?.apiKeyConfigured,
  });

  // Trigger the 1 s ease-in-out lamp glide & fade-in right after first paint when coming from the intro.
  useEffect(() => {
    if (!fromIntro) {
      setGlideSettled(true);
      return;
    }
    setGlideSettled(false);
    const id = window.setTimeout(() => {
      setGlideSettled(true);
    }, 24);
    return () => window.clearTimeout(id);
  }, [fromIntro]);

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
    <main
      className={`screen-frame title-screen-noir ${
        fromIntro ? 'is-from-intro' : ''
      } ${glideSettled ? 'is-settled' : 'is-handoff-start'}`.trim()}
    >
      {/* Soft dark floor gradient ONLY — no hard line cutting across text or buttons */}
      <div className="title-floor-gradient" aria-hidden="true" />

      {/* Hanging dome lamp: starts at 50% on intro handoff and glides left over 1 s */}
      <div
        className="title-lamp-rig"
        style={{
          transitionDuration: `${CONFIG.INTRO.HANDOFF_GLIDE_MS}ms`,
        }}
        aria-hidden="true"
      >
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
          REPLAY INTRO
        </button>
      )}

      {/* LEFT HALF: 3D suspect standing directly under the lamp + CSS soft amber floor pool + inline look summary & CUSTOMIZE */}
      <div className="title-left-stage">
        <div className="title-spotlight-stage">
          <div className="title-character-floor-pool" aria-hidden="true" />
          {!creatorOpen && (
            <CharacterCreatorPreview
              spec={playerSpec}
              interactive={true}
              variant="spotlight"
              className="title-spotlight-canvas"
            />
          )}
        </div>
        <div className="title-character-footer">
          <span className="title-character-summary-noir">{playerSpec.outfitSummary}</span>
          <button
            type="button"
            className="title-customize-pill"
            onClick={() => {
              logCall('TitleScreen.openCharacterCreator', {});
              setCreatorOpen(true);
            }}
          >
            CUSTOMIZE
          </button>
        </div>
      </div>

      {/* RIGHT HALF: Left-aligned case file header, single name field, Start & How to play */}
      <section className="title-right-column">
        <p className="title-case-eyebrow">
          PRÉFECTURE DE POLICE · PARIS · CASE FILE {CONFIG.CASE_FILE.id}
        </p>
        <h1 className="title-noir-heading-split">
          YOU&apos;RE THE
          <br />
          SUSPECT
        </h1>
        <p className="title-noir-tagline-split">
          The Mona Lisa was switched tonight. You did it.
          <br />
          Now convince the Inspector you didn&apos;t.
        </p>

        <form className="title-form-split" onSubmit={handleSubmit}>
          <div className="field-group title-name-group">
            <label htmlFor="suspect-1-input" className="field-label title-name-label">
              YOUR NAME FOR THE RECORD
            </label>
            <input
              id="suspect-1-input"
              type="text"
              className="text-input title-name-input-split"
              maxLength={24}
              placeholder={CONFIG.DEFAULTS.SUSPECT_1_PLACEHOLDER}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              required
            />
          </div>

          <div className="title-cta-row">
            <button
              type="submit"
              className="btn-primary title-start-btn-split"
              disabled={!canStart}
            >
              START INTERROGATION
            </button>
            <button
              type="button"
              className="title-how-link-split"
              onClick={() => {
                logCall('TitleScreen.openHowToPlay', {});
                setHowToPlayOpen(true);
              }}
            >
              How to play
            </button>
          </div>
        </form>
      </section>

      {/* Tiny grey bottom corner utility lines */}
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
