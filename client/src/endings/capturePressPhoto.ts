/**
 * 3D Halftone Press Photo Capture (`client/src/endings/capturePressPhoto.ts`)
 *
 * Feature:
 *   Captures an authentic black-and-white grainy newsprint press photo of the
 *   player's real customized 3D blocky character leaving the `PRÉFECTURE DE POLICE`
 *   alongside 3D blocky Leo under harsh midnight paparazzi camera flashes.
 *
 * Use cases:
 *   - Replaces the legacy flat-silhouette streetlamp SVG inside the Walk-Free
 *     `LE COURRIER DE PARIS` newspaper clipping and PNG download.
 *   - Immediately disposes all temporary WebGL/Three.js resources after capture.
 */

import * as THREE from 'three';
import { updateCharacterAnimation } from '../characters/animateCharacter.js';
import { buildCharacter } from '../characters/buildCharacter.js';
import { LEO_SPEC } from '../characters/cast.js';
import type { CharacterSpec } from '../characters/characterTypes.js';
import { logCall, logError } from '../utils/logger.js';

const PHOTO_WIDTH = 840;
const PHOTO_HEIGHT = 380;

/**
 * Generates a crisp stone-lintel `PRÉFECTURE DE POLICE` sign texture for the doorway.
 *
 * @returns `THREE.CanvasTexture` applied above the recessed doorway.
 */
function createPrefectureSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#14171d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#6f7582';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.fillStyle = '#f2efe6';
    ctx.font = 'bold 34px Oswald, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PRÉFECTURE DE POLICE', canvas.width / 2, canvas.height / 2 + 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Applies a high-contrast black-and-white halftone newsprint finish with a bright
 * left-side paparazzi flash bloom matching the `5b · Walk free` design.
 *
 * @param sourceCanvas - Raw WebGL render of the 3D Préfecture exit scene.
 * @returns PNG data URL of the processed halftone press photo.
 */
function applyNewsprintHalftone(sourceCanvas: HTMLCanvasElement): string {
  const out = document.createElement('canvas');
  out.width = PHOTO_WIDTH;
  out.height = PHOTO_HEIGHT;
  const ctx = out.getContext('2d');
  if (!ctx) return '';

  // Base grayscale high-contrast copy
  ctx.filter = 'grayscale(1) contrast(1.26) brightness(0.98)';
  ctx.drawImage(sourceCanvas, 0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);
  ctx.filter = 'none';

  // Read luminance and stamp fine newsprint halftone dots so faces & sign text stay crisp
  const imgData = ctx.getImageData(0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);
  const data = imgData.data;
  ctx.fillStyle = '#111318';
  ctx.fillRect(0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);

  const cell = 3;
  for (let y = 0; y < PHOTO_HEIGHT; y += cell) {
    for (let x = 0; x < PHOTO_WIDTH; x += cell) {
      const idx = (Math.min(PHOTO_HEIGHT - 1, y + 1) * PHOTO_WIDTH + Math.min(PHOTO_WIDTH - 1, x + 1)) * 4;
      const lum = data[idx] / 255;
      // Add subtle film grain variation
      const hash = ((x * 73856093) ^ (y * 19349663)) & 255;
      const grain = (hash / 255 - 0.5) * 0.06;
      const val = Math.max(0, Math.min(1, lum + grain));
      if (val > 0.05) {
        const radius = Math.min(cell * 0.62, Math.sqrt(val) * cell * 0.64);
        const shade = Math.round(58 + val * 194);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.beginPath();
        ctx.arc(x + cell * 0.5, y + cell * 0.5, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Bright paparazzi camera flash flare on the left foreground photographer
  const flare = ctx.createRadialGradient(78, 224, 4, 78, 224, 96);
  flare.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  flare.addColorStop(0.22, 'rgba(248, 248, 245, 0.72)');
  flare.addColorStop(0.55, 'rgba(220, 220, 215, 0.22)');
  flare.addColorStop(1, 'rgba(220, 220, 215, 0)');
  ctx.fillStyle = flare;
  ctx.fillRect(0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);

  // Subtle dark border vignette framing the press print
  const vig = ctx.createRadialGradient(
    PHOTO_WIDTH / 2,
    PHOTO_HEIGHT / 2,
    PHOTO_HEIGHT * 0.35,
    PHOTO_WIDTH / 2,
    PHOTO_HEIGHT / 2,
    PHOTO_WIDTH * 0.62
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(6,8,10,0.46)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);

  return out.toDataURL('image/png');
}

/**
 * Renders the 3D black-and-white halftone press photo of the player and Leo leaving
 * the Préfecture de Police shortly after midnight.
 *
 * @param playerSpec - Player's customized blocky character specification.
 * @returns PNG data URL suitable for `<img>` rendering and broadsheet PNG export.
 */
export function captureWalkFreePressPhoto(playerSpec: CharacterSpec): string {
  logCall('capturePressPhoto.captureWalkFreePressPhoto', {
    playerSpecId: playerSpec.id,
  });

  let renderer: THREE.WebGLRenderer | null = null;
  let playerBuilt: ReturnType<typeof buildCharacter> | null = null;
  let leoBuilt: ReturnType<typeof buildCharacter> | null = null;
  let signTex: THREE.CanvasTexture | null = null;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot?: [number, number, number]
  ): THREE.Mesh => {
    geometries.push(geo);
    materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    return mesh;
  };

  try {
    const glCanvas = document.createElement('canvas');
    glCanvas.width = PHOTO_WIDTH;
    glCanvas.height = PHOTO_HEIGHT;

    renderer = new THREE.WebGLRenderer({
      canvas: glCanvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(PHOTO_WIDTH, PHOTO_HEIGHT, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0e12');

    // Harsh midnight paparazzi flash lighting + lit doorway backlight
    const hemi = new THREE.HemisphereLight('#c4c8d0', '#181a20', 0.85);
    const flash = new THREE.PointLight('#ffffff', 28, 12, 1.45);
    flash.position.set(-2.3, 1.4, 2.2);
    const frontFlash = new THREE.DirectionalLight('#f4f6fa', 0.92);
    frontFlash.position.set(0.5, 2.2, 3.8);
    const doorGlow = new THREE.PointLight('#e8e5dc', 15, 8, 1.5);
    doorGlow.position.set(0, 1.8, -0.7);
    scene.add(hemi, flash, frontFlash, doorGlow);

    // Sidewalk ground plane
    const ground = trackMesh(
      new THREE.PlaneGeometry(14, 10),
      new THREE.MeshStandardMaterial({ color: '#2b2e36', roughness: 0.94 }),
      [0, 0, 1.2],
      [-Math.PI / 2, 0, 0]
    );
    scene.add(ground);

    // Préfecture de Police façade wall framing a bright recessed doorway
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#3b3f48', roughness: 0.9 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#23262e', roughness: 0.88 });
    materials.push(stoneMat, trimMat);

    // Left & right façade piers + upper lintel
    scene.add(trackMesh(new THREE.BoxGeometry(3.4, 4.2, 0.4), stoneMat, [-2.95, 2.1, -1.25]));
    scene.add(trackMesh(new THREE.BoxGeometry(3.4, 4.2, 0.4), stoneMat, [2.95, 2.1, -1.25]));
    scene.add(trackMesh(new THREE.BoxGeometry(3.2, 1.5, 0.42), stoneMat, [0, 3.45, -1.25]));

    // Doorway pilasters & dark frame
    scene.add(trackMesh(new THREE.BoxGeometry(0.24, 2.75, 0.48), trimMat, [-1.32, 1.375, -1.22]));
    scene.add(trackMesh(new THREE.BoxGeometry(0.24, 2.75, 0.48), trimMat, [1.32, 1.375, -1.22]));

    // Lit interior hallway backing visible behind the two suspects
    const hallGlow = trackMesh(
      new THREE.PlaneGeometry(2.55, 2.7),
      new THREE.MeshBasicMaterial({ color: '#787b84' }),
      [0, 1.35, -1.48]
    );
    scene.add(hallGlow);

    // Subtle stone steps right at the threshold
    scene.add(trackMesh(new THREE.BoxGeometry(2.9, 0.12, 0.65), trimMat, [0, 0.06, -0.95]));

    // Crisp PRÉFECTURE DE POLICE lintel sign above the doorway (positioned inside camera frame)
    signTex = createPrefectureSignTexture();
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    scene.add(trackMesh(new THREE.PlaneGeometry(2.86, 0.42), signMat, [0, 2.08, -0.96]));

    // Real customized player character stepping out on the left side
    playerBuilt = buildCharacter(playerSpec);
    updateCharacterAnimation(playerBuilt, { mode: 'walk', speed: 1.6, snap: true }, 0.32, 0.016);
    playerBuilt.parts.armR.rotation.x = -0.85; // Subtle face-shielding press moment
    playerBuilt.group.position.set(-0.56, 0, -0.18);
    playerBuilt.group.rotation.y = 0.08;
    scene.add(playerBuilt.group);

    // 3D blocky Leo stepping out beside the player
    leoBuilt = buildCharacter(LEO_SPEC);
    updateCharacterAnimation(leoBuilt, { mode: 'walk', speed: 1.4, snap: true }, 1.15, 0.016);
    leoBuilt.parts.armL.rotation.x = -0.65;
    leoBuilt.group.position.set(0.58, 0, -0.26);
    leoBuilt.group.rotation.y = -0.12;
    scene.add(leoBuilt.group);

    // Two dark silhouetted press photographer rigs in foreground corners (matching 5b)
    const silMat = new THREE.MeshBasicMaterial({ color: '#090b0f' });
    materials.push(silMat);
    // Left photographer & tripod flash
    scene.add(trackMesh(new THREE.BoxGeometry(0.14, 1.45, 0.14), silMat, [-2.4, 0.72, 1.1]));
    scene.add(trackMesh(new THREE.BoxGeometry(0.65, 0.9, 0.45), silMat, [-2.05, 0.45, 1.25]));
    scene.add(trackMesh(new THREE.BoxGeometry(0.32, 0.24, 0.28), silMat, [-2.18, 1.15, 1.25]));
    // Right photographer shoulder & camera silhouette
    scene.add(trackMesh(new THREE.BoxGeometry(0.85, 1.05, 0.55), silMat, [2.25, 0.52, 1.35]));
    scene.add(trackMesh(new THREE.BoxGeometry(0.42, 0.36, 0.4), silMat, [2.12, 1.22, 1.35]));
    scene.add(trackMesh(new THREE.BoxGeometry(0.48, 0.18, 0.2), silMat, [1.82, 1.16, 1.32]));

    // Streetlamp post framing the left foreground edge
    scene.add(trackMesh(new THREE.BoxGeometry(0.11, 3.0, 0.11), silMat, [-2.95, 1.5, 0.55]));
    scene.add(trackMesh(new THREE.BoxGeometry(0.11, 3.0, 0.11), silMat, [2.95, 1.5, 0.55]));

    const camera = new THREE.PerspectiveCamera(36, PHOTO_WIDTH / PHOTO_HEIGHT, 0.1, 30);
    camera.position.set(0, 1.18, 3.85);
    camera.lookAt(0, 1.18, -0.5);

    renderer.render(scene, camera);
    return applyNewsprintHalftone(glCanvas);
  } catch (err) {
    logError('captureWalkFreePressPhoto failed', err);
    return '';
  } finally {
    playerBuilt?.dispose();
    leoBuilt?.dispose();
    signTex?.dispose();
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
    renderer?.dispose();
  }
}
