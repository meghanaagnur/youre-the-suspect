/**
 * Procedural Blocky Character Builder (`client/src/characters/buildCharacter.ts`)
 *
 * Feature:
 *   Constructs toy-like, low-poly flat-shaded Three.js characters strictly from
 *   simple boxes and low-segment cylinders (zero external models or textures).
 *
 * Use cases:
 *   - Build Inspector Deshmukh, Rohan, and all three player presets through one factory.
 *   - Expose named groups (`head`, `hair`, `torso`, `armL`, `armR`, `legL`, `legR`,
 *     `accessories`) for real-time procedural idle, walk, sit, and talk animations.
 */

import * as THREE from 'three';
import { logCall } from '../utils/logger.js';
import type { BuiltCharacter, CharacterSpec } from './characterTypes.js';

/** Hip/waist Y offset when standing so shoe soles rest at exact local `y = 0.000`. */
export const CHARACTER_STANDING_HIP_Y = 0.5;

/** Hip/waist Y offset when seated so horizontal thigh undersides rest at exact local `y = 0.000`. */
export const CHARACTER_SEATED_HIP_Y = 0.1;

/**
 * Measures a standing character's lowest local Y bound so accessories never sink feet below `y = 0`.
 *
 * @param group - Character root `THREE.Group`.
 * @returns Vertical correction offset to bring `min.y` flush to `0`.
 */
export function computeCharacterFootOffset(group: THREE.Group): number {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!Number.isFinite(box.min.y)) {
    return 0;
  }
  return -box.min.y;
}

/**
 * Builds a flat-shaded low-poly blocky 3D character from a `CharacterSpec`.
 * Feet rest at `y = 0` in the returned group's local coordinate space, facing `+Z`.
 *
 * @param spec - Palette, hairstyle, and accessory specification.
 * @returns `BuiltCharacter` holding the root `THREE.Group`, named `parts`, and `dispose()`.
 */
export function buildCharacter(spec: CharacterSpec): BuiltCharacter {
  logCall('buildCharacter', { id: spec.id, hairStyle: spec.hairStyle });

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };

  const makeMat = (
    color: string,
    opts?: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number }
  ): THREE.MeshStandardMaterial => {
    // Strictly matte character finish with subtle self-tint ambient lift so characters stay readable at every tier.
    const mat = new THREE.MeshStandardMaterial({
      color,
      flatShading: true,
      roughness: opts?.roughness ?? 0.9,
      metalness: 0,
      emissive: opts?.emissive ?? color,
      emissiveIntensity: opts?.emissive ? (opts.emissiveIntensity ?? 0) : 0.085,
    });
    materials.push(mat);
    return mat;
  };

  /** Fully matte material for hair with subtle self-tint lift so dark hair outlines stay readable in dark tiers. */
  const makeMatteHairMat = (color: string): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      flatShading: true,
      roughness: 1,
      metalness: 0,
      emissive: color,
      emissiveIntensity: 0.095,
    });
    materials.push(mat);
    return mat;
  };

  const makeHairBox = (
    w: number,
    h: number,
    d: number,
    color: string,
    pos: [number, number, number],
    rot?: [number, number, number]
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, h, d)),
      makeMatteHairMat(color)
    );
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) {
      mesh.rotation.set(rot[0], rot[1], rot[2]);
    }
    mesh.castShadow = true;
    // Disable receiveShadow on flat hair blocks so overhead lamps never create acne stripes on top of the head.
    mesh.receiveShadow = false;
    return mesh;
  };

  const makeHairCyl = (
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    color: string,
    pos: [number, number, number],
    rot?: [number, number, number]
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, segs)),
      makeMatteHairMat(color)
    );
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) {
      mesh.rotation.set(rot[0], rot[1], rot[2]);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    return mesh;
  };

  const makeBox = (
    w: number,
    h: number,
    d: number,
    color: string,
    pos: [number, number, number],
    rot?: [number, number, number],
    opts?: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number }
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), makeMat(color, opts));
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) {
      mesh.rotation.set(rot[0], rot[1], rot[2]);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const makeCyl = (
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    color: string,
    pos: [number, number, number],
    rot?: [number, number, number],
    opts?: { roughness?: number; metalness?: number }
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, segs)),
      makeMat(color, opts)
    );
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) {
      mesh.rotation.set(rot[0], rot[1], rot[2]);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const group = new THREE.Group();
  group.name = `character:${spec.id}`;

  const accessories = new THREE.Group();
  accessories.name = 'accessories';

  // ---------------- LEGS (short chunky toy proportions, hip pivot at y = 0.50 -> shoe bottom = 0.000) ----------------
  const bottomStyle = spec.accessories.bottomStyle ?? 'trousers';
  const buildLeg = (side: -1 | 1, name: string): THREE.Group => {
    const leg = new THREE.Group();
    leg.name = name;
    leg.position.set(side * 0.135, CHARACTER_STANDING_HIP_Y, 0);

    if (bottomStyle === 'skirt') {
      // Upper thigh covered by skirt colour + lower bare shin + shoe (animates cleanly when walking/sitting).
      leg.add(makeBox(0.205, 0.21, 0.22, spec.trousersColor, [0, -0.105, 0]));
      leg.add(makeBox(0.145, 0.21, 0.155, spec.skinColor, [0, -0.315, 0]));
      leg.add(makeBox(0.185, 0.095, 0.255, spec.shoeColor, [0, -0.4525, 0.03]));
    } else if (bottomStyle === 'jeans') {
      // Chunky denim leg + subtle rolled cuff at the ankle + sneaker shoe.
      leg.add(makeBox(0.185, 0.36, 0.205, spec.trousersColor, [0, -0.18, 0]));
      leg.add(makeBox(0.195, 0.06, 0.215, '#c4cdd9', [0, -0.39, 0]));
      leg.add(makeBox(0.205, 0.1, 0.275, spec.shoeColor, [0, -0.45, 0.035]));
    } else {
      // Classic straight trousers.
      leg.add(makeBox(0.18, 0.42, 0.2, spec.trousersColor, [0, -0.21, 0]));
      leg.add(makeBox(0.2, 0.1, 0.27, spec.shoeColor, [0, -0.45, 0.035]));
    }
    return leg;
  };
  const legL = buildLeg(-1, 'legL');
  const legR = buildLeg(1, 'legR');
  group.add(legL, legR);

  // ---------------- TORSO (waist pivot matched to hip Y) ----------------
  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.set(0, CHARACTER_STANDING_HIP_Y, 0);

  // Main chunky torso block
  torso.add(makeBox(0.46, 0.52, 0.28, spec.torsoColor, [0, 0.26, 0]));

  // Subtle neck collar block
  torso.add(makeCyl(0.1, 0.11, 0.09, 6, spec.skinColor, [0, 0.55, 0]));

  // Skirt waistband + A-line upper hem staying clear of chair seats when seated
  if (bottomStyle === 'skirt') {
    torso.add(makeBox(0.48, 0.065, 0.3, spec.trousersColor, [0, 0.02, 0]));
    torso.add(makeBox(0.51, 0.11, 0.32, spec.trousersColor, [0, -0.04, 0]));
  } else if (bottomStyle === 'jeans') {
    // Jeans waistband & brass button detail
    torso.add(makeBox(0.475, 0.055, 0.295, spec.trousersColor, [0, 0.025, 0]));
    torso.add(
      makeBox(0.05, 0.045, 0.03, '#d7b665', [0, 0.025, 0.145], undefined, {
        roughness: 0.35,
        metalness: 0.65,
      })
    );
  }

  // Optional open jacket / coat / waistcoat layered over inner shirt
  if (spec.accessories.outerLayerColor && spec.accessories.innerShirtColor) {
    torso.add(makeBox(0.22, 0.5, 0.03, spec.accessories.innerShirtColor, [0, 0.26, 0.135]));
    // Optional three-piece waistcoat front panel with buttons beneath open jacket lapels
    if (spec.accessories.waistcoatColor) {
      const wc = spec.accessories.waistcoatColor;
      torso.add(makeBox(0.23, 0.34, 0.034, wc, [0, 0.18, 0.139]));
      torso.add(makeBox(0.068, 0.085, 0.035, wc, [-0.082, 0.375, 0.139], [0, 0, -0.2]));
      torso.add(makeBox(0.068, 0.085, 0.035, wc, [0.082, 0.375, 0.139], [0, 0, 0.2]));
      torso.add(makeBox(0.022, 0.022, 0.018, '#1a1d24', [0, 0.285, 0.158]));
      torso.add(makeBox(0.022, 0.022, 0.018, '#1a1d24', [0, 0.205, 0.158]));
      torso.add(makeBox(0.022, 0.022, 0.018, '#1a1d24', [0, 0.125, 0.158]));
    }
    // Subtle collar/lapel ridges framing the open outer layer
    torso.add(makeBox(0.085, 0.5, 0.04, spec.accessories.outerLayerColor, [-0.152, 0.26, 0.141]));
    torso.add(makeBox(0.085, 0.5, 0.04, spec.accessories.outerLayerColor, [0.152, 0.26, 0.141]));
  }

  // Optional gold pocket-watch chain curving across lower-left waistcoat pocket
  if (spec.accessories.pocketWatchChainColor) {
    const gc = spec.accessories.pocketWatchChainColor;
    torso.add(makeBox(0.052, 0.014, 0.018, gc, [-0.022, 0.215, 0.162], [0, 0, 0.36]));
    torso.add(makeBox(0.056, 0.014, 0.018, gc, [-0.064, 0.194, 0.162], [0, 0, 0.1]));
    torso.add(makeBox(0.052, 0.014, 0.018, gc, [-0.104, 0.206, 0.162], [0, 0, -0.34]));
    torso.add(makeBox(0.028, 0.032, 0.02, gc, [-0.12, 0.175, 0.163]));
  }

  // Optional crisp white shirt collar & loosened burgundy tie
  if (spec.accessories.loosenedTieColor) {
    const tc = spec.accessories.loosenedTieColor;
    const sc = spec.accessories.innerShirtColor ?? '#f2eee6';
    torso.add(makeBox(0.095, 0.05, 0.038, sc, [-0.068, 0.505, 0.142], [0, 0, -0.28]));
    torso.add(makeBox(0.095, 0.05, 0.038, sc, [0.068, 0.505, 0.142], [0, 0, 0.28]));
    // Slightly lowered loosened knot + slightly tilted tie blade
    torso.add(makeBox(0.048, 0.046, 0.028, tc, [0.004, 0.435, 0.156]));
    torso.add(makeBox(0.052, 0.19, 0.024, tc, [0.012, 0.325, 0.154], [0, 0, -0.09]));
    torso.add(makeBox(0.038, 0.036, 0.024, tc, [0.022, 0.225, 0.154], [0, 0, Math.PI / 4]));
  }

  // Formal waiter waistcoat V-neck collar + bow tie + buttons
  if (spec.accessories.waiterVest) {
    torso.add(makeBox(0.14, 0.055, 0.045, '#181a20', [0, 0.48, 0.148]));
    torso.add(makeBox(0.04, 0.04, 0.05, '#f2b33d', [0, 0.48, 0.152]));
    torso.add(makeBox(0.032, 0.032, 0.03, '#d8d2c5', [0, 0.3, 0.152]));
    torso.add(makeBox(0.032, 0.032, 0.03, '#d8d2c5', [0, 0.18, 0.152]));
  }

  // Crisp button-down shirt collar & vertical placket
  if (spec.accessories.shirtCollar) {
    torso.add(makeBox(0.13, 0.06, 0.045, spec.torsoColor, [-0.085, 0.505, 0.13], [0, 0, -0.25]));
    torso.add(makeBox(0.13, 0.06, 0.045, spec.torsoColor, [0.085, 0.505, 0.13], [0, 0, 0.25]));
    torso.add(makeBox(0.05, 0.44, 0.02, '#e8e4da', [0, 0.25, 0.138]));
  }

  // Hoodie folded hood behind neck, drawstrings, and kangaroo pocket
  if (spec.accessories.hoodieStyle) {
    torso.add(makeBox(0.36, 0.16, 0.14, spec.torsoColor, [0, 0.51, -0.15], [0.22, 0, 0]));
    torso.add(makeBox(0.32, 0.15, 0.04, spec.torsoColor, [0, 0.13, 0.148]));
    torso.add(makeBox(0.022, 0.17, 0.025, '#e8e4da', [-0.065, 0.41, 0.148]));
    torso.add(makeBox(0.022, 0.17, 0.025, '#e8e4da', [0.065, 0.41, 0.148]));
  }

  // Long noir trench/overcoat hem & open side/back flaps staying clear of seat when seated
  if (spec.accessories.longCoatHem) {
    torso.add(makeBox(0.49, 0.12, 0.3, spec.torsoColor, [0, -0.025, -0.005]));
    torso.add(makeBox(0.16, 0.15, 0.28, spec.torsoColor, [-0.17, -0.05, -0.01]));
    torso.add(makeBox(0.16, 0.15, 0.28, spec.torsoColor, [0.17, -0.05, -0.01]));
    torso.add(makeBox(0.48, 0.16, 0.06, spec.torsoColor, [0, -0.055, -0.135]));
  }

  // Cozy neck scarf wrapped around collar + hanging front end
  if (spec.accessories.scarfColor) {
    const sc = spec.accessories.scarfColor;
    torso.add(makeBox(0.34, 0.11, 0.33, sc, [0, 0.535, 0.01]));
    torso.add(makeBox(0.115, 0.34, 0.045, sc, [0.075, 0.34, 0.16], [0, 0, -0.06]));
    torso.add(makeBox(0.105, 0.22, 0.04, sc, [-0.06, 0.4, 0.158], [0, 0, 0.08]));
  }

  // Optional longer kurta hem falling slightly past waist without clipping chair seats when seated
  if (spec.accessories.longKurtaHem) {
    const hemColor = spec.accessories.innerShirtColor ?? spec.torsoColor;
    torso.add(makeBox(0.48, 0.12, 0.29, hemColor, [0, -0.03, 0]));
  }

  // Optional leather belt & brass buckle (Inspector Moreau)
  if (spec.accessories.beltColor) {
    torso.add(makeBox(0.485, 0.065, 0.305, spec.accessories.beltColor, [0, 0.04, 0]));
    torso.add(makeBox(0.095, 0.075, 0.04, '#d8ab43', [0, 0.04, 0.15]));
  }

  // Optional gold police shield badge clipped to right hip on belt
  if (spec.accessories.beltBadge) {
    torso.add(makeBox(0.078, 0.095, 0.032, '#d8ab43', [0.175, 0.04, 0.162]));
    torso.add(makeBox(0.044, 0.056, 0.036, '#1f3a6d', [0.175, 0.046, 0.164]));
  }

  // Optional amber dupatta draped over one shoulder and across chest/back
  if (spec.accessories.dupattaColor) {
    const dColor = spec.accessories.dupattaColor;
    // Front diagonal drape
    torso.add(makeBox(0.14, 0.64, 0.04, dColor, [-0.04, 0.25, 0.155], [0, 0, -0.44]));
    // Shoulder cap over left shoulder
    torso.add(makeBox(0.17, 0.055, 0.33, dColor, [-0.16, 0.525, 0]));
    // Back trailing tail
    torso.add(makeBox(0.15, 0.58, 0.04, dColor, [-0.16, 0.23, -0.155], [0, 0, 0.08]));
  }

  // Optional backpack strap & slim pack (Rohan)
  if (spec.accessories.backpackStrapColor) {
    const bColor = spec.accessories.backpackStrapColor;
    // Strap over right shoulder
    torso.add(makeBox(0.065, 0.54, 0.035, bColor, [0.16, 0.27, 0.15], [0, 0, 0.08]));
    torso.add(makeBox(0.07, 0.04, 0.32, bColor, [0.16, 0.528, 0]));
    // Small blocky backpack behind torso
    torso.add(makeBox(0.32, 0.38, 0.14, bColor, [0, 0.27, -0.2]));
  }

  // Optional crossbody shoulder bag (Red kurta preset)
  if (spec.accessories.shoulderBagColor) {
    const sColor = spec.accessories.shoulderBagColor;
    // Diagonal strap
    torso.add(makeBox(0.045, 0.62, 0.03, sColor, [0.02, 0.24, 0.152], [0, 0, 0.56]));
    torso.add(makeBox(0.045, 0.62, 0.03, sColor, [0.02, 0.24, -0.152], [0, 0, -0.56]));
    // Small leather pouch on right hip
    torso.add(makeBox(0.14, 0.17, 0.18, sColor, [0.27, 0.0, 0.0]));
  }

  // ---------------- ARMS (shoulder pivot at y = 0.45 inside torso) ----------------
  const buildArm = (side: -1 | 1, name: string): THREE.Group => {
    const arm = new THREE.Group();
    arm.name = name;
    arm.position.set(side * 0.31, 0.45, 0);

    if (spec.accessories.rolledSleeves) {
      // Upper rolled sleeve + cuff + lower exposed skin forearm
      arm.add(makeBox(0.16, 0.2, 0.17, spec.sleeveColor, [0, -0.09, 0]));
      arm.add(makeBox(0.175, 0.05, 0.185, spec.sleeveColor, [0, -0.19, 0]));
      arm.add(makeBox(0.135, 0.2, 0.14, spec.skinColor, [0, -0.29, 0]));
    } else if (spec.accessories.shortSleeves) {
      // T-shirt short sleeve + bare lower arm
      arm.add(makeBox(0.165, 0.16, 0.175, spec.sleeveColor, [0, -0.075, 0]));
      arm.add(makeBox(0.135, 0.23, 0.14, spec.skinColor, [0, -0.265, 0]));
    } else {
      arm.add(makeBox(0.155, 0.37, 0.165, spec.sleeveColor, [0, -0.18, 0]));
    }

    // Blocky hand
    arm.add(makeBox(0.135, 0.11, 0.14, spec.skinColor, [0, -0.41, 0]));

    // Optional smartphone held in Rohan's right hand
    if (side === 1 && spec.accessories.holdsPhone) {
      const phone = makeBox(0.09, 0.16, 0.025, '#1b2029', [0.01, -0.42, 0.11], [-0.45, 0, 0], {
        roughness: 0.35,
        metalness: 0.4,
      });
      const screen = makeBox(0.07, 0.125, 0.008, '#5587c4', [0.01, -0.42, 0.125], [-0.45, 0, 0], {
        emissive: '#6ea8ff',
        emissiveIntensity: 0.55,
      });
      arm.add(phone, screen);
    }

    return arm;
  };
  const armL = buildArm(-1, 'armL');
  const armR = buildArm(1, 'armR');
  torso.add(armL, armR);

  // ---------------- HEAD (big toy-like head, neck pivot at y = 0.56 inside torso) ----------------
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.56, 0);

  // Main head cube (fully matte roughness 1, metalness 0; no receiveShadow to prevent acne striping)
  const headCube = makeBox(0.42, 0.42, 0.4, spec.skinColor, [0, 0.21, 0], undefined, {
    roughness: 1,
  });
  headCube.receiveShadow = false;
  head.add(headCube);
  // Ears
  const earL = makeBox(0.06, 0.11, 0.09, spec.skinColor, [-0.23, 0.2, 0], undefined, { roughness: 1 });
  const earR = makeBox(0.06, 0.11, 0.09, spec.skinColor, [0.23, 0.2, 0], undefined, { roughness: 1 });
  earL.receiveShadow = false;
  earR.receiveShadow = false;
  head.add(earL, earR);
  // Eyes, eyebrows, small nose & subtle mouth block facing +Z
  head.add(makeBox(0.055, 0.06, 0.03, '#17181d', [-0.09, 0.23, 0.205], undefined, { roughness: 1 }));
  head.add(makeBox(0.055, 0.06, 0.03, '#17181d', [0.09, 0.23, 0.205], undefined, { roughness: 1 }));
  head.add(makeHairBox(0.088, 0.026, 0.028, spec.hairColor, [-0.09, 0.285, 0.206]));
  head.add(makeHairBox(0.088, 0.026, 0.028, spec.hairColor, [0.09, 0.285, 0.206]));
  head.add(makeBox(0.065, 0.07, 0.055, spec.skinColor, [0, 0.17, 0.215], undefined, { roughness: 1 }));
  if (!spec.accessories.moustache) {
    head.add(makeBox(0.115, 0.024, 0.028, '#6a3f37', [0, 0.105, 0.206]));
  }

  // ---------------- HAIR (matte Lambert material so black hair never turns orange under warm lamps) ----------------
  const hair = new THREE.Group();
  hair.name = 'hair';

  switch (spec.hairStyle) {
    case 'inspector-grey-temples': {
      // Depth 0.44 at z = -0.006 keeps the hair front face 1.4 cm proud of headCube (+0.20) to prevent z-fighting stripes.
      hair.add(makeHairBox(0.44, 0.14, 0.44, spec.hairColor, [0, 0.36, -0.006]));
      hair.add(makeHairBox(0.44, 0.22, 0.12, spec.hairColor, [0, 0.24, -0.17]));
      const grey = spec.templeGreyColor ?? '#b8c0cc';
      // Signature grey hair blocks at both temples
      hair.add(makeHairBox(0.05, 0.13, 0.15, grey, [-0.215, 0.24, 0.02]));
      hair.add(makeHairBox(0.05, 0.13, 0.15, grey, [0.215, 0.24, 0.02]));
      // Salt-and-pepper crown, side, and back flecks seated cleanly above the hair surface (no z-fighting / no self-shadowing)
      if (spec.accessories.saltAndPepperHair) {
        const flecks = [
          makeHairBox(0.14, 0.016, 0.12, '#626975', [-0.11, 0.439, 0.05]),
          makeHairBox(0.12, 0.016, 0.1, '#717987', [0.09, 0.439, -0.02]),
          makeHairBox(0.11, 0.016, 0.11, '#585f6b', [0.02, 0.439, 0.11]),
          makeHairBox(0.12, 0.07, 0.024, '#6d7582', [-0.11, 0.29, -0.242]),
          makeHairBox(0.1, 0.06, 0.024, '#5e6572', [0.1, 0.22, -0.242]),
        ];
        for (const fleck of flecks) {
          fleck.castShadow = false;
          fleck.receiveShadow = false;
          hair.add(fleck);
        }
      }
      break;
    }
    case 'messy-blocks': {
      // Rohan: uneven messy blocks on top & sides
      hair.add(makeHairBox(0.44, 0.14, 0.42, spec.hairColor, [0, 0.38, -0.01]));
      hair.add(makeHairBox(0.44, 0.24, 0.12, spec.hairColor, [0, 0.26, -0.17]));
      hair.add(makeHairBox(0.16, 0.1, 0.18, spec.hairColor, [-0.1, 0.47, 0.08], [0.1, 0, -0.18]));
      hair.add(makeHairBox(0.15, 0.11, 0.16, spec.hairColor, [0.09, 0.46, 0.02], [-0.1, 0, 0.2]));
      hair.add(makeHairBox(0.14, 0.09, 0.14, spec.hairColor, [0, 0.45, -0.1], [0.14, 0, 0.1]));
      hair.add(makeHairBox(0.11, 0.09, 0.08, spec.hairColor, [-0.12, 0.36, 0.2], [0, 0, -0.2]));
      hair.add(makeHairBox(0.1, 0.08, 0.08, spec.hairColor, [0.08, 0.36, 0.205], [0, 0, 0.15]));
      break;
    }
    case 'long-bob': {
      // Amber dupatta: long matte black hair with a thick curtain block hanging down to the shoulders
      hair.add(makeHairBox(0.45, 0.14, 0.43, spec.hairColor, [0, 0.38, -0.01]));
      // Long rear hair block extending past the neck down to shoulder level
      hair.add(makeHairBox(0.45, 0.58, 0.13, spec.hairColor, [0, 0.12, -0.19]));
      // Side locks framing face down past jaw
      hair.add(makeHairBox(0.085, 0.38, 0.22, spec.hairColor, [-0.22, 0.16, -0.02]));
      hair.add(makeHairBox(0.085, 0.38, 0.22, spec.hairColor, [0.22, 0.16, -0.02]));
      // Top bangs
      hair.add(makeHairBox(0.38, 0.08, 0.08, spec.hairColor, [0, 0.35, 0.185]));
      break;
    }
    case 'short-crop': {
      hair.add(makeHairBox(0.44, 0.12, 0.42, spec.hairColor, [0, 0.39, -0.01]));
      hair.add(makeHairBox(0.44, 0.18, 0.1, spec.hairColor, [0, 0.28, -0.175]));
      hair.add(makeHairBox(0.28, 0.07, 0.16, spec.hairColor, [0.04, 0.45, 0.08], [0, 0, -0.1]));
      break;
    }
    case 'high-bun': {
      hair.add(makeHairBox(0.44, 0.14, 0.42, spec.hairColor, [0, 0.38, -0.01]));
      hair.add(makeHairBox(0.44, 0.28, 0.12, spec.hairColor, [0, 0.24, -0.17]));
      hair.add(makeHairCyl(0.11, 0.12, 0.14, 7, spec.hairColor, [0, 0.47, -0.12], [0.2, 0, 0]));
      hair.add(makeHairBox(0.38, 0.07, 0.06, spec.hairColor, [0, 0.35, 0.19]));
      break;
    }
    case 'short': {
      hair.add(makeHairBox(0.44, 0.13, 0.42, spec.hairColor, [0, 0.39, -0.01]));
      hair.add(makeHairBox(0.44, 0.2, 0.11, spec.hairColor, [0, 0.27, -0.175]));
      hair.add(makeHairBox(0.3, 0.075, 0.16, spec.hairColor, [0.04, 0.455, 0.08], [0, 0, -0.09]));
      hair.add(makeHairBox(0.055, 0.12, 0.16, spec.hairColor, [-0.215, 0.29, -0.01]));
      hair.add(makeHairBox(0.055, 0.12, 0.16, spec.hairColor, [0.215, 0.29, -0.01]));
      break;
    }
    case 'buzz': {
      hair.add(makeHairBox(0.43, 0.075, 0.41, spec.hairColor, [0, 0.4, -0.005]));
      hair.add(makeHairBox(0.43, 0.15, 0.08, spec.hairColor, [0, 0.305, -0.175]));
      hair.add(makeHairBox(0.04, 0.09, 0.16, spec.hairColor, [-0.205, 0.32, -0.02]));
      hair.add(makeHairBox(0.04, 0.09, 0.16, spec.hairColor, [0.205, 0.32, -0.02]));
      break;
    }
    case 'curly': {
      // Chunky uneven curly crown & side curls
      hair.add(makeHairBox(0.45, 0.14, 0.43, spec.hairColor, [0, 0.38, -0.01]));
      hair.add(makeHairBox(0.46, 0.26, 0.14, spec.hairColor, [0, 0.25, -0.18]));
      hair.add(makeHairBox(0.17, 0.14, 0.17, spec.hairColor, [-0.14, 0.47, 0.08], [0.1, 0, -0.15]));
      hair.add(makeHairBox(0.18, 0.15, 0.18, spec.hairColor, [0.02, 0.49, 0.04], [-0.08, 0.12, 0.06]));
      hair.add(makeHairBox(0.16, 0.13, 0.16, spec.hairColor, [0.16, 0.46, 0.07], [0.08, 0, 0.18]));
      hair.add(makeHairBox(0.18, 0.14, 0.17, spec.hairColor, [-0.11, 0.47, -0.11], [-0.1, 0, -0.1]));
      hair.add(makeHairBox(0.17, 0.14, 0.17, spec.hairColor, [0.12, 0.47, -0.1], [0.1, 0, 0.12]));
      hair.add(makeHairBox(0.11, 0.2, 0.2, spec.hairColor, [-0.23, 0.28, -0.02]));
      hair.add(makeHairBox(0.11, 0.2, 0.2, spec.hairColor, [0.23, 0.28, -0.02]));
      break;
    }
    case 'long': {
      hair.add(makeHairBox(0.45, 0.14, 0.43, spec.hairColor, [0, 0.38, -0.01]));
      hair.add(makeHairBox(0.45, 0.58, 0.13, spec.hairColor, [0, 0.12, -0.19]));
      hair.add(makeHairBox(0.085, 0.4, 0.22, spec.hairColor, [-0.22, 0.16, -0.02]));
      hair.add(makeHairBox(0.085, 0.4, 0.22, spec.hairColor, [0.22, 0.16, -0.02]));
      hair.add(makeHairBox(0.38, 0.08, 0.08, spec.hairColor, [0, 0.35, 0.185]));
      break;
    }
    case 'ponytail': {
      hair.add(makeHairBox(0.44, 0.14, 0.42, spec.hairColor, [0, 0.38, -0.01]));
      hair.add(makeHairBox(0.44, 0.26, 0.12, spec.hairColor, [0, 0.25, -0.17]));
      hair.add(makeHairBox(0.38, 0.075, 0.065, spec.hairColor, [0, 0.35, 0.188]));
      // Hair tie + blocky hanging ponytail at back of head
      hair.add(makeBox(0.12, 0.06, 0.08, '#f2b33d', [0, 0.3, -0.24]));
      hair.add(makeHairBox(0.14, 0.36, 0.12, spec.hairColor, [0, 0.12, -0.29], [0.16, 0, 0]));
      break;
    }
    case 'bald': {
      // Clean bare scalp — intentionally no hair blocks.
      break;
    }
  }
  head.add(hair);

  // ---------------- HEAD ACCESSORIES ----------------
  if (spec.accessories.eyeGlasses) {
    const frameColor = '#1e222b';
    head.add(makeBox(0.135, 0.085, 0.028, frameColor, [-0.095, 0.23, 0.214]));
    head.add(makeBox(0.135, 0.085, 0.028, frameColor, [0.095, 0.23, 0.214]));
    head.add(makeBox(0.055, 0.024, 0.028, frameColor, [0, 0.235, 0.214]));
    // Temple arms extending back toward ears
    head.add(makeBox(0.024, 0.024, 0.22, frameColor, [-0.215, 0.235, 0.1]));
    head.add(makeBox(0.024, 0.024, 0.22, frameColor, [0.215, 0.235, 0.1]));
    // Subtle reflective lenses
    head.add(makeBox(0.095, 0.055, 0.032, '#9ec4e8', [-0.095, 0.23, 0.215], undefined, {
      roughness: 0.18,
      metalness: 0.55,
    }));
    head.add(makeBox(0.095, 0.055, 0.032, '#9ec4e8', [0.095, 0.23, 0.215], undefined, {
      roughness: 0.18,
      metalness: 0.55,
    }));
  }

  if (spec.accessories.earringsColor) {
    const eColor = spec.accessories.earringsColor;
    head.add(
      makeBox(0.038, 0.068, 0.038, eColor, [-0.245, 0.125, 0.01], undefined, {
        roughness: 0.25,
        metalness: 0.78,
      })
    );
    head.add(
      makeBox(0.038, 0.068, 0.038, eColor, [0.245, 0.125, 0.01], undefined, {
        roughness: 0.25,
        metalness: 0.78,
      })
    );
  }

  if (spec.accessories.casualCapColor) {
    const capColor = spec.accessories.casualCapColor;
    const capGroup = new THREE.Group();
    capGroup.name = 'casualCap';
    capGroup.add(makeBox(0.46, 0.13, 0.44, capColor, [0, 0.455, -0.01]));
    capGroup.add(makeBox(0.06, 0.025, 0.06, '#f2b33d', [0, 0.525, -0.01]));
    capGroup.add(makeBox(0.42, 0.032, 0.22, capColor, [0, 0.395, 0.25], [0.08, 0, 0]));
    accessories.add(capGroup);
  }
  if (spec.accessories.moustache) {
    // Thick black Inspector Deshmukh moustache
    head.add(makeBox(0.22, 0.065, 0.055, '#151414', [0, 0.11, 0.218]));
    head.add(makeBox(0.06, 0.05, 0.05, '#151414', [-0.12, 0.095, 0.215], [0, 0, 0.3]));
    head.add(makeBox(0.06, 0.05, 0.05, '#151414', [0.12, 0.095, 0.215], [0, 0, -0.3]));
  }

  if (spec.accessories.foreheadGlasses) {
    // Reading glasses pushed up onto his forehead
    const frameColor = '#272a33';
    head.add(makeBox(0.12, 0.065, 0.03, frameColor, [-0.095, 0.34, 0.215]));
    head.add(makeBox(0.12, 0.065, 0.03, frameColor, [0.095, 0.34, 0.215]));
    head.add(makeBox(0.05, 0.022, 0.03, frameColor, [0, 0.34, 0.215]));
    // Subtle reflective lens sheen
    head.add(makeBox(0.085, 0.038, 0.034, '#a6c6e8', [-0.095, 0.34, 0.216], undefined, {
      roughness: 0.2,
      metalness: 0.55,
    }));
    head.add(makeBox(0.085, 0.038, 0.034, '#a6c6e8', [0.095, 0.34, 0.216], undefined, {
      roughness: 0.2,
      metalness: 0.55,
    }));
  }

  if (spec.accessories.policeCap) {
    const capColor = spec.accessories.capColor ?? '#aa935c';
    const badgeColor = spec.accessories.badgeColor ?? '#f2b33d';
    const capGroup = new THREE.Group();
    capGroup.name = 'policeCap';
    // Main khaki crown
    capGroup.add(makeBox(0.47, 0.12, 0.45, capColor, [0, 0.45, 0]));
    // Peaked top band
    capGroup.add(makeBox(0.44, 0.06, 0.42, '#8b7749', [0, 0.4, 0]));
    // Dark shiny visor brim
    capGroup.add(makeBox(0.44, 0.035, 0.22, '#1c1d22', [0, 0.385, 0.24], [0.12, 0, 0]));
    // Small gold Pune Police cap badge
    capGroup.add(
      makeBox(0.075, 0.075, 0.03, badgeColor, [0, 0.46, 0.232], undefined, {
        roughness: 0.3,
        metalness: 0.72,
      })
    );
    accessories.add(capGroup);
  }

  head.add(accessories);
  torso.add(head);
  group.add(torso);

  // Sanity guard so standing shoe bottoms always sit dead-flush at local y = 0.000.
  const footOffset = computeCharacterFootOffset(group);
  if (Math.abs(footOffset) > 0.001) {
    legL.position.y += footOffset;
    legR.position.y += footOffset;
    torso.position.y += footOffset;
  }

  return {
    group,
    parts: {
      head,
      hair,
      torso,
      armL,
      armR,
      legL,
      legR,
      accessories,
    },
    dispose: () => {
      for (const geo of geometries) {
        geo.dispose();
      }
      for (const mat of materials) {
        mat.dispose();
      }
    },
  };
}
