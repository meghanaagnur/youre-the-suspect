/**
 * Noir Character Creator Modal (`client/src/characters/CharacterCreatorModal.tsx`)
 *
 * Feature:
 *   Full-featured blocky character creator opened via the Title Screen `CUSTOMIZE`
 *   button. Displays a large drag-to-spin 3D character preview on the left and
 *   noir-styled option panels on the right:
 *   - Skin tone: 8 swatches
 *   - Hair: 6 styles (`short`, `buzz`, `curly`, `long`, `ponytail`, `bald`) + 8 colours
 *   - Top: 6 styles (`t-shirt`, `shirt`, `jacket`, `hoodie`, `long coat`, `waiter vest`) + colour picker
 *   - Bottom: 3 styles (`trousers`, `jeans`, `skirt`) + colour picker
 *   - Accessory: `none`, `glasses`, `cap`, `scarf`, `earrings`, `bag`
 *   - Actions: `RANDOMIZE`, `RESET`, `DONE`
 *
 * Use cases:
 *   - Customize the suspect's appearance before entering the 3D station.
 *   - Persist the finalized look to `localStorage` on `DONE`.
 */

import { useEffect, useMemo, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import { CharacterCreatorPreview } from './CharacterCreatorPreview.js';
import type { PlayerLook } from './characterTypes.js';
import {
  createDefaultPlayerLook,
  createRandomPlayerLook,
  describePlayerLook,
  playerLookToSpec,
} from './playerLook.js';

interface CharacterCreatorModalProps {
  /** Currently active look when opening the creator. */
  initialLook: PlayerLook;
  /** Called with the finalized look when the player presses `DONE`. */
  onDone: (look: PlayerLook) => void;
  /** Called if the player cancels via `Esc` or backdrop click. */
  onCancel: () => void;
}

/**
 * Renders the split-pane noir Character Creator overlay.
 *
 * @param props - Initial `PlayerLook`, `onDone` commit handler, and `onCancel` handler.
 * @returns Character Creator modal JSX.
 */
export function CharacterCreatorModal({
  initialLook,
  onDone,
  onCancel,
}: CharacterCreatorModalProps) {
  const [draft, setDraft] = useState<PlayerLook>(() => ({ ...initialLook }));

  logCall('CharacterCreatorModal.render', {
    hairStyle: draft.hairStyle,
    topStyle: draft.topStyle,
    bottomStyle: draft.bottomStyle,
    accessory: draft.accessory,
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const previewSpec = useMemo(() => playerLookToSpec(draft), [draft]);
  const summaryText = useMemo(() => describePlayerLook(draft), [draft]);

  const updateDraft = <K extends keyof PlayerLook>(key: K, value: PlayerLook[K]): void => {
    logCall('CharacterCreatorModal.updateDraft', { key, value });
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleRandomize = (): void => {
    const randomLook = createRandomPlayerLook();
    logCall('CharacterCreatorModal.handleRandomize', {
      hairStyle: randomLook.hairStyle,
      topStyle: randomLook.topStyle,
      bottomStyle: randomLook.bottomStyle,
      accessory: randomLook.accessory,
    });
    setDraft(randomLook);
  };

  const handleReset = (): void => {
    const resetLook = createDefaultPlayerLook();
    logCall('CharacterCreatorModal.handleReset', {});
    setDraft(resetLook);
  };

  const handleDone = (): void => {
    logCall('CharacterCreatorModal.handleDone', {
      hairStyle: draft.hairStyle,
      topStyle: draft.topStyle,
      bottomStyle: draft.bottomStyle,
      accessory: draft.accessory,
    });
    onDone(draft);
  };

  const {
    SKIN_SWATCHES,
    HAIR_STYLES,
    HAIR_COLORS,
    TOP_STYLES,
    TOP_QUICK_COLORS,
    BOTTOM_STYLES,
    BOTTOM_QUICK_COLORS,
    ACCESSORIES,
  } = CONFIG.CHARACTER_CREATOR;

  return (
    <div
      className="creator-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="creator-modal-title"
    >
      <div className="creator-modal">
        <header className="creator-header">
          <div>
            <div className="creator-kicker">PRÉFECTURE DE POLICE · SUSPECT DOSSIER</div>
            <h2 id="creator-modal-title" className="creator-title">
              CUSTOMIZE SUSPECT
            </h2>
          </div>
          <button
            type="button"
            className="creator-close-btn"
            onClick={onCancel}
            aria-label="Close character creator"
          >
            ✕
          </button>
        </header>

        <div className="creator-body">
          {/* LEFT: Large interactive rotating 3D preview */}
          <div className="creator-preview-pane">
            <CharacterCreatorPreview spec={previewSpec} interactive className="creator-preview-large" />
            <div className="creator-preview-caption">
              <span className="creator-drag-hint">↔ DRAG TO SPIN</span>
              <span className="creator-outfit-summary">{summaryText}</span>
            </div>
          </div>

          {/* RIGHT: Noir option panels */}
          <div className="creator-options-pane">
            {/* 1. Skin Tone (8 swatches) */}
            <section className="creator-panel" aria-label="Skin tone">
              <h3 className="creator-panel-heading">SKIN TONE</h3>
              <div className="creator-swatch-grid">
                {SKIN_SWATCHES.map((swatch) => {
                  const active = draft.skinColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      className={`creator-swatch-btn ${active ? 'active' : ''}`}
                      style={{ backgroundColor: swatch.hex }}
                      title={swatch.label}
                      aria-label={`Skin tone: ${swatch.label}`}
                      aria-pressed={active}
                      onClick={() => updateDraft('skinColor', swatch.hex)}
                    />
                  );
                })}
              </div>
            </section>

            {/* 2. Hair (6 styles + 8 colours) */}
            <section className="creator-panel" aria-label="Hair">
              <h3 className="creator-panel-heading">HAIR</h3>
              <div className="creator-pill-grid">
                {HAIR_STYLES.map((style) => {
                  const active = draft.hairStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      className={`creator-pill-btn ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      onClick={() => updateDraft('hairStyle', style.id)}
                    >
                      {style.label}
                    </button>
                  );
                })}
              </div>
              <div
                className={`creator-swatch-grid creator-sub-row ${
                  draft.hairStyle === 'bald' ? 'is-muted' : ''
                }`}
              >
                {HAIR_COLORS.map((swatch) => {
                  const active = draft.hairColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      className={`creator-swatch-btn ${active ? 'active' : ''}`}
                      style={{ backgroundColor: swatch.hex }}
                      title={swatch.label}
                      aria-label={`Hair colour: ${swatch.label}`}
                      aria-pressed={active}
                      onClick={() => updateDraft('hairColor', swatch.hex)}
                    />
                  );
                })}
              </div>
            </section>

            {/* 3. Top (6 styles + colour picker) */}
            <section className="creator-panel" aria-label="Top garment">
              <h3 className="creator-panel-heading">TOP</h3>
              <div className="creator-pill-grid">
                {TOP_STYLES.map((style) => {
                  const active = draft.topStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      className={`creator-pill-btn ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      onClick={() => updateDraft('topStyle', style.id)}
                    >
                      {style.label}
                    </button>
                  );
                })}
              </div>
              <div className="creator-color-row creator-sub-row">
                <div className="creator-quick-swatches">
                  {TOP_QUICK_COLORS.map((hex) => {
                    const active = draft.topColor.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        className={`creator-swatch-btn creator-swatch-sm ${active ? 'active' : ''}`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Top colour ${hex}`}
                        aria-pressed={active}
                        onClick={() => updateDraft('topColor', hex)}
                      />
                    );
                  })}
                </div>
                <label className="creator-color-picker-wrap">
                  <span className="creator-color-label">COLOUR</span>
                  <input
                    type="color"
                    className="creator-color-input"
                    value={draft.topColor}
                    aria-label="Custom top colour picker"
                    onChange={(e) => updateDraft('topColor', e.target.value)}
                  />
                  <span className="creator-color-hex">{draft.topColor.toUpperCase()}</span>
                </label>
              </div>
            </section>

            {/* 4. Bottom (3 styles + colour picker) */}
            <section className="creator-panel" aria-label="Bottom garment">
              <h3 className="creator-panel-heading">BOTTOM</h3>
              <div className="creator-pill-grid creator-pill-grid-3">
                {BOTTOM_STYLES.map((style) => {
                  const active = draft.bottomStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      className={`creator-pill-btn ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      onClick={() => updateDraft('bottomStyle', style.id)}
                    >
                      {style.label}
                    </button>
                  );
                })}
              </div>
              <div className="creator-color-row creator-sub-row">
                <div className="creator-quick-swatches">
                  {BOTTOM_QUICK_COLORS.map((hex) => {
                    const active = draft.bottomColor.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        className={`creator-swatch-btn creator-swatch-sm ${active ? 'active' : ''}`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Bottom colour ${hex}`}
                        aria-pressed={active}
                        onClick={() => updateDraft('bottomColor', hex)}
                      />
                    );
                  })}
                </div>
                <label className="creator-color-picker-wrap">
                  <span className="creator-color-label">COLOUR</span>
                  <input
                    type="color"
                    className="creator-color-input"
                    value={draft.bottomColor}
                    aria-label="Custom bottom colour picker"
                    onChange={(e) => updateDraft('bottomColor', e.target.value)}
                  />
                  <span className="creator-color-hex">{draft.bottomColor.toUpperCase()}</span>
                </label>
              </div>
            </section>

            {/* 5. Accessory (6 options) */}
            <section className="creator-panel" aria-label="Accessory">
              <h3 className="creator-panel-heading">ACCESSORY</h3>
              <div className="creator-pill-grid">
                {ACCESSORIES.map((acc) => {
                  const active = draft.accessory === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      className={`creator-pill-btn ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      onClick={() => updateDraft('accessory', acc.id)}
                    >
                      {acc.label}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        <footer className="creator-footer">
          <div className="creator-footer-left">
            <button type="button" className="creator-btn-secondary" onClick={handleRandomize}>
              RANDOMIZE
            </button>
            <button type="button" className="creator-btn-secondary" onClick={handleReset}>
              RESET
            </button>
          </div>
          <button type="button" className="creator-btn-done" onClick={handleDone}>
            DONE
          </button>
        </footer>
      </div>
    </div>
  );
}
