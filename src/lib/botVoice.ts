import { BotDiscussionTurn } from './firebase';

export type BotPersonaId = 'nova' | 'kael' | 'vex';

interface VoiceProfile {
  pitch: number;
  rate: number;
  voiceIndexOffset: number;
}

const BOT_VOICE_PROFILES: Record<BotPersonaId, VoiceProfile> = {
  nova: { pitch: 1.14, rate: 1.1, voiceIndexOffset: 0 },
  kael: { pitch: 0.8, rate: 1.06, voiceIndexOffset: 1 },
  vex: { pitch: 0.97, rate: 1.06, voiceIndexOffset: 2 },
};

const MAX_QUEUED_TURNS = 3;
const MAX_SPOKEN_CHARS = 210;

function getMatchingVoices(lang: 'en' | 'tr'): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices() || [];
  if (all.length === 0) return [];
  const prefix = lang === 'tr' ? 'tr' : 'en';
  const matched = all.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  if (matched.length > 0) return matched;
  return all;
}

function cleanTextForSpeech(text: string): string {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~#>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SPOKEN_CHARS);
}

export class BotDebateSpeaker {
  private queue: Array<{ turn: BotDiscussionTurn; lang: 'en' | 'tr' }> = [];
  private speaking = false;
  private activeId: string | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private watchdogTimer: number | null = null;
  private onSpeakingChange: (turnId: string | null) => void;
  private sessionToken = 0;
  private spokenCountInSession = 0;

  constructor(onSpeakingChange: (turnId: string | null) => void) {
    this.onSpeakingChange = onSpeakingChange;
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  private clearWatchdog() {
    if (this.watchdogTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  stop() {
    this.sessionToken += 1;
    this.spokenCountInSession = 0;
    this.queue = [];
    this.speaking = false;
    this.activeId = null;
    this.clearWatchdog();

    // Detach callbacks BEFORE calling cancel() so Chrome/Edge never fire onerror -> pump()
    if (this.activeUtterance) {
      this.activeUtterance.onend = null;
      this.activeUtterance.onerror = null;
      this.activeUtterance = null;
    }

    this.onSpeakingChange(null);

    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser cancel errors
      }
    }
  }

  enqueue(turn: BotDiscussionTurn, lang: 'en' | 'tr') {
    if (!this.isSupported()) return;
    if (this.spokenCountInSession + this.queue.length >= MAX_QUEUED_TURNS) return;
    const cleaned = cleanTextForSpeech(turn.text);
    if (!cleaned) return;
    this.queue.push({ turn: { ...turn, text: cleaned }, lang });
    if (!this.speaking) {
      this.pump(this.sessionToken);
    }
  }

  playAll(turns: BotDiscussionTurn[], lang: 'en' | 'tr') {
    this.stop();
    if (!this.isSupported() || turns.length === 0) return;
    const token = this.sessionToken;
    for (const turn of turns.slice(0, MAX_QUEUED_TURNS)) {
      const cleaned = cleanTextForSpeech(turn.text);
      if (cleaned) {
        this.queue.push({ turn: { ...turn, text: cleaned }, lang });
      }
    }
    if (this.queue.length > 0) {
      this.pump(token);
    }
  }

  getActiveTurnId(): string | null {
    return this.activeId;
  }

  private pump(token: number) {
    this.clearWatchdog();
    if (token !== this.sessionToken) return;
    const next = this.queue.shift();
    if (!next) {
      this.speaking = false;
      this.activeId = null;
      this.activeUtterance = null;
      this.onSpeakingChange(null);
      return;
    }

    this.speaking = true;
    this.spokenCountInSession += 1;
    this.activeId = next.turn.id;
    this.onSpeakingChange(next.turn.id);

    try {
      const utter = new SpeechSynthesisUtterance(next.turn.text);
      const profile = BOT_VOICE_PROFILES[next.turn.bot] || BOT_VOICE_PROFILES.vex;
      utter.lang = next.lang === 'tr' ? 'tr-TR' : 'en-US';
      utter.pitch = profile.pitch;
      utter.rate = profile.rate;

      const voices = getMatchingVoices(next.lang);
      if (voices.length > 0) {
        utter.voice = voices[profile.voiceIndexOffset % voices.length];
      }

      const advance = () => {
        this.clearWatchdog();
        if (this.activeUtterance === utter) {
          this.activeUtterance = null;
        }
        if (token !== this.sessionToken) return;
        this.pump(token);
      };

      utter.onend = advance;
      utter.onerror = advance;
      this.activeUtterance = utter;

      // Safety watchdog: never let a stuck browser TTS utterance hang forever (max 10s per line)
      if (typeof window !== 'undefined') {
        this.watchdogTimer = window.setTimeout(() => {
          if (token !== this.sessionToken) return;
          if (this.activeUtterance === utter) {
            utter.onend = null;
            utter.onerror = null;
            this.activeUtterance = null;
            try {
              window.speechSynthesis.cancel();
            } catch {}
            this.pump(token);
          }
        }, 10_000);
      }

      window.speechSynthesis.speak(utter);
    } catch {
      this.speaking = false;
      this.activeId = null;
      this.activeUtterance = null;
      this.onSpeakingChange(null);
    }
  }
}
