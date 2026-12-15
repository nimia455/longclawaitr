import { ChatSession } from './firebase';
import { Language } from './i18n';

export interface WrappedPersona {
  en: { title: string; subtitle: string };
  tr: { title: string; subtitle: string };
}

export interface LongclawWrappedStats {
  hasPersonalData: boolean;
  totalChats: number;
  totalMessages: number;
  userMessages: number;
  assistantMessages: number;
  totalWords: number;
  activeDays: number;
  firstChatDateMs: number | null;
  favoriteModelId: string | null;
  favoriteModelName: string;
  longestChat: { title: string; messageCount: number } | null;
  codeBlocksCount: number;
  webSourcesCount: number;
  deepResearchCount: number;
  imagesGeneratedCount: number;
  persona: WrappedPersona;
}

const MODEL_DISPLAY_NAMES: Record<string, string> = {
  'longclaw-shina': 'Longclaw Shina',
  'longclaw-clana': 'Longclaw Clana',
  'longclaw-ultracode-1.1': 'LongClaw UltraCode 1.1',
  'longclaw-ultracode-1': 'LongClaw UltraCode 1',
  'longclaw-clawing-1.3-ultra': 'Clawing 1.3 Ultra',
  'longclaw-clawing-1.3-pro': 'Clawing 1.3 Pro',
  'longclaw-clawing-1.3-low': 'Clawing 1.3 Low',
  'longclaw-clawing-1.2-ultra': 'Clawing 1.2 Ultra',
  'longclaw-clawing-1.2-pro': 'Clawing 1.2 Pro',
  'longclaw-clawing-1.1-ultra': 'Clawing 1.1 Ultra',
  'longclaw-clawing-1.1-pro': 'Clawing 1.1 Pro',
  'longclaw-clawing-1.1-low': 'Clawing 1.1 Low',
  'longclaw-clawing-1.1': 'Clawing 1.1',
  'longclaw-clawing-1-pro': 'Clawing 1.0 Pro',
  'longclaw-clawing-1': 'Clawing 1.0',
};

function resolveTimestampMs(ts: unknown): number | null {
  if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) return ts;
  if (ts && typeof ts === 'object') {
    const anyTs = ts as { toMillis?: () => number; seconds?: number };
    if (typeof anyTs.toMillis === 'function') {
      const ms = anyTs.toMillis();
      return Number.isFinite(ms) && ms > 0 ? ms : null;
    }
    if (typeof anyTs.seconds === 'number' && Number.isFinite(anyTs.seconds)) {
      return anyTs.seconds * 1000;
    }
  }
  return null;
}

export function formatWrappedModelName(modelId: string | null | undefined): string {
  if (!modelId) return 'Longclaw Clana';
  return MODEL_DISPLAY_NAMES[modelId] || modelId.replace(/^longclaw-/i, 'Longclaw ').replace(/-/g, ' ');
}

export function computeLongclawWrapped(chats: ChatSession[]): LongclawWrappedStats {
  const safeChats = Array.isArray(chats) ? chats : [];
  let totalMessages = 0;
  let userMessages = 0;
  let assistantMessages = 0;
  let totalWords = 0;
  let codeBlocksCount = 0;
  let webSourcesCount = 0;
  let deepResearchCount = 0;
  let imagesGeneratedCount = 0;
  let lateNightMessages = 0;
  let firstChatDateMs: number | null = null;
  let longestChat: { title: string; messageCount: number } | null = null;

  const modelCounts = new Map<string, number>();
  const dayKeys = new Set<string>();

  for (const chat of safeChats) {
    const msgs = Array.isArray(chat.messages) ? chat.messages : [];
    const chatCreated = resolveTimestampMs(chat.createdAt);
    if (chatCreated) {
      if (firstChatDateMs === null || chatCreated < firstChatDateMs) {
        firstChatDateMs = chatCreated;
      }
      dayKeys.add(new Date(chatCreated).toISOString().slice(0, 10));
    }

    if (msgs.length > 0) {
      const cleanTitle = (chat.title || '').trim() || 'Untitled Conversation';
      if (!longestChat || msgs.length > longestChat.messageCount) {
        longestChat = { title: cleanTitle, messageCount: msgs.length };
      }
    }

    for (const msg of msgs) {
      totalMessages += 1;
      if (msg.role === 'user') {
        userMessages += 1;
      } else {
        assistantMessages += 1;
      }

      const content = typeof msg.content === 'string' ? msg.content : '';
      if (content) {
        const words = content.trim().split(/\s+/).filter(Boolean).length;
        totalWords += words;
        const fences = content.match(/```/g);
        if (fences && fences.length >= 2) {
          codeBlocksCount += Math.floor(fences.length / 2);
        }
      }

      if (msg.modelId) {
        modelCounts.set(msg.modelId, (modelCounts.get(msg.modelId) || 0) + 1);
      }
      if (Array.isArray(msg.sources)) {
        webSourcesCount += msg.sources.length;
      }
      if (msg.deepResearch) {
        deepResearchCount += 1;
      }
      if (msg.generatedImage) {
        imagesGeneratedCount += 1;
      }

      const msgMs = resolveTimestampMs(msg.createdAt);
      if (msgMs) {
        if (firstChatDateMs === null || msgMs < firstChatDateMs) {
          firstChatDateMs = msgMs;
        }
        const d = new Date(msgMs);
        dayKeys.add(d.toISOString().slice(0, 10));
        const hour = d.getHours();
        if (hour >= 22 || hour < 5) {
          lateNightMessages += 1;
        }
      }
    }
  }

  let favoriteModelId: string | null = null;
  let topCount = 0;
  for (const [id, count] of modelCounts.entries()) {
    if (count > topCount) {
      topCount = count;
      favoriteModelId = id;
    }
  }

  // Derive honest archetype strictly from real session patterns
  let persona: WrappedPersona = {
    en: {
      title: 'The Era Pioneer',
      subtitle: 'You explored Longclaw across ideas, questions, and everyday breakthroughs.',
    },
    tr: {
      title: 'Dönemin Öncüsü',
      subtitle: 'Longclaw ile fikirler, sorular ve günlük üretimler arasında iz bıraktın.',
    },
  };

  if (codeBlocksCount >= 4 || (favoriteModelId && favoriteModelId.includes('ultracode'))) {
    persona = {
      en: {
        title: 'The Code Architect',
        subtitle: 'You turned prompts into working software, clean refactors, and live previews.',
      },
      tr: {
        title: 'Kod Mimarı',
        subtitle: 'Fikirlerini çalışan kodlara, temiz mimarilere ve canlı önizlemelere dönüştürdün.',
      },
    };
  } else if (deepResearchCount >= 1 || webSourcesCount >= 12) {
    persona = {
      en: {
        title: 'The Deep Explorer',
        subtitle: 'You chased verified facts, live web sources, and rigorous answers.',
      },
      tr: {
        title: 'Derin Kâşif',
        subtitle: 'Doğrulanmış verilerin, canlı kaynakların ve net cevapların peşinden gittin.',
      },
    };
  } else if (totalMessages > 0 && lateNightMessages / totalMessages >= 0.4) {
    persona = {
      en: {
        title: 'The Midnight Thinker',
        subtitle: 'Your sharpest questions and quietest breakthroughs arrived after dark.',
      },
      tr: {
        title: 'Gece Düşünürü',
        subtitle: 'En keskin soruların ve en üretken anların gece sessizliğinde geldi.',
      },
    };
  } else if (favoriteModelId === 'longclaw-shina') {
    persona = {
      en: {
        title: 'The Creative Voice',
        subtitle: 'You favored speed, originality, and expressive writing with Shina.',
      },
      tr: {
        title: 'Yaratıcı Kalem',
        subtitle: 'Shina ile hızı, özgünlüğü ve akıcı ifadeyi ön planda tuttun.',
      },
    };
  } else if (totalWords >= 2500) {
    persona = {
      en: {
        title: 'The Deep Conversationalist',
        subtitle: 'You went beyond quick answers into long-form thinking and structured synthesis.',
      },
      tr: {
        title: 'Derin Düşünce Ortağı',
        subtitle: 'Hızlı cevapların ötesine geçip uzun soluklu analizler ve sentezler ürettin.',
      },
    };
  }

  return {
    hasPersonalData: safeChats.length > 0 && totalMessages > 0,
    totalChats: safeChats.length,
    totalMessages,
    userMessages,
    assistantMessages,
    totalWords,
    activeDays: Math.max(dayKeys.size, safeChats.length > 0 ? 1 : 0),
    firstChatDateMs,
    favoriteModelId,
    favoriteModelName: formatWrappedModelName(favoriteModelId),
    longestChat,
    codeBlocksCount,
    webSourcesCount,
    deepResearchCount,
    imagesGeneratedCount,
    persona,
  };
}

export function buildWrappedKeepsakeText(
  stats: LongclawWrappedStats,
  lang: Language,
  displayName?: string | null
): string {
  const numLocale = lang === 'tr' ? 'tr-TR' : 'en-US';
  const fmt = (n: number) => n.toLocaleString(numLocale);

  if (lang === 'tr') {
    if (stats.hasPersonalData) {
      const header = displayName
        ? `LONGCLAW WRAPPED · ${displayName}`
        : 'LONGCLAW WRAPPED · Kişisel Özet';
      return [
        header,
        'Bir Devrin Sonu (v1.0 — v1.4)',
        '─────────────────────────────',
        `• Sohbetler: ${fmt(stats.totalChats)}`,
        `• Toplam Mesaj: ${fmt(stats.totalMessages)}`,
        `• Birlikte Yazılan Kelime: ${fmt(stats.totalWords)}`,
        `• En Çok Kullanılan Model: ${stats.favoriteModelName}`,
        `• Arketip: ${stats.persona.tr.title}`,
        '─────────────────────────────',
        'İsim değişiyor. Birlikte inşa ettiklerimiz kalıyor.',
      ].join('\n');
    }
    return [
      'LONGCLAW WRAPPED · Dönem Özeti (v1.0 — v1.4)',
      '─────────────────────────────',
      '• 5 Ana Sürüm (1.0 → 1.4)',
      '• Shina, Clana, UltraCode 1.1 & Clawing 1.3 Ultra',
      '• 15 Yerleşik Canlı Araç · 11 Bağlayıcı · Deep Research',
      '─────────────────────────────',
      'İsim değişiyor. Birlikte inşa ettiklerimiz kalıyor.',
    ].join('\n');
  }

  if (stats.hasPersonalData) {
    const header = displayName
      ? `LONGCLAW WRAPPED · ${displayName}`
      : 'LONGCLAW WRAPPED · Personal Keepsake';
    return [
      header,
      'End of an Era (v1.0 — v1.4)',
      '─────────────────────────────',
      `• Conversations: ${fmt(stats.totalChats)}`,
      `• Messages Exchanged: ${fmt(stats.totalMessages)}`,
      `• Words Explored: ${fmt(stats.totalWords)}`,
      `• Signature Model: ${stats.favoriteModelName}`,
      `• Archetype: ${stats.persona.en.title}`,
      '─────────────────────────────',
      'The name changes. What we built stays.',
    ].join('\n');
  }

  return [
    'LONGCLAW WRAPPED · Era Edition (v1.0 — v1.4)',
    '─────────────────────────────',
    '• 5 Major Versions (1.0 → 1.4)',
    '• Shina, Clana, UltraCode 1.1 & Clawing 1.3 Ultra',
    '• 15 Built-In Live Widgets · 11 Connectors · Deep Research',
    '─────────────────────────────',
    'The name changes. What we built stays.',
  ].join('\n');
}
