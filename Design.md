# Design Document — You're the Suspect

> Noir voice interrogation web game where an AI police inspector (Inspector Deshmukh, Pune Police) questions two suspects sharing one laptop.

**Status:** Complete & live-verified end-to-end with `GEMINI_API_KEY` — both `gemini-4-live` (ephemeral token, native 24 kHz audio, live transcription, tool calling, hesitation timer) and `gemini-4-neon` (structured JSON contradiction detection) confirmed working in browser and backend tests.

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
- **Three.js 3D Police Station**: `InspectorSilhouette.tsx` is isolated as a self-contained visual centerpiece consuming only `isSpeaking`, `audioLevel`, `round`, `revealedEvidence`, and `status`. It can be swapped directly for a Three.js `<Canvas>` scene.

## 6. Change Log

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
