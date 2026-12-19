# Design Document — You're the Suspect

> Noir voice interrogation web game where an AI police inspector (Inspector Deshmukh, Pune Police) questions two suspects sharing one laptop.

**Status:** Checkpoint 3A complete & verified — single authoritative `/story/case.ts` (roles isolated from Inspector), Waiting Room 60s Alibi Prep with Rohan NPC & Private Secret card, persistent `YOUR AGREED STORY` HUD card, noir paper Town Map (`E` and `M`) with all 5 walking times, and Checkpoint 2 eavesdrop + knock continuity all verified.

## 1. Architecture Overview

### Backend Endpoints (`server/`)
- `GET /api/health` — Returns `{ ok, apiKeyConfigured, models, caseId, timestamp }`.
- `POST /api/live/token` — Accepts `{ suspect1, suspect2 }`, locks the Inspector Deshmukh system prompt, 4 non-blocking tool declarations (`update_suspicion`, `reveal_evidence`, `set_current_suspect`, `end_interrogation`), prebuilt voice (`Orus`, `en-IN`), input/output audio transcription, and manual push-to-talk VAD (`automaticActivityDetection.disabled: true`) inside `liveConnectConstraints`, and returns a single-use `v1beta` ephemeral token.
- `POST /api/analyst/check` — Accepts `{ suspects, caseSummary, revealedEvidence, statements, latestSpeaker }`, calls `gemini-4-neon` via `ai.interactions.create` with strict JSON `response_format`, and returns `{ contradiction, speaker, earlier_quote, new_quote, explanation, severity }`.

The application is split into three clean, decoupled layers to make future **Firebase online multiplayer** and **Three.js 3D police station** upgrades straightforward:

- **`shared/`**: Single source of truth for all configuration (`config.ts`), TypeScript domain contracts (`types.ts`), and log sanitization (`sanitizeLog.ts`).
- **`server/`** (Node.js + Express + TypeScript): Reads `GEMINI_API_KEY` exclusively from `server/.env`, mints short-lived `v1beta` ephemeral tokens for the Live API (`gemini-4-live`), and runs the server-side Analyst contradiction agent (`gemini-4-neon`).
- **`client/`** (React + Vite + TypeScript): Renders the 4 noir screens, manages push-to-talk 16 kHz PCM microphone capture and 24 kHz PCM gapless playback, connects to Gemini Live API using ephemeral tokens, orchestrates game rules via a pure reducer, and triggers Analyst checks.

## 2. Central Configuration (`shared/config.ts`)

Every configurable value lives in `shared/config.ts`:
- `MODELS.INSPECTOR`: `'gemini-4-live'`
- `MODELS.ANALYST`: `'gemini-4-neon'` (single constant; swap to `'gemini-4-hydrogen'` if needed)
- `LIVE_API`: API version `'v1beta'`, voice `'Orus'`, language `'en-IN'`, input 16 kHz / output 24 kHz PCM, ephemeral token TTLs
- `GAME_RULES`: 5 rounds, 60s briefing timer, 5000ms hesitation timer, suspicion deltas (+5 interrupted, +5 hesitated, +10/+20/+30 contradiction severity 1/2/3), thresholds (70 barely walk free, 100 arrested), evidence schedule (E1 round 2, E2 round 4, E3 round 5)
- `UI_TIMINGS`: flash, toast, and delta animation durations
- `NETWORK`: server port `3001`, client port `5173`, API base URL
- `THEME`: dark noir palette (`#12141A`, `#1A1E27`, `#F2EFE6`, `#C9CED8`, `#F2B33D`, `#E5484D`) and Google Fonts (`Oswald`, `Inter`, `Special Elite`)
- `CASE_FILE`: hard-coded Kasba Peth Ganpati pandal silver modak case (`KP-409`) and evidence `E1`, `E2`, `E3`

## 3. Screens & User Flow

1. **Title Screen**: Displays `"YOU'RE THE SUSPECT"`, two suspect name inputs, Start button, and backend readiness indicator.
2. **Case Briefing Screen**: Shows the Kasba Peth case dossier, `"You have 60 seconds to agree on your story. Then the Inspector will question you."`, a 60-second countdown, and a Skip button.
3. **Interrogation Screen**: Dark room lit by an overhead amber lamp — Inspector Deshmukh silhouette top-center, Inspector's typewriter notebook left, vertical 0–100 suspicion meter right, dramatic evidence card overlay, and two push-to-talk buttons bottom (`Space` = Suspect 1, `Enter` = Suspect 2).
4. **Verdict Screen**: Stamped `"ARRESTED"` (red), `"WALK FREE"` (amber), or `"WALK FREE (BARELY)"` (amber), final suspicion score, side-by-side contradiction quotes with Analyst explanations, and replay button.

## 4. Security & Logging Rules

- `GEMINI_API_KEY` lives only in `server/.env` (excluded via `.gitignore`).
- Live API uses server-minted `v1beta` ephemeral tokens with `liveConnectConstraints` locking the model, persona, tools, voice, transcription, and manual VAD config.
- Every function call is logged at INFO level via `logCall(fnName, params)`.
- Every Gemini call is logged via `logGeminiCall({ scope, model, prompt, config, output, durationMs })`.
- `shared/sanitizeLog.ts` recursively strips inline audio/image base64 payloads and redacts API keys, ephemeral tokens, secrets, and auth headers.

## 5. Planned Extension Hooks

- **Firebase Multiplayer**: Game state is isolated in a pure reducer (`gameReducer.ts`) with serializable state objects. Replacing the local dispatcher with a Firebase Realtime Database / Firestore room sync layer requires minimal UI changes.
- **Three.js 3D Police Station**: Implemented in Checkpoint 1 inside `client/src/station/` while leaving all interrogation code untouched as a black box.

## 6. Checkpoint 1 — Walkable 3D Police Station (`client/src/station/`)

### Golden Rule Compliance
Zero existing interrogation files, hooks, audio engines, reducers, or backend files were modified. `<InterrogationScreen>` and `<VerdictScreen>` are mounted strictly as black boxes by `StationExperience.tsx`.

### Modules
- `stationStateMachine.ts`: Pure input-mode state machine (`EXPLORING`, `INTERROGATION`, `TRANSITION`) + map modal and locked-door toast state, with guards `canMove`, `canInteract`, `isTransitioning`, `isInterrogationMode`.
- `stationLayout.ts`: Floor bounds for Waiting Area (`X: -4.5..4.5, Z: 2.0..8.5`), Hallway (`X: -1.6..1.6, Z: -4.0..2.0`), Interrogation Room (`X: -4.0..4.0, Z: -10.0..-4.0`), bench AABB collision, X/Z wall-sliding resolver, and nearest interactable lookup (`town-map`, `evidence-door`, `interrogation-door`).
- `stationTextures.ts`: Procedural `CanvasTexture` generators for `"TOWN MAP"` wall blueprint, `"INVESTIGATORS ONLY"` sign, and `"INTERROGATION 02"` sign (zero external images).
- `useStationControls.ts`: Ref-based WASD/Arrow movement tracking with strict mode gating (`Space` swallowed in `EXPLORING`/`TRANSITION` so it never scrolls or moves, passed cleanly through in `INTERROGATION`).
- `StationArchitecture.tsx`: Dark noir (`#1A1E27` walls, `#12141A` floor) station with one warm amber (`#F2B33D`) overhead lamp per room, bench, wall map, locked evidence door, interrogation table with case folder, Inspector figure, and corner CCTV housing.
- `PlayerController.tsx`: Capsule avatar with smooth third-person follow camera clamped strictly inside room walls in `EXPLORING` mode, snapping to seated position + fixed corner `CAM 02` CCTV angle in `INTERROGATION` mode.
- `StationScene.tsx`: R3F `<Canvas>` host with noir fog and ambient lighting.
- `CctvOverlay.tsx`: `CAM 02` label, blinking `REC` dot, live timestamp, scanlines, corner brackets, and vignette.
- `TownMapOverlay.tsx`: Full-screen placeholder precinct map modal (`E` or `Esc` to close).
- `StationHud.tsx`: Controls hint, contextual `[E]` proximity prompts, locked-door toast (`"Locked: investigators only"`), floating `"Leave room"` button (enabled between questions), and fade-to-black curtain.
- `StationExperience.tsx`: Orchestrates transitions, teleporting to hallway on `"Leave room"` or Verdict close.
- `station.css`: Scoped styles for canvas, CCTV HUD, prompts, modals, and clean transparent layering of the unmodified `<InterrogationScreen>`.

### Central Config (`shared/config.ts` → `CONFIG.STATION`)
Added `WALK_SPEED`, `PLAYER_RADIUS`, `CAMERA_DISTANCE`, `CAMERA_HEIGHT`, `CAMERA_LOOK_AHEAD_Y`, `CAMERA_SMOOTHNESS`, `INTERACTION_DISTANCE`, `TRANSITION_FADE_MS`, `LOCKED_TOAST_MS`, spawn/hallway/seated/CCTV coordinates, and station palette tokens.

## 7. Checkpoint 2 — Eavesdrop + Knock

### Golden Rule Compliance
The **only** edit inside interrogation code was adding an optional `priorStatements?: AnalystStatementItem[]` prop to `InterrogationScreen.tsx` and `useInterrogationController.ts`, prepending those statements to the Analyst's statement log and passing `"Earlier, your co-suspect told me: ..."` into the Inspector's opening cue. Zero other interrogation or backend files changed.

### Data-First Story & Config
- `client/src/story/case.ts`: Single editable data file containing `STORY_CASE` (agreed story card, Room 02 locked/unlocked copy, `*knock*` SFX text, reaction line, ~70s dual-branch timeline with `isKnockWindow` at `40–46s`), `getBranchDurationSec`, `getActiveStoryLine`, and `buildPriorStatements(knockSucceeded)`.
- `shared/config.ts` → `CONFIG.EAVESDROP`: `FULL_OPACITY_DISTANCE` (`2.5m`), `FADE_OUT_DISTANCE` (`4.0m`), `KNOCK_SUSPICION_COST` (`5`), SFX/reaction/exit/unlock durations, and Door 01 / Door 02 world coordinates.

### New & Updated Station Modules
- `client/src/station/knockAudio.ts`: Web Audio API procedural double wooden-door knock synthesizer.
- `client/src/station/useEavesdropScene.ts`: Continuous background timeline timer (keeps running while player walks away), single-use knock logic, 6-second valid knock window, `rohan-exiting` → `unlocked` transitions, and `priorStatements` builder.
- `client/src/station/EavesdropSubtitles.tsx`: Muffled faded-edge bottom subtitles with smooth linear distance fade (`<= 2.5m` full, `2.5–4.0m` fading, `> 4.0m` hidden) and amber pulsing border + `[E] KNOCK NOW` hint during the knock window.
- `stationLayout.ts` & `StationArchitecture.tsx`: Widened hallway (`X: -2.6..2.6`), side-by-side **INTERROGATION 01** (`OCCUPIED · ROHAN` → `VACANT`) and **INTERROGATION 02** (`WAIT FOR YOUR TURN` → `PRESS [E] TO ENTER`), locked Evidence Room on West wall, and Rohan NPC capsule walking out to the Waiting Area when his scene ends.
- `useStationControls.ts` & `App.tsx`: Added debug key `R` to restart cleanly from the Case Briefing screen.
- `CaseBriefingScreen.tsx`: Added `"YOUR AGREED STORY WITH ROHAN"` dossier card.

## 8. Checkpoint 3A — The Mystery (Case Data, Waiting Room, Town Map)

### Single Authoritative Case File (`/story/case.ts`)
- Holds ALL story facts shared by client and server:
  - **Crime**: Silver modak vanished from Kasba Peth Ganpati pandal; offering case found open at **9:05 PM**.
  - **Locations & Walking Times (min)**: `Pandal`–`Chai stall` (8), `Pandal`–`Your place` (12), `Chai stall`–`Shaniwar Wada` (10), `Your place`–`Shaniwar Wada` (15), `Pandal`–`Shaniwar Wada` (9).
  - **Fixed Roles (NEVER passed to Inspector)**: Rohan is the culprit (`8:40` buys chai, `8:52` seen behind pandal, `9:05` case found open); Player is innocent covering for Rohan with unrelated secret (told boss they were sick today).
  - **Key Clue**: Stall is 8 min from the pandal — impossible to be at stall until `9:00` AND behind the pandal at `8:52`.
  - **Evidence (E1–E3)** + **Rohan's Room 01 timeline** (including `"I was at the chai stall until 9:00, then walked to the pandal to meet [player]."`).
- `getInspectorPublicCaseBrief(playerName)` passes ONLY crime, evidence, and walking-time map routes to `inspectorPromptBuilder.ts` (verified via automated prompt audit: zero leaks of `culprit`, `8:40`, `8:52`, `sick today`, or key clue).

### Waiting Room Alibi Prep & Town Map
- `useAlibiPrep.ts` & `AlibiPrepOverlay.tsx`: 60-second `ALIBI PREP` countdown (top-right, clear of left HUD), one-time Private Secret card, Rohan seated on the Waiting Area bench with speech bubble and 3 choices (`1`–`3` keys; `Enter` finishes prep). Choice 2 updates agreed time to `9:10`; Choice 3 adds `"Rohan paid for the auto."`.
- `StationHud.tsx`: Persistent `YOUR AGREED STORY` card shown in the HUD throughout the rest of the game (compact mode inside Interrogation Room).
- `useEavesdropScene.ts` & `StationArchitecture.tsx`: Added `'waiting'` (Rohan seated on bench) → `'rohan-entering'` (walking into Room 01) before Checkpoint 2's `'running'` → `'rohan-exiting'` → `'unlocked'`.
- `TownMapOverlay.tsx` & `stationTextures.ts`: Dark noir paper Town Map showing 4 location dots, dashed routes, and all 5 walking time badges; opens via `[E] Study the map` at the wall or **`M`** anywhere outside interrogation.

## 9. Change Log

- **Step 1 (initial):** Created `.gitignore`, `GEMINI.md`, `Design.md`, root `package.json`, `shared/config.ts`, `shared/types.ts`, and `shared/sanitizeLog.ts`.
- **Step 2 (backend):** Built Express + TypeScript server with `logger.ts`, `geminiClient.ts`, `inspectorPromptBuilder.ts`, `ephemeralTokenService.ts`, `analystService.ts`, `healthRoutes.ts`, `liveRoutes.ts`, `analystRoutes.ts`, and `index.ts`. Added `server/.env.example` and ignored `server/.env`.
- **Step 3 (frontend):** Built React + Vite noir frontend with AudioWorklet 16 kHz capture (`pcm-capture-processor.js`, `pcmCapture.ts`), 24 kHz gapless playback (`pcmPlayback.ts`), `InspectorLiveClient`, `gameReducer.ts`, `useKeyboardPushToTalk.ts`, `useInterrogationController.ts`, `theme.css`, all 5 interrogation components, and all 4 screens (`TitleScreen`, `CaseBriefingScreen`, `InterrogationScreen`, `VerdictScreen`).
- **Step 4 (build verification):** Installed `@google/genai` `3.12.0` in both packages, fixed `Float32Array<ArrayBuffer>` typing in `pcmUtils.ts`, and confirmed clean `server` (`tsc`) and `client` (`tsc --noEmit && vite build`) builds.
- **Step 5 (git hygiene):** Initialized git repo, verified `server/.env` is excluded by `.gitignore` (`git check-ignore -v server/.env`), and made the initial commit (`4b80373`).
- **Step 6 (runtime & browser verification):** Started backend (`:3001`) and frontend (`:5173`), confirmed `GET /api/health` returns `{ ok: true, models: { inspector: "gemini-4-live", analyst: "gemini-4-neon" }, caseId: "KP-409" }`, confirmed structured sanitized INFO logging on server, and verified Title, Case Briefing (countdown ticking), Interrogation (3-column noir layout + graceful missing-key banner), and Verdict screens in the browser with zero uncaught exceptions.
- **Step 7 (live Gemini API key verification & race-condition fix):**
  - Made microphone initialization non-blocking in `useInterrogationController.ts` so the Live API session still connects even if mic permission is deferred or denied (retried lazily on PTT press).
  - Fixed a race condition in `InspectorLiveClient.connect()` where `onOpen()` fired before `this.session` was assigned, dropping the opening interrogation cue.
  - Guarded `handleInspectorFullyIdle()` with `inspectorSpokeThisTurnRef` so the 5-second hesitation timer only starts after Inspector Deshmukh actually speaks (not after an empty tool-call turn).
  - Verified live `POST /api/analyst/check` (`gemini-4-neon`) caught a Meghana/Rohan Kothrud vs Shaniwar Wada contradiction (`severity: 2`) with verbatim quotes.
  - Verified live `POST /api/live/token` (`gemini-4-live`) minted valid `v1beta` ephemeral tokens with zero key/token leakage in logs.
  - Verified live browser interrogation at `http://localhost:5173`: green `CONNECTED` badge, live `INSPECTOR:` Marathi-flavored opening transcript streaming into the notebook, `set_current_suspect("Meghana")` amber glow highlight, and active hesitation countdown (`Meghana, answer within 4s...`).
- **Checkpoint 1 (`checkpoint 1: walkable station`):** Built walkable 3D police station under `client/src/station/` with React 18–compatible `three`, `@react-three/fiber@^8.17.10`, and `@react-three/drei@^9.117.3`. Verified baseline commit `36f986d` (`working 2D interrogation`), zero modifications to existing interrogation/server code, clean builds, and full browser acceptance test: Waiting Area camera (fixed wall clipping), `"TOWN MAP"` (`E`/`Esc`), locked Evidence Room (`"Locked: investigators only"`), Interrogation Room fade + fixed `CAM 02` CCTV overlay + live Inspector Deshmukh + hold `Space` Push-to-Talk + `"Leave room"` back to hallway.
- **Station Polish (`station polish`):** Updated only `shared/config.ts` (`CONFIG.STATION`) and `client/src/station/*` (zero interrogation edits): single-line centered snug `.station-prompt-pill` with shortened `[E] Evidence room (locked)`, pulled-back higher over-the-shoulder camera (`CAMERA_DISTANCE: 4.4`, `CAMERA_HEIGHT: 3.5`, `CAMERA_SHOULDER_OFFSET_X: 0.85`, `CAMERA_LOOK_OFFSET_X: 0.55`, `CAMERA_LOOK_AHEAD_Z: 2.6`), raised ceiling (`4.4m`) and South wall (`Z = 9.7`), cool blue-grey hemisphere/ambient/directional fill + subtle fog (`#111622`, `8.5–22`), focused downward amber `<spotLight>` pools under each lamp, cool slate bench/capsule tones, and slightly lit 3-piece frames on both doors (red trim on Evidence Room, amber trim on Interrogation 02). Verified in browser at `1280×800`.
- **Checkpoint 2 (`checkpoint 2: eavesdrop and knock`):** Added data-first `client/src/story/case.ts`, `CONFIG.EAVESDROP`, briefing alibi card, optional `priorStatements` hand-off (verified minimal Golden Rule diff), procedural knock audio, continuous Room 01 eavesdrop timeline with distance-faded muffled subtitles + pulsing amber knock window, dual-door hallway + Rohan NPC exit animation, `"Locked: wait for your turn"` → `"Your turn. Press [E] to enter."`, and `R` debug restart. Moved `.station-locked-toast` to `top: 3.9rem` to prevent any overlap with bottom subtitles. Verified live Analyst branching (`no-knock` `9:30` vs `9:00` → `contradiction: true, severity: 2`; `knock` clarification vs `9:00` → `contradiction: false`) and full browser acceptance test (`Suspicion 5`, `CONNECTED`, Inspector references Rohan's prior statements).
- **Checkpoint 3A (`checkpoint 3A`):** Baseline committed as `d9d56b9` (`before checkpoint 3`). Created root `/story/case.ts` (re-exported by `client/src/story/case.ts`) holding crime, 4 locations, 5 walking-time routes, fixed culprit/innocent roles, truth timeline, private secret, key clue, E1–E3, Alibi Prep choices, and Rohan's Room 01 script (with chai-stall claim). Updated `inspectorPromptBuilder.ts` to inject only `getInspectorPublicCaseBrief(suspect1)` (audited zero secret/role leaks). Added `useAlibiPrep.ts`, `AlibiPrepOverlay.tsx`, persistent `YOUR AGREED STORY` card, Rohan bench/entry animation, noir paper `TownMapOverlay.tsx` + `stationTextures.ts` (`M` and `[E] Study the map`), and moved `.alibi-timer-bar` top-right to eliminate overlap with top-left controls hint. Verified in browser at `1280×800` with zero console/WebGL errors.
- **Checkpoint 3B (`checkpoint 3B`):** Upgraded the server-side Analyst (`server/src/services/analystService.ts`) to be Town-Map-aware (`getInspectorPublicCaseBrief`), returning `type: 'contradiction' | 'travel_time' | 'none'` (`severity: 1` for `travel_time` follow-ups without instant guilt penalties; unrelated work/sick-day secrets ignored). Added `server/src/services/closingService.ts` and `server/src/routes/closingRoutes.ts` (`POST /api/closing/final-question` and `POST /api/closing/verdict-line`) using `CONFIG.MODELS.ANALYST` (`gemini-4-neon`) strictly on public facts/transcript. Wired post-Round-5 weakest-point follow-up and binary game-logic accusation (`>= 70` `ARRESTED` vs `< 70` `WALK FREE`) into `useInterrogationController.ts` and `gameReducer.ts`. Added `/client/src/endings/` (`shutterAudio.ts`, `endingExport.ts`, `TruthPanelContent.tsx`, `MugshotSequence.tsx`, `NewspaperEnding.tsx`, `EndingExperience.tsx`, `endings.css`) with 2s Mugshot Wall, white `* C L I C K *` flash + shutter audio, `ARRESTED + THE TRUTH` split screen, `THE PETH TIMES` newspaper front page -> `THE TRUTH`, and Canvas PNG exports. Fixed flex overflow alignment (`align-items: flex-start` + `margin: auto`) and lowered responsive breakpoint to `720px`. Verified live Gemini API endpoints (all 4 tests passed) and browser visual verification of both endings and `R` restart.
- **Checkpoint 4 (`checkpoint 4: characters`):** Baseline committed as `f630a0c` (`before characters`). Created `/client/src/characters/` (`characterTypes.ts`, `cast.ts`, `buildCharacter.ts`, `animateCharacter.ts`, `CharacterFigure.tsx`, `PresetPicker.tsx`, `characters.css`) implementing blocky low-poly flat-shaded 3D figures built purely from boxes and low-segment cylinders with named parts (`head`, `hair`, `torso`, `armL`, `armR`, `legL`, `legR`, `accessories`). Added procedural `idle` (breathing + head glance + optional Rohan foot-tap/phone-check fidget), `walk` (speed-matched swing), `sit`, and audio-level-driven `talk` animations. Defined Inspector Deshmukh, Rohan, and 3 player presets (`Amber dupatta`, `Denim jacket`, `Red kurta`) with distinct skin tones, hairstyles, and `localStorage` persistence. Added the 3-card rotating 3D `PresetPicker` to `TitleScreen.tsx` (centered head-to-toe framing). Replaced capsules in `PlayerController.tsx` and `StationArchitecture.tsx` with the blocky cast, cut a true window opening behind Door 01 fitted with translucent frosted glass (`createFrostedGlassTexture()`) exposing the real animated Inspector & Rohan models inside Room 01, seated the real Inspector Deshmukh in Room 02 with a khaki cap and cutting-chai glass on the table driven via a zero-re-render `inspectorAudioRef` bridge, and applied a black-and-white grayscale + contrast + scanline CCTV look strictly to the 3D `<canvas>` while keeping all UI overlays (Notebook, red `REC` dot, amber accents, suspicion meter) in full color. Verified clean `server` & `client` builds and browser acceptance tests across Title preset picker, station exploration + Door 01 frosted glass, and Room 02 B&W CCTV live speech.
- **Character Alignment Fix (`align character feet to floor and seated poses to chairs`):** Added exact seat-surface constants in `shared/config.ts` (`BENCH_SEAT_TOP_Y: 0.51`, `SUSPECT_CHAIR_SEAT_TOP_Y: 0.475`, `INSPECTOR_CHAIR_SEAT_TOP_Y: 0.48`), exported `CHARACTER_STANDING_HIP_Y` (`0.50`) and `CHARACTER_SEATED_HIP_Y` (`0.10`) with a `computeCharacterFootOffset()` sanity guard in `buildCharacter.ts`, moved both legs and torso together with immediate `snap` support in `animateCharacter.ts` / `CharacterFigure.tsx` / `PlayerController.tsx`, and grounded Room 01 & Room 02 chair legs cleanly to `y = 0` in `StationArchitecture.tsx`. Verified via clean `client` build and visual browser inspection (Title pedestals, Waiting Area floor/walking, and Room 02 seated framing + zero `CAM 02` / agreed-story overlap).
- **Checkpoint 5 (`checkpoint 5: live mugshot`):** Baseline committed as `4c91374` (`before mugshot`). Added `CONFIG.MODELS.MUGSHOT = 'gemini-nano-banana-2.1'` (Nano Banana 2.1, from `gemini-api-dev` skill & MCP docs) and `CONFIG.MUGSHOT` settings in `shared/config.ts`. Strengthened `shared/sanitizeLog.ts` to strip mugshot base64 keys and `data:` URLs. Added memory-only server endpoint `POST /api/mugshot/generate` (`server/src/services/mugshotService.ts`, `server/src/routes/mugshotRoutes.ts`, `store: false`, zero disk writes, zero image bytes logged, input cleared immediately in `finally`). Created `/client/src/mugshot/` (`consentStorage.ts`, `MugshotConsentCard.tsx`, `CameraCaptureOverlay.tsx`, `renderPresetMugshot.ts`, `useMugshotSession.ts`, `mugshot.css`): noir consent card appears after picking a preset on Title screen; `"No thanks"` never touches the webcam; `"Yes"` captures ONE frame with a `3-2-1` `CAMERA ON` countdown only inside Room 02 and turns the camera off immediately, generating in the background with a 20s arrest wait timeout and instant discard on Walk Free / exit / `R`. Offscreen 3D fallback (`renderPresetMugshotDataUrl`) renders the chosen blocky preset head-and-shoulders with flat flash lighting, B&W grade, and film grain. Composed height chart + portrait + placard in code (`MugshotSequence.tsx` & `endingExport.ts`) for Screens 4a/4c and `mugshot-<player>.png` download. Verified live Nano Banana 2.1 API (`13.15s`, `969,444` base64 chars, zero bytes logged), `"No thanks"` privacy guard, composed 3D mugshot UI, and downloaded PNG (`mugshot-meghana.png`).
- **Checkpoint 5B (`checkpoint 5B: one-way mirror`):** Baseline committed as `d9e8a8f` (`before mirror`). Added `CONFIG.MIRROR` settings in `shared/config.ts` and optional `leanIn` / `glanceAtMirror` procedural cues in `characterTypes.ts`, `animateCharacter.ts`, and `CharacterFigure.tsx`. Created `client/src/station/OneWayMirror.tsx` (`2.5 m × 1.2 m` brushed-steel frame + interior ledge) using a lightweight Three.js `Reflector` (`256×128`) behind dark tint glass plus a periodically fading observing officer silhouette inside Room 02 (`X = -2.1, Y = 1.5, Z = -10.02`), and dark-tinted see-through glass on the Observation Room side. Added the dark Observation Room off the west hallway (`OBSERVATION` door, `[E] Enter observation room`, desk, grounded chair, unlit wall speaker box, `[E] Return to hallway`, `[E] Watch through glass` fixed behind-the-shoulder view with `E`/`Esc` step back). Scoped Room 02's walls to `inInterrogationMode` so Room 02's West wall never occludes the Observation Room sightline into Room 01. Kept audio/subtitles muted inside the Observation Room (`SPEAKER OFF · You can see them, but the speaker is off`) so Door 01 eavesdropping remains the only way to hear lines. Added optional Inspector Deshmukh prompt remark (`"My colleagues are watching too."`). Verified clean `server` & `client` builds and browser tests across the Observation Room interior, fixed glass view into Room 01, `[E]`/`[ESC]` step-back, and Room 02 B&W CCTV view.
