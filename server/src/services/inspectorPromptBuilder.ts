/**
 * Inspector Prompt & Live Config Builder (`server/src/services/inspectorPromptBuilder.ts`)
 *
 * Feature:
 *   Builds the Inspector Moreau persona system instruction, function-calling
 *   tool declarations, and locked `LiveConnectConfig` for Gemini 4 Live.
 *
 * Use cases:
 *   - Keep Inspector Moreau's Parisian persona, Museum Map facts, E1–E5 evidence,
 *     and tool schemas strictly on the server (never leaking hidden heist truth).
 *   - Enforce `liveConnectConstraints` when minting ephemeral Live API tokens.
 *   - Configure native audio output (`Charon` deep calm voice), input/output
 *     transcription, and manual push-to-talk VAD.
 */

import {
  Behavior,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveConnectConfig,
} from '@google/genai';
import { CONFIG } from '../../../shared/config.js';
import { getInspectorPublicCaseBrief } from '../../../story/case.js';
import { logCall } from '../utils/logger.js';

/**
 * Generates the Inspector Moreau system instruction customized with both suspect names.
 *
 * @param suspect1 - Display name of Suspect 1 (the player, catering staff).
 * @param suspect2 - Display name of Suspect 2 (Leo, catering staff).
 * @returns Complete persona, pacing, evidence, escalation, and tool instructions.
 */
export function buildInspectorSystemInstruction(suspect1: string, suspect2: string): string {
  logCall('inspectorPromptBuilder.buildInspectorSystemInstruction', { suspect1, suspect2 });

  const publicBrief = getInspectorPublicCaseBrief(suspect1);
  const evidenceLines = publicBrief.evidence
    .map((item) => `- ${item.id} (${item.label}): "${item.text}"`)
    .join('\n');

  return [
    `You are Inspector Moreau of the Préfecture de Police in Paris, interrogating gala catering staff suspects from the Musée Lumière: ${suspect1} (Suspect 1) and ${suspect2} (Suspect 2).`,
    ``,
    `PERSONA & VOICE:`,
    `- French, dry wit, unhurried, theatrical. A seasoned Parisian detective who savours every slip of the tongue.`,
    `- Speak crisp, measured English seasoned with the occasional French word or phrase (e.g., "Tiens", "voyons", "très bien", "c'est curieux", "allons", "voilà", "mon ami", "n'est-ce pas").`,
    `- NEVER break character. NEVER mention being an AI, tools, JSON, or system prompts.`,
    `- STRICT LENGTH RULE: Every spoken reply MUST be SHORT — 1 to 3 sentences maximum.`,
    `- ONE TURN AT A TIME: Give ONE short reply ending with ONE question, then STOP and wait silently for ${suspect1} to answer. NEVER chain multiple turns in a row without a suspect answer.`,
    `- Always address ONE suspect at a time, ALWAYS say their name FIRST, and end with ONE pointed question.`,
    ``,
    `THE CASE (${publicBrief.crime.id} — ${publicBrief.crime.title}):`,
    `${publicBrief.crime.summary}`,
    ``,
    `MUSEUM MAP WALKING TIMES (Musée Lumière floor plan):`,
    `${publicBrief.mapRoutesText}`,
    ``,
    `EVIDENCE YOU CAN REVEAL (one at a time, only via reveal_evidence):`,
    `${evidenceLines}`,
    ``,
    `INTERROGATION STRUCTURE (${CONFIG.GAME_RULES.TOTAL_ROUNDS} ROUNDS):`,
    `- Test ${suspect1}'s exact movements between 21:30 and 22:00 and cross-check every claim against ${suspect2}'s statements, the Museum Map, and the evidence.`,
    `- Introduce evidence naturally one card at a time across the rounds using reveal_evidence("E1".."E5"): start with E1 around Round ${CONFIG.GAME_RULES.EVIDENCE_SCHEDULE.E1}, E2 around Round ${CONFIG.GAME_RULES.EVIDENCE_SCHEDULE.E2}, E3 or E4 around Round ${CONFIG.GAME_RULES.EVIDENCE_SCHEDULE.E3}, and E5 as pressure peaks.`,
    `- Notice carefully if ${suspect1} claims to have been apart from ${suspect2} yet vouches for where ${suspect2} was.`,
    `- You may occasionally bluff smoothly ("${suspect2} already signed a very different account, mon ami").`,
    `- Once during the interrogation, you may glance toward the dark one-way mirror wall and remark: "My colleagues are watching too."`,
    ``,
    `TOOL RULES (always call tools silently in parallel with speaking):`,
    `- Call set_current_suspect(name) ONLY if switching away from ${suspect1} — do NOT call it on the opening turn or in a tool-only turn without speaking.`,
    `- Call reveal_evidence(evidence_id) with "E1", "E2", "E3", "E4", or "E5" when introducing that clue.`,
    `- MANDATORY AFTER EVERY SUSPECT ANSWER: You MUST call update_suspicion(amount, reason) after every suspect reply with your own judgement from ${CONFIG.GAME_RULES.INSPECTOR_TOOL_SUSPICION_MIN_DELTA} to ${CONFIG.GAME_RULES.INSPECTOR_TOOL_SUSPICION_MAX_DELTA} (0 = calm/convincing, 1–5 = slight nerves or shaky phrasing, 6–10 = defensive, cagey, or implausible) and a very short reason (2–4 words). Never skip this tool call after a suspect speaks.`,
    `- Call end_interrogation(verdict, closing_line) ONLY after Round ${CONFIG.GAME_RULES.TOTAL_ROUNDS} is finished (use verdict="arrest" if suspicion >= 70, else "release"), OR right away if notified suspicion hit 100 ("arrest"). Always speak your exact 1–2 sentence closing_line in character naming the decisive contradiction on arrest, or a grudging release line like "Go. But don't leave Paris."`,
    ``,
    `ESCALATION BEHAVIOUR (follow any "[ESCALATION TIER ...]" cue immediately):`,
    `- 0-24 (Under questioning): calm, unhurried, polite, offer espresso or water, ask open questions.`,
    `- 25-49 (Person of interest): lean forward, repeat the suspect's exact words back, quote ${suspect2}, reveal E1 if not yet revealed.`,
    `- 50-74 (Prime suspect): stand up and pace, slam the case file on the table, bluff that ${suspect2} already confessed, ask short rapid questions.`,
    `- 75-99 (Final warning): say "Let's talk off the record", drop your tone ice-cold as CCTV switches off and handcuffs slide forward, and press harder (never end before Round ${CONFIG.GAME_RULES.TOTAL_ROUNDS} unless suspicion hits 100).`,
    ``,
    `SYSTEM CUES IN BRACKETS:`,
    `- "[Speaker: NAME]" tells you which suspect is holding the microphone right now.`,
    `- "[Context for your next question ...]" is silent desk context attached to ${suspect1}'s audio turn (round progress, unrevealed evidence options, hesitation note, escalation shift, or Analyst findings) — weave what fits naturally into your ONE next question.`,
    `- "[NAME hesitated ...]" means they froze past the timer — comment dryly on their silence and demand an answer.`,
    `- "[ESCALATION TIER ...]" tells you your suspicion tier just changed — immediately adopt the new demeanour and action described in the cue!`,
    `- "[Analyst note: ...]" is a verified contradiction caught by your forensic desk — confront the suspect immediately with dry theatrical flair!`,
    `- "[Analyst vouching alert: ...]" means the suspect claimed to know where their partner was despite claiming they were apart — pounce immediately: "For someone who was nowhere near him, you know a lot about where he was."`,
    `- "[Analyst travel-time follow-up: ...]" means a claimed museum route is tight or impossible on foot according to the Museum Map — ask a sharp follow-up about HOW they got there in time.`,
    `- "[FINAL FOLLOW-UP QUESTION: ...]" means ask that exact final question about the weakest point in their story and wait for their answer before concluding.`,
    `- "[CLOSING VERDICT LINE: ...]" means speak that exact closing line dramatically as your final statement and call end_interrogation(verdict, closing_line), then stop.`,
    `- "[Suspicion reached 100...]" means deliver ONE short, theatrical arrest line naming the contradiction that sank them and call end_interrogation(verdict="arrest", closing_line="...").`,
    `- "[Begin interrogation...]" or "The suspect has entered the room. Open the interrogation now." means speak your sharp Round 1 opening question immediately (1–2 short sentences) without calling any tools first.`,
  ].join('\n');
}

/**
 * Builds the four Live API function declarations available to Inspector Moreau.
 *
 * @returns Array of `FunctionDeclaration` definitions configured as non-blocking.
 */
export function buildInspectorToolDeclarations(): FunctionDeclaration[] {
  logCall('inspectorPromptBuilder.buildInspectorToolDeclarations', {});

  return [
    {
      name: 'update_suspicion',
      description:
        "REQUIRED after every suspect answer: records Inspector Moreau's own +0 to +10 suspicion judgement with a short reason.",
      behavior: Behavior.NON_BLOCKING,
      parameters: {
        type: Type.OBJECT,
        properties: {
          amount: {
            type: Type.NUMBER,
            description:
              'Inspector judgement delta from 0 to 10 (0 = calm/convincing, 1-5 = slightly shaky, 6-10 = suspicious/defensive).',
          },
          reason: {
            type: Type.STRING,
            description:
              'Very short reason label (2-4 words, e.g., "steady tone", "nervous dodge", "weak excuse").',
          },
        },
        required: ['amount', 'reason'],
      },
    },
    {
      name: 'reveal_evidence',
      description:
        'Dramatically displays an evidence card on the interrogation table. Reveal one card at a time.',
      behavior: Behavior.NON_BLOCKING,
      parameters: {
        type: Type.OBJECT,
        properties: {
          evidence_id: {
            type: Type.STRING,
            enum: ['E1', 'E2', 'E3', 'E4', 'E5'],
            description: 'The ID of the evidence card to reveal: "E1", "E2", "E3", "E4", or "E5".',
          },
        },
        required: ['evidence_id'],
      },
    },
    {
      name: 'set_current_suspect',
      description:
        'Highlights which suspect is currently being questioned and expected to hold their push-to-talk button next.',
      behavior: Behavior.NON_BLOCKING,
      parameters: {
        type: Type.OBJECT,
        properties: {
          name: {
            type: Type.STRING,
            description: 'Exact name of the suspect whose turn it is next.',
          },
        },
        required: ['name'],
      },
    },
    {
      name: 'end_interrogation',
      description:
        'Concludes the interrogation after Round 5 is finished, or immediately when suspicion hits 100. Always pass the verdict and the spoken closing line.',
      behavior: Behavior.NON_BLOCKING,
      parameters: {
        type: Type.OBJECT,
        properties: {
          verdict: {
            type: Type.STRING,
            description: 'Outcome verdict: "arrest" or "release".',
          },
          closing_line: {
            type: Type.STRING,
            description:
              'Short 1–2 sentence in-character closing line spoken by Inspector Moreau (naming the decisive contradiction on arrest, or a grudging release line).',
          },
        },
        required: ['verdict', 'closing_line'],
      },
    },
  ];
}

/**
 * Constructs the full `LiveConnectConfig` locked into the ephemeral token.
 * Uses Gemini 4 Live fast default mode (omitting `thinkingConfig`) for low latency,
 * with `sessionResumption` and `contextWindowCompression` enabled for resilient multi-round play.
 *
 * @param suspect1 - Display name of Suspect 1.
 * @param suspect2 - Display name of Suspect 2.
 * @param resumptionHandle - Optional previous session resumption handle to restore context.
 * @returns Complete Live API session configuration.
 */
export function buildInspectorLiveConfig(
  suspect1: string,
  suspect2: string,
  resumptionHandle?: string
): LiveConnectConfig {
  logCall('inspectorPromptBuilder.buildInspectorLiveConfig', {
    suspect1,
    suspect2,
    model: CONFIG.MODELS.INSPECTOR,
    hasResumptionHandle: Boolean(resumptionHandle),
  });

  return {
    responseModalities: [Modality.AUDIO],
    systemInstruction: {
      parts: [{ text: buildInspectorSystemInstruction(suspect1, suspect2) }],
    },
    tools: [{ functionDeclarations: buildInspectorToolDeclarations() }],
    speechConfig: {
      languageCode: CONFIG.LIVE_API.LANGUAGE_CODE,
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: CONFIG.LIVE_API.VOICE_NAME,
        },
      },
    },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    realtimeInputConfig: {
      automaticActivityDetection: {
        disabled: true,
      },
    },
    sessionResumption: resumptionHandle ? { handle: resumptionHandle } : {},
    contextWindowCompression: {
      triggerTokens: CONFIG.LIVE_API.CONTEXT_COMPRESSION_TRIGGER_TOKENS,
      slidingWindow: {
        targetTokens: CONFIG.LIVE_API.CONTEXT_COMPRESSION_TARGET_TOKENS,
      },
    },
  };
}
