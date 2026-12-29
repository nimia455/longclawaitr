import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Camera,
  CameraOff,
  Loader2,
  Mic,
  Repeat,
  ScanEye,
  Square,
  SwitchCamera,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VoiceCompanionEyes } from './VoiceCompanionEyes';
import { LongclawLogo } from './Icons';
import { ScreenEdgeGlow } from './HighCraftMotion';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { apiUrl, isStaticHostErrorResponse } from '../lib/api';
import { ModelMemoryItem } from '../lib/firebase';
import { Language, TRANSLATIONS } from '../lib/i18n';
import { ActivePersonaPayload } from '../lib/personas';
import { LIQUID_EASE, LIQUID_MORPH, LIQUID_TAP } from '../lib/motion';
import {
  detectCommandVisualCue,
  EyeShape,
  EyeShapePreference,
  getMoodDisplayLabel,
  getVoiceTtsStyle,
  VOICE_PERSONAS,
  VoiceMood,
  VoicePersonaName,
  VoicePhase,
} from '../lib/voiceCommandEngine';

interface VoiceHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

type HighlightColor = 'amber' | 'emerald' | 'sky' | 'rose' | 'white';

interface CameraHighlight {
  id: string;
  label: string;
  box_2d: [number, number, number, number];
  color: HighlightColor;
}

const HIGHLIGHT_STYLES: Record<
  HighlightColor,
  {
    corner: string;
    fill: string;
    border: string;
    dot: string;
    badgeBorder: string;
    glow: string;
  }
> = {
  amber: {
    corner: 'border-amber-300',
    fill: 'bg-amber-400/14',
    border: 'border-amber-300/45',
    dot: 'bg-amber-300',
    badgeBorder: 'border-amber-300/60',
    glow: 'shadow-[0_0_18px_rgba(251,191,36,0.32)]',
  },
  emerald: {
    corner: 'border-emerald-300',
    fill: 'bg-emerald-400/14',
    border: 'border-emerald-300/45',
    dot: 'bg-emerald-300',
    badgeBorder: 'border-emerald-300/60',
    glow: 'shadow-[0_0_18px_rgba(52,211,153,0.32)]',
  },
  sky: {
    corner: 'border-sky-300',
    fill: 'bg-sky-400/14',
    border: 'border-sky-300/45',
    dot: 'bg-sky-300',
    badgeBorder: 'border-sky-300/60',
    glow: 'shadow-[0_0_18px_rgba(56,189,248,0.34)]',
  },
  rose: {
    corner: 'border-rose-300',
    fill: 'bg-rose-400/14',
    border: 'border-rose-300/45',
    dot: 'bg-rose-300',
    badgeBorder: 'border-rose-300/60',
    glow: 'shadow-[0_0_18px_rgba(251,113,133,0.34)]',
  },
  white: {
    corner: 'border-white',
    fill: 'bg-white/12',
    border: 'border-white/40',
    dot: 'bg-white',
    badgeBorder: 'border-white/55',
    glow: 'shadow-[0_0_18px_rgba(255,255,255,0.28)]',
  },
};

interface VoiceChatOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  history: VoiceHistoryItem[];
  modelMemories?: ModelMemoryItem[];
  personalMemories?: string[];
  activePersona?: ActivePersonaPayload | null;
  onCommitExchange: (userText: string, assistantText: string) => void;
}

function EyeShapeMiniIcon({ pref }: { pref: EyeShapePreference }) {
  if (pref === 'round') {
    return (
      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" aria-hidden="true">
        <circle cx="8" cy="8" r="5.2" fill="currentColor" />
      </svg>
    );
  }
  if (pref === 'oval') {
    return (
      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" aria-hidden="true">
        <ellipse cx="8" cy="8" rx="3.7" ry="5.8" fill="currentColor" />
      </svg>
    );
  }
  if (pref === 'square') {
    return (
      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" aria-hidden="true">
        <rect x="3" y="3" width="10" height="10" rx="2.4" fill="currentColor" />
      </svg>
    );
  }
  // Auto: trio of round + oval + square micro-shapes
  return (
    <svg viewBox="0 0 18 16" className="w-4 h-3.5" aria-hidden="true">
      <circle cx="3.3" cy="8" r="2.1" fill="currentColor" />
      <ellipse cx="9" cy="8" rx="1.6" ry="2.7" fill="currentColor" />
      <rect x="12.6" y="5.8" width="4.1" height="4.1" rx="1" fill="currentColor" />
    </svg>
  );
}

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function VoiceChatOverlay({
  isOpen,
  onClose,
  lang,
  history,
  modelMemories = [],
  personalMemories = [],
  activePersona = null,
  onCommitExchange,
}: VoiceChatOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const vc = TRANSLATIONS[lang].chat.voiceChat;
  const closeLabel = TRANSLATIONS[lang].common.close;

  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [eyePreference, setEyePreference] = useState<EyeShapePreference>('auto');
  const [autoEyeShape, setAutoEyeShape] = useState<EyeShape>('round');
  const [mood, setMood] = useState<VoiceMood>('calm');
  const [voiceName, setVoiceName] = useState<VoicePersonaName>('Kore');
  const [isMuted, setIsMuted] = useState(false);
  const [handsFree, setHandsFree] = useState(false);

  const [lastUserText, setLastUserText] = useState('');
  const [lastAssistantText, setLastAssistantText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [outputLevel, setOutputLevel] = useState(0);
  const [gazeOffset, setGazeOffset] = useState({ x: 0, y: 0 });

  // Live Camera & AR Spatial Highlighting state
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      return 'environment';
    }
    return 'user';
  });
  const [cameraStreamNonce, setCameraStreamNonce] = useState(0);
  const [highlights, setHighlights] = useState<CameraHighlight[]>([]);
  const [tapRipple, setTapRipple] = useState<{ x: number; y: number; key: number } | null>(null);

  const localHistoryRef = useRef<VoiceHistoryItem[]>([]);
  const wasOpenRef = useRef(false);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const playbackAudioCtxRef = useRef<AudioContext | null>(null);
  const playbackSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playbackAudioElRef = useRef<HTMLAudioElement | null>(null);
  const playbackObjectUrlRef = useRef<string | null>(null);
  const playbackRafRef = useRef<number | null>(null);
  const speechSynthTimerRef = useRef<number | null>(null);
  const handsFreeTimerRef = useRef<number | null>(null);
  const tapRippleTimerRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraEnabledRef = useRef(cameraEnabled);
  const facingModeRef = useRef(facingMode);
  const isOpenRef = useRef(isOpen);
  const handsFreeRef = useRef(handsFree);
  const isMutedRef = useRef(isMuted);
  const voiceNameRef = useRef(voiceName);
  const eyePreferenceRef = useRef(eyePreference);
  const langRef = useRef(lang);
  const modelMemoriesRef = useRef<ModelMemoryItem[]>(modelMemories);
  const personalMemoriesRef = useRef<string[]>(personalMemories);
  const activePersonaRef = useRef<ActivePersonaPayload | null>(activePersona);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);
  useEffect(() => {
    cameraEnabledRef.current = cameraEnabled;
  }, [cameraEnabled]);
  useEffect(() => {
    facingModeRef.current = facingMode;
  }, [facingMode]);
  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    voiceNameRef.current = voiceName;
  }, [voiceName]);
  useEffect(() => {
    eyePreferenceRef.current = eyePreference;
  }, [eyePreference]);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  useEffect(() => {
    modelMemoriesRef.current = modelMemories;
  }, [modelMemories]);
  useEffect(() => {
    personalMemoriesRef.current = personalMemories;
  }, [personalMemories]);
  useEffect(() => {
    activePersonaRef.current = activePersona;
  }, [activePersona]);

  const stopCamera = useCallback(() => {
    if (tapRippleTimerRef.current !== null) {
      window.clearTimeout(tapRippleTimerRef.current);
      tapRippleTimerRef.current = null;
    }
    if (cameraStreamRef.current) {
      for (const track of cameraStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {}
    }
    cameraEnabledRef.current = false;
    setCameraEnabled(false);
    setCameraReady(false);
    setCameraError(null);
    setHighlights([]);
    setTapRipple(null);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          langRef.current === 'tr'
            ? 'Bu tarayıcıda canlı kamera desteklenmiyor.'
            : 'Live camera is not supported in this browser.'
        );
        return;
      }

      // Stop any existing tracks before opening the new camera
      if (cameraStreamRef.current) {
        for (const track of cameraStreamRef.current.getTracks()) {
          try {
            track.stop();
          } catch {}
        }
        cameraStreamRef.current = null;
      }

      setCameraError(null);
      setCameraReady(false);
      setHighlights([]);
      setFacingMode(mode);
      facingModeRef.current = mode;
      setCameraEnabled(true);
      cameraEnabledRef.current = true;

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (!isOpenRef.current || !cameraEnabledRef.current) {
          for (const track of stream.getTracks()) {
            try {
              track.stop();
            } catch {}
          }
          return;
        }

        cameraStreamRef.current = stream;
        setCameraStreamNonce((n) => n + 1);
      } catch (err: any) {
        cameraEnabledRef.current = false;
        setCameraEnabled(false);
        setCameraReady(false);
        const denied =
          err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
        setCameraError(
          denied
            ? langRef.current === 'tr'
              ? 'Kamera izni reddedildi. Tarayıcı ayarlarından izin ver.'
              : 'Camera permission was denied. Allow camera access to use live vision.'
            : langRef.current === 'tr'
              ? 'Kamera başlatılamadı. Başka bir uygulama kullanıyor olabilir.'
              : 'Could not start camera. Another app may be using it.'
        );
      }
    },
    []
  );

  // Attach MediaStream to <video> whenever the video element mounts or stream changes
  useEffect(() => {
    if (!cameraEnabled) return;
    const videoEl = videoRef.current;
    const stream = cameraStreamRef.current;
    if (!videoEl || !stream) return;

    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
    }

    const onLoaded = () => {
      setCameraReady(true);
    };
    videoEl.addEventListener('loadeddata', onLoaded);
    videoEl.addEventListener('playing', onLoaded);
    void videoEl.play().catch(() => {});
    if (videoEl.readyState >= 2) {
      setCameraReady(true);
    }

    return () => {
      videoEl.removeEventListener('loadeddata', onLoaded);
      videoEl.removeEventListener('playing', onLoaded);
    };
  }, [cameraEnabled, cameraStreamNonce]);

  // Capture a JPEG frame aligned 1:1 with the user's viewfinder (mirrored if front camera)
  const captureCameraFrame = useCallback((): string | null => {
    const video = videoRef.current;
    if (!cameraEnabledRef.current || !video || video.readyState < 2) {
      return null;
    }
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return null;

    const maxWidth = 960;
    const scale = vw > maxWidth ? maxWidth / vw : 1;
    const w = Math.max(1, Math.round(vw * scale));
    const h = Math.max(1, Math.round(vh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (facingModeRef.current === 'user') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);

    try {
      return canvas.toDataURL('image/jpeg', 0.78);
    } catch {
      return null;
    }
  }, []);

  // Seed local conversation history only on closed -> open transition (not on every parent commit)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      localHistoryRef.current = history.slice(-12);
      setErrorMsg(null);
      setCameraError(null);
    } else if (!isOpen && wasOpenRef.current) {
      stopCamera();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, history, stopCamera]);

  const stopPlayback = useCallback(() => {
    if (handsFreeTimerRef.current !== null) {
      window.clearTimeout(handsFreeTimerRef.current);
      handsFreeTimerRef.current = null;
    }
    if (playbackRafRef.current !== null) {
      cancelAnimationFrame(playbackRafRef.current);
      playbackRafRef.current = null;
    }
    if (speechSynthTimerRef.current !== null) {
      window.clearInterval(speechSynthTimerRef.current);
      speechSynthTimerRef.current = null;
    }
    if (playbackSourceRef.current) {
      try {
        playbackSourceRef.current.onended = null;
        playbackSourceRef.current.stop();
      } catch {}
      playbackSourceRef.current = null;
    }
    if (playbackAudioCtxRef.current) {
      const ctx = playbackAudioCtxRef.current;
      playbackAudioCtxRef.current = null;
      void ctx.close().catch(() => {});
    }
    if (playbackAudioElRef.current) {
      const el = playbackAudioElRef.current;
      playbackAudioElRef.current = null;
      try {
        el.onended = null;
        el.onerror = null;
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {}
    }
    if (playbackObjectUrlRef.current) {
      try {
        URL.revokeObjectURL(playbackObjectUrlRef.current);
      } catch {}
      playbackObjectUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setOutputLevel(0);
  }, []);

  const startRecordingRef = useRef<() => Promise<void>>(async () => {});

  const scheduleHandsFreeListen = useCallback(() => {
    if (!handsFreeRef.current || !isOpenRef.current) return;
    if (handsFreeTimerRef.current !== null) {
      window.clearTimeout(handsFreeTimerRef.current);
    }
    handsFreeTimerRef.current = window.setTimeout(() => {
      handsFreeTimerRef.current = null;
      if (handsFreeRef.current && isOpenRef.current) {
        void startRecordingRef.current();
      }
    }, 450);
  }, []);

  const speakWithBrowserFallback = useCallback(
    (text: string, currentLang: Language): Promise<void> => {
      return new Promise((resolve) => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          resolve();
          return;
        }
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = currentLang === 'tr' ? 'tr-TR' : 'en-US';
          utterance.rate = 1.02;

          let phaseStep = 0;
          const finish = () => {
            if (speechSynthTimerRef.current !== null) {
              window.clearInterval(speechSynthTimerRef.current);
              speechSynthTimerRef.current = null;
            }
            setOutputLevel(0);
            resolve();
          };

          utterance.onstart = () => {
            setPhase('speaking');
            speechSynthTimerRef.current = window.setInterval(() => {
              phaseStep += 0.42;
              const wave =
                0.38 +
                0.3 * Math.sin(phaseStep) +
                0.2 * Math.sin(phaseStep * 2.3);
              setOutputLevel(Math.max(0.14, Math.min(0.92, wave)));
            }, 65);
          };
          utterance.onend = finish;
          utterance.onerror = finish;
          window.speechSynthesis.speak(utterance);
        } catch {
          resolve();
        }
      });
    },
    []
  );

  const playServerWavBase64 = useCallback(
    async (base64Wav: string, mimeType = 'audio/wav'): Promise<boolean> => {
      const arrayBuffer = decodeBase64ToArrayBuffer(base64Wav);
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          playbackAudioCtxRef.current = ctx;
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }

          // Pass a copy so fallback can still use arrayBuffer if decodeAudioData detaches/fails
          const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));

          if (!isOpenRef.current || playbackAudioCtxRef.current !== ctx) {
            void ctx.close().catch(() => {});
            return true;
          }

          const source = ctx.createBufferSource();
          source.buffer = audioBuffer;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.72;

          source.connect(analyser);
          analyser.connect(ctx.destination);
          playbackSourceRef.current = source;

          const samples = new Uint8Array(analyser.fftSize);
          setPhase('speaking');

          const tick = () => {
            if (playbackAudioCtxRef.current !== ctx) return;
            analyser.getByteTimeDomainData(samples);
            let sumSq = 0;
            for (let i = 0; i < samples.length; i++) {
              const norm = (samples[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / samples.length);
            setOutputLevel(Math.min(1, rms * 3.4));
            playbackRafRef.current = requestAnimationFrame(tick);
          };
          playbackRafRef.current = requestAnimationFrame(tick);

          await new Promise<void>((resolve) => {
            source.onended = () => resolve();
            source.start(0);
          });

          if (playbackAudioCtxRef.current === ctx) {
            stopPlayback();
          }
          return true;
        }
      } catch {
        stopPlayback();
      }

      // Fallback: HTML5 <audio> Blob playback if Web Audio decodeAudioData fails on Safari/mobile
      try {
        if (!isOpenRef.current) return true;
        const blob = new Blob([arrayBuffer], { type: mimeType || 'audio/wav' });
        const objectUrl = URL.createObjectURL(blob);
        playbackObjectUrlRef.current = objectUrl;
        const audio = new Audio(objectUrl);
        playbackAudioElRef.current = audio;

        let step = 0;
        const ok = await new Promise<boolean>((resolve) => {
          audio.onplay = () => {
            setPhase('speaking');
            speechSynthTimerRef.current = window.setInterval(() => {
              step += 0.4;
              setOutputLevel(0.32 + 0.25 * Math.sin(step) + 0.15 * Math.sin(step * 2.1));
            }, 65);
          };
          audio.onended = () => resolve(true);
          audio.onerror = () => resolve(false);
          audio.play().catch(() => resolve(false));
        });

        stopPlayback();
        return ok;
      } catch {
        stopPlayback();
        return false;
      }
    },
    [stopPlayback]
  );

  const speakReply = useCallback(
    async (replyText: string, nextMood: VoiceMood, signal: AbortSignal) => {
      if (isMutedRef.current || !replyText.trim() || !isOpenRef.current) {
        setPhase('idle');
        scheduleHandsFreeListen();
        return;
      }

      let played = false;
      try {
        const ttsRes = await fetch(apiUrl('/api/tts'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            text: replyText.slice(0, 1100),
            lang: langRef.current,
            voiceName: voiceNameRef.current,
            style: getVoiceTtsStyle(nextMood, langRef.current),
          }),
        });

        if (!isStaticHostErrorResponse(ttsRes) && ttsRes.ok) {
          const data = await ttsRes.json().catch(() => ({}));
          if (typeof data?.audioBase64 === 'string' && data.audioBase64.length > 64) {
            played = await playServerWavBase64(data.audioBase64, data.mimeType || 'audio/wav');
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          setPhase('idle');
          return;
        }
      }

      if (!played && !signal.aborted && isOpenRef.current && !isMutedRef.current) {
        await speakWithBrowserFallback(replyText, langRef.current);
      }

      if (isOpenRef.current) {
        setPhase('idle');
        scheduleHandsFreeListen();
      }
    },
    [playServerWavBase64, scheduleHandsFreeListen, speakWithBrowserFallback]
  );

  const handleUserCommand = useCallback(
    async (
      rawTranscript: string,
      options?: { tapPoint?: { x: number; y: number }; forceCameraScan?: boolean }
    ) => {
      const transcript = rawTranscript.trim();
      const cameraFrame = cameraEnabledRef.current ? captureCameraFrame() : null;
      if ((!transcript && !(options?.forceCameraScan && cameraFrame)) || !isOpenRef.current) {
        return;
      }

      const displayPrompt =
        transcript ||
        (langRef.current === 'tr'
          ? 'Kameramdaki nesneleri tara ve işaretle.'
          : 'Scan what is in front of my camera and highlight it.');

      stopPlayback();
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
      }

      setErrorMsg(null);
      setLastUserText(displayPrompt);

      // Instant client-side eye shape + mood reaction based on user command
      const cue = detectCommandVisualCue(displayPrompt);
      if (cue.explicitShape && cue.eyeShape) {
        // Explicit spoken eye-shape command always takes immediate effect
        setEyePreference('auto');
        setAutoEyeShape(cue.eyeShape);
      } else if (eyePreferenceRef.current === 'auto' && cue.eyeShape) {
        setAutoEyeShape(cue.eyeShape);
      }
      if (cue.mood) {
        setMood(cue.mood);
      } else if (cameraFrame) {
        setMood('curious');
      }
      setPhase('thinking');

      const controller = new AbortController();
      fetchAbortRef.current = controller;

      try {
        const res = await fetch(apiUrl('/api/voice-chat'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            transcript,
            history: localHistoryRef.current.slice(-12),
            lang: langRef.current,
            nowIso: new Date().toISOString(),
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
            modelMemories: modelMemoriesRef.current.map((m) => m.text),
            personalMemories: personalMemoriesRef.current,
            activePersona: activePersonaRef.current,
            ...(cameraFrame ? { cameraFrame } : {}),
            ...(cameraFrame && options?.tapPoint ? { tapPoint: options.tapPoint } : {}),
          }),
        });

        if (isStaticHostErrorResponse(res)) {
          throw new Error(
            langRef.current === 'en'
              ? 'Voice chat requires the live backend server.'
              : 'Sesli sohbet için canlı sunucu bağlantısı gerekli.'
          );
        }

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data?.error ||
              (langRef.current === 'en'
                ? 'Could not get a voice reply.'
                : 'Sesli yanıt alınamadı.')
          );
        }

        if (controller.signal.aborted || !isOpenRef.current) return;

        const reply =
          typeof data?.reply === 'string' && data.reply.trim()
            ? data.reply.trim()
            : langRef.current === 'en'
              ? 'I heard you clearly.'
              : 'Seni net bir şekilde duydum.';

        const serverShape: EyeShape =
          data?.eyeShape === 'round' ||
          data?.eyeShape === 'oval' ||
          data?.eyeShape === 'square'
            ? data.eyeShape
            : cue.eyeShape || 'round';

        const validMoods: VoiceMood[] = [
          'calm',
          'happy',
          'coding',
          'curious',
          'sleepy',
          'surprised',
          'love',
          'serious',
          'playful',
        ];
        const serverMood: VoiceMood = validMoods.includes(data?.mood)
          ? data.mood
          : cue.mood || 'calm';

        // Apply AR spatial highlights returned for the live camera view
        if (cameraFrame) {
          const validColors: HighlightColor[] = ['amber', 'emerald', 'sky', 'rose', 'white'];
          const nextHighlights: CameraHighlight[] = Array.isArray(data?.highlights)
            ? data.highlights
                .filter(
                  (h: any) =>
                    h &&
                    typeof h.label === 'string' &&
                    Array.isArray(h.box_2d) &&
                    h.box_2d.length === 4
                )
                .map((h: any, i: number) => ({
                  id: typeof h.id === 'string' ? h.id : `hl-${Date.now()}-${i}`,
                  label: h.label.trim().slice(0, 48),
                  box_2d: [
                    Number(h.box_2d[0]),
                    Number(h.box_2d[1]),
                    Number(h.box_2d[2]),
                    Number(h.box_2d[3]),
                  ] as [number, number, number, number],
                  color: validColors.includes(h.color) ? h.color : 'amber',
                }))
            : [];
          setHighlights(nextHighlights);
        }

        // Honor explicit user eye-shape voice command first, otherwise apply Gemini's chosen shape
        const finalShape: EyeShape =
          cue.explicitShape && cue.eyeShape ? cue.eyeShape : serverShape;
        if (cue.explicitShape || eyePreferenceRef.current === 'auto') {
          setAutoEyeShape(finalShape);
        }
        setMood(serverMood);
        setLastAssistantText(reply);

        localHistoryRef.current = [
          ...localHistoryRef.current.slice(-10),
          { role: 'user', content: displayPrompt },
          { role: 'assistant', content: reply },
        ];
        onCommitExchange(displayPrompt, reply);

        await speakReply(reply, serverMood, controller.signal);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setErrorMsg(
          err?.message ||
            (langRef.current === 'en'
              ? 'Something went wrong. Please try again.'
              : 'Bir sorun oluştu. Lütfen tekrar dene.')
        );
        setPhase('idle');
      } finally {
        if (fetchAbortRef.current === controller) {
          fetchAbortRef.current = null;
        }
      }
    },
    [captureCameraFrame, onCommitExchange, speakReply, stopPlayback]
  );

  const handleToggleCamera = useCallback(() => {
    setErrorMsg(null);
    if (cameraEnabledRef.current) {
      stopCamera();
    } else {
      void startCamera(facingModeRef.current);
    }
  }, [startCamera, stopCamera]);

  const handleFlipCamera = useCallback(() => {
    const nextMode = facingModeRef.current === 'environment' ? 'user' : 'environment';
    void startCamera(nextMode);
  }, [startCamera]);

  const handleScanCamera = useCallback(() => {
    if (!cameraEnabledRef.current || !cameraReady || phase === 'thinking') return;
    void handleUserCommand('', { forceCameraScan: true });
  }, [cameraReady, handleUserCommand, phase]);

  const handleVideoTap = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!cameraEnabledRef.current || !cameraReady || phase === 'thinking') return;
      const video = videoRef.current;
      if (!video) return;
      const rect = video.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const normX = Math.round(relX * 1000);
      const normY = Math.round(relY * 1000);

      setTapRipple({ x: relX * 100, y: relY * 100, key: Date.now() });
      if (tapRippleTimerRef.current !== null) {
        window.clearTimeout(tapRippleTimerRef.current);
      }
      tapRippleTimerRef.current = window.setTimeout(() => {
        setTapRipple(null);
        tapRippleTimerRef.current = null;
      }, 1500);

      const tapPrompt =
        langRef.current === 'tr'
          ? 'Kamerada dokunduğum bu şey nedir? İşaretle ve kısaca açıkla.'
          : 'What is this thing I tapped on my camera? Highlight it and briefly explain.';
      void handleUserCommand(tapPrompt, { tapPoint: { x: normX, y: normY } });
    },
    [cameraReady, handleUserCommand, phase]
  );

  const voice = useVoiceInput({
    lang,
    onTranscript: (text) => {
      void handleUserCommand(text);
    },
    onError: (msg) => {
      const emptyMsg = TRANSLATIONS[langRef.current].chat.voice.emptyTranscript;
      if (handsFreeRef.current && msg === emptyMsg) {
        setPhase('idle');
        return;
      }
      setErrorMsg(msg);
      setPhase('idle');
    },
    maxDurationSeconds: 60,
  });

  useEffect(() => {
    startRecordingRef.current = voice.startRecording;
  }, [voice.startRecording]);

  // Keep VoicePhase synced with voice recording / transcription states
  useEffect(() => {
    if (voice.isRecording) {
      setPhase('listening');
    } else if (voice.isTranscribing) {
      setPhase('transcribing');
    }
  }, [voice.isRecording, voice.isTranscribing]);

  // Full cleanup when closing or unmounting
  const handleClose = useCallback(() => {
    voice.cancelRecording();
    if (fetchAbortRef.current) {
      fetchAbortRef.current.abort();
      fetchAbortRef.current = null;
    }
    stopPlayback();
    stopCamera();
    setPhase('idle');
    onClose();
  }, [onClose, stopCamera, stopPlayback, voice]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  useEffect(() => {
    return () => {
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
      }
      stopPlayback();
      stopCamera();
    };
  }, [stopCamera, stopPlayback]);

  // Live microphone input level (0..1)
  const inputLevel = useMemo(() => {
    if (!voice.isRecording) return 0;
    const avg =
      voice.audioLevels.reduce((acc, v) => acc + v, 0) /
      Math.max(1, voice.audioLevels.length);
    return Math.min(1, Math.max(0, (avg - 0.16) * 1.35));
  }, [voice.audioLevels, voice.isRecording]);

  const effectiveShape: EyeShape =
    eyePreference === 'auto' ? autoEyeShape : eyePreference;

  const statusText = useMemo(() => {
    switch (phase) {
      case 'listening':
        return vc.listening;
      case 'transcribing':
        return vc.transcribing;
      case 'thinking':
        return vc.thinking;
      case 'speaking':
        return vc.speaking;
      default:
        return vc.tapToSpeak;
    }
  }, [phase, vc]);

  const shapeLabelMap: Record<EyeShape, string> = {
    round: vc.eyeRound,
    oval: vc.eyeOval,
    square: vc.eyeSquare,
  };

  const handlePrimaryAction = () => {
    setErrorMsg(null);
    if (phase === 'speaking') {
      stopPlayback();
      setPhase('idle');
      if (voice.isSupported) {
        void voice.startRecording();
      }
      return;
    }
    if (phase === 'thinking') {
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
        fetchAbortRef.current = null;
      }
      setPhase('idle');
      return;
    }
    if (voice.isRecording) {
      voice.stopRecording();
      return;
    }
    if (voice.isTranscribing) {
      return;
    }
    if (!voice.isSupported) {
      setErrorMsg(TRANSLATIONS[lang].chat.voice.notSupported);
      return;
    }
    void voice.startRecording();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setGazeOffset({
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    });
  };

  const shapeOptions: Array<{ id: EyeShapePreference; label: string }> = [
    { id: 'auto', label: vc.eyeAuto },
    { id: 'round', label: vc.eyeRound },
    { id: 'oval', label: vc.eyeOval },
    { id: 'square', label: vc.eyeSquare },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="voice-chat-overlay"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.22, ease: LIQUID_EASE }}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setGazeOffset({ x: 0, y: 0 })}
          role="dialog"
          aria-modal="true"
          aria-label={vc.title}
          className="fixed inset-0 z-[75] h-[100dvh] w-full flex flex-col bg-[var(--bg)] text-[var(--tx)] overflow-hidden select-none"
        >
          {/* Audio-reactive edge glow around the viewport perimeter while the AI is speaking */}
          <ScreenEdgeGlow
            mode={phase === 'speaking' ? 'voice' : 'idle'}
            intensity={phase === 'speaking' ? outputLevel : 0}
            contained
            zIndexClass="z-40"
          />

          {/* Top Navigation Bar */}
          <header className="w-full pt-[env(safe-area-inset-top)] px-4 sm:px-6 border-b border-[var(--bd)]/70 shrink-0">
            <div className="max-w-5xl mx-auto min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-3">
              {/* Brand + Title */}
              <div className="flex items-center gap-2.5">
                <LongclawLogo className="w-6 h-6 shrink-0" />
                <span className="font-display font-semibold text-[15px] tracking-tight">
                  {vc.title}
                </span>
              </div>

              {/* Eye Shape Switcher (Auto / Round / Oval / Square) */}
              <div
                role="tablist"
                aria-label="Eye shape"
                className="flex items-center p-1 rounded-full bg-[var(--surf)] border border-[var(--bd)]/80"
              >
                {shapeOptions.map((opt) => {
                  const active = eyePreference === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setEyePreference(opt.id);
                        if (opt.id !== 'auto') {
                          setAutoEyeShape(opt.id);
                        }
                      }}
                      className={`relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'text-[var(--on)]'
                          : 'text-[var(--mut)] hover:text-[var(--tx)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="voice-eye-shape-active"
                          transition={LIQUID_MORPH}
                          className="absolute inset-0 rounded-full bg-[var(--ac)]"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        <EyeShapeMiniIcon pref={opt.id} />
                        <span className="hidden sm:inline">{opt.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Right Controls: Voice Persona, Mute, Close */}
              <div className="flex items-center gap-1.5">
                <label className="sr-only" htmlFor="voice-persona-select">
                  {vc.voiceLabel}
                </label>
                <select
                  id="voice-persona-select"
                  value={voiceName}
                  onChange={(e) =>
                    setVoiceName(e.target.value as VoicePersonaName)
                  }
                  className="h-9 px-3 rounded-full bg-[var(--surf)] border border-[var(--bd)]/80 text-xs font-medium text-[var(--tx)] focus:outline-none cursor-pointer"
                >
                  {VOICE_PERSONAS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = !isMuted;
                    setIsMuted(nextMuted);
                    if (nextMuted && phase === 'speaking') {
                      stopPlayback();
                      setPhase('idle');
                    }
                  }}
                  title={isMuted ? vc.unmute : vc.mute}
                  aria-label={isMuted ? vc.unmute : vc.mute}
                  aria-pressed={isMuted}
                  className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                    isMuted
                      ? 'bg-[var(--surf)] border-[var(--bd)] text-[var(--mut)]'
                      : 'bg-[var(--card)] border-[var(--bd)] text-[var(--tx)] hover:bg-[var(--surf)]'
                  }`}
                >
                  {isMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleClose}
                  title={closeLabel}
                  aria-label={closeLabel}
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--card)] border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Center Stage: Live Camera with AR Spatial Highlights OR Expressive Eyes */}
          <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 sm:px-6 py-4 overflow-y-auto">
            <div className="w-full max-w-3xl flex flex-col items-center">
              {cameraEnabled ? (
                <div className="w-full flex flex-col items-center">
                  {/* Live Camera Viewfinder with Exact 1:1 Coordinate-Locked AR Highlight Layer */}
                  <div
                    onClick={handleVideoTap}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleScanCamera();
                      }
                    }}
                    aria-label={
                      lang === 'tr'
                        ? 'Canlı kamera görüntüsü — bir nesneye dokunarak sor'
                        : 'Live camera view — tap any object to highlight and ask'
                    }
                    className="relative inline-flex items-center justify-center rounded-2xl overflow-hidden bg-black border border-[var(--bd)]/80 shadow-2xl max-w-full cursor-crosshair"
                  >
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`block max-h-[46vh] sm:max-h-[52vh] w-auto max-w-full h-auto ${
                        facingMode === 'user' ? 'scale-x-[-1]' : ''
                      }`}
                    />

                    {/* Loading shimmer before first video frame arrives */}
                    {!cameraReady && (
                      <div className="min-w-[280px] sm:min-w-[440px] h-[240px] sm:h-[320px] flex flex-col items-center justify-center gap-2.5 text-white/75 text-xs">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>
                          {lang === 'tr' ? 'Kamera açılıyor…' : 'Starting camera…'}
                        </span>
                      </div>
                    )}

                    {/* Scanning sweep overlay while analyzing the live frame */}
                    {cameraReady && phase === 'thinking' && !prefersReducedMotion && (
                      <motion.div
                        aria-hidden="true"
                        initial={{ top: '0%' }}
                        animate={{ top: ['0%', '96%', '0%'] }}
                        transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
                        className="pointer-events-none absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-amber-300/90 to-transparent shadow-[0_0_20px_rgba(251,191,36,0.9)] z-20"
                      />
                    )}

                    {/* Gemini-style AR Spatial Highlight Boxes Layer */}
                    {cameraReady && (
                      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                        <AnimatePresence>
                          {highlights.map((hl) => {
                            const [ymin, xmin, ymax, xmax] = hl.box_2d;
                            const topPct = Math.max(0, Math.min(99, ymin / 10));
                            const leftPct = Math.max(0, Math.min(99, xmin / 10));
                            const widthPct = Math.max(2, Math.min(100 - leftPct, (xmax - xmin) / 10));
                            const heightPct = Math.max(2, Math.min(100 - topPct, (ymax - ymin) / 10));
                            const style = HIGHLIGHT_STYLES[hl.color] || HIGHLIGHT_STYLES.amber;
                            const placeLabelInside = topPct < 10;

                            return (
                              <motion.div
                                key={hl.id}
                                initial={
                                  prefersReducedMotion
                                    ? { opacity: 1 }
                                    : { opacity: 0, scale: 0.92 }
                                }
                                animate={{ opacity: 1, scale: 1 }}
                                exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
                                transition={{ duration: 0.24, ease: LIQUID_EASE }}
                                style={{
                                  top: `${topPct}%`,
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                  height: `${heightPct}%`,
                                }}
                                className={`absolute rounded-lg border ${style.border} ${style.fill} ${style.glow}`}
                              >
                                {/* Crisp 4-corner AR brackets */}
                                <span
                                  className={`absolute -top-[2px] -left-[2px] w-3.5 h-3.5 sm:w-4 sm:h-4 border-t-[2.5px] border-l-[2.5px] rounded-tl-md ${style.corner}`}
                                />
                                <span
                                  className={`absolute -top-[2px] -right-[2px] w-3.5 h-3.5 sm:w-4 sm:h-4 border-t-[2.5px] border-r-[2.5px] rounded-tr-md ${style.corner}`}
                                />
                                <span
                                  className={`absolute -bottom-[2px] -left-[2px] w-3.5 h-3.5 sm:w-4 sm:h-4 border-b-[2.5px] border-l-[2.5px] rounded-bl-md ${style.corner}`}
                                />
                                <span
                                  className={`absolute -bottom-[2px] -right-[2px] w-3.5 h-3.5 sm:w-4 sm:h-4 border-b-[2.5px] border-r-[2.5px] rounded-br-md ${style.corner}`}
                                />

                                {/* Center targeting dot */}
                                <span
                                  className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full ${style.dot} shadow`}
                                />

                                {/* High-contrast floating object label */}
                                <div
                                  className={`absolute left-0 ${
                                    placeLabelInside ? 'top-1.5 left-1.5' : '-top-7'
                                  } max-w-[200px] truncate px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md text-white text-[11px] sm:text-xs font-medium tracking-tight border ${style.badgeBorder} shadow-md`}
                                >
                                  {hl.label}
                                </div>
                              </motion.div>
                            );
                          })}
                        </AnimatePresence>

                        {/* Tap-to-ask visual focus ring */}
                        {tapRipple && (
                          <motion.div
                            key={tapRipple.key}
                            initial={{ scale: 0.45, opacity: 0.95 }}
                            animate={{ scale: 1.5, opacity: 0 }}
                            transition={{ duration: 0.9, ease: 'easeOut' }}
                            style={{
                              left: `${tapRipple.x}%`,
                              top: `${tapRipple.y}%`,
                            }}
                            className="absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full border-2 border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.7)]"
                          />
                        )}
                      </div>
                    )}

                    {/* Top-left live camera status indicator */}
                    <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/70 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          phase === 'thinking'
                            ? 'bg-amber-400 animate-pulse'
                            : 'bg-emerald-400'
                        }`}
                      />
                      <span>
                        {phase === 'thinking'
                          ? lang === 'tr'
                            ? 'Sahne analiz ediliyor…'
                            : 'Analyzing view…'
                          : lang === 'tr'
                            ? 'Canlı Kamera'
                            : 'Live Camera'}
                      </span>
                    </div>

                    {/* Top-right floating camera action controls */}
                    <div
                      className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {highlights.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setHighlights([])}
                          title={lang === 'tr' ? 'İşaretleri temizle' : 'Clear highlights'}
                          className="h-8 px-2.5 rounded-md bg-black/70 hover:bg-black/85 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white/90 transition-colors cursor-pointer"
                        >
                          {lang === 'tr'
                            ? `Temizle (${highlights.length})`
                            : `Clear (${highlights.length})`}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleFlipCamera}
                        title={lang === 'tr' ? 'Kamerayı çevir' : 'Switch camera'}
                        aria-label={lang === 'tr' ? 'Kamerayı çevir' : 'Switch camera'}
                        className="w-8 h-8 rounded-md bg-black/70 hover:bg-black/85 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <SwitchCamera className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Camera interaction bar: status + one-tap Scan View */}
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5 text-xs text-[var(--mut)]">
                    <span
                      className={`font-medium ${
                        phase === 'listening' || phase === 'speaking'
                          ? 'text-[var(--editorial-accent)]'
                          : 'text-[var(--tx)]'
                      }`}
                    >
                      {statusText}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {lang === 'tr'
                        ? 'Bir nesneye dokun ya da konuş'
                        : 'Tap anything on screen or speak'}
                    </span>
                    <button
                      type="button"
                      onClick={handleScanCamera}
                      disabled={!cameraReady || phase === 'thinking'}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--surf)] hover:bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] font-medium transition-colors cursor-pointer disabled:opacity-45"
                    >
                      <ScanEye className="w-3.5 h-3.5" />
                      <span>{lang === 'tr' ? 'Sahneyi Tara' : 'Scan View'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Big Round / Oval / Square Eyes */}
                  <VoiceCompanionEyes
                    shape={effectiveShape}
                    mood={mood}
                    phase={phase}
                    inputLevel={inputLevel}
                    outputLevel={outputLevel}
                    gazeOffset={gazeOffset}
                  />

                  {/* Subtle State + Current Shape & Mood Indicator */}
                  <div className="mt-1 flex items-center gap-2 text-xs text-[var(--mut)]">
                    <span
                      className={`font-medium ${
                        phase === 'listening' || phase === 'speaking'
                          ? 'text-[var(--editorial-accent)]'
                          : 'text-[var(--tx)]'
                      }`}
                    >
                      {statusText}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{shapeLabelMap[effectiveShape]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{getMoodDisplayLabel(mood, lang)}</span>
                  </div>
                </>
              )}

              {/* Live Transcript & Spoken Reply Display */}
              <div className="w-full max-w-xl mt-4 min-h-[76px] flex flex-col items-center justify-center text-center gap-2 select-text">
                {errorMsg || cameraError ? (
                  <p className="text-xs sm:text-sm font-medium text-rose-600 dark:text-rose-400 px-3 py-2 border-y border-rose-500/35">
                    {errorMsg || cameraError}
                  </p>
                ) : (
                  <>
                    {(voice.interimTranscript || lastUserText) && (
                      <p className="text-xs sm:text-sm text-[var(--mut)] line-clamp-2 max-w-lg">
                        “{voice.interimTranscript || lastUserText}”
                      </p>
                    )}
                    {lastAssistantText && (
                      <motion.p
                        key={lastAssistantText}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.24, ease: LIQUID_EASE }}
                        className="text-sm sm:text-base font-medium text-[var(--tx)] leading-relaxed max-w-lg line-clamp-4"
                      >
                        {lastAssistantText}
                      </motion.p>
                    )}
                  </>
                )}
              </div>
            </div>
          </main>

          {/* Bottom Control Dock */}
          <footer className="w-full pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 px-4 sm:px-6 border-t border-[var(--bd)]/70 shrink-0">
            <div className="max-w-lg mx-auto flex items-center justify-between gap-2.5 sm:gap-4">
              {/* Left cluster: Hands-free + Live Camera */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHandsFree((prev) => !prev)}
                  aria-pressed={handsFree}
                  title={vc.handsFree}
                  className={`flex items-center gap-1.5 px-3 py-2.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    handsFree
                      ? 'bg-[var(--ac)] text-[var(--on)] border-transparent'
                      : 'bg-[var(--card)] text-[var(--mut)] hover:text-[var(--tx)] border-[var(--bd)] hover:bg-[var(--surf)]'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{vc.handsFree}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleCamera}
                  aria-pressed={cameraEnabled}
                  title={
                    cameraEnabled
                      ? lang === 'tr'
                        ? 'Kamerayı kapat'
                        : 'Turn off camera'
                      : lang === 'tr'
                        ? 'Canlı kamerayı aç'
                        : 'Open live camera'
                  }
                  className={`flex items-center gap-1.5 px-3 py-2.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    cameraEnabled
                      ? 'bg-[var(--ac)] text-[var(--on)] border-transparent'
                      : 'bg-[var(--card)] text-[var(--mut)] hover:text-[var(--tx)] border-[var(--bd)] hover:bg-[var(--surf)]'
                  }`}
                >
                  {cameraEnabled ? (
                    <CameraOff className="w-3.5 h-3.5" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {cameraEnabled
                      ? lang === 'tr'
                        ? 'Kapat'
                        : 'Cam On'
                      : lang === 'tr'
                        ? 'Kamera'
                        : 'Camera'}
                  </span>
                </button>
              </div>

              {/* Central Talk / Send / Interrupt Trigger */}
              <motion.button
                type="button"
                onClick={handlePrimaryAction}
                disabled={phase === 'transcribing'}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.93 }}
                transition={LIQUID_TAP}
                aria-label={
                  phase === 'listening'
                    ? vc.tapToStop
                    : phase === 'speaking'
                      ? vc.interrupt
                      : vc.tapToSpeak
                }
                className={`w-16 h-16 shrink-0 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60 ${
                  phase === 'listening'
                    ? 'bg-[var(--editorial-accent)] text-[var(--on)] hover:opacity-92'
                    : phase === 'speaking' || phase === 'thinking'
                      ? 'bg-[var(--tx)] text-[var(--bg)] hover:opacity-90'
                      : 'btn-3d-primary'
                }`}
              >
                {phase === 'transcribing' || phase === 'thinking' ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : phase === 'listening' || phase === 'speaking' ? (
                  <Square className="w-5 h-5 fill-current" />
                ) : (
                  <Mic className="w-6 h-6" />
                )}
              </motion.button>

              {/* Cancel / Reset Action */}
              <button
                type="button"
                onClick={() => {
                  voice.cancelRecording();
                  if (fetchAbortRef.current) {
                    fetchAbortRef.current.abort();
                    fetchAbortRef.current = null;
                  }
                  stopPlayback();
                  setPhase('idle');
                  setErrorMsg(null);
                }}
                disabled={phase === 'idle'}
                className="px-3.5 py-2.5 rounded-full text-xs font-medium bg-[var(--card)] border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer disabled:opacity-35 disabled:pointer-events-none"
              >
                {lang === 'tr' ? 'Durdur' : 'Stop'}
              </button>
            </div>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
