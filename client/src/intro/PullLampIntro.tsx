/**
 * Pull-the-Lamp Intro Sequence (`client/src/intro/PullLampIntro.tsx`)
 *
 * Feature:
 *   Interactive dark-room opening sequence played once per browser session before
 *   the Title screen. Displays a single unlit pendant lamp hanging dead centre
 *   from the ceiling (no separate pull cord). Dragging or clicking the lamp
 *   stretches its wire up to 80 px, snaps it back with a mechanical switch click,
 *   sputters on with 3 dim flickers and a damped 8° pendulum swing, sweeps a warm
 *   amber light cone across the room, and reveals the credits and title stack.
 *
 * Use cases:
 *   - Set the police-noir atmosphere immediately on launch.
 *   - Unlock browser Web Audio cleanly via the player's first interaction.
 *   - Skip automatically on `?test=1` and repeat sessions; `Esc` skips anytime.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { CONFIG } from '../../../shared/config.js';
import { resumeSharedAudioContext } from '../audio/sharedAudioContext.js';
import { logCall } from '../utils/logger.js';
import { IntroAudioEngine } from './introAudio.js';

/** Exact copy displayed during the choreographed amber-cone reveal. */
const CREDITS_TEXT = 'ALIBI INC. PRESENTS · A GAME BY MEGHANA AGNUR';
const TITLE_TEXT = "YOU'RE THE SUSPECT";
const CASE_TEXT = 'CASE 1503 · PARIS';

type IntroStage = 'idle' | 'pulling' | 'click-pull' | 'lit' | 'in' | 'exiting';

interface PullLampIntroProps {
  /** Invoked once the intro completes naturally (`handoff = true`) or is skipped (`false`). */
  onComplete: (handoff?: boolean) => void;
}

/**
 * Evaluates the 3-flicker brightness curve (0..1) over the startup buzz duration.
 *
 * @param elapsedMs - Milliseconds elapsed since the lamp snapped back up.
 * @returns Brightness factor in `[0, 1]`.
 */
function computeFlickerBrightness(elapsedMs: number): number {
  const duration = CONFIG.INTRO.FLICKER_DURATION_MS;
  if (elapsedMs < 0) return 0;
  if (elapsedMs < 80) return 0.28;
  if (elapsedMs < 170) return 0.04;
  if (elapsedMs < 300) return 0.58;
  if (elapsedMs < 410) return 0.08;
  if (elapsedMs < 520) return 0.38;
  if (elapsedMs < 620) return 0.15;
  if (elapsedMs < duration) {
    const progress = (elapsedMs - 620) / Math.max(1, duration - 620);
    return 0.15 + progress * 0.85;
  }
  return 1;
}

/**
 * Renders the full-viewport interactive Pull-the-Lamp intro sequence.
 *
 * @param props - Completion callback transitioning to the Title screen.
 * @returns Full-screen intro JSX element.
 */
export function PullLampIntro({ onComplete }: PullLampIntroProps) {
  const [stage, setStage] = useState<IntroStage>('idle');
  const [showClickStamp, setShowClickStamp] = useState(false);
  const [creditsCount, setCreditsCount] = useState(0);
  const [showCreditsCaret, setShowCreditsCaret] = useState(false);
  const [showTitle, setShowTitle] = useState(false);
  const [showCase, setShowCase] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef<IntroStage>('idle');
  stageRef.current = stage;

  const audioRef = useRef<IntroAudioEngine | null>(null);
  const rigRef = useRef<HTMLDivElement | null>(null);
  const wireRef = useRef<HTMLDivElement | null>(null);
  const coneRef = useRef<HTMLDivElement | null>(null);
  const bulbRef = useRef<SVGRectElement | null>(null);
  const bulbGlowRef = useRef<HTMLDivElement | null>(null);
  const shadeLitRef = useRef<SVGPathElement | null>(null);
  const floorPoolRef = useRef<HTMLDivElement | null>(null);
  const lampBtnRef = useRef<HTMLButtonElement | null>(null);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startX: number;
    pullPx: number;
    maxPullPx: number;
    dragAngleDeg: number;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    startX: 0,
    pullPx: 0,
    maxPullPx: 0,
    dragAngleDeg: 0,
  });

  const physicsRef = useRef<{
    mountMs: number;
    releaseMs: number;
    clickPullStartMs: number;
    startPullPx: number;
    swingSign: number;
    triggered: boolean;
  }>({
    mountMs: 0,
    releaseMs: 0,
    clickPullStartMs: 0,
    startPullPx: 0,
    swingSign: 1,
    triggered: false,
  });

  const timersRef = useRef<number[]>([]);
  const finishedRef = useRef(false);
  const exitingRef = useRef(false);

  const clearScheduledTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  const finishImmediately = useCallback(
    (reason: string, handoff = false) => {
      if (finishedRef.current) {
        return;
      }
      finishedRef.current = true;
      logCall('PullLampIntro.finishImmediately', { reason, handoff });
      void resumeSharedAudioContext('intro-exit');
      clearScheduledTimers();
      audioRef.current?.fadeOutAndDispose();
      onComplete(handoff);
    },
    [clearScheduledTimers, onComplete]
  );

  const beginExitFade = useCallback(
    (reason: string) => {
      if (exitingRef.current || finishedRef.current) {
        return;
      }
      exitingRef.current = true;
      logCall('PullLampIntro.beginExitFade', { reason });
      void resumeSharedAudioContext('intro-exit');
      clearScheduledTimers();
      setStage('exiting');
      audioRef.current?.fadeOutAndDispose();
      scheduleTimeout(() => finishImmediately(reason, true), CONFIG.INTRO.EXIT_FADE_MS);
    },
    [clearScheduledTimers, finishImmediately, scheduleTimeout]
  );

  /**
   * Fires the snap-back click, startup flicker buzz, damped pendulum swing,
   * and choreographed amber-cone reveal sequence.
   */
  const triggerLampIgnition = useCallback(
    (fromPullPx: number, preferredSign: number) => {
      if (physicsRef.current.triggered || exitingRef.current || finishedRef.current) {
        return;
      }
      physicsRef.current.triggered = true;
      physicsRef.current.releaseMs = performance.now();
      physicsRef.current.startPullPx = fromPullPx;
      physicsRef.current.swingSign = preferredSign >= 0 ? 1 : -1;

      logCall('PullLampIntro.triggerLampIgnition', {
        fromPullPx: Math.round(fromPullPx),
        swingSign: physicsRef.current.swingSign,
      });

      setStage('lit');
      setShowClickStamp(true);
      scheduleTimeout(() => setShowClickStamp(false), 580);

      audioRef.current?.playPullClick();
      audioRef.current?.playFlickerBuzz();

      // Stage 1: typewriter credits line inside the warm amber cone
      scheduleTimeout(() => {
        setShowCreditsCaret(true);
        const total = CREDITS_TEXT.length;
        const stepMs = Math.max(12, Math.floor(CONFIG.INTRO.CREDITS_TYPE_MS / total));
        for (let i = 1; i <= total; i += 1) {
          scheduleTimeout(() => {
            setCreditsCount(i);
            if (i === total) {
              scheduleTimeout(() => setShowCreditsCaret(false), 450);
            }
          }, i * stepMs);
        }
      }, CONFIG.INTRO.CREDITS_DELAY_MS);

      // Stage 2: big Oswald title fade-up
      scheduleTimeout(() => {
        setShowTitle(true);
      }, CONFIG.INTRO.TITLE_DELAY_MS);

      // Stage 3: red case stamp line
      scheduleTimeout(() => {
        setShowCase(true);
      }, CONFIG.INTRO.CASE_DELAY_MS);

      // Stage 4: "In" phase — camera drift, darker vignette, Gemini line, PRESS ANY KEY
      scheduleTimeout(() => {
        if (exitingRef.current || finishedRef.current) {
          return;
        }
        logCall('PullLampIntro.enterInPhase', {});
        setStage('in');
        scheduleTimeout(
          () => beginExitFade('auto-advance'),
          CONFIG.INTRO.AUTO_ADVANCE_MS
        );
      }, CONFIG.INTRO.IN_PHASE_DELAY_MS);
    },
    [beginExitFade, scheduleTimeout]
  );

  /** Starts the short automatic downward yank when the user clicks or presses Enter/Space. */
  const startClickPull = useCallback(() => {
    if (
      physicsRef.current.triggered ||
      stageRef.current === 'click-pull' ||
      exitingRef.current
    ) {
      return;
    }
    logCall('PullLampIntro.startClickPull', {});
    audioRef.current?.unlockAndBoostHum();
    physicsRef.current.clickPullStartMs = performance.now();
    setStage('click-pull');
  }, []);

  /** Mount Web Audio engine silently and clean up all resources on unmount. */
  useEffect(() => {
    logCall('PullLampIntro.mount', {});
    const audio = new IntroAudioEngine();
    audioRef.current = audio;
    audio.tryStartAmbientHum();
    physicsRef.current.mountMs = performance.now();

    return () => {
      clearScheduledTimers();
      audio.fadeOutAndDispose();
      audioRef.current = null;
    };
  }, [clearScheduledTimers]);

  /** 60fps requestAnimationFrame loop driving lamp stretch, pendulum swing, flicker & floor pool. */
  useEffect(() => {
    let rafId = 0;

    const tick = (now: number) => {
      const rigEl = rigRef.current;
      const wireEl = wireRef.current;
      const coneEl = coneRef.current;
      const bulbEl = bulbRef.current;
      const bulbGlowEl = bulbGlowRef.current;
      const shadeLitEl = shadeLitRef.current;
      const floorPoolEl = floorPoolRef.current;

      const currentStage = stageRef.current;
      const phys = physicsRef.current;
      const drag = dragStateRef.current;

      let angleDeg = 0;
      let pullPx = 0;
      let brightness = 0;

      if (currentStage === 'idle') {
        const tSec = (now - phys.mountMs) / 1000;
        angleDeg = Math.sin(tSec * 0.85) * CONFIG.INTRO.IDLE_DRIFT_DEG;
        pullPx = 0;
        brightness = 0;
      } else if (currentStage === 'pulling') {
        angleDeg = drag.dragAngleDeg;
        pullPx = drag.pullPx;
        brightness = 0;
      } else if (currentStage === 'click-pull') {
        const elapsed = now - phys.clickPullStartMs;
        const t = Math.min(1, elapsed / CONFIG.INTRO.CLICK_PULL_MS);
        const eased = 1 - (1 - t) * (1 - t);
        pullPx = eased * CONFIG.INTRO.CLICK_PULL_PX;
        angleDeg = Math.sin(t * Math.PI) * 0.9;
        brightness = 0;
        if (elapsed >= CONFIG.INTRO.CLICK_PULL_MS) {
          triggerLampIgnition(CONFIG.INTRO.CLICK_PULL_PX, 1);
        }
      } else {
        // Lit, In, or Exiting: damped pendulum swing + vertical spring-back + flicker curve
        const elapsedMs = Math.max(0, now - phys.releaseMs);
        const tSec = elapsedMs / 1000;

        const rawAngle =
          phys.swingSign *
          CONFIG.INTRO.INITIAL_SWING_DEG *
          Math.exp(-CONFIG.INTRO.SWING_DAMPING * tSec) *
          Math.cos(CONFIG.INTRO.SWING_OMEGA_RAD_S * tSec);
        angleDeg = Math.abs(rawAngle) < 0.04 && tSec > 1.2 ? 0 : rawAngle;

        if (tSec < 0.42) {
          const spring =
            phys.startPullPx * Math.exp(-13 * tSec) * Math.cos(22 * tSec);
          pullPx = Math.max(-6, spring);
        } else {
          pullPx = 0;
        }

        brightness = computeFlickerBrightness(elapsedMs);
      }

      if (rigEl) {
        rigEl.style.transform = `translateX(-50%) rotate(${angleDeg.toFixed(3)}deg)`;
      }
      if (wireEl) {
        wireEl.style.setProperty('--intro-pull-px', `${pullPx.toFixed(2)}px`);
      }
      if (coneEl) {
        coneEl.style.opacity = brightness.toFixed(3);
      }
      if (bulbEl) {
        bulbEl.style.opacity = Math.max(0.08, brightness).toFixed(3);
        bulbEl.setAttribute(
          'fill',
          brightness > 0.02 ? '#F2B33D' : '#181c26'
        );
      }
      if (bulbGlowEl) {
        bulbGlowEl.style.opacity = brightness.toFixed(3);
      }
      if (shadeLitEl) {
        shadeLitEl.style.opacity = (brightness * 0.9).toFixed(3);
      }
      if (floorPoolEl) {
        const angleRad = (angleDeg * Math.PI) / 180;
        const poolShiftPx = -Math.sin(angleRad) * 280;
        floorPoolEl.style.transform = `translateX(calc(-50% + ${poolShiftPx.toFixed(1)}px))`;
        floorPoolEl.style.opacity = (brightness * 0.78).toFixed(3);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [triggerLampIgnition]);

  /** Global keyboard handling: Escape skips anytime; Space/Enter pulls; any key exits "in". */
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishImmediately('escape-key');
        return;
      }

      const currentStage = stageRef.current;

      if (currentStage === 'idle') {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          startClickPull();
        }
        return;
      }

      if (currentStage === 'in') {
        const isModifierOnly =
          event.key === 'Shift' ||
          event.key === 'Control' ||
          event.key === 'Alt' ||
          event.key === 'Meta' ||
          event.key === 'CapsLock' ||
          event.key === 'Tab';
        if (!isModifierOnly) {
          event.preventDefault();
          beginExitFade(`key:${event.key}`);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [beginExitFade, finishImmediately, startClickPull]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (physicsRef.current.triggered || stageRef.current === 'click-pull') {
      return;
    }
    event.stopPropagation();
    audioRef.current?.unlockAndBoostHum();
    dragStateRef.current = {
      active: true,
      pointerId: event.pointerId,
      startY: event.clientY,
      startX: event.clientX,
      pullPx: 0,
      maxPullPx: 0,
      dragAngleDeg: 0,
    };
    setIsDragging(true);
    setStage('pulling');
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Some synthetic pointer events may not support capture.
    }
    logCall('PullLampIntro.handlePointerDown', {
      clientX: Math.round(event.clientX),
      clientY: Math.round(event.clientY),
    });
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) {
      return;
    }
    const rawDy = event.clientY - drag.startY;
    const rawDx = event.clientX - drag.startX;
    // Slight resistance near the bottom stop so the pull feels tactile.
    const clampedDy = Math.max(0, Math.min(CONFIG.INTRO.MAX_PULL_PX, rawDy));
    drag.pullPx = clampedDy;
    drag.maxPullPx = Math.max(drag.maxPullPx, clampedDy);
    drag.dragAngleDeg = Math.max(-3.2, Math.min(3.2, -rawDx * 0.032));
  };

  const finalizePointerRelease = (pointerId: number) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== pointerId) {
      return;
    }
    const pulled = drag.pullPx;
    const maxPulled = drag.maxPullPx;
    const angle = drag.dragAngleDeg;
    drag.active = false;
    drag.pointerId = null;
    setIsDragging(false);

    logCall('PullLampIntro.finalizePointerRelease', {
      pulled: Math.round(pulled),
      maxPulled: Math.round(maxPulled),
    });

    if (lampBtnRef.current) {
      try {
        if (lampBtnRef.current.hasPointerCapture(pointerId)) {
          lampBtnRef.current.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore release errors on synthetic pointers.
      }
    }

    if (maxPulled < CONFIG.INTRO.CLICK_DRAG_THRESHOLD_PX) {
      startClickPull();
    } else {
      const sign = Math.abs(angle) > 0.35 ? Math.sign(angle) : 1;
      triggerLampIgnition(Math.max(24, pulled), sign);
    }
  };

  const handleRootClick = () => {
    if (stageRef.current === 'in') {
      beginExitFade('screen-click');
    }
  };

  const isUnlit = stage === 'idle' || stage === 'pulling' || stage === 'click-pull';
  const isInPhase = stage === 'in' || stage === 'exiting';
  const visibleCredits = CREDITS_TEXT.slice(0, creditsCount);

  return (
    <div
      className={`intro-root ${isInPhase ? 'intro-in-phase' : ''} ${
        stage === 'exiting' ? 'intro-exiting' : ''
      }`}
      onClick={handleRootClick}
      role="region"
      aria-label="Opening lamp intro"
    >
      <div className="intro-stage">
        {/* Floor horizon and sweeping amber reflection pool */}
        <div className="intro-floor" aria-hidden="true">
          <div ref={floorPoolRef} className="intro-floor-pool" />
        </div>

        {/* Hanging lamp pendulum rig (wire + shade + bulb + sweeping cone; NO side pull cord) */}
        <div ref={rigRef} className="intro-lamp-rig">
          <div ref={wireRef} className="intro-wire" aria-hidden="true" />

          <button
            ref={lampBtnRef}
            type="button"
            className={`intro-lamp-button ${isDragging ? 'is-dragging' : ''} ${
              !isUnlit ? 'is-lit' : ''
            }`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => finalizePointerRelease(e.pointerId)}
            onPointerCancel={(e) => finalizePointerRelease(e.pointerId)}
            onClick={(e) => e.stopPropagation()}
            aria-label="Pull the lamp down to turn on the light"
          >
            <svg
              className="intro-lamp-svg"
              viewBox="0 0 180 76"
              width="180"
              height="76"
              aria-hidden="true"
            >
              {/* Top collar cap */}
              <rect x="81" y="0" width="18" height="10" rx="3" fill="#232833" />
              {/* Matte unlit dome shade */}
              <path
                d="M16 58 C18 24, 52 8, 90 8 C128 8, 162 24, 164 58 Z"
                fill="#1d222c"
              />
              {/* Warm subtle metallic rim reflection when lit */}
              <path
                ref={shadeLitRef}
                className="intro-shade-lit"
                d="M16 58 C18 24, 52 8, 90 8 C128 8, 162 24, 164 58 Z"
                fill="url(#introShadeWarm)"
                opacity="0"
              />
              {/* Inner recessed rim lip */}
              <rect x="14" y="54" width="152" height="5" rx="2.5" fill="#12151c" />
              {/* Recessed horizontal diffuser bulb bar */}
              <rect
                ref={bulbRef}
                x="56"
                y="56"
                width="68"
                height="11"
                rx="5.5"
                fill="#181c26"
                opacity="0.2"
              />
              <defs>
                <linearGradient id="introShadeWarm" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#262830" stopOpacity="0.45" />
                  <stop offset="68%" stopColor="#52432b" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="#8e6c31" stopOpacity="0.85" />
                </linearGradient>
              </defs>
            </svg>

            <div ref={bulbGlowRef} className="intro-bulb-glow" aria-hidden="true" />
          </button>

          {/* Volumetric amber light cone attached inside the swinging rig */}
          <div ref={coneRef} className="intro-light-cone" aria-hidden="true" />

          {/* Brief tactile *CLICK* stamp right beside the shade on snap-back */}
          {showClickStamp && (
            <span className="intro-click-stamp" aria-hidden="true">
              *CLICK*
            </span>
          )}
        </div>

        {/* Start-phase centred hint directly under the unlit lamp */}
        <p className={`intro-pull-hint ${!isUnlit ? 'is-hidden' : ''}`}>
          ↓ PULL THE LAMP DOWN
        </p>

        {/* Choreographed amber-cone credit & title stack */}
        <div className="intro-title-stack" aria-live="polite">
          <p className={`intro-credits ${creditsCount > 0 ? 'is-visible' : ''}`}>
            <span>{visibleCredits}</span>
            {showCreditsCaret && <span className="intro-caret" aria-hidden="true" />}
          </p>

          <h1 className={`intro-main-title ${showTitle ? 'is-visible' : ''}`}>
            {TITLE_TEXT}
          </h1>

          <p className={`intro-case-line ${showCase ? 'is-visible' : ''}`}>
            {CASE_TEXT}
          </p>

          <p className={`intro-press-key ${isInPhase ? 'is-visible' : ''}`}>
            PRESS ANY KEY
          </p>
        </div>

        {/* Bottom footer lines: instructional hint before pull, Gemini credit after */}
        <p className={`intro-bottom-hint ${!isUnlit ? 'is-hidden' : ''}`}>
          drag the lamp down, or click it · headphones recommended
        </p>
        <p className={`intro-gemini-line ${isInPhase ? 'is-visible' : ''}`}>
          BUILT WITH GEMINI
        </p>
      </div>

      {/* Deepening vignette overlay for the "In" phase */}
      <div className="intro-vignette" aria-hidden="true" />

      {/* Subtle top-right escape skip control */}
      <button
        type="button"
        className="intro-skip-btn"
        onClick={(e) => {
          e.stopPropagation();
          finishImmediately('skip-button');
        }}
      >
        ESC · SKIP
      </button>
    </div>
  );
}
