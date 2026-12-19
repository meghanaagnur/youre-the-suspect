/**
 * Checkpoint 2 Story Data (`client/src/story/case.ts`)
 *
 * Feature:
 *   Single editable data file holding all scripted narrative content for the
 *   agreed alibi card, Rohan's Room 01 interrogation timeline (both `no-knock`
 *   and `knock` branches), door prompts, and subtitle reactions.
 *
 * Use cases:
 *   - Rewrite dialogue, timings, or branch lines without modifying station logic.
 *   - Feed Rohan's actual spoken statements into the unmodified interrogation component
 *     as `priorStatements` when the player enters Room 02.
 */

import type { AnalystStatementItem } from '../../../shared/types.js';
import { logCall } from '../utils/logger.js';

/** Branch filter for lines in Rohan's scripted timeline. */
export type StoryBranch = 'shared' | 'no-knock' | 'knock';

/** Speaker label appearing inside eavesdrop subtitles and prior statements. */
export type StorySpeaker = 'INSPECTOR' | 'ROHAN';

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

/**
 * Editable story content for Checkpoint 2 ("Eavesdrop + Knock").
 */
export const STORY_CASE = {
  coSuspectName: 'Rohan',
  agreedStoryTitle: 'YOUR AGREED STORY WITH ROHAN',
  agreedStoryText:
    'We left the pandal at 9:00, ate at your place (the Swiggy order at 9:20), then took an auto to Shaniwar Wada at 9:40.',
  door02LockedToast: 'Locked: wait for your turn',
  door02UnlockedNotice: 'Your turn. Press [E] to enter.',
  knockLine: '*knock*',
  knockReactionLine: {
    speaker: 'INSPECTOR' as StorySpeaker,
    text: '...Was that someone at the door?',
  },
  timeline: [
    {
      id: 'l1',
      startSec: 0,
      endSec: 6,
      speaker: 'INSPECTOR',
      text: 'Sit straight, Rohan. The silver modak vanished from Kasba Peth pandal between 9 and 10 PM.',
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
      text: 'A volunteer saw both of you hovering near the offering table around 8:45 PM.',
      branch: 'shared',
    },
    {
      id: 'l4',
      startSec: 19,
      endSec: 26,
      speaker: 'ROHAN',
      text: 'It was packed, sir. We only waited a few minutes near the lights and bought prasad.',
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
    // NO KNOCK branch: Rohan locks in 9:30, clashing with 9:00 agreed story & 9:20 Swiggy receipt.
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
    // KNOCK branch: knock breaks Rohan's train of thought so no time is locked in.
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
 * Computes the total duration (in seconds) of the active story branch.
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
 * @returns Active `StoryTimelineLine` or `null` if past the end.
 */
export function getActiveStoryLine(
  elapsedSec: number,
  knockSucceeded: boolean
): StoryTimelineLine | null {
  const branch: StoryBranch = knockSucceeded ? 'knock' : 'no-knock';
  for (const line of STORY_CASE.timeline) {
    if (line.branch !== 'shared' && line.branch !== branch) {
      continue;
    }
    if (elapsedSec >= line.startSec && elapsedSec < line.endSec) {
      return line;
    }
  }
  return null;
}

/**
 * Builds the chronological `priorStatements` array handed into Room 02 for the
 * Analyst and Inspector Deshmukh based on which branch actually occurred.
 *
 * @param knockSucceeded - True if the player knocked during the key question window.
 * @returns Array of `{ speaker, text }` statements from Rohan's completed interrogation.
 */
export function buildPriorStatements(knockSucceeded: boolean): AnalystStatementItem[] {
  logCall('case.buildPriorStatements', { knockSucceeded });
  const branch: StoryBranch = knockSucceeded ? 'knock' : 'no-knock';

  return STORY_CASE.timeline
    .filter((line) => line.branch === 'shared' || line.branch === branch)
    .filter((line) => !(knockSucceeded && line.id === 'k1'))
    .map((line) => ({
      speaker: line.speaker,
      text: line.text,
    }));
}
