/**
 * Single Authoritative Case File (`story/case.ts`)
 *
 * Feature:
 *   Holds ALL mystery story facts for "The Mona Lisa Switch" in one shared,
 *   pure-TypeScript data file consumed by both the React client (Hall Alibi Prep,
 *   Museum Floor Plan, Leo's eavesdrop + glass knock, and Endings) and the Express
 *   backend (Inspector Moreau's public case brief and the Analyst agent).
 *
 * Use cases:
 *   - Keep the Musée Lumière crime, 5-room museum walking times, 5 evidence items,
 *     Leo's scripted lines, and fixed heist truth strictly consistent everywhere.
 *   - Expose `getInspectorPublicCaseBrief()` which strips hidden roles, truth timeline,
 *     and secret plan so Inspector Moreau NEVER sees who actually swapped the painting.
 */

import type { AnalystStatementItem, EvidenceItem } from '../shared/types.js';

/** Valid Musée Lumière floor plan room identifiers. */
export type LocationId =
  | 'kitchen'
  | 'grand-gallery'
  | 'terrace'
  | 'wine-cellar'
  | 'loading-dock';

/** Branch filter for lines in Leo's scripted interrogation. */
export type StoryBranch = 'shared' | 'no-knock' | 'knock';

/** Speaker label appearing inside eavesdrop subtitles and prior statements. */
export type StorySpeaker = 'INSPECTOR' | 'LEO';

/** Player's chosen alibi station from Hall Alibi Prep. */
export type AlibiStation = 'terrace' | 'kitchen';

/** Single room node on the noir paper Museum Floor Plan (`800×420` viewBox). */
export interface MapLocation {
  id: LocationId;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  /** Architectural room footprint width/height for the museum floor plan. */
  roomW: number;
  roomH: number;
}

/** Walking route connecting two museum rooms with walking time in minutes. */
export interface MapRoute {
  id: string;
  from: LocationId;
  to: LocationId;
  minutes: number;
  note?: string;
}

/** Single reply choice in the Hall Alibi Prep conversation with Leo. */
export interface AlibiChoice {
  key: '1' | '2' | '3';
  label: string;
  partnerReply: string;
  setStation?: AlibiStation;
  addDetail?: string;
}

/** Single timed line in Leo's scripted interrogation. */
export interface StoryTimelineLine {
  id: string;
  startSec: number;
  endSec: number;
  speaker: StorySpeaker;
  text: string;
  branch: StoryBranch;
  /** True during the key question where knocking on the glass steers Leo onto the safe branch. */
  isKnockWindow?: boolean;
}

/** Public case brief safe to send to Inspector Moreau (NO roles or truth). */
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
 * Unified, single-source-of-truth mystery case file: "The Mona Lisa Switch".
 */
export const STORY_CASE = {
  inspectorName: 'Inspector Moreau',
  inspectorShortName: 'Moreau',
  policeDepartment: 'PRÉFECTURE DE POLICE · PARIS',
  coSuspectName: 'Leo',
  agreedStoryTitle: 'YOUR COVER PLAN',
  doorLockedToast: 'Wait for your turn — Leo is inside.',
  doorUnlockedNotice: 'Your turn. Press [E] at the door to enter.',
  knockLine: '*knock*',
  knockReactionLine: {
    speaker: 'INSPECTOR' as StorySpeaker,
    text: '...Was that someone at the glass?',
  },

  /** Public crime facts known to players and Inspector Moreau. */
  crime: {
    id: 'ML-1503',
    title: 'The Mona Lisa Switch',
    location: 'Musée Lumière, Paris',
    timeWindow: '21:30 – 23:10, Black-Tie Gala',
    summary:
      'During a one-night black-tie gala at the Musée Lumière in Paris, where the Mona Lisa is on special loan, a restorer notices at 23:10 that the varnish is wrong: the painting on the wall is a forgery. The real Mona Lisa is gone.',
  },

  /** Five key museum rooms rendered on the noir Museum Floor Plan. */
  locations: [
    {
      id: 'kitchen',
      name: 'Kitchen',
      subtitle: 'Catering Prep',
      x: 155,
      y: 118,
      roomW: 150,
      roomH: 88,
    },
    {
      id: 'grand-gallery',
      name: 'Grand Gallery',
      subtitle: 'Mona Lisa Loan',
      x: 405,
      y: 118,
      roomW: 186,
      roomH: 96,
    },
    {
      id: 'loading-dock',
      name: 'Loading Dock',
      subtitle: 'Service Exit',
      x: 655,
      y: 124,
      roomW: 156,
      roomH: 88,
    },
    {
      id: 'terrace',
      name: 'Terrace',
      subtitle: 'Gala Courtyard',
      x: 175,
      y: 316,
      roomW: 168,
      roomH: 88,
    },
    {
      id: 'wine-cellar',
      name: 'Wine Cellar',
      subtitle: 'Vaulted Cellar',
      x: 635,
      y: 316,
      roomW: 168,
      roomH: 88,
    },
  ] satisfies readonly MapLocation[],

  /** Walking times (in minutes) between museum spaces. */
  routes: [
    {
      id: 'kitchen-gallery',
      from: 'kitchen',
      to: 'grand-gallery',
      minutes: 3,
      note: 'Service Corridor',
    },
    { id: 'kitchen-terrace', from: 'kitchen', to: 'terrace', minutes: 2 },
    { id: 'terrace-gallery', from: 'terrace', to: 'grand-gallery', minutes: 4 },
    { id: 'cellar-dock', from: 'wine-cellar', to: 'loading-dock', minutes: 2 },
    { id: 'cellar-gallery', from: 'wine-cellar', to: 'grand-gallery', minutes: 6 },
    { id: 'dock-gallery', from: 'loading-dock', to: 'grand-gallery', minutes: 5 },
  ] satisfies readonly MapRoute[],

  /**
   * Fixed canonical heist roles and real timeline.
   * NEVER sent to Inspector Moreau's AI prompt.
   */
  roles: {
    culprit: 'BOTH' as const,
    playerStatus: 'ACCOMPLICE' as const,
    truthSummary: 'You and Leo pulled the switch together.',
    truthTimeline: [
      {
        time: '21:38',
        event: 'You and Leo wheel a catering cart (forgery hidden inside) out of the kitchen.',
      },
      { time: '21:40', event: 'Leo loops the Grand Gallery camera for 6 minutes.' },
      { time: '21:41', event: 'Your staff keycard opens the service corridor.' },
      { time: '21:42–21:47', event: 'You and Leo swap the paintings.' },
      {
        time: '21:55',
        event: 'The real painting leaves the loading dock in a wine crate; Leo signs the delivery note.',
      },
    ],
    playerSecret:
      'THE PLAN: You and Leo swapped the Mona Lisa together. Claim you were APART all night — defend only yourself, and NEVER vouch for where Leo was.',
    defaultKeyClue:
      "Your staff keycard opened the service corridor at 21:41 — one minute after the Grand Gallery camera looped and three minutes after the catering cart left the kitchen.",
    leoFateArrested:
      'With you in custody and Leo’s initials on the 21:55 loading-dock delivery note, Préfecture detectives pick Leo up before dawn.',
    leoFateWalkFree:
      'Leo walks out into the Paris night beside you — for now. The loading-dock delivery note with his initials still sits on Moreau’s desk.',
  },

  /** Five evidence cards Inspector Moreau can reveal during interrogation. */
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
  ] satisfies readonly EvidenceItem[],

  /** Hall Alibi Prep conversation between Leo and the player. */
  alibiPrep: {
    title: 'ALIBI PREP',
    partnerOpeningLine:
      'Listen closely. We were APART all night — I stayed in the wine cellar, you worked the terrace. Defend only yourself. Never vouch for me, okay?',
    choices: [
      {
        key: '1',
        label: 'Got it. Terrace for me, cellar for you. We barely crossed paths.',
        partnerReply: 'Parfait. Stick to your own station — if Moreau asks about me, say you have no idea.',
        setStation: 'terrace',
      },
      {
        key: '2',
        label: 'Too many cameras on the terrace. I will say I stayed in the kitchen.',
        partnerReply: 'Smart. Kitchen prep all night for you, cellar inventory for me. Stay separate.',
        setStation: 'kitchen',
      },
      {
        key: '3',
        label: 'What if Moreau brings up my staff keycard?',
        partnerReply: 'Say you left it clipped to a tray in the kitchen. Never tie it to me.',
        addDetail: 'If asked about your keycard, say you misplaced it in the kitchen.',
      },
    ] satisfies readonly AlibiChoice[],
  },

  /** Scripted interrogation timeline for Leo (watched through the 6 m clear glass). */
  timeline: [
    {
      id: 'l1',
      startSec: 0,
      endSec: 6,
      speaker: 'INSPECTOR',
      text: 'Take a seat, Leo. At 23:10 our restorer noticed the varnish on the Mona Lisa was wrong. A forgery hangs in the Grand Gallery.',
      branch: 'shared',
    },
    {
      id: 'l2',
      startSec: 6,
      endSec: 12,
      speaker: 'LEO',
      text: 'Inspector, I am just gala catering staff. I poured champagne and checked crates — I never went near the gallery.',
      branch: 'shared',
    },
    {
      id: 'l3',
      startSec: 12,
      endSec: 19,
      speaker: 'INSPECTOR',
      text: 'Tiens. And where exactly were you between 21:30 and 22:00?',
      branch: 'shared',
    },
    {
      id: 'l4',
      startSec: 19,
      endSec: 26,
      speaker: 'LEO',
      text: 'Down in the wine cellar taking stock, completely alone. I did not even see [player] after the gala started.',
      branch: 'shared',
    },
    {
      id: 'l5',
      startSec: 26,
      endSec: 33,
      speaker: 'INSPECTOR',
      text: 'C’est curieux — the cellar log shows not a single bottle signed out between 21:30 and 22:10.',
      branch: 'shared',
    },
    {
      id: 'l6',
      startSec: 33,
      endSec: 40,
      speaker: 'LEO',
      text: 'I was counting unopened cases for the midnight toast, not opening them. Nobody needed to sign anything.',
      branch: 'shared',
    },
    {
      id: 'key-q',
      startSec: 40,
      endSec: 46,
      speaker: 'INSPECTOR',
      text: 'And your colleague [player] — do you know where they were around 21:45?',
      branch: 'shared',
      isKnockWindow: true,
    },
    // NO KNOCK branch: Leo slips and vouches for the player being on the terrace at 21:45 (clashes with E4 & kitchen choice).
    {
      id: 'nk1',
      startSec: 46,
      endSec: 53,
      speaker: 'LEO',
      text: 'Oh, [player] was definitely out on the terrace serving champagne at 21:45 — nowhere near the gallery.',
      branch: 'no-knock',
    },
    {
      id: 'nk2',
      startSec: 53,
      endSec: 60,
      speaker: 'INSPECTOR',
      text: 'For someone locked in the wine cellar, Leo, you know a remarkable amount about the terrace. I am writing that down.',
      branch: 'no-knock',
    },
    {
      id: 'nk3',
      startSec: 60,
      endSec: 65,
      speaker: 'LEO',
      text: 'Wait — I only meant that was their assigned station, Inspector.',
      branch: 'no-knock',
    },
    {
      id: 'nk4',
      startSec: 65,
      endSec: 70,
      speaker: 'INSPECTOR',
      text: 'Très bien. Wait outside on the bench, Leo. Send your colleague in.',
      branch: 'no-knock',
    },
    // KNOCK branch: knocking on the glass jolts Leo so he remembers NOT to vouch for the player.
    {
      id: 'k1',
      startSec: 46,
      endSec: 52,
      speaker: 'INSPECTOR',
      text: '...Was that someone at the glass?',
      branch: 'knock',
    },
    {
      id: 'k2',
      startSec: 52,
      endSec: 60,
      speaker: 'LEO',
      text: 'Forgive me, Inspector — I honestly could not say where [player] was. We worked completely separate stations all evening.',
      branch: 'knock',
    },
    {
      id: 'k3',
      startSec: 60,
      endSec: 68,
      speaker: 'INSPECTOR',
      text: 'Hmm. We shall come back to that. Step outside, Leo. Send your colleague in.',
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
  const safeName = playerName.trim() || 'your colleague';
  return text.replace(/\[player\]/g, safeName);
}

/**
 * Formats the player's current agreed cover plan summary based on Hall Alibi Prep choices.
 *
 * @param station - Agreed player station (`'terrace'` or `'kitchen'`).
 * @param keycardCoverAdded - True if choice 3 was picked to add the misplaced-keycard cover.
 * @returns Human-readable cover plan sentence for the persistent HUD card.
 */
export function formatAgreedStory(
  station: AlibiStation,
  keycardCoverAdded: boolean
): string {
  const stationCopy =
    station === 'kitchen'
      ? 'You stayed plating in the Kitchen all night.'
      : 'You stayed serving on the Terrace all night.';
  const base = `Claim you and Leo were APART. ${stationCopy} Never vouch for where Leo was.`;
  return keycardCoverAdded
    ? `${base} If asked about your keycard, say you misplaced it in the kitchen.`
    : base;
}

/**
 * Returns the public case brief SAFE to pass into Inspector Moreau's system prompt.
 * Strictly excludes `roles`, `truthTimeline`, `playerSecret`, and hidden heist details.
 *
 * @param playerName - Active Suspect 1 display name for evidence placeholder substitution.
 * @returns Public crime facts, revealable evidence (E1–E5), and museum walking-time summary.
 */
export function getInspectorPublicCaseBrief(playerName: string): InspectorPublicCaseBrief {
  const locationById = new Map(STORY_CASE.locations.map((loc) => [loc.id, loc.name]));
  const mapRoutesText = STORY_CASE.routes
    .map((route) => {
      const fromName = locationById.get(route.from) ?? route.from;
      const toName = locationById.get(route.to) ?? route.to;
      const via = 'note' in route && route.note ? ` (via the ${route.note})` : '';
      return `- ${fromName} to ${toName}: ${route.minutes} min walk${via}`;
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
 * Computes the total duration (in seconds) of the active scripted story branch.
 *
 * @param knockSucceeded - True if the player knocked on the glass during the key question window.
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
 * @param knockSucceeded - Whether the player landed a valid glass knock during the window.
 * @param playerName - Active Suspect 1 name for `[player]` substitution.
 * @returns Active `StoryTimelineLine` or `null` if past the end.
 */
export function getActiveStoryLine(
  elapsedSec: number,
  knockSucceeded: boolean,
  playerName = 'Claire'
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
 * Builds the chronological `priorStatements` array handed into the player's interrogation
 * for the Analyst and Inspector Moreau based on which branch actually occurred.
 *
 * @param knockSucceeded - True if the player knocked on the glass during the key question window.
 * @param playerName - Active Suspect 1 name for `[player]` substitution.
 * @returns Array of `{ speaker, text }` statements from Leo's completed interrogation.
 */
export function buildPriorStatements(
  knockSucceeded: boolean,
  playerName = 'Claire'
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
