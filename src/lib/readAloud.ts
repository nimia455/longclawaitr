// Web Speech API Read Aloud engine for Longclaw AI responses
// Handles Markdown-to-speech cleaning, sentence chunking (avoiding Chrome's 15s cutoff),
// Turkish/English auto-language voice matching, and reliable Pause / Resume / Stop playback.

export type ReadAloudStatus = 'idle' | 'playing' | 'paused';

export interface ReadAloudState {
  status: ReadAloudStatus;
  messageId: string | null;
  chunkIndex: number;
  totalChunks: number;
  supported: boolean;
}

const MAX_CHUNK_CHARS = 210;

export function isReadAloudSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Strips Markdown syntax, fenced code blocks, URLs, and formatting symbols
 * so the AI response sounds natural when spoken aloud.
 */
export function prepareSpeechText(rawText: string, lang: 'en' | 'tr'): string {
  const codeNotice = lang === 'tr' ? ' Kod bloğu. ' : ' Code block. ';
  return String(rawText || '')
    // Replace fenced code blocks with a brief spoken cue
    .replace(/```[\s\S]*?```/g, codeNotice)
    // Remove HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Convert markdown images ![alt](url) -> alt
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    // Convert markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Strip raw URLs
    .replace(/https?:\/\/\S+/gi, ' ')
    // Inline code backticks
    .replace(/`([^`]+)`/g, '$1')
    // Horizontal rules & table divider lines
    .replace(/^\s*[-*_]{3,}\s*$/gm, '. ')
    .replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, ' ')
    // Table pipes -> natural pause
    .replace(/\|/g, ', ')
    // Headings & blockquotes & list bullets
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+•]\s+/gm, '')
    // Bold/italic/strikethrough markers
    .replace(/(\*\*|__|\*|_|~~)/g, '')
    // Turn line breaks into natural sentence pauses
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    // Collapse duplicate punctuation & whitespace
    .replace(/\s*([.!?,;:])\s*/g, '$1 ')
    .replace(/([.!?]\s*){2,}/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits cleaned prose into sentence-sized chunks so Chromium browsers
 * never silently abort long utterances after ~15 seconds.
 */
function splitIntoSpeechChunks(text: string): string[] {
  if (!text) return [];
  const rawSentences = text.match(/[^.!?]+[.!?]*/g) || [text];
  const chunks: string[] = [];
  let current = '';

  const flush = () => {
    const trimmed = current.trim();
    if (trimmed) chunks.push(trimmed);
    current = '';
  };

  for (const raw of rawSentences) {
    const sentence = raw.trim();
    if (!sentence) continue;

    if (sentence.length > MAX_CHUNK_CHARS) {
      flush();
      const parts = sentence.split(/([,;:]\s+)/);
      let piece = '';
      for (const part of parts) {
        if ((piece + part).length > MAX_CHUNK_CHARS && piece.trim()) {
          chunks.push(piece.trim());
          piece = part;
        } else {
          piece += part;
        }
      }
      if (piece.trim()) {
        // Hard-split any remaining extra-long phrase on word boundaries
        if (piece.length > MAX_CHUNK_CHARS) {
          const words = piece.trim().split(/\s+/);
          let line = '';
          for (const word of words) {
            if ((line + ' ' + word).trim().length > MAX_CHUNK_CHARS && line) {
              chunks.push(line.trim());
              line = word;
            } else {
              line = line ? `${line} ${word}` : word;
            }
          }
          if (line.trim()) chunks.push(line.trim());
        } else {
          chunks.push(piece.trim());
        }
      }
      continue;
    }

    if ((current + ' ' + sentence).trim().length > MAX_CHUNK_CHARS && current) {
      flush();
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  flush();
  return chunks;
}

function detectSpeechLang(text: string, fallbackLang: 'en' | 'tr'): 'en' | 'tr' {
  const sample = text.slice(0, 600);
  if (/[ğşçıİĞŞÇ]/u.test(sample)) return 'tr';
  const trHints = /\b(ve|bir|bu|için|ile|olan|olarak|nasıl|nedir|merhaba|teşekkür|çünkü|ancak|fakat)\b/i;
  const enHints = /\b(the|and|for|with|that|this|from|have|your|about|which|there|would|should)\b/i;
  const trMatch = trHints.test(sample);
  const enMatch = enHints.test(sample);
  if (trMatch && !enMatch) return 'tr';
  if (enMatch && !trMatch) return 'en';
  return fallbackLang;
}

function pickBestVoice(lang: 'en' | 'tr'): SpeechSynthesisVoice | null {
  if (!isReadAloudSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return null;

  const prefix = lang === 'tr' ? 'tr' : 'en';
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  const pool = matching.length > 0 ? matching : voices;

  // Prefer natural / Google / Microsoft neural / Apple enhanced voices
  const scored = pool.map((v) => {
    const name = v.name.toLowerCase();
    let score = 0;
    if (lang === 'tr' && v.lang.toLowerCase() === 'tr-tr') score += 4;
    if (lang === 'en' && (v.lang.toLowerCase() === 'en-us' || v.lang.toLowerCase() === 'en-gb')) score += 4;
    if (name.includes('natural') || name.includes('neural') || name.includes('enhanced')) score += 5;
    if (name.includes('google')) score += 3;
    if (v.localService) score += 1;
    return { v, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.v || null;
}

class ReadAloudController {
  private state: ReadAloudState = {
    status: 'idle',
    messageId: null,
    chunkIndex: 0,
    totalChunks: 0,
    supported: isReadAloudSupported(),
  };

  private listeners = new Set<(state: ReadAloudState) => void>();
  private chunks: string[] = [];
  private activeLang: 'en' | 'tr' = 'en';
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private sessionToken = 0;
  private pausedManually = false;

  getState(): ReadAloudState {
    return this.state;
  }

  subscribe(listener: (state: ReadAloudState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<ReadAloudState>) {
    this.state = {
      ...this.state,
      ...patch,
      supported: isReadAloudSupported(),
    };
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch {}
    }
  }

  private detachActiveUtterance() {
    if (this.activeUtterance) {
      this.activeUtterance.onend = null;
      this.activeUtterance.onerror = null;
      this.activeUtterance.onpause = null;
      this.activeUtterance.onresume = null;
      this.activeUtterance = null;
    }
  }

  play(messageId: string, rawText: string, fallbackLang: 'en' | 'tr'): boolean {
    if (!isReadAloudSupported()) return false;

    const cleaned = prepareSpeechText(rawText, fallbackLang);
    const chunks = splitIntoSpeechChunks(cleaned);
    if (chunks.length === 0) {
      this.stop();
      return false;
    }

    // Reset any active speech cleanly before starting
    this.sessionToken += 1;
    const token = this.sessionToken;
    this.detachActiveUtterance();
    this.pausedManually = false;
    try {
      window.speechSynthesis.cancel();
    } catch {}

    this.chunks = chunks;
    this.activeLang = detectSpeechLang(cleaned, fallbackLang);

    this.emit({
      status: 'playing',
      messageId,
      chunkIndex: 0,
      totalChunks: chunks.length,
    });

    this.speakChunk(0, token);
    return true;
  }

  pause(): void {
    if (!isReadAloudSupported() || this.state.status !== 'playing') return;
    this.pausedManually = true;
    try {
      window.speechSynthesis.pause();
    } catch {}
    this.emit({ status: 'paused' });
  }

  resume(): void {
    if (!isReadAloudSupported() || this.state.status !== 'paused' || !this.state.messageId) return;
    this.pausedManually = false;
    this.emit({ status: 'playing' });

    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        return;
      }
    } catch {}

    // Fallback for browsers that clear paused queues: continue seamlessly from the current sentence
    const token = this.sessionToken;
    this.detachActiveUtterance();
    try {
      window.speechSynthesis.cancel();
    } catch {}
    this.speakChunk(this.state.chunkIndex, token);
  }

  togglePause(): void {
    if (this.state.status === 'playing') {
      this.pause();
    } else if (this.state.status === 'paused') {
      this.resume();
    }
  }

  stop(): void {
    this.sessionToken += 1;
    this.pausedManually = false;
    this.chunks = [];
    this.detachActiveUtterance();

    if (isReadAloudSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }

    if (this.state.status !== 'idle' || this.state.messageId !== null) {
      this.emit({
        status: 'idle',
        messageId: null,
        chunkIndex: 0,
        totalChunks: 0,
      });
    }
  }

  private speakChunk(index: number, token: number) {
    if (token !== this.sessionToken) return;
    if (index >= this.chunks.length) {
      this.chunks = [];
      this.detachActiveUtterance();
      this.emit({
        status: 'idle',
        messageId: null,
        chunkIndex: 0,
        totalChunks: 0,
      });
      return;
    }

    this.emit({ chunkIndex: index });

    try {
      const utter = new SpeechSynthesisUtterance(this.chunks[index]);
      utter.lang = this.activeLang === 'tr' ? 'tr-TR' : 'en-US';
      utter.rate = 1.02;
      utter.pitch = 1.0;

      const voice = pickBestVoice(this.activeLang);
      if (voice) {
        utter.voice = voice;
      }

      utter.onend = () => {
        if (this.activeUtterance === utter) {
          this.activeUtterance = null;
        }
        if (token !== this.sessionToken || this.pausedManually) return;
        this.speakChunk(index + 1, token);
      };

      utter.onerror = (ev) => {
        if (this.activeUtterance === utter) {
          this.activeUtterance = null;
        }
        if (token !== this.sessionToken || this.pausedManually) return;
        // Skip interrupted/canceled events silently; stop on fatal synthesis failure
        if (ev?.error === 'canceled' || ev?.error === 'interrupted') return;
        this.stop();
      };

      this.activeUtterance = utter;
      window.speechSynthesis.speak(utter);
    } catch {
      this.stop();
    }
  }
}

export const readAloudController = new ReadAloudController();
