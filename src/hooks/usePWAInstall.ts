import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface AndroidLaunchIntent {
  action: 'new' | 'voice' | 'ultracode' | null;
  sharedPrompt: string | null;
  fromAndroidPwa: boolean;
}

export interface LongclawAndroidBridgeApi {
  getAppVersion?: () => string;
  getPackageName?: () => string;
  isNativeApp?: () => boolean;
  isSystemDarkMode?: () => boolean;
  vibrateLight?: () => void;
  shareText?: (title: string, text: string) => void;
}

export interface LongclawDesktopBridgeApi {
  isDesktopApp?: boolean;
  platform?: string;
  version?: string;
  minimize?: () => void;
  toggleMaximize?: () => void;
  openAction?: (action: string) => void;
}

declare global {
  interface Window {
    LongclawAndroid?: LongclawAndroidBridgeApi;
    LongclawDesktop?: LongclawDesktopBridgeApi;
  }
}

export function isRunningInsideNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      Boolean(window.LongclawAndroid?.isNativeApp?.()) ||
      /LongclawAndroid\//i.test(window.navigator.userAgent || '')
    );
  } catch {
    return false;
  }
}

export function isRunningInsideDesktopApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.LongclawDesktop?.isDesktopApp);
  } catch {
    return false;
  }
}

export function triggerNativeAndroidHaptic(): void {
  try {
    window.LongclawAndroid?.vibrateLight?.();
  } catch {}
}

// Module-level store so `beforeinstallprompt` is never missed regardless of when a view mounts
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalInstalled = false;
let globalListenersBound = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((fn) => fn());
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      isRunningInsideNativeAndroidApp() ||
      isRunningInsideDesktopApp() ||
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      document.referrer.startsWith('android-app://')
    );
  } catch {
    return false;
  }
}

function ensureGlobalPwaListeners() {
  if (globalListenersBound || typeof window === 'undefined') return;
  globalListenersBound = true;
  globalInstalled = detectStandalone();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    globalInstalled = true;
    globalDeferredPrompt = null;
    notifySubscribers();
  });

  try {
    const mq = window.matchMedia('(display-mode: standalone)');
    const onChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        globalInstalled = true;
        globalDeferredPrompt = null;
        notifySubscribers();
      }
    };
    mq.addEventListener?.('change', onChange);
  } catch {}
}

// Bind immediately on module load in browser
if (typeof window !== 'undefined') {
  ensureGlobalPwaListeners();
}

export function parseAndroidLaunchIntent(): AndroidLaunchIntent {
  if (typeof window === 'undefined') {
    return { action: null, sharedPrompt: null, fromAndroidPwa: false };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const rawAction = (params.get('action') || '').trim().toLowerCase();
    const action: AndroidLaunchIntent['action'] =
      rawAction === 'new' || rawAction === 'voice' || rawAction === 'ultracode'
        ? rawAction
        : null;

    const shareTitle = (params.get('share_title') || '').trim();
    const shareText = (params.get('share_text') || '').trim();
    const shareUrl = (params.get('share_url') || '').trim();
    const shareParts = [shareTitle, shareText, shareUrl].filter(Boolean);
    const sharedPrompt = shareParts.length > 0 ? shareParts.join('\n') : null;

    const source = (params.get('source') || '').trim().toLowerCase();
    const fromAndroidPwa = source.startsWith('android') || detectStandalone();

    return { action, sharedPrompt, fromAndroidPwa };
  } catch {
    return { action: null, sharedPrompt: null, fromAndroidPwa: false };
  }
}

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [installOutcome, setInstallOutcome] = useState<'idle' | 'accepted' | 'dismissed'>('idle');
  const [platformInfo, setPlatformInfo] = useState(() => {
    if (typeof window === 'undefined') {
      return { isAndroid: false, isIOS: false, isDesktop: true };
    }
    const ua = window.navigator.userAgent.toLowerCase();
    const isAndroid = /android/.test(ua);
    const isIOS =
      /iphone|ipad|ipod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    return { isAndroid, isIOS, isDesktop: !isAndroid && !isIOS };
  });

  useEffect(() => {
    ensureGlobalPwaListeners();
    const ua = window.navigator.userAgent.toLowerCase();
    const isAndroid = /android/.test(ua);
    const isIOS =
      /iphone|ipad|ipod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    setPlatformInfo({ isAndroid, isIOS, isDesktop: !isAndroid && !isIOS });

    const onUpdate = () => setTick((n) => n + 1);
    subscribers.add(onUpdate);
    return () => {
      subscribers.delete(onUpdate);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    if (!globalDeferredPrompt) return false;
    try {
      await globalDeferredPrompt.prompt();
      const { outcome } = await globalDeferredPrompt.userChoice;
      setInstallOutcome(outcome);
      if (outcome === 'accepted') {
        globalInstalled = true;
        globalDeferredPrompt = null;
        notifySubscribers();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  return {
    isInstallable: Boolean(globalDeferredPrompt),
    isInstalled: globalInstalled,
    isAndroid: platformInfo.isAndroid,
    isIOS: platformInfo.isIOS,
    isDesktop: platformInfo.isDesktop,
    installOutcome,
    install,
  };
}
