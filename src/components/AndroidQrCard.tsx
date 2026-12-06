import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Share2 } from 'lucide-react';
import { Language } from '../lib/i18n';
import { copyTextReliable } from '../lib/clipboard';

interface AndroidQrCardProps {
  url: string;
  lang: Language;
  size?: number;
  compact?: boolean;
}

export function AndroidQrCard({
  url,
  lang,
  size = 168,
  compact = false,
}: AndroidQrCardProps) {
  const isTr = lang === 'tr';
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toString(url, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0A0A0A',
        light: '#FFFFFF',
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      });
    return () => {
      active = false;
    };
  }, [url]);

  const handleCopy = async () => {
    const ok = await copyTextReliable(url);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Longclaw for Android',
          text: isTr
            ? 'Longclaw 1.3 Android uygulamasını telefonuna kur.'
            : 'Install Longclaw 1.3 on your Android device.',
          url,
        });
        return;
      } catch {
        // User cancelled or share unavailable — fall through to copy
      }
    }
    await handleCopy();
  };

  return (
    <div
      className={`flex flex-col ${
        compact ? 'items-center text-center gap-3' : 'sm:flex-row items-center gap-6'
      }`}
    >
      {/* Always crisp white quiet zone so Android cameras scan immediately in Light or Dark theme */}
      <div
        className="shrink-0 rounded-2xl bg-white p-3 border border-[var(--bd)] shadow-sm flex items-center justify-center"
        style={{ width: size + 24, height: size + 24 }}
        aria-label={isTr ? 'Android kurulum QR kodu' : 'Android install QR code'}
      >
        {svgMarkup ? (
          <div
            className="w-full h-full [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        ) : (
          <div className="w-full h-full rounded-lg bg-neutral-100 animate-pulse" />
        )}
      </div>

      <div className={`min-w-0 space-y-3 ${compact ? 'w-full' : 'flex-1 text-left'}`}>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--tx)]">
            {isTr ? 'Android kameranla okut' : 'Scan with your Android camera'}
          </p>
          <p className="text-xs text-[var(--mut)] leading-relaxed">
            {isTr
              ? 'Telefonunda Chrome açılır açılmaz “Uygulamayı yükle” seçeneğiyle ana ekranına ekle.'
              : 'Opens directly in Android Chrome so you can tap “Install app” and pin Longclaw to your home screen.'}
          </p>
        </div>

        <div className={`flex flex-wrap items-center gap-2 ${compact ? 'justify-center' : ''}`}>
          <button
            type="button"
            onClick={handleCopy}
            className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>{isTr ? 'Bağlantı kopyalandı' : 'Link copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{isTr ? 'Bağlantıyı kopyala' : 'Copy install link'}</span>
              </>
            )}
          </button>

          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              type="button"
              onClick={handleShare}
              className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{isTr ? 'Paylaş' : 'Share'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
