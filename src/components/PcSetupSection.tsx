import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Download,
  FolderArchive,
  Globe,
  Laptop,
  Loader2,
  Mic,
  Monitor,
  Terminal,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Language } from '../lib/i18n';
import { LongclawLogo } from './Icons';
import { PWAInstallButton } from './PWAInstallButton';
import { isRunningInsideDesktopApp, usePWAInstall } from '../hooks/usePWAInstall';
import { copyTextReliable } from '../lib/clipboard';
import { downloadWindowsSetupExe } from '../lib/downloadWindowsSetup';
import { EDITORIAL_EASE, EDITORIAL_VIEWPORT, LIQUID_EASE } from '../lib/motion';

interface PcSetupSectionProps {
  lang: Language;
  onOpenApp: (action?: 'new' | 'voice' | 'ultracode') => void;
}

interface DesktopProjectInfo {
  appId: string;
  versionName: string;
  runtime: string;
  platforms: string[];
  globalShortcut: string;
  projectFileCount: number;
  hasPrebuiltWinExe: boolean;
  prebuiltWinExeUrl: string | null;
  prebuiltWinBytes: number;
}

type DesktopPreviewTab = 'workspace' | 'tray' | 'ultracode';
type PcMethodTab = 'windows' | 'electron' | 'maclinux';

export function PcSetupSection({ lang, onOpenApp }: PcSetupSectionProps) {
  const isTr = lang === 'tr';
  const prefersReducedMotion = useReducedMotion();
  const { isInstalled } = usePWAInstall();
  const isDesktopNative = isRunningInsideDesktopApp();

  const [previewTab, setPreviewTab] = useState<DesktopPreviewTab>('workspace');
  const [methodTab, setMethodTab] = useState<PcMethodTab>('windows');
  const [copiedCmd, setCopiedCmd] = useState<'win' | 'mac' | null>(null);
  const [desktopInfo, setDesktopInfo] = useState<DesktopProjectInfo | null>(null);
  const [downloadingExe, setDownloadingExe] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/desktop/info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: DesktopProjectInfo | null) => {
        if (active && data) setDesktopInfo(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const liveOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://longclaw.vercel.app';

  const electronZipUrl = useMemo(
    () => `/api/desktop/download-project?url=${encodeURIComponent(liveOrigin)}`,
    [liveOrigin]
  );

  const handleDownloadWindowsExe = async () => {
    if (downloadingExe) return;
    setDownloadingExe(true);
    setDownloadError(null);
    try {
      const result = await downloadWindowsSetupExe();
      if (!result.ok) {
        setDownloadError(
          isTr
            ? 'Kurulum dosyası doğrulanamadı. Lütfen sayfayı yenileyip tekrar dene.'
            : 'Could not verify the installer file. Please refresh and try again.'
        );
      }
    } finally {
      setDownloadingExe(false);
    }
  };

  const electronWinCommands = useMemo(
    () =>
      `# 1. Unzip longclaw-pc-setup-1.3.0.zip\n# 2. Double-click install-windows.bat  OR  run:\ncd longclaw-pc-setup-1.3.0\nnpm install\nnpm run build:win\n\n# Output: dist-installers/Longclaw-Setup-1.3.0.exe`,
    []
  );

  const electronMacLinuxCommands = useMemo(
    () =>
      `cd longclaw-pc-setup-1.3.0\nnpm install\n\n# macOS Universal (.dmg)\nnpm run build:mac\n\n# Linux (.AppImage & .deb)\nnpm run build:linux`,
    []
  );

  const handleCopy = async (kind: 'win' | 'mac', value: string) => {
    const ok = await copyTextReliable(value);
    if (ok) {
      setCopiedCmd(kind);
      window.setTimeout(() => setCopiedCmd(null), 2000);
    }
  };

  const pillars = isTr
    ? [
        {
          num: '01',
          title: 'Gerçek Windows Setup Sihirbazı',
          desc: 'Longclaw-Setup-1.3.0.exe, Türkçe ve İngilizce destekli gerçek NSIS kurulum sihirbazıyla açılır; klasör ve bileşenleri sen seçersin.',
        },
        {
          num: '02',
          title: 'Yerel Longclaw.exe & Uninstall.exe',
          desc: 'MinGW ile derlenmiş gerçek Win32 Longclaw.exe, çoklu çözünürlüklü simge, Başlat Menüsü ve Windows Ayarlar kaldırıcısı kurar.',
        },
        {
          num: '03',
          title: 'Kendi penceresi ve profili',
          desc: 'Tarayıcı sekmelerinden tamamen bağımsız, görev çubuğuna sabitlenebilir kenarlıksız masaüstü penceresinde çalışır.',
        },
        {
          num: '04',
          title: 'Electron, macOS & Linux hazır',
          desc: 'İstersen tam Electron 34 kaynak paketini (.zip) indirip macOS .dmg ve Linux .AppImage de derleyebilirsin.',
        },
      ]
    : [
        {
          num: '01',
          title: 'Real Windows Setup Wizard',
          desc: 'Longclaw-Setup-1.3.0.exe opens a genuine NSIS Setup Wizard (English & Turkish) with Welcome, Components, Folder, and Finish pages.',
        },
        {
          num: '02',
          title: 'Native Longclaw.exe & Uninstall.exe',
          desc: 'Installs a real compiled Win32 Longclaw.exe, multi-size Longclaw icon, Start Menu shortcuts, longclaw:// links, and native Uninstaller.',
        },
        {
          num: '03',
          title: 'Dedicated desktop window',
          desc: 'Runs in its own isolated profile and borderless taskbar window with zero browser tabs or address bar clutter.',
        },
        {
          num: '04',
          title: 'Electron, macOS & Linux ready',
          desc: 'Also ships with the complete Electron 34 project (.zip) and GitHub Actions matrix builder for .dmg and .AppImage.',
        },
      ];

  const specs = isTr
    ? [
        { label: 'Windows Setup yükleyici', value: 'Longclaw-Setup-1.3.0.exe (NSIS 3 MUI2 · Türkçe & İngilizce)' },
        { label: 'Masaüstü yürütülebilir', value: 'Longclaw.exe (64-bit yerel Win32 · UAC gerektirmez)' },
        { label: 'Windows entegrasyonu', value: 'Masaüstü · Başlat Menüsü · Yüklü Uygulamalar · Uninstall.exe · longclaw://' },
        { label: 'Gömülü simge ve profil', value: 'Çoklu çözünürlüklü Longclaw.ico (16–128px) · Ayrı masaüstü profili' },
        { label: 'Model ailesi', value: 'Clawing 1.3 Ultra · Pro · Low + UltraCode 1.1' },
        { label: 'macOS & Linux paketi', value: 'Electron 34 (.zip) · .dmg · .AppImage · .deb' },
      ]
    : [
        { label: 'Windows Setup installer', value: 'Longclaw-Setup-1.3.0.exe (NSIS 3 MUI2 · English & Turkish)' },
        { label: 'Desktop executable', value: 'Longclaw.exe (64-bit native Win32 · Zero UAC)' },
        { label: 'Windows integration', value: 'Desktop · Start Menu · Installed Apps · Uninstall.exe · longclaw://' },
        { label: 'Icon & runtime', value: 'Multi-size Longclaw.ico (16–128px) · Dedicated standalone profile' },
        { label: 'Model lineup', value: 'Clawing 1.3 Ultra · Pro · Low + UltraCode 1.1' },
        { label: 'macOS & Linux bundle', value: 'Electron 34 (.zip) · .dmg · .AppImage · .deb' },
      ];

  const previewTabs: Array<{ id: DesktopPreviewTab; label: string }> = [
    { id: 'workspace', label: isTr ? 'Çalışma Alanı' : 'Workspace' },
    { id: 'tray', label: isTr ? 'Tepsi & Kısayol' : 'Tray & Hotkey' },
    { id: 'ultracode', label: 'UltraCode 1.1' },
  ];

  return (
    <>
      {/* HERO: 2-Column Balanced PC Setup Split */}
      <section className="border-b border-[var(--bd)]/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 sm:pt-8 pb-16 sm:pb-22">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-stretch">
            {/* Left Copy & Primary Action */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--mut)] mb-4">
                <span>{isTr ? 'PC Masaüstü Kurulumu' : 'PC Desktop Setup'}</span>
                <span aria-hidden="true">·</span>
                <span>Windows · macOS · Linux</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">v{desktopInfo?.versionName || '1.3.0'}</span>
              </div>

              <h1 className="font-display text-[2.5rem] sm:text-[3.4rem] lg:text-[3.75rem] font-normal tracking-[-0.03em] leading-[1.05] text-[var(--tx)] text-balance">
                {isTr ? 'Longclaw, şimdi bilgisayarında.' : 'Longclaw, built for your PC.'}
              </h1>

              <p className="mt-5 text-[15.5px] sm:text-[16.5px] text-[var(--mut)] leading-[1.72] max-w-xl">
                {isTr
                  ? 'Windows 10/11 için gerçek Setup sihirbazına sahip Longclaw-Setup-1.3.0.exe yükleyicisi. Türkçe kurulum ekranıyla klasörü ve kısayolları seç, yerel Longclaw.exe kurulsun ve bitir dediğinde hemen açılsın.'
                  : 'A genuine Windows 10/11 Setup Wizard (Longclaw-Setup-1.3.0.exe). Pick your folder and shortcuts, install the native Longclaw.exe app with Start Menu & Uninstall support, and launch immediately.'}
              </p>

              {/* Single Primary CTA (.exe) + Secondary Electron Project Link */}
              <div className="mt-8 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={handleDownloadWindowsExe}
                  disabled={downloadingExe}
                  className="btn-3d-primary inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-medium cursor-pointer disabled:opacity-65 whitespace-nowrap shrink-0"
                >
                  {downloadingExe ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {downloadingExe
                      ? isTr
                        ? 'Hazırlanıyor...'
                        : 'Preparing setup...'
                      : isTr
                        ? 'Windows Setup İndir (.exe)'
                        : 'Download Windows Setup (.exe)'}
                  </span>
                </button>

                <a
                  href={electronZipUrl}
                  download="longclaw-pc-setup-1.3.0.zip"
                  className="group inline-flex items-center gap-1.5 py-2 text-sm font-medium text-[var(--tx)]/80 hover:text-[var(--tx)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FolderArchive className="w-4 h-4 text-[var(--mut)]" />
                  <span className="underline underline-offset-4 decoration-[var(--bd)] group-hover:decoration-[var(--tx)] transition-colors">
                    {isTr ? 'Electron / macOS / Linux (.zip)' : 'Electron / macOS / Linux (.zip)'}
                  </span>
                </a>
              </div>

              {downloadError && (
                <p className="mt-3 text-xs font-medium text-[var(--tx)] underline underline-offset-4">{downloadError}</p>
              )}

              {/* Clean Unboxed Status Metadata */}
              <div className="mt-8 pt-6 border-t border-[var(--bd)]/75 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--mut)]">
                <span>
                  {isDesktopNative
                    ? isTr
                      ? 'Durum: Longclaw PC uygulamasında çalışıyor'
                      : 'Status: Running inside Longclaw Desktop'
                    : isInstalled
                      ? isTr
                        ? 'Durum: Masaüstü uygulaması kurulu'
                        : 'Status: Desktop app installed'
                      : isTr
                        ? 'Longclaw-Setup-1.3.0.exe · NSIS Kurulum Sihirbazı'
                        : 'Longclaw-Setup-1.3.0.exe · NSIS Setup Wizard'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{isTr ? 'Türkçe & İngilizce' : 'English & Turkish'}</span>
                <span aria-hidden="true">·</span>
                <span>{isTr ? 'Yönetici izni gerektirmez' : 'No admin required'}</span>
              </div>
            </div>

            {/* Right Column: Interactive Desktop App Window Preview */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="w-full flex flex-col items-center">
                <div
                  role="tablist"
                  aria-label={isTr ? 'PC önizleme ekranları' : 'Desktop preview screens'}
                  className="mb-4 inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--bd)] bg-[var(--surf)]"
                >
                  {previewTabs.map((tab) => {
                    const active = previewTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        role="tab"
                        aria-selected={active}
                        type="button"
                        onClick={() => setPreviewTab(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                            : 'text-[var(--mut)] hover:text-[var(--tx)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Crisp Monochrome Desktop Window Mock */}
                <div className="w-full rounded-2xl border border-[var(--bd)] bg-[var(--card)] shadow-sm overflow-hidden flex flex-col min-h-[372px]">
                  {/* Native Desktop Titlebar */}
                  <div className="px-4 py-2.5 border-b border-[var(--bd)]/75 bg-[var(--surf)]/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <LongclawLogo className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                      <span className="text-xs font-medium text-[var(--tx)] truncate">
                        Longclaw 1.3 — Desktop
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--mut)] shrink-0">
                      <kbd className="px-1.5 py-0.5 rounded border border-[var(--bd)] bg-[var(--card)] font-sans tabular-nums text-[10px]">
                        Ctrl+Shift+L
                      </kbd>
                    </div>
                  </div>

                  {/* Window Content */}
                  <div className="flex-1 bg-[var(--bg)] p-4 sm:p-5 flex flex-col justify-between">
                    <AnimatePresence mode="wait" initial={false}>
                      {previewTab === 'workspace' && (
                        <motion.div
                          key="pc-workspace"
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                          transition={{ duration: 0.18, ease: LIQUID_EASE }}
                          className="flex-1 grid grid-cols-12 gap-4"
                        >
                          {/* Mini Sidebar */}
                          <div className="hidden sm:flex sm:col-span-4 flex-col justify-between rounded-xl border border-[var(--bd)]/70 bg-[var(--surf)]/60 p-3">
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-semibold text-[var(--tx)] px-2 py-1">
                                {isTr ? 'Sohbetler' : 'Threads'}
                              </p>
                              {(isTr
                                ? ['Mimari inceleme', 'Q4 bütçe taslağı', 'React Canvas oyunu']
                                : ['Architecture review', 'Q4 launch notes', 'React canvas build']
                              ).map((item, idx) => (
                                <div
                                  key={item}
                                  className={`px-2 py-1.5 rounded-lg text-[11px] truncate ${
                                    idx === 0
                                      ? 'bg-[var(--card)] text-[var(--tx)] font-medium'
                                      : 'text-[var(--mut)]'
                                  }`}
                                >
                                  {item}
                                </div>
                              ))}
                            </div>
                            <span className="text-[10px] text-[var(--mut)] px-2">
                              Clawing 1.3 Ultra
                            </span>
                          </div>

                          {/* Main Chat Area */}
                          <div className="col-span-12 sm:col-span-8 flex flex-col justify-between gap-4">
                            <div className="space-y-3">
                              <div className="ml-auto max-w-[88%] rounded-xl bg-[var(--surf)] px-3.5 py-2 text-xs text-[var(--tx)] leading-relaxed">
                                {isTr
                                  ? 'Son sürüm notlarını özetle ve eksikleri listele.'
                                  : 'Summarize the latest release notes and flag any missing checks.'}
                              </div>
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 text-[11px] text-[var(--mut)]">
                                  <Globe className="w-3 h-3" />
                                  <span>
                                    {isTr ? 'Clawing 1.3 Ultra · 6 kaynak' : 'Clawing 1.3 Ultra · 6 sources'}
                                  </span>
                                </div>
                                <p className="text-xs text-[var(--tx)] leading-[1.68]">
                                  {isTr
                                    ? 'Üç kritik değişiklik tamamlandı: canlı web araması genişletildi, Android & PC masaüstü paketleri hazırlandı ve yanıt süreleri optimize edildi.'
                                    : 'Three release checks passed: live web grounding verified, PC & Android packages configured, and streaming latency trimmed across all 1.3 tiers.'}
                                </p>
                              </div>
                            </div>

                            <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] px-3.5 py-2 flex items-center justify-between gap-2">
                              <span className="text-xs text-[var(--mut)] truncate">
                                {isTr ? 'Herhangi bir şey sor veya / yaz…' : 'Ask anything or type /…'}
                              </span>
                              <button
                                type="button"
                                onClick={() => onOpenApp('new')}
                                className="px-2.5 py-1 rounded-lg bg-[var(--ac)] text-[var(--on)] text-[11px] font-medium cursor-pointer shrink-0"
                              >
                                {isTr ? 'Aç' : 'Open'}
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}

                      {previewTab === 'tray' && (
                        <motion.div
                          key="pc-tray"
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                          transition={{ duration: 0.18, ease: LIQUID_EASE }}
                          className="flex-1 flex flex-col items-center justify-center gap-4 py-2"
                        >
                          <p className="text-xs text-[var(--mut)] text-center">
                            {isTr
                              ? 'Görev çubuğu tepsisinden tek tıkla başlat'
                              : 'Right-click taskbar tray or press Ctrl+Shift+L'}
                          </p>
                          <div className="w-full max-w-xs rounded-xl border border-[var(--bd)] bg-[var(--card)] divide-y divide-[var(--bd)]/75 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => onOpenApp('new')}
                              className="w-full px-4 py-2.5 flex items-center justify-between text-xs hover:bg-[var(--surf)] transition-colors cursor-pointer"
                            >
                              <span className="font-medium text-[var(--tx)]">
                                {isTr ? 'Yeni Sohbet' : 'New Chat'}
                              </span>
                              <span className="text-[11px] text-[var(--mut)]">Ctrl+N</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenApp('voice')}
                              className="w-full px-4 py-2.5 flex items-center justify-between text-xs hover:bg-[var(--surf)] transition-colors cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-2 font-medium text-[var(--tx)]">
                                <Mic className="w-3.5 h-3.5 text-[var(--mut)]" />
                                {isTr ? 'Sesli Eşlikçi' : 'Voice Companion'}
                              </span>
                              <span className="text-[11px] text-[var(--mut)]">Ctrl+Shift+V</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenApp('ultracode')}
                              className="w-full px-4 py-2.5 flex items-center justify-between text-xs hover:bg-[var(--surf)] transition-colors cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-2 font-medium text-[var(--tx)]">
                                <Code2 className="w-3.5 h-3.5 text-[var(--mut)]" />
                                UltraCode 1.1
                              </span>
                              <span className="text-[11px] text-[var(--mut)]">Ctrl+Shift+U</span>
                            </button>
                          </div>
                        </motion.div>
                      )}

                      {previewTab === 'ultracode' && (
                        <motion.div
                          key="pc-ultracode"
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                          transition={{ duration: 0.18, ease: LIQUID_EASE }}
                          className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3"
                        >
                          <div className="rounded-xl border border-[var(--bd)] bg-[var(--surf)]/65 p-3.5 flex flex-col justify-between">
                            <p className="text-[11px] font-semibold text-[var(--tx)] mb-2">
                              UltraCode 1.1 · VisionDepth
                            </p>
                            <pre className="font-mono text-[11px] leading-relaxed text-[var(--tx)]/85 overflow-hidden">
                              <code>{`export function launchDesktop() {\n  return createWindow({\n    shortcut: "Ctrl+Shift+L",\n    sandbox: true,\n  });\n}`}</code>
                            </pre>
                          </div>
                          <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] p-3.5 flex flex-col justify-between">
                            <div className="flex items-center justify-between text-[11px] text-[var(--mut)]">
                              <span>{isTr ? 'Canlı Önizleme' : 'Live Preview'}</span>
                              <span>60 FPS</span>
                            </div>
                            <div className="my-4 space-y-2">
                              <div className="h-2.5 w-3/4 rounded bg-[var(--surf)]" />
                              <div className="h-2.5 w-1/2 rounded bg-[var(--surf)]" />
                              <div className="h-10 w-full rounded-lg border border-[var(--bd)] bg-[var(--surf)]/50" />
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenApp('ultracode')}
                              className="btn-3d-soft w-full py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                            >
                              {isTr ? 'UltraCode’da aç' : 'Open in UltraCode'}
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-COLUMN HAIRLINE PC CAPABILITY STRIP */}
      <section className="border-b border-[var(--bd)]/75 bg-[var(--card)]/78">
        <div className="max-w-6xl mx-auto px-4 sm:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--bd)]/75">
            {pillars.map((pillar, idx) => (
              <motion.div
                key={pillar.num}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={EDITORIAL_VIEWPORT}
                transition={{ duration: 0.42, delay: idx * 0.05, ease: EDITORIAL_EASE }}
                className="py-7 sm:py-8 sm:px-6 first:sm:pl-0 last:sm:pr-0 space-y-2"
              >
                <span className="block text-xs font-medium tabular-nums text-[var(--editorial-accent)]">
                  {pillar.num}
                </span>
                <h2 className="text-[15px] font-semibold tracking-tight text-[var(--tx)]">
                  {pillar.title}
                </h2>
                <p className="text-[13.5px] text-[var(--mut)] leading-[1.65]">{pillar.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* INTERACTIVE PC SETUP & INSTALLER WORKBENCH */}
      <section className="py-18 sm:py-24 border-b border-[var(--bd)]/75">
        <div className="max-w-6xl mx-auto px-4 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div className="max-w-xl">
              <p className="text-xs font-medium tabular-nums text-[var(--mut)] mb-2">
                <span className="font-semibold text-[var(--editorial-accent)] mr-1.5">01.</span>
                {isTr ? 'PC Kurulum Seçenekleri' : 'PC Setup Options'}
              </p>
              <h2 className="font-display text-3xl sm:text-[2.45rem] font-medium tracking-[-0.025em] leading-[1.1] text-balance">
                {isTr
                  ? 'Windows’a tek tıkla kur ya da kendi .exe / .dmg yükleyicini oluştur.'
                  : 'Install on Windows in one click, or compile .exe / .dmg / .AppImage installers.'}
              </h2>
            </div>

            <div
              role="tablist"
              aria-label={isTr ? 'PC kurulum yöntemleri' : 'PC setup methods'}
              className="inline-flex items-center gap-5 border-b border-[var(--bd)] self-start md:self-auto"
            >
              {(
                [
                  { id: 'windows', label: isTr ? 'Windows Kurulumu' : 'Windows Setup' },
                  { id: 'electron', label: isTr ? 'Electron .exe Paketi' : 'Electron .exe Build' },
                  { id: 'maclinux', label: 'macOS & Linux' },
                ] as const
              ).map((tab) => {
                const active = methodTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => setMethodTab(tab.id)}
                    className={`pb-2.5 border-b-2 -mb-[1px] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-[var(--tx)] text-[var(--tx)] font-semibold'
                        : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[var(--bd)] pt-8">
            <AnimatePresence mode="wait" initial={false}>
              {methodTab === 'windows' && (
                <motion.div
                  key="pc-method-windows"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: LIQUID_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
                >
                  <div className="lg:col-span-5 space-y-4">
                    <div className="w-10 h-10 rounded-xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center">
                      <Monitor className="w-5 h-5 text-[var(--tx)]" />
                    </div>
                    <h3 className="text-lg font-semibold text-[var(--tx)]">
                      {isTr ? 'Windows Kurulum Sihirbazı (.exe)' : 'Windows Setup Wizard (.exe)'}
                    </h3>
                    <p className="text-sm text-[var(--mut)] leading-relaxed">
                      {isTr
                        ? 'NSIS 3 Modern UI ile derlenmiş gerçek Windows Setup yükleyicisi. Hoş Geldiniz, Bileşenler, Klasör Seçimi ve Tamamlandı adımlarıyla yerel Longclaw.exe ve Uninstall.exe kurar.'
                        : 'Genuine Windows Setup Wizard compiled with NSIS 3 Modern UI. Guides you through Welcome, Components, Install Folder, and Finish to install native Longclaw.exe and Uninstall.exe.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadWindowsExe}
                        disabled={downloadingExe}
                        className="btn-3d-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-65 whitespace-nowrap"
                      >
                        {downloadingExe ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {downloadingExe
                            ? isTr
                              ? 'Hazırlanıyor...'
                              : 'Preparing...'
                            : isTr
                              ? 'Longclaw-Setup-1.3.0.exe İndir'
                              : 'Download Longclaw-Setup-1.3.0.exe'}
                        </span>
                      </button>
                      <PWAInstallButton
                        lang={lang}
                        variant="soft"
                        showInstalledLabel
                        label={isTr ? 'Tarayıcıdan Kur' : 'Install via Browser'}
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-7 divide-y divide-[var(--bd)]/75 border-y border-[var(--bd)]/75">
                    {(isTr
                      ? [
                          {
                            step: '01',
                            title: 'Longclaw-Setup-1.3.0.exe dosyasını indir',
                            desc: 'Yaklaşık 240 KB boyutunda, Türkçe ve İngilizce destekli gerçek NSIS Windows kurulum sihirbazı.',
                          },
                          {
                            step: '02',
                            title: 'Setup sihirbazından bileşenleri ve klasörü seç',
                            desc: 'Yönetici izni istemeden %LocalAppData%\\Longclaw dizinine yerel Longclaw.exe, simge, Masaüstü & Başlat Menüsü kısayolları ve Uninstall.exe kurar.',
                          },
                          {
                            step: '03',
                            title: 'Bitir’e tıkla — Longclaw 1.3 hemen açılsın',
                            desc: 'Kendi penceresi, Sesli Eşlikçi / UltraCode 1.1 Başlat Menüsü kısayolları ve Windows Ayarlar’dan tek tık kaldırma hazır gelir.',
                          },
                        ]
                      : [
                          {
                            step: '01',
                            title: 'Download Longclaw-Setup-1.3.0.exe',
                            desc: 'Compact (~240 KB) real NSIS 3 Windows Setup Wizard with automatic English & Turkish UI detection.',
                          },
                          {
                            step: '02',
                            title: 'Pick components & install folder in Setup',
                            desc: 'Installs native Longclaw.exe, multi-size Longclaw.ico, Desktop & Start Menu shortcuts, longclaw:// protocol, and Uninstall.exe without admin prompts.',
                          },
                          {
                            step: '03',
                            title: 'Click Finish to launch Longclaw 1.3',
                            desc: 'Opens in its own dedicated standalone desktop window with Start Menu quick-launchers for Voice Companion and UltraCode 1.1.',
                          },
                        ]
                    ).map((item) => (
                      <div key={item.step} className="py-4 flex items-start gap-4">
                        <span className="text-xs font-semibold tabular-nums text-[var(--editorial-accent)] pt-0.5 shrink-0">
                          {item.step}
                        </span>
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-[var(--tx)]">{item.title}</p>
                          <p className="text-xs text-[var(--mut)] leading-relaxed">{item.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {methodTab === 'electron' && (
                <motion.div
                  key="pc-method-electron"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: LIQUID_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
                >
                  <div className="lg:col-span-5 space-y-4">
                    <h3 className="text-lg font-semibold text-[var(--tx)]">
                      {isTr ? 'Yerel Electron 34 PC Yükleyicisi (.exe)' : 'Native Electron 34 PC Installer (.exe)'}
                    </h3>
                    <p className="text-sm text-[var(--mut)] leading-relaxed">
                      {isTr
                        ? 'Sistem tepsisi, global Ctrl+Shift+L kısayolu, Windows Jump List ve özel NSIS Setup (.exe) sihirbazı içeren eksiksiz masaüstü projesi. Pakette tek tık install-windows.bat derleyicisi de bulunur.'
                        : 'Full Electron 34 desktop app with system tray, global Ctrl+Shift+L hotkey, Windows Jump List, and NSIS Setup (.exe) wizard. Includes a one-click install-windows.bat builder.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <a
                        href={electronZipUrl}
                        download="longclaw-pc-setup-1.3.0.zip"
                        className="btn-3d-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        <FolderArchive className="w-3.5 h-3.5" />
                        <span>
                          {isTr ? 'PC Electron Projesi İndir (.zip)' : 'Download PC Project (.zip)'}
                        </span>
                      </a>
                      <button
                        type="button"
                        onClick={() => onOpenApp('new')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] underline underline-offset-4 cursor-pointer whitespace-nowrap"
                      >
                        <span>{isTr ? 'Web’de aç' : 'Open Web App'}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--mut)]">
                        {isTr ? 'Windows .exe Derleme Komutu' : 'Build Windows .exe Installer'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy('win', electronWinCommands)}
                        className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        {copiedCmd === 'win' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[var(--tx)]" />
                            <span>{isTr ? 'Kopyalandı' : 'Copied'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{isTr ? 'Kopyala' : 'Copy'}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <pre className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-4 overflow-x-auto font-mono text-xs leading-relaxed text-[var(--tx)]">
                      <code>{electronWinCommands}</code>
                    </pre>

                    <p className="text-xs text-[var(--mut)] leading-relaxed">
                      {isTr
                        ? 'GitHub deposunda yer alan .github/workflows/build-desktop-setup.yml iş akışı Windows .exe, macOS .dmg ve Linux .AppImage dosyalarını bulutta otomatik derler.'
                        : 'Push to GitHub to run .github/workflows/build-desktop-setup.yml, which automatically compiles Windows .exe, macOS .dmg, and Linux .AppImage installers in the cloud.'}
                    </p>
                  </div>
                </motion.div>
              )}

              {methodTab === 'maclinux' && (
                <motion.div
                  key="pc-method-maclinux"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: LIQUID_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
                >
                  <div className="lg:col-span-5 space-y-4">
                    <div className="flex items-center gap-2">
                      <span className="w-9 h-9 rounded-xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center">
                        <Laptop className="w-4.5 h-4.5 text-[var(--tx)]" />
                      </span>
                      <span className="w-9 h-9 rounded-xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center">
                        <Terminal className="w-4.5 h-4.5 text-[var(--tx)]" />
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold text-[var(--tx)]">
                      {isTr ? 'macOS (.dmg) ve Linux (.AppImage / .deb)' : 'macOS (.dmg) & Linux (.AppImage / .deb)'}
                    </h3>
                    <p className="text-sm text-[var(--mut)] leading-relaxed">
                      {isTr
                        ? 'Aynı Electron PC paketi Apple Silicon & Intel Mac için Universal .dmg, Ubuntu/Debian/Arch için .AppImage ve .deb çıktısı üretir. Ayrıca Safari (macOS Sonoma+) veya Chrome’dan anında Dock’a ekleyebilirsin.'
                        : 'The same Electron PC package compiles Universal .dmg installers for Apple Silicon & Intel Macs plus .AppImage and .deb packages for Linux. You can also install directly from Chrome, Edge, or Safari Dock.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <a
                        href={electronZipUrl}
                        download="longclaw-pc-setup-1.3.0.zip"
                        className="btn-3d-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        <FolderArchive className="w-3.5 h-3.5" />
                        <span>{isTr ? 'PC Paketini İndir (.zip)' : 'Download PC Project (.zip)'}</span>
                      </a>
                    </div>
                  </div>

                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--mut)]">
                        {isTr ? 'macOS & Linux Derleme Komutları' : 'macOS & Linux Build Commands'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy('mac', electronMacLinuxCommands)}
                        className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        {copiedCmd === 'mac' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[var(--tx)]" />
                            <span>{isTr ? 'Kopyalandı' : 'Copied'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{isTr ? 'Kopyala' : 'Copy'}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <pre className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-4 overflow-x-auto font-mono text-xs leading-relaxed text-[var(--tx)]">
                      <code>{electronMacLinuxCommands}</code>
                    </pre>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* PC TECHNICAL SPECIFICATIONS LEDGER */}
      <section className="py-18 sm:py-22 bg-[var(--surf)]/55">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-4 space-y-3">
            <p className="text-xs font-medium tabular-nums text-[var(--mut)]">
              <span className="font-semibold text-[var(--editorial-accent)] mr-1.5">02.</span>
              {isTr ? 'PC Özellikleri' : 'PC Specifications'}
            </p>
            <h2 className="font-display text-3xl font-medium tracking-[-0.025em] leading-[1.12] text-balance">
              {isTr ? 'Masaüstü hızı için tasarlandı.' : 'Engineered for desktop speed.'}
            </h2>
            <p className="text-sm text-[var(--mut)] leading-relaxed">
              {isTr
                ? 'Klavye kısayolları, geniş ekran canlı kod önizleme ve sıfır tarayıcı karmaşası.'
                : 'Keyboard-first navigation, wide split code preview, and zero browser tab clutter.'}
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-[var(--bd)] border-y border-[var(--bd)]">
            {specs.map((row) => (
              <div
                key={row.label}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-6"
              >
                <span className="text-xs font-medium text-[var(--mut)]">{row.label}</span>
                <span className="text-sm font-medium text-[var(--tx)] sm:text-right">
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
