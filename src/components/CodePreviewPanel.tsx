import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Maximize2,
  Minimize2,
  Monitor,
  RotateCw,
  Smartphone,
  Terminal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { buildPreviewDocument, normalizeCodeLanguage } from '../lib/codeRunner';
import { copyTextReliable } from '../lib/clipboard';
import { Language, TRANSLATIONS } from '../lib/i18n';

interface ConsoleEntry {
  id: string;
  level: 'log' | 'info' | 'warn' | 'error';
  text: string;
}

interface CodePreviewPanelProps {
  code: string;
  language: string;
  siblingCss?: string;
  siblingJs?: string;
  theme: 'light' | 'dark';
  lang: Language;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
  isStreaming?: boolean;
  onFixError?: (payload: { errorText: string; code: string; language: string }) => void;
}

function hashPreviewContent(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function CodePreviewPanel({
  code,
  language,
  siblingCss,
  siblingJs,
  theme,
  lang,
  isExpanded,
  onToggleExpand,
  onClose,
  isStreaming = false,
  onFixError,
}: CodePreviewPanelProps) {
  const cp = TRANSLATIONS[lang].chat.codePreview;
  const normalizedLang = normalizeCodeLanguage(language, code) || language || 'code';

  const [runCounter, setRunCounter] = useState(0);
  const contentHash = useMemo(
    () => hashPreviewContent(`${code}\0${siblingCss || ''}\0${siblingJs || ''}`),
    [code, siblingCss, siblingJs]
  );
  const runId = useMemo(
    () => `lc-run-${runCounter}-${normalizedLang}-${contentHash}`,
    [runCounter, normalizedLang, contentHash]
  );

  const previewDoc = useMemo(
    () =>
      buildPreviewDocument({
        code,
        language: normalizedLang,
        runId,
        theme,
        siblingCss,
        siblingJs,
      }),
    [code, normalizedLang, runId, theme, siblingCss, siblingJs]
  );

  const [activeTab, setActiveTab] = useState<'preview' | 'code'>('preview');
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop');
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [consoleOpen, setConsoleOpen] = useState<boolean>(previewDoc.isConsoleFirst);
  const [copied, setCopied] = useState(false);
  const [navigationBlocked, setNavigationBlocked] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const iframeLoadCountRef = useRef(0);

  // Reset console, load counter, and navigation guard whenever target code/run/tab changes
  useEffect(() => {
    setConsoleLogs([]);
    setConsoleOpen(previewDoc.isConsoleFirst);
    setNavigationBlocked(false);
    iframeLoadCountRef.current = 0;
  }, [runId, previewDoc.isConsoleFirst]);

  useEffect(() => {
    if (activeTab === 'preview') {
      iframeLoadCountRef.current = 0;
    }
  }, [activeTab]);

  // Receive console, error, and navigation-guard messages strictly from our sandboxed preview iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!iframeRef.current?.contentWindow || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = event.data;
      if (!data) return;

      if (data.source === 'longclaw-preview-blocked') {
        setNavigationBlocked(true);
        setConsoleOpen(true);
        setConsoleLogs((prev) => [
          ...prev.slice(-99),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            level: 'error',
            text:
              lang === 'tr'
                ? 'Önizleme kodu üst uygulamaya veya geçersiz bir rotaya yönlenmeye çalıştı ve engellendi.'
                : 'Preview snippet attempted to navigate to an invalid route or the parent app and was blocked.',
          },
        ]);
        return;
      }

      if (data.source !== 'longclaw-preview' || data.runId !== runId) return;
      if (data.type === 'ready') return;

      const level: ConsoleEntry['level'] =
        data.level === 'warn' || data.level === 'error' || data.level === 'info'
          ? data.level
          : 'log';

      setConsoleLogs((prev) => [
        ...prev.slice(-99),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          level,
          text: String(data.text || ''),
        },
      ]);

      if (level === 'error') {
        setConsoleOpen(true);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [runId, lang]);

  const handleCopy = async () => {
    const ok = await copyTextReliable(code);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([previewDoc.downloadContent], {
      type: `${previewDoc.mimeType};charset=utf-8`,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = previewDoc.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const errorEntries = consoleLogs.filter((l) => l.level === 'error');
  const errorCount = errorEntries.length;

  const handleFixWithAI = () => {
    if (!onFixError || errorEntries.length === 0 || isStreaming) return;
    const uniqueErrors = Array.from(new Set(errorEntries.map((e) => e.text.trim()).filter(Boolean)))
      .slice(0, 6)
      .join('\n');
    onFixError({
      errorText: uniqueErrors || 'Runtime error in preview',
      code,
      language: normalizedLang,
    });
  };

  return (
    <div
      className={
        isExpanded
          ? '@container fixed inset-0 z-50 h-[100dvh] flex flex-col bg-[var(--bg)] text-[var(--tx)]'
          : '@container fixed inset-0 z-40 h-[100dvh] lg:h-full lg:static lg:z-auto lg:w-[48%] lg:min-w-[400px] lg:max-w-[740px] flex flex-col bg-[var(--bg)] text-[var(--tx)] lg:border-l border-[var(--bd)] shrink-0'
      }
    >
      {/* Panel Header */}
      <header className="h-[calc(54px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] px-2.5 @[520px]:px-4 border-b border-[var(--bd)]/80 bg-[var(--bg)] flex items-center justify-between gap-1.5 @[520px]:gap-2 shrink-0 overflow-x-clip">
        <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
          <span className="hidden @[620px]:inline text-[14px] font-medium text-[var(--tx)] truncate">
            {cp.liveResultTitle}
          </span>
          <span className="hidden @[620px]:inline text-[var(--mut)] shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-medium uppercase tracking-wide text-[var(--mut)] truncate">
            {normalizedLang}
          </span>
        </div>

        <div className="flex items-center gap-1 @[520px]:gap-1.5 shrink-0">
          {/* Preview / Code Switch */}
          <div className="h-full flex items-center gap-1 text-xs shrink-0 mr-1">
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              title={cp.previewTab}
              aria-label={cp.previewTab}
              className={`h-8 flex items-center justify-center gap-1.5 px-2 border-b-2 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'preview'
                  ? 'border-[var(--code-accent)] text-[var(--tx)] font-semibold'
                  : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden @[400px]:inline">{cp.previewTab}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              title={cp.codeTab}
              aria-label={cp.codeTab}
              className={`h-8 flex items-center justify-center gap-1.5 px-2 border-b-2 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'code'
                  ? 'border-[var(--code-accent)] text-[var(--tx)] font-semibold'
                  : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden @[400px]:inline">{cp.codeTab}</span>
            </button>
          </div>

          {/* Desktop / Mobile Viewport Toggle */}
          {activeTab === 'preview' && !previewDoc.isConsoleFirst && (
            <div className="hidden @[540px]:flex h-8 items-center gap-0.5 border-l border-[var(--bd)] pl-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setViewportMode('desktop')}
                title={cp.desktopView}
                aria-label={cp.desktopView}
                className={`h-7 w-7 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                  viewportMode === 'desktop'
                    ? 'bg-[var(--surf)] text-[var(--tx)]'
                    : 'text-[var(--mut)] hover:text-[var(--tx)]'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewportMode('mobile')}
                title={cp.mobileView}
                aria-label={cp.mobileView}
                className={`h-7 w-7 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                  viewportMode === 'mobile'
                    ? 'bg-[var(--surf)] text-[var(--tx)]'
                    : 'text-[var(--mut)] hover:text-[var(--tx)]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Re-run */}
          <button
            type="button"
            onClick={() => setRunCounter((n) => n + 1)}
            title={cp.rerunTitle}
            aria-label={cp.rerunTitle}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer shrink-0"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          {/* Copy Code */}
          <button
            type="button"
            onClick={handleCopy}
            title={cp.copyCode}
            aria-label={cp.copyCode}
            className="hidden @[460px]:flex w-8 h-8 items-center justify-center rounded-lg hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer shrink-0"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>

          {/* Download */}
          <button
            type="button"
            onClick={handleDownload}
            title={cp.downloadTitle}
            aria-label={cp.downloadTitle}
            className="hidden @[460px]:flex w-8 h-8 items-center justify-center rounded-xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer shrink-0"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Expand / Restore */}
          <button
            type="button"
            onClick={onToggleExpand}
            title={isExpanded ? cp.restoreTitle : cp.expandTitle}
            aria-label={isExpanded ? cp.restoreTitle : cp.expandTitle}
            className="hidden lg:flex w-8 h-8 items-center justify-center rounded-xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer shrink-0"
          >
            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Close */}
          <button
            type="button"
            onClick={onClose}
            title={cp.closeTitle}
            aria-label={cp.closeTitle}
            className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 flex flex-col bg-[var(--bg)] overflow-hidden">
        {activeTab === 'preview' ? (
          <div
            className={`flex-1 min-h-0 flex items-center justify-center overflow-auto ${
              viewportMode === 'mobile' && !previewDoc.isConsoleFirst ? 'p-4 bg-[var(--surf)]/40' : 'p-0'
            }`}
          >
            <div
              className={`h-full transition-all duration-200 bg-[var(--card)] overflow-hidden ${
                viewportMode === 'mobile' && !previewDoc.isConsoleFirst
                  ? 'w-[390px] max-w-full rounded-xl border border-[var(--bd)]'
                  : 'w-full'
              }`}
            >
              {navigationBlocked ? (
                <div className="w-full h-full flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--tx)]">
                  <div className="max-w-sm w-full rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-6 text-center space-y-3">
                    <h3 className="text-sm font-semibold">
                      {lang === 'tr'
                        ? 'Önizleme dışına yönlendirme engellendi'
                        : 'Preview navigation blocked'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--mut)]">
                      {lang === 'tr'
                        ? 'Bu kod parçası hata verdi veya başka bir sayfaya yönlenmeye çalıştı. Önizlemeyi sıfırlamak için yeniden çalıştır.'
                        : 'This code snippet errored or tried to navigate away from the sandbox. Click Re-run to reset the preview.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setNavigationBlocked(false);
                        setRunCounter((n) => n + 1);
                      }}
                      className="btn-3d-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>{cp.rerunTitle}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <iframe
                  ref={iframeRef}
                  key={runId}
                  name="longclaw-code-preview"
                  title={`${cp.liveResultTitle} (${normalizedLang})`}
                  srcDoc={previewDoc.srcDoc}
                  sandbox="allow-scripts allow-forms allow-modals"
                  referrerPolicy="no-referrer"
                  onLoad={() => {
                    iframeLoadCountRef.current += 1;
                    // Any load after the initial srcDoc mount means the preview attempted to navigate away
                    if (iframeLoadCountRef.current > 1) {
                      setNavigationBlocked(true);
                      setConsoleOpen(true);
                      setConsoleLogs((prev) => [
                        ...prev.slice(-99),
                        {
                          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                          level: 'error',
                          text:
                            lang === 'tr'
                              ? 'Önizleme içi sayfa yönlendirmesi engellendi.'
                              : 'Page navigation inside the preview iframe was blocked.',
                        },
                      ]);
                    }
                  }}
                  className="w-full h-full border-0 bg-[var(--card)]"
                />
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-auto p-4 bg-[var(--card)]">
            <pre className="text-xs font-mono leading-relaxed text-[var(--tx)] whitespace-pre-wrap break-words">
              <code>{code}</code>
            </pre>
          </div>
        )}

        {/* Console Output Drawer + Mobile Copy/Download Controls */}
        <div className="border-t border-[var(--bd)] bg-[var(--card)] pb-[env(safe-area-inset-bottom)] shrink-0">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:py-2 text-xs">
            <button
              type="button"
              onClick={() => setConsoleOpen((o) => !o)}
              className="flex items-center gap-2 font-medium text-[var(--tx)] hover:opacity-80 cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5 text-[var(--mut)]" />
              <span>{cp.consoleTab}</span>
              {consoleLogs.length > 0 && (
                <span
                  className={`tabular-nums text-[11px] ${
                    errorCount > 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-[var(--mut)]'
                  }`}
                >
                  · {consoleLogs.length}
                  {errorCount > 0 ? ` (${errorCount} err)` : ''}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2">
              {errorCount > 0 && onFixError && (
                <button
                  type="button"
                  onClick={handleFixWithAI}
                  disabled={isStreaming}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Wrench className="w-3 h-3 shrink-0" />
                  <span>{lang === 'tr' ? 'Yapay zekâ ile düzelt' : 'Fix with AI'}</span>
                </button>
              )}
              {consoleOpen && consoleLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConsoleLogs([])}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{cp.clearConsole}</span>
                </button>
              )}

              {/* Compact-width Copy & Download actions (shown whenever panel is narrower than 460px) */}
              <div className="flex @[460px]:hidden items-center gap-1 border-l border-[var(--bd)] pl-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  title={cp.copyCode}
                  aria-label={cp.copyCode}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span className="text-[11px] font-medium">
                    {copied ? (lang === 'tr' ? 'Kopyalandı' : 'Copied') : (lang === 'tr' ? 'Kopyala' : 'Copy')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  title={cp.downloadTitle}
                  aria-label={cp.downloadTitle}
                  className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {consoleOpen && (
            <div className="max-h-44 overflow-y-auto border-t border-[var(--bd)] bg-[var(--bg)] px-3 py-2 font-mono text-xs space-y-1">
              {consoleLogs.length === 0 ? (
                <p className="text-[var(--mut)] font-sans text-[11px] py-1">{cp.noConsoleOutput}</p>
              ) : (
                consoleLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`py-0.5 whitespace-pre-wrap break-words ${
                      entry.level === 'error'
                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                        : entry.level === 'warn'
                        ? 'text-amber-700 dark:text-amber-400 font-medium'
                        : 'text-[var(--mut)]'
                    }`}
                  >
                    {entry.level === 'error' ? `[ERR] ${entry.text}` : entry.text}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
