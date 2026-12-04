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
    accentClass: 'text-cyan-600 dark:text-cyan-400',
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
    accentClass: 'text-slate-700 dark:text-slate-300',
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
    accentClass: 'text-[var(--tx)]',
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
