/**
 * Hall Alibi Prep Hook (`client/src/station/useAlibiPrep.ts`)
 *
 * Feature:
 *   Drives the 60-second Hall `"ALIBI PREP"` phase where the player reviews the
 *   cover plan with Leo on the bench using 3 reply choices (keys `1`–`3`) and
 *   updates the persistent `"YOUR COVER PLAN"` HUD card before Leo enters the
 *   interrogation room.
 *
 * Use cases:
 *   - Count down 60 seconds and transition cleanly when it hits 0 or on `Enter`.
 *   - Let Choice 1/2 choose Terrace vs Kitchen as the player's separate gala station.
 *   - Let Choice 3 add the misplaced-keycard cover detail.
 */

import { useCallback, useEffect, useState } from 'react';
import { CONFIG } from '../../../shared/config.js';
import { formatAgreedStory, STORY_CASE, type AlibiStation } from '../story/case.js';
import { logCall } from '../utils/logger.js';

/** Public state & actions returned by `useAlibiPrep`. */
export interface AlibiPrepController {
  isActive: boolean;
  secondsLeft: number;
  station: AlibiStation;
  keycardCoverAdded: boolean;
  agreedStoryText: string;
  partnerBubble: string;
  selectedKeys: Array<'1' | '2' | '3'>;
  privateCardVisible: boolean;
  selectChoice: (key: '1' | '2' | '3') => void;
  dismissPrivateCard: () => void;
  finishPrep: () => void;
}

/**
 * Manages the 60-second Hall Alibi Prep phase and cover plan state with Leo.
 *
 * @returns Live timer, Leo dialogue bubble, cover plan summary, and controls.
 */
export function useAlibiPrep(): AlibiPrepController {
  const [isActive, setIsActive] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState<number>(CONFIG.ALIBI_PREP.DURATION_SECONDS);
  const [station, setStation] = useState<AlibiStation>('terrace');
  const [keycardCoverAdded, setKeycardCoverAdded] = useState(false);
  const [partnerBubble, setPartnerBubble] = useState<string>(
    STORY_CASE.alibiPrep.partnerOpeningLine
  );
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

    setPartnerBubble(choice.partnerReply);
    setSelectedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));

    if ('setStation' in choice && choice.setStation) {
      setStation(choice.setStation);
    }
    if ('addDetail' in choice && choice.addDetail) {
      setKeycardCoverAdded(true);
    }
  }, []);

  const dismissPrivateCard = useCallback(() => {
    logCall('useAlibiPrep.dismissPrivateCard', {});
    setPrivateCardVisible(false);
  }, []);

  const agreedStoryText = formatAgreedStory(station, keycardCoverAdded);

  return {
    isActive,
    secondsLeft,
    station,
    keycardCoverAdded,
    agreedStoryText,
    partnerBubble,
    selectedKeys,
    privateCardVisible,
    selectChoice,
    dismissPrivateCard,
    finishPrep,
  };
}
