/**
 * Reusable 3D Booking Photo Capture (`client/src/booking/captureBookingPhotos.ts`)
 *
 * Feature:
 *   Renders ANY blocky character (`BookingSubject` — player now, Leo later) inside
 *   the exact light grey-white booking room with the `80–200 cm` height chart wall,
 *   soft neutral overhead light, and camera-facing placard held at chest height,
 *   capturing all three booking photos straight from Three.js render-to-texture:
 *   - `leftProfile` (`rotY = -Math.PI / 2`)
 *   - `front` (`rotY = 0`)
 *   - `rightProfile` (`rotY = +Math.PI / 2`)
 *
 * Use cases:
 *   - Produce guaranteed crisp, lightly desaturated real-colour mugshot photos with
 *     continuous height chart alignment (never flat grey, always showing hair, eyes,
 *     eyebrows, mouth, outfit, and accessories).
 *   - Immediately release all temporary WebGL/Three.js resources after capturing.
 */

import * as THREE from 'three';
import { CONFIG } from '../../../shared/config.js';
import { updateCharacterAnimation } from '../characters/animateCharacter.js';
import { buildCharacter } from '../characters/buildCharacter.js';
import { logCall, logError } from '../utils/logger.js';
import {
  createBookingPlacardTexture,
  createHeightChartWallTexture,
} from './bookingTextures.js';
import type { BookingSubject, CapturedMugshotPhotos } from './bookingTypes.js';

/** Applies a very light photographic booking desaturation while preserving real colour. */
function copyWithBookingGrade(
  sourceCanvas: HTMLCanvasElement,
  outCanvas: HTMLCanvasElement,
  width: number,
  height: number
): string {
  const ctx = outCanvas.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, width, height);
  ctx.filter = 'saturate(0.84) contrast(1.06) brightness(1.02)';
  ctx.drawImage(sourceCanvas, 0, 0, width, height);
  ctx.filter = 'none';
  return outCanvas.toDataURL('image/png');
}

/**
 * Reusable booking photo generator for any character (`player`, `Leo`, etc.).
 *
 * @param subject - Character spec, display name, case code, and formatted date.
 * @returns Three captured PNG data URLs (`leftProfile`, `front`, `rightProfile`).
 */
export function captureCharacterBookingPhotos(
  subject: BookingSubject
): CapturedMugshotPhotos {
  logCall('captureBookingPhotos.captureCharacterBookingPhotos', {
    characterId: subject.spec.id,
    name: subject.name,
    caseCode: subject.caseCode,
  });

  const width = CONFIG.BOOKING.CAPTURE_WIDTH;
  const height = CONFIG.BOOKING.CAPTURE_HEIGHT;

  let renderer: THREE.WebGLRenderer | null = null;
  let built: ReturnType<typeof buildCharacter> | null = null;
  let wallTex: THREE.CanvasTexture | null = null;
  let placardTex: THREE.CanvasTexture | null = null;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  try {
    const glCanvas = document.createElement('canvas');
    glCanvas.width = width;
    glCanvas.height = height;

    renderer = new THREE.WebGLRenderer({
      canvas: glCanvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#dad7cf');

    // Soft neutral booking-room lighting (real lightly desaturated colour, no noir wash).
    const hemi = new THREE.HemisphereLight('#ffffff', '#9aa0aa', 1.45);
    const key = new THREE.DirectionalLight('#fffdf8', 1.15);
    key.position.set(0.4, 2.5, 3.2);
    const fill = new THREE.DirectionalLight('#edf1f8', 0.65);
    fill.position.set(-1.6, 1.9, 2.2);
    scene.add(hemi, key, fill);

    // Full light grey-white backing wall so no edge seams ever appear.
    const backingGeo = new THREE.PlaneGeometry(6.0, 3.4);
    const backingMat = new THREE.MeshBasicMaterial({ color: '#dddad2' });
    geometries.push(backingGeo);
    materials.push(backingMat);
    const backingMesh = new THREE.Mesh(backingGeo, backingMat);
    backingMesh.position.set(0, 1.5, -0.59);
    scene.add(backingMesh);

    // Height chart back wall (pure continuous 10 cm lines; outer 80..200 labels drawn on composite sheet).
    // height = 1.74 m centered at Y = 1.25 m maps 80 cm -> Y = 0.45 m and 200 cm -> Y = 2.05 m.
    wallTex = createHeightChartWallTexture({ includeEdgeLabels: false });
    const wallGeo = new THREE.PlaneGeometry(4.6, 1.74);
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    geometries.push(wallGeo);
    materials.push(wallMat);
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.set(0, 1.25, -0.58);
    scene.add(wallMesh);

    // Subtle concrete floor strip beneath feet.
    const floorGeo = new THREE.PlaneGeometry(4, 2.5);
    const floorMat = new THREE.MeshStandardMaterial({ color: '#9c9b97', roughness: 0.95 });
    geometries.push(floorGeo);
    materials.push(floorMat);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, 0, 0.2);
    scene.add(floorMesh);

    // Build exact customized character with standing pose.
    built = buildCharacter(subject.spec);
    updateCharacterAnimation(built, { mode: 'idle', snap: true }, 0, 0.016);
    built.group.position.set(0, 0, 0);
    scene.add(built.group);

    // Physical 3D booking placard held in hands at chest height (0.46 × 0.21 × 0.025 m).
    // Total width w/ grips (0.575 m) fits comfortably inside each 640×1080 panel with margin.
    placardTex = createBookingPlacardTexture(subject.name, subject.caseCode, subject.dateStr);
    const boardGeo = new THREE.BoxGeometry(0.46, 0.21, 0.025);
    const boardSideMat = new THREE.MeshStandardMaterial({ color: '#141922', roughness: 0.7 });
    const boardFaceMat = new THREE.MeshBasicMaterial({ map: placardTex });
    const gripGeo = new THREE.BoxGeometry(0.085, 0.082, 0.068);
    const gripMat = new THREE.MeshStandardMaterial({
      color: subject.spec.skinColor,
      flatShading: true,
      roughness: 0.85,
    });
    const cuffGeo = new THREE.BoxGeometry(0.095, 0.08, 0.13);
    const cuffMat = new THREE.MeshStandardMaterial({
      color: subject.spec.sleeveColor,
      flatShading: true,
      roughness: 0.86,
    });
    geometries.push(boardGeo, gripGeo, cuffGeo);
    materials.push(boardSideMat, boardFaceMat, gripMat, cuffMat);

    const placardGroup = new THREE.Group();
    const boardBody = new THREE.Mesh(boardGeo, [
      boardSideMat,
      boardSideMat,
      boardSideMat,
      boardSideMat,
      boardFaceMat,
      boardSideMat,
    ]);
    // Matching skin-tone blocky hands gripping both side edges (never occluding text).
    const gripL = new THREE.Mesh(gripGeo, gripMat);
    gripL.position.set(-0.245, 0, 0.008);
    const gripR = new THREE.Mesh(gripGeo, gripMat);
    gripR.position.set(0.245, 0, 0.008);
    // Short angled sleeve cuffs visible behind grips on profile shots.
    const cuffL = new THREE.Mesh(cuffGeo, cuffMat);
    cuffL.position.set(-0.245, -0.02, -0.075);
    cuffL.rotation.x = 0.22;
    const cuffR = new THREE.Mesh(cuffGeo, cuffMat);
    cuffR.position.set(0.245, -0.02, -0.075);
    cuffR.rotation.x = 0.22;
    placardGroup.add(boardBody, gripL, gripR, cuffL, cuffR);
    placardGroup.position.set(0, 0.8, 0.34);
    scene.add(placardGroup);

    // Chest-up horizontal booking camera (zero perspective tilt so chart lines align across all 3 poses).
    // At z = -0.58, visible height = 2 * 2.96 * tan(15 deg) = 1.586 m (Y = 0.387..1.973 m).
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 15);
    camera.position.set(0, 1.18, 2.38);
    camera.lookAt(0, 1.18, 0);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;

    // 1. Left Profile (rotY = -Math.PI / 2): torso turns; arms stay tucked behind placard (ZERO clipping).
    built.parts.armL.rotation.set(-0.08, 0, 0.04);
    built.parts.armR.rotation.set(-0.08, 0, -0.04);
    built.group.rotation.y = -Math.PI / 2;
    cuffL.visible = true;
    cuffR.visible = true;
    placardGroup.position.set(0, 0.8, 0.44);
    renderer.render(scene, camera);
    const leftProfile = copyWithBookingGrade(glCanvas, outCanvas, width, height);

    // 2. Front Face (rotY = 0): arms raised forward meeting the placard side grips.
    built.parts.armL.rotation.set(-1.12, 0, 0.1);
    built.parts.armR.rotation.set(-1.12, 0, -0.1);
    built.group.rotation.y = 0;
    cuffL.visible = false;
    cuffR.visible = false;
    placardGroup.position.set(0, 0.8, 0.34);
    renderer.render(scene, camera);
    const front = copyWithBookingGrade(glCanvas, outCanvas, width, height);

    // 3. Right Profile (rotY = +Math.PI / 2): torso turns; arms stay tucked behind placard (ZERO clipping).
    built.parts.armL.rotation.set(-0.08, 0, 0.04);
    built.parts.armR.rotation.set(-0.08, 0, -0.04);
    built.group.rotation.y = Math.PI / 2;
    cuffL.visible = true;
    cuffR.visible = true;
    placardGroup.position.set(0, 0.8, 0.44);
    renderer.render(scene, camera);
    const rightProfile = copyWithBookingGrade(glCanvas, outCanvas, width, height);

    return { leftProfile, front, rightProfile };
  } catch (error) {
    logError('Offscreen 3D booking capture failed', error, { characterId: subject.spec.id });
    return { leftProfile: '', front: '', rightProfile: '' };
  } finally {
    built?.dispose();
    wallTex?.dispose();
    placardTex?.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }
}
