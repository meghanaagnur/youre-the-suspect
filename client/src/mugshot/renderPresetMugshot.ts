/**
 * 3D Character Mugshot Renderer (`client/src/mugshot/renderPresetMugshot.ts`)
 *
 * Feature:
 *   Renders the player's chosen blocky 3D character facing the camera
 *   (head and shoulders, flat flash lighting, plain light-grey backdrop) to an
 *   in-memory image. Produces BOTH:
 *   - `colorBase64`: full-colour PNG base64 sent to Nano Banana 2 so it preserves
 *     the exact character, outfit, and colours.
 *   - `plainBwDataUrl`: B&W flash-graded fallback PNG data URL used immediately if
 *     Nano Banana 2 fails or takes longer than 15 seconds.
 *
 * Use cases:
 *   - Drive the zero-webcam arrest mugshot pipeline strictly from the chosen 3D character.
 *   - Immediately dispose all temporary Three.js / WebGL resources after rendering one frame.
 */

import * as THREE from 'three';
import { buildCharacter } from '../characters/buildCharacter.js';
import { getPlayerPresetSpec } from '../characters/cast.js';
import type { PlayerPresetId } from '../characters/characterTypes.js';
import { logCall, logError } from '../utils/logger.js';

/** Result returned by `renderPresetMugshotPair`. */
export interface CharacterMugshotRenderPair {
  /** Base64 PNG bytes (no `data:` prefix) of the colour 3D character render for Nano Banana 2. */
  colorBase64: string;
  /** Ready-to-display B&W flash-lit plain render fallback data URL (`data:image/png;base64,...`). */
  plainBwDataUrl: string;
}

/**
 * Applies a harsh 1970s black-and-white flash grade and subtle film grain onto a 2D canvas.
 *
 * @param ctx - Destination 2D canvas rendering context.
 * @param width - Canvas width in pixels.
 * @param height - Canvas height in pixels.
 */
function applyVintageBwFlashGrade(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const px = imgData.data;

  let seed = 4192026;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < px.length; i += 4) {
    const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    let v = (lum - 128) * 1.24 + 132;
    v += (nextRand() - 0.5) * 20;
    const clamped = Math.max(0, Math.min(255, v));
    px[i] = clamped;
    px[i + 1] = clamped;
    px[i + 2] = clamped;
  }

  ctx.putImageData(imgData, 0, 0);

  const vig = ctx.createRadialGradient(
    width / 2,
    height * 0.44,
    width * 0.2,
    width / 2,
    height * 0.5,
    height * 0.72
  );
  vig.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.26)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Fallback silhouette drawn on Canvas 2D if temporary WebGL context creation fails.
 *
 * @param width - Output width in pixels.
 * @param height - Output height in pixels.
 * @returns Colour base64 and B&W fallback data URL.
 */
function renderSilhouetteFallback(width: number, height: number): CharacterMugshotRenderPair {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { colorBase64: '', plainBwDataUrl: '' };
  }

  ctx.fillStyle = '#c9c9c9';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#4e4e4e';
  ctx.beginPath();
  ctx.arc(width / 2, height * 0.36, width * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(width * 0.18, height * 0.58, width * 0.64, height * 0.48, [90, 90, 0, 0]);
  ctx.fill();

  const colorUrl = canvas.toDataURL('image/png');
  const commaIdx = colorUrl.indexOf(',');
  const colorBase64 = commaIdx >= 0 ? colorUrl.slice(commaIdx + 1) : '';

  applyVintageBwFlashGrade(ctx, width, height);
  return {
    colorBase64,
    plainBwDataUrl: canvas.toDataURL('image/png'),
  };
}

/**
 * Renders the player's chosen 3D blocky character facing the camera (head and shoulders,
 * flat flash lighting, plain light-grey backdrop) into both a colour base64 PNG for
 * Nano Banana 2 and a B&W flash-graded plain fallback data URL.
 *
 * @param presetId - Selected `PlayerPresetId`.
 * @returns `{ colorBase64, plainBwDataUrl }` held strictly in memory.
 */
export function renderPresetMugshotPair(presetId: PlayerPresetId): CharacterMugshotRenderPair {
  logCall('renderPresetMugshot.renderPresetMugshotPair', { presetId });
  const width = 600;
  const height = 750;

  let renderer: THREE.WebGLRenderer | null = null;
  let built: ReturnType<typeof buildCharacter> | null = null;

  try {
    const offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = width;
    offscreenCanvas.height = height;

    renderer = new THREE.WebGLRenderer({
      canvas: offscreenCanvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#c8c8c8');

    // Flat booking flash lighting against plain light-grey backdrop.
    const ambient = new THREE.AmbientLight('#ffffff', 1.45);
    const flash = new THREE.DirectionalLight('#ffffff', 1.65);
    flash.position.set(0.16, 1.38, 2.8);
    const rim = new THREE.DirectionalLight('#dcdcdc', 0.4);
    rim.position.set(-1.4, 2.1, -1.8);
    scene.add(ambient, flash, rim);

    built = buildCharacter(getPlayerPresetSpec(presetId));
    built.group.position.set(0, 0, 0);
    built.group.rotation.set(0, 0, 0);
    scene.add(built.group);

    // Head-and-shoulders framing facing straight into the camera.
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 10);
    camera.position.set(0, 1.18, 1.64);
    camera.lookAt(0, 1.14, 0);

    renderer.render(scene, camera);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      return renderSilhouetteFallback(width, height);
    }

    // Grab crisp full-colour PNG base64 for Nano Banana 2 ("same character, same outfit and colours").
    outCtx.drawImage(offscreenCanvas, 0, 0, width, height);
    const colorDataUrl = outCanvas.toDataURL('image/png');
    const commaIdx = colorDataUrl.indexOf(',');
    const colorBase64 = commaIdx >= 0 ? colorDataUrl.slice(commaIdx + 1) : '';

    // Apply B&W flash grade + grain for the instant plain-render fallback.
    applyVintageBwFlashGrade(outCtx, width, height);
    const plainBwDataUrl = outCanvas.toDataURL('image/png');

    return { colorBase64, plainBwDataUrl };
  } catch (error) {
    logError('3D character mugshot render failed; falling back to 2D silhouette', error, {
      presetId,
    });
    return renderSilhouetteFallback(width, height);
  } finally {
    built?.dispose();
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }
}

/**
 * Convenience helper returning only the plain B&W 3D character render data URL.
 *
 * @param presetId - Selected `PlayerPresetId`.
 * @returns Plain B&W PNG data URL.
 */
export function renderPresetMugshotDataUrl(presetId: PlayerPresetId): string {
  return renderPresetMugshotPair(presetId).plainBwDataUrl;
}
