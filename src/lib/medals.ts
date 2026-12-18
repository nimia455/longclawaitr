export type MedalId =
  | 'founding_member'
  | 'pioneer'
  | 'deep_thinker'
  | 'code_architect'
  | 'visual_artisan'
  | 'bug_hunter'
  | 'top_contributor'
  | 'voice_voyager'
  | 'verified_insider'
  | 'claw_elite';

export interface MedalDefinition {
  id: MedalId;
  code: string;
  tier: 'bronze' | 'silver' | 'gold' | 'obsidian';
  name: { en: string; tr: string };
  description: { en: string; tr: string };
  accentClass: string;
}

export const MEDAL_CATALOG: MedalDefinition[] = [
  {
    id: 'founding_member',
    code: '01',
    tier: 'gold',
    name: { en: 'Founding Member', tr: 'Kurucu Üye' },
    description: {
      en: 'Early account present from the initial Longclaw era.',
      tr: 'Longclaw’un ilk döneminden bu yana aktif olan hesap.',
    },
    accentClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'pioneer',
    code: '02',
    tier: 'silver',
    name: { en: 'Pioneer', tr: 'Öncü' },
    description: {
      en: 'First-wave explorer who tested emerging workspace workflows.',
      tr: 'Yeni çalışma alanı özelliklerini ilk deneyen öncü kullanıcı.',
    },
    accentClass: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'deep_thinker',
    code: '03',
    tier: 'silver',
    name: { en: 'Deep Thinker', tr: 'Derin Düşünür' },
    description: {
      en: 'Recognized for sustained long-form reasoning and research sessions.',
      tr: 'Uzun soluklu analiz ve derin düşünme oturumlarıyla öne çıktı.',
    },
    accentClass: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'code_architect',
    code: '04',
    tier: 'gold',
    name: { en: 'Code Architect', tr: 'Kod Mimarı' },
    description: {
      en: 'Built standout software and engineering projects inside Longclaw.',
      tr: 'Longclaw içinde öne çıkan yazılım ve mühendislik projeleri üretti.',
    },
    accentClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'visual_artisan',
    code: '05',
    tier: 'silver',
    name: { en: 'Visual Artisan', tr: 'Görsel Zanaatkâr' },
    description: {
      en: 'Demonstrated strong creative direction in visual generation.',
      tr: 'Görsel üretimde yüksek yaratıcı yönlendirme sergiledi.',
    },
    accentClass: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'bug_hunter',
    code: '06',
    tier: 'bronze',
    name: { en: 'Bug Hunter', tr: 'Hata Avcısı' },
    description: {
      en: 'Helped identify and report critical edge cases or platform bugs.',
      tr: 'Kritik sistem hatalarının ve kenar durumların tespitine katkı sağladı.',
    },
    accentClass: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'top_contributor',
    code: '07',
    tier: 'gold',
    name: { en: 'Top Contributor', tr: 'Baş Katkıcı' },
    description: {
      en: 'Provided consistently valuable product ideas and feedback.',
      tr: 'Sürekli değerli ürün fikirleri ve geri bildirimler paylaştı.',
    },
    accentClass: 'text-teal-600 dark:text-teal-400',
  },
  {
    id: 'voice_voyager',
    code: '08',
    tier: 'bronze',
    name: { en: 'Voice Voyager', tr: 'Ses Kaşifi' },
    description: {
      en: 'Active user of Longclaw Voice Companion and live audio workflows.',
      tr: 'Sesli Eşlikçi ve canlı ses akışlarının aktif kullanıcısı.',
    },
    accentClass: 'text-violet-600 dark:text-violet-400',
  },
  {
    id: 'verified_insider',
    code: '09',
    tier: 'silver',
    name: { en: 'Verified Insider', tr: 'Doğrulanmış İçeriden' },
    description: {
      en: 'Trusted participant granted early access to preview releases.',
      tr: 'Önizleme sürümlerine erken erişim verilen güvenilir katılımcı.',
    },
    accentClass: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'claw_elite',
    code: '10',
    tier: 'obsidian',
    name: { en: 'Claw Elite', tr: 'Claw Elit' },
    description: {
      en: 'Highest honor bestowed manually by Longclaw administrators.',
      tr: 'Longclaw yöneticileri tarafından verilen en yüksek onur madalyası.',
    },
    accentClass: 'text-amber-500 dark:text-amber-300',
  },
];

export const VALID_MEDAL_IDS = new Set<MedalId>(MEDAL_CATALOG.map((m) => m.id));

export function sanitizeMedalsList(raw: unknown): MedalId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<MedalId>();
  const out: MedalId[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && VALID_MEDAL_IDS.has(item as MedalId) && !seen.has(item as MedalId)) {
      seen.add(item as MedalId);
      out.push(item as MedalId);
      if (out.length >= 10) break;
    }
  }
  return out;
}

export function getMedalById(id: string): MedalDefinition | undefined {
  return MEDAL_CATALOG.find((m) => m.id === id);
}

export type CustomMedalIconId =
  | 'star'
  | 'trophy'
  | 'medal'
  | 'crown'
  | 'gem'
  | 'rocket'
  | 'zap'
  | 'heart'
  | 'shield'
  | 'flame'
  | 'sparkles'
  | 'code'
  | 'cpu'
  | 'compass'
  | 'globe'
  | 'music'
  | 'palette'
  | 'feather'
  | 'book'
  | 'coffee'
  | 'ghost'
  | 'anchor'
  | 'sun'
  | 'moon';

export type CustomMedalColorId =
  | 'amber'
  | 'sky'
  | 'indigo'
  | 'emerald'
  | 'rose'
  | 'orange'
  | 'teal'
  | 'violet'
  | 'crimson'
  | 'ink';

export interface CustomMedal {
  id: string;
  name: string;
  description: string;
  icon: CustomMedalIconId;
  color: CustomMedalColorId;
  awardedAt: number;
}

export const MAX_CUSTOM_MEDALS = 20;

export const CUSTOM_MEDAL_ICONS: ReadonlyArray<{
  id: CustomMedalIconId;
  label: { en: string; tr: string };
}> = [
  { id: 'star', label: { en: 'Star', tr: 'Yıldız' } },
  { id: 'trophy', label: { en: 'Trophy', tr: 'Kupa' } },
  { id: 'medal', label: { en: 'Medal', tr: 'Madalya' } },
  { id: 'crown', label: { en: 'Crown', tr: 'Taç' } },
  { id: 'gem', label: { en: 'Gem', tr: 'Mücevher' } },
  { id: 'rocket', label: { en: 'Rocket', tr: 'Roket' } },
  { id: 'zap', label: { en: 'Bolt', tr: 'Şimşek' } },
  { id: 'heart', label: { en: 'Heart', tr: 'Kalp' } },
  { id: 'shield', label: { en: 'Shield', tr: 'Kalkan' } },
  { id: 'flame', label: { en: 'Flame', tr: 'Alev' } },
  { id: 'sparkles', label: { en: 'Sparkles', tr: 'Parıltı' } },
  { id: 'code', label: { en: 'Code', tr: 'Kod' } },
  { id: 'cpu', label: { en: 'Chip', tr: 'İşlemci' } },
  { id: 'compass', label: { en: 'Compass', tr: 'Pusula' } },
  { id: 'globe', label: { en: 'Globe', tr: 'Küre' } },
  { id: 'music', label: { en: 'Music', tr: 'Müzik' } },
  { id: 'palette', label: { en: 'Art', tr: 'Sanat' } },
  { id: 'feather', label: { en: 'Quill', tr: 'Tüy Kalem' } },
  { id: 'book', label: { en: 'Book', tr: 'Kitap' } },
  { id: 'coffee', label: { en: 'Coffee', tr: 'Kahve' } },
  { id: 'ghost', label: { en: 'Ghost', tr: 'Hayalet' } },
  { id: 'anchor', label: { en: 'Anchor', tr: 'Çapa' } },
  { id: 'sun', label: { en: 'Sun', tr: 'Güneş' } },
  { id: 'moon', label: { en: 'Moon', tr: 'Ay' } },
];

export const CUSTOM_MEDAL_COLORS: ReadonlyArray<{
  id: CustomMedalColorId;
  label: { en: string; tr: string };
  accentClass: string;
  swatchClass: string;
}> = [
  { id: 'amber', label: { en: 'Amber', tr: 'Kehribar' }, accentClass: 'text-amber-600 dark:text-amber-400', swatchClass: 'bg-amber-500' },
  { id: 'sky', label: { en: 'Sky', tr: 'Gök Mavisi' }, accentClass: 'text-sky-600 dark:text-sky-400', swatchClass: 'bg-sky-500' },
  { id: 'indigo', label: { en: 'Indigo', tr: 'Çivit' }, accentClass: 'text-indigo-600 dark:text-indigo-400', swatchClass: 'bg-indigo-500' },
  { id: 'emerald', label: { en: 'Emerald', tr: 'Zümrüt' }, accentClass: 'text-emerald-600 dark:text-emerald-400', swatchClass: 'bg-emerald-500' },
  { id: 'rose', label: { en: 'Rose', tr: 'Gül' }, accentClass: 'text-rose-600 dark:text-rose-400', swatchClass: 'bg-rose-500' },
  { id: 'orange', label: { en: 'Copper', tr: 'Bakır' }, accentClass: 'text-orange-600 dark:text-orange-400', swatchClass: 'bg-orange-500' },
  { id: 'teal', label: { en: 'Teal', tr: 'Deniz Yeşili' }, accentClass: 'text-teal-600 dark:text-teal-400', swatchClass: 'bg-teal-500' },
  { id: 'violet', label: { en: 'Violet', tr: 'Menekşe' }, accentClass: 'text-violet-600 dark:text-violet-400', swatchClass: 'bg-violet-500' },
  { id: 'crimson', label: { en: 'Crimson', tr: 'Kızıl' }, accentClass: 'text-red-600 dark:text-red-400', swatchClass: 'bg-red-600' },
  { id: 'ink', label: { en: 'Obsidian', tr: 'Obsidyen' }, accentClass: 'text-[var(--tx)]', swatchClass: 'bg-[var(--tx)]' },
];

export const VALID_CUSTOM_MEDAL_ICONS = new Set<CustomMedalIconId>(
  CUSTOM_MEDAL_ICONS.map((i) => i.id)
);

export const VALID_CUSTOM_MEDAL_COLORS = new Set<CustomMedalColorId>(
  CUSTOM_MEDAL_COLORS.map((c) => c.id)
);

export function getCustomMedalAccentClass(color: string): string {
  return (
    CUSTOM_MEDAL_COLORS.find((c) => c.id === color)?.accentClass ||
    'text-[var(--tx)]'
  );
}

export function sanitizeCustomMedalsList(raw: unknown): CustomMedal[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomMedal[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawId = typeof rec.id === 'string' ? rec.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 48) : '';
    if (!rawId || !name || seen.has(rawId)) continue;
    const description =
      typeof rec.description === 'string' ? rec.description.trim().slice(0, 160) : '';
    const icon: CustomMedalIconId =
      typeof rec.icon === 'string' && VALID_CUSTOM_MEDAL_ICONS.has(rec.icon as CustomMedalIconId)
        ? (rec.icon as CustomMedalIconId)
        : 'star';
    const color: CustomMedalColorId =
      typeof rec.color === 'string' && VALID_CUSTOM_MEDAL_COLORS.has(rec.color as CustomMedalColorId)
        ? (rec.color as CustomMedalColorId)
        : 'amber';
    const awardedAt =
      typeof rec.awardedAt === 'number' && Number.isFinite(rec.awardedAt) && rec.awardedAt >= 0
        ? Math.round(rec.awardedAt)
        : Date.now();
    seen.add(rawId);
    out.push({ id: rawId, name, description, icon, color, awardedAt });
    if (out.length >= MAX_CUSTOM_MEDALS) break;
  }
  return out;
}

export function createCustomMedalDraft(input: {
  name: string;
  description?: string;
  icon: CustomMedalIconId;
  color: CustomMedalColorId;
}): CustomMedal {
  const safeName = input.name.trim().slice(0, 48);
  const safeDesc = (input.description || '').trim().slice(0, 160);
  const safeIcon: CustomMedalIconId = VALID_CUSTOM_MEDAL_ICONS.has(input.icon)
    ? input.icon
    : 'star';
  const safeColor: CustomMedalColorId = VALID_CUSTOM_MEDAL_COLORS.has(input.color)
    ? input.color
    : 'amber';
  const rand = Math.random().toString(36).slice(2, 8);
  return {
    id: `cm_${Date.now()}_${rand}`,
    name: safeName,
    description: safeDesc,
    icon: safeIcon,
    color: safeColor,
    awardedAt: Date.now(),
  };
}
