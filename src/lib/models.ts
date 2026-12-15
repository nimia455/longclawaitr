export type ChatModelId =
  | 'longclaw-auto'
  | 'longclaw-shina'
  | 'longclaw-clana'
  | 'longclaw-ultracode-1.1'
  | 'longclaw-ultracode-1'
  | 'longclaw-clawing-1.3-ultra'
  | 'longclaw-clawing-1.3-pro'
  | 'longclaw-clawing-1.3-low'
  | 'longclaw-clawing-1.2-ultra'
  | 'longclaw-clawing-1.2-pro'
  | 'longclaw-clawing-1.1-ultra'
  | 'longclaw-clawing-1.1-pro'
  | 'longclaw-clawing-1-pro'
  | 'longclaw-clawing-1.1-low'
  | 'longclaw-clawing-1.1';

export type ChatDepth = 'fast' | 'mid' | 'deep' | 'vision';

export function isUltraCodeModel(id: ChatModelId | string | null | undefined): boolean {
  return id === 'longclaw-ultracode-1.1' || id === 'longclaw-ultracode-1';
}

export interface ChatModelOption {
  id: ChatModelId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  inFamily: boolean;
  hidden?: boolean;
}

export const DEFAULT_CHAT_MODEL: ChatModelId = 'longclaw-auto';

export const CHAT_MODELS: ChatModelOption[] = [
  {
    id: 'longclaw-auto',
    name: 'Longclaw Otomatik',
    shortName: 'Otomatik',
    tagline: 'Akıllı Seçim',
    description:
      'İsteğini okuyup yaratıcı ve hızlı görevlere Shina, derin akıl yürütmeye Clana, kodlamaya UltraCode 1.1 ile yanıt verir.',
    inFamily: true,
  },
  {
    id: 'longclaw-shina',
    name: 'Longclaw Shina',
    shortName: 'Shina',
    tagline: 'Hızlı Yaratıcılık',
    description:
      'Anında akan, enerjik ve yaratıcı yeni nesil model: metin yazarlığı, fikir fırtınası, hikâye, tasarım dili ve hızlı üretim.',
    inFamily: true,
  },
  {
    id: 'longclaw-clana',
    name: 'Longclaw Clana',
    shortName: 'Clana',
    tagline: 'Derin Akıl Yürütme',
    description:
      'Sakin, yöntemli ve berrak yeni nesil muhakeme modeli: karmaşık analiz, mantık doğrulaması, strateji ve temiz yapı.',
    inFamily: true,
  },
  {
    id: 'longclaw-ultracode-1.1',
    name: 'LongClaw UltraCode 1.1',
    shortName: 'UltraCode 1.1',
    tagline: 'Yeni Nesil Kod',
    description:
      'UltraCode 1’in yeni nesil sürümü: daha keskin sistem mimarisi, sıfır regresyon yama hassasiyeti ve özel VisionDepth.',
    inFamily: true,
  },
  {
    id: 'longclaw-clawing-1.3-ultra',
    name: 'Longclaw Clawing 1.3 Ultra',
    shortName: 'Clawing 1.3 Ultra',
    tagline: '1.3 Zirve Akıl',
    description:
      'Clawing 1.2’ye kıyasla devasa sıçrama: XHIGH derin muhakeme, ilk ilkelerden analiz, sıfır hata odaklı araştırma ve karar mimarisi.',
    inFamily: true,
  },
  {
    id: 'longclaw-clawing-1.3-pro',
    name: 'Longclaw Clawing 1.3 Pro',
    shortName: 'Clawing 1.3 Pro',
    tagline: '1.3 Pro',
    description:
      '1.2 Ultra’yı bile geride bırakan dengeli Pro sürümü: yüksek doğruluk, temiz yazım ve güvenilir günlük akış.',
    inFamily: false,
  },
  {
    id: 'longclaw-clawing-1.3-low',
    name: 'Longclaw Clawing 1.3 Low',
    shortName: 'Clawing 1.3 Low',
    tagline: '1.3 Anlık Hız',
    description:
      'Bekletmeden akan hafif ve hızlı sürüm: kısa sorular, özetler, çeviriler ve hızlı iş akışları.',
    inFamily: false,
  },
  {
    id: 'longclaw-ultracode-1',
    name: 'LongClaw UltraCode 1',
    shortName: 'UltraCode 1',
    tagline: 'Saf Kodlama',
    description:
      'İlk nesil UltraCode: yazılım mühendisliği, hata ayıklama, algoritma ve VisionDepth destekli üretim kodu.',
    inFamily: false,
  },
  {
    id: 'longclaw-clawing-1.2-ultra',
    name: 'Longclaw Clawing 1.2 Ultra',
    shortName: 'Clawing 1.2 Ultra',
    tagline: 'Önceki Ultra',
    description: 'Önceki nesil 1.2 Ultra: uzun metinler, teknik incelemeler ve çok adımlı kararlar.',
    inFamily: false,
  },
  {
    id: 'longclaw-clawing-1.2-pro',
    name: 'Longclaw Clawing 1.2 Pro',
    shortName: 'Clawing 1.2 Pro',
    tagline: 'Önceki Pro',
    description: 'Önceki nesil 1.2 Pro: kod, yazı ve günlük işlerde hız ile doğruluğu dengede tutan sürüm.',
    inFamily: false,
  },
  {
    id: 'longclaw-clawing-1.1-ultra',
    name: 'Longclaw Clawing 1.1 Ultra',
    shortName: 'Clawing 1.1 Ultra',
    tagline: '1.1 Ultra',
    description: 'Mimari tasarım, uzun araştırma notları ve aşamalı akıl yürütme için sakin ve titiz model.',
    inFamily: false,
  },
  {
    id: 'longclaw-clawing-1.1-pro',
    name: 'Longclaw Clawing 1.1 Pro',
    shortName: 'Clawing 1.1 Pro',
    tagline: '1.1 Pro',
    description: 'Clawing 1.1 tabanlı Pro sürümü; düzenli kod çıktısı ve uzun konuşmalarda tutarlı takip.',
    inFamily: false,
  },
  {
    id: 'longclaw-clawing-1-pro',
    name: 'Longclaw Clawing 1 Pro',
    shortName: 'Clawing 1 Pro',
    tagline: 'Klasik Pro',
    description: 'İlk nesil Pro sürümü; alıştığı tonda devam etmek isteyenler için.',
    inFamily: false,
  },
  {
    id: 'longclaw-clawing-1.1-low',
    name: 'Longclaw Clawing 1.1 Low',
    shortName: 'Clawing 1.1 Low',
    tagline: '1.1 Hızlı',
    description: 'Önceki nesil hızlı yanıt modeli; kısa sorular ve hızlı taslak düzeltmeleri için.',
    inFamily: false,
  },
  {
    id: 'longclaw-clawing-1.1',
    name: 'Longclaw Clawing 1.1',
    shortName: 'Clawing 1.1',
    tagline: 'Standart',
    description: 'Doğal Türkçe, sade anlatım ve rahat günlük sohbetler için standart sürüm.',
    inFamily: false,
  },
];

export const FAMILY_MODELS: ChatModelOption[] = CHAT_MODELS.filter((m) => m.inFamily && !m.hidden);
export const OTHER_MODELS: ChatModelOption[] = CHAT_MODELS.filter((m) => !m.inFamily && !m.hidden);

// Guest accounts are strictly limited to 1.0-generation models (never 1.1, 1.2, 1.3, or Auto).
export const GUEST_ALLOWED_MODEL_IDS: readonly ChatModelId[] = [
  'longclaw-clawing-1-pro',
  'longclaw-ultracode-1',
];

export const DEFAULT_GUEST_MODEL: ChatModelId = 'longclaw-clawing-1-pro';

export const GUEST_MODELS: ChatModelOption[] = GUEST_ALLOWED_MODEL_IDS.map(
  (id) => CHAT_MODELS.find((m) => m.id === id)!
).filter(Boolean);

export function isGuestAllowedModel(value: unknown): value is ChatModelId {
  return typeof value === 'string' && (GUEST_ALLOWED_MODEL_IDS as readonly string[]).includes(value);
}

export function clampModelForGuest(value: unknown): ChatModelId {
  if (value === 'longclaw-ultracode-1' || value === 'longclaw-ultracode-1.1') {
    return 'longclaw-ultracode-1';
  }
  return DEFAULT_GUEST_MODEL;
}

export function isValidChatModel(value: unknown): value is ChatModelId {
  return typeof value === 'string' && CHAT_MODELS.some((m) => m.id === value);
}

export function getChatModelOption(id: ChatModelId): ChatModelOption {
  return (
    CHAT_MODELS.find((m) => m.id === id) ||
    CHAT_MODELS.find((m) => m.id === DEFAULT_CHAT_MODEL) ||
    CHAT_MODELS[0]
  );
}
