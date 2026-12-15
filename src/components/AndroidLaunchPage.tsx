import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Download,
  FolderArchive,
  Globe,
  MessageSquarePlus,
  Mic,
  Monitor,
  Share2,
  Smartphone,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Language } from '../lib/i18n';
import { LongclawLogo } from './Icons';
import { PWAInstallButton } from './PWAInstallButton';
import { AndroidQrCard } from './AndroidQrCard';
import { PcSetupSection } from './PcSetupSection';
import { isRunningInsideNativeAndroidApp, usePWAInstall } from '../hooks/usePWAInstall';
import { copyTextReliable } from '../lib/clipboard';
import { EDITORIAL_EASE, EDITORIAL_VIEWPORT, LIQUID_EASE } from '../lib/motion';

interface AndroidLaunchPageProps {
  lang: Language;
  onBack: () => void;
  onOpenApp: (action?: 'new' | 'voice' | 'ultracode') => void;
  initialPlatform?: 'pc' | 'android';
}

interface AndroidProjectInfo {
  packageId: string;
  versionName: string;
  versionCode: number;
  minSdk: number;
  targetSdk: number;
  language: string;
  gradleVersion: string;
  projectFileCount: number;
  hasPrebuiltApk: boolean;
  prebuiltApkUrl: string | null;
  prebuiltApkBytes: number;
}

type PreviewTab = 'chat' | 'voice' | 'shortcuts' | 'share';
type InstallMethodTab = 'native' | 'android' | 'qr';

export function AndroidLaunchPage({
  lang,
  onBack,
  onOpenApp,
  initialPlatform,
}: AndroidLaunchPageProps) {
  const isTr = lang === 'tr';
  const prefersReducedMotion = useReducedMotion();
  const { isInstallable, isInstalled, isAndroid } = usePWAInstall();
  const isNativeApp = isRunningInsideNativeAndroidApp();

  const [platform, setPlatform] = useState<'pc' | 'android'>(() => {
    if (initialPlatform) return initialPlatform;
    return isAndroid ? 'android' : 'pc';
  });

  useEffect(() => {
    if (initialPlatform) {
      setPlatform(initialPlatform);
    }
  }, [initialPlatform]);

  const [previewTab, setPreviewTab] = useState<PreviewTab>('chat');
  const [installTab, setInstallTab] = useState<InstallMethodTab>(() =>
    isAndroid ? 'android' : 'native'
  );
  const [packageId, setPackageId] = useState('app.longclaw.android');
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [projectInfo, setProjectInfo] = useState<AndroidProjectInfo | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/android/info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AndroidProjectInfo | null) => {
        if (active && data) {
          setProjectInfo(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const liveOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://longclaw.vercel.app';
  const liveHost =
    typeof window !== 'undefined' ? window.location.host : 'longclaw.vercel.app';
  const androidInstallUrl = `${liveOrigin}/app?source=android_qr`;
  const manifestUrl = `${liveOrigin}/manifest.webmanifest`;

  const sanitizedPackageId = useMemo(() => {
    const cleaned = packageId
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, '');
    return /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(cleaned)
      ? cleaned
      : 'app.longclaw.android';
  }, [packageId]);

  const projectZipDownloadUrl = useMemo(() => {
    const params = new URLSearchParams({
      url: liveOrigin,
      packageId: sanitizedPackageId,
    });
    return `/api/android/download-project?${params.toString()}`;
  }, [liveOrigin, sanitizedPackageId]);

  const gradleBuildCommands = useMemo(
    () =>
      `# 1. Unzip longclaw-android-1.3.0.zip & open in Android Studio\n#    or build an installable APK directly via Gradle:\ncd longclaw-android-1.3.0\ngradle assembleDebug -PLONGCLAW_APP_URL="${liveOrigin}"\n\n# APK output:\n# app/build/outputs/apk/debug/app-debug.apk`,
    [liveOrigin]
  );

  const handleCopyTwaCommands = async () => {
    const ok = await copyTextReliable(gradleBuildCommands);
    if (ok) {
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    }
  };

  const handleDownloadTwaManifest = () => {
    const twaConfig = {
      packageId: sanitizedPackageId,
      host: liveHost,
      name: 'Longclaw',
      launcherName: 'Longclaw',
      display: 'standalone',
      themeColor: '#000000',
      themeColorDark: '#000000',
      navigationColor: '#000000',
      navigationColorDark: '#000000',
      navigationDividerColor: '#1A1A1A',
      navigationDividerColorDark: '#1A1A1A',
      backgroundColor: '#FFFFFF',
      enableNotifications: false,
      startUrl: '/app?source=android_twa',
      iconUrl: `${liveOrigin}/icon-512.png`,
      maskableIconUrl: `${liveOrigin}/pwa-maskable-512x512.png`,
      splashScreenFadeOutDuration: 260,
      signingKey: {
        path: './android.keystore',
        alias: 'longclaw',
      },
      appVersionName: '1.3.0',
      appVersionCode: 130,
      shortcuts: [
        {
          name: 'New Chat',
          shortName: 'New Chat',
          url: `${liveOrigin}/app?action=new`,
          chosenIconUrl: `${liveOrigin}/icon-192.png`,
        },
        {
          name: 'Voice Companion',
          shortName: 'Voice',
          url: `${liveOrigin}/app?action=voice`,
          chosenIconUrl: `${liveOrigin}/icon-192.png`,
        },
        {
          name: 'UltraCode 1.1',
          shortName: 'UltraCode',
          url: `${liveOrigin}/app?action=ultracode`,
          chosenIconUrl: `${liveOrigin}/icon-192.png`,
        },
      ],
      generatorApp: 'longclaw-android-launch',
      webManifestUrl: manifestUrl,
      fallbackType: 'customtabs',
      enableSiteSettingsShortcut: true,
      isChromeOSOnly: false,
      orientation: 'portrait-primary',
    };

    const blob = new Blob([JSON.stringify(twaConfig, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'twa-manifest.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const pillars = isTr
    ? [
        {
          num: '01',
          title: 'Tam ekran Android kabuğu',
          desc: 'Tarayıcı adres çubuğu olmadan açılır; sistem durum çubuğu ve hareket çubuğuyla tam uyum sağlar.',
        },
        {
          num: '02',
          title: 'Ana ekran kısayolları',
          desc: 'Longclaw simgesine basılı tutarak Yeni Sohbet, Sesli Eşlikçi veya UltraCode 1.1’i tek dokunuşla başlat.',
        },
        {
          num: '03',
          title: 'Android Paylaş menüsü',
          desc: 'Chrome veya diğer uygulamalardan metin ve bağlantı paylaşıp doğrudan Longclaw sohbetine aktar.',
        },
        {
          num: '04',
          title: 'Google Play TWA uyumlu',
          desc: 'Dijital Varlık Bağlantıları ve hazır twa-manifest.json çıktısıyla dakikalar içinde imzalı APK/AAB üret.',
        },
      ]
    : [
        {
          num: '01',
          title: 'Standalone Android shell',
          desc: 'Launches edge-to-edge without browser chrome, syncing status bars and gesture navigation automatically.',
        },
        {
          num: '02',
          title: 'Home-screen shortcuts',
          desc: 'Long-press the Longclaw icon on Android to jump straight into New Chat, Voice Companion, or UltraCode 1.1.',
        },
        {
          num: '03',
          title: 'Android Share Target',
          desc: 'Share links or excerpts from Chrome and other Android apps directly into a fresh Longclaw prompt.',
        },
        {
          num: '04',
          title: 'Play Store TWA ready',
          desc: 'Includes Digital Asset Links and an instant twa-manifest.json export for signed Android APK/AAB builds.',
        },
      ];

  const compatibilityItems = isTr
    ? [
        { label: 'Yerel uygulama mimarisi', value: `Kotlin · Material 3 · Android SDK ${projectInfo?.targetSdk || 35}` },
        { label: 'Minimum Android sürümü', value: `Android 7.0+ (API ${projectInfo?.minSdk || 24})` },
        { label: 'Derleme sistemi', value: `Gradle ${projectInfo?.gradleVersion || '8.9'} · Android Studio hazır` },
        { label: 'Paket kimliği', value: sanitizedPackageId },
        { label: 'Model ailesi', value: 'Clawing 1.3 Ultra · Pro · Low + UltraCode 1.1' },
        { label: 'Yerel özellikler', value: 'Chrome Custom Tabs OAuth · Paylaş Menüsü · Ses İzni · Kısayollar' },
      ]
    : [
        { label: 'Native architecture', value: `Kotlin · Material 3 · Android SDK ${projectInfo?.targetSdk || 35}` },
        { label: 'Minimum Android OS', value: `Android 7.0+ (API ${projectInfo?.minSdk || 24})` },
        { label: 'Build toolchain', value: `Gradle ${projectInfo?.gradleVersion || '8.9'} · Android Studio & GitHub Actions` },
        { label: 'Package ID', value: sanitizedPackageId },
        { label: 'Model lineup', value: 'Clawing 1.3 Ultra · Pro · Low + UltraCode 1.1' },
        { label: 'Native capabilities', value: 'Custom Tabs OAuth · Share Sheet · Mic Permissions · Shortcuts' },
      ];

  const previewTabs: Array<{ id: PreviewTab; label: string }> = [
    { id: 'chat', label: isTr ? 'Sohbet' : 'Chat' },
    { id: 'voice', label: isTr ? 'Ses' : 'Voice' },
    { id: 'shortcuts', label: isTr ? 'Kısayollar' : 'Shortcuts' },
    { id: 'share', label: isTr ? 'Paylaş' : 'Share' },
  ];

  return (
    <main id="main-content" className="relative z-10">
      {/* Unified Downloads Top Bar: Back + Platform Switcher (PC Setup | Android) */}
      <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-8 sm:pt-12 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isTr ? 'Ana sayfaya dön' : 'Back to overview'}</span>
        </button>

        <div
          role="tablist"
          aria-label={isTr ? 'İndirme platformu seçin' : 'Choose download platform'}
          className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--bd)] bg-[var(--surf)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={platform === 'pc'}
            onClick={() => setPlatform('pc')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              platform === 'pc'
                ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                : 'text-[var(--mut)] hover:text-[var(--tx)]'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>{isTr ? 'PC Kurulumu' : 'PC Setup'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={platform === 'android'}
            onClick={() => setPlatform('android')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              platform === 'android'
                ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                : 'text-[var(--mut)] hover:text-[var(--tx)]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Android</span>
          </button>
        </div>
      </div>

      {platform === 'pc' ? (
        <PcSetupSection lang={lang} onOpenApp={onOpenApp} />
      ) : (
        <>
          {/* HERO: 2-Column Balanced Android Launch Split */}
          <section className="border-b border-[var(--bd)]/80">
            <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 sm:pt-8 pb-16 sm:pb-22">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-stretch">
            {/* Left Copy & Primary Action */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--mut)] mb-4">
                <span>{isTr ? 'Yerel Android Uygulaması' : 'Native Android App'}</span>
                <span aria-hidden="true">·</span>
                <span>Kotlin · SDK {projectInfo?.targetSdk || 35}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">v{projectInfo?.versionName || '1.3.0'}</span>
              </div>

              <h1 className="font-display text-[2.5rem] sm:text-[3.4rem] lg:text-[3.75rem] font-normal tracking-[-0.03em] leading-[1.05] text-[var(--tx)] text-balance">
                {isTr ? 'Longclaw, şimdi gerçek bir Android uygulaması.' : 'Longclaw, built as a real Android app.'}
              </h1>

              <p className="mt-5 text-[15.5px] sm:text-[16.5px] text-[var(--mut)] leading-[1.72] max-w-xl">
                {isTr
                  ? 'Tam teşekküllü Kotlin Android Studio projesi, otomatik APK/AAB derleme hattı ve tek dokunuşla kurulum desteğiyle Clawing 1.3, UltraCode 1.1 ve Sesli Eşlikçi artık Android’de.'
                  : 'Complete native Kotlin Android app project, automated APK/AAB build pipeline, and one-tap device install—bringing Clawing 1.3, UltraCode 1.1, and Voice Companion straight to Android.'}
              </p>

              {/* Single Primary CTA + Quiet Secondary Link */}
              <div className="mt-8 flex flex-wrap items-center gap-5">
                {projectInfo?.hasPrebuiltApk && projectInfo.prebuiltApkUrl ? (
                  <a
                    href={projectInfo.prebuiltApkUrl}
                    download="Longclaw-1.3.0.apk"
                    className="btn-3d-primary inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{isTr ? 'Android APK İndir (1.3.0)' : 'Download Android APK (1.3.0)'}</span>
                  </a>
                ) : isAndroid || isInstallable ? (
                  <PWAInstallButton
                    lang={lang}
                    variant="primary"
                    showInstalledLabel
                    label={
                      isTr ? 'Android Uygulamasını Kur' : 'Install Android App'
                    }
                  />
                ) : (
                  <a
                    href={projectZipDownloadUrl}
                    download="longclaw-android-1.3.0.zip"
                    className="btn-3d-primary inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FolderArchive className="w-4 h-4 shrink-0" />
                    <span>
                      {isTr ? 'Android Projesini İndir (.zip)' : 'Download Android App Project (.zip)'}
                    </span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => onOpenApp('new')}
                  className="group inline-flex items-center gap-1.5 py-2 text-sm font-medium text-[var(--tx)]/80 hover:text-[var(--tx)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="underline underline-offset-4 decoration-[var(--bd)] group-hover:decoration-[var(--tx)] transition-colors">
                    {isTr ? 'Çalışma alanını aç' : 'Open workspace now'}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[var(--mut)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              </div>

              {/* Clean Unboxed Status Metadata */}
              <div className="mt-8 pt-6 border-t border-[var(--bd)]/75 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--mut)]">
                <span>
                  {isNativeApp
                    ? isTr
                      ? 'Durum: Yerel Android uygulamasında çalışıyor'
                      : 'Status: Running inside native Android app'
                    : isInstalled
                      ? isTr
                        ? 'Durum: Bu cihazda kurulu'
                        : 'Status: Installed on this device'
                      : isTr
                        ? `Kotlin proje dosyası hazır (${projectInfo?.projectFileCount || 18} dosya)`
                        : `Native Kotlin project ready (${projectInfo?.projectFileCount || 18} files)`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{sanitizedPackageId}</span>
                <span aria-hidden="true">·</span>
                <span>Android 7.0+</span>
              </div>
            </div>

            {/* Right Column: Interactive Android Device Preview */}
            <div className="lg:col-span-6 flex flex-col items-center justify-center">
              <div className="w-full max-w-[348px] flex flex-col items-center">
                {/* Interactive Mode Switcher above device */}
                <div
                  role="tablist"
                  aria-label={isTr ? 'Android önizleme modları' : 'Android preview screens'}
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

                {/* Crisp Monochrome Android Device Frame */}
                <div className="w-full rounded-[38px] border border-[var(--bd)] bg-[var(--card)] p-2.5 shadow-sm">
                  <div className="relative rounded-[30px] border border-[var(--bd)]/70 bg-[var(--bg)] overflow-hidden flex flex-col min-h-[470px]">
                    {/* Android Status Bar + Punch-Hole Camera */}
                    <div className="px-5 pt-3 pb-2 flex items-center justify-between text-[11px] font-medium tabular-nums text-[var(--mut)]">
                      <span>09:41</span>
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-[var(--tx)]/85"
                        aria-hidden="true"
                      />
                      <span>5G · 100%</span>
                    </div>

                    {/* Dynamic Interactive Android Screen */}
                    <div className="flex-1 px-4 py-3 flex flex-col justify-between">
                      <AnimatePresence mode="wait" initial={false}>
                        {previewTab === 'chat' && (
                          <motion.div
                            key="android-chat"
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                            transition={{ duration: 0.18, ease: LIQUID_EASE }}
                            className="flex-1 flex flex-col justify-between gap-4"
                          >
                            <div>
                              <div className="flex items-center justify-between pb-3 border-b border-[var(--bd)]/70">
                                <div className="flex items-center gap-2">
                                  <LongclawLogo className="w-4 h-4 text-[var(--tx)]" />
                                  <span className="text-xs font-semibold text-[var(--tx)]">
                                    Clawing 1.3 Ultra
                                  </span>
                                </div>
                                <span className="text-[11px] text-[var(--mut)]">
                                  {isTr ? 'Tam ekran' : 'Standalone'}
                                </span>
                              </div>

                              <div className="mt-4 space-y-3.5">
                                <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--surf)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--tx)]">
                                  {isTr
                                    ? 'İstanbul’da hafta sonu hava nasıl, sahilde koşu için en uygun saat hangisi?'
                                    : 'Summarize today’s top tech headlines and pick the best window for an evening run.'}
                                </div>

                                <div className="space-y-2 pr-2">
                                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--mut)]">
                                    <Globe className="w-3 h-3" />
                                    <span>
                                      {isTr
                                        ? 'Canlı web araması · 4 kaynak'
                                        : 'Live web search · 4 sources'}
                                    </span>
                                  </div>
                                  <p className="text-xs leading-[1.65] text-[var(--tx)]">
                                    {isTr
                                      ? 'Cumartesi sabahı parçalı bulutlu ve 15°C; rüzgar hafiflediği için 08:30–10:30 arası koşu için en ideal aralık.'
                                      : 'Skies clear after 17:00 at 16°C with light wind—17:30 to 19:00 is your cleanest window. Two key AI hardware releases are queued below.'}
                                  </p>
                                </div>
                              </div>
                            </div>

                            {/* Thumb-Zone Mobile Composer Bar */}
                            <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] px-3.5 py-2.5 flex items-center justify-between gap-2">
                              <span className="text-xs text-[var(--mut)] truncate">
                                {isTr ? 'Longclaw’a sor veya / yaz…' : 'Ask Longclaw or type /…'}
                              </span>
                              <button
                                type="button"
                                onClick={() => onOpenApp('new')}
                                className="w-8 h-8 rounded-xl bg-[var(--ac)] text-[var(--on)] flex items-center justify-center shrink-0 cursor-pointer"
                                aria-label={isTr ? 'Sohbeti başlat' : 'Open chat'}
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </motion.div>
                        )}

                        {previewTab === 'voice' && (
                          <motion.div
                            key="android-voice"
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                            transition={{ duration: 0.18, ease: LIQUID_EASE }}
                            className="flex-1 flex flex-col items-center justify-between py-6 text-center"
                          >
                            <p className="text-xs font-medium text-[var(--mut)]">
                              {isTr ? 'Sesli Eşlikçi · Dinliyor' : 'Voice Companion · Listening'}
                            </p>

                            {/* Longclaw Signature Minimalist Eyes */}
                            <div className="flex items-center justify-center gap-6 my-6" aria-hidden="true">
                              <motion.div
                                animate={
                                  prefersReducedMotion
                                    ? undefined
                                    : { scaleY: [1, 1.08, 0.14, 1, 1] }
                                }
                                transition={{
                                  duration: 3.6,
                                  repeat: Infinity,
                                  times: [0, 0.42, 0.48, 0.54, 1],
                                }}
                                className="w-11 h-16 rounded-full bg-[var(--tx)]"
                              />
                              <motion.div
                                animate={
                                  prefersReducedMotion
                                    ? undefined
                                    : { scaleY: [1, 1.08, 0.14, 1, 1] }
                                }
                                transition={{
                                  duration: 3.6,
                                  repeat: Infinity,
                                  times: [0, 0.42, 0.48, 0.54, 1],
                                }}
                                className="w-11 h-16 rounded-full bg-[var(--tx)]"
                              />
                            </div>

                            <div className="space-y-3 w-full">
                              <p className="text-xs text-[var(--mut)] leading-relaxed px-3">
                                {isTr
                                  ? '“Yarınki toplantıları özetle ve 20 dakikalık pomodoro başlat.”'
                                  : '“Summarize tomorrow’s calendar and start a 20-minute focus timer.”'}
                              </p>
                              <button
                                type="button"
                                onClick={() => onOpenApp('voice')}
                                className="btn-3d-primary w-full py-2.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                              >
                                <Mic className="w-3.5 h-3.5" />
                                <span>{isTr ? 'Sesli modu dene' : 'Try Voice Companion'}</span>
                              </button>
                            </div>
                          </motion.div>
                        )}

                        {previewTab === 'shortcuts' && (
                          <motion.div
                            key="android-shortcuts"
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                            transition={{ duration: 0.18, ease: LIQUID_EASE }}
                            className="flex-1 flex flex-col justify-center gap-4 py-3"
                          >
                            <p className="text-[11px] text-[var(--mut)] text-center">
                              {isTr
                                ? 'Ana ekranda simgeye basılı tut'
                                : 'Long-press Longclaw on Android home'}
                            </p>

                            {/* Android Long-Press Popover Card */}
                            <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] divide-y divide-[var(--bd)]/75 overflow-hidden">
                              <button
                                type="button"
                                onClick={() => onOpenApp('new')}
                                className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-[var(--surf)] transition-colors cursor-pointer"
                              >
                                <span className="w-8 h-8 rounded-full bg-[var(--surf)] flex items-center justify-center shrink-0">
                                  <MessageSquarePlus className="w-4 h-4 text-[var(--tx)]" />
                                </span>
                                <span className="min-w-0">
                                  <span className="block text-xs font-semibold text-[var(--tx)]">
                                    {isTr ? 'Yeni Sohbet' : 'New Chat'}
                                  </span>
                                  <span className="block text-[11px] text-[var(--mut)]">
                                    Clawing 1.3
                                  </span>
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onOpenApp('voice')}
                                className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-[var(--surf)] transition-colors cursor-pointer"
                              >
                                <span className="w-8 h-8 rounded-full bg-[var(--surf)] flex items-center justify-center shrink-0">
                                  <Mic className="w-4 h-4 text-[var(--tx)]" />
                                </span>
                                <span className="min-w-0">
                                  <span className="block text-xs font-semibold text-[var(--tx)]">
                                    {isTr ? 'Sesli Eşlikçi' : 'Voice Companion'}
                                  </span>
                                  <span className="block text-[11px] text-[var(--mut)]">
                                    {isTr ? 'Eller serbest sohbet' : 'Hands-free talk'}
                                  </span>
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onOpenApp('ultracode')}
                                className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-[var(--surf)] transition-colors cursor-pointer"
                              >
                                <span className="w-8 h-8 rounded-full bg-[var(--surf)] flex items-center justify-center shrink-0">
                                  <Code2 className="w-4 h-4 text-[var(--tx)]" />
                                </span>
                                <span className="min-w-0">
                                  <span className="block text-xs font-semibold text-[var(--tx)]">
                                    UltraCode 1.1
                                  </span>
                                  <span className="block text-[11px] text-[var(--mut)]">
                                    {isTr ? 'Canlı kod ve önizleme' : 'Code & live preview'}
                                  </span>
                                </span>
                              </button>
                            </div>

                            {/* Adaptive Android App Icon */}
                            <div className="flex flex-col items-center gap-1.5 pt-1">
                              <div className="w-13 h-13 rounded-[16px] bg-black text-white flex items-center justify-center shadow-sm border border-[var(--bd)]">
                                <LongclawLogo className="w-7 h-7 text-white" />
                              </div>
                              <span className="text-[11px] font-medium text-[var(--tx)]">
                                Longclaw
                              </span>
                            </div>
                          </motion.div>
                        )}

                        {previewTab === 'share' && (
                          <motion.div
                            key="android-share"
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                            transition={{ duration: 0.18, ease: LIQUID_EASE }}
                            className="flex-1 flex flex-col justify-end gap-4 pt-4"
                          >
                            <div className="rounded-xl border border-[var(--bd)]/75 bg-[var(--surf)]/75 p-3.5 space-y-1">
                              <p className="text-[11px] text-[var(--mut)]">
                                {isTr ? 'Paylaşılan bağlantı' : 'Shared from Chrome'}
                              </p>
                              <p className="text-xs font-medium text-[var(--tx)]">
                                {isTr
                                  ? '2026 Yapay Zekâ Mimari Raporu — Özetle'
                                  : '2026 Systems Architecture Notes — Summarize'}
                              </p>
                            </div>

                            {/* Android Bottom Sheet Mock */}
                            <div className="rounded-t-2xl border border-b-0 border-[var(--bd)] bg-[var(--card)] p-4 space-y-4">
                              <div
                                className="w-9 h-1 rounded-full bg-[var(--bd)] mx-auto"
                                aria-hidden="true"
                              />
                              <div className="flex items-center gap-2 text-xs font-medium text-[var(--tx)]">
                                <Share2 className="w-3.5 h-3.5 text-[var(--mut)]" />
                                <span>{isTr ? 'Şununla paylaş' : 'Share to app'}</span>
                              </div>
                              <div className="grid grid-cols-3 gap-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => onOpenApp('new')}
                                  className="flex flex-col items-center gap-1.5 p-2 rounded-xl bg-[var(--surf)] border border-[var(--tx)]/20 cursor-pointer"
                                >
                                  <span className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center">
                                    <LongclawLogo className="w-5 h-5 text-white" />
                                  </span>
                                  <span className="text-[11px] font-semibold text-[var(--tx)]">
                                    Longclaw
                                  </span>
                                </button>
                                <div className="flex flex-col items-center gap-1.5 p-2 opacity-45">
                                  <span className="w-10 h-10 rounded-xl bg-[var(--surf)] border border-[var(--bd)]" />
                                  <span className="text-[11px] text-[var(--mut)]">
                                    {isTr ? 'Notlar' : 'Notes'}
                                  </span>
                                </div>
                                <div className="flex flex-col items-center gap-1.5 p-2 opacity-45">
                                  <span className="w-10 h-10 rounded-xl bg-[var(--surf)] border border-[var(--bd)]" />
                                  <span className="text-[11px] text-[var(--mut)]">
                                    {isTr ? 'Mesajlar' : 'Messages'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Android System Gesture Pill */}
                    <div className="py-2.5 flex justify-center">
                      <span
                        className="w-24 h-1 rounded-full bg-[var(--tx)]/25"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-COLUMN HAIRLINE CAPABILITY STRIP */}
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

      {/* INTERACTIVE INSTALL & PLAY STORE TWA WORKBENCH */}
      <section className="py-18 sm:py-24 border-b border-[var(--bd)]/75">
        <div className="max-w-6xl mx-auto px-4 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div className="max-w-xl">
              <p className="text-xs font-medium tabular-nums text-[var(--mut)] mb-2">
                <span className="font-semibold text-[var(--editorial-accent)] mr-1.5">01.</span>
                {isTr ? 'Kurulum ve Dağıtım' : 'Install & Distribution'}
              </p>
              <h2 className="font-display text-3xl sm:text-[2.45rem] font-medium tracking-[-0.025em] leading-[1.1] text-balance">
                {isTr
                  ? 'Telefonuna üç saniyede kur ya da Play Store paketi oluştur.'
                  : 'Install on your phone in seconds, or package for Google Play.'}
              </h2>
            </div>

            {/* Clean Segmented Control */}
            <div
              role="tablist"
              aria-label={isTr ? 'Kurulum yöntemleri' : 'Installation methods'}
              className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--bd)] bg-[var(--surf)] self-start md:self-auto"
            >
              {(
                [
                  { id: 'native', label: isTr ? 'Yerel Kotlin / APK' : 'Native Kotlin / APK' },
                  { id: 'android', label: isTr ? 'Anında Kurulum' : 'Instant Install' },
                  { id: 'qr', label: isTr ? 'QR Kod' : 'Scan QR' },
                ] as const
              ).map((tab) => {
                const active = installTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => setInstallTab(tab.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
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
          </div>

          <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-6 sm:p-8">
            <AnimatePresence mode="wait" initial={false}>
              {installTab === 'android' && (
                <motion.div
                  key="method-android"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: LIQUID_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
                >
                  <div className="lg:col-span-5 space-y-4">
                    <div className="w-10 h-10 rounded-xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center">
                      <Smartphone className="w-5 h-5 text-[var(--tx)]" />
                    </div>
                    <h3 className="text-lg font-semibold text-[var(--tx)]">
                      {isTr ? 'Doğrudan Android kurulumu' : 'Direct Android installation'}
                    </h3>
                    <p className="text-sm text-[var(--mut)] leading-relaxed">
                      {isTr
                        ? 'APK indirme veya bilinmeyen kaynak izni gerekmez. Android Chrome’un yerel WebAPK motoru Longclaw’ı uygulama çekmecene ve sistem ayarlarına gerçek bir Android uygulaması olarak ekler.'
                        : 'No sideloading or unknown-source prompts required. Android Chrome’s native WebAPK engine installs Longclaw into your app drawer, launcher shortcuts, and Share Sheet.'}
                    </p>
                    <div className="pt-1">
                      <PWAInstallButton lang={lang} variant="primary" showInstalledLabel />
                    </div>
                  </div>

                  <div className="lg:col-span-7 divide-y divide-[var(--bd)]/75 border-y border-[var(--bd)]/75">
                    {(isTr
                      ? [
                          {
                            step: '01',
                            title: 'Android Chrome’da bu sayfayı aç',
                            desc: 'Aşağıdaki QR kodu okutarak ya da bağlantıyı telefonuna göndererek Longclaw’ı aç.',
                          },
                          {
                            step: '02',
                            title: '“Android Uygulamasını Kur”a dokun',
                            desc: 'Tarayıcı yerel kurulum penceresini açar. Pencere görünmezse Chrome menüsünden (⋮) “Uygulamayı yükle”yi seç.',
                          },
                          {
                            step: '03',
                            title: 'Ana ekrandan tam ekran başlat',
                            desc: 'Longclaw kendi uygulama penceresinde, kısayolları ve Paylaş menüsü hazır şekilde açılır.',
                          },
                        ]
                      : [
                          {
                            step: '01',
                            title: 'Open Longclaw in Android Chrome',
                            desc: 'Scan the QR code or open this link on your Android phone in Chrome, Samsung Internet, or Edge.',
                          },
                          {
                            step: '02',
                            title: 'Tap “Install Android App”',
                            desc: 'Accept the native install sheet—or tap Chrome’s menu (⋮) and choose “Install app”.',
                          },
                          {
                            step: '03',
                            title: 'Launch from your app drawer',
                            desc: 'Longclaw opens edge-to-edge with offline shell caching, home-screen shortcuts, and Share Target.',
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

              {installTab === 'qr' && (
                <motion.div
                  key="method-qr"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: LIQUID_EASE }}
                  className="max-w-2xl"
                >
                  <AndroidQrCard url={androidInstallUrl} lang={lang} size={172} />
                </motion.div>
              )}

              {installTab === 'native' && (
                <motion.div
                  key="method-native"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: LIQUID_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
                >
                  <div className="lg:col-span-5 space-y-4">
                    <h3 className="text-lg font-semibold text-[var(--tx)]">
                      {isTr
                        ? 'Gerçek Kotlin Android Studio Projesi & APK'
                        : 'Real Kotlin Android Studio Project & APK'}
                    </h3>
                    <p className="text-sm text-[var(--mut)] leading-relaxed">
                      {isTr
                        ? 'Edge-to-edge Material 3 kabuk, SplashScreen API, Chrome Custom Tabs Google OAuth, mikrofon/dosya izinleri, yerel Paylaş menüsü ve uyarlanabilir vektör simgelerle eksiksiz Android projesi.'
                        : 'Complete native Android codebase with edge-to-edge Material 3, Android 12+ SplashScreen API, Chrome Custom Tabs OAuth, voice mic permissions, Share Sheet receiver, and adaptive vector icons.'}
                    </p>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="android-package-id"
                        className="block text-xs font-medium text-[var(--mut)]"
                      >
                        {isTr ? 'Android Paket Kimliği' : 'Android Package ID'}
                      </label>
                      <input
                        id="android-package-id"
                        type="text"
                        value={packageId}
                        onChange={(e) => setPackageId(e.target.value)}
                        placeholder="app.longclaw.android"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm text-[var(--tx)] focus:outline-none focus:border-[var(--tx)] transition-colors"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <a
                        href={projectZipDownloadUrl}
                        download="longclaw-android-1.3.0.zip"
                        className="btn-3d-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        <FolderArchive className="w-3.5 h-3.5" />
                        <span>
                          {isTr ? 'Android Studio Projesi (.zip)' : 'Download Android Project (.zip)'}
                        </span>
                      </a>

                      <button
                        type="button"
                        onClick={handleDownloadTwaManifest}
                        className="btn-3d-soft inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>twa-manifest.json</span>
                      </button>

                      <a
                        href="/.well-known/assetlinks.json"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] underline underline-offset-4 transition-colors whitespace-nowrap"
                      >
                        <span>assetlinks.json</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--mut)]">
                        {isTr ? 'Yerel APK Derleme Komutu (Gradle 8.9)' : 'Build Real APK Locally (Gradle 8.9)'}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyTwaCommands}
                        className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        {copiedCmd ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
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
                      <code>{gradleBuildCommands}</code>
                    </pre>

                    <p className="text-xs text-[var(--mut)] leading-relaxed">
                      {isTr
                        ? 'Bilgisayarında Android Studio kurulu değilse, projeyi GitHub’a gönderdiğinde hazır gelen .github/workflows/build-android-apk.yml iş akışı bulutta otomatik olarak indirilebilir .apk ve Google Play .aab dosyalarını derler.'
                        : 'No local Android Studio required—pushing to GitHub triggers the included .github/workflows/build-android-apk.yml workflow to compile downloadable .apk and Play Store .aab artifacts in the cloud automatically.'}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* TECHNICAL SPECIFICATION & COMPATIBILITY LEDGER */}
      <section className="py-18 sm:py-22 bg-[var(--surf)]/55">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-4 space-y-3">
            <p className="text-xs font-medium tabular-nums text-[var(--mut)]">
              <span className="font-semibold text-[var(--editorial-accent)] mr-1.5">02.</span>
              {isTr ? 'Teknik Özellikler' : 'Specifications'}
            </p>
            <h2 className="font-display text-3xl font-medium tracking-[-0.025em] leading-[1.12] text-balance">
              {isTr ? 'Android için tasarlanmış ayrıntılar.' : 'Built with Android details in mind.'}
            </h2>
            <p className="text-sm text-[var(--mut)] leading-relaxed">
              {isTr
                ? 'Hızlı açılış, karanlık/aydınlık sistem çubuğu senkronizasyonu ve tek elle rahat kullanım.'
                : 'Fast cold boot, light and dark system bar sync, and comfortable one-handed thumb navigation.'}
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-[var(--bd)] border-y border-[var(--bd)]">
            {compatibilityItems.map((row) => (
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
      )}
    </main>
  );
}
