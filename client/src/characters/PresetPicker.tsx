/**
 * Title Screen 3D Character Preset Picker (`client/src/characters/PresetPicker.tsx`)
 *
 * Feature:
 *   Displays three noir cards for the selectable player presets ("Amber dupatta",
 *   "Denim jacket", "Red kurta"), each showing a slowly rotating 3D preview of
 *   the actual blocky character model and a `"Choose"` / `"Chosen"` button.
 *
 * Use cases:
 *   - Let players pick and visually preview their avatar on the Title screen.
 *   - Persist the selected character across reloads via `localStorage`.
 */

import { Canvas } from '@react-three/fiber';
import { CONFIG } from '../../../shared/config.js';
import { logCall } from '../utils/logger.js';
import { PLAYER_PRESETS } from './cast.js';
import { CharacterFigure } from './CharacterFigure.js';
import type { CharacterSpec, PlayerPresetId } from './characterTypes.js';

interface PresetPickerProps {
  selectedId: PlayerPresetId;
  onSelect: (id: PlayerPresetId) => void;
}

/**
 * Renders one individual rotating 3D character preview card.
 *
 * @param props - Preset character spec, selection flag, and click handler.
 * @returns Preset card JSX.
 */
function PresetCard({
  spec,
  selected,
  onSelect,
}: {
  spec: CharacterSpec;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <div
      className={`preset-card ${selected ? 'selected' : ''}`}
      data-preset-id={spec.id}
    >
      <div className="preset-preview-canvas">
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.28, 3.35], fov: 36, near: 0.1, far: 20 }}
          gl={{ antialias: true, alpha: true }}
        >
          <hemisphereLight args={['#c8d6f0', '#2a2e38', 1.55]} />
          <directionalLight position={[2.2, 4, 3]} intensity={1.35} color="#fff1d6" />
          <pointLight position={[-1.8, 2.1, 1.6]} intensity={6} color="#f2b33d" distance={7} />

          {/* Shift full character + pedestal down so (0, 0, 0) lookAt frames head-to-toe */}
          <group position={[0, -0.78, 0]}>
            <mesh position={[0, -0.04, 0]}>
              <cylinderGeometry args={[0.52, 0.58, 0.08, 12]} />
              <meshStandardMaterial color="#1f2430" flatShading roughness={0.85} />
            </mesh>

            <CharacterFigure
              spec={spec}
              mode="idle"
              autoRotateSpeed={CONFIG.CHARACTERS.PREVIEW_ROTATION_SPEED}
            />
          </group>
        </Canvas>
      </div>

      <div className="preset-meta">
        <div className="preset-title-row">
          <span
            className="preset-swatch"
            style={{ backgroundColor: spec.signatureColor }}
            aria-hidden="true"
          />
          <span className="preset-name">{spec.displayName}</span>
        </div>
        <p className="preset-desc">{spec.outfitSummary}</p>
        <button
          type="button"
          className={`preset-choose-btn ${selected ? 'chosen' : ''}`}
          onClick={onSelect}
          aria-pressed={selected}
        >
          {selected ? 'Chosen' : 'Choose'}
        </button>
      </div>
    </div>
  );
}

/**
 * Renders the 3-card character preset picker for the Title screen.
 *
 * @param props - Currently selected preset ID and selection callback.
 * @returns Preset picker grid JSX.
 */
export function PresetPicker({ selectedId, onSelect }: PresetPickerProps) {
  logCall('PresetPicker.render', { selectedId });

  return (
    <div className="preset-picker-section" role="group" aria-label="Choose your suspect look">
      <div className="preset-picker-header">
        <span className="field-label">Choose Your Character</span>
        <span className="preset-picker-hint">Saved automatically</span>
      </div>

      <div className="preset-grid">
        {PLAYER_PRESETS.map((spec) => (
          <PresetCard
            key={spec.id}
            spec={spec}
            selected={selectedId === spec.id}
            onSelect={() => onSelect(spec.id as PlayerPresetId)}
          />
        ))}
      </div>
    </div>
  );
}
