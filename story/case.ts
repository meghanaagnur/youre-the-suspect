/**
 * Single Authoritative Case File (`story/case.ts`)
 *
 * Feature:
 *   Holds ALL mystery story facts in one shared, pure-TypeScript data file consumed
 *   by both the React client (Waiting Room Alibi Prep, Town Map, Room 01 eavesdrop
 *   + knock) and the Express backend (Inspector Deshmukh's public case brief).
 *
 * Use cases:
 *   - Keep the crime, walking-time map, evidence, Rohan's scripted lines, and fixed
 *     truth roles strictly consistent everywhere in the app.
 *   - Expose `getInspectorPublicCaseBrief()` which strips roles, truth timeline,
 *     player secret, and key clue so the Inspector AI NEVER learns who did it.
 */

import type { AnalystStatementItem, EvidenceItem } from '../shared/types.js';

/** Valid map location identifiers. */
export type LocationId = 'pandal' | 'chai-stall' | 'your-place' | 'shaniwar-wada';

/** Branch filter for lines in Rohan's scripted Room 01 interrogation. */
export type StoryBranch = 'shared' | 'no-knock' | 'knock';

/** Speaker label appearing inside eavesdrop subtitles and prior statements. */
export type StorySpeaker = 'INSPECTOR' | 'ROHAN';

/** Single location dot on the noir paper Town Map (`800×420` viewBox). */
export interface MapLocation {
  id: LocationId;
  name: string;
  subtitle: string;
  x: number;
  y: number;
}

/** Walking route connecting two map locations with time in minutes. */
export interface MapRoute {
  id: string;
  from: LocationId;
  to: LocationId;
  minutes: number;
}

/** Single reply choice in the Waiting Room Alibi Prep conversation. */
export interface AlibiChoice {
  key: '1' | '2' | '3';
  label: string;
  rohanReply: string;
  setDepartureTime?: '9:00' | '9:10';
  addDetail?: string;
}

/** Single timed line in Rohan's scripted Room 01 interrogation. */
export interface StoryTimelineLine {
  id: string;
  startSec: number;
  endSec: number;
  speaker: StorySpeaker;
  text: string;
  branch: StoryBranch;
  /** True during the key question where a knock steers Rohan onto the safe branch. */
  isKnockWindow?: boolean;
}

/** Public case brief safe to send to Inspector Deshmukh (NO roles or truth). */
export interface InspectorPublicCaseBrief {
  crime: {
    id: string;
    title: string;
    location: string;
    timeWindow: string;
    summary: string;
  };
  evidence: EvidenceItem[];
  mapRoutesText: string;
}

/**
 * Unified, single-source-of-truth mystery case file for Checkpoint 3A.
 */
export const STORY_CASE = {
  coSuspectName: 'Rohan',
  agreedStoryTitle: 'YOUR AGREED STORY',
  door02LockedToast: 'Locked: wait for your turn',
  door02UnlockedNotice: 'Your turn. Press [E] to enter.',
  knockLine: '*knock*',
  knockReactionLine: {
    speaker: 'INSPECTOR' as StorySpeaker,
    text: '...Was that someone at the door?',
  },

  /** Public crime facts known to players and Inspector. */
  crime: {
    id: 'KP-409',
    title: 'The Missing Silver Modak',
    location: 'Kasba Peth Ganpati Pandal, Pune',
    timeWindow: 'Offering case found open at 9:05 PM',
    summary:
      'The silver modak offering vanished from the Kasba Peth Ganpati pandal. The offering case was found open at 9:05 PM.',
  },

  /** Four key locations rendered on the noir Town Map. */
  locations: [
    { id: 'pandal', name: 'Pandal', subtitle: 'Kasba Peth Ganpati', x: 210, y: 125 },
    { id: 'chai-stall', name: 'Chai stall', subtitle: 'Corner Tea Tapri', x: 560, y: 100 },
    { id: 'your-place', name: 'Your place', subtitle: "Player's Flat", x: 185, y: 315 },
    { id: 'shaniwar-wada', name: 'Shaniwar Wada', subtitle: 'Old Fort Gate', x: 605, y: 310 },
  ] satisfies readonly MapLocation[],

  /** Walking times (in minutes) between locations. */
  routes: [
    { id: 'pandal-chai', from: 'pandal', to: 'chai-stall', minutes: 8 },
    { id: 'pandal-flat', from: 'pandal', to: 'your-place', minutes: 12 },
    { id: 'chai-wada', from: 'chai-stall', to: 'shaniwar-wada', minutes: 10 },
    { id: 'flat-wada', from: 'your-place', to: 'shaniwar-wada', minutes: 15 },
    { id: 'pandal-wada', from: 'pandal', to: 'shaniwar-wada', minutes: 9 },
  ] satisfies readonly MapRoute[],

  /**
   * Fixed canonical roles and truth timeline.
   * NEVER sent to the Inspector AI prompt.
   */
  roles: {
    culprit: 'ROHAN' as const,
    playerStatus: 'INNOCENT_COVERING' as const,
    truthTimeline: [
      { time: '8:40 PM', event: 'Rohan buys chai at the stall.' },
      { time: '8:52 PM', event: 'A volunteer sees Rohan slip behind the pandal.' },
      { time: '9:05 PM', event: 'The offering case is found open.' },
    ],
    playerSecret:
      "Your secret: you told your boss you were sick today. You're innocent of the theft, but you're covering for Rohan.",
    keyClue:
      "The stall is 8 minutes from the pandal, so Rohan couldn't be at the stall until 9:00 AND be seen behind the pandal at 8:52.",
  },

  /** Evidence cards the Inspector can reveal during interrogation. */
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
  ] satisfies readonly EvidenceItem[],

  /** Waiting-room Alibi Prep conversation between Rohan and the player. */
  alibiPrep: {
    title: 'ALIBI PREP',
    rohanOpeningLine:
      'Okay, listen. Pandal till 9:00. Swiggy at your place. Auto at 9:40. Got it?',
    choices: [
      {
        key: '1',
        label: 'Got it. 9:00, Swiggy, auto.',
        rohanReply: 'Good. Stick to 9:00 — no matter how hard Deshmukh pushes.',
        setDepartureTime: '9:00',
      },
      {
        key: '2',
        label: '9:00 is too early. The chai guy saw us at 9:10.',
        rohanReply: 'Fine, 9:10 it is. Pandal till 9:10, Swiggy at 9:20, auto at 9:40.',
        setDepartureTime: '9:10',
      },
      {
        key: '3',
        label: 'What if they ask who paid for the auto?',
        rohanReply: 'Say I did.',
        addDetail: 'Rohan paid for the auto.',
      },
    ] satisfies readonly AlibiChoice[],
  },

  /** Checkpoint 2 scripted Room 01 interrogation timeline (including the chai stall claim). */
  timeline: [
    {
      id: 'l1',
      startSec: 0,
      endSec: 6,
      speaker: 'INSPECTOR',
      text: 'Sit straight, Rohan. The silver modak vanished from Kasba Peth pandal. The case was found open at 9:05 PM.',
      branch: 'shared',
    },
    {
      id: 'l2',
      startSec: 6,
      endSec: 12,
      speaker: 'ROHAN',
      text: 'Arre Inspector, I swear we did not touch the modak. We were just passing by for darshan.',
      branch: 'shared',
    },
    {
      id: 'l3',
      startSec: 12,
      endSec: 19,
      speaker: 'INSPECTOR',
      text: 'A volunteer saw someone near the back of the pandal around 8:50 PM.',
      branch: 'shared',
    },
    {
      id: 'l4',
      startSec: 19,
      endSec: 26,
      speaker: 'ROHAN',
      text: 'I was at the chai stall until 9:00, then walked to the pandal to meet [player].',
      branch: 'shared',
    },
    {
      id: 'l5',
      startSec: 26,
      endSec: 33,
      speaker: 'INSPECTOR',
      text: 'Barobar. Walk me through where you two went right after the pandal.',
      branch: 'shared',
    },
    {
      id: 'l6',
      startSec: 33,
      endSec: 40,
      speaker: 'ROHAN',
      text: 'We went back to the flat, ate the Swiggy order at 9:20, then took an auto to Shaniwar Wada.',
      branch: 'shared',
    },
    {
      id: 'key-q',
      startSec: 40,
      endSec: 46,
      speaker: 'INSPECTOR',
      text: 'What time did you two leave the pandal?',
      branch: 'shared',
      isKnockWindow: true,
    },
    // NO KNOCK branch: Rohan locks in 9:30, conflicting with agreed story & 9:20 Swiggy receipt.
    {
      id: 'nk1',
      startSec: 46,
      endSec: 53,
      speaker: 'ROHAN',
      text: 'Around 9:30, I think.',
      branch: 'no-knock',
    },
    {
      id: 'nk2',
      startSec: 53,
      endSec: 60,
      speaker: 'INSPECTOR',
      text: "9:30? Achha, I'm writing that down in ink, Rohan. Let's see if your partner remembers the same clock.",
      branch: 'no-knock',
    },
    {
      id: 'nk3',
      startSec: 60,
      endSec: 65,
      speaker: 'ROHAN',
      text: 'Wait—maybe a bit earlier? I was not really watching the time.',
      branch: 'no-knock',
    },
    {
      id: 'nk4',
      startSec: 65,
      endSec: 70,
      speaker: 'INSPECTOR',
      text: 'Too late, beta. Wait outside. Send your friend into Room 02.',
      branch: 'no-knock',
    },
    // KNOCK branch: knock breaks Rohan's train of thought so no departure time is locked in.
    {
      id: 'k1',
      startSec: 46,
      endSec: 52,
      speaker: 'INSPECTOR',
      text: '...Was that someone at the door?',
      branch: 'knock',
    },
    {
      id: 'k2',
      startSec: 52,
      endSec: 60,
      speaker: 'ROHAN',
      text: 'Sorry Inspector, left from where exactly? The pandal or the chai stall? I want to get it right.',
      branch: 'knock',
    },
    {
      id: 'k3',
      startSec: 60,
      endSec: 68,
      speaker: 'INSPECTOR',
      text: "Hmm. We'll come back to that. Step outside, Rohan. Send your friend into Room 02.",
      branch: 'knock',
    },
  ] satisfies readonly StoryTimelineLine[],
} as const;

/**
 * Replaces the `[player]` placeholder in scripted story lines with the real player name.
 *
 * @param text - Raw story line text.
 * @param playerName - Active Suspect 1 name.
 * @returns Personalized dialogue text.
 */
export function formatLineForPlayer(text: string, playerName: string): string {
  const safeName = playerName.trim() || 'your friend';
  return text.replace(/\[player\]/g, safeName);
}

/**
 * Formats the player's current agreed alibi summary based on Waiting Room choices.
 *
 * @param departureTime - Agreed pandal departure time (`'9:00'` or `'9:10'`).
 * @param autoPayerAdded - True if choice 3 was picked to add auto payment detail.
 * @returns Human-readable agreed story sentence for the persistent HUD card.
 */
export function formatAgreedStory(
  departureTime: '9:00' | '9:10',
  autoPayerAdded: boolean
): string {
  const base = `We left the pandal at ${departureTime}, ate at your place (the Swiggy order at 9:20), then took an auto to Shaniwar Wada at 9:40.`;
  return autoPayerAdded ? `${base} Rohan paid for the auto.` : base;
}

/**
 * Returns the public case brief SAFE to pass into Inspector Deshmukh's system prompt.
 * Strictly excludes `roles`, `truthTimeline`, `playerSecret`, and `keyClue`.
 *
 * @param playerName - Active Suspect 1 display name for evidence placeholder substitution.
 * @returns Public crime facts, revealable evidence, and walking-time map summary.
 */
export function getInspectorPublicCaseBrief(playerName: string): InspectorPublicCaseBrief {
  const locationById = new Map(STORY_CASE.locations.map((loc) => [loc.id, loc.name]));
  const mapRoutesText = STORY_CASE.routes
    .map((route) => {
      const fromName = locationById.get(route.from) ?? route.from;
      const toName = locationById.get(route.to) ?? route.to;
      return `- ${fromName} to ${toName}: ${route.minutes} min walk`;
    })
    .join('\n');

  const evidence: EvidenceItem[] = STORY_CASE.evidence.map((item) => ({
    ...item,
    text: item.text.replace('Suspect 1', playerName),
  }));

  return {
    crime: { ...STORY_CASE.crime },
    evidence,
    mapRoutesText,
  };
}

/**
 * Computes the total duration (in seconds) of the active Room 01 story branch.
 *
 * @param knockSucceeded - True if the player knocked during the key question window.
 * @returns End timestamp in seconds.
 */
export function getBranchDurationSec(knockSucceeded: boolean): number {
  const branch: StoryBranch = knockSucceeded ? 'knock' : 'no-knock';
  let maxEnd = 0;
  for (const line of STORY_CASE.timeline) {
    if (line.branch === 'shared' || line.branch === branch) {
      if (line.endSec > maxEnd) {
        maxEnd = line.endSec;
      }
    }
  }
  return maxEnd;
}

/**
 * Finds the active scripted line at elapsed time `elapsedSec` for the current branch.
 *
 * @param elapsedSec - Elapsed scene time in seconds.
 * @param knockSucceeded - Whether the player landed a valid knock during the window.
 * @param playerName - Active Suspect 1 name for `[player]` substitution.
 * @returns Active `StoryTimelineLine` or `null` if past the end.
 */
export function getActiveStoryLine(
  elapsedSec: number,
  knockSucceeded: boolean,
  playerName = 'Meghana'
): StoryTimelineLine | null {
  const branch: StoryBranch = knockSucceeded ? 'knock' : 'no-knock';
  for (const line of STORY_CASE.timeline) {
    if (line.branch !== 'shared' && line.branch !== branch) {
      continue;
    }
    if (elapsedSec >= line.startSec && elapsedSec < line.endSec) {
      return {
        ...line,
        text: formatLineForPlayer(line.text, playerName),
      };
    }
  }
  return null;
}

/**
 * Builds the chronological `priorStatements` array handed into Room 02 for the
 * Analyst and Inspector Deshmukh based on which branch actually occurred.
 *
 * @param knockSucceeded - True if the player knocked during the key question window.
 * @param playerName - Active Suspect 1 name for `[player]` substitution.
 * @returns Array of `{ speaker, text }` statements from Rohan's completed interrogation.
 */
export function buildPriorStatements(
  knockSucceeded: boolean,
  playerName = 'Meghana'
): AnalystStatementItem[] {
  const branch: StoryBranch = knockSucceeded ? 'knock' : 'no-knock';

  return STORY_CASE.timeline
    .filter((line) => line.branch === 'shared' || line.branch === branch)
    .filter((line) => !(knockSucceeded && line.id === 'k1'))
    .map((line) => ({
      speaker: line.speaker,
      text: formatLineForPlayer(line.text, playerName),
    }));
}
