import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  RotateCcw,
} from 'lucide-react';
import { ChatSession } from '../lib/firebase';
import { Language } from '../lib/i18n';
import { copyTextReliable } from '../lib/clipboard';
import { buildWrappedKeepsakeText, computeLongclawWrapped } from '../lib/wrapped';
import { LongclawLogo } from './Icons';

interface EndOfEraScreenProps {
  user: User | null;
  chats: ChatSession[];
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  isAdminUser?: boolean;
  onOpenControlPanel?: () => void;
  isAdminPreview?: boolean;
  onExitAdminPreview?: () => void;
}

const TOTAL_SLIDES = 5;

export const EndOfEraScreen: React.FC<EndOfEraScreenProps> = ({
  user,
  chats,
  lang,
  onChangeLang,
  onOpenAuth,
  onSignOut,
  isAdminUser = false,
  onOpenControlPanel,
  isAdminPreview = false,
  onExitAdminPreview,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [copiedKeepsake, setCopiedKeepsake] = useState(false);

  const isTr = lang === 'tr';
  const numLocale = isTr ? 'tr-TR' : 'en-US';
  const stats = useMemo(() => computeLongclawWrapped(chats), [chats]);

  const userFirstName = useMemo(() => {
    const raw = user?.displayName?.trim() || user?.email?.split('@')[0] || '';
    return raw.split(/\s+/)[0] || '';
  }, [user]);

  const formattedFirstDate = useMemo(() => {
    if (!stats.firstChatDateMs) return null;
    try {
      return new Intl.DateTimeFormat(numLocale, {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(stats.firstChatDateMs));
    } catch {
      return null;
    }
  }, [stats.firstChatDateMs, numLocale]);

  const goToSlide = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, nextIndex));
    setSlideDirection(clamped >= activeSlide ? 1 : -1);
    setActiveSlide(clamped);
  };

  const openWrapped = () => {
    setActiveSlide(0);
    setSlideDirection(1);
    setWrappedOpen(true);
  };

  // Keyboard navigation while viewing LongClaw Wrapped
  useEffect(() => {
    if (!wrappedOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        if (activeSlide < TOTAL_SLIDES - 1) {
          e.preventDefault();
          goToSlide(activeSlide + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        if (activeSlide > 0) {
          e.preventDefault();
          goToSlide(activeSlide - 1);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setWrappedOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [wrappedOpen, activeSlide]);

  const handleCopyKeepsake = async () => {
    const summaryText = buildWrappedKeepsakeText(stats, lang, user?.displayName || userFirstName);
    const ok = await copyTextReliable(summaryText);
    if (ok) {
      setCopiedKeepsake(true);
      setTimeout(() => setCopiedKeepsake(false), 2000);
    }
  };

  const copy = isTr
    ? {
        archiveSpan: '2025 — 2026 · v1.0’dan v1.4’e',
        signIn: 'Giriş yap',
        signOut: 'Çıkış',
        controlPanel: 'Kontrol Paneli',
        exitPreview: 'Önizlemeden çık',
        kicker: 'Longclaw Arşivi · İsim Değişikliği Duyurusu',
        headline: 'Bir Devrin Sonu.',
        subtitle: 'Longclaw adı burada noktalanıyor. Yeni bir bölüm yakında başlıyor.',
        body1:
          'Longclaw adı halihazırda kullanıldığı için bu ismi emekliye ayırıyoruz. Yeni kimliğimize hazırlanırken sohbet erişimi ve yeni hesap kayıtları tamamen kapatıldı.',
        body2:
          'Burada kurulan her sohbet, yazılan her kod satırı ve gece yarısı ortaya çıkan her fikir bu hikâyenin parçası olarak kalıyor. Çok yakında yeni adımızla döneceğiz.',
        openWrappedCta: 'LongClaw Wrapped’ı Aç',
        signInForPersonal: 'Mevcut hesabınla giriş yap (kişisel özet)',
        signedInNote: userFirstName
          ? `${userFirstName} olarak giriş yapıldı · kişisel Wrapped hazır.`
          : 'Giriş yapıldı · kişisel Wrapped hazır.',
        ledger: [
          { label: 'Durum', value: 'İsim değişikliği için kapalı' },
          { label: 'Sohbet ve Kayıt', value: 'Devre dışı' },
          { label: 'Kapsanan Dönem', value: 'v1.0 — v1.4 (2025–2026)' },
          { label: 'Sıradaki Adım', value: 'Yeni adımızla yakında' },
        ],
        backToNotice: 'Duyuruya dön',
        prev: 'Geri',
        next: 'İleri',
        replay: 'Baştan izle',
        copyKeepsake: 'Özet Kartını Kopyala',
        copiedKeepsake: 'Panoya kopyalandı',
        chapters: ['Kapak', 'Rakamlarla', 'İmza Model', 'Zaman Çizelgesi', 'Hatıra'],
        slide1Kicker: stats.hasPersonalData ? '01 · Kişisel Arşiv' : '01 · Dönem Baskısı',
        slide1Title:
          stats.hasPersonalData && userFirstName
            ? `${userFirstName} için LongClaw Wrapped`
            : 'LongClaw Wrapped',
        slide1Desc: stats.hasPersonalData
          ? 'Bu dönem boyunca Longclaw ile birlikte düşündüklerinin, yazdıklarının ve ürettiklerinin gerçek bir dökümü.'
          : 'v1.0’dan v1.4’e kadar Longclaw adıyla inşa ettiğimiz her şeyin kısa bir retrospektifi.',
        slide1SignInPrompt: 'Kendi sohbet özetin için mevcut hesabınla giriş yap',
        slide2Kicker: '02 · Rakamlarla Dönem',
        slide2Title: stats.hasPersonalData ? 'Birlikte Yazdığımız İz.' : 'Bir Dönemin Ölçeği.',
        slide2FirstDatePrefix: 'İlk sohbet:',
        personalMetrics: [
          { label: 'Toplam Sohbet', value: stats.totalChats.toLocaleString(numLocale) },
          { label: 'Mesaj Alışverişi', value: stats.totalMessages.toLocaleString(numLocale) },
          { label: 'Keşfedilen Kelime', value: stats.totalWords.toLocaleString(numLocale) },
          { label: 'Aktif Gün', value: stats.activeDays.toLocaleString(numLocale) },
        ],
        platformMetrics: [
          { label: 'Ana Sürüm (1.0 → 1.4)', value: '5' },
          { label: 'Özgün Longclaw Modeli', value: '7' },
          { label: 'Yerleşik Canlı Araç', value: '15' },
          { label: 'Bağlayıcı & Entegrasyon', value: '11' },
        ],
        slide3Kicker: '03 · İmza Model ve Üslup',
        slide3Title: stats.hasPersonalData ? 'En Yakın Çalışma Ortağın.' : 'Dönemin Model Ailesi.',
        favoriteModelLabel: 'En Çok Tercih Edilen Model',
        archetypeLabel: 'Çalışma Arketipin',
        longestChatLabel: 'En Uzun Sohbet',
        turnsUnit: 'mesaj',
        extrasLine: (code: number, sources: number, dr: number) =>
          [
            code > 0 ? `${code} kod bloğu` : null,
            sources > 0 ? `${sources} canlı kaynak` : null,
            dr > 0 ? `${dr} Deep Research` : null,
          ]
            .filter(Boolean)
            .join(' · '),
        pantheon: [
          { name: 'Longclaw Shina', role: 'Hızlı yaratıcılık ve özgün anlatım' },
          { name: 'Longclaw Clana', role: 'Sakin, yöntemli ve derin analiz' },
          { name: 'LongClaw UltraCode 1.1', role: 'VisionDepth destekli saf kodlama motoru' },
          { name: 'Clawing 1.3 Ultra', role: 'Çok katmanlı muhakeme amiral gemisi' },
        ],
        slide4Kicker: '04 · Zaman Çizelgesi',
        slide4Title: '1.0’dan 1.4’e Yolculuk.',
        milestones: [
          {
            ver: 'v1.0',
            title: 'İlk Kıvılcım',
            desc: 'Sade, dikkat dağıtmayan sohbet arayüzü ve ilk Clawing 1.0 motoru.',
          },
          {
            ver: 'v1.1 — 1.2',
            title: 'Canlı Kod ve UltraCode',
            desc: 'Sohbetin hemen yanında çalışan Canlı Önizleme ve özel kodlama derinliği.',
          },
          {
            ver: 'v1.3',
            title: 'Çalışma Alanı Ekosistemi',
            desc: 'Google Workspace bağlayıcıları, canlı haritalar, 15 etkileşimli araç ve Bot üçlüsü.',
          },
          {
            ver: 'v1.4',
            title: 'Final Bölümü',
            desc: 'Shina & Clana’nın doğuşu, çok adımlı Deep Research ve etkileşimli tablolar.',
          },
        ],
        slide5Kicker: '05 · Hatıra',
        slide5Title: 'İsim değişir. İnşa ettiklerimiz kalır.',
        slide5Sub:
          'Bu bölümün bir parçası olduğun için teşekkür ederiz. Yeni adımızla yakında yeniden buluşacağız.',
      }
    : {
        archiveSpan: '2025 — 2026 · v1.0 to v1.4',
        signIn: 'Sign in',
        signOut: 'Sign out',
        controlPanel: 'Control Panel',
        exitPreview: 'Exit Preview',
        kicker: 'Longclaw Archive · Notice of Transition',
        headline: 'End of an Era.',
        subtitle: 'The Longclaw name retires here. A new chapter begins soon.',
        body1:
          'Because the name Longclaw is already taken, we are retiring our current name. Conversations and new sign-ups are closed while we prepare our next identity.',
        body2:
          'Every conversation, line of code, and late-night breakthrough built here remains part of our story. We will return soon under a new name.',
        openWrappedCta: 'Open LongClaw Wrapped',
        signInForPersonal: 'Existing account? Sign in for personal stats',
        signedInNote: userFirstName
          ? `Signed in as ${userFirstName} · personal Wrapped ready.`
          : 'Signed in · personal Wrapped ready.',
        ledger: [
          { label: 'Status', value: 'Closed for rebrand' },
          { label: 'Chat & Sign-ups', value: 'Disabled' },
          { label: 'Era Covered', value: 'v1.0 — v1.4 (2025–2026)' },
          { label: 'What Comes Next', value: 'Returning under a new name' },
        ],
        backToNotice: 'Back to notice',
        prev: 'Previous',
        next: 'Next',
        replay: 'Replay Wrapped',
        copyKeepsake: 'Copy Keepsake Summary',
        copiedKeepsake: 'Copied to clipboard',
        chapters: ['Cover', 'By the Numbers', 'Signature Model', 'Timeline', 'Keepsake'],
        slide1Kicker: stats.hasPersonalData ? '01 · Personal Archive' : '01 · Era Edition',
        slide1Title:
          stats.hasPersonalData && userFirstName
            ? `${userFirstName}’s LongClaw Wrapped`
            : 'LongClaw Wrapped',
        slide1Desc: stats.hasPersonalData
          ? 'A quiet retrospective of everything you explored, built, and wrote with Longclaw across this era.'
          : 'A retrospective of everything built under the Longclaw name from v1.0 through v1.4.',
        slide1SignInPrompt: 'Sign in with an existing account for personal stats',
        slide2Kicker: '02 · By the Numbers',
        slide2Title: stats.hasPersonalData ? 'The Mark You Left.' : 'The Era in Figures.',
        slide2FirstDatePrefix: 'First conversation:',
        personalMetrics: [
          { label: 'Conversations', value: stats.totalChats.toLocaleString(numLocale) },
          { label: 'Messages Exchanged', value: stats.totalMessages.toLocaleString(numLocale) },
          { label: 'Words Explored', value: stats.totalWords.toLocaleString(numLocale) },
          { label: 'Active Days', value: stats.activeDays.toLocaleString(numLocale) },
        ],
        platformMetrics: [
          { label: 'Major Versions (1.0 → 1.4)', value: '5' },
          { label: 'Signature Longclaw Models', value: '7' },
          { label: 'Built-In Live Widgets', value: '15' },
          { label: 'Workspace Connectors', value: '11' },
        ],
        slide3Kicker: '03 · Signature Model & Craft',
        slide3Title: stats.hasPersonalData ? 'Your Trusted Companion.' : 'The Model Pantheon.',
        favoriteModelLabel: 'Most-Used Model',
        archetypeLabel: 'Your Archetype',
        longestChatLabel: 'Longest Conversation',
        turnsUnit: 'messages',
        extrasLine: (code: number, sources: number, dr: number) =>
          [
            code > 0 ? `${code} code blocks` : null,
            sources > 0 ? `${sources} live sources` : null,
            dr > 0 ? `${dr} Deep Research runs` : null,
          ]
            .filter(Boolean)
            .join(' · '),
        pantheon: [
          { name: 'Longclaw Shina', role: 'Fast creativity and expressive writing' },
          { name: 'Longclaw Clana', role: 'Calm, structured deep reasoning' },
          { name: 'LongClaw UltraCode 1.1', role: 'Pure coding engine with VisionDepth' },
          { name: 'Clawing 1.3 Ultra', role: 'Multi-layered flagship intelligence' },
        ],
        slide4Kicker: '04 · Era Timeline',
        slide4Title: 'From 1.0 to 1.4.',
        milestones: [
          {
            ver: 'v1.0',
            title: 'The First Spark',
            desc: 'A calm, distraction-free workspace powered by our first Clawing 1.0 engine.',
          },
          {
            ver: 'v1.1 — 1.2',
            title: 'Live Code & UltraCode',
            desc: 'Side-by-side Live Code Preview and dedicated engineering intelligence.',
          },
          {
            ver: 'v1.3',
            title: 'Connected Workspace',
            desc: 'Google Workspace connectors, live Maps, 15 inline widgets, and Longclaw Bots.',
          },
          {
            ver: 'v1.4',
            title: 'The Final Chapter',
            desc: 'Shina & Clana, autonomous multi-step Deep Research, and interactive tables.',
          },
        ],
        slide5Kicker: '05 · Keepsake',
        slide5Title: 'The name changes. What we built stays.',
        slide5Sub:
          'Thank you for being part of this chapter. We will see you again soon under a new name.',
      };

  const slideMotion = prefersReducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.12 },
      }
    : {
        initial: { opacity: 0, x: slideDirection * 18 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: slideDirection * -18 },
        transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] as const },
      };

  const extrasSummary = copy.extrasLine(
    stats.codeBlocksCount,
    stats.webSourcesCount,
    stats.deepResearchCount
  );

  return (
    <div
      className="fixed inset-0 z-40 bg-[#060608] text-[#F4F1EA] flex flex-col overflow-y-auto selection:bg-[#C8A26A]/30 selection:text-[#F4F1EA]"
      role="main"
    >
      {/* Subtle architectural top light falloff — zero neon, zero floating boxes */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 42% at 50% 0%, rgba(200, 162, 106, 0.055), transparent 72%)',
        }}
      />

      {/* Unboxed 3-Zone Editorial Top Bar */}
      <header className="relative z-10 w-full border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto px-6 sm:px-10 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Wordmark */}
          <button
            type="button"
            onClick={() => setWrappedOpen(false)}
            className="inline-flex items-center gap-2.5 text-[#F4F1EA] hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C8A26A]"
          >
            <LongclawLogo className="w-[18px] h-[18px] shrink-0" />
            <span className="font-display text-[17px] font-semibold tracking-[-0.02em]">
              Longclaw
            </span>
          </button>

          {/* Zone 2: Quiet Archival Span */}
          <span className="hidden md:inline text-[12px] text-[#8F897F] whitespace-nowrap shrink-0 tabular-nums">
            {copy.archiveSpan}
          </span>

          {/* Zone 3: Unboxed Language Switch + Quiet Text Actions */}
          <div className="flex items-center gap-6 shrink-0 text-[12.5px]">
            <div
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              role="group"
              aria-label="Language"
            >
              <button
                type="button"
                aria-pressed={lang === 'en'}
                onClick={() => onChangeLang('en')}
                className={`py-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  lang === 'en'
                    ? 'text-[#F4F1EA] font-medium border-b border-[#C8A26A]'
                    : 'text-[#8F897F] hover:text-[#F4F1EA]'
                }`}
              >
                EN
              </button>
              <span className="text-white/20 select-none" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                aria-pressed={lang === 'tr'}
                onClick={() => onChangeLang('tr')}
                className={`py-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  lang === 'tr'
                    ? 'text-[#F4F1EA] font-medium border-b border-[#C8A26A]'
                    : 'text-[#8F897F] hover:text-[#F4F1EA]'
                }`}
              >
                TR
              </button>
            </div>

            {isAdminUser && onOpenControlPanel && (
              <button
                type="button"
                onClick={onOpenControlPanel}
                className="text-[#C8A26A] hover:text-[#E5C99A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {copy.controlPanel}
              </button>
            )}

            {isAdminPreview && onExitAdminPreview ? (
              <button
                type="button"
                onClick={onExitAdminPreview}
                className="text-[#D8D3C9] hover:text-[#F4F1EA] underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {copy.exitPreview}
              </button>
            ) : user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="text-[#8F897F] hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {copy.signOut}
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="text-[#D8D3C9] hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {copy.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Full-Canvas Stage — Zero Card Boxes */}
      <div className="relative z-10 flex-1 flex items-center px-6 sm:px-10 py-14 sm:py-20">
        <AnimatePresence mode="wait">
          {!wrappedOpen ? (
            /* ── VIEW 1: UNBOXED DARK EDITORIAL BROADSHEET ─────────────────── */
            <motion.section
              key="broadsheet-view"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start"
            >
              {/* Dominant Editorial Column (8 cols) */}
              <div className="lg:col-span-8">
                <p className="text-[12.5px] font-medium tracking-[0.06em] text-[#C8A26A] mb-6">
                  {copy.kicker}
                </p>

                <h1
                  className="font-display font-normal text-[#F4F1EA] tracking-[-0.035em] leading-[0.98]"
                  style={{
                    fontSize: 'clamp(3.1rem, 7.6vw, 6.1rem)',
                    textWrap: 'balance',
                  }}
                >
                  {copy.headline}
                </h1>

                <p className="mt-5 font-display italic text-xl sm:text-[26px] text-[#CFC9BE] leading-[1.35] max-w-[36ch]">
                  {copy.subtitle}
                </p>

                <div className="my-9 border-t border-white/[0.1]" aria-hidden="true" />

                <div className="space-y-4 max-w-[58ch] text-[15.5px] sm:text-[16.5px] leading-[1.8] text-[#B8B2A7]">
                  <p>{copy.body1}</p>
                  <p>{copy.body2}</p>
                </div>

                {/* Single Dominant Action + Quiet Text Link (No Secondary Box) */}
                <div className="mt-11 flex flex-wrap items-center gap-x-7 gap-y-4">
                  <button
                    type="button"
                    onClick={openWrapped}
                    className="inline-flex items-center gap-3 px-7 py-3.5 bg-[#F4F1EA] text-[#060608] text-sm font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C8A26A]"
                  >
                    <span>{copy.openWrappedCta}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  {!user && (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="text-sm text-[#A59F94] hover:text-[#F4F1EA] underline underline-offset-4 decoration-white/25 hover:decoration-[#C8A26A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copy.signInForPersonal}
                    </button>
                  )}
                </div>
              </div>

              {/* Museum Accession Margin Column (4 cols, hairline separated, zero box) */}
              <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-white/[0.1] pt-8 lg:pt-2 lg:pl-10">
                <dl className="divide-y divide-white/[0.08]">
                  {copy.ledger.map((row) => (
                    <div key={row.label} className="py-4 first:pt-0">
                      <dt className="text-[11.5px] text-[#8F897F] tracking-[0.04em]">
                        {row.label}
                      </dt>
                      <dd className="mt-1.5 text-[14.5px] text-[#EDE9E0] font-normal tabular-nums">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>

                {user && (
                  <p className="mt-6 pt-5 border-t border-white/[0.08] text-xs italic font-display text-[#C8A26A]">
                    {copy.signedInNote}
                  </p>
                )}
              </aside>
            </motion.section>
          ) : (
            /* ── VIEW 2: FULL-CANVAS UNBOXED LONGCLAW WRAPPED ──────────────── */
            <motion.section
              key="wrapped-view"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-5xl mx-auto flex flex-col justify-between min-h-[500px]"
              aria-label="LongClaw Wrapped"
            >
              {/* Top Chapter Rail */}
              <div>
                <div className="flex items-center justify-between gap-4 mb-4">
                  <button
                    type="button"
                    onClick={() => setWrappedOpen(false)}
                    className="inline-flex items-center gap-2 text-xs font-medium text-[#9A948A] hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>{copy.backToNotice}</span>
                  </button>

                  <span className="text-xs text-[#9A948A] tabular-nums whitespace-nowrap shrink-0">
                    {String(activeSlide + 1).padStart(2, '0')} / {String(TOTAL_SLIDES).padStart(2, '0')} ·{' '}
                    {copy.chapters[activeSlide]}
                  </span>
                </div>

                {/* Clickable 5-Segment Hairline Progress Bar */}
                <div className="grid grid-cols-5 gap-3 mb-12" role="tablist" aria-label="Wrapped chapters">
                  {copy.chapters.map((chapterName, idx) => (
                    <button
                      key={chapterName}
                      type="button"
                      role="tab"
                      aria-selected={activeSlide === idx}
                      aria-label={`${idx + 1}. ${chapterName}`}
                      onClick={() => goToSlide(idx)}
                      className="group py-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8A26A]"
                    >
                      <span
                        className={`block h-[2px] w-full transition-colors duration-200 ${
                          idx === activeSlide
                            ? 'bg-[#C8A26A]'
                            : idx < activeSlide
                              ? 'bg-[#F4F1EA]/55'
                              : 'bg-white/15 group-hover:bg-white/30'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Open Canvas Slide Content (Zero Enclosing Box) */}
              <div className="flex-1 flex flex-col justify-center py-2">
                <AnimatePresence mode="wait">
                  {activeSlide === 0 && (
                    <motion.div key="slide-0" {...slideMotion} className="space-y-6">
                      <p className="text-[12.5px] font-medium tracking-[0.06em] text-[#C8A26A]">
                        {copy.slide1Kicker}
                      </p>
                      <h2
                        className="font-display font-normal text-[#F4F1EA] tracking-[-0.035em] leading-[1.02]"
                        style={{
                          fontSize: 'clamp(2.75rem, 6.5vw, 5.25rem)',
                          textWrap: 'balance',
                        }}
                      >
                        {copy.slide1Title}
                      </h2>
                      <p className="text-[16px] sm:text-[18px] text-[#B8B2A7] max-w-[54ch] leading-[1.78]">
                        {copy.slide1Desc}
                      </p>

                      <div className="pt-6 border-t border-white/[0.1] flex flex-wrap items-center justify-between gap-4">
                        <span className="text-xs text-[#8F897F] tabular-nums">
                          v1.0 — v1.4 · 2025 — 2026
                        </span>
                        {!user && (
                          <button
                            type="button"
                            onClick={onOpenAuth}
                            className="text-xs text-[#C8A26A] hover:text-[#E5C99A] underline underline-offset-4 transition-colors cursor-pointer"
                          >
                            {copy.slide1SignInPrompt}
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {activeSlide === 1 && (
                    <motion.div key="slide-1" {...slideMotion} className="space-y-9">
                      <div>
                        <p className="text-[12.5px] font-medium tracking-[0.06em] text-[#C8A26A] mb-3">
                          {copy.slide2Kicker}
                        </p>
                        <h2 className="font-display text-4xl sm:text-5xl font-normal tracking-[-0.03em] text-[#F4F1EA]">
                          {copy.slide2Title}
                        </h2>
                      </div>

                      {/* Open Hairline-Ruled Metric Ledger — Zero Boxes */}
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-8 border-t border-white/[0.1] pt-8">
                        {(stats.hasPersonalData
                          ? copy.personalMetrics
                          : copy.platformMetrics
                        ).map((item) => (
                          <div key={item.label}>
                            <div
                              className="font-display font-normal text-[#F4F1EA] tabular-nums tracking-[-0.035em] leading-none"
                              style={{ fontSize: 'clamp(2.5rem, 5vw, 4.25rem)' }}
                            >
                              {item.value}
                            </div>
                            <div className="mt-3 text-xs sm:text-[13px] text-[#8F897F]">
                              {item.label}
                            </div>
                          </div>
                        ))}
                      </div>

                      {stats.hasPersonalData && formattedFirstDate && (
                        <p className="text-xs text-[#8F897F] tabular-nums pt-2">
                          {copy.slide2FirstDatePrefix}{' '}
                          <span className="text-[#E2DDD4]">{formattedFirstDate}</span>
                        </p>
                      )}
                    </motion.div>
                  )}

                  {activeSlide === 2 && (
                    <motion.div key="slide-2" {...slideMotion} className="space-y-8">
                      <div>
                        <p className="text-[12.5px] font-medium tracking-[0.06em] text-[#C8A26A] mb-3">
                          {copy.slide3Kicker}
                        </p>
                        <h2 className="font-display text-4xl sm:text-5xl font-normal tracking-[-0.03em] text-[#F4F1EA]">
                          {copy.slide3Title}
                        </h2>
                      </div>

                      {stats.hasPersonalData ? (
                        <div className="space-y-8">
                          <div className="border-t border-white/[0.1] pt-6">
                            <div className="text-xs text-[#8F897F] mb-2">
                              {copy.favoriteModelLabel}
                            </div>
                            <div className="font-display text-3xl sm:text-5xl font-normal text-[#F4F1EA] tracking-[-0.025em]">
                              {stats.favoriteModelName}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 border-t border-white/[0.1] pt-6">
                            <div>
                              <div className="text-xs text-[#8F897F] mb-2">
                                {copy.archetypeLabel}
                              </div>
                              <div className="text-xl font-medium text-[#C8A26A]">
                                {isTr ? stats.persona.tr.title : stats.persona.en.title}
                              </div>
                              <p className="mt-1.5 text-sm text-[#B8B2A7] leading-relaxed">
                                {isTr ? stats.persona.tr.subtitle : stats.persona.en.subtitle}
                              </p>
                            </div>

                            {stats.longestChat && (
                              <div>
                                <div className="text-xs text-[#8F897F] mb-2">
                                  {copy.longestChatLabel}
                                </div>
                                <div className="text-lg font-display italic text-[#F4F1EA] line-clamp-2">
                                  “{stats.longestChat.title}”
                                </div>
                                <div className="mt-1.5 text-xs text-[#8F897F] tabular-nums">
                                  {stats.longestChat.messageCount.toLocaleString(numLocale)}{' '}
                                  {copy.turnsUnit}
                                </div>
                              </div>
                            )}
                          </div>

                          {extrasSummary && (
                            <div className="border-t border-white/[0.08] pt-5 text-xs text-[#8F897F] tabular-nums">
                              {extrasSummary}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="divide-y divide-white/[0.08] border-y border-white/[0.1]">
                          {copy.pantheon.map((model, idx) => (
                            <div
                              key={model.name}
                              className="py-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5"
                            >
                              <div className="flex items-baseline gap-4">
                                <span className="text-xs text-[#C8A26A] tabular-nums font-mono">
                                  0{idx + 1}
                                </span>
                                <span className="font-display text-xl sm:text-2xl font-normal text-[#F4F1EA]">
                                  {model.name}
                                </span>
                              </div>
                              <span className="text-xs sm:text-sm text-[#9A948A] sm:text-right">
                                {model.role}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {activeSlide === 3 && (
                    <motion.div key="slide-3" {...slideMotion} className="space-y-8">
                      <div>
                        <p className="text-[12.5px] font-medium tracking-[0.06em] text-[#C8A26A] mb-3">
                          {copy.slide4Kicker}
                        </p>
                        <h2 className="font-display text-4xl sm:text-5xl font-normal tracking-[-0.03em] text-[#F4F1EA]">
                          {copy.slide4Title}
                        </h2>
                      </div>

                      <ol className="divide-y divide-white/[0.08] border-y border-white/[0.1]">
                        {copy.milestones.map((m) => (
                          <li
                            key={m.ver}
                            className="py-4 grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-1.5 sm:gap-6 items-baseline"
                          >
                            <span className="text-xs font-mono text-[#C8A26A] tabular-nums">
                              {m.ver}
                            </span>
                            <div>
                              <div className="text-base font-medium text-[#F4F1EA]">
                                {m.title}
                              </div>
                              <p className="text-sm text-[#9A948A] mt-1 leading-relaxed">
                                {m.desc}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </motion.div>
                  )}

                  {activeSlide === 4 && (
                    <motion.div key="slide-4" {...slideMotion} className="space-y-8">
                      <div>
                        <p className="text-[12.5px] font-medium tracking-[0.06em] text-[#C8A26A] mb-3">
                          {copy.slide5Kicker}
                        </p>
                        <h2
                          className="font-display text-4xl sm:text-5xl font-normal tracking-[-0.03em] text-[#F4F1EA] leading-[1.08]"
                          style={{ textWrap: 'balance' }}
                        >
                          {copy.slide5Title}
                        </h2>
                        <p className="mt-4 text-[15.5px] sm:text-[17px] text-[#B8B2A7] max-w-[56ch] leading-relaxed">
                          {copy.slide5Sub}
                        </p>
                      </div>

                      <div className="border-y border-white/[0.1] py-7 grid grid-cols-2 sm:grid-cols-4 gap-6 tabular-nums">
                        {(stats.hasPersonalData
                          ? copy.personalMetrics
                          : copy.platformMetrics
                        ).map((m) => (
                          <div key={m.label}>
                            <div className="font-display text-3xl sm:text-4xl font-normal text-[#F4F1EA]">
                              {m.value}
                            </div>
                            <div className="text-xs text-[#8F897F] mt-1.5">{m.label}</div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-7 gap-y-4 pt-1">
                        <button
                          type="button"
                          onClick={handleCopyKeepsake}
                          className="inline-flex items-center gap-2.5 px-6 py-3 bg-[#F4F1EA] text-[#060608] text-sm font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {copiedKeepsake ? (
                            <>
                              <Check className="w-4 h-4 shrink-0" />
                              <span>{copy.copiedKeepsake}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4 shrink-0" />
                              <span>{copy.copyKeepsake}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => goToSlide(0)}
                          className="inline-flex items-center gap-2 text-sm text-[#A59F94] hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          <span>{copy.replay}</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Unboxed Bottom Navigation Rule */}
              <div className="mt-12 pt-5 border-t border-white/[0.1] flex items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={activeSlide === 0}
                  onClick={() => goToSlide(activeSlide - 1)}
                  className="inline-flex items-center gap-2 py-2 text-xs font-medium text-[#D8D3C9] hover:text-[#F4F1EA] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>{copy.prev}</span>
                </button>

                <span className="hidden sm:inline text-[11px] text-[#7D786F] tabular-nums">
                  ← / →
                </span>

                {activeSlide < TOTAL_SLIDES - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToSlide(activeSlide + 1)}
                    className="inline-flex items-center gap-2 py-2 text-xs font-medium text-[#F4F1EA] hover:text-[#C8A26A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>{copy.next}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setWrappedOpen(false)}
                    className="inline-flex items-center gap-2 py-2 text-xs font-medium text-[#C8A26A] hover:text-[#E5C99A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>{copy.backToNotice}</span>
                  </button>
                )}
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
