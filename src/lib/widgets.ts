import type { Language } from './i18n';

export type WidgetType =
  | 'calendar'
  | 'chess'
  | 'pomodoro'
  | 'calculator'
  | 'todo'
  | 'converter'
  | 'worldclock'
  | 'notes'
  | 'sketch'
  | 'tictactoe'
  | 'game2048'
  | 'memory'
  | 'flashcards'
  | 'palette'
  | 'maps';

export type WidgetCategory = 'productivity' | 'tools' | 'games';

export interface WidgetCalendarEvent {
  date: string; // YYYY-MM-DD
  title: string;
  time?: string;
}

export interface WidgetTodoItem {
  text: string;
  done?: boolean;
}

export interface WidgetFlashcard {
  front: string;
  back: string;
}

export interface InlineWidgetSpec {
  id: string;
  type: WidgetType;
  title?: string;
  events?: WidgetCalendarEvent[];
  items?: WidgetTodoItem[];
  cards?: WidgetFlashcard[];
  colors?: string[];
  noteText?: string;
  minutes?: number;
  cities?: string[];
  mapQuery?: string;
  mapOrigin?: string;
  mapDestination?: string;
  mapTravelMode?: 'DRIVING' | 'WALKING' | 'BICYCLING' | 'TRANSIT';
}

export interface WidgetCatalogEntry {
  type: WidgetType;
  category: WidgetCategory;
  label: { en: string; tr: string };
  shortDesc: { en: string; tr: string };
}

export const VALID_WIDGET_TYPES = new Set<WidgetType>([
  'calendar',
  'chess',
  'pomodoro',
  'calculator',
  'todo',
  'converter',
  'worldclock',
  'notes',
  'sketch',
  'tictactoe',
  'game2048',
  'memory',
  'flashcards',
  'palette',
  'maps',
]);

export const WIDGET_CATALOG: WidgetCatalogEntry[] = [
  {
    type: 'calendar',
    category: 'productivity',
    label: { en: 'Calendar', tr: 'Takvim' },
    shortDesc: { en: 'Monthly view & events', tr: 'Aylık görünüm ve etkinlikler' },
  },
  {
    type: 'chess',
    category: 'games',
    label: { en: 'Chess', tr: 'Satranç' },
    shortDesc: { en: 'Play vs Bot or 2P', tr: 'Bot veya 2 Kişilik' },
  },
  {
    type: 'pomodoro',
    category: 'productivity',
    label: { en: 'Timer & Pomodoro', tr: 'Pomodoro ve Sayaç' },
    shortDesc: { en: 'Focus timer & stopwatch', tr: 'Odak sayacı ve kronometre' },
  },
  {
    type: 'todo',
    category: 'productivity',
    label: { en: 'Tasks', tr: 'Görev Listesi' },
    shortDesc: { en: 'Interactive checklist', tr: 'Etkileşimli kontrol listesi' },
  },
  {
    type: 'notes',
    category: 'productivity',
    label: { en: 'Scratchpad', tr: 'Not Defteri' },
    shortDesc: { en: 'Quick notes & word count', tr: 'Hızlı notlar ve kelime sayacı' },
  },
  {
    type: 'flashcards',
    category: 'productivity',
    label: { en: 'Flashcards', tr: 'Çalışma Kartları' },
    shortDesc: { en: 'Flip & study deck', tr: 'Çevir ve ezberle kartları' },
  },
  {
    type: 'maps',
    category: 'tools',
    label: { en: 'Google Maps', tr: 'Google Haritalar' },
    shortDesc: { en: 'Live places & directions', tr: 'Canlı yerler ve yol tarifi' },
  },
  {
    type: 'calculator',
    category: 'tools',
    label: { en: 'Calculator', tr: 'Hesap Makinesi' },
    shortDesc: { en: 'Scientific math & history', tr: 'Bilimsel hesap ve geçmiş' },
  },
  {
    type: 'converter',
    category: 'tools',
    label: { en: 'Unit Converter', tr: 'Birim Dönüştürücü' },
    shortDesc: { en: 'Length, weight, temp, data', tr: 'Uzunluk, ağırlık, sıcaklık, veri' },
  },
  {
    type: 'worldclock',
    category: 'tools',
    label: { en: 'World Clock', tr: 'Dünya Saatleri' },
    shortDesc: { en: 'Live global time zones', tr: 'Canlı saat dilimleri' },
  },
  {
    type: 'sketch',
    category: 'tools',
    label: { en: 'Whiteboard', tr: 'Çizim Tahtası' },
    shortDesc: { en: 'Freehand canvas & PNG', tr: 'Serbest çizim ve PNG indir' },
  },
  {
    type: 'palette',
    category: 'tools',
    label: { en: 'Color Palette', tr: 'Renk Paleti' },
    shortDesc: { en: 'Harmonies & WCAG contrast', tr: 'Uyumlu renkler ve kontrast' },
  },
  {
    type: 'game2048',
    category: 'games',
    label: { en: '2048', tr: '2048' },
    shortDesc: { en: 'Sliding tile puzzle', tr: 'Sayı birleştirme bulmacası' },
  },
  {
    type: 'tictactoe',
    category: 'games',
    label: { en: 'Tic-Tac-Toe', tr: 'XOX Oyunu' },
    shortDesc: { en: 'Unbeatable AI or 2P', tr: 'Yapay zekâya karşı veya 2P' },
  },
  {
    type: 'memory',
    category: 'games',
    label: { en: 'Memory Match', tr: 'Hafıza Oyunu' },
    shortDesc: { en: '4x4 symbol pairs', tr: '4x4 sembol eşleştirme' },
  },
];

export function getWidgetCatalogEntry(type: WidgetType): WidgetCatalogEntry {
  return WIDGET_CATALOG.find((w) => w.type === type) || WIDGET_CATALOG[0];
}

export function getWidgetCategoryLabel(category: WidgetCategory, lang: Language): string {
  if (lang === 'tr') {
    if (category === 'productivity') return 'Üretkenlik';
    if (category === 'tools') return 'Araçlar';
    return 'Oyunlar';
  }
  if (category === 'productivity') return 'Productivity';
  if (category === 'tools') return 'Tools';
  return 'Games';
}

function normalizeWidgetType(raw: unknown): WidgetType | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const aliases: Record<string, WidgetType> = {
    calendar: 'calendar',
    takvim: 'calendar',
    chess: 'chess',
    satranc: 'chess',
    satranç: 'chess',
    pomodoro: 'pomodoro',
    timer: 'pomodoro',
    stopwatch: 'pomodoro',
    sayac: 'pomodoro',
    sayaç: 'pomodoro',
    kronometre: 'pomodoro',
    calculator: 'calculator',
    calc: 'calculator',
    hesapmakinesi: 'calculator',
    todo: 'todo',
    tasks: 'todo',
    checklist: 'todo',
    gorev: 'todo',
    görev: 'todo',
    converter: 'converter',
    unitconverter: 'converter',
    birim: 'converter',
    worldclock: 'worldclock',
    clock: 'worldclock',
    saat: 'worldclock',
    notes: 'notes',
    notepad: 'notes',
    scratchpad: 'notes',
    not: 'notes',
    sketch: 'sketch',
    draw: 'sketch',
    whiteboard: 'sketch',
    canvas: 'sketch',
    cizim: 'sketch',
    çizim: 'sketch',
    tictactoe: 'tictactoe',
    xox: 'tictactoe',
    game2048: 'game2048',
    '2048': 'game2048',
    memory: 'memory',
    memorymatch: 'memory',
    hafiza: 'memory',
    hafıza: 'memory',
    flashcards: 'flashcards',
    flashcard: 'flashcards',
    cards: 'flashcards',
    kartlar: 'flashcards',
    palette: 'palette',
    colorpalette: 'palette',
    colors: 'palette',
    renk: 'palette',
    maps: 'maps',
    map: 'maps',
    googlemaps: 'maps',
    harita: 'maps',
    haritalar: 'maps',
    googleharitalar: 'maps',
    directions: 'maps',
    route: 'maps',
    yoltarifi: 'maps',
    places: 'maps',
  };
  const resolved = aliases[cleaned];
  return resolved && VALID_WIDGET_TYPES.has(resolved) ? resolved : null;
}

const COMPLETE_WIDGET_BLOCK_RE = /```longclaw-widget\s*([\s\S]*?)```/gi;
const INCOMPLETE_WIDGET_BLOCK_RE = /```longclaw-widget[\s\S]*$/i;

export function extractWidgetBlocks(markdown: string): InlineWidgetSpec[] {
  if (!markdown || !markdown.includes('longclaw-widget')) return [];
  const specs: InlineWidgetSpec[] = [];
  const seenTypes = new Set<string>();
  let idx = 0;

  for (const match of markdown.matchAll(COMPLETE_WIDGET_BLOCK_RE)) {
    const rawJson = (match[1] || '').trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson);
      const type = normalizeWidgetType(parsed?.type);
      if (!type) continue;
      // Avoid duplicate identical widget types in one message unless explicitly distinct
      const dedupeKey = `${type}:${String(parsed?.title || '')}`;
      if (seenTypes.has(dedupeKey)) continue;
      seenTypes.add(dedupeKey);

      const spec: InlineWidgetSpec = {
        id: `ai-widget-${idx++}-${type}`,
        type,
      };

      if (typeof parsed.title === 'string' && parsed.title.trim()) {
        spec.title = parsed.title.trim().slice(0, 80);
      }
      if (Array.isArray(parsed.events)) {
        spec.events = parsed.events
          .filter((e: any) => e && typeof e.date === 'string' && typeof e.title === 'string')
          .slice(0, 20)
          .map((e: any) => ({
            date: String(e.date).trim().slice(0, 10),
            title: String(e.title).trim().slice(0, 80),
            ...(typeof e.time === 'string' && e.time.trim()
              ? { time: String(e.time).trim().slice(0, 16) }
              : {}),
          }));
      }
      if (Array.isArray(parsed.items)) {
        spec.items = parsed.items
          .map((it: any) => {
            if (typeof it === 'string' && it.trim()) {
              return { text: it.trim().slice(0, 140), done: false };
            }
            if (it && typeof it.text === 'string' && it.text.trim()) {
              return { text: it.text.trim().slice(0, 140), done: Boolean(it.done) };
            }
            return null;
          })
          .filter((x: WidgetTodoItem | null): x is WidgetTodoItem => Boolean(x))
          .slice(0, 25);
      }
      if (Array.isArray(parsed.cards)) {
        spec.cards = parsed.cards
          .filter(
            (c: any) =>
              c &&
              typeof c.front === 'string' &&
              c.front.trim() &&
              typeof c.back === 'string' &&
              c.back.trim()
          )
          .slice(0, 24)
          .map((c: any) => ({
            front: String(c.front).trim().slice(0, 180),
            back: String(c.back).trim().slice(0, 260),
          }));
      }
      if (Array.isArray(parsed.colors)) {
        const validHex = parsed.colors
          .filter((c: any) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.trim()))
          .map((c: string) => c.trim().toUpperCase())
          .slice(0, 6);
        if (validHex.length >= 2) spec.colors = validHex;
      }
      if (typeof parsed.noteText === 'string' && parsed.noteText.trim()) {
        spec.noteText = parsed.noteText.trim().slice(0, 4000);
      }
      if (typeof parsed.minutes === 'number' && Number.isFinite(parsed.minutes)) {
        spec.minutes = Math.min(180, Math.max(1, Math.round(parsed.minutes)));
      }
      if (Array.isArray(parsed.cities)) {
        spec.cities = parsed.cities
          .filter((c: any) => typeof c === 'string' && c.trim())
          .map((c: string) => c.trim())
          .slice(0, 8);
      }
      if (typeof parsed.query === 'string' && parsed.query.trim()) {
        spec.mapQuery = parsed.query.trim().slice(0, 200);
      }
      if (typeof parsed.origin === 'string' && parsed.origin.trim()) {
        spec.mapOrigin = parsed.origin.trim().slice(0, 200);
      }
      if (typeof parsed.destination === 'string' && parsed.destination.trim()) {
        spec.mapDestination = parsed.destination.trim().slice(0, 200);
      }
      if (typeof parsed.travelMode === 'string') {
        const tm = parsed.travelMode.trim().toUpperCase();
        if (tm === 'DRIVING' || tm === 'WALKING' || tm === 'BICYCLING' || tm === 'TRANSIT') {
          spec.mapTravelMode = tm;
        }
      }

      specs.push(spec);
      if (specs.length >= 3) break;
    } catch {
      // Ignore malformed JSON blocks safely
    }
  }

  return specs;
}

export function stripWidgetBlocks(markdown: string, isStreaming = false): string {
  if (!markdown || !markdown.includes('longclaw-widget')) return markdown;
  let cleaned = markdown.replace(COMPLETE_WIDGET_BLOCK_RE, '');
  if (isStreaming) {
    cleaned = cleaned.replace(INCOMPLETE_WIDGET_BLOCK_RE, '');
  }
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}
