/**
 * Cached 3D Witness Head Portrait Renderer (`client/src/characters/renderWitnessHead.ts`)
 *
 * Feature:
 *   Renders compact, crisp blocky 3D head-and-shoulders portraits in code via an
 *   offscreen Three.js WebGLRenderer and caches them as PNG data URLs for the
 *   witness cards accompanying Evidence `E2` (Hugo Martel, head chef with toque hat)
 *   and `E4` (Amélie Roux, event photographer with copper-ginger hair).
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
    outfitSummary: 'Head chef white double-breasted jacket & toque hat',
    signatureColor: '#d9d4c8',
    skinColor: '#e2b290',
    hairColor: '#3c2b20',
    hairStyle: 'short',
    torsoColor: '#f0ece2',
    sleeveColor: '#f0ece2',
    trousersColor: '#1f242e',
    shoeColor: '#171920',
    accessories: {
      shirtCollar: true,
    },
  },
  amelie: {
    id: 'witness-amelie',
    displayName: 'Amélie Roux',
    outfitSummary: 'Event photographer white shirt & copper-ginger hair',
    signatureColor: '#b8562b',
    skinColor: '#e2a984',
    hairColor: '#b8562b',
    hairStyle: 'long',
    torsoColor: '#f0ece2',
    sleeveColor: '#f0ece2',
    trousersColor: '#1b1f27',
    shoeColor: '#151820',
    accessories: {},
  },
};

const portraitCache = new Map<WitnessId, string>();

/**
 * Adds a matte blocky white chef toque hat onto Hugo Martel's head group.
 *
 * @param headGroup - Character `head` Three.js group.
 * @returns Created geometries and material for clean disposal.
 */
function attachChefToque(headGroup: THREE.Group): {
  geometries: THREE.BufferGeometry[];
  material: THREE.MeshStandardMaterial;
} {
  const material = new THREE.MeshStandardMaterial({
    color: '#f5f2ea',
    roughness: 0.96,
    metalness: 0,
    flatShading: true,
  });
  const bandGeo = new THREE.BoxGeometry(0.45, 0.14, 0.45);
  const bandMesh = new THREE.Mesh(bandGeo, material);
  bandMesh.position.set(0, 0.23, 0);

  const puffGeo = new THREE.BoxGeometry(0.5, 0.18, 0.48);
  const puffMesh = new THREE.Mesh(puffGeo, material);
  puffMesh.position.set(0, 0.37, 0);

  headGroup.add(bandMesh, puffMesh);
  return { geometries: [bandGeo, puffGeo], material };
}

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
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(size, size);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#191c24');

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 10);
    if (witnessId === 'hugo') {
      camera.position.set(0.18, 1.38, 1.68);
      camera.lookAt(0, 1.29, 0);
    } else {
      camera.position.set(0.18, 1.34, 1.56);
      camera.lookAt(0, 1.24, 0);
    }

    scene.add(new THREE.HemisphereLight('#dfe6f4', '#2b241d', 1.35));
    const key = new THREE.DirectionalLight('#ffe8c6', 1.35);
    key.position.set(1.4, 2.2, 2.5);
    scene.add(key);

    const built = buildCharacter(spec);
    let toqueResources: ReturnType<typeof attachChefToque> | null = null;
    if (witnessId === 'hugo') {
      toqueResources = attachChefToque(built.parts.head);
    }
    scene.add(built.group);

    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');

    if (toqueResources) {
      for (const geo of toqueResources.geometries) {
        geo.dispose();
      }
      toqueResources.material.dispose();
    }
    built.dispose();
    renderer.dispose();
    portraitCache.set(witnessId, dataUrl);
    return dataUrl;
  } catch (err) {
    logError(`Failed to render witness head portrait (${witnessId})`, err);
    return null;
  }
}
