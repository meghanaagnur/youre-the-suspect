/**
 * 3D Character Fallback Mugshot Renderer (`client/src/mugshot/renderPresetMugshot.ts`)
 *
 * Feature:
 *   Renders the player's chosen blocky 3D character preset facing the camera
 *   (head and shoulders) with harsh flat flash lighting, plain light-grey backdrop,
 *   grayscale 1970s police mugshot grade, and subtle film grain.
 *
 * Use cases:
 *   - Supply the mugshot portrait whenever camera consent is `"no"`, permission is
 *     denied/unavailable, Nano Banana 2.1 errors, or generation exceeds the 20s wait.
 *   - Produce a crisp data URL ready to compose onto the height chart & placard PNG.
 */

import * as THREE from 'three';
import { buildCharacter } from '../characters/buildCharacter.js';
import { getPlayerPresetSpec } from '../characters/cast.js';
import type { PlayerPresetId } from '../characters/characterTypes.js';
import { logCall, logError } from '../utils/logger.js';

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

  // Pseudo-random deterministic grain so it looks authentic without flicker.
  let seed = 4192026;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < px.length; i += 4) {
    const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    // High-contrast flash curve.
    let v = (lum - 128) * 1.24 + 132;
    // Subtle grain.
    v += (nextRand() - 0.5) * 20;
    const clamped = Math.max(0, Math.min(255, v));
    px[i] = clamped;
    px[i + 1] = clamped;
    px[i + 2] = clamped;
  }

  ctx.putImageData(imgData, 0, 0);

  // Subtle corner vignette simulating a 1970s press/booking flash.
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
 * @returns Grayscale PNG data URL.
 */
function renderSilhouetteFallback(width: number, height: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#c9c9c9';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#4e4e4e';
  ctx.beginPath();
  ctx.arc(width / 2, height * 0.36, width * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(width * 0.18, height * 0.58, width * 0.64, height * 0.48, [90, 90, 0, 0]);
  ctx.fill();

  applyVintageBwFlashGrade(ctx, width, height);
  return canvas.toDataURL('image/png');
}

/**
 * Renders the player's chosen 3D blocky preset head-and-shoulders as a B&W 1970s
 * flash-lit mugshot portrait data URL, immediately disposing all temporary GPU objects.
 *
 * @param presetId - Selected `PlayerPresetId`.
 * @returns PNG data URL (`data:image/png;base64,...`) held strictly in memory.
 */
export function renderPresetMugshotDataUrl(presetId: PlayerPresetId): string {
  logCall('renderPresetMugshot.renderPresetMugshotDataUrl', { presetId });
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

    // Harsh flat front booking flash lighting.
    const ambient = new THREE.AmbientLight('#ffffff', 1.35);
    const flash = new THREE.DirectionalLight('#ffffff', 1.65);
    flash.position.set(0.18, 1.35, 2.8);
    const rim = new THREE.DirectionalLight('#d8d8d8', 0.45);
    rim.position.set(-1.5, 2.2, -1.8);
    scene.add(ambient, flash, rim);

    built = buildCharacter(getPlayerPresetSpec(presetId));
    built.group.position.set(0, 0, 0);
    built.group.rotation.set(0, 0, 0);
    scene.add(built.group);

    // Tight head-and-shoulders portrait framing matching a 1970s police booking shot.
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 10);
    camera.position.set(0, 1.18, 1.62);
    camera.lookAt(0, 1.14, 0);

    renderer.render(scene, camera);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      return renderSilhouetteFallback(width, height);
    }

    outCtx.drawImage(offscreenCanvas, 0, 0, width, height);
    applyVintageBwFlashGrade(outCtx, width, height);

    return outCanvas.toDataURL('image/png');
  } catch (error) {
    logError('3D preset mugshot render failed; falling back to 2D silhouette', error, {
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
