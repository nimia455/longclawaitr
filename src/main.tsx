import { createRoot } from 'react-dom/client';
import './index.css';

// Tier 1 Google Maps Platform demo-key quota defense (registered at module root before React mounts)
if (typeof window !== 'undefined') {
  const gmpWin = window as unknown as {
    gm_authFailure?: () => void;
    __lcGmpConsoleTapInstalled?: boolean;
  };
  gmpWin.gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  if (!gmpWin.__lcGmpConsoleTapInstalled) {
    gmpWin.__lcGmpConsoleTapInstalled = true;
    const origConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      try {
        const msg = args
          .map((arg) => (typeof arg === 'string' ? arg : arg instanceof Error ? arg.message : String(arg)))
          .join(' ');
        if (/OverQuotaMapError|QuotaExceededError/i.test(msg)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      } catch {
        // Ignore logging inspection errors
      }
      origConsoleError.apply(console, args);
    };
  }
}

const isInsideCodePreviewSandbox =
  typeof window !== 'undefined' &&
  ((window as unknown as { __LC_BLOCKED_NESTED_PREVIEW__?: boolean })
    .__LC_BLOCKED_NESTED_PREVIEW__ === true ||
    (window.self !== window.top &&
      (window.origin === 'null' ||
        window.location.origin === 'null' ||
        window.name === 'longclaw-code-preview')));

const rootEl = document.getElementById('root')!;

if (isInsideCodePreviewSandbox) {
  try {
    window.parent.postMessage({ source: 'longclaw-preview-blocked' }, '*');
  } catch {}

  const isDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const isTr =
    typeof document !== 'undefined' &&
    document.documentElement.lang?.toLowerCase().startsWith('tr');

  createRoot(rootEl).render(
    <div
      className={`min-h-screen w-full flex items-center justify-center p-6 font-sans ${
        isDark ? 'bg-black text-white' : 'bg-white text-black'
      }`}
    >
      <div
        className={`max-w-sm w-full rounded-2xl border p-6 text-center space-y-2 ${
          isDark ? 'border-neutral-800 bg-neutral-950' : 'border-neutral-200 bg-neutral-50'
        }`}
      >
        <h2 className="text-sm font-semibold">
          {isTr ? 'Önizleme dışına yönlendirme engellendi' : 'Preview navigation blocked'}
        </h2>
        <p className={`text-xs leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
          {isTr
            ? 'Bu kod geçersiz bir rotaya veya üst uygulamaya yönlenmeye çalıştı. Önizlemeyi sıfırlamak için yeniden çalıştır.'
            : 'This snippet tried to navigate to an invalid route or the parent app. Click Re-run to reset the preview.'}
        </p>
      </div>
    </div>
  );
} else {
  // Register PWA service worker for Android standalone install & offline shell
  import('virtual:pwa-register')
    .then(({ registerSW }) => {
      registerSW({ immediate: true });
    })
    .catch(() => {
      // Safe fallback when SW is unavailable in restricted contexts
    });

  Promise.all([import('./App.tsx'), import('./components/ErrorBoundary.tsx')]).then(
    ([{ default: App }, { ErrorBoundary }]) => {
      createRoot(rootEl).render(
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      );
    }
  );
}
