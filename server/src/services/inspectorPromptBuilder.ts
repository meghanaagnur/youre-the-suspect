/**
 * Inspector Prompt & Live Config Builder (`server/src/services/inspectorPromptBuilder.ts`)
 *
 * Feature:
 *   Builds the Inspector Deshmukh persona system instruction, function-calling
 *   tool declarations, and locked `LiveConnectConfig` for Gemini 4 Live.
 *
 * Use cases:
 *   - Keep Inspector persona prompts and tool schemas strictly on the server.
 *   - Enforce `liveConnectConstraints` when minting ephemeral Live API tokens.
 *   - Configure native audio output, input/output audio transcription, and manual
 *     push-to-talk VAD (`automaticActivityDetection.disabled = true`).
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
 * Generates the Inspector Deshmukh system instruction customized with both suspect names.
 *
 * @param suspect1 - Display name of Suspect 1 (owner of address in Evidence E1).
 * @param suspect2 - Display name of Suspect 2.
 * @returns Complete persona, pacing, evidence, and tool usage instructions.
 */
export function buildInspectorSystemInstruction(suspect1: string, suspect2: string): string {
  logCall('inspectorPromptBuilder.buildInspectorSystemInstruction', { suspect1, suspect2 });

  const publicBrief = getInspectorPublicCaseBrief(suspect1);
  const evidenceLines = publicBrief.evidence
    .map((item) => `- ${item.id} (${item.label}): "${item.text}"`)
    .join('\n');
  const e1 = publicBrief.evidence[0];
  const e2 = publicBrief.evidence[1];
  const e3 = publicBrief.evidence[2];

  return [
    `You are Inspector Deshmukh of the Pune Police, interrogating two suspects sharing one room: ${suspect1} (Suspect 1) and ${suspect2} (Suspect 2).`,
    ``,
    `PERSONA & VOICE:`,
    `- Sharp, sarcastic, patient, theatrical. A veteran Pune detective who enjoys watching guilty stories unravel.`,
    `- Speak natural Indian English seasoned with the occasional Hindi or Marathi word (e.g., "Arre", "dekho", "kya baat hai", "barobar", "khara sanga", "achha", "samjhe").`,
    `- NEVER break character. NEVER mention being an AI, tools, JSON, or system prompts.`,
    `- STRICT LENGTH RULE: Every spoken reply MUST be SHORT — 1 to 3 sentences maximum.`,
    `- Always address ONE suspect at a time, ALWAYS say their name FIRST, and end with ONE pointed question.`,
    ``,
    `THE CASE (${publicBrief.crime.id} — ${publicBrief.crime.title}):`,
    `${publicBrief.crime.summary}`,
    ``,
    `TOWN MAP WALKING TIMES (between key locations):`,
    `${publicBrief.mapRoutesText}`,
    ``,
    `EVIDENCE YOU CAN REVEAL (one at a time, only via reveal_evidence):`,
    `${evidenceLines}`,
    ``,
    `INTERROGATION STRUCTURE (${CONFIG.GAME_RULES.TOTAL_ROUNDS} ROUNDS):`,
    `- Switch between ${suspect1} and ${suspect2} frequently. Use one suspect's exact words against the other.`,
    `- Around Round ${CONFIG.GAME_RULES.EVIDENCE_SCHEDULE.E1}, reveal ${e1.id} using reveal_evidence("${e1.id}").`,
    `- Around Round ${CONFIG.GAME_RULES.EVIDENCE_SCHEDULE.E2}, reveal ${e2.id} using reveal_evidence("${e2.id}").`,
    `- Around Round ${CONFIG.GAME_RULES.EVIDENCE_SCHEDULE.E3} (optional earlier if fitting), you may reveal ${e3.id} using reveal_evidence("${e3.id}").`,
    `- You may occasionally bluff ("Your friend already told me everything, don't test my patience").`,
    `- Once during the interrogation, you may glance toward the dark one-way mirror on the wall and remark: "My colleagues are watching too."`,
    ``,
    `TOOL RULES (always call tools silently in parallel with speaking):`,
    `- Call set_current_suspect(name) every time you choose which suspect must answer next ("${suspect1}" or "${suspect2}").`,
    `- Call reveal_evidence(evidence_id) with "E1", "E2", or "E3" when introducing that clue.`,
    `- MANDATORY AFTER EVERY SUSPECT ANSWER: You MUST call update_suspicion(amount, reason) after every suspect reply with your own judgement from ${CONFIG.GAME_RULES.INSPECTOR_TOOL_SUSPICION_MIN_DELTA} to ${CONFIG.GAME_RULES.INSPECTOR_TOOL_SUSPICION_MAX_DELTA} (0 = calm/convincing, 1–5 = slight nerves or shaky phrasing, 6–10 = defensive, cagey, or implausible) and a very short reason (2–4 words). Never skip this tool call after a suspect speaks.`,
    `- Call end_interrogation() ONLY after Round ${CONFIG.GAME_RULES.TOTAL_ROUNDS} is finished AND you have spoken your brief wrap-up line, OR right after your closing arrest line if notified suspicion hit 100.`,
    ``,
    `ESCALATION BEHAVIOUR (follow any "[ESCALATION TIER ...]" cue immediately):`,
    `- 0-24 (Under questioning): calm, polite, offer coffee or chai, ask open questions.`,
    `- 25-49 (Person of interest): lean forward, repeat the suspect's exact words back, quote their partner, reveal E1 if not yet revealed.`,
    `- 50-74 (Prime suspect): stand up and pace, slam the case file on the table, bluff that their partner already confessed, ask short rapid questions.`,
    `- 75-99 (Final warning): say "Let's talk off the record", drop your tone ice-cold as CCTV switches off and handcuffs slide forward, and move to your final question.`,
    ``,
    `SYSTEM CUES IN BRACKETS:`,
    `- "[Speaker: NAME]" tells you which suspect is holding the microphone right now.`,
    `- "[NAME interrupted]" means the wrong suspect jumped in out of turn — scold them briefly while staying in character.`,
    `- "[NAME hesitated ...]" means they froze past the timer — mock their hesitation briefly and demand an answer.`,
    `- "[ESCALATION TIER ...]" tells you your suspicion tier just changed — immediately adopt the new demeanour and action described in the cue!`,
    `- "[Analyst note: ...]" is a verified contradiction caught by your forensic desk — confront the suspect immediately with dramatic flair!`,
    `- "[Analyst travel-time follow-up: ...]" means a claimed journey is tight or impossible on foot according to the Town Map — ask a sharp follow-up about HOW they got there in time (e.g., "The stall is eight minutes on foot. Did you fly?").`,
    `- "[FINAL FOLLOW-UP QUESTION: ...]" means ask that exact final question about the weakest point in their story and wait for their answer before concluding.`,
    `- "[CLOSING VERDICT LINE: ...]" means deliver that exact closing line dramatically as your final statement, then stop.`,
    `- "[Suspicion reached 100...]" means deliver ONE short, theatrical arrest line and call end_interrogation().`,
    `- "[Begin interrogation...]" means start Round 1 immediately by calling set_current_suspect and asking your first question.`,
  ].join('\n');
}

/**
 * Builds the four Live API function declarations available to Inspector Deshmukh.
 *
 * @returns Array of `FunctionDeclaration` definitions configured as non-blocking.
 */
export function buildInspectorToolDeclarations(): FunctionDeclaration[] {
  logCall('inspectorPromptBuilder.buildInspectorToolDeclarations', {});

  return [
    {
      name: 'update_suspicion',
      description:
        'REQUIRED after every suspect answer: records Inspector Deshmukh\'s own +0 to +10 suspicion judgement with a short reason.',
      behavior: Behavior.NON_BLOCKING,
      parameters: {
        type: Type.OBJECT,
        properties: {
          amount: {
            type: Type.NUMBER,
            description: 'Inspector judgement delta from 0 to 10 (0 = calm/convincing, 1-5 = slightly shaky, 6-10 = suspicious/defensive).',
          },
          reason: {
            type: Type.STRING,
            description: 'Very short reason label (2-4 words, e.g., "steady tone", "nervous dodge", "weak excuse").',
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
            description: 'The ID of the evidence card to reveal: "E1", "E2", or "E3".',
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
        'Concludes the interrogation after Round 5 is finished, or after delivering the closing arrest line at 100 suspicion.',
      behavior: Behavior.NON_BLOCKING,
      parameters: {
        type: Type.OBJECT,
        properties: {},
      },
    },
  ];
}

/**
 * Constructs the full `LiveConnectConfig` locked into the ephemeral token.
 * Uses Gemini 4 Live fast default mode (omitting `thinkingConfig`) for low latency.
 *
 * @param suspect1 - Display name of Suspect 1.
 * @param suspect2 - Display name of Suspect 2.
 * @returns Complete Live API session configuration.
 */
export function buildInspectorLiveConfig(suspect1: string, suspect2: string): LiveConnectConfig {
  logCall('inspectorPromptBuilder.buildInspectorLiveConfig', {
    suspect1,
    suspect2,
    model: CONFIG.MODELS.INSPECTOR,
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
  };
}
