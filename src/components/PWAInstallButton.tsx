import React, { useState } from 'react';
import { Check, Download, Smartphone, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../lib/i18n';
import { AndroidQrCard } from './AndroidQrCard';
import {
  MODAL_BACKDROP_ENTER,
  MODAL_BACKDROP_EXIT,
  MODAL_SHEET_ENTER,
  MODAL_SHEET_EXIT,
} from '../lib/motion';

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'primary' | 'soft' | 'compact';
  showInstalledLabel?: boolean;
  label?: string;
  className?: string;
}

export function PWAInstallButton({
  lang,
  variant = 'primary',
  showInstalledLabel = false,
  label,
  className = '',
}: PWAInstallButtonProps) {
  const isTr = lang === 'tr';
  const { isInstallable, isInstalled, isAndroid, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [installing, setInstalling] = useState(false);

  const installUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/app?source=android_qr`
      : 'https://longclaw.vercel.app/app?source=android_qr';

  if (isInstalled) {
    if (!showInstalledLabel) return null;
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-[var(--mut)] whitespace-nowrap shrink-0 ${className}`}
      >
        <Check className="w-3.5 h-3.5 text-emerald-500" />
        <span>{isTr ? 'Uygulama kurulu' : 'App installed'}</span>
      </span>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        const accepted = await install();
        if (!accepted) {
          setGuideOpen(true);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }
    setGuideOpen(true);
  };

  const defaultLabel = isInstallable
    ? isAndroid
      ? isTr
        ? 'Android Uygulamasını Kur'
        : 'Install Android App'
      : isTr
        ? 'Uygulamayı Kur'
        : 'Install App'
    : isIOS
      ? isTr
        ? 'Ana Ekrana Ekle'
        : 'Add to Home Screen'
      : isTr
        ? 'Android Uygulamasını Kur'
        : 'Install Android App';

  const variantClasses =
    variant === 'primary'
      ? 'btn-3d-primary px-5 py-3 rounded-xl text-sm font-medium'
      : variant === 'compact'
        ? 'btn-3d-soft px-3 py-1.5 rounded-lg text-xs font-medium'
        : 'btn-3d-soft px-4 py-2 rounded-lg text-xs font-medium';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={installing}
        className={`inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${variantClasses} ${className}`}
      >
        {isAndroid || !isInstallable ? (
          <Smartphone className="w-4 h-4 shrink-0" />
        ) : (
          <Download className="w-4 h-4 shrink-0" />
        )}
        <span>{label || defaultLabel}</span>
      </button>

      <AnimatePresence>
        {guideOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: MODAL_BACKDROP_EXIT }}
            transition={MODAL_BACKDROP_ENTER}
            onClick={() => setGuideOpen(false)}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98, transition: MODAL_SHEET_EXIT }}
              transition={MODAL_SHEET_ENTER}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={isTr ? 'Longclaw Kurulum Rehberi' : 'Install Longclaw'}
              className="surface-3d-elevated w-full max-w-md rounded-2xl border border-[var(--bd)] bg-[var(--card)] text-[var(--tx)] p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[var(--mut)]">
                    {isIOS
                      ? 'iOS Safari'
                      : isTr
                        ? 'Android · Tam ekran uygulama'
                        : 'Android · Standalone App'}
                  </p>
                  <h3 className="font-display text-xl font-medium tracking-tight text-[var(--tx)]">
                    {isIOS
                      ? isTr
                        ? 'iPhone / iPad ana ekranına ekle'
                        : 'Install on iPhone or iPad'
                      : isTr
                        ? 'Longclaw Android’e nasıl kurulur?'
                        : 'Install Longclaw on Android'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label={isTr ? 'Kapat' : 'Close'}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-3 text-sm text-[var(--mut)] leading-relaxed">
                  <li className="flex items-start gap-3">
                    <span className="text-xs font-semibold tabular-nums text-[var(--editorial-accent)] pt-0.5">
                      01
                    </span>
                    <span>
                      {isTr
                        ? 'Safari alt çubuğundaki Paylaş simgesine dokun.'
                        : 'Tap the Share icon in the Safari toolbar.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-xs font-semibold tabular-nums text-[var(--editorial-accent)] pt-0.5">
                      02
                    </span>
                    <span>
                      {isTr
                        ? 'Aşağı kaydır ve “Ana Ekrana Ekle” seçeneğine dokun.'
                        : 'Scroll down and tap “Add to Home Screen”.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-xs font-semibold tabular-nums text-[var(--editorial-accent)] pt-0.5">
                      03
                    </span>
                    <span>
                      {isTr
                        ? 'Sağ üstten “Ekle”ye dokun — Longclaw tam ekran uygulama olarak açılır.'
                        : 'Tap “Add” in the top right — Longclaw launches like a native app.'}
                    </span>
                  </li>
                </ol>
              ) : isAndroid ? (
                <ol className="space-y-3 text-sm text-[var(--mut)] leading-relaxed">
                  <li className="flex items-start gap-3">
                    <span className="text-xs font-semibold tabular-nums text-[var(--editorial-accent)] pt-0.5">
                      01
                    </span>
                    <span>
                      {isTr
                        ? 'Android Chrome’un sağ üst köşesindeki menü (⋮) simgesine dokun.'
                        : 'Tap the menu (⋮) icon in the top-right corner of Android Chrome.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-xs font-semibold tabular-nums text-[var(--editorial-accent)] pt-0.5">
                      02
                    </span>
                    <span>
                      {isTr
                        ? '“Uygulamayı yükle” veya “Ana ekrana ekle” seçeneğine dokun.'
                        : 'Tap “Install app” (or “Add to Home screen”).'}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-xs font-semibold tabular-nums text-[var(--editorial-accent)] pt-0.5">
                      03
                    </span>
                    <span>
                      {isTr
                        ? 'Onayla — Longclaw uygulama çekmecene, kısayollarına ve Paylaş menüne eklenir.'
                        : 'Confirm — Longclaw joins your Android app drawer, launcher shortcuts, and Share Sheet.'}
                    </span>
                  </li>
                </ol>
              ) : (
                <div className="space-y-4">
                  <AndroidQrCard url={installUrl} lang={lang} size={148} compact />
                  <p className="text-xs text-[var(--mut)] leading-relaxed border-t border-[var(--bd)]/75 pt-3.5">
                    {isTr
                      ? 'Masaüstünde Chrome/Edge adres çubuğundaki yükle simgesinden de tek tıkla kurabilirsin.'
                      : 'On desktop Chrome or Edge, you can also click the install icon in the address bar.'}
                  </p>
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="btn-3d-soft px-4 py-2 rounded-lg text-xs font-medium cursor-pointer"
                >
                  {isTr ? 'Tamam' : 'Done'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
