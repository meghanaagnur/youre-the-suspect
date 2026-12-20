# You're the Suspect

**A 3D voice interrogation game powered by Gemini.** You and your partner Leo pulled off the Mona Lisa switch. Now an AI inspector questions you by voice. Prove you were somewhere else, without ever vouching for each other.

- **Play now:** https://youre-the-suspect-743468491101.asia-south1.run.app
- **Demo video:** https://youtu.be/uE_CeHSUvZg
- **Kaggle Writeup:** https://www.kaggle.com/competitions/gemini-4-sprints-pune-edition/writeups/youre-the-suspect

Built solo by **Meghana Agnur (Alibi Inc.)** at **Gemini 4 Sprints Pune**, December 2026.

<!-- Optional: add a screenshot here, e.g. ![Interrogation room](docs/interrogation.png) -->

---

## The game

At a black-tie gala in Paris, the Mona Lisa on loan to the Musée Lumière was swapped for a forgery. You and Leo, working as catering staff, did it. The plan: claim you were in different places all night, and never vouch for each other.

1. **Pull the lamp.** The game opens in a dark room: pull the hanging lamp down and it swings on, lighting up the title.
2. **Customize** your character.
3. **Plan your alibi out loud** with Leo for 90 seconds, in a live voice conversation. An "Agreed story" card fills in as you talk.
4. **Leo is questioned first.** From the hall, watch through the one-way glass, stand close to overhear, or knock on the glass at the right moment to stop him vouching for you. When it's your turn, walk to the door.
5. **Your turn.** Inspector Moreau questions you by voice for 5 rounds while a second AI checks every answer against Leo's story, the evidence and the museum map. He shows real evidence (a keycard log, a kitchen camera still, witness statements) and gets tougher as suspicion rises.
6. **The verdict.** Arrested: a booking-room scene and a three-angle mugshot of your character, pinned to the closed case file. Walked free: a newspaper front page with a press photo. Either way, you see what really happened and what gave you away.

## How it uses Gemini

| Part | Model | Role |
| --- | --- | --- |
| Inspector Moreau | Gemini Live API (native audio) | Real-time voice interrogation; calls game tools to reveal evidence, raise suspicion and end the interrogation |
| Leo | Gemini Live API (native audio, second voice) | Plans the alibi with you in a live voice conversation |
| The Analyst | Gemini 4 Neon (structured output) | Catches contradictions, impossible journeys and vouching; summarises the agreed story; writes Leo's interrogation from it |
| Evidence photos | Nano Banana 2 | Generated once at build time in the game's blocky style |

The truth timeline, evidence, suspicion thresholds and the verdict live in plain game code, so the AI improvises the conversation but can never break the story or see the answer. The mugshot and newspaper photo are rendered live from the 3D scene, so they always show your own character.

## Architecture

```
Browser (React + Three.js)
  ├─ Intro, character creator, 3D hall + interrogation room
  ├─ HUD, notebook, evidence viewer, push-to-talk (Web Audio)
  ├─ Booking room: mugshot rendered from the 3D character
  └─ WebSocket / HTTPS
        │
Node.js + Express server (Cloud Run)
  ├─ Live API sessions: Inspector, Leo (key stays on the server)
  ├─ Analyst calls: Gemini 4 Neon, structured JSON
  └─ Game rules: truth, evidence, museum map, suspicion tiers, verdict
```

## Tech stack

React, Vite, TypeScript, Three.js (react-three-fiber), Web Audio, Node.js, Express, the Google Gen AI SDK (`@google/genai`), Google Cloud Run with Secret Manager. Built with Google Antigravity using the Gemini API skills.

## Run it locally

Requirements: Node.js 20+ and a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/meghanaagnur/youre-the-suspect.git
cd youre-the-suspect
npm install
```

Create a `.env` file in the project root (it's in `.gitignore`; never commit it):

```
GEMINI_API_KEY=your_key_here
```

Start the dev server:

```bash
npm run dev
```

Or run the production build (the same thing that runs on Cloud Run):

```bash
npm run build
npm start
```

Open the local URL it prints, allow microphone access, and play. Add `?test=1` to the URL for test mode: keys 1–4 set suspicion, T jumps to the final question, M jumps to the booking room, H hides the panel.

## Deploy to Cloud Run

```bash
gcloud run deploy youre-the-suspect --source . --region asia-south1 \
  --allow-unauthenticated --set-secrets GEMINI_API_KEY=gemini-api-key:latest \
  --timeout 3600 --session-affinity --min-instances 0 --max-instances 2
```

The API key is stored in Secret Manager as `gemini-api-key`; it is never bundled into the client.

## What's next

- **Lawyers mode:** online multiplayer with a police team (1–2 players), a suspect team (2–4) and lawyers (1–2) who advise their clients and object to questions
- More cases with different setups: one culprit, both guilty, a framed innocent
- Levels from Constable to Chief Inspector, an endless Night Shift mode and a leaderboard

## License

MIT. See [LICENSE](LICENSE).
