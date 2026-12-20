/**
 * Central Configuration Module (`shared/config.ts`)
 *
 * Feature:
 *   Single authoritative configuration file shared across the Express backend
 *   and React frontend for "You're the Suspect".
 *
 * Use cases:
 *   - Swap AI models (e.g., change `MODELS.ANALYST` from `gemini-4-neon` to `gemini-4-hydrogen`).
 *   - Tune suspicion penalties, thresholds, round limits, and UI animation timings.
 *   - Configure Live API voice, language, audio sample rates, and ephemeral token TTLs.
 *   - Supply the active case file and evidence items to both Inspector and Analyst agents.
 *   - Keep the dark police-noir theme palette and font families synchronized.
 */

import type { CaseFileData } from './types.js';

/**
 * Central immutable configuration object for the entire game.
 */
export const CONFIG = {
  /**
   * Gemini model identifiers sourced from the current Gemini skills.
   */
  MODELS: {
    /** Latest Gemini Live API native-audio model (from `gemini-live-api-dev` skill). */
    INSPECTOR: 'gemini-4-live',
    /** Gemini 4 Neon for structured contradiction analysis; swap to `'gemini-4-hydrogen'` if slow. */
    ANALYST: 'gemini-4-neon',
    /** Nano Banana 2.1 high-efficiency image editing model (from `gemini-api-dev` skill). */
    MUGSHOT: 'gemini-nano-banana-2.1',
    /** Fast Gemini 3.8 TTS model for parallel eavesdrop voice generation (from `gemini-api-dev` skill). */
    TTS: 'gemini-3.8-flash-lite-tts',
  },

  /**
   * Gemini Live API protocol, audio, voice, and ephemeral token settings.
   */
  LIVE_API: {
    /** Required API version for Live API and ephemeral auth tokens. */
    API_VERSION: 'v1beta' as const,
    /** Deep, calm prebuilt voice for Inspector Moreau. */
    VOICE_NAME: 'Charon',
    /** Regional English accent pairing smoothly with French noir phrasing. */
    LANGUAGE_CODE: 'en-GB',
    /** Younger, quick, nervous-energy prebuilt voice for Leo's Live Alibi session. */
    LEO_VOICE_NAME: 'Puck',
    /** Language hint for Leo's Live API session. */
    LEO_LANGUAGE_CODE: 'en-US',
    /** Native microphone input PCM sample rate expected by Gemini Live API. */
    INPUT_SAMPLE_RATE: 16000,
    /** Native audio output PCM sample rate emitted by Gemini Live API. */
    OUTPUT_SAMPLE_RATE: 24000,
    /** Ephemeral token total active lifetime (30 minutes). */
    EPHEMERAL_TOKEN_TTL_MS: 30 * 60 * 1000,
    /** Time window in which a newly minted token can open a Live session (2 minutes). */
    NEW_SESSION_TTL_MS: 2 * 60 * 1000,
    /** Push-to-talk AudioWorklet target chunk duration in milliseconds. */
    MIC_CHUNK_MS: 100,
    /** Max automatic reconnection attempts before showing "Connection lost: Retry / End interrogation". */
    MAX_RECONNECT_ATTEMPTS: 3,
    /** Base delay (ms) between automatic Live reconnection attempts (scales per attempt). */
    RECONNECT_BASE_DELAY_MS: 1200,
    /** Context window compression trigger threshold (tokens) for long Gemini 4 Live audio sessions. */
    CONTEXT_COMPRESSION_TRIGGER_TOKENS: '24000',
    /** Target sliding-window token count retained after compression. */
    CONTEXT_COMPRESSION_TARGET_TOKENS: '12000',
  },

  /**
   * Core gameplay pacing, timers, suspicion math, and verdict rules.
   */
  GAME_RULES: {
    /** Maximum questioning rounds before final verdict. */
    TOTAL_ROUNDS: 5,
    /** Countdown seconds on the Case Briefing screen. */
    BRIEFING_DURATION_SECONDS: 60,
    /** Delay after Inspector finishes speaking before hesitation penalty fires. */
    HESITATION_TIMEOUT_MS: 5000,
    /** Seconds remaining at which hesitation warning becomes visually prominent. */
    HESITATION_WARNING_SECONDS: 3,
    /** Debounce window after PTT release to collect final input transcript before Analyst check. */
    ANALYST_TRANSCRIPT_DEBOUNCE_MS: 750,
    /** Safety fallback wait for Inspector's closing arrest audio before showing verdict. */
    ARREST_CLOSING_FALLBACK_MS: 12000,
    /** Safety fallback wait after `end_interrogation()` tool call for closing audio. */
    END_INTERROGATION_WAIT_MS: 12000,
    /** Beat held after Moreau's closing audio queue completely drains (1.5 s). */
    CLOSING_POST_AUDIO_HOLD_MS: 1500,
    /** Max time to wait for closing audio to arrive before switching to subtitle fallback (12 s). */
    CLOSING_NO_AUDIO_TIMEOUT_MS: 12000,
    /** Subtitle display duration when closing audio failed or timed out (4 s). */
    CLOSING_SUBTITLE_FALLBACK_MS: 4000,
    /** Fade-to-black duration at the end of the closing line before entering the ending screen. */
    CLOSING_FADE_TO_BLACK_MS: 650,
    /** Starting shared suspicion level. */
    INITIAL_SUSPICION: 0,
    /** Maximum possible suspicion score. */
    MAX_SUSPICION: 100,
    /** Score that triggers immediate arrest. */
    ARREST_THRESHOLD: 100,
    /** Score range [70, 99] yields WALK FREE (BARELY); below 70 yields WALK FREE. */
    BARELY_WALK_FREE_MIN: 70,
    /** Maximum absolute delta allowed from an Inspector tool `update_suspicion` call (`0..10`). */
    INSPECTOR_TOOL_SUSPICION_MAX_DELTA: 10,
    /** Minimum delta allowed from an Inspector tool `update_suspicion` judgement (`0`). */
    INSPECTOR_TOOL_SUSPICION_MIN_DELTA: 0,
    /** Shorter hesitation timeout (ms) once suspicion reaches Prime Suspect (Tier 3: 50+). */
    PRIME_SUSPECT_HESITATION_TIMEOUT_MS: 3000,
    /** Automatic suspicion adjustments applied by the game engine & Analyst. */
    SUSPICION_DELTAS: {
      INTERRUPTED: 5,
      HESITATED: 5,
      EVASIVE: 5,
      VOUCHING: 10,
      WEAK_TRAVEL_ANSWER: 10,
      CONSISTENT: -3,
      CONTRADICTION_SEVERITY: {
        1: 15,
        2: 25,
        3: 35,
      } as Record<1 | 2 | 3, number>,
    },
    /** Suggested round schedule for Inspector Moreau to introduce evidence. */
    EVIDENCE_SCHEDULE: {
      E1: 2,
      E2: 3,
      E3: 4,
      E4: 4,
      E5: 5,
    },
  },

  /**
   * Interrogation escalation tiers driven by shared suspicion (`0–100`).
   * Controls case status tags, Inspector behaviour cues, hesitation speed,
   * 3D lighting/animations, CCTV shutoff, handcuff table position, and `?test=1` jumps.
   */
  ESCALATION: {
    /** `?test=1` quick-jump suspicion presets for keyboard keys `1`–`4`. */
    TEST_MODE_JUMPS: {
      1: 10,
      2: 30,
      3: 60,
      4: 90,
    } as Record<'1' | '2' | '3' | '4', number>,
    /** `?test=1` quick-reveal keys `5`–`9` mapping directly to `E1`–`E5`. */
    TEST_MODE_EVIDENCE_KEYS: {
      5: 'E1',
      6: 'E2',
      7: 'E3',
      8: 'E4',
      9: 'E5',
    } as Record<'5' | '6' | '7' | '8' | '9', 'E1' | 'E2' | 'E3' | 'E4' | 'E5'>,
    /** File slam camera shake duration (seconds) & max positional jitter (meters). */
    FILE_SLAM_SHAKE_SECONDS: 0.48,
    FILE_SLAM_SHAKE_INTENSITY: 0.085,
    /** Handcuff local X positions across the interrogation table (`-0.36` Inspector side -> `+0.38` Player side). */
    HANDCUFF_TABLE_X: {
      tier1: -0.36,
      tier2: -0.1,
      tier3: 0.16,
      tier4: 0.38,
      arrest: 0.38,
    },
    /** Ordered escalation tier thresholds, labels, and Inspector behaviour notes. */
    TIERS: [
      {
        id: 'tier1' as const,
        tierNumber: 1,
        minSuspicion: 0,
        maxSuspicion: 24,
        label: 'Under questioning',
        hesitationMs: 5000,
        cctvActive: true,
        inspectorCue:
          '[ESCALATION TIER 1 — UNDER QUESTIONING (0-24): Stay calm, unhurried, and politely dry. Offer them an espresso or water, keep your voice velvety, and ask open-ended questions to let them speak freely.]',
      },
      {
        id: 'tier2' as const,
        tierNumber: 2,
        minSuspicion: 25,
        maxSuspicion: 49,
        label: 'Person of interest',
        hesitationMs: 5000,
        cctvActive: true,
        inspectorCue:
          '[ESCALATION TIER 2 — PERSON OF INTEREST (25-49): Lean forward and sharpen your dry wit. Repeat the suspect\'s exact words back to them skeptically, quote what Leo told you earlier, and reveal the first piece of evidence ("E1") via reveal_evidence("E1") if you have not revealed it yet.]',
      },
      {
        id: 'tier3' as const,
        tierNumber: 3,
        minSuspicion: 50,
        maxSuspicion: 74,
        label: 'Prime suspect',
        hesitationMs: 3000,
        cctvActive: true,
        inspectorCue:
          '[ESCALATION TIER 3 — PRIME SUSPECT (50-74): You just stood up, slammed the case file onto the table, and started pacing. Bluff smoothly that Leo already confessed ("Leo already signed his statement, mon ami — do not waste my evening"), and fire short, rapid, hard-hitting questions.]',
      },
      {
        id: 'tier4' as const,
        tierNumber: 4,
        minSuspicion: 75,
        maxSuspicion: 99,
        label: 'Final warning',
        hesitationMs: 3000,
        cctvActive: false,
        inspectorCue:
          '[ESCALATION TIER 4 — FINAL WARNING (75-99): Say "Let\'s talk off the record." The CCTV camera has just been switched off, the room lights have dimmed to only the hanging lamp, and you have slid the handcuffs right in front of them. Drop your voice ice-cold and press harder — do NOT call end_interrogation() yet; continue questioning until Round 5 is finished or suspicion reaches 100.]',
      },
      {
        id: 'arrest' as const,
        tierNumber: 5,
        minSuspicion: 100,
        maxSuspicion: 100,
        label: 'Arrested',
        hesitationMs: 3000,
        cctvActive: false,
        inspectorCue:
          '[SUSPICION 100 — ARREST: Deliver ONE short, theatrical closing arrest line now and call end_interrogation().]',
      },
    ] as const,
  },

  /**
   * UI animation and transient notification durations (ms).
   */
  UI_TIMINGS: {
    /** Duration of the notebook contradiction shake and red flash effect. */
    CONTRADICTION_FLASH_MS: 950,
    /** Visibility duration of the floating suspicion reason badge. */
    SUSPICION_DELTA_MS: 2800,
    /** Duration the dramatic revealed evidence exhibit stays on screen before shrinking (6 s). */
    EVIDENCE_TOAST_MS: 6000,
  },

  /**
   * Local development server networking values.
   */
  NETWORK: {
    HOST: '0.0.0.0',
    SERVER_PORT: 8080,
    CLIENT_PORT: 5173,
    API_BASE_URL: 'http://localhost:8080',
    API_PREFIX: '/api',
  },

  /**
   * Dark police-noir visual palette and typography tokens.
   */
  THEME: {
    COLORS: {
      BACKGROUND: '#12141A',
      PANEL: '#1A1E27',
      TEXT_LIGHT: '#F2EFE6',
      TEXT_BODY: '#C9CED8',
      AMBER: '#F2B33D',
      RED: '#E5484D',
    },
    FONTS: {
      HEADING: "'Oswald', sans-serif",
      BODY: "'Inter', sans-serif",
      TYPEWRITER: "'Special Elite', monospace",
    },
  },

  /**
   * Default placeholder suspect names before players enter their own.
   */
  DEFAULTS: {
    SUSPECT_1_PLACEHOLDER: 'Claire',
    SUSPECT_2_PLACEHOLDER: 'Leo',
  },

  /**
   * Hard-coded mystery case file for the Paris Musée Lumière Mona Lisa heist.
   */
  CASE_FILE: {
    id: 'ML-1503',
    title: 'The Mona Lisa Switch',
    location: 'Musée Lumière, Paris',
    timeWindow: '21:30 – 23:10, Black-Tie Gala',
    summary:
      'During a one-night black-tie gala at the Musée Lumière in Paris, where the Mona Lisa is on special loan, a restorer notices at 23:10 that the varnish is wrong: the painting on the wall is a forgery. The real Mona Lisa is gone.',
    evidence: [
      {
        id: 'E1',
        label: 'Keycard Log',
        text: "Keycard log: Suspect 1's staff card opened the service corridor at 21:41.",
      },
      {
        id: 'E2',
        label: 'Kitchen Camera',
        text: 'Kitchen camera: a catering cart left at 21:38, pushed by two people in waiter uniforms (faces not visible).',
      },
      {
        id: 'E3',
        label: 'Wine Cellar Log',
        text: 'Wine cellar log: no bottles were signed out between 21:30 and 22:10.',
      },
      {
        id: 'E4',
        label: 'Guest Terrace Photo',
        text: "A guest's terrace photo taken at 21:45 shows the catering station — Suspect 1 is NOT in it.",
      },
      {
        id: 'E5',
        label: 'Loading Dock Note',
        text: "Loading dock: a wine crate left at 21:55; the delivery note carries Leo's initials.",
      },
    ],
  } satisfies CaseFileData,

  /**
   * 3D walkable police station settings (Checkpoint 1: react-three-fiber + drei).
   */
  STATION: {
    /** Player capsule walking speed in meters/second. */
    WALK_SPEED: 3.8,
    /** Player capsule horizontal collision radius in meters. */
    PLAYER_RADIUS: 0.38,
    /** Third-person follow camera distance behind the player in meters. */
    CAMERA_DISTANCE: 3.6,
    /** Third-person follow camera elevation above floor in meters (raised over shoulder). */
    CAMERA_HEIGHT: 2.38,
    /** Right over-the-shoulder X offset so the player's head never blocks the glass window. */
    CAMERA_SHOULDER_OFFSET_X: 0.86,
    /** Horizontal look-ahead offset so the hall & glass wall ahead are clearly framed. */
    CAMERA_LOOK_OFFSET_X: 0.25,
    /** Vertical look-at height target ahead of the player character. */
    CAMERA_LOOK_AHEAD_Y: 1.74,
    /** Extra camera elevation when standing right beside the glass wall. */
    CAMERA_NEAR_GLASS_LIFT_Y: 0.2,
    /** Extra right-shoulder X offset when standing right beside the glass wall. */
    CAMERA_NEAR_GLASS_OFFSET_X: 0.16,
    /** Forward (-Z) look-at distance ahead of the player character. */
    CAMERA_LOOK_AHEAD_Z: 3.4,
    /** Exponential smoothing factor for the third-person camera follow. */
    CAMERA_SMOOTHNESS: 7.5,
    /** Maximum distance from an interactive object to display `[E]` prompt. */
    INTERACTION_DISTANCE: 1.85,
    /** Fade-to-black transition duration when entering/leaving the interrogation room (ms). */
    TRANSITION_FADE_MS: 450,
    /** Visibility duration for the locked door toast (ms). */
    LOCKED_TOAST_MS: 2400,
    /** Initial spawn point in the Hall facing the bench and huge glass wall. */
    SPAWN_POSITION: { x: 0.45, z: 5.05 },
    /** Hall position where the player stands after leaving the interrogation room. */
    HALLWAY_RETURN_POSITION: { x: 2.95, z: 1.55 },
    /** Seated player coordinates inside the interrogation room (lower-left foreground from CCTV). */
    SEATED_POSITION: { x: 0.42, z: -2.25 },
    /** Seated player facing yaw inside the interrogation room (facing -X toward Inspector). */
    SEATED_ROTATION_Y: -Math.PI / 2,
    /** Fixed bench-prep camera framing both Leo and the player seated together on the bench. */
    ALIBI_BENCH_CAMERA_POSITION: { x: 1.65, y: 1.92, z: 1.35 },
    /** Target point between Leo and the player on the Hall bench during Alibi Prep. */
    ALIBI_BENCH_CAMERA_TARGET: { x: -0.45, y: 1.08, z: 3.55 },
    /** Player seated coordinates on the right half of the long wooden Hall bench. */
    BENCH_PLAYER_SIT_POSITION: { x: 0.35, z: 3.55 },
    /** Fixed seated camera viewing the interrogation room over the shoulder through clear glass. */
    BENCH_WATCH_CAMERA_POSITION: { x: 0.94, y: 2.32, z: 4.42 },
    /** Target point inside the interrogation room from the seated bench camera. */
    BENCH_WATCH_CAMERA_TARGET: { x: -0.6, y: 1.72, z: -2.75 },
    /** Exact top Y surface of the Hall wooden bench seat (center 0.45 + thickness/2 0.06). */
    BENCH_SEAT_TOP_Y: 0.51,
    /** Exact top Y surface of the interrogation suspect chair (center 0.44 + thickness/2 0.035). */
    SUSPECT_CHAIR_SEAT_TOP_Y: 0.475,
    /** Exact top Y surface of Inspector Deshmukh's chair (center 0.44 + thickness/2 0.04). */
    INSPECTOR_CHAIR_SEAT_TOP_Y: 0.48,
    /** Fixed high-corner CCTV camera coordinates framing table & Moreau centered (~60% width). */
    CCTV_CAMERA_POSITION: { x: 2.35, y: 2.65, z: -4.45 },
    /** Fixed CCTV look-at target keeping player lower-left and Moreau/mirror clearly framed. */
    CCTV_CAMERA_TARGET: { x: -0.95, y: 1.15, z: -2.45 },
    /** Tighter CCTV lens field of view (degrees) eliminating empty right-hand margin. */
    CCTV_FOV: 42,
    /** Hall exploration / bench camera field of view (degrees). */
    HALL_FOV: 52,
    /** Camera label displayed on the CCTV overlay. */
    CCTV_LABEL: 'CAM 02',
    /** Subtle dark blue-grey fog color and distance range for depth. */
    FOG_COLOR: '#111622',
    FOG_NEAR: 11.5,
    FOG_FAR: 28,
    /** Noir station palette colors. */
    WALL_COLOR: '#1A1E27',
    FLOOR_COLOR: '#12141A',
    LIGHT_COLOR: '#F2B33D',
    /** ACES Filmic tone-mapping exposure keeping character skin natural under lamps. */
    TONE_MAPPING_EXPOSURE: 0.9,
    /** Hanging overhead lamp intensity inside the Interrogation Room (normal tiers). */
    INTERROGATION_LAMP_INTENSITY: 58,
    /** Hanging overhead lamp intensity inside the Interrogation Room (Tier 4 lamp-only). */
    INTERROGATION_LAMP_TIER4_INTENSITY: 48,
    /** Lowered cord length so shade & bulb sit inside the glass top and CCTV frame top. */
    INTERROGATION_LAMP_CORD_LENGTH: 1.66,
    /** SpotLight shadow bias preventing striped shadow acne on blocky hair. */
    SHADOW_BIAS: -0.0005,
    /** SpotLight shadow normalBias eliminating self-shadow banding across flat heads. */
    SHADOW_NORMAL_BIAS: 0.045,
  },

  /**
   * Checkpoint 2 eavesdrop, knock, and dual-room door settings.
   */
  EAVESDROP: {
    /** Distance from the 6 m glass wall (meters) inside which subtitles render at full opacity. */
    FULL_OPACITY_DISTANCE: 1.0,
    /** Distance from the 6 m glass wall (meters) at which subtitles fade completely out (~4 m). */
    FADE_OUT_DISTANCE: 4.0,
    /** Web Audio low-pass filter cutoff (Hz) simulating speech muffled through thick glass. */
    AUDIO_LOWPASS_HZ: 1200,
    /** Gentle low-pass resonance Q for natural muffled speech roll-off. */
    AUDIO_LOWPASS_Q: 0.7,
    /** Distance from the 6 m glass wall (meters) inside which audio stays at max volume (~70%). */
    AUDIO_FULL_VOLUME_DISTANCE: 1.0,
    /** Distance from the 6 m glass wall (meters) at which audio fades completely silent. */
    AUDIO_SILENT_DISTANCE: 4.0,
    /** Peak eavesdrop audio gain when standing within `AUDIO_FULL_VOLUME_DISTANCE` (70%). */
    MAX_AUDIO_VOLUME: 0.7,
    /** Fixed comfortable audio gain when seated on the "Sit and watch" bench (50%). */
    BENCH_AUDIO_VOLUME: 0.5,
    /** Subtitle opacity while seated on the "Sit and watch" bench so lines remain readable. */
    BENCH_SUBTITLE_OPACITY: 0.85,
    /** Max parallel TTS line synthesis requests fired while Leo walks into the room. */
    TTS_PREFETCH_CONCURRENCY: 6,
    /** Per-line TTS HTTP request timeout (ms) so a slow line never hangs prefetching. */
    TTS_REQUEST_TIMEOUT_MS: 12000,
    /** Max brief grace wait (ms) if a line's audio is still in flight when its turn arrives. */
    LINE_AUDIO_WAIT_MS: 800,
    /** Natural conversational beat (ms) inserted between consecutive spoken lines. */
    LINE_GAP_MS: 350,
    /** Minimum open knock-window duration (seconds) even if the key-question audio ends early. */
    MIN_KNOCK_WINDOW_SEC: 6,
    /** Performance direction for Inspector Moreau's eavesdrop TTS voice (`Charon`). */
    TTS_STYLE_INSPECTOR:
      'calm, unhurried Parisian police inspector with dry wit, speaking firmly across an interrogation table',
    /** Performance direction for Leo's eavesdrop TTS voice (`Puck`). */
    TTS_STYLE_LEO: 'young, nervous catering waiter speaking quickly and defensively',
    /** Distance from the unlocked Interrogation Room door (meters) that triggers auto-enter. */
    AUTO_ENTER_DISTANCE: 1.2,
    /** Duration (ms) to hold Moreau's "Name. Entrez." subtitle on the fade curtain before starting. */
    AUTO_ENTER_SUBTITLE_MS: 1800,
    /** Team suspicion penalty added when the Inspector hears a knock at the glass. */
    KNOCK_SUSPICION_COST: 5,
    /** Duration to show `*knock*` subtitle on screen (ms). */
    KNOCK_FLASH_MS: 1200,
    /** Duration to display the Inspector's reaction when knocking outside the window (ms). */
    OUTSIDE_WINDOW_REACTION_MS: 2800,
    /** Duration of Rohan NPC walking out of the interrogation room back to the Hall bench (ms). */
    ROHAN_EXIT_DURATION_MS: 3800,
    /** Duration to display the `"Your turn. Press [E] to enter."` unlock notice (ms). */
    UNLOCK_NOTICE_MS: 5500,
    /** World XZ center of the single Interrogation Room door connecting to the Hall. */
    DOOR_POSITION: { x: 3.45, z: 0.0 },
  },

  /**
   * Hall Voice Alibi Prep settings with Leo (second Gemini Live session).
   */
  ALIBI_PREP: {
    /** Countdown duration for coordinating voice alibi with Leo on the bench (90 seconds). */
    DURATION_SECONDS: 90,
    /** Interval (ms) between background Gemini 4 Neon agreed-story extractions (~10 s). */
    EXTRACT_INTERVAL_MS: 10000,
    /** Duration per spoken line when scheduling Leo's generated interrogation script (seconds). */
    GENERATED_LINE_SECONDS: 6,
    /** Time for Leo NPC to walk from the Hall bench through the door into the interrogation room (ms). */
    ROHAN_WALK_IN_DURATION_MS: 3800,
    /** Seated Leo NPC coordinates on the left half of the Hall wooden bench (top Y = 0.51). */
    BENCH_SIT_POSITION: { x: -1.35, y: 0.51, z: 3.55 },
  },

  /**
   * Ending sequence timings, Parisian placard labels, and newspaper headlines.
   */
  ENDINGS: {
    /** Final suspicion >= 70 accuses & arrests the player; < 70 releases them. */
    ACCUSATION_THRESHOLD: 70,
    /** Hold duration for the full-screen mugshot wall before camera flash (ms). */
    MUGSHOT_HOLD_MS: 2000,
    /** Duration of the white `* C L I C K *` camera flash frame (ms). */
    FLASH_DURATION_MS: 650,
    /** Department title printed at the top of the mugshot booking board. */
    PLACARD_DEPARTMENT: 'PRÉFECTURE DE POLICE · PARIS',
    /** Placard case code displayed on the mugshot booking board. */
    CASE_PLACARD_CODE: 'CASE 1503',
    /** Broadsheet masthead name for the Walk Free newspaper ending. */
    NEWSPAPER_NAME: 'LE COURRIER DE PARIS',
    /** Front-page main headline for the Walk Free ending. */
    NEWSPAPER_HEADLINE: 'MONA LISA SWITCH: SUSPECTS WALK FREE',
    /** Newspaper headline variant displayed on the ARRESTED truth screen. */
    NEWSPAPER_ARREST_HEADLINE: 'SUSPECT ARRESTED IN MONA LISA SWITCH',
    /** Edition line price text for the newspaper front page. */
    NEWSPAPER_EDITION: 'LATE CITY EDITION · €2',
    /** Fallback closing lines if the server closing-line request fails. */
    FALLBACK_ARREST_LINE:
      'Your timeline fractured under this lamp, mon ami. The Préfecture will keep you overnight.',
    FALLBACK_RELEASE_LINE:
      "I cannot hold you tonight. Yet. Do not leave Paris without informing my desk.",
  },

  /**
   * Checkpoint 4 blocky low-poly 3D character presets, animation tuning, and CCTV look.
   */
  CHARACTERS: {
    /** Default player character preset selected before user picks one. */
    DEFAULT_PRESET_ID: 'amber-dupatta' as const,
    /** localStorage key persisting the chosen player preset across reloads. */
    STORAGE_KEY: 'yts_player_preset',
    /** Turntable angular velocity (rad/s) for the Title screen 3D preset cards. */
    PREVIEW_ROTATION_SPEED: 0.72,
    /** Multiplier mapping raw Live API RMS audio level into [0..1] talk gesture intensity. */
    TALK_AUDIO_GAIN: 4.5,
    /** Inspector Moreau slow pacing speed (m/s) strictly behind his chair — never strafes or slides. */
    MOREAU_WALK_SPEED: 0.85,
    /** Inspector Moreau in-place turn speed (rad/s) before walking and when facing player. */
    MOREAU_TURN_SPEED: 5.5,
    /** Suspicion threshold where Moreau stands up and rests both hands on the chair back. */
    MOREAU_SUSPICIOUS_MIN: 30,
    /** Suspicion threshold where Moreau paces slowly behind his chair and leans over it. */
    MOREAU_ANGRY_MIN: 60,
    /** CSS filter applied ONLY to the 3D WebGL canvas in interrogation mode (~30% colour noir grade). */
    CCTV_3D_FILTER: 'saturate(0.32) contrast(1.26) brightness(0.92)',
  },

  /**
   * Character Creator ("CUSTOMIZE" button) options, palettes, and turntable settings.
   */
  CHARACTER_CREATOR: {
    /** localStorage key persisting the player's customized look JSON. */
    STORAGE_KEY: 'yts_player_look_v1',
    /** Horizontal drag sensitivity (radians per CSS pixel) for spinning the 3D preview. */
    DRAG_SENSITIVITY: 0.011,
    /** Gentle auto-rotation angular velocity (rad/s) while the user is not dragging. */
    AUTO_ROTATE_SPEED: 0.52,
    /** 8 natural skin tone swatches. */
    SKIN_SWATCHES: [
      { label: 'Porcelain', hex: '#f4d3bd' },
      { label: 'Ivory', hex: '#e7bc9e' },
      { label: 'Warm Peach', hex: '#d8a17a' },
      { label: 'Golden Tan', hex: '#c78c62' },
      { label: 'Caramel', hex: '#b07248' },
      { label: 'Chestnut', hex: '#8e5737' },
      { label: 'Espresso', hex: '#6c3e26' },
      { label: 'Deep Umber', hex: '#4a291a' },
    ],
    /** 6 selectable hair styles. */
    HAIR_STYLES: [
      { id: 'short' as const, label: 'Short' },
      { id: 'buzz' as const, label: 'Buzz' },
      { id: 'curly' as const, label: 'Curly' },
      { id: 'long' as const, label: 'Long' },
      { id: 'ponytail' as const, label: 'Ponytail' },
      { id: 'bald' as const, label: 'Bald' },
    ],
    /** 8 selectable hair colour swatches. */
    HAIR_COLORS: [
      { label: 'Jet Black', hex: '#181414' },
      { label: 'Espresso', hex: '#38251a' },
      { label: 'Chestnut', hex: '#5c3a25' },
      { label: 'Auburn', hex: '#873d24' },
      { label: 'Honey Blonde', hex: '#c89e5a' },
      { label: 'Platinum', hex: '#dcd4c4' },
      { label: 'Silver Grey', hex: '#8e95a3' },
      { label: 'Burgundy', hex: '#692235' },
    ],
    /** 6 selectable top styles. */
    TOP_STYLES: [
      { id: 't-shirt' as const, label: 'T-Shirt' },
      { id: 'shirt' as const, label: 'Shirt' },
      { id: 'jacket' as const, label: 'Jacket' },
      { id: 'hoodie' as const, label: 'Hoodie' },
      { id: 'long-coat' as const, label: 'Long Coat' },
      { id: 'waiter-vest' as const, label: 'Waiter Vest' },
    ],
    /** Curated noir/gala quick-pick swatches alongside the Top colour picker. */
    TOP_QUICK_COLORS: [
      '#232833',
      '#165c64',
      '#366cb5',
      '#9e2f38',
      '#b87d32',
      '#4d5a47',
      '#5b4372',
      '#d8d2c5',
    ],
    /** 3 selectable bottom styles. */
    BOTTOM_STYLES: [
      { id: 'trousers' as const, label: 'Trousers' },
      { id: 'jeans' as const, label: 'Jeans' },
      { id: 'skirt' as const, label: 'Skirt' },
    ],
    /** Curated quick-pick swatches alongside the Bottom colour picker. */
    BOTTOM_QUICK_COLORS: [
      '#1c212b',
      '#2f4b78',
      '#3c3531',
      '#595d68',
      '#8d7a62',
      '#e3dccb',
    ],
    /** 6 selectable accessories. */
    ACCESSORIES: [
      { id: 'none' as const, label: 'None' },
      { id: 'glasses' as const, label: 'Glasses' },
      { id: 'cap' as const, label: 'Cap' },
      { id: 'scarf' as const, label: 'Scarf' },
      { id: 'earrings' as const, label: 'Earrings' },
      { id: 'bag' as const, label: 'Bag' },
    ],
    /** Deterministic baseline look restored when pressing RESET. */
    DEFAULT_LOOK: {
      skinColor: '#d8a17a',
      hairStyle: 'short' as const,
      hairColor: '#181414',
      topStyle: 'waiter-vest' as const,
      topColor: '#232833',
      bottomStyle: 'trousers' as const,
      bottomColor: '#1c212b',
      accessory: 'none' as const,
    },
  },

  /**
   * Character-based mugshot generation (Nano Banana 2.1) and 15-second plain-render fallback.
   */
  MUGSHOT: {
    /** Exact Nano Banana 2.1 prompt turning the 3D character render into a gritty B&W police mugshot. */
    PROMPT:
      'Turn this character into a gritty black-and-white police mugshot photo, same character, same outfit and colours, facing the camera, harsh flash, film grain. No text.',
    /** Output aspect ratio requested from Nano Banana 2.1 (`3:4` portrait). */
    ASPECT_RATIO: '3:4' as const,
    /** Output resolution requested from Nano Banana 2.1 (`1K` = 896x1200 for fast generation). */
    IMAGE_SIZE: '1K' as const,
    /** Max ms to wait for Nano Banana 2.1 after arrest before using the plain 3D character render (15 s). */
    ARREST_WAIT_TIMEOUT_MS: 15000,
  },

  /**
   * 3D Booking Room animation & landscape mugshot sheet export settings.
   */
  BOOKING: {
    /** Walk-in duration from left edge onto floor tape mark (ms). */
    WALK_IN_MS: 2200,
    /** Time facing camera holding placard before Photo 1 shutter (ms). */
    FACE_PREP_MS: 2000,
    /** Freeze-frame hold after each camera flash (ms). */
    FREEZE_HOLD_MS: 550,
    /** Turn-left pose + settle duration before Photo 2 shutter (ms). */
    TURN_LEFT_MS: 2200,
    /** Turn-right pose + settle duration before Photo 3 shutter (ms). */
    TURN_RIGHT_MS: 2200,
    /** Crisp white camera flash peak duration (ms). */
    FLASH_MS: 220,
    /** Fast slide-together transition for the seamless 3-panel sheet before Final Screen (~0.65 s). */
    SHEET_HOLD_MS: 650,
    /** Exact 1:1 per-pose render-to-texture dimensions (3 × 640 = 1920×1080 landscape sheet). */
    CAPTURE_WIDTH: 640,
    CAPTURE_HEIGHT: 1080,
    /** Final landscape downloadable mugshot sheet PNG dimensions. */
    SHEET_WIDTH: 1920,
    SHEET_HEIGHT: 1080,
    /** Height chart scale range (cm). */
    CHART_MIN_CM: 80,
    CHART_MAX_CM: 200,
    CHART_STEP_CM: 10,
  },

  /**
   * Station V2 huge 6 m clear glass / one-way mirror wall settings.
   */
  MIRROR: {
    /** Width of the huge dividing glass/mirror wall in meters (~6 m across the room). */
    PANE_WIDTH: 6.0,
    /** Bottom sill height (meters) framing waist-up bodies and arms resting on the table. */
    SILL_HEIGHT: 1.18,
    /** Top edge height (meters) sitting just above the hanging lamp shade to hide the ceiling. */
    TOP_HEIGHT: 2.94,
    /** Height of the glass/mirror wall in meters (TOP_HEIGHT - SILL_HEIGHT = 1.76 m). */
    PANE_HEIGHT: 1.76,
    /** Vertical center height of the pane (1.18 + 1.76 / 2 = 2.06 m). */
    PANE_CENTER_Y: 2.06,
    /** Horizontal center X of the glass wall (spans X = -3.6 .. +2.4). */
    PANE_CENTER_X: -0.6,
    /** Period (seconds) of the dim officer silhouette appearing behind the mirror in CCTV mode. */
    SILHOUETTE_CYCLE_SECONDS: 16,
    /** Duration (seconds) the dim silhouette lingers visibly each cycle. */
    SILHOUETTE_VISIBLE_SECONDS: 8.5,
    /** Lightweight reflection texture dimensions for Three.js Reflector. */
    REFLECTOR_TEXTURE_WIDTH: 512,
    REFLECTOR_TEXTURE_HEIGHT: 256,
  },

  /**
   * Pull-the-Lamp interactive intro sequence settings (before TitleScreen).
   */
  INTRO: {
    /** sessionStorage key so the intro auto-plays only once per browser session. */
    SESSION_STORAGE_KEY: 'yts_intro_seen_v1',
    /** Maximum downward drag distance on the hanging lamp (px). */
    MAX_PULL_PX: 80,
    /** Minimum pointer drag distance (px) treated as an intentional drag vs a click. */
    CLICK_DRAG_THRESHOLD_PX: 10,
    /** Automatic visual pull depth when the player simply clicks the lamp (px). */
    CLICK_PULL_PX: 56,
    /** Duration of the automatic click-pull impulse before snap-back (ms). */
    CLICK_PULL_MS: 130,
    /** Gentle idle breeze sway amplitude before the lamp is pulled (degrees). */
    IDLE_DRIFT_DEG: 1.15,
    /** Initial damped pendulum swing amplitude right after release (degrees). */
    INITIAL_SWING_DEG: 8,
    /** Pendulum angular frequency (rad/s) for a heavy ceiling shade feel. */
    SWING_OMEGA_RAD_S: 5.6,
    /** Exponential damping rate (1/s) so an 8° swing settles still within ~2 s. */
    SWING_DAMPING: 2.15,
    /** Duration of the 2–3 dim startup flickers and buzz before steady glow (ms). */
    FLICKER_DURATION_MS: 750,
    /** Delay after snap-back before "ALIBI INC. PRESENTS · A GAME BY MEGHANA AGNUR" types out (ms). */
    CREDITS_DELAY_MS: 850,
    /** Typewriter duration for the credits line (ms). */
    CREDITS_TYPE_MS: 850,
    /** Delay after snap-back before "YOU'RE THE SUSPECT" fades up big (ms). */
    TITLE_DELAY_MS: 1750,
    /** Delay after snap-back before "CASE 1503 · PARIS" appears in red (ms). */
    CASE_DELAY_MS: 2500,
    /** Delay after snap-back before entering the "In" phase (Gemini line, zoom drift, darker vignette, PRESS ANY KEY) (ms). */
    IN_PHASE_DELAY_MS: 3350,
    /** Auto-advance wait in the "In" phase before transitioning to TitleScreen (ms). */
    AUTO_ADVANCE_MS: 3000,
    /** Smooth exit fade-to-dark duration when transitioning to TitleScreen (ms). */
    EXIT_FADE_MS: 320,
    /** Smooth ease-in-out glide duration moving the hanging lamp from centre to left half (ms). */
    HANDOFF_GLIDE_MS: 1000,
  },
} as const;
