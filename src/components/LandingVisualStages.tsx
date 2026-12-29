import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  Calendar,
  Check,
  Network,
  Play,
} from 'lucide-react';
import type { Language } from '../lib/i18n';
import heroAlpineLight from '../assets/images/hero_peak_massive_light_1795892666318.jpg';
import heroAlpineDark from '../assets/images/hero_peak_massive_dark_1795892667014.jpg';
import {
  EDITORIAL_EASE,
  EDITORIAL_VIEWPORT,
  LIQUID_EASE,
  LIQUID_MORPH,
  LIQUID_SCROLL_SPRING,
  LIQUID_SPRING,
  useIsCoarsePointer,
} from '../lib/motion';

/**
 * HeroContourAtmosphere
 * Full-bleed pure monochrome alpine backdrop with razor-sharp pure white (#FFFFFF)
 * and pure black (#000000) legibility scrims + architectural subtle grid lines.
 */
export function HeroContourAtmosphere({
  theme,
  scrollTargetRef,
}: {
  theme: 'light' | 'dark';
  scrollTargetRef: React.RefObject<HTMLElement | null>;
}) {
  const prefersReducedMotion = useReducedMotion();
  const isCoarsePointer = useIsCoarsePointer();
  const disableParallax = Boolean(prefersReducedMotion) || isCoarsePointer;
  const { scrollYProgress } = useScroll({
    target: scrollTargetRef,
    offset: ['start start', 'end start'],
  });

  const rawBackY = useTransform(scrollYProgress, [0, 1], disableParallax ? [0, 0] : [0, 44]);
  const backY = useSpring(rawBackY, LIQUID_SCROLL_SPRING);
  const [imgFailed, setImgFailed] = useState(false);

  const isDark = theme === 'dark';

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none bg-[var(--bg)]"
      aria-hidden="true"
    >
      {/* Monumental Pure Grayscale Mountain Layer */}
      {!imgFailed && (
        <motion.div
          style={{ y: backY }}
          className="absolute -inset-y-12 inset-x-0 will-change-transform grayscale contrast-[1.08]"
        >
          <img
            src={heroAlpineLight}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 w-full h-full object-cover object-center scale-[1.04] transition-opacity duration-700 ${
              isDark ? 'opacity-0' : 'opacity-[0.68]'
            }`}
          />
          <img
            src={heroAlpineDark}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 w-full h-full object-cover object-center scale-[1.04] transition-opacity duration-700 ${
              isDark ? 'opacity-[0.48]' : 'opacity-0'
            }`}
          />
        </motion.div>
      )}

      {/* Pure White Scrim (Light Mode) — Soft localized halo behind headline, vivid peaks around flanks */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          isDark ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          background:
            'radial-gradient(48% 36% at 50% 24%, rgba(255, 255, 255, 0.84) 0%, rgba(255, 255, 255, 0.45) 55%, rgba(255, 255, 255, 0) 100%), linear-gradient(180deg, rgba(255, 255, 255, 0.56) 0%, rgba(255, 255, 255, 0.14) 32%, rgba(255, 255, 255, 0.1) 62%, rgba(255, 255, 255, 0.92) 92%, rgba(255, 255, 255, 1) 100%)',
        }}
      />

      {/* Pure Black Scrim (Dark Mode) */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          isDark ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(54% 42% at 50% 24%, rgba(0, 0, 0, 0.78) 0%, rgba(0, 0, 0, 0.48) 56%, rgba(0, 0, 0, 0.18) 100%), linear-gradient(180deg, rgba(0, 0, 0, 0.68) 0%, rgba(0, 0, 0, 0.34) 44%, rgba(0, 0, 0, 0.84) 86%, rgba(0, 0, 0, 1) 100%)',
        }}
      />

      {/* Seamless Bottom Fade into Pure #FFFFFF / #000000 Canvas */}
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[var(--bg)] via-[var(--bg)]/80 to-transparent" />
    </div>
  );
}

type StudioTabId = 'agent' | 'approve' | 'visuals' | 'craft';

/**
 * MonochromeCapabilitiesShowcase
 * Human-crafted, calm editorial showcase in pure black & white.
 * Asymmetric 5/7 split: quiet interactive index on the left, single tactile canvas on the right.
 */
export function MonochromeCapabilitiesShowcase({
  lang,
  onTryLongclaw,
}: {
  lang: Language;
  onTryLongclaw: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<StudioTabId>('agent');
  const isTr = lang === 'tr';

  // Tab 1: Quiet Agent interactive morning briefing items
  const [checkedAlerts, setCheckedAlerts] = useState<Record<string, boolean>>({});
  const toggleAlert = (id: string) =>
    setCheckedAlerts((prev) => ({ ...prev, [id]: !prev[id] }));

  // Tab 2: One-Tap Approve tactile slip (editable + reversible)
  const [eventTitle, setEventTitle] = useState(
    isTr ? 'Tasarım değerlendirmesi' : 'Design walkthrough'
  );
  const [eventSlot, setEventSlot] = useState<'10:00' | '14:00' | '16:30'>('14:00');
  const [eventSaved, setEventSaved] = useState(false);

  // Tab 3: Live Chart + Expandable Mind Map
  const [visualMode, setVisualMode] = useState<'chart' | 'mindmap'>('chart');
  const [focusedBarIdx, setFocusedBarIdx] = useState<number>(4);
  const [expandedBranches, setExpandedBranches] = useState<Record<string, boolean>>({
    b1: true,
    b2: true,
  });

  // Tab 4: Live Code & Tactile Controls
  const [previewRadius, setPreviewRadius] = useState<'soft' | 'pill'>('soft');
  const [previewDensity, setPreviewDensity] = useState<'calm' | 'compact'>('calm');

  const chapters: Array<{
    id: StudioTabId;
    title: string;
    lead: string;
    meta: string;
  }> = isTr
    ? [
        {
          id: 'agent',
          title: 'Sakin, proaktif ajan',
          lead: 'Sabah sen açmadan Gmail, Takvim, Görevler ve GitHub’a göz atar; gerçekten dikkatini gerektiren bir şey olduğunda sana kısaca haber verir.',
          meta: 'Gmail · Takvim · Görevler · GitHub',
        },
        {
          id: 'approve',
          title: 'Tek dokunuşla onay',
          lead: 'Sekmeler arasında kopyala-yapıştır yapmak yerine toplantı, görev veya GitHub issue taslağını hazırlar ve tek bir onayını bekler.',
          meta: 'Onaylamadan hiçbir değişiklik yapmaz',
        },
        {
          id: 'visuals',
          title: 'Canlı grafik ve zihin haritaları',
          lead: 'Dağınık notları veya ham sayıları doğrudan sohbetin içinde dokunabileceğin grafiklere ve açılır zihin haritalarına dönüştürür.',
          meta: 'SVG grafik · Sıralanabilir tablo · Harita',
        },
        {
          id: 'craft',
          title: 'Anında önizleme ve mobil his',
          lead: 'Küçük bir arayüzü sohbetin yanında canlı çalıştırır; telefonda ise tek elle rahat kullanılan yumuşak alt panellerle devam eder.',
          meta: 'UltraCode 1.1 · Yerel mobil paneller',
        },
      ]
    : [
        {
          id: 'agent',
          title: 'A quiet agent that watches for you',
          lead: 'Glances through Gmail, Calendar, Tasks, and GitHub before you open them—and only taps your shoulder when something actually matters.',
          meta: 'Gmail · Calendar · Tasks · GitHub',
        },
        {
          id: 'approve',
          title: 'Drafted once, approved in one tap',
          lead: 'Instead of copying details across three tabs, Longclaw writes the invite, task, or GitHub issue and waits quietly for your nod.',
          meta: 'Nothing changes until you tap approve',
        },
        {
          id: 'visuals',
          title: 'Charts and mind maps you can touch',
          lead: 'Turn rough numbers or scattered notes into clean visuals you can inspect, fold open, and export right inside the thread.',
          meta: 'Interactive charts · Tables · Mind maps',
        },
        {
          id: 'craft',
          title: 'Live preview beside your words',
          lead: 'Sketch a small tool with UltraCode and tweak it in place—then pick up seamlessly on mobile with thumb-first sheets.',
          meta: 'UltraCode 1.1 · Mobile bottom sheets',
        },
      ];

  const morningItems = isTr
    ? [
        {
          id: 'mail',
          source: 'Gmail',
          time: '08:42',
          note: 'Selin, lansman metninin son halini onayladı — yanıt beklenmiyor.',
        },
        {
          id: 'cal',
          source: 'Takvim',
          time: '14:00',
          note: 'Ürün toplantısı ile müşteri görüşmesi 15 dk çakışıyor.',
        },
        {
          id: 'gh',
          source: 'GitHub',
          time: '09:10',
          note: 'PR #418’de mobil klavye testi takıldı — log özeti hazır.',
        },
      ]
    : [
        {
          id: 'mail',
          source: 'Gmail',
          time: '08:42',
          note: 'Maya signed off on the launch notes — no reply needed.',
        },
        {
          id: 'cal',
          source: 'Calendar',
          time: '14:00',
          note: 'Design walkthrough overlaps 15 min with the partner call.',
        },
        {
          id: 'gh',
          source: 'GitHub',
          time: '09:10',
          note: 'PR #418 failed one mobile viewport test — short trace ready.',
        },
      ];

  const chartDays = isTr
    ? [
        { day: 'Pzt', hours: 3.4, note: 'Araştırma & plan' },
        { day: 'Sal', hours: 5.1, note: 'Tasarım taslakları' },
        { day: 'Çar', hours: 4.2, note: 'Kod incelemesi' },
        { day: 'Per', hours: 6.4, note: 'Derin odak günü' },
        { day: 'Cum', hours: 5.8, note: 'Yayın hazırlığı' },
        { day: 'Cmt', hours: 2.6, note: 'Hafif temizlik' },
      ]
    : [
        { day: 'Mon', hours: 3.4, note: 'Planning & notes' },
        { day: 'Tue', hours: 5.1, note: 'Interface drafts' },
        { day: 'Wed', hours: 4.2, note: 'Code review' },
        { day: 'Thu', hours: 6.4, note: 'Deep focus day' },
        { day: 'Fri', hours: 5.8, note: 'Release polish' },
        { day: 'Sat', hours: 2.6, note: 'Light tidy-up' },
      ];

  const activeBar = chartDays[focusedBarIdx] || chartDays[0];

  const mindBranches = isTr
    ? [
        {
          id: 'b1',
          label: 'Sabah akışı',
          leaves: ['Öncelikli e-postalar', 'Takvim çakışmaları', 'Bugünün görevleri'],
        },
        {
          id: 'b2',
          label: 'Üretim alanı',
          leaves: ['Canlı kod önizleme', 'Sohbet içi grafikler', 'Sessiz hafıza'],
        },
      ]
    : [
        {
          id: 'b1',
          label: 'Morning rhythm',
          leaves: ['Priority inbox digest', 'Calendar conflicts', 'Tasks due today'],
        },
        {
          id: 'b2',
          label: 'Making & writing',
          leaves: ['Live code preview', 'In-chat visuals', 'Quiet memory + Undo'],
        },
      ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
      {/* Left Column: Soft Unboxed Editorial Index */}
      <div
        role="tablist"
        aria-label={isTr ? 'Günlük araçlar' : 'Everyday tools'}
        className="lg:col-span-5 divide-y divide-[var(--bd)] border-t border-b border-[var(--bd)]"
      >
        {chapters.map((chapter, idx) => {
          const isActive = activeTab === chapter.id;
          return (
            <div key={chapter.id} className="py-1">
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(chapter.id)}
                className="w-full py-4 text-left flex items-baseline gap-4 group cursor-pointer focus-visible:outline-none"
              >
                <span
                  className={`text-xs tabular-nums transition-colors shrink-0 ${
                    isActive ? 'text-[var(--tx)] font-medium' : 'text-[var(--mut)]/70'
                  }`}
                >
                  0{idx + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <h3
                    className={`font-display text-lg sm:text-[1.25rem] tracking-[-0.015em] transition-colors leading-snug ${
                      isActive
                        ? 'text-[var(--tx)] font-medium'
                        : 'text-[var(--mut)] group-hover:text-[var(--tx)] font-normal'
                    }`}
                  >
                    {chapter.title}
                  </h3>

                  <AnimatePresence initial={false}>
                    {isActive && (
                      <motion.div
                        initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
                        className="overflow-hidden"
                      >
                        <p className="mt-2.5 text-[14.5px] text-[var(--mut)] leading-[1.7] pr-2">
                          {chapter.lead}
                        </p>
                        <p className="mt-3 text-xs text-[var(--mut)]/80">
                          {chapter.meta}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </button>
            </div>
          );
        })}

        <div className="pt-5 pb-2">
          <button
            type="button"
            onClick={onTryLongclaw}
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--tx)] hover:opacity-70 transition-opacity cursor-pointer"
          >
            <span>{isTr ? 'Çalışma alanında kendin dene' : 'Try it yourself in workspace'}</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>

      {/* Right Column: Single Spacious Soft Surface (Zero Nested Boxes) */}
      <div className="lg:col-span-7">
        <div className="rounded-[24px] bg-[var(--surf)] p-6 sm:p-9 min-h-[380px] flex flex-col justify-between transition-colors">
          <AnimatePresence mode="wait">
            {activeTab === 'agent' && (
              <motion.div
                key="tactile-agent"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.26, ease: EDITORIAL_EASE }}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <p className="text-xs text-[var(--mut)]">
                    {isTr ? 'Sabah özeti · 09:15' : 'Morning note · 09:15'}
                  </p>
                  <p className="font-display text-xl sm:text-2xl font-normal text-[var(--tx)] leading-snug">
                    {isTr
                      ? 'Günaydın. Saat 10’dan önce göz atman gereken üç kısa not var.'
                      : 'Good morning. Three quiet things worth a look before 10:00.'}
                  </p>
                </div>

                <div className="divide-y divide-[var(--bd)] border-y border-[var(--bd)]">
                  {morningItems.map((item) => {
                    const done = Boolean(checkedAlerts[item.id]);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleAlert(item.id)}
                        className="w-full py-4 text-left flex items-start gap-3.5 group cursor-pointer"
                      >
                        <span
                          className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                            done
                              ? 'bg-[var(--tx)] border-[var(--tx)] text-[var(--bg)]'
                              : 'border-[var(--tx)]/35 group-hover:border-[var(--tx)]'
                          }`}
                        >
                          {done && <Check className="w-3 h-3" />}
                        </span>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-xs text-[var(--mut)]">
                            <span className="font-medium text-[var(--tx)]/80">{item.source}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{item.time}</span>
                          </div>
                          <p
                            className={`text-[14.5px] leading-relaxed transition-all ${
                              done
                                ? 'line-through text-[var(--mut)]/65'
                                : 'text-[var(--tx)]'
                            }`}
                          >
                            {item.note}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <p className="text-xs text-[var(--mut)]">
                  {isTr
                    ? 'Bir satıra dokunarak tamamlandı olarak işaretleyebilirsin.'
                    : 'Tap any note above to check it off.'}
                </p>
              </motion.div>
            )}

            {activeTab === 'approve' && (
              <motion.div
                key="tactile-approve"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.26, ease: EDITORIAL_EASE }}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <p className="text-xs text-[var(--mut)]">
                    {isTr ? 'Hazır taslak · Google Takvim' : 'Ready to confirm · Google Calendar'}
                  </p>
                  <p className="font-display text-xl sm:text-2xl font-normal text-[var(--tx)] leading-snug">
                    {isTr
                      ? 'Detayları istersen düzenle, sonra tek dokunuşla takvimine ekle.'
                      : 'Tweak the title or time if you like, then add it in one tap.'}
                  </p>
                </div>

                <div className="space-y-4 py-4 border-y border-[var(--bd)]">
                  <label className="block space-y-1.5">
                    <span className="text-xs text-[var(--mut)]">
                      {isTr ? 'Etkinlik adı' : 'Event title'}
                    </span>
                    <input
                      type="text"
                      value={eventTitle}
                      onChange={(e) => {
                        setEventTitle(e.target.value);
                        if (eventSaved) setEventSaved(false);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] focus:border-[var(--tx)] focus:outline-none text-sm text-[var(--tx)] transition-colors"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <span className="text-xs text-[var(--mut)]">
                      {isTr ? 'Yarın için uygun saatler' : 'Open slots tomorrow'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {(['10:00', '14:00', '16:30'] as const).map((slot) => {
                        const selected = eventSlot === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => {
                              setEventSlot(slot);
                              if (eventSaved) setEventSaved(false);
                            }}
                            className={`px-4 py-1.5 rounded-full text-xs font-medium tabular-nums transition-all cursor-pointer ${
                              selected
                                ? 'bg-[var(--tx)] text-[var(--bg)]'
                                : 'bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--tx)] border border-[var(--bd)]'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <AnimatePresence mode="wait">
                    {eventSaved ? (
                      <motion.div
                        key="saved-state"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="flex flex-wrap items-center gap-3 text-sm text-[var(--tx)]"
                      >
                        <span className="inline-flex items-center gap-2 font-medium">
                          <Check className="w-4 h-4" />
                          <span>
                            {isTr
                              ? `Yarın ${eventSlot} için takvime eklendi`
                              : `Added for tomorrow at ${eventSlot}`}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setEventSaved(false)}
                          className="text-xs text-[var(--mut)] hover:text-[var(--tx)] underline underline-offset-4 cursor-pointer"
                        >
                          {isTr ? 'Geri al' : 'Undo'}
                        </button>
                      </motion.div>
                    ) : (
                      <motion.button
                        key="approve-btn"
                        type="button"
                        onClick={() => setEventSaved(true)}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--tx)] text-[var(--bg)] text-sm font-medium hover:opacity-88 active:scale-[0.98] transition-all cursor-pointer"
                      >
                        <Calendar className="w-4 h-4" />
                        <span>{isTr ? 'Onayla ve Takvime Ekle' : 'Approve & Add to Calendar'}</span>
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}

            {activeTab === 'visuals' && (
              <motion.div
                key="tactile-visuals"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.26, ease: EDITORIAL_EASE }}
                className="space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[var(--mut)]">
                      {visualMode === 'chart'
                        ? isTr
                          ? 'Haftalık odak saatleri'
                          : 'Weekly focus hours'
                        : isTr
                          ? 'Açılır zihin haritası'
                          : 'Expandable mind map'}
                    </p>
                    <p className="font-display text-xl font-normal text-[var(--tx)]">
                      {visualMode === 'chart'
                        ? `${activeBar.day} · ${activeBar.hours}h — ${activeBar.note}`
                        : isTr
                          ? 'Longclaw ile sakin bir gün'
                          : 'A calm day with Longclaw'}
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg)] border border-[var(--bd)]">
                    <button
                      type="button"
                      onClick={() => setVisualMode('chart')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        visualMode === 'chart'
                          ? 'bg-[var(--tx)] text-[var(--bg)]'
                          : 'text-[var(--mut)] hover:text-[var(--tx)]'
                      }`}
                    >
                      {isTr ? 'Grafik' : 'Chart'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisualMode('mindmap')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        visualMode === 'mindmap'
                          ? 'bg-[var(--tx)] text-[var(--bg)]'
                          : 'text-[var(--mut)] hover:text-[var(--tx)]'
                      }`}
                    >
                      {isTr ? 'Zihin Haritası' : 'Mind Map'}
                    </button>
                  </div>
                </div>

                {visualMode === 'chart' ? (
                  <div className="pt-4 pb-2 border-y border-[var(--bd)]">
                    <div className="h-[192px] flex items-end gap-3 sm:gap-4">
                      {chartDays.map((item, idx) => {
                        const pct = Math.round((item.hours / 7) * 100);
                        const active = idx === focusedBarIdx;
                        return (
                          <button
                            key={item.day}
                            type="button"
                            onMouseEnter={() => setFocusedBarIdx(idx)}
                            onClick={() => setFocusedBarIdx(idx)}
                            className="flex-1 h-full flex flex-col justify-end items-center gap-2 group cursor-pointer focus-visible:outline-none"
                          >
                            <span
                              className={`text-xs tabular-nums transition-opacity ${
                                active
                                  ? 'text-[var(--tx)] font-medium opacity-100'
                                  : 'text-[var(--mut)] opacity-60 group-hover:opacity-100'
                              }`}
                            >
                              {item.hours}
                            </span>
                            <motion.div
                              initial={false}
                              animate={{ height: `${pct}%` }}
                              transition={LIQUID_SPRING}
                              className={`w-full rounded-t-xl transition-colors ${
                                active
                                  ? 'bg-[var(--tx)]'
                                  : 'bg-[var(--tx)]/16 group-hover:bg-[var(--tx)]/32'
                              }`}
                            />
                            <span
                              className={`text-xs ${
                                active ? 'text-[var(--tx)] font-medium' : 'text-[var(--mut)]'
                              }`}
                            >
                              {item.day}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="py-4 border-y border-[var(--bd)] space-y-4">
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--tx)] text-[var(--bg)] text-xs font-medium">
                      <Network className="w-3.5 h-3.5" />
                      <span>Longclaw</span>
                    </div>
                    <div className="pl-5 border-l border-[var(--bd)] space-y-3.5">
                      {mindBranches.map((branch) => {
                        const open = Boolean(expandedBranches[branch.id]);
                        return (
                          <div key={branch.id} className="space-y-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedBranches((prev) => ({
                                  ...prev,
                                  [branch.id]: !prev[branch.id],
                                }))
                              }
                              className="inline-flex items-center gap-2 text-sm font-medium text-[var(--tx)] hover:opacity-75 cursor-pointer"
                            >
                              <span className="text-xs text-[var(--mut)]">{open ? '−' : '+'}</span>
                              <span>{branch.label}</span>
                            </button>
                            <AnimatePresence initial={false}>
                              {open && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                                  className="pl-5 flex flex-wrap gap-2 overflow-hidden"
                                >
                                  {branch.leaves.map((leaf) => (
                                    <span
                                      key={leaf}
                                      className="px-3 py-1 rounded-full bg-[var(--bg)] border border-[var(--bd)] text-xs text-[var(--tx)]/85"
                                    >
                                      {leaf}
                                    </span>
                                  ))}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <p className="text-xs text-[var(--mut)]">
                  {visualMode === 'chart'
                    ? isTr
                      ? 'Herhangi bir güne dokun veya üzerine gel.'
                      : 'Hover or tap any day to inspect its notes.'
                    : isTr
                      ? 'Dallara tıklayarak başlıkları açıp kapatabilirsin.'
                      : 'Click any branch to fold or expand its notes.'}
                </p>
              </motion.div>
            )}

            {activeTab === 'craft' && (
              <motion.div
                key="tactile-craft"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.26, ease: EDITORIAL_EASE }}
                className="space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[var(--mut)]">
                      {isTr ? 'Canlı önizleme · UltraCode 1.1' : 'Live preview · UltraCode 1.1'}
                    </p>
                    <p className="font-display text-xl font-normal text-[var(--tx)]">
                      {isTr
                        ? 'Ayarları değiştir, bileşenin anında tepki verdiğini gör.'
                        : 'Flip a setting and watch the preview respond live.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewRadius((r) => (r === 'soft' ? 'pill' : 'soft'))
                      }
                      className="px-3 py-1.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-xs font-medium text-[var(--tx)] hover:bg-[var(--tx)] hover:text-[var(--bg)] transition-colors cursor-pointer"
                    >
                      {previewRadius === 'soft'
                        ? isTr
                          ? 'Köşe: Yumuşak'
                          : 'Corners: Soft'
                        : isTr
                          ? 'Köşe: Yuvarlak'
                          : 'Corners: Pill'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDensity((d) => (d === 'calm' ? 'compact' : 'calm'))
                      }
                      className="px-3 py-1.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-xs font-medium text-[var(--tx)] hover:bg-[var(--tx)] hover:text-[var(--bg)] transition-colors cursor-pointer"
                    >
                      {previewDensity === 'calm'
                        ? isTr
                          ? 'Aralık: Ferah'
                          : 'Spacing: Calm'
                        : isTr
                          ? 'Aralık: Sıkı'
                          : 'Spacing: Tight'}
                    </button>
                  </div>
                </div>

                {/* Live Interactive Component + Clean Source Line */}
                <div className="py-5 border-y border-[var(--bd)] space-y-4">
                  <div
                    className={`bg-[var(--bg)] border border-[var(--bd)] transition-all duration-300 ${
                      previewRadius === 'pill' ? 'rounded-[28px]' : 'rounded-2xl'
                    } ${previewDensity === 'calm' ? 'p-5 space-y-3' : 'p-3.5 space-y-2'}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-[var(--tx)]">
                        {isTr ? 'Hızlı odak zamanlayıcısı' : 'Quick focus timer'}
                      </span>
                      <span className="text-xs tabular-nums text-[var(--mut)]">25:00</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-[var(--mut)]">
                        {isTr ? 'Dikkat dağıtan bildirimler sessizde' : 'Notifications quietly paused'}
                      </span>
                      <span
                        className={`px-3.5 py-1.5 bg-[var(--tx)] text-[var(--bg)] text-xs font-medium transition-all ${
                          previewRadius === 'pill' ? 'rounded-full' : 'rounded-lg'
                        }`}
                      >
                        {isTr ? 'Başlat' : 'Start'}
                      </span>
                    </div>
                  </div>

                  <p className="font-mono text-xs text-[var(--mut)] truncate">
                    {`<FocusCard radius="${previewRadius}" spacing="${previewDensity}" />`}
                  </p>
                </div>

                <p className="text-xs text-[var(--mut)]">
                  {isTr
                    ? 'Sohbette ürettiğin her HTML, React veya SVG çıktısı yan panelde böyle canlı açılır.'
                    : 'Every HTML, React, or SVG snippet you ask for opens live right beside your chat.'}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

type EffortTierId = 'quick' | 'balanced' | 'deep';

/**
 * ReasoningFlowShowcaseCard
 * Interactive Adaptive Effort & Reasoning Flow Diagram in pure monochrome.
 */
export function ReasoningFlowShowcaseCard({
  kicker,
  title,
  desc,
  lang,
}: {
  kicker: string;
  title: string;
  desc: string;
  lang: Language;
}) {
  const prefersReducedMotion = useReducedMotion();
  const cardRef = useRef<HTMLElement | null>(null);
  const isInView = useInView(cardRef, { amount: 0.15 });
  const [tier, setTier] = useState<EffortTierId>('balanced');
  const [userSelected, setUserSelected] = useState(false);

  const isTr = lang === 'tr';

  useEffect(() => {
    if (prefersReducedMotion || userSelected || !isInView) return;
    const order: EffortTierId[] = ['quick', 'balanced', 'deep'];
    const id = window.setInterval(() => {
      setTier((prev) => order[(order.indexOf(prev) + 1) % order.length]);
    }, 4600);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion, userSelected, isInView]);

  const tiers: Record<
    EffortTierId,
    {
      label: string;
      routeLabel: string;
      latency: string;
      activeNodes: number[];
      steps: Array<{ index: string; text: string; metric: string }>;
    }
  > = {
    quick: {
      label: isTr ? 'Hızlı' : 'Quick',
      routeLabel: 'Clawing 1.3 Low',
      latency: '0.4s',
      activeNodes: [0, 3],
      steps: isTr
        ? [
            { index: '01', text: 'Niyet ve dil anında çözümlendi', metric: 'Doğrudan' },
            { index: '02', text: 'Tek geçişte net yanıt üretildi', metric: '1 geçiş' },
          ]
        : [
            { index: '01', text: 'Intent & language parsed instantly', metric: 'Direct' },
            { index: '02', text: 'Clean single-pass response delivered', metric: '1 pass' },
          ],
    },
    balanced: {
      label: isTr ? 'Dengeli' : 'Balanced',
      routeLabel: 'Clawing 1.3 Pro',
      latency: '1.1s',
      activeNodes: [0, 1, 3],
      steps: isTr
        ? [
            { index: '01', text: 'Bağlam ve önceki mesajlar tarandı', metric: 'Bağlam' },
            { index: '02', text: 'Yapısal karşılaştırma ve kontrol', metric: '2 geçiş' },
            { index: '03', text: 'Ölçülü, sakin sentez hazırlandı', metric: 'Doğrulandı' },
          ]
        : [
            { index: '01', text: 'Conversation context & constraints mapped', metric: 'Context' },
            { index: '02', text: 'Structured trade-off comparison', metric: '2 passes' },
            { index: '03', text: 'Calm, structured synthesis ready', metric: 'Verified' },
          ],
    },
    deep: {
      label: isTr ? 'Derin' : 'Deep',
      routeLabel: 'Clawing 1.3 Ultra',
      latency: '2.6s',
      activeNodes: [0, 1, 2, 3],
      steps: isTr
        ? [
            { index: '01', text: 'Problem alt parçalara ayrıldı', metric: 'Ayrıştırma' },
            { index: '02', text: 'Alternatif hipotezler çapraz test edildi', metric: 'Çapraz kontrol' },
            { index: '03', text: 'Uç durumlar ve tutarlılık doğrulandı', metric: 'Doğrulandı' },
          ]
        : [
            { index: '01', text: 'Complex prompt decomposed into sub-proofs', metric: 'Decompose' },
            { index: '02', text: 'Competing hypotheses cross-checked', metric: 'Cross-check' },
            { index: '03', text: 'Edge cases verified before final output', metric: 'Verified' },
          ],
    },
  };

  const current = tiers[tier];
  const nodeMeta = isTr
    ? [
        { x: 64, y: 84, title: 'İstek' },
        { x: 186, y: 42, title: 'Bağlam' },
        { x: 308, y: 126, title: 'Doğrulama' },
        { x: 424, y: 84, title: 'Yanıt' },
      ]
    : [
        { x: 64, y: 84, title: 'Prompt' },
        { x: 186, y: 42, title: 'Context' },
        { x: 308, y: 126, title: 'Verify' },
        { x: 424, y: 84, title: 'Answer' },
      ];

  const activePaths =
    tier === 'quick'
      ? ['M 64 84 C 175 84, 315 84, 424 84']
      : tier === 'balanced'
        ? [
            'M 64 84 C 118 84, 134 42, 186 42',
            'M 186 42 C 266 42, 344 84, 424 84',
          ]
        : [
            'M 64 84 C 118 84, 134 42, 186 42',
            'M 186 42 C 246 42, 250 126, 308 126',
            'M 308 126 C 358 126, 372 84, 424 84',
          ];

  const fullMotionPath =
    tier === 'quick'
      ? 'M 64 84 C 175 84, 315 84, 424 84'
      : tier === 'balanced'
        ? 'M 64 84 C 118 84, 134 42, 186 42 C 266 42, 344 84, 424 84'
        : 'M 64 84 C 118 84, 134 42, 186 42 C 246 42, 250 126, 308 126 C 358 126, 372 84, 424 84';

  return (
    <motion.article
      ref={cardRef}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={EDITORIAL_VIEWPORT}
      transition={{ duration: 0.48, ease: EDITORIAL_EASE }}
      className="relative flex flex-col justify-between gap-7"
    >
      <div className="relative pb-6 border-b border-[var(--bd)] flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bd)] pb-2.5">
          <div
            role="tablist"
            aria-label={isTr ? 'Efor seviyesi' : 'Effort tier'}
            className="inline-flex items-center gap-4"
          >
            {(['quick', 'balanced', 'deep'] as EffortTierId[]).map((id) => {
              const active = tier === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setUserSelected(true);
                    setTier(id);
                  }}
                  className={`relative pb-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'text-[var(--tx)] font-semibold' : 'text-[var(--mut)] hover:text-[var(--tx)]'
                  }`}
                >
                  <span>{tiers[id].label}</span>
                  {active && (
                    <motion.span
                      layoutId="landing-reasoning-tier"
                      transition={LIQUID_MORPH}
                      className="absolute inset-x-0 -bottom-2.5 h-[1.5px] bg-[var(--tx)]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-[var(--mut)] tabular-nums font-medium">
            <span className="text-[var(--tx)] font-semibold">{current.routeLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{current.latency}</span>
          </div>
        </div>

        <div className="relative py-2 overflow-hidden">
          <svg
            viewBox="0 0 488 168"
            className="w-full h-[148px] sm:h-[172px]"
            role="img"
            aria-label={
              isTr ? 'Otomatik akıl yürütme yönlendirme şeması' : 'Adaptive effort routing diagram'
            }
          >
            <line x1="24" y1="84" x2="464" y2="84" stroke="var(--bd)" strokeDasharray="3 6" strokeWidth="1" />
            <line x1="186" y1="18" x2="186" y2="150" stroke="var(--bd)" strokeOpacity="0.55" strokeWidth="0.75" />
            <line x1="308" y1="18" x2="308" y2="150" stroke="var(--bd)" strokeOpacity="0.55" strokeWidth="0.75" />

            <path
              d="M 64 84 C 118 84, 134 42, 186 42 C 246 42, 250 126, 308 126 C 358 126, 372 84, 424 84"
              fill="none"
              stroke="var(--bd)"
              strokeWidth="1.25"
            />
            <path
              d="M 64 84 C 175 84, 315 84, 424 84"
              fill="none"
              stroke="var(--bd)"
              strokeWidth="1"
              strokeDasharray="4 6"
            />

            <AnimatePresence mode="wait">
              <motion.g
                key={tier}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: LIQUID_EASE }}
              >
                {activePaths.map((d, idx) => (
                  <motion.path
                    key={d}
                    d={d}
                    fill="none"
                    stroke="var(--tx)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{
                      duration: 0.52,
                      delay: idx * 0.12,
                      ease: EDITORIAL_EASE,
                    }}
                  />
                ))}

                {!prefersReducedMotion && (
                  <circle r="3.4" fill="var(--tx)" opacity="0.95">
                    <animateMotion
                      dur={tier === 'quick' ? '1.8s' : tier === 'balanced' ? '2.4s' : '3.0s'}
                      repeatCount="indefinite"
                      keyPoints="0;1"
                      keyTimes="0;1"
                      calcMode="spline"
                      keySplines="0.22 1 0.36 1"
                      path={fullMotionPath}
                    />
                  </circle>
                )}
              </motion.g>
            </AnimatePresence>

            {nodeMeta.map((node, idx) => {
              const isActive = current.activeNodes.includes(idx);
              return (
                <g key={node.title} transform={`translate(${node.x}, ${node.y})`}>
                  <motion.circle
                    r={isActive ? 15 : 11}
                    fill="var(--bg)"
                    stroke={isActive ? 'var(--tx)' : 'var(--bd)'}
                    strokeWidth={isActive ? 1.8 : 1.2}
                    animate={{ scale: isActive ? 1 : 0.92 }}
                    transition={LIQUID_SPRING}
                  />
                  <motion.circle
                    r={isActive ? 4.5 : 2.5}
                    fill={isActive ? 'var(--tx)' : 'var(--mut)'}
                    fillOpacity={isActive ? 1 : 0.45}
                    animate={{ scale: isActive ? 1 : 0.85 }}
                    transition={LIQUID_SPRING}
                  />
                  <text
                    y={idx === 1 ? -22 : 30}
                    textAnchor="middle"
                    className="text-[11.5px] font-medium"
                    fill={isActive ? 'var(--tx)' : 'var(--mut)'}
                  >
                    {node.title}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="min-h-[104px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={tier}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -5 }}
              transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
              className="divide-y divide-[var(--bd)]/70 border-y border-[var(--bd)]/70"
            >
              {current.steps.map((step) => (
                <div
                  key={step.index}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-medium tabular-nums text-[var(--tx)] shrink-0">
                      {step.index}
                    </span>
                    <span className="text-[var(--tx)] font-medium truncate">{step.text}</span>
                  </div>
                  <span className="text-[11.5px] font-medium text-[var(--mut)] shrink-0">
                    {step.metric}
                  </span>
                </div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="relative space-y-2.5">
        <p className="text-xs font-medium text-[var(--mut)]">{kicker}</p>
        <h3 className="font-display text-xl sm:text-2xl font-normal tracking-[-0.015em] text-[var(--tx)] text-balance">
          {title}
        </h3>
        <p className="text-[15px] text-[var(--mut)] leading-[1.72]">{desc}</p>
      </div>
    </motion.article>
  );
}

type SandboxPreset = 'metrics' | 'layout';

export function LiveCodeShowcaseCard({
  kicker,
  title,
  desc,
  lang,
}: {
  kicker: string;
  title: string;
  desc: string;
  lang: Language;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [preset, setPreset] = useState<SandboxPreset>('metrics');
  const isTr = lang === 'tr';

  const bars = preset === 'metrics' ? [38, 62, 54, 86, 74, 94] : [72, 46, 84, 58, 92, 66];

  const codeLines =
    preset === 'metrics'
      ? [
          'const series = [38, 62, 54, 86, 74, 94];',
          'renderChart(series, { monochrome: true });',
          'export default LivePreview;',
        ]
      : [
          'const grid = layout("architectural");',
          'mountCanvas({ theme: "pure-bw" });',
          'export default StudioCard;',
        ];

  return (
    <motion.article
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={EDITORIAL_VIEWPORT}
      transition={{ duration: 0.48, delay: 0.06, ease: EDITORIAL_EASE }}
      className="relative flex flex-col gap-5"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--bd)] pb-2.5">
          <div className="inline-flex items-center gap-4">
            {(
              [
                { id: 'metrics' as const, label: isTr ? 'Grafik' : 'Chart' },
                { id: 'layout' as const, label: isTr ? 'Arayüz' : 'Layout' },
              ]
            ).map((opt) => {
              const active = preset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreset(opt.id)}
                  className={`relative pb-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'text-[var(--tx)] font-semibold' : 'text-[var(--mut)] hover:text-[var(--tx)]'
                  }`}
                >
                  <span>{opt.label}</span>
                  {active && (
                    <motion.span
                      layoutId="landing-sandbox-preset"
                      transition={LIQUID_MORPH}
                      className="absolute inset-x-0 -bottom-2.5 h-[1.5px] bg-[var(--tx)]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setPreset((p) => (p === 'metrics' ? 'layout' : 'metrics'))}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>{isTr ? 'Çalıştır' : 'Run'}</span>
          </button>
        </div>

        <div className="rounded-2xl bg-[var(--surf)] px-4 py-3 font-mono text-[11.5px] leading-[1.7] overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={preset}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: LIQUID_EASE }}
              className="space-y-0.5"
            >
              {codeLines.map((line, i) => (
                <div key={i} className="flex items-center gap-3 truncate">
                  <span className="text-[var(--mut)]/55 tabular-nums select-none w-3 font-medium">
                    {i + 1}
                  </span>
                  <span
                    className={
                      i === 1 ? 'text-[var(--tx)] font-semibold' : 'text-[var(--mut)]'
                    }
                  >
                    {line}
                  </span>
                </div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="pt-2 h-[84px] flex items-end justify-between gap-2 overflow-hidden">
          {preset === 'metrics' ? (
            bars.map((val, idx) => (
              <div key={idx} className="flex-1 h-full flex flex-col justify-end">
                <motion.div
                  initial={false}
                  animate={{ height: `${val}%` }}
                  transition={LIQUID_SPRING}
                  className={`w-full rounded-t-lg ${
                    idx === bars.length - 1 ? 'bg-[var(--tx)]' : 'bg-[var(--tx)]/16'
                  }`}
                />
              </div>
            ))
          ) : (
            <motion.div
              key="layout-preview"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
              className="w-full h-full grid grid-cols-12 gap-2"
            >
              <div className="col-span-5 rounded-xl bg-[var(--surf)] border border-[var(--bd)] p-2.5 flex flex-col justify-between">
                <span className="w-6 h-1.5 rounded-full bg-[var(--tx)]" />
                <span className="w-10 h-1.5 rounded-full bg-[var(--tx)]/28" />
              </div>
              <div className="col-span-7 flex flex-col gap-2">
                <div className="flex-1 rounded-xl border border-[var(--bd)] px-2.5 flex items-center justify-between">
                  <span className="w-12 h-1.5 rounded-full bg-[var(--tx)]/35" />
                  <span className="w-4 h-1.5 rounded-full bg-[var(--tx)]/70" />
                </div>
                <div className="flex-1 rounded-xl border border-[var(--bd)] px-2.5 flex items-center gap-1.5">
                  <span className="w-7 h-1.5 rounded-full bg-[var(--tx)]/22" />
                  <span className="w-11 h-1.5 rounded-full bg-[var(--tx)]/14" />
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      <div className="relative space-y-1.5 pt-2">
        <p className="text-xs font-medium text-[var(--mut)]">{kicker}</p>
        <h3 className="font-display text-lg sm:text-xl font-normal tracking-[-0.015em] text-[var(--tx)] text-balance">
          {title}
        </h3>
        <p className="text-sm sm:text-[14.5px] text-[var(--mut)] leading-[1.68]">{desc}</p>
      </div>
    </motion.article>
  );
}
