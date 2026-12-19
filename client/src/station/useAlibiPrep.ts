/**
 * Waiting Room Alibi Prep Hook (`client/src/station/useAlibiPrep.ts`)
 *
 * Feature:
 *   Drives the 60-second Waiting Room `"ALIBI PREP"` phase where the player
 *   receives their private secret card once, talks with Rohan on the bench using
 *   3 reply choices (keys `1`–`3`), and updates the persistent `"YOUR AGREED STORY"`
 *   HUD card before Rohan enters Room 01.
 *
 * Use cases:
 *   - Count down 60 seconds and transition cleanly to Room 01 when it hits 0 or on `Enter`.
 *   - Let Choice 2 update the agreed pandal departure time from `9:00` to `9:10`.
 *   - Let Choice 3 append `"Rohan paid for the auto."` and show Rohan's reply `"Say I did."`.
 */

import { useCallback, useEffect, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import { formatAgreedStory, STORY_CASE } from '../story/case.js';
import { logCall } from '../utils/logger.js';

/** Public state & actions returned by `useAlibiPrep`. */
export interface AlibiPrepController {
  isActive: boolean;
  secondsLeft: number;
  departureTime: '9:00' | '9:10';
  autoPayerAdded: boolean;
  agreedStoryText: string;
  rohanBubble: string;
  selectedKeys: Array<'1' | '2' | '3'>;
  privateCardVisible: boolean;
  selectChoice: (key: '1' | '2' | '3') => void;
  dismissPrivateCard: () => void;
  finishPrep: () => void;
}

/**
 * Manages the 60-second Waiting Room Alibi Prep phase and agreed story state.
 *
 * @returns Live timer, Rohan dialogue bubble, agreed story summary, and controls.
 */
export function useAlibiPrep(): AlibiPrepController {
  const [isActive, setIsActive] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState<number>(CONFIG.ALIBI_PREP.DURATION_SECONDS);
  const [departureTime, setDepartureTime] = useState<'9:00' | '9:10'>('9:00');
  const [autoPayerAdded, setAutoPayerAdded] = useState(false);
  const [rohanBubble, setRohanBubble] = useState<string>(STORY_CASE.alibiPrep.rohanOpeningLine);
  const [selectedKeys, setSelectedKeys] = useState<Array<'1' | '2' | '3'>>([]);
  const [privateCardVisible, setPrivateCardVisible] = useState(true);

  const finishPrep = useCallback(() => {
    logCall('useAlibiPrep.finishPrep', {});
    setIsActive(false);
    setPrivateCardVisible(false);
  }, []);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setIsActive(false);
          setPrivateCardVisible(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isActive]);

  const selectChoice = useCallback((key: '1' | '2' | '3') => {
    const choice = STORY_CASE.alibiPrep.choices.find((c) => c.key === key);
    if (!choice) return;
    logCall('useAlibiPrep.selectChoice', { key, label: choice.label });

    setRohanBubble(choice.rohanReply);
    setSelectedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));

    if ('setDepartureTime' in choice && choice.setDepartureTime) {
      setDepartureTime(choice.setDepartureTime);
    }
    if ('addDetail' in choice && choice.addDetail) {
      setAutoPayerAdded(true);
    }
  }, []);

  const dismissPrivateCard = useCallback(() => {
    logCall('useAlibiPrep.dismissPrivateCard', {});
    setPrivateCardVisible(false);
  }, []);

  const agreedStoryText = formatAgreedStory(departureTime, autoPayerAdded);

  return {
    isActive,
    secondsLeft,
    departureTime,
    autoPayerAdded,
    agreedStoryText,
    rohanBubble,
    selectedKeys,
    privateCardVisible,
    selectChoice,
    dismissPrivateCard,
    finishPrep,
  };
}
