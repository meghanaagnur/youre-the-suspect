/**
 * Cached 3D Witness Head Portrait Renderer (`client/src/characters/renderWitnessHead.ts`)
 *
 * Feature:
 *   Renders compact, crisp blocky 3D head-and-shoulders portraits in code via an
 *   offscreen Three.js WebGLRenderer and caches them as PNG data URLs for the
 *   witness cards accompanying Evidence `E2` (Hugo Martel, head chef) and `E4`
 *   (Amélie Roux, event photographer).
 *
 * Use cases:
 *   - Keep witness portraits 100% consistent with the game's blocky low-poly cast
 *     without external textures or runtime AI calls.
 */

import * as THREE from 'three';
import { logCall, logError } from '../utils/logger.js';
import { buildCharacter } from './buildCharacter.js';
import type { CharacterSpec } from './characterTypes.js';

export type WitnessId = 'hugo' | 'amelie';

/** Character specifications for the two Musée Lumière witnesses. */
const WITNESS_SPECS: Record<WitnessId, CharacterSpec> = {
  hugo: {
    id: 'witness-hugo',
    displayName: 'Hugo Martel',
    outfitSummary: 'Head chef white double-breasted jacket & dark apron',
    signatureColor: '#d9d4c8',
    skinColor: '#e2b290',
    hairColor: '#3c2b20',
    hairStyle: 'short',
    torsoColor: '#f0ece2',
    sleeveColor: '#f0ece2',
    trousersColor: '#1f242e',
    shoeColor: '#171920',
    accessories: {
      moustache: true,
      shirtCollar: true,
    },
  },
  amelie: {
    id: 'witness-amelie',
    displayName: 'Amélie Roux',
    outfitSummary: 'Event photographer dark jacket & amber scarf',
    signatureColor: '#c9883b',
    skinColor: '#f0cbb1',
    hairColor: '#5c2d1f',
    hairStyle: 'long',
    torsoColor: '#252a36',
    sleeveColor: '#252a36',
    trousersColor: '#1b1f27',
    shoeColor: '#151820',
    accessories: {
      eyeGlasses: true,
      scarfColor: '#c9883b',
    },
  },
};

const portraitCache = new Map<WitnessId, string>();

/**
 * Renders and caches a blocky 3D head-and-shoulders PNG portrait for a witness ID.
 * Falls back cleanly to `null` if WebGL is unavailable in headless environments.
 *
 * @param witnessId - `'hugo'` or `'amelie'`.
 * @returns Cached PNG data URL or `null`.
 */
export function renderWitnessHead(witnessId: WitnessId): string | null {
  if (portraitCache.has(witnessId)) {
    return portraitCache.get(witnessId) ?? null;
  }

  const spec = WITNESS_SPECS[witnessId];
  logCall('renderWitnessHead', { witnessId });

  try {
    const size = 160;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setSize(size, size);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#232834');

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 10);
    camera.position.set(0.32, 1.38, 1.55);
    camera.lookAt(0, 1.24, 0);

    scene.add(new THREE.HemisphereLight('#d6e0f2', '#2b241d', 1.3));
    const key = new THREE.DirectionalLight('#ffe4b8', 1.55);
    key.position.set(1.6, 2.2, 2.5);
    scene.add(key);

    const built = buildCharacter(spec);
    scene.add(built.group);

    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');

    built.dispose();
    renderer.dispose();
    portraitCache.set(witnessId, dataUrl);
    return dataUrl;
  } catch (err) {
    logError(`Failed to render witness head portrait (${witnessId})`, err);
    return null;
  }
}
