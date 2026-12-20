/**
 * Procedural Character Animation (`client/src/characters/animateCharacter.ts`)
 *
 * Feature:
 *   Drives smooth, lightweight procedural animations (`idle`, `walk`, `sit`, `talk`)
 *   on the named parts returned by `buildCharacter(spec)` with zero keyframes or assets.
 *
 * Use cases:
 *   - Gentle breathing & occasional head turns in `idle`.
 *   - Foot tapping & periodic phone checks for Rohan when `fidget: true`.
 *   - Speed-matched arm/leg swing cycles during `walk`.
 *   - Clean seated pose on benches and interrogation chairs during `sit`.
 *   - Audio-level-driven head nods and hand gestures during `talk`.
 */

import {
  CHARACTER_SEATED_HIP_Y,
  CHARACTER_STANDING_HIP_Y,
} from './buildCharacter.js';
import type { BuiltCharacter, CharacterAnimationState } from './characterTypes.js';

/** Linearly interpolates angle/scalar toward `target` with frame-rate-independent smoothing. */
function damp(current: number, target: number, alpha: number): number {
  return current + (target - current) * alpha;
}

/**
 * Advances one frame of procedural animation on a blocky character rig.
 * Keeps feet flush on local `y = 0` when standing and thigh undersides flush on
 * local `y = 0` (exact chair/bench top surface) when seated.
 *
 * @param character - Rig handle built by `buildCharacter(spec)`.
 * @param state - Desired animation mode, movement speed, audio level, fidget, and snap flags.
 * @param elapsedTime - Continuous clock time in seconds.
 * @param dt - Clamped frame delta in seconds.
 */
export function updateCharacterAnimation(
  character: BuiltCharacter,
  state: CharacterAnimationState,
  elapsedTime: number,
  dt: number
): void {
  const { head, torso, armL, armR, legL, legR } = character.parts;
  const alpha = state.snap ? 1 : Math.min(1, Math.max(0.08, dt * 11));

  // Default targets (standing relaxed neutral, feet at exact y = 0.000).
  let hipY = CHARACTER_STANDING_HIP_Y;
  let torsoPosY = CHARACTER_STANDING_HIP_Y;
  let torsoScaleY = 1 + Math.sin(elapsedTime * 2.1) * 0.022;
  let torsoRotX = 0;

  let headRotX = 0;
  let headRotY = 0;
  let headRotZ = 0;

  let armLRotX = 0.05;
  let armLRotZ = 0.06;
  let armRRotX = 0.05;
  let armRRotZ = -0.06;

  let legLRotX = 0;
  let legRRotX = 0;

  switch (state.mode) {
    case 'idle': {
      // Gentle breathing + occasional slow head look-around.
      const lookWave = Math.sin(elapsedTime * 0.55);
      headRotY = lookWave > 0.65 ? (lookWave - 0.65) * 0.72 : lookWave < -0.65 ? (lookWave + 0.65) * 0.72 : 0;
      armLRotX = Math.sin(elapsedTime * 1.4) * 0.05;
      armRRotX = -Math.sin(elapsedTime * 1.4) * 0.05;

      if (state.fidget) {
        // Subtle right-foot tap without dropping sole below floor y = 0.
        legRRotX = -Math.max(0, Math.sin(elapsedTime * 6.5)) * 0.1;
        // Periodic phone check gesture.
        const phoneCycle = Math.sin(elapsedTime * 0.85);
        if (phoneCycle > 0.25) {
          armRRotX = -0.85;
          armRRotZ = -0.18;
          headRotX = 0.28;
        }
      }
      break;
    }

    case 'walk': {
      const speed = Math.max(0.6, state.speed ?? 3.2);
      const phase = elapsedTime * speed * 2.55;
      const swing = Math.min(0.68, 0.26 + speed * 0.11);

      legLRotX = Math.sin(phase) * swing;
      legRRotX = -Math.sin(phase) * swing;
      armLRotX = -Math.sin(phase) * swing * 0.82;
      armRRotX = Math.sin(phase) * swing * 0.82;

      // Subtle upward bounce so shoes lift slightly on stride and never sink below y = 0.
      const bounce = Math.abs(Math.sin(phase)) * 0.03;
      hipY = CHARACTER_STANDING_HIP_Y + bounce;
      torsoPosY = CHARACTER_STANDING_HIP_Y + bounce;
      torsoScaleY = 1 + Math.sin(phase * 2) * 0.015;
      torsoRotX = 0.06;
      headRotX = -0.04;
      break;
    }

    case 'sit': {
      // Hips & torso drop together so thigh undersides rest flush at local y = 0.000 (seat top).
      hipY = CHARACTER_SEATED_HIP_Y;
      torsoPosY = CHARACTER_SEATED_HIP_Y;
      legLRotX = -1.5;
      legRRotX = -1.5;
      armLRotX = -0.48;
      armRRotX = -0.48;
      armLRotZ = 0.08;
      armRRotZ = -0.08;

      // Subtle breathing & occasional head glance.
      const glance = Math.sin(elapsedTime * 0.6);
      headRotY = glance > 0.55 ? (glance - 0.55) * 0.5 : glance < -0.55 ? (glance + 0.55) * 0.5 : 0;

      if (state.leanIn) {
        torsoRotX = 0.17;
        headRotX = -0.1;
        armLRotX = -0.72;
        armRRotX = -0.72;
      }

      if (state.fidget) {
        // Gentle leg tap pitched slightly upward so thighs never clip downward into the seat plank.
        legRRotX = -1.5 - Math.max(0, Math.sin(elapsedTime * 6.8)) * 0.12;
        const phoneCycle = Math.sin(elapsedTime * 0.9);
        if (phoneCycle > 0.1) {
          armRRotX = -1.05;
          armRRotZ = -0.22;
          headRotX = 0.26;
          headRotY = -0.14;
        }
      }
      break;
    }

    case 'talk': {
      const level = Math.min(1, Math.max(0, state.audioLevel ?? 0.5));
      const amp = 0.25 + level * 0.75;

      if (state.seated) {
        hipY = CHARACTER_SEATED_HIP_Y;
        torsoPosY = CHARACTER_SEATED_HIP_Y;
        legLRotX = -1.5;
        legRRotX = -1.5;
      }

      // Expressive head nods scaled directly by output audio intensity.
      headRotX = Math.sin(elapsedTime * 7.8) * 0.16 * amp;
      headRotY = Math.sin(elapsedTime * 3.1) * 0.14 * amp;
      headRotZ = Math.cos(elapsedTime * 4.4) * 0.07 * amp;

      // Small alternating hand gestures.
      armLRotX = (state.seated ? -0.68 : -0.35) + Math.sin(elapsedTime * 6.2) * 0.28 * amp;
      armRRotX = (state.seated ? -0.78 : -0.45) + Math.cos(elapsedTime * 5.4) * 0.34 * amp;
      armLRotZ = 0.14 + Math.sin(elapsedTime * 4.8) * 0.12 * amp;
      armRRotZ = -0.16 - Math.cos(elapsedTime * 5.1) * 0.12 * amp;

      if (state.leanIn) {
        torsoRotX = state.seated ? 0.17 : 0.13;
      }

      torsoScaleY = 1 + Math.sin(elapsedTime * 3.8) * (0.02 + level * 0.02);
      break;
    }
  }

  // Optional table-lean stance: torso pitched forward, both hands braced on the table edge.
  if (state.tableLean && state.mode !== 'walk') {
    torsoRotX = 0.34;
    headRotX = -0.22;
    armLRotX = state.mode === 'talk' ? -0.95 + Math.sin(elapsedTime * 5.2) * 0.14 : -1.02;
    armRRotX = state.mode === 'talk' ? -0.95 + Math.cos(elapsedTime * 4.8) * 0.14 : -1.02;
    armLRotZ = 0.18;
    armRRotZ = -0.18;
  }

  // Calm seated pose: occasional gentle right-hand double-tap toward the case file (~every 6 s).
  if (state.tapFile && state.mode === 'sit') {
    const cycle = elapsedTime % 6.0;
    if (cycle > 3.6 && cycle < 4.55) {
      const tapWave = Math.abs(Math.sin((cycle - 3.6) * 7.2));
      armRRotX = -0.62 - tapWave * 0.24;
      armRRotZ = -0.14;
      headRotX = 0.14;
      headRotY = -0.12;
    }
  }

  // Suspicious (30+): standing upright behind his chair, resting both hands calmly on the backrest top.
  if (state.chairRest && state.mode !== 'walk') {
    torsoRotX = 0.08;
    headRotX = -0.04;
    armLRotX = state.mode === 'talk' ? -0.82 + Math.sin(elapsedTime * 4.6) * 0.1 : -0.78;
    armRRotX = state.mode === 'talk' ? -0.82 + Math.cos(elapsedTime * 4.3) * 0.1 : -0.78;
    armLRotZ = 0.16;
    armRRotZ = -0.16;
  }

  // Angry (60+): standing behind his chair, leaning firmly forward over the backrest toward the player.
  if (state.chairLean && state.mode !== 'walk') {
    torsoRotX = 0.28;
    headRotX = -0.18;
    armLRotX = state.mode === 'talk' ? -1.02 + Math.sin(elapsedTime * 5.2) * 0.14 : -0.96;
    armRRotX = state.mode === 'talk' ? -1.02 + Math.cos(elapsedTime * 4.8) * 0.14 : -0.96;
    armLRotZ = 0.2;
    armRRotZ = -0.2;
  }

  // Optional Checkpoint 5B detail: Inspector occasionally glances straight at the West mirror.
  if (state.glanceAtMirror && state.mode !== 'walk') {
    const mirrorPhase = elapsedTime % 11;
    if (mirrorPhase > 6.5 && mirrorPhase < 9.0) {
      headRotY = -1.28;
      headRotX = -0.04;
    }
  }

  torso.position.y = damp(torso.position.y, torsoPosY, alpha);
  torso.scale.y = damp(torso.scale.y, torsoScaleY, alpha);
  torso.rotation.x = damp(torso.rotation.x, torsoRotX, alpha);

  head.rotation.x = damp(head.rotation.x, headRotX, alpha);
  head.rotation.y = damp(head.rotation.y, headRotY, alpha);
  head.rotation.z = damp(head.rotation.z, headRotZ, alpha);

  armL.rotation.x = damp(armL.rotation.x, armLRotX, alpha);
  armL.rotation.z = damp(armL.rotation.z, armLRotZ, alpha);
  armR.rotation.x = damp(armR.rotation.x, armRRotX, alpha);
  armR.rotation.z = damp(armR.rotation.z, armRRotZ, alpha);

  legL.position.y = damp(legL.position.y, hipY, alpha);
  legR.position.y = damp(legR.position.y, hipY, alpha);
  legL.rotation.x = damp(legL.rotation.x, legLRotX, alpha);
  legR.rotation.x = damp(legR.rotation.x, legRRotX, alpha);
}
