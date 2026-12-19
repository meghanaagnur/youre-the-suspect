/**
 * Title Screen (`client/src/screens/TitleScreen.tsx`)
 *
 * Feature:
 *   Entry screen displaying "YOU'RE THE SUSPECT", two suspect name inputs,
 *   the Start button, and a live server/API-key readiness badge.
 *
 * Use cases:
 *   - Collect both player names before starting the interrogation.
 *   - Alert the user upfront if the Express backend or `GEMINI_API_KEY` is missing.
 */

import { useEffect, useState, type FormEvent } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type { HealthResponse, MugshotConsent, SuspectsPair } from '../../../shared/types.js';
import { PresetPicker } from '../characters/PresetPicker.js';
import type { PlayerPresetId } from '../characters/characterTypes.js';
import { MugshotConsentCard } from '../mugshot/MugshotConsentCard.js';
import { fetchHealth } from '../services/backendApi.js';
import { logCall, logError } from '../utils/logger.js';

interface TitleScreenProps {
  initialSuspects: SuspectsPair;
  selectedPreset: PlayerPresetId;
  mugshotConsent: MugshotConsent;
  onSelectPreset: (id: PlayerPresetId) => void;
  onSelectMugshotConsent: (choice: 'yes' | 'no') => void;
  onStart: (suspects: SuspectsPair) => void;
}

/**
 * Renders the noir title screen with suspect name inputs, 3D character preset picker,
 * optional mugshot camera consent card, and Start action.
 *
 * @param props - Initial suspect names, selected preset, consent state, and callbacks.
 * @returns Title screen JSX.
 */
export function TitleScreen({
  initialSuspects,
  selectedPreset,
  mugshotConsent,
  onSelectPreset,
  onSelectMugshotConsent,
  onStart,
}: TitleScreenProps) {
  const [suspect1, setSuspect1] = useState(initialSuspects.suspect1);
  const [suspect2, setSuspect2] = useState(initialSuspects.suspect2);
  const [hasPickedPreset, setHasPickedPreset] = useState(mugshotConsent !== 'unset');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const handlePresetChoose = (id: PlayerPresetId): void => {
    onSelectPreset(id);
    setHasPickedPreset(true);
  };

  logCall('TitleScreen.render', { suspect1, suspect2, apiKeyConfigured: health?.apiKeyConfigured });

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
          setHealthError('Backend server unreachable (expected on port 3001).');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const canStart = suspect1.trim().length > 0 && suspect2.trim().length > 0;

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    if (!canStart) {
      return;
    }
    const pair: SuspectsPair = {
      suspect1: suspect1.trim(),
      suspect2: suspect2.trim(),
    };
    logCall('TitleScreen.handleSubmit', { ...pair });
    onStart(pair);
  };

  return (
    <main className="screen-frame title-screen">
      <div className="title-lamp-beam" aria-hidden="true" />
      <section className="title-card title-card-wide">
        <div className="case-stamp">PUNE POLICE · CASE FILE {CONFIG.CASE_FILE.id}</div>
        <h1 className="title-main">YOU&apos;RE THE SUSPECT</h1>
        <p className="title-subtitle">
          A noir voice interrogation game. Two suspects, one laptop, one sharp-tongued
          Inspector watching every word.
        </p>

        <PresetPicker selectedId={selectedPreset} onSelect={handlePresetChoose} />

        {(hasPickedPreset || mugshotConsent !== 'unset') && (
          <MugshotConsentCard
            consent={mugshotConsent}
            onChoose={onSelectMugshotConsent}
          />
        )}

        <form className="suspect-form" onSubmit={handleSubmit}>
          <div className="input-row">
            <div className="field-group">
              <label htmlFor="suspect-1-input" className="field-label">
                Suspect 1 (Spacebar)
              </label>
              <input
                id="suspect-1-input"
                type="text"
                className="text-input"
                maxLength={24}
                placeholder={CONFIG.DEFAULTS.SUSPECT_1_PLACEHOLDER}
                value={suspect1}
                onChange={(e) => setSuspect1(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="suspect-2-input" className="field-label">
                Suspect 2 (Enter)
              </label>
              <input
                id="suspect-2-input"
                type="text"
                className="text-input"
                maxLength={24}
                placeholder={CONFIG.DEFAULTS.SUSPECT_2_PLACEHOLDER}
                value={suspect2}
                onChange={(e) => setSuspect2(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="title-actions">
            <button type="submit" className="btn-primary" disabled={!canStart}>
              Start Interrogation
            </button>
          </div>
        </form>

        <div className="status-pill" role="status">
          <span
            className={`status-dot ${
              healthError
                ? 'error'
                : health?.apiKeyConfigured
                  ? 'ok'
                  : 'warn'
            }`}
          />
          <span>
            {healthError
              ? healthError
              : !health
                ? 'Checking interrogation desk...'
                : health.apiKeyConfigured
                  ? `Ready · Inspector: ${health.models.inspector} · Analyst: ${health.models.analyst}`
                  : 'Server online · Add GEMINI_API_KEY in server/.env for live voice'}
          </span>
        </div>

        <p className="title-hint">
          Headphones recommended to prevent speaker echo during live voice questioning.
        </p>
      </section>
    </main>
  );
}
