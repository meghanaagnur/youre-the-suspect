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
  },

  /**
   * Gemini Live API protocol, audio, voice, and ephemeral token settings.
   */
  LIVE_API: {
    /** Required API version for Live API and ephemeral auth tokens. */
    API_VERSION: 'v1beta' as const,
    /** Prebuilt authoritative voice for Inspector Deshmukh. */
    VOICE_NAME: 'Orus',
    /** Regional accent/language hint for Indian English with Hindi/Marathi flair. */
    LANGUAGE_CODE: 'en-IN',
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
    ARREST_CLOSING_FALLBACK_MS: 9000,
    /** Safety fallback wait after `end_interrogation()` tool call for closing audio. */
    END_INTERROGATION_WAIT_MS: 5000,
    /** Starting shared suspicion level. */
    INITIAL_SUSPICION: 0,
    /** Maximum possible suspicion score. */
    MAX_SUSPICION: 100,
    /** Score that triggers immediate arrest. */
    ARREST_THRESHOLD: 100,
    /** Score range [70, 99] yields WALK FREE (BARELY); below 70 yields WALK FREE. */
    BARELY_WALK_FREE_MIN: 70,
    /** Maximum absolute delta allowed from an Inspector tool `update_suspicion` call. */
    INSPECTOR_TOOL_SUSPICION_MAX_DELTA: 25,
    /** Automatic suspicion penalties applied by the game engine. */
    SUSPICION_DELTAS: {
      INTERRUPTED: 5,
      HESITATED: 5,
      CONTRADICTION_SEVERITY: {
        1: 10,
        2: 20,
        3: 30,
      } as Record<1 | 2 | 3, number>,
    },
    /** Suggested round schedule for the Inspector to introduce evidence. */
    EVIDENCE_SCHEDULE: {
      E1: 2,
      E2: 4,
      E3: 5,
    },
  },

  /**
   * UI animation and transient notification durations (ms).
   */
  UI_TIMINGS: {
    /** Duration of the notebook contradiction shake and red flash effect. */
    CONTRADICTION_FLASH_MS: 950,
    /** Visibility duration of the floating suspicion reason badge. */
    SUSPICION_DELTA_MS: 2800,
    /** Duration the dramatic revealed evidence card stays highlighted before auto-minimizing. */
    EVIDENCE_TOAST_MS: 5200,
  },

  /**
   * Local development server networking values.
   */
  NETWORK: {
    SERVER_PORT: 3001,
    CLIENT_PORT: 5173,
    API_BASE_URL: 'http://localhost:3001',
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
    SUSPECT_1_PLACEHOLDER: 'Meghana',
    SUSPECT_2_PLACEHOLDER: 'Rohan',
  },

  /**
   * Hard-coded mystery case file for the Pune pandal interrogation.
   */
  CASE_FILE: {
    id: 'KP-409',
    title: 'The Missing Silver Modak',
    location: 'Kasba Peth Ganpati Pandal, Pune',
    timeWindow: '9:00 PM – 10:00 PM, Last Night',
    summary:
      'The silver modak offering vanished from the Kasba Peth Ganpati pandal. The offering case was found open at 9:05 PM.',
    evidence: [
      {
        id: 'E1',
        label: 'Swiggy Delivery Receipt',
        text: "A Swiggy receipt shows an order for two people delivered to Suspect 1's address at 9:20 PM.",
      },
      {
        id: 'E2',
        label: 'Auto-Rickshaw Driver Statement',
        text: 'An auto-rickshaw driver says he dropped two people at Shaniwar Wada at 9:40 PM.',
      },
      {
        id: 'E3',
        label: 'Pandal Volunteer Report',
        text: 'A pandal volunteer says they saw someone near the back of the pandal around 8:50 PM.',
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
    CAMERA_DISTANCE: 4.4,
    /** Third-person follow camera elevation above floor in meters. */
    CAMERA_HEIGHT: 3.5,
    /** Slight over-the-shoulder X offset so the player sits lower-left of center. */
    CAMERA_SHOULDER_OFFSET_X: 0.85,
    /** Horizontal look-ahead offset so the hallway path ahead is clearly framed. */
    CAMERA_LOOK_OFFSET_X: 0.55,
    /** Vertical look-at height target ahead of the player capsule. */
    CAMERA_LOOK_AHEAD_Y: 1.15,
    /** Forward (-Z) look-at distance ahead of the player capsule. */
    CAMERA_LOOK_AHEAD_Z: 2.6,
    /** Exponential smoothing factor for the third-person camera follow. */
    CAMERA_SMOOTHNESS: 7.5,
    /** Maximum distance from an interactive object center to display `[E]` prompt. */
    INTERACTION_DISTANCE: 1.85,
    /** Fade-to-black transition duration when entering/leaving the interrogation room (ms). */
    TRANSITION_FADE_MS: 450,
    /** Visibility duration for the locked evidence door toast (ms). */
    LOCKED_TOAST_MS: 2400,
    /** Initial spawn point in the waiting area next to the bench. */
    SPAWN_POSITION: { x: 0, z: 4.8 },
    /** Hallway position where the player stands after leaving the interrogation room. */
    HALLWAY_RETURN_POSITION: { x: 0, z: -2.0 },
    /** Seated capsule coordinates inside the interrogation room. */
    SEATED_POSITION: { x: -0.45, z: -6.12 },
    /** Exact top Y surface of the Waiting Area bench seat (center 0.45 + thickness/2 0.06). */
    BENCH_SEAT_TOP_Y: 0.51,
    /** Exact top Y surface of the Room 01/02 suspect chairs (center 0.44 + thickness/2 0.035). */
    SUSPECT_CHAIR_SEAT_TOP_Y: 0.475,
    /** Exact top Y surface of Inspector Deshmukh's chair (center 0.44 + thickness/2 0.04). */
    INSPECTOR_CHAIR_SEAT_TOP_Y: 0.48,
    /** Fixed upper-corner CCTV camera coordinates inside the interrogation room. */
    CCTV_CAMERA_POSITION: { x: 2.15, y: 1.92, z: -4.85 },
    /** Fixed CCTV camera look-at target centering the table, Inspector, and one-way mirror. */
    CCTV_CAMERA_TARGET: { x: -0.2, y: 1.24, z: -7.25 },
    /** Camera label displayed on the CCTV overlay. */
    CCTV_LABEL: 'CAM 02',
    /** Subtle dark blue-grey fog color and distance range for depth. */
    FOG_COLOR: '#111622',
    FOG_NEAR: 8.5,
    FOG_FAR: 22,
    /** Noir station palette colors. */
    WALL_COLOR: '#1A1E27',
    FLOOR_COLOR: '#12141A',
    LIGHT_COLOR: '#F2B33D',
  },

  /**
   * Checkpoint 2 eavesdrop, knock, and dual-room door settings.
   */
  EAVESDROP: {
    /** Distance from Door 01 (meters) inside which subtitles render at full opacity. */
    FULL_OPACITY_DISTANCE: 2.5,
    /** Distance from Door 01 (meters) at which subtitles fade completely out. */
    FADE_OUT_DISTANCE: 4.0,
    /** Team suspicion penalty added when the Inspector hears a knock at the door. */
    KNOCK_SUSPICION_COST: 5,
    /** Duration to show `*knock*` subtitle on screen (ms). */
    KNOCK_FLASH_MS: 1200,
    /** Duration to display the Inspector's reaction when knocking outside the window (ms). */
    OUTSIDE_WINDOW_REACTION_MS: 2800,
    /** Duration of Rohan NPC walking out of Room 01 toward the waiting area (ms). */
    ROHAN_EXIT_DURATION_MS: 3200,
    /** Duration to display the `"Your turn. Press [E] to enter."` unlock notice (ms). */
    UNLOCK_NOTICE_MS: 5500,
    /** World XZ center of Interrogation Room 01 door. */
    DOOR_01_POSITION: { x: -1.3, z: -3.88 },
    /** World XZ center of Interrogation Room 02 door. */
    DOOR_02_POSITION: { x: 1.3, z: -3.88 },
  },

  /**
   * Checkpoint 3A Waiting Room Alibi Prep settings.
   */
  ALIBI_PREP: {
    /** Countdown duration for coordinating story with Rohan on arrival (seconds). */
    DURATION_SECONDS: 60,
    /** Time for Rohan NPC capsule to walk from the bench to Door 01 (ms). */
    ROHAN_WALK_IN_DURATION_MS: 2200,
    /** Seated Rohan NPC coordinates on the Waiting Area bench (top Y = 0.51). */
    BENCH_SIT_POSITION: { x: -2.3, y: 0.51, z: 6.18 },
  },

  /**
   * Checkpoint 3B accusation threshold, ending sequence timings, and print/placard labels.
   */
  ENDINGS: {
    /** Final suspicion >= 70 accuses & arrests the player; < 70 releases them. */
    ACCUSATION_THRESHOLD: 70,
    /** Hold duration for the full-screen mugshot wall before camera flash (ms). */
    MUGSHOT_HOLD_MS: 2000,
    /** Duration of the white `* C L I C K *` camera flash frame (ms). */
    FLASH_DURATION_MS: 650,
    /** Placard case code displayed on the mugshot booking board. */
    CASE_PLACARD_CODE: 'CASE 0419',
    /** Broadsheet masthead name for the Walk Free newspaper ending. */
    NEWSPAPER_NAME: 'THE PETH TIMES',
    /** Front-page main headline for the Walk Free ending. */
    NEWSPAPER_HEADLINE: 'PUNE PAIR WALKS FREE',
    /** Edition line price text for the newspaper front page. */
    NEWSPAPER_EDITION: 'LATE CITY EDITION · ₹5',
    /** Fallback closing lines if the server closing-line request fails. */
    FALLBACK_ARREST_LINE:
      'Your timeline broke right under this lamp. Pack your things — you are under arrest.',
    FALLBACK_RELEASE_LINE:
      "I can't hold you. Yet. Don't leave Pune without telling this desk.",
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
    /** CSS filter applied ONLY to the 3D WebGL canvas in CCTV interrogation mode. */
    CCTV_3D_FILTER: 'grayscale(100%) contrast(1.2) brightness(0.96)',
  },

  /**
   * Checkpoint 5 live webcam mugshot generation (Nano Banana 2.1) and privacy/fallback rules.
   */
  MUGSHOT: {
    /** Exact Nano Banana 2.1 prompt turning the player photo into a 1970s B&W mugshot portrait. */
    PROMPT:
      'Turn this person into a black-and-white 1970s police mugshot portrait: head and shoulders, facing the camera, neutral expression, harsh flash lighting, plain light-grey backdrop, film grain. Keep their likeness, hair and clothing. One person only. No text, no placard, no numbers.',
    /** Output aspect ratio requested from Nano Banana 2.1 (`3:4` portrait). */
    ASPECT_RATIO: '3:4' as const,
    /** Output resolution requested from Nano Banana 2.1 (`1K` = 896x1200 for fast generation). */
    IMAGE_SIZE: '1K' as const,
    /** Countdown seconds shown next to "CAMERA ON" in Room 02 before snapping one frame. */
    COUNTDOWN_SECONDS: 3,
    /** Max width (px) for downscaling the webcam frame before JPEG upload. */
    CAPTURE_MAX_WIDTH: 640,
    /** JPEG quality (0..1) for the captured single webcam frame. */
    CAPTURE_JPEG_QUALITY: 0.85,
    /** Max ms to wait after arrest if background generation is still running before using 3D fallback. */
    ARREST_WAIT_TIMEOUT_MS: 20000,
    /** localStorage key storing explicit mugshot camera consent (`"yes"` | `"no"`). */
    CONSENT_STORAGE_KEY: 'yts_mugshot_consent',
  },

  /**
   * Checkpoint 5B one-way observation mirror and dark Observation Room settings.
   */
  MIRROR: {
    /** Width of the one-way observation window in meters. */
    PANE_WIDTH: 2.5,
    /** Height of the one-way observation window in meters. */
    PANE_HEIGHT: 1.2,
    /** Vertical center height of the pane (standing eye height, meters). */
    PANE_CENTER_Y: 1.65,
    /** Period (seconds) of the dim officer silhouette appearing behind Room 02's mirror. */
    SILHOUETTE_CYCLE_SECONDS: 16,
    /** Duration (seconds) the dim silhouette lingers visibly each cycle. */
    SILHOUETTE_VISIBLE_SECONDS: 8.5,
    /** Lightweight reflection texture dimensions for Three.js Reflector. */
    REFLECTOR_TEXTURE_WIDTH: 256,
    REFLECTOR_TEXTURE_HEIGHT: 128,
    /** Spawn coordinates inside the Observation Room when entering from the hallway. */
    OBSERVATION_SPAWN: { x: -4.15, z: -4.35 },
    /** Hallway return coordinates when exiting the Observation Room. */
    OBSERVATION_HALLWAY_RETURN: { x: -1.85, z: -2.25 },
    /** Player standing spot right in front of the Observation Room glass. */
    OBSERVATION_GLASS_STAND: { x: -3.38, z: -5.65 },
    /** Fixed over-the-shoulder camera viewing Room 01 through the observation glass. */
    OBSERVATION_CAMERA_POSITION: { x: -4.35, y: 1.66, z: -6.12 },
    /** Target point inside Room 01 centering Inspector Deshmukh and Rohan. */
    OBSERVATION_CAMERA_TARGET: { x: -1.25, y: 1.15, z: -5.65 },
  },
} as const;
