import React, { useEffect } from 'react';
import {
  ArrowRight,
  Code2,
  MapPin,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Language } from '../lib/i18n';
import { ChatModelId } from '../lib/models';
import { LIQUID_SPRING } from '../lib/motion';
import {
  ClanaLogo,
  ConnectorsIcon,
  LongclawLogo,
  ShinaLogo,
} from './Icons';

export const RELEASE_NOTES_STORAGE_KEY = 'lc_seen_release_1_4';

interface ReleaseNotesModalProps {
  isOpen: boolean;
  lang: Language;
  isGuest: boolean;
  onClose: () => void;
  onSelectModel: (modelId: ChatModelId) => void;
  onOpenConnectors: () => void;
  onTryMaps: () => void;
  onOpenAuth?: (tab: 'in' | 'up') => void;
}

export function ReleaseNotesModal({
  isOpen,
  lang,
  isGuest,
  onClose,
  onSelectModel,
  onOpenConnectors,
  onTryMaps,
  onOpenAuth,
}: ReleaseNotesModalProps) {
  const isTr = lang === 'tr';
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleModelQuickTry = (modelId: ChatModelId) => {
    onClose();
    if (isGuest) {
      onOpenAuth?.('up');
      return;
    }
    onSelectModel(modelId);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[75] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="release-notes-title"
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.975 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
            transition={prefersReducedMotion ? { duration: 0.14 } : LIQUID_SPRING}
            className="surface-3d-elevated w-full max-w-xl max-h-[86dvh] flex flex-col rounded-2xl overflow-hidden text-[var(--tx)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 pt-5 pb-4 border-b border-[var(--bd)]/80 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[var(--mut)]">
                  <LongclawLogo className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                  <span>Longclaw 1.4</span>
                  <span aria-hidden="true">·</span>
                  <span>{isTr ? 'Sürüm Notları' : 'Release Notes'}</span>
                </div>
                <h2
                  id="release-notes-title"
                  className="font-display text-xl sm:text-2xl font-medium tracking-[-0.02em] text-[var(--tx)] mt-1.5 text-balance"
                >
                  {isTr ? 'Longclaw 1.4 ile neler yeni?' : 'What’s new in Longclaw 1.4'}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={isTr ? 'Kapat' : 'Close'}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body — flat hairline-divided editorial highlights */}
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-2 divide-y divide-[var(--bd)]/75">
              {/* 1. Shina & Clana */}
              <div className="py-4 space-y-2.5">
                <div className="flex items-start gap-3">
                  <div className="flex items-center -space-x-1.5 pt-0.5 shrink-0">
                    <ShinaLogo className="w-5 h-5" />
                    <ClanaLogo className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-[var(--tx)]">
                      {isTr ? 'İki yeni model: Shina ve Clana' : 'Two new models: Shina & Clana'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)] mt-1">
                      {isTr
                        ? 'Shina hızlı yaratıcılık, metin ve fikir üretimi için; Clana ise sakin, yöntemli derin akıl yürütme ve teknik analiz için geliştirildi.'
                        : 'Shina is built for fast creativity, original writing, and concepts; Clana delivers calm, methodical deep reasoning for complex analysis.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-2.5">
                      <button
                        type="button"
                        onClick={() => handleModelQuickTry('longclaw-shina')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tx)] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                      >
                        <span>
                          {isGuest
                            ? isTr
                              ? 'Shina’yı açmak için giriş yap'
                              : 'Sign in to try Shina'
                            : isTr
                              ? 'Shina’ya geç'
                              : 'Switch to Shina'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      {!isGuest && (
                        <>
                          <span className="text-[var(--mut)] text-xs" aria-hidden="true">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={() => handleModelQuickTry('longclaw-clana')}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tx)] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                          >
                            <span>{isTr ? 'Clana’ya geç' : 'Switch to Clana'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Google Maps */}
              <div className="py-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[var(--surf)] flex items-center justify-center text-[var(--tx)] shrink-0 mt-0.5">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-[var(--tx)]">
                      {isTr ? 'Sohbet içinde canlı Google Haritalar' : 'Live Google Maps inside chat'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)] mt-1">
                      {isTr
                        ? 'Yakındaki mekânları ara, güncel puan ve saatleri gör veya /harita ile adım adım rota oluştur — üstelik akıcı konum kartlarıyla.'
                        : 'Search real places, check live ratings and hours, or plan routes directly via /maps or natural prompts with interactive location cards.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onTryMaps();
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tx)] hover:underline underline-offset-4 mt-2.5 cursor-pointer whitespace-nowrap"
                    >
                      <span>{isTr ? '/harita komutunu dene' : 'Try /maps'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* 3. Expanded Connectors */}
              <div className="py-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[var(--surf)] flex items-center justify-center text-[var(--tx)] shrink-0 mt-0.5">
                    <ConnectorsIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-[var(--tx)]">
                      {isTr
                        ? '5 yeni bağlayıcı: Sheets, Slides, Kişiler, Notion ve Linear'
                        : '5 new connectors: Sheets, Slides, Contacts, Notion & Linear'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)] mt-1">
                      {isTr
                        ? 'Gmail, Takvim, Drive, Dokümanlar, Görevler ve GitHub’a ek olarak toplam 11 çalışma alanı bağlayıcısı tek yerde.'
                        : 'Query spreadsheets, slide decks, contacts, Notion pages, and Linear issues alongside Gmail, Calendar, Drive, Docs, Tasks, and GitHub.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenConnectors();
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tx)] hover:underline underline-offset-4 mt-2.5 cursor-pointer whitespace-nowrap"
                    >
                      <span>{isTr ? 'Bağlayıcıları aç' : 'Open Connectors'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* 4. Stronger Coding + Fix with AI */}
              <div className="py-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[var(--surf)] flex items-center justify-center text-[var(--tx)] shrink-0 mt-0.5">
                    <Code2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-[var(--tx)]">
                      {isTr
                        ? 'Daha güçlü kodlama ve tek tıkla “Yapay zekâ ile düzelt”'
                        : 'Stronger coding & one-click “Fix with AI”'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)] mt-1">
                      {isTr
                        ? 'Uzun kod blokları kesilmeden otomatik devam eder; Canlı Önizleme çalışma zamanı genişletildi ve konsolda hata oluştuğunda tek tıkla otomatik düzeltme eklendi.'
                        : 'Deeper coding routing across all models, seamless auto-continuation so long files never cut off, expanded Live Preview compatibility, and instant error auto-fixing.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* 5. Motion & Polish */}
              <div className="py-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[var(--surf)] flex items-center justify-center text-[var(--tx)] shrink-0 mt-0.5">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-[var(--tx)]">
                      {isTr
                        ? 'Daha akıcı animasyonlar ve daha sakin yanıtlar'
                        : 'Refined motion & calmer reliability'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)] mt-1">
                      {isTr
                        ? 'Yeni sohbet mesajları, araç kartları ve harita kartlarına yumuşak yay animasyonları eklendi; aşırı düşünme kaynaklı takılmalar giderildi.'
                        : 'Subtle spring entry animations across messages, tool cards, and map cards, paired with calmer reasoning budgets that stop models from stalling.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-[var(--bd)]/80 bg-[var(--bg)]/60 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--mut)]">
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span>{isTr ? 'Longclaw 1.4 lansman sürümü' : 'Longclaw 1.4 release'}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="btn-3d-primary px-4 py-2 rounded-full text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                {isTr ? 'Keşfetmeye başla' : 'Got it'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
