import { useEffect, useRef, useState } from "react";
import { useAction } from "convex/react";
import { Room, RoomEvent } from "livekit-client";
import { api } from "@workspace/backend/_generated/api";
import { useAtomValue } from "jotai";
import { contactSessionIdAtomFamily, organizationIdAtom } from "../atoms/widget-atoms";
import type { VoiceHookState, TranscriptMessage } from "./voice-types";

type BrowserSpeechRecognitionCtor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: {
    resultIndex: number;
    results: ArrayLike<{
      isFinal: boolean;
      0: { transcript: string };
    }>;
  }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognitionCtor(): BrowserSpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const maybeCtor = (window as Window & {
    SpeechRecognition?: BrowserSpeechRecognitionCtor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
  }).SpeechRecognition ??
    (window as Window & {
      SpeechRecognition?: BrowserSpeechRecognitionCtor;
      webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
    }).webkitSpeechRecognition;

  return maybeCtor ?? null;
}

function getBestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const english = voices.filter((voice) => voice.lang.toLowerCase().startsWith("en"));
  const male = english.filter((voice) =>
    /male|david|guy|tom|james|daniel|matthew|andrew|brian|ryan|en-us-neural2-(d|j)|en-us-standard-d/i.test(
      voice.name,
    ),
  );

  if (male.length > 0) {
    return (
      male.find((voice) => /neural|premium|enhanced/i.test(voice.name)) ??
      male.find((voice) => /google|microsoft/i.test(voice.name)) ??
      male[0]
    );
  }

  return (
    english.find((voice) => /neural|premium|enhanced/i.test(voice.name)) ??
    english.find((voice) => /google|microsoft/i.test(voice.name)) ??
    english[0] ??
    voices[0]
  );
}

/** Normalized RMS-ish level 0–1 from time-domain data */
function computeVoiceLevel(data: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i += 1) {
    const v = (data[i] ?? 128) - 128;
    sum += v * v;
  }
  return Math.sqrt(sum / data.length) / 128;
}

const acousticBargeInEnabled =
  (process.env.NEXT_PUBLIC_WIDGET_ACOUSTIC_BARGE_IN ?? "false").toLowerCase() === "true";

function normalizeSpeechCompare(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitSpeechText(message: string): string[] {
  const normalized = message
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?;:])/g, "$1")
    .trim();
  if (!normalized) return [];

  const sentenceParts = normalized.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];
  const maxLen = 140;

  for (const part of sentenceParts) {
    if (part.length <= maxLen) {
      chunks.push(part);
      continue;
    }

    const words = part.split(" ");
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length > maxLen && current) {
        chunks.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) chunks.push(current);
  }

  return chunks;
}

export const useLivekit = (): VoiceHookState => {
  const organizationId = useAtomValue(organizationIdAtom);
  const contactSessionId = useAtomValue(contactSessionIdAtomFamily(organizationId || ""));
  const createLivekitSession = useAction(api.public.livekit.createSession);

  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptMessage[]>([]);

  const roomRef = useRef<Room | null>(null);
  const recognitionRef = useRef<InstanceType<BrowserSpeechRecognitionCtor> | null>(null);
  const speechQueueRef = useRef<string[]>([]);
  const speakingNowRef = useRef(false);
  /** True while any assistant TTS is playing or queued (no gap between chained utterances). */
  const ttsSessionActiveRef = useRef(false);
  const shouldKeepListeningRef = useRef(false);
  /** Recognition paused because assistant is speaking — do not restart until resumed. */
  const listeningPausedForAssistantRef = useRef(false);

  const micStreamRef = useRef<MediaStream | null>(null);
  const bargeInRafRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const bargeInLoudFramesRef = useRef(0);
  const warnedNoSttRef = useRef(false);
  const ttsWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const interimTranscriptRef = useRef("");
  const interimLastSeenAtRef = useRef(0);
  const interimCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recognitionActiveRef = useRef(false);
  const voiceSelectionRetryCountRef = useRef(0);
  const justInterruptedRef = useRef(false);
  const ttsSessionIdRef = useRef(0);
  const userPhraseBufferRef = useRef("");
  const userPhraseCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAssistantUtteranceRef = useRef("");
  const lastAssistantUtteranceAtRef = useRef(0);
  const lastAssistantSpeechEndAtRef = useRef(0);

  const appendTranscript = (role: "user" | "assistant", text: string) => {
    const normalized = text.trim();
    if (!normalized) return;

    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (
        last &&
        last.role === role &&
        (last.text === normalized || normalizeSpeechCompare(last.text) === normalizeSpeechCompare(normalized))
      ) {
        return prev;
      }
      return [...prev, { role, text: normalized }];
    });
  };

  const getAssistantOverlapRatio = (text: string): number => {
    if (!lastAssistantUtteranceRef.current) return 0;

    const heard = normalizeSpeechCompare(text);
    const spoken = normalizeSpeechCompare(lastAssistantUtteranceRef.current);
    if (!heard || !spoken) return 0;

    const heardTokens = heard.split(" ").filter(Boolean);
    const spokenTokens = spoken.split(" ").filter(Boolean);
    if (!heardTokens.length || !spokenTokens.length) return 0;

    const spokenSet = new Set(spokenTokens);
    let overlap = 0;
    for (const token of heardTokens) {
      if (spokenSet.has(token)) overlap += 1;
    }

    return overlap / heardTokens.length;
  };

  const looksLikeInterruptCommand = (text: string): boolean => {
    const value = normalizeSpeechCompare(text);
    return /\b(stop|wait|hold on|pause|excuse me|one second|let me speak|listen|no)\b/.test(value);
  };

  const shouldIgnoreEcho = (text: string): boolean => {
    const now = Date.now();
    if (!lastAssistantUtteranceRef.current) return false;
    if (now - lastAssistantUtteranceAtRef.current > 10000) return false;

    const heard = normalizeSpeechCompare(text);
    const spoken = normalizeSpeechCompare(lastAssistantUtteranceRef.current);
    if (heard.length < 3 || spoken.length < 3) return false;

    if (spoken.includes(heard) || heard.includes(spoken)) {
      return true;
    }

    const overlapRatio = getAssistantOverlapRatio(text);
    if (overlapRatio >= 0.5) return true;
    return now - lastAssistantUtteranceAtRef.current < 2000 && overlapRatio >= 0.3;
  };

  const clearUserPhraseCommitTimer = () => {
    if (!userPhraseCommitTimerRef.current) return;
    clearTimeout(userPhraseCommitTimerRef.current);
    userPhraseCommitTimerRef.current = null;
  };

  const commitUserPhrase = () => {
    const buffered = userPhraseBufferRef.current.trim();
    const fallback = interimTranscriptRef.current.trim();
    const phrase = buffered || fallback;
    if (!phrase || shouldIgnoreEcho(phrase)) {
      userPhraseBufferRef.current = "";
      interimTranscriptRef.current = "";
      interimLastSeenAtRef.current = 0;
      return;
    }

    const sinceAssistantEnd = Date.now() - lastAssistantSpeechEndAtRef.current;
    if (!justInterruptedRef.current && sinceAssistantEnd >= 0 && sinceAssistantEnd < 650) {
      userPhraseBufferRef.current = phrase;
      scheduleUserPhraseCommit(260);
      return;
    }

    appendTranscript("user", phrase);
    userPhraseBufferRef.current = "";
    interimTranscriptRef.current = "";
    interimLastSeenAtRef.current = 0;
    justInterruptedRef.current = false;
  };

  const scheduleUserPhraseCommit = (delayMs: number) => {
    clearUserPhraseCommitTimer();
    userPhraseCommitTimerRef.current = setTimeout(() => {
      commitUserPhrase();
    }, delayMs);
  };

  const flushInterimTranscript = () => {
    const text = interimTranscriptRef.current.trim();
    if (!text) return;
    userPhraseBufferRef.current = text;
    commitUserPhrase();
  };

  const clearInterimCommitTimer = () => {
    if (!interimCommitTimerRef.current) return;
    clearTimeout(interimCommitTimerRef.current);
    interimCommitTimerRef.current = null;
  };

  const scheduleInterimCommitForInterruption = () => {
    if (!justInterruptedRef.current) return;
    clearInterimCommitTimer();
    interimCommitTimerRef.current = setTimeout(() => {
      // Mobile fallback: commit partial user speech when final STT result is delayed.
      flushInterimTranscript();
      interimLastSeenAtRef.current = 0;
    }, 520);
  };

  const ensureRecognitionRunning = (options?: { allowDuringAssistant?: boolean }) => {
    const allowDuringAssistant = options?.allowDuringAssistant ?? false;
    if (!shouldKeepListeningRef.current) {
      return;
    }

    if (listeningPausedForAssistantRef.current && !allowDuringAssistant) {
      return;
    }

    if (!recognitionRef.current) {
      startRecognition();
      return;
    }

    if (recognitionActiveRef.current) {
      return;
    }

    try {
      recognitionRef.current.start();
    } catch {
      startRecognition();
    }
  };

  const warmUpVoiceSelection = () => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;

    const pick = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return false;
      selectedVoiceRef.current = getBestVoice(voices) ?? null;
      return true;
    };

    if (pick()) return;

    const onVoicesChanged = () => {
      pick();
      window.speechSynthesis.removeEventListener("voiceschanged", onVoicesChanged);
    };

    window.speechSynthesis.addEventListener("voiceschanged", onVoicesChanged);
    setTimeout(() => {
      window.speechSynthesis.removeEventListener("voiceschanged", onVoicesChanged);
    }, 1200);
  };

  const stopBargeInMonitor = () => {
    if (bargeInRafRef.current !== null) {
      cancelAnimationFrame(bargeInRafRef.current);
      bargeInRafRef.current = null;
    }
    bargeInLoudFramesRef.current = 0;
  };

  const teardownAudioAnalyser = () => {
    stopBargeInMonitor();
    void audioContextRef.current?.close().catch(() => {});
    audioContextRef.current = null;
    analyserRef.current = null;
  };

  const clearTtsWatchdog = () => {
    if (ttsWatchdogRef.current) {
      clearTimeout(ttsWatchdogRef.current);
      ttsWatchdogRef.current = null;
    }
  };

  const performBargeIn = () => {
    ttsSessionIdRef.current += 1;
    speechQueueRef.current = [];
    ttsSessionActiveRef.current = false;
    speakingNowRef.current = false;
    lastAssistantSpeechEndAtRef.current = Date.now();
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      // Some mobile browsers need a second/third cancel tick for immediate stop.
      setTimeout(() => window.speechSynthesis.cancel(), 40);
      setTimeout(() => window.speechSynthesis.cancel(), 120);
    }
    setIsSpeaking(false);
    stopBargeInMonitor();
    teardownAudioAnalyser();
    listeningPausedForAssistantRef.current = false;
    shouldKeepListeningRef.current = true;
    justInterruptedRef.current = true;
    ensureRecognitionRunning();
  };

  const startBargeInMonitor = () => {
    if (!acousticBargeInEnabled) return;
    if (typeof window === "undefined") return;
    const init = async () => {
      if (!micStreamRef.current) {
        try {
          micStreamRef.current = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch {
          return;
        }
      }

      const stream = micStreamRef.current;
      if (!stream) return;

      stopBargeInMonitor();
      teardownAudioAnalyser();

      const audioContext = new AudioContext();
      void audioContext.resume().catch(() => {});
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      const data = new Uint8Array(analyser.fftSize);
      const threshold = 0.03;
      const framesNeeded = 3;

      const tick = () => {
        if (!ttsSessionActiveRef.current && speechQueueRef.current.length === 0) {
          stopBargeInMonitor();
          return;
        }

        analyser.getByteTimeDomainData(data);
        const level = computeVoiceLevel(data);

        if (level > threshold) {
          bargeInLoudFramesRef.current += 1;
          if (bargeInLoudFramesRef.current >= framesNeeded) {
            performBargeIn();
            return;
          }
        } else {
          bargeInLoudFramesRef.current = 0;
        }

        bargeInRafRef.current = requestAnimationFrame(tick);
      };

      bargeInRafRef.current = requestAnimationFrame(tick);
    };

    void init();
  };

  const pauseRecognitionForAssistant = () => {
    listeningPausedForAssistantRef.current = true;
    // Keep recognition alive on mobile browsers. Stopping and restarting after TTS
    // can fail without a clear error due user-gesture restrictions.
    shouldKeepListeningRef.current = true;
    ensureRecognitionRunning({ allowDuringAssistant: true });
  };

  const resumeRecognitionAfterAssistant = () => {
    listeningPausedForAssistantRef.current = false;
    shouldKeepListeningRef.current = true;
    ensureRecognitionRunning();
  };

  const processSpeechQueue = () => {
    if (speakingNowRef.current) return;
    if (typeof window === "undefined" || !window.speechSynthesis) return;

    const next = speechQueueRef.current.shift();
    if (!next) {
      ttsSessionActiveRef.current = false;
      lastAssistantSpeechEndAtRef.current = Date.now();
      setIsSpeaking(false);
      stopBargeInMonitor();
      teardownAudioAnalyser();
      resumeRecognitionAfterAssistant();
      return;
    }

    speakingNowRef.current = true;
    ttsSessionActiveRef.current = true;
    setIsSpeaking(true);

    pauseRecognitionForAssistant();
    startBargeInMonitor();

    const initialVoices = window.speechSynthesis.getVoices();
    if (!selectedVoiceRef.current && initialVoices.length === 0 && voiceSelectionRetryCountRef.current < 15) {
      voiceSelectionRetryCountRef.current += 1;
      speechQueueRef.current.unshift(next);
      setTimeout(() => {
        processSpeechQueue();
      }, 120);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(next);
    const thisSession = ttsSessionIdRef.current;
    const combinedAssistantText = `${lastAssistantUtteranceRef.current} ${next}`.trim();
    lastAssistantUtteranceRef.current = combinedAssistantText.slice(-320);
    lastAssistantUtteranceAtRef.current = Date.now();
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    if (!selectedVoiceRef.current || !voices.includes(selectedVoiceRef.current)) {
      selectedVoiceRef.current = getBestVoice(voices) ?? null;
    }
    if (selectedVoiceRef.current) {
      utterance.voice = selectedVoiceRef.current;
    }

    utterance.onend = () => {
      if (thisSession !== ttsSessionIdRef.current) return;
      clearTtsWatchdog();
      speakingNowRef.current = false;
      if (speechQueueRef.current.length > 0) {
        processSpeechQueue();
      } else {
        voiceSelectionRetryCountRef.current = 0;
        ttsSessionActiveRef.current = false;
        lastAssistantSpeechEndAtRef.current = Date.now();
        setIsSpeaking(false);
        stopBargeInMonitor();
        teardownAudioAnalyser();
        resumeRecognitionAfterAssistant();
      }
    };

    utterance.onerror = () => {
      if (thisSession !== ttsSessionIdRef.current) return;
      clearTtsWatchdog();
      speakingNowRef.current = false;
      if (speechQueueRef.current.length > 0) {
        processSpeechQueue();
      } else {
        voiceSelectionRetryCountRef.current = 0;
        ttsSessionActiveRef.current = false;
        lastAssistantSpeechEndAtRef.current = Date.now();
        setIsSpeaking(false);
        stopBargeInMonitor();
        teardownAudioAnalyser();
        resumeRecognitionAfterAssistant();
      }
    };

    // Safety net: if browser never fires onend/onerror, recover voice loop quickly.
    const watchdogMs = Math.max(3500, Math.min(12000, Math.round(next.length * 70)));
    ttsWatchdogRef.current = setTimeout(() => {
      if (thisSession !== ttsSessionIdRef.current) return;
      speakingNowRef.current = false;
      ttsSessionActiveRef.current = false;
      voiceSelectionRetryCountRef.current = 0;
      lastAssistantSpeechEndAtRef.current = Date.now();
      setIsSpeaking(false);
      stopBargeInMonitor();
      teardownAudioAnalyser();
      resumeRecognitionAfterAssistant();
    }, watchdogMs);

    window.speechSynthesis.speak(utterance);
  };

  const destroyRecognition = () => {
    shouldKeepListeningRef.current = false;
    listeningPausedForAssistantRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    recognitionActiveRef.current = false;
    clearTtsWatchdog();
    clearInterimCommitTimer();
    clearUserPhraseCommitTimer();
    interimTranscriptRef.current = "";
    interimLastSeenAtRef.current = 0;
    userPhraseBufferRef.current = "";
    justInterruptedRef.current = false;
    lastAssistantSpeechEndAtRef.current = 0;
  };

  const startRecognition = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      if (!warnedNoSttRef.current) {
        warnedNoSttRef.current = true;
        appendTranscript(
          "assistant",
          "Voice input is not available in this browser (SpeechRecognition unsupported). Please use Chrome/Edge and allow microphone access.",
        );
      }
      return;
    }

    const recognition = new Ctor();
    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;

    shouldKeepListeningRef.current = true;

    recognition.onstart = () => {
      recognitionActiveRef.current = true;
    };

    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result?.[0]?.transcript?.trim() ?? "";
        if (!text) continue;

        if (shouldIgnoreEcho(text)) {
          continue;
        }

        if (ttsSessionActiveRef.current || listeningPausedForAssistantRef.current) {
          const normalized = normalizeSpeechCompare(text);
          const wordCount = normalized ? normalized.split(" ").filter(Boolean).length : 0;
          const overlapRatio = getAssistantOverlapRatio(text);
          const explicitInterrupt = looksLikeInterruptCommand(text);

          // While assistant is speaking, only allow transcript-based barge-in for strong user intent.
          // This prevents greeting/assistant echo from being captured as a fake user turn.
          if (!acousticBargeInEnabled) {
            if (!explicitInterrupt && wordCount < 2) {
              continue;
            }
            if (!explicitInterrupt && overlapRatio >= 0.4) {
              continue;
            }
          }

          performBargeIn();
        }

        if (!result?.isFinal) {
          interimTranscriptRef.current = text;
          interimLastSeenAtRef.current = Date.now();
          scheduleInterimCommitForInterruption();
          continue;
        }

        clearInterimCommitTimer();
        interimTranscriptRef.current = text;
        interimLastSeenAtRef.current = Date.now();

        const current = userPhraseBufferRef.current.trim();
        if (!current) {
          userPhraseBufferRef.current = text;
        } else {
          const currentNorm = normalizeSpeechCompare(current);
          const incomingNorm = normalizeSpeechCompare(text);
          if (incomingNorm.startsWith(currentNorm)) {
            userPhraseBufferRef.current = text;
          } else if (!currentNorm.startsWith(incomingNorm)) {
            userPhraseBufferRef.current = `${current} ${text}`.trim();
          }
        }

        speechQueueRef.current = [];
        ttsSessionActiveRef.current = false;
        speakingNowRef.current = false;
        if (typeof window !== "undefined" && window.speechSynthesis) {
          window.speechSynthesis.cancel();
        }
        setIsSpeaking(false);
        stopBargeInMonitor();
        teardownAudioAnalyser();
        // Commit a single completed phrase after a brief silence window.
        scheduleUserPhraseCommit(justInterruptedRef.current ? 300 : 900);
      }
    };

    recognition.onerror = (event) => {
      const err = event?.error ?? "unknown";
      if (err === "not-allowed" || err === "service-not-allowed") {
        appendTranscript(
          "assistant",
          "Microphone permission is blocked. Please allow microphone access and restart the call.",
        );
        return;
      }

      if (err === "audio-capture") {
        appendTranscript(
          "assistant",
          "No microphone input detected. Please check your selected microphone and permissions.",
        );
        return;
      }

      if (err === "network") {
        appendTranscript(
          "assistant",
          "Voice recognition network error. Please check your connection and keep the call open.",
        );
      }
    };

    recognition.onend = () => {
      recognitionActiveRef.current = false;

      // If browser ended recognition before a final result, keep latest utterance.
      const hasFreshInterim =
        interimTranscriptRef.current.trim().length > 0 && Date.now() - interimLastSeenAtRef.current < 1500;
      if (hasFreshInterim) {
        scheduleUserPhraseCommit(500);
      }
      clearInterimCommitTimer();
      if (userPhraseBufferRef.current.trim().length > 0) {
        scheduleUserPhraseCommit(500);
      }

      if (!shouldKeepListeningRef.current) return;
      const allowDuringAssistant = ttsSessionActiveRef.current || listeningPausedForAssistantRef.current;
      setTimeout(() => {
        ensureRecognitionRunning({ allowDuringAssistant });
      }, 80);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionActiveRef.current = false;
      appendTranscript(
        "assistant",
        "Unable to start voice listening on this browser session. Tap End Call and Start Call again, then allow microphone access.",
      );
    }
  };

  const startCall = () => {
    if (!contactSessionId || isConnecting || isConnected) {
      return;
    }

    setIsConnecting(true);

    void (async () => {
      try {
        const session = await createLivekitSession({ contactSessionId });

        const room = new Room();
        roomRef.current = room;

        room.on(RoomEvent.Disconnected, () => {
          setIsConnected(false);
          setIsConnecting(false);
          appendTranscript("assistant", "Voice connection ended.");
          destroyRecognition();
          if (micStreamRef.current) {
            micStreamRef.current.getTracks().forEach((t) => t.stop());
            micStreamRef.current = null;
          }
          teardownAudioAnalyser();
        });

        await room.connect(session.url, session.token);
        warmUpVoiceSelection();

        setIsConnected(true);
        setIsConnecting(false);
        startRecognition();
      } catch (error) {
        setIsConnected(false);
        setIsConnecting(false);
        const failureMessage =
          error instanceof Error && error.message
            ? error.message
            : "Unable to connect voice session. Please check LiveKit server env/config and try again.";
        appendTranscript(
          "assistant",
          failureMessage,
        );
        destroyRecognition();
        if (micStreamRef.current) {
          micStreamRef.current.getTracks().forEach((t) => t.stop());
          micStreamRef.current = null;
        }
        teardownAudioAnalyser();
      }
    })();
  };

  const endCall = () => {
    setIsConnecting(false);
    setIsConnected(false);
    setIsSpeaking(false);

    ttsSessionActiveRef.current = false;
    speechQueueRef.current = [];
    speakingNowRef.current = false;
    destroyRecognition();
    clearTtsWatchdog();

    stopBargeInMonitor();
    teardownAudioAnalyser();

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    clearInterimCommitTimer();
    clearUserPhraseCommitTimer();
    interimTranscriptRef.current = "";
    interimLastSeenAtRef.current = 0;
    userPhraseBufferRef.current = "";
    justInterruptedRef.current = false;

    if (roomRef.current) {
      void roomRef.current.disconnect();
      roomRef.current = null;
    }
  };

  const speakText = (message: string) => {
    const chunks = splitSpeechText(message);
    if (!chunks.length) return;
    speechQueueRef.current.push(...chunks);
    processSpeechQueue();
  };

  const appendAssistantMessage = (message: string) => {
    appendTranscript("assistant", message);
  };

  const interruptAssistant = () => {
    performBargeIn();
  };

  useEffect(() => {
    return () => {
      endCall();
    };
  }, []);

  return {
    isAvailable: Boolean(contactSessionId),
    isSpeaking,
    isConnecting,
    isConnected,
    transcript,
    startCall,
    endCall,
    speakText,
    appendAssistantMessage,
    interruptAssistant,
  };
};
