import React, { useEffect } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  FileText,
  Smartphone,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Language } from '../lib/i18n';
import { ChatModelId } from '../lib/models';
import { LIQUID_SPRING } from '../lib/motion';
import {
  ClanaLogo,
  LongclawLogo,
  ShinaLogo,
} from './Icons';

export const RELEASE_NOTES_STORAGE_KEY = 'lc_seen_release_1_5';

interface ReleaseNotesModalProps {
  isOpen: boolean;
  lang: Language;
  isGuest: boolean;
  onClose: () => void;
  onSelectModel: (modelId: ChatModelId) => void;
  onOpenConnectors: () => void;
  onOpenPersonalization?: () => void;
  onOpenProjects?: () => void;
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
  onOpenPersonalization,
  onOpenProjects,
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
          className="fixed inset-0 z-[75] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="release-notes-title"
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.985 }}
            transition={prefersReducedMotion ? { duration: 0.14 } : LIQUID_SPRING}
            className="surface-3d-elevated w-full sm:max-w-xl max-h-[90dvh] sm:max-h-[86dvh] flex flex-col rounded-t-3xl sm:rounded-2xl overflow-hidden text-[var(--tx)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Sheet Handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0" aria-hidden="true">
              <span className="w-9 h-1 rounded-full bg-[var(--bd)]" />
            </div>

            {/* Header */}
            <div className="px-5 sm:px-6 pt-3.5 sm:pt-5 pb-4 border-b border-[var(--bd)]/80 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[var(--mut)]">
                  <LongclawLogo className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                  <span>Longclaw 1.5</span>
                  <span aria-hidden="true">·</span>
                  <span>{isTr ? 'Sürüm Notları' : 'Release Notes'}</span>
                </div>
                <h2
                  id="release-notes-title"
                  className="font-display text-xl sm:text-2xl font-medium tracking-[-0.02em] text-[var(--tx)] mt-1.5 text-balance"
                >
                  {isTr ? 'Longclaw 1.5 ile neler yeni?' : 'What’s new in Longclaw 1.5'}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={isTr ? 'Kapat' : 'Close'}
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] active:scale-[0.96] transition-all cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body — flat hairline-divided editorial highlights */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-2 divide-y divide-[var(--bd)]/75">
              {/* 1. Project Workspaces */}
              <div className="py-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[var(--editorial-accent-soft)] text-[var(--editorial-accent)] flex items-center justify-center shrink-0 mt-0.5">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-[var(--tx)]">
                      {isTr
                        ? 'Proje Çalışma Alanları: Kalıcı dokümanlar ve kurallar'
                        : 'Project Workspaces: Persistent docs, notes & custom rules'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)] mt-1">
                      {isTr
                        ? 'Her klasör artık bir Proje Çalışma Alanı. Proje kuralları ve 8’e kadar kalıcı referans dosya veya not ekle — o projedeki her sohbette aynı bağlamı tekrar yazmadan kullan.'
                        : 'Every folder is now a Project Workspace. Attach custom project rules and up to 8 persistent notes or code/text files — automatically shared across every chat in that project.'}
                    </p>
                    {onOpenProjects && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProjects();
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tx)] hover:underline underline-offset-4 mt-2.5 cursor-pointer whitespace-nowrap"
                      >
                        <span>{isTr ? 'Proje çalışma alanı kur' : 'Set up a Project Workspace'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 2. Personal Memory & Custom Personas */}
              <div className="py-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[var(--surf)] flex items-center justify-center text-[var(--tx)] shrink-0 mt-0.5">
                    <Brain className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-[var(--tx)]">
                      {isTr
                        ? 'Kişisel Hafıza ve Özel Kişilikler'
                        : 'Personal Memory & Custom Personas'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)] mt-1">
                      {isTr
                        ? 'Tercihlerini özel hafızanda sakla, sohbet içinde tek tıkla hafıza önerilerini kaydet ve kendi çalışma kişiliklerini oluşturup yazma çubuğundan anında değiştir.'
                        : 'Save private preferences across chats, accept quiet one-click memory suggestions after replies, and switch between built-in or custom personas right from the composer.'}
                    </p>
                    {onOpenPersonalization && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPersonalization();
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tx)] hover:underline underline-offset-4 mt-2.5 cursor-pointer whitespace-nowrap"
                      >
                        <span>
                          {isTr ? 'Hafıza ve Kişilik Stüdyosu’nu aç' : 'Open Memory & Personas'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Next-Gen Adaptive Intelligence */}
              <div className="py-4 space-y-2.5">
                <div className="flex items-start gap-3">
                  <div className="flex items-center -space-x-1.5 pt-0.5 shrink-0">
                    <ShinaLogo className="w-5 h-5" />
                    <ClanaLogo className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-[var(--tx)]">
                      {isTr
                        ? 'Yeni nesil akıllı yönlendirme, URL okuma ve sesli yazım'
                        : 'Next-gen semantic routing, live URL reading & sharper voice'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)] mt-1">
                      {isTr
                        ? 'Shina, Clana ve UltraCode 1.1 arasında niyete göre otomatik yönlendirme, anlamsal hafıza sıralama, yapıştırılan bağlantıları canlı okuma ve daha net Türkçe/İngilizce sesli yazım.'
                        : 'Calibrated intent routing across Shina, Clana, and UltraCode 1.1, semantic memory recall, live webpage reading for pasted links, and cleaner multilingual voice dictation.'}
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

              {/* 4. Native PDFs & Prompt Library */}
              <div className="py-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[var(--surf)] flex items-center justify-center text-[var(--tx)] shrink-0 mt-0.5">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-[var(--tx)]">
                      {isTr
                        ? 'Doğrudan PDF ekleme, etiketler ve İstem Kütüphanesi'
                        : 'Native PDF attachments, tags & Prompt Library'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)] mt-1">
                      {isTr
                        ? 'PDF belgelerini doğrudan sohbete sürükleyip bırakarak analiz et; renkli klasörler, etiketler ve sık kullandığın şablonlarla düzenli çalış.'
                        : 'Drop PDFs right into the composer for direct reading and analysis, paired with chat tags and a reusable Prompt Library.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* 5. Mobile Polish & Connectors */}
              <div className="py-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[var(--surf)] flex items-center justify-center text-[var(--tx)] shrink-0 mt-0.5">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold text-[var(--tx)]">
                      {isTr
                        ? 'Mobil dokunma rahatlığı ve 11 çalışma alanı bağlayıcısı'
                        : 'Mobile touch ergonomics & 11 live connectors'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)] mt-1">
                      {isTr
                        ? 'Telefonda daha rahat alt sayfalar, geniş dokunma alanları ve güvenli ekran boşlukları — Gmail, Takvim, Drive, Notion, Linear, GitHub ve canlı /harita ile birlikte.'
                        : 'Bottom-sheet modals, larger thumb targets, and safe-area spacing across phones — alongside 11 live workspace connectors and inline /maps.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenConnectors();
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tx)] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                      >
                        <span>{isTr ? 'Bağlayıcıları aç' : 'Open Connectors'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[var(--mut)] text-xs" aria-hidden="true">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onTryMaps();
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tx)] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                      >
                        <span>{isTr ? '/harita dene' : 'Try /maps'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-4 border-t border-[var(--bd)]/80 bg-[var(--bg)]/60 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--mut)]">
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span>{isTr ? 'Longclaw 1.5 sürümü' : 'Longclaw 1.5 release'}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="btn-3d-primary min-h-[40px] sm:min-h-0 px-5 sm:px-4 py-2 rounded-full text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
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
