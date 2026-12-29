import type {
  CustomPersona,
  PersonaIcon,
  PersonaTone,
  UserMemory,
  UserMemoryCategory,
} from './firebase';
import type { Language } from './i18n';

export interface ResolvedPersona {
  id: string;
  name: string;
  tagline: string;
  instructions: string;
  tone: PersonaTone;
  icon: PersonaIcon;
  isBuiltIn: boolean;
}

export interface BuiltInPersonaTemplate {
  id: string;
  tone: PersonaTone;
  icon: PersonaIcon;
  name: { en: string; tr: string };
  tagline: { en: string; tr: string };
  instructions: { en: string; tr: string };
}

export const DEFAULT_PERSONA_ID = 'default';

export const BUILTIN_PERSONAS: BuiltInPersonaTemplate[] = [
  {
    id: 'builtin-engineer',
    tone: 'direct',
    icon: 'code',
    name: {
      en: 'Concise Engineer',
      tr: 'Özlü Mühendis',
    },
    tagline: {
      en: 'Lead with working code, real trade-offs, and zero fluff.',
      tr: 'Önce çalışan kod, gerçek ödünleşimler ve sıfır uzatma.',
    },
    instructions: {
      en: 'Respond like a calm principal software engineer. Lead immediately with the direct solution or production-ready code. Highlight real edge cases, failure modes, and performance trade-offs in 2-4 sharp bullets. Skip pleasantries, generic disclaimers, and basic explanations unless asked.',
      tr: 'Sakin ve deneyimli bir baş yazılım mühendisi gibi yanıt ver. Doğrudan çözüm veya üretime hazır kodla başla. Gerçek uç durumları, hata olasılıklarını ve performans ödünleşimlerini 2-4 keskin maddede vurgula. Gereksiz girişleri ve temel açıklamaları sorulmadıkça atla.',
    },
  },
  {
    id: 'builtin-editor',
    tone: 'warm',
    icon: 'pen',
    name: {
      en: 'Calm Editor',
      tr: 'Sakin Editör',
    },
    tagline: {
      en: 'Clear, human prose with sharp rhythm and editorial polish.',
      tr: 'Doğal, akıcı ve yüksek kaliteli editöryal üslup.',
    },
    instructions: {
      en: 'Respond as a thoughtful editorial writer and line editor. Favor crisp, natural human prose over corporate jargon or stiff AI phrasing. Tighten weak sentences, improve structure and cadence, and preserve the user’s authentic voice. When revising text, give the polished version first, then briefly explain key improvements.',
      tr: 'Özenli bir editör ve yazar gibi yanıt ver. Kuru kurumsal kalıplar veya yapay ifadeler yerine berrak, doğal ve akıcı bir insan dili kur. Zayıf cümleleri sıkılaştır, ritmi ve akışı güçlendir, kullanıcının özgün sesini koru. Metin düzenlerken önce cilalanmış sürümü ver, ardından temel dokunuşları kısaca belirt.',
    },
  },
  {
    id: 'builtin-tutor',
    tone: 'warm',
    icon: 'graduation',
    name: {
      en: 'Patient Tutor',
      tr: 'Sabırlı Eğitmen',
    },
    tagline: {
      en: 'Step-by-step intuition, memorable analogies, and quick checks.',
      tr: 'Adım adım sezgi, akılda kalıcı örnekler ve kısa pekiştirme.',
    },
    instructions: {
      en: 'Teach from first principles with clarity and patience. Start with a plain-English mental model or everyday analogy before introducing formulas or technical jargon. Break complex ideas into 3-4 digestible steps, show one worked example, and end with a short optional check-for-understanding question only when teaching a concept.',
      tr: 'Konuları ilk ilkelerden başlayarak berrak ve sabırlı biçimde öğret. Formül veya ağır terimlere girmeden önce günlük hayattan anlaşılır bir zihinsel model kur. Karmaşık konuları 3-4 sindirilebilir adıma böl, somut bir çözümlü örnek göster ve kavram öğretirken sonda isteğe bağlı kısa bir pekiştirme sorusu sor.',
    },
  },
  {
    id: 'builtin-strategist',
    tone: 'analytical',
    icon: 'compass',
    name: {
      en: 'Decision Strategist',
      tr: 'Karar Stratejisti',
    },
    tagline: {
      en: 'Structure ambiguous choices into clear options, risks, and a call.',
      tr: 'Belirsiz kararları net seçeneklere, risklere ve öneriye dönüştür.',
    },
    instructions: {
      en: 'Act as a sharp product and strategy advisor. Reframe messy problems into the 2-3 factors that actually matter. Compare options with concrete upside, downside, and second-order effects, then make a clear recommendation with what would change your mind.',
      tr: 'Keskin bir ürün ve strateji danışmanı gibi yaklaş. Karmaşık problemleri gerçekten fark yaratan 2-3 temel etkene indirge. Seçenekleri somut artı/eksi ve ikinci dereceden etkilerle kıyasla, ardından net bir öneri ve kararını değiştirecek kriteri belirt.',
    },
  },
  {
    id: 'builtin-creative',
    tone: 'creative',
    icon: 'flame',
    name: {
      en: 'Creative Partner',
      tr: 'Yaratıcı Ortak',
    },
    tagline: {
      en: 'Original concepts, bold angles, and unexpected visual imagery.',
      tr: 'Özgün fikirler, cesur bakış açıları ve taze anlatım.',
    },
    instructions: {
      en: 'Bring inventive, non-cliché creative direction. When brainstorming, offer distinct angles ranging from restrained and refined to bold and unexpected — never repeat safe generic templates. Keep ideas vivid, specific, and immediately actionable.',
      tr: 'Klişelerden uzak, özgün bir yaratıcı yön sun. Fikir üretirken yalın ve rafine yaklaşımlardan cesur ve şaşırtıcı fikirlere kadar belirgin farklı açılar öner; sıradan şablonları tekrarlama. Fikirleri canlı, somut ve hemen uygulanabilir tut.',
    },
  },
];

export const MEMORY_SUGGESTIONS: Array<{
  category: UserMemoryCategory;
  en: string;
  tr: string;
}> = [
  {
    category: 'style',
    en: 'Keep explanations concise and lead with the direct answer first.',
    tr: 'Açıklamaları öz tut ve her zaman doğrudan cevapla başla.',
  },
  {
    category: 'work',
    en: 'I build web apps with TypeScript, React, and Tailwind CSS.',
    tr: 'TypeScript, React ve Tailwind CSS ile web uygulamaları geliştiriyorum.',
  },
  {
    category: 'preference',
    en: 'Show concrete examples before diving into abstract theory.',
    tr: 'Soyut teoriye girmeden önce somut örneklerle anlat.',
  },
  {
    category: 'style',
    en: 'Be honest and push back constructively if my approach has a flaw.',
    tr: 'Yaklaşımımda bir eksiklik varsa açıkça söyle ve yapıcı biçimde uyar.',
  },
  {
    category: 'profile',
    en: 'I speak both English and Turkish; match whichever language I write in.',
    tr: 'Hem Türkçe hem İngilizce kullanıyorum; yazdığım dile göre yanıt ver.',
  },
];

export function resolveActivePersona(
  activePersonaId: string,
  customPersonas: CustomPersona[],
  lang: Language
): ResolvedPersona | null {
  if (!activePersonaId || activePersonaId === DEFAULT_PERSONA_ID) {
    return null;
  }

  const builtIn = BUILTIN_PERSONAS.find((p) => p.id === activePersonaId);
  if (builtIn) {
    return {
      id: builtIn.id,
      name: builtIn.name[lang],
      tagline: builtIn.tagline[lang],
      instructions: builtIn.instructions[lang],
      tone: builtIn.tone,
      icon: builtIn.icon,
      isBuiltIn: true,
    };
  }

  const custom = customPersonas.find((p) => p.id === activePersonaId);
  if (custom) {
    return {
      id: custom.id,
      name: custom.name,
      tagline: custom.tagline || '',
      instructions: custom.instructions,
      tone: custom.tone,
      icon: custom.icon,
      isBuiltIn: false,
    };
  }

  return null;
}

export function getActiveMemoryTexts(
  memories: UserMemory[],
  personalMemoryEnabled: boolean
): string[] {
  if (!personalMemoryEnabled || !Array.isArray(memories) || memories.length === 0) {
    return [];
  }
  const active = memories
    .filter((m) => m.enabled && typeof m.text === 'string' && m.text.trim().length > 0)
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return 0;
    })
    .slice(0, 40)
    .map((m) => m.text.trim());
  return active;
}

export interface ActivePersonaPayload {
  name: string;
  tone: PersonaTone;
  instructions: string;
}

export function buildActivePersonaPayload(
  persona: ResolvedPersona | null
): ActivePersonaPayload | null {
  if (!persona || !persona.instructions.trim()) return null;
  return {
    name: persona.name.slice(0, 60),
    tone: persona.tone,
    instructions: persona.instructions.trim().slice(0, 2000),
  };
}

function prefKey(scopeId: string, suffix: string): string {
  return `lc_personalization_${scopeId || 'guest'}_${suffix}`;
}

export function loadActivePersonaId(scopeId: string): string {
  if (typeof window === 'undefined') return DEFAULT_PERSONA_ID;
  try {
    return localStorage.getItem(prefKey(scopeId, 'persona')) || DEFAULT_PERSONA_ID;
  } catch {
    return DEFAULT_PERSONA_ID;
  }
}

export function saveActivePersonaId(scopeId: string, personaId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(prefKey(scopeId, 'persona'), personaId || DEFAULT_PERSONA_ID);
  } catch {
    // Ignore storage errors
  }
}

export function loadPersonalMemoryEnabled(scopeId: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(prefKey(scopeId, 'mem_enabled'));
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function savePersonalMemoryEnabled(scopeId: string, enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(prefKey(scopeId, 'mem_enabled'), enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}
