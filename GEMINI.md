# Project Rules — You're the Suspect

Follow these rules for the entire project without exception:

- One file per feature or related features; split code into as many files as makes sense.
- Add docstrings to all functions explaining what they do.
- Start each file with a detailed comment explaining the feature and its use cases.
- Maintain a `Design.md` at the project root documenting every feature of the app. Update it after each change.
- Log all function calls (with parameters) at info level, and log every Gemini call with its model, prompt, config and output (strip inline audio/image data). NEVER log the API key or tokens.
- Put every configurable item (model names, suspicion values, timings) in one central config file (`shared/config.ts`).
- The API key lives ONLY in `server/.env`. Add `.env` to `.gitignore` before the first commit. Never hardcode keys.
- Always use the Gemini skills (`gemini-live-api-dev`, `gemini-api-dev`) for any Gemini API or Live API code.

## Stack & Current Model Standards

- **SDK**: `@google/genai` (`>= 3.8.0`)
- **Inspector (Voice, Live API)**: `gemini-4-live` via explicit `v1beta` (`httpOptions: { apiVersion: 'v1beta' }`) using server-minted ephemeral tokens locked with `liveConnectConstraints`.
- **Analyst (Structured JSON Output)**: `gemini-4-neon` via the Interactions API (`ai.interactions.create` with `response_format`), defined as a single constant `CONFIG.MODELS.ANALYST` in `shared/config.ts` so it can be swapped to `gemini-4-hydrogen`.
- **Security**: `GEMINI_API_KEY` is read exclusively inside `server/src/services/geminiClient.ts`. It is never sent to the browser or written to logs.
- **Future Readiness**: Keep state transitions, audio transport, and UI rendering decoupled so Firebase online multiplayer and a Three.js 3D police station can be layered in cleanly later.

## Commit Messages

Follow this format for every commit from now on (do not rewrite past commits):

`Format: <type>: <what changed, in plain words>`

- `type` is one of: `feat` (new feature), `fix` (bug fix), `style` (visual/UI only), `refactor`, `docs`, `chore` (config, deps, deploy).
- Summary line: under 60 characters, starts with a lowercase verb, no full stop.
- If the change has several parts, add a blank line and then 2–4 short bullet points.
- Never include `"checkpoint N"`. If a prompt gives a commit message, preserve its meaning while rewriting it into this format.
