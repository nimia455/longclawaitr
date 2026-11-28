import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

const isInsideCodePreviewSandbox =
  typeof window !== 'undefined' &&
  window.self !== window.top &&
  window.name === 'longclaw-code-preview';

if (isInsideCodePreviewSandbox) {
  const isDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const isTr =
    typeof document !== 'undefined' &&
    document.documentElement.lang?.toLowerCase().startsWith('tr');

  createRoot(document.getElementById('root')!).render(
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
            ? 'Bu kod parçası geçersiz bir rotaya veya üst uygulamaya yönlenmeye çalıştı. Önizlemeyi sıfırlamak için yeniden çalıştır.'
            : 'This snippet tried to navigate to an invalid route or the parent app. Click Re-run to reset the preview.'}
        </p>
      </div>
    </div>
  );
} else {
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
