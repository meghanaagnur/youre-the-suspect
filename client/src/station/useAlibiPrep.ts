/**
 * Hall Voice Alibi Prep Hook (`client/src/station/useAlibiPrep.ts`)
 *
 * Feature:
 *   Drives the 90-second Hall bench alibi prep with Leo via a SECOND Gemini 4 Live
 *   native-audio session (Push-to-Talk with Spacebar, distinct `Puck` voice, live
 *   3D audio-level gesture bridge). Extracts structured `{ player_alibi, leo_alibi,
 *   open_points }` every ~10 seconds via Gemini 4 Neon, freezes the agreed story on
 *   completion, and generates Leo's custom 10–12 line interrogation script.
 *   Automatically falls back to the 3-choice reply box if the mic or Live session fails.
 *
 * Use cases:
 *   - Talk naturally by voice with Leo on the Hall bench for up to 90 seconds.
 *   - Watch the bottom-right Agreed Story card fill in live as you coordinate.
 *   - Never get stuck: denied mic or network error seamlessly activates the 3-choice fallback.
 */

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { CONFIG } from '../../../shared/config.js';
import type {
  AgreedStoryData,
  AnalystStatementItem,
  GeneratedLeoScript,
} from '../../../shared/types.js';
import { PcmMicCapture } from '../audio/pcmCapture.js';
import { PcmAudioPlayer } from '../audio/pcmPlayback.js';
import { resumeSharedAudioContext } from '../audio/sharedAudioContext.js';
import type { LiveAudioBridge } from '../characters/CharacterFigure.js';
import {
  requestAlibiExtract,
  requestGenerateLeoScript,
  requestLeoLiveToken,
} from '../services/backendApi.js';
import { InspectorLiveClient } from '../services/inspectorLiveClient.js';
import { STORY_CASE, type AlibiStation, type StoryTimelineLine } from '../story/case.js';
import { logCall, logError, logInfo } from '../utils/logger.js';

export type AlibiPrepMode = 'voice' | 'fallback';

/** Public state & actions returned by `useAlibiPrep`. */
export interface AlibiPrepController {
  isActive: boolean;
  mode: AlibiPrepMode;
  fallbackReason: string | null;
  voiceStatus: 'connecting' | 'connected' | 'error';
  isLeoSpeaking: boolean;
  isPlayerTalking: boolean;
  micLevel: number;
  secondsLeft: number;
  agreedStory: AgreedStoryData;
  isExtracting: boolean;
  isFrozen: boolean;
  isGeneratingScript: boolean;
  generatedTimeline: StoryTimelineLine[] | null;
  latestLeoLine: string;
  latestPlayerLine: string;
  partnerBubble: string;
  selectedKeys: Array<'1' | '2' | '3'>;
  startTalkingToLeo: () => void;
  stopTalkingToLeo: () => void;
  selectChoice: (key: '1' | '2' | '3') => void;
  switchToFallback: (reason?: string) => void;
  finishPrep: () => void;
}

/** Creates the initial blank-ish structured Agreed Story card before conversation settles. */
function createInitialAgreedStory(): AgreedStoryData {
  return {
    player_alibi: {
      place: 'Not decided yet',
      times: 'Not decided yet',
      witnesses: 'None agreed yet',
    },
    leo_alibi: {
      place: 'Wine Cellar (proposed)',
      times: '21:30–22:00',
      witnesses: 'Alone (counting cases)',
    },
    open_points: [
      'Pick your separate station',
      'Agree on exact times',
      'Rule: never vouch for Leo',
    ],
  };
}

/** Builds a structured Agreed Story directly from the 3-choice fallback selections. */
function buildFallbackAgreedStory(
  station: AlibiStation,
  keycardCoverAdded: boolean
): AgreedStoryData {
  const isKitchen = station === 'kitchen';
  return {
    player_alibi: {
      place: isKitchen ? 'Kitchen (plating station)' : 'Terrace (champagne service)',
      times: '21:30–22:05',
      witnesses: isKitchen ? 'Kitchen prep staff' : 'Gala terrace guests',
    },
    leo_alibi: {
      place: 'Wine Cellar',
      times: '21:30–22:00',
      witnesses: 'Alone (counting unopened cases)',
    },
    open_points: keycardCoverAdded
      ? ['Keycard excuse: misplaced in kitchen']
      : ['Keycard excuse not discussed'],
  };
}

/**
 * Converts Gemini 4 Neon's `GeneratedLeoScript` into timed `StoryTimelineLine[]`
 * compatible with `useEavesdropScene` and the glass-knock window.
 *
 * @param script - Structured dynamic interrogation script returned by the backend.
 * @returns Ordered `StoryTimelineLine[]` with `isKnockWindow: true` on the key moment.
 */
export function buildTimelineFromGeneratedScript(
  script: GeneratedLeoScript
): StoryTimelineLine[] {
  const step = CONFIG.ALIBI_PREP.GENERATED_LINE_SECONDS;
  const lines: StoryTimelineLine[] = [];
  let cursor = 0;

  script.preKeyLines.forEach((entry, idx) => {
    lines.push({
      id: `gen-pre-${idx}`,
      startSec: cursor,
      endSec: cursor + step,
      speaker: entry.speaker,
      text: entry.text,
      branch: 'shared',
    });
    cursor += step;
  });

  // Marked key moment (6-second pulsing amber glass-knock window).
  const keyStart = cursor;
  const keyEnd = keyStart + step;
  lines.push({
    id: 'key-q',
    startSec: keyStart,
    endSec: keyEnd,
    speaker: 'INSPECTOR',
    text: script.keyQuestion,
    branch: 'shared',
    isKnockWindow: true,
  });

  let nkCursor = keyEnd;
  script.noKnockLines.forEach((entry, idx) => {
    lines.push({
      id: `nk${idx + 1}`,
      startSec: nkCursor,
      endSec: nkCursor + step,
      speaker: entry.speaker,
      text: entry.text,
      branch: 'no-knock',
    });
    nkCursor += step;
  });

  let kCursor = keyEnd;
  script.knockLines.forEach((entry, idx) => {
    lines.push({
      id: `k${idx + 1}`,
      startSec: kCursor,
      endSec: kCursor + step,
      speaker: entry.speaker,
      text: entry.text,
      branch: 'knock',
    });
    kCursor += step;
  });

  return lines;
}

/**
 * Manages the 90-second Hall Voice Alibi Prep with Leo, live Agreed Story extraction,
 * dynamic Leo interrogation script generation, and automatic 3-choice fallback.
 *
 * @param playerName - Active Suspect 1 display name.
 * @param leoAudioRef - Optional mutable 60fps audio level bridge driving Leo's 3D talk animation.
 * @returns Live voice alibi state, structured Agreed Story, generated script, and controls.
 */
export function useAlibiPrep(
  playerName: string,
  leoAudioRef?: MutableRefObject<LiveAudioBridge>
): AlibiPrepController {
  const [isActive, setIsActive] = useState(true);
  const [mode, setMode] = useState<AlibiPrepMode>('voice');
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [isLeoSpeaking, setIsLeoSpeaking] = useState(false);
  const [isPlayerTalking, setIsPlayerTalking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(CONFIG.ALIBI_PREP.DURATION_SECONDS);
  const [agreedStory, setAgreedStory] = useState<AgreedStoryData>(() => createInitialAgreedStory());
  const [isExtracting, setIsExtracting] = useState(false);
  const [isFrozen, setIsFrozen] = useState(false);
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [generatedTimeline, setGeneratedTimeline] = useState<StoryTimelineLine[] | null>(null);
  const [latestLeoLine, setLatestLeoLine] = useState<string>('');
  const [latestPlayerLine, setLatestPlayerLine] = useState<string>('');

  // Fallback 3-choice state
  const [fallbackStation, setFallbackStation] = useState<AlibiStation>('terrace');
  const [fallbackKeycardAdded, setFallbackKeycardAdded] = useState(false);
  const [partnerBubble, setPartnerBubble] = useState<string>(
    STORY_CASE.alibiPrep.partnerOpeningLine
  );
  const [selectedKeys, setSelectedKeys] = useState<Array<'1' | '2' | '3'>>([]);

  const liveClientRef = useRef<InspectorLiveClient | null>(null);
  const micRef = useRef<PcmMicCapture | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const audioBridgeRef = useRef(leoAudioRef);
  audioBridgeRef.current = leoAudioRef;

  const transcriptRef = useRef<AnalystStatementItem[]>([]);
  const lastExtractedCountRef = useRef(0);
  const agreedStoryRef = useRef<AgreedStoryData>(agreedStory);
  agreedStoryRef.current = agreedStory;

  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const isPlayerTalkingRef = useRef(isPlayerTalking);
  isPlayerTalkingRef.current = isPlayerTalking;
  const finishedRef = useRef(false);

  /** Cleanly tears down Leo's Live session, microphone, and audio playback. */
  const teardownVoiceSession = useCallback(() => {
    micRef.current?.stopTransmitting();
    micRef.current?.dispose();
    micRef.current = null;
    playerRef.current?.dispose();
    playerRef.current = null;
    liveClientRef.current?.close();
    liveClientRef.current = null;
    if (audioBridgeRef.current) {
      audioBridgeRef.current.current.isSpeaking = false;
      audioBridgeRef.current.current.level = 0;
    }
    setIsLeoSpeaking(false);
    setIsPlayerTalking(false);
    setMicLevel(0);
  }, []);

  /** Switches gracefully to the 3-choice fallback without losing progress. */
  const switchToFallback = useCallback(
    (reason?: string) => {
      if (modeRef.current === 'fallback') return;
      logInfo('Switching Alibi Prep to 3-choice fallback', { reason });
      teardownVoiceSession();
      setMode('fallback');
      setVoiceStatus('error');
      setFallbackReason(reason ?? 'Voice unavailable — using quick choices.');
      setAgreedStory(buildFallbackAgreedStory(fallbackStation, fallbackKeycardAdded));
    },
    [fallbackKeycardAdded, fallbackStation, teardownVoiceSession]
  );

  /** Appends an incremental transcription chunk onto the chronological bench transcript. */
  const appendTranscriptChunk = useCallback((speaker: string, chunk: string) => {
    const clean = chunk;
    if (!clean) return;
    const list = transcriptRef.current;
    const last = list[list.length - 1];
    if (last && last.speaker === speaker) {
      const needsSpace =
        last.text.length > 0 &&
        !/\s$/.test(last.text) &&
        !/^[\s.,!?;:'"’)\]]/.test(clean);
      last.text = `${last.text}${needsSpace ? ' ' : ''}${clean}`;
    } else {
      list.push({ speaker, text: clean.trimStart() });
    }
    const latestText = list[list.length - 1]?.text.trim() ?? '';
    if (speaker === 'LEO') {
      setLatestLeoLine(latestText);
    } else {
      setLatestPlayerLine(latestText);
    }
  }, []);

  /** Runs Gemini 4 Neon extraction on the bench transcript so far. */
  const runExtract = useCallback(
    async (force = false): Promise<AgreedStoryData> => {
      const currentTranscript = transcriptRef.current
        .map((e) => ({ speaker: e.speaker, text: e.text.trim() }))
        .filter((e) => e.text.length > 0);
      const tokenCount = currentTranscript.reduce((sum, e) => sum + e.text.length, 0);

      if (!force && (currentTranscript.length === 0 || tokenCount === lastExtractedCountRef.current)) {
        return agreedStoryRef.current;
      }
      if (currentTranscript.length === 0) {
        return agreedStoryRef.current;
      }

      lastExtractedCountRef.current = tokenCount;
      setIsExtracting(true);
      try {
        const extracted = await requestAlibiExtract({
          playerName,
          transcript: currentTranscript,
        });
        agreedStoryRef.current = extracted;
        setAgreedStory(extracted);
        return extracted;
      } catch (error) {
        logError('Live alibi extraction failed (keeping latest card)', error);
        return agreedStoryRef.current;
      } finally {
        setIsExtracting(false);
      }
    },
    [playerName]
  );

  /** Ends prep, freezes the Agreed Story, and generates Leo's bespoke interrogation script. */
  const finishPrep = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    logCall('useAlibiPrep.finishPrep', { mode: modeRef.current });

    teardownVoiceSession();
    setIsActive(false);
    setIsFrozen(true);
    // Mark script generation in progress immediately so eavesdrop TTS waits for the
    // final dynamic script instead of prefetching wasted fallback lines during alibiExtract.
    setIsGeneratingScript(true);

    void (async () => {
      try {
        const frozenStory =
          modeRef.current === 'voice' && transcriptRef.current.length > 0
            ? await runExtract(true)
            : agreedStoryRef.current;

        const script = await requestGenerateLeoScript({
          playerName,
          agreedStory: frozenStory,
        });
        setGeneratedTimeline(buildTimelineFromGeneratedScript(script));
      } catch (error) {
        logError('Dynamic Leo script generation failed; using default case timeline', error);
        setGeneratedTimeline(null);
      } finally {
        setIsGeneratingScript(false);
      }
    })();
  }, [playerName, runExtract, teardownVoiceSession]);

  // Connect Leo's second Gemini 4 Live session on mount (auto-fallback if mic or Live fails).
  useEffect(() => {
    let cancelled = false;
    logCall('useAlibiPrep.connectLeoLive', { playerName });

    const player = new PcmAudioPlayer({
      onSpeakingChange: (speaking) => {
        if (audioBridgeRef.current) {
          audioBridgeRef.current.current.isSpeaking = speaking;
          if (!speaking) {
            audioBridgeRef.current.current.level = 0;
          }
        }
        if (!cancelled) setIsLeoSpeaking(speaking);
      },
      onLevelChange: (rms) => {
        if (audioBridgeRef.current) {
          audioBridgeRef.current.current.level = rms;
        }
      },
    });
    playerRef.current = player;

    const mic = new PcmMicCapture();
    micRef.current = mic;

    const liveClient = new InspectorLiveClient();
    liveClientRef.current = liveClient;

    const boot = async (): Promise<void> => {
      void resumeSharedAudioContext('leo-alibi-prep');
      try {
        await player.init();
      } catch {
        // Playback resumes lazily on first chunk.
      }

      // Require microphone permission upfront; if denied or unavailable, switch immediately to 3-choice fallback!
      try {
        await mic.init();
      } catch (micError) {
        if (!cancelled) {
          logError('Mic denied/unavailable for Leo voice alibi; falling back to 3 choices', micError);
          switchToFallback('Microphone unavailable or denied — using quick choices.');
        }
        return;
      }

      if (cancelled) return;

      try {
        const tokenResp = await requestLeoLiveToken(playerName);
        if (cancelled) return;

        await liveClient.connect({
          token: tokenResp.token,
          model: tokenResp.model,
          handlers: {
            onOpen: () => {
              if (cancelled) return;
              setVoiceStatus('connected');
            },
            onSetupComplete: () => {
              if (cancelled) return;
              void resumeSharedAudioContext('leo-setup-complete');
              liveClient.sendContextText(
                `[You and ${playerName} just sat down on the Préfecture bench with 90 seconds before Moreau calls you in. Speak first in 2 quick sentences: propose your wine cellar alibi, urge ${playerName} to pick a separate station far from the service corridor, and remind them not to vouch for you.]`,
                true
              );
            },
            onAudioChunk: (base64Pcm) => {
              if (!cancelled) player.enqueueBase64(base64Pcm);
            },
            onInputTranscription: (text) => {
              if (!cancelled) appendTranscriptChunk(playerName.toUpperCase(), text);
            },
            onOutputTranscription: (text) => {
              if (!cancelled) appendTranscriptChunk('LEO', text);
            },
            onInterrupted: () => {
              if (!cancelled) player.clear();
            },
            onError: (err) => {
              if (!cancelled && isActiveRef.current) {
                logError('Leo Live session error; switching to 3-choice fallback', err);
                switchToFallback('Live voice connection interrupted — using quick choices.');
              }
            },
            onClose: () => {
              if (!cancelled && isActiveRef.current && modeRef.current === 'voice') {
                switchToFallback('Voice session ended — using quick choices.');
              }
            },
          },
        });
      } catch (error) {
        if (!cancelled && isActiveRef.current) {
          logError('Failed to connect Leo Live session; falling back to 3 choices', error);
          switchToFallback('Could not connect live voice — using quick choices.');
        }
      }
    };

    void boot();

    return () => {
      cancelled = true;
      teardownVoiceSession();
    };
  }, [appendTranscriptChunk, playerName, switchToFallback, teardownVoiceSession]);

  // 90-second countdown timer.
  useEffect(() => {
    if (!isActive) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          finishPrep();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [finishPrep, isActive]);

  // Periodic ~10-second live Agreed Story extraction via Gemini 4 Neon.
  useEffect(() => {
    if (!isActive || mode !== 'voice') return;

    const interval = window.setInterval(() => {
      void runExtract(false);
    }, CONFIG.ALIBI_PREP.EXTRACT_INTERVAL_MS);

    return () => window.clearInterval(interval);
  }, [isActive, mode, runExtract]);

  /** Starts Push-to-Talk microphone streaming to Leo (Spacebar or button press). */
  const startTalkingToLeo = useCallback(() => {
    if (
      !isActiveRef.current ||
      modeRef.current !== 'voice' ||
      isPlayerTalkingRef.current ||
      !liveClientRef.current?.isConnected()
    ) {
      return;
    }
    logCall('useAlibiPrep.startTalkingToLeo', { playerName });
    if (playerRef.current?.isPlaying()) {
      playerRef.current.clear();
    }
    setIsPlayerTalking(true);
    liveClientRef.current.beginPushToTalk(playerName);
    micRef.current?.startTransmitting(
      (base64Pcm) => liveClientRef.current?.sendAudioChunk(base64Pcm),
      (rms) => setMicLevel(rms)
    );
  }, [playerName]);

  /** Stops Push-to-Talk streaming to Leo (Spacebar or button release). */
  const stopTalkingToLeo = useCallback(() => {
    if (!isPlayerTalkingRef.current) return;
    logCall('useAlibiPrep.stopTalkingToLeo', {});
    micRef.current?.stopTransmitting();
    setMicLevel(0);
    setIsPlayerTalking(false);
    liveClientRef.current?.endPushToTalk();
  }, []);

  /** Spacebar Push-to-Talk listener strictly while Voice Alibi Prep is active. */
  useEffect(() => {
    if (!isActive || mode !== 'voice') return;

    const isEditable = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || target.isContentEditable;
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' || event.repeat || isEditable(event.target)) return;
      event.preventDefault();
      startTalkingToLeo();
    };

    const handleKeyUp = (event: KeyboardEvent): void => {
      if (event.code !== 'Space') return;
      stopTalkingToLeo();
    };

    const handleBlur = (): void => {
      stopTalkingToLeo();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [isActive, mode, startTalkingToLeo, stopTalkingToLeo]);

  /** Handles fallback 3-choice selections (`1`, `2`, `3`). */
  const selectChoice = useCallback(
    (key: '1' | '2' | '3') => {
      if (modeRef.current !== 'fallback') return;
      const choice = STORY_CASE.alibiPrep.choices.find((c) => c.key === key);
      if (!choice) return;
      logCall('useAlibiPrep.selectChoice', { key, label: choice.label });

      setPartnerBubble(choice.partnerReply);
      setSelectedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));

      const nextStation =
        'setStation' in choice && choice.setStation ? choice.setStation : fallbackStation;
      const nextKeycard =
        'addDetail' in choice && choice.addDetail ? true : fallbackKeycardAdded;

      if ('setStation' in choice && choice.setStation) {
        setFallbackStation(choice.setStation);
      }
      if ('addDetail' in choice && choice.addDetail) {
        setFallbackKeycardAdded(true);
      }

      const nextStory = buildFallbackAgreedStory(nextStation, nextKeycard);
      agreedStoryRef.current = nextStory;
      setAgreedStory(nextStory);
    },
    [fallbackKeycardAdded, fallbackStation]
  );

  return {
    isActive,
    mode,
    fallbackReason,
    voiceStatus,
    isLeoSpeaking,
    isPlayerTalking,
    micLevel,
    secondsLeft,
    agreedStory,
    isExtracting,
    isFrozen,
    isGeneratingScript,
    generatedTimeline,
    latestLeoLine,
    latestPlayerLine,
    partnerBubble,
    selectedKeys,
    startTalkingToLeo,
    stopTalkingToLeo,
    selectChoice,
    switchToFallback,
    finishPrep,
  };
}
