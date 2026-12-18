import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { User } from 'firebase/auth';
import { LongclawLogo } from './Icons';
import { UserAccountRecord } from '../lib/firebase';
import { Language } from '../lib/i18n';
import { LegalDocType } from './LegalModal';

interface AccountRestrictionScreenProps {
  mode: 'timed_ban' | 'terminated';
  user: User;
  profile: UserAccountRecord;
  lang: Language;
  remainingMs?: number;
  expiresAtMs?: number;
  onSignOut: () => void;
  onOpenLegal: (type: LegalDocType) => void;
}

function toTimestampMs(ts: any): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

function formatFullDateTime(ms: number, lang: Language): string {
  if (!ms) return '—';
  try {
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
}

export function AccountRestrictionScreen({
  mode,
  user,
  profile,
  lang,
  remainingMs = 0,
  expiresAtMs = 0,
  onSignOut,
  onOpenLegal,
}: AccountRestrictionScreenProps) {
  const tr = lang === 'tr';
  const isTimedBan = mode === 'timed_ban';
  const [copiedRef, setCopiedRef] = useState(false);

  const referenceCode = `LC-${(profile.id || user.uid || '00000000').slice(0, 8).toUpperCase()}`;

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(referenceCode);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  // Breakdown remaining duration into clean editorial segments
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  const timeSegments =
    days > 0
      ? [
          { value: String(days), label: tr ? 'gün' : days === 1 ? 'day' : 'days' },
          { value: pad(hours), label: tr ? 'saat' : 'hours' },
          { value: pad(minutes), label: tr ? 'dakika' : 'minutes' },
          { value: pad(seconds), label: tr ? 'saniye' : 'seconds' },
        ]
      : [
          { value: pad(hours), label: tr ? 'saat' : 'hours' },
          { value: pad(minutes), label: tr ? 'dakika' : 'minutes' },
          { value: pad(seconds), label: tr ? 'saniye' : 'seconds' },
        ];

  const issuedAtMs = toTimestampMs(isTimedBan ? profile.bannedAt : profile.terminatedAt);
  const totalBanSpanMs =
    isTimedBan && issuedAtMs > 0 && expiresAtMs > issuedAtMs ? expiresAtMs - issuedAtMs : 0;
  const elapsedPct =
    totalBanSpanMs > 0
      ? Math.min(100, Math.max(2, Math.round(((totalBanSpanMs - remainingMs) / totalBanSpanMs) * 100)))
      : 0;

  const reasonText = (isTimedBan ? profile.banReason : profile.terminatedReason)?.trim();
  const displayName = profile.displayName || user.displayName || '';
  const accountEmail = profile.email || user.email || '';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="restriction-heading"
      className="fixed inset-0 z-[92] bg-[var(--bg)] text-[var(--tx)] flex flex-col overflow-y-auto"
    >
      {/* Minimal Top Bar */}
      <header className="h-16 shrink-0 border-b border-[var(--bd)] px-6 sm:px-10 flex items-center justify-between gap-6">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <LongclawLogo className="w-6 h-6 text-[var(--tx)]" />
          <span className="text-sm font-semibold tracking-tight text-[var(--tx)]">Longclaw</span>
        </div>

        <div className="flex items-center gap-5 min-w-0">
          {accountEmail && (
            <span className="hidden sm:inline text-xs text-[var(--mut)] truncate max-w-[260px]">
              {accountEmail}
            </span>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {tr ? 'Çıkış yap' : 'Sign out'}
          </button>
        </div>
      </header>

      {/* Main Editorial Notice Column */}
      <main className="flex-1 flex items-center justify-center px-6 sm:px-10 py-12 sm:py-16">
        <div className="w-full max-w-[620px]">
          {/* Quiet Kicker */}
          <p
            className={`text-xs font-medium mb-4 ${
              isTimedBan
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {isTimedBan
              ? tr
                ? 'Hesap bildirimi · Geçici kısıtlama'
                : 'Account notice · Temporary restriction'
              : tr
              ? 'Hesap bildirimi · Erişim kapatıldı'
              : 'Account notice · Permanent closure'}
          </p>

          {/* Editorial Display Headline */}
          <h1
            id="restriction-heading"
            className="font-serif-fraunces text-[32px] sm:text-[42px] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--tx)] [text-wrap:balance]"
          >
            {isTimedBan
              ? tr
                ? 'Hesabın geçici olarak askıya alındı'
                : 'Your account is temporarily suspended'
              : tr
              ? 'Bu hesap kalıcı olarak kapatıldı'
              : 'This account has been permanently closed'}
          </h1>

          {/* Grounded Explanation */}
          <p className="mt-5 text-[15px] leading-[1.68] text-[var(--mut)] max-w-[54ch]">
            {isTimedBan
              ? tr
                ? 'Longclaw çalışma alanına erişimin belirlenen süre boyunca duraklatıldı. Kayıtlı sohbetlerin güvende kalır ve geri sayım tamamlandığında erişimin otomatik olarak yeniden açılır.'
                : 'Access to your Longclaw workspace is paused until the restriction window ends. Your saved conversations remain intact and access will restore automatically once the timer finishes.'
              : tr
              ? 'Bu hesabın Longclaw çalışma alanına erişimi bir yönetici tarafından kalıcı olarak sonlandırıldı. Oturumunu kapatabilir veya kullanım şartlarını inceleyebilirsin.'
              : 'Access to this Longclaw workspace has been permanently revoked by an administrator. You may sign out below or review our Terms of Service.'}
          </p>

          {/* Timed Ban Precision Countdown Strip */}
          {isTimedBan && (
            <div className="mt-9 pt-7 pb-7 border-t border-[var(--bd)]">
              <div className="flex items-baseline justify-between gap-4 mb-5">
                <span className="text-xs font-medium text-[var(--mut)]">
                  {tr ? 'Erişimin açılmasına kalan süre' : 'Time until access restores'}
                </span>
                <span className="text-xs text-[var(--mut)] tabular-nums">
                  {formatFullDateTime(expiresAtMs, lang)}
                </span>
              </div>

              <div
                className={`grid gap-4 sm:gap-6 ${
                  timeSegments.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
                }`}
              >
                {timeSegments.map((seg) => (
                  <div key={seg.label} className="min-w-0">
                    <div className="text-3xl sm:text-[44px] font-medium leading-none tracking-[-0.03em] text-[var(--tx)] tabular-nums">
                      {seg.value}
                    </div>
                    <div className="text-xs text-[var(--mut)] mt-2">{seg.label}</div>
                  </div>
                ))}
              </div>

              {totalBanSpanMs > 0 && (
                <div className="mt-6" aria-hidden="true">
                  <svg
                    className="w-full h-[2px] block"
                    viewBox="0 0 100 2"
                    preserveAspectRatio="none"
                  >
                    <rect x="0" y="0" width="100" height="2" fill="var(--bd)" />
                    <rect x="0" y="0" width={elapsedPct} height="2" fill="#D97706" />
                  </svg>
                </div>
              )}
            </div>
          )}

          {/* Structured Account & Decision Ledger */}
          <dl
            className={`border-t border-b border-[var(--bd)] divide-y divide-[var(--bd)] text-sm ${
              isTimedBan ? '' : 'mt-9'
            }`}
          >
            <div className="py-3.5 grid grid-cols-1 sm:grid-cols-[164px_1fr] gap-1 sm:gap-6">
              <dt className="text-xs sm:text-sm text-[var(--mut)]">
                {tr ? 'Hesap' : 'Account'}
              </dt>
              <dd className="text-[var(--tx)] break-words">
                {displayName && displayName !== accountEmail ? (
                  <>
                    <span className="font-medium">{displayName}</span>
                    {accountEmail && (
                      <span className="text-[var(--mut)]"> · {accountEmail}</span>
                    )}
                  </>
                ) : (
                  <span className="font-medium">{accountEmail || profile.id}</span>
                )}
              </dd>
            </div>

            <div className="py-3.5 grid grid-cols-1 sm:grid-cols-[164px_1fr] gap-1 sm:gap-6">
              <dt className="text-xs sm:text-sm text-[var(--mut)]">
                {tr ? 'Durum' : 'Status'}
              </dt>
              <dd
                className={`font-semibold ${
                  isTimedBan
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isTimedBan
                  ? tr
                    ? 'Geçici olarak askıya alındı'
                    : 'Temporarily suspended'
                  : tr
                  ? 'Kalıcı olarak kapatıldı'
                  : 'Permanently closed'}
              </dd>
            </div>

            <div className="py-3.5 grid grid-cols-1 sm:grid-cols-[164px_1fr] gap-1 sm:gap-6">
              <dt className="text-xs sm:text-sm text-[var(--mut)]">
                {tr ? 'Sebep' : 'Reason'}
              </dt>
              <dd className="text-[var(--tx)] leading-relaxed break-words">
                {reasonText ||
                  (tr
                    ? 'Çalışma alanı kullanım kuralları ihlali'
                    : 'Violation of workspace usage guidelines')}
              </dd>
            </div>

            {issuedAtMs > 0 && (
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-[164px_1fr] gap-1 sm:gap-6">
                <dt className="text-xs sm:text-sm text-[var(--mut)]">
                  {tr ? 'Uygulanma tarihi' : 'Effective from'}
                </dt>
                <dd className="text-[var(--tx)] tabular-nums">
                  {formatFullDateTime(issuedAtMs, lang)}
                </dd>
              </div>
            )}

            <div className="py-3.5 grid grid-cols-1 sm:grid-cols-[164px_1fr] gap-1 sm:gap-6 items-center">
              <dt className="text-xs sm:text-sm text-[var(--mut)]">
                {tr ? 'Referans' : 'Reference ID'}
              </dt>
              <dd className="flex items-center justify-between gap-3">
                <span className="text-[var(--tx)] tabular-nums font-medium">{referenceCode}</span>
                <button
                  type="button"
                  onClick={handleCopyRef}
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--mut)] hover:text-[var(--tx)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedRef ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>{tr ? 'Kopyalandı' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{tr ? 'Kopyala' : 'Copy'}</span>
                    </>
                  )}
                </button>
              </dd>
            </div>
          </dl>

          {/* Bottom Actions */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onSignOut}
              className="px-5 py-2.5 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-sm font-medium hover:opacity-88 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr ? 'Hesaptan çıkış yap' : 'Sign out'}
            </button>

            <div className="flex items-center gap-5 text-xs text-[var(--mut)]">
              <button
                type="button"
                onClick={() => onOpenLegal('sartlar')}
                className="hover:text-[var(--tx)] underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tr ? 'Kullanım Şartları' : 'Terms of Service'}
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('gizlilik')}
                className="hover:text-[var(--tx)] underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tr ? 'Gizlilik Politikası' : 'Privacy Policy'}
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="shrink-0 border-t border-[var(--bd)] px-6 sm:px-10 py-4 flex items-center justify-between gap-4 text-xs text-[var(--mut)]">
        <span>{tr ? 'Longclaw Hesap Güvenliği' : 'Longclaw Trust & Safety'}</span>
        <span className="tabular-nums">© {new Date().getFullYear()} Longclaw</span>
      </footer>
    </div>
  );
}
