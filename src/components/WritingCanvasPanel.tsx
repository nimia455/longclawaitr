import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Eye,
  Languages,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  PenLine,
  Redo2,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { copyTextReliable } from '../lib/clipboard';
import { downloadMarkdownFile } from '../lib/chatExport';
import { Language } from '../lib/i18n';
import { renderMarkdown } from '../lib/markdown';
import { ActivePersonaPayload } from '../lib/personas';

export type CanvasEditAction =
  | 'polish'
  | 'shorten'
  | 'expand'
  | 'formal'
  | 'casual'
  | 'translate'
  | 'bullets'
  | 'custom';

export interface WritingCanvasState {
  sessionId: string;
  messageId: string | null;
  title: string;
  content: string;
  originalContent: string;
}

interface WritingCanvasPanelProps {
  canvas: WritingCanvasState;
  lang: Language;
  isExpanded: boolean;
  activePersona?: ActivePersonaPayload | null;
  projectContext?: {
    name: string;
    instructions?: string;
    docs?: Array<{ name: string; content: string }>;
  } | null;
  onChangeTitle: (nextTitle: string) => void;
  onChangeContent: (nextContent: string) => void;
  onToggleExpand: () => void;
  onClose: () => void;
  onSaveToMessage?: (messageId: string, nextContent: string) => void;
  onSendToChat?: (title: string, content: string) => void;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function deriveCanvasTitle(content: string, fallback: string): string {
  const lines = content.split('\n');
  for (const raw of lines.slice(0, 12)) {
    const line = raw.trim();
    if (!line) continue;
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch && headingMatch[1]) {
      return headingMatch[1].replace(/[*_`~]/g, '').trim().slice(0, 72);
    }
  }
  const cleanFallback = fallback.trim().slice(0, 72);
  return cleanFallback || 'Untitled Draft';
}

export function WritingCanvasPanel({
  canvas,
  lang,
  isExpanded,
  activePersona = null,
  projectContext = null,
  onChangeTitle,
  onChangeContent,
  onToggleExpand,
  onClose,
  onSaveToMessage,
  onSendToChat,
}: WritingCanvasPanelProps) {
  const tr = lang === 'tr';
  const [activeTab, setActiveTab] = useState<'write' | 'preview'>('write');
  const [selection, setSelection] = useState<{ start: number; end: number }>({ start: 0, end: 0 });
  const [customInstruction, setCustomInstruction] = useState('');
  const [isEditingAi, setIsEditingAi] = useState(false);
  const [activeAction, setActiveAction] = useState<CanvasEditAction | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  // Version history stack (snapshots of content for 1-click Undo / Redo across manual & AI edits)
  const [history, setHistory] = useState<string[]>([canvas.content]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const historySessionKeyRef = useRef<string>(canvas.sessionId);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  // Reset history ONLY when a brand-new Canvas session is opened (never on Save to chat)
  useEffect(() => {
    if (canvas.sessionId !== historySessionKeyRef.current) {
      historySessionKeyRef.current = canvas.sessionId;
      setHistory([canvas.content]);
      setHistoryIdx(0);
      setSelection({ start: 0, end: 0 });
      setEditError(null);
      setStatusNotice(null);
    }
  }, [canvas.sessionId, canvas.content]);

  // Seamlessly auto-grow textarea to match content so the entire page scrolls as one paper sheet
  useLayoutEffect(() => {
    if (activeTab !== 'write') return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(360, el.scrollHeight)}px`;
  }, [canvas.content, activeTab, isExpanded]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  const flashStatus = (msg: string) => {
    setStatusNotice(msg);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusNotice(null), 4200);
  };

  const pushHistory = (nextContent: string) => {
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIdx + 1);
      if (sliced[sliced.length - 1] === nextContent) return sliced;
      const appended = [...sliced, nextContent].slice(-30);
      setHistoryIdx(appended.length - 1);
      return appended;
    });
  };

  const canUndo = historyIdx > 0;
  const canRedo = historyIdx < history.length - 1;

  const handleUndo = () => {
    if (!canUndo || isEditingAi) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    onChangeContent(history[nextIdx]);
    setSelection({ start: 0, end: 0 });
  };

  const handleRedo = () => {
    if (!canRedo || isEditingAi) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    onChangeContent(history[nextIdx]);
    setSelection({ start: 0, end: 0 });
  };

  const syncSelectionFromTextarea = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    setSelection((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  };

  const selectedText = useMemo(() => {
    if (selection.end <= selection.start) return '';
    return canvas.content.slice(selection.start, selection.end);
  }, [canvas.content, selection.start, selection.end]);

  const hasSelection = selectedText.trim().length > 0;
  const selectedWordCount = useMemo(() => countWords(selectedText), [selectedText]);
  const totalWordCount = useMemo(() => countWords(canvas.content), [canvas.content]);
  const readMinutes = Math.max(1, Math.ceil(totalWordCount / 220));
  const hasUnsavedChanges =
    Boolean(canvas.messageId) && canvas.content.trim() !== canvas.originalContent.trim();

  const handleManualTextChange = (nextVal: string) => {
    onChangeContent(nextVal);
    // Keep latest history slot synced on typing without spamming 1-char snapshots
    setHistory((prev) => {
      const copy = prev.slice(0, historyIdx + 1);
      if (copy.length === 0) return [nextVal];
      if (Math.abs(nextVal.length - copy[copy.length - 1].length) >= 24) {
        const next = [...copy, nextVal].slice(-30);
        setHistoryIdx(next.length - 1);
        return next;
      }
      copy[copy.length - 1] = nextVal;
      return copy;
    });
  };

  const runAiEdit = async (action: CanvasEditAction, instructionOverride?: string) => {
    if (isEditingAi) return;
    const workingDoc = canvas.content;
    if (!workingDoc.trim()) return;

    const rangeStart = hasSelection ? selection.start : 0;
    const rangeEnd = hasSelection ? selection.end : workingDoc.length;
    const targetSelection = hasSelection ? workingDoc.slice(rangeStart, rangeEnd) : '';
    const cleanInstruction = (instructionOverride ?? customInstruction).trim();

    if (action === 'custom' && !cleanInstruction) return;

    // Ensure current pre-edit state is cleanly saved on the undo stack
    if (history[historyIdx] !== workingDoc) {
      pushHistory(workingDoc);
    }

    setIsEditingAi(true);
    setActiveAction(action);
    setEditError(null);

    try {
      const res = await fetch('/api/canvas/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullDocument: workingDoc,
          selectedText: targetSelection,
          action,
          customInstruction: cleanInstruction,
          lang,
          activePersona,
          projectContext,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data?.text !== 'string' || !data.text.trim()) {
        throw new Error(
          typeof data?.error === 'string'
            ? data.error
            : tr
              ? 'Düzenleme tamamlanamadı.'
              : 'Could not complete the edit.'
        );
      }

      const replacement = data.text;
      let nextDocument: string;
      let nextSelStart = 0;
      let nextSelEnd = 0;

      if (hasSelection) {
        // Preserve leading/trailing whitespace around the user's selection so adjacent paragraphs never collide
        const leadingWs = targetSelection.match(/^\s*/)?.[0] || '';
        const trailingWs = targetSelection.match(/\s*$/)?.[0] || '';
        const spliced = `${leadingWs}${replacement.trim()}${trailingWs}`;
        nextDocument =
          workingDoc.slice(0, rangeStart) + spliced + workingDoc.slice(rangeEnd);
        nextSelStart = rangeStart + leadingWs.length;
        nextSelEnd = nextSelStart + replacement.trim().length;
      } else {
        nextDocument = replacement.trim();
      }

      onChangeContent(nextDocument);
      pushHistory(nextDocument);
      if (action === 'custom') {
        setCustomInstruction('');
      }

      if (hasSelection) {
        setSelection({ start: nextSelStart, end: nextSelEnd });
        requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (el && activeTab === 'write') {
            el.focus();
            el.setSelectionRange(nextSelStart, nextSelEnd);
          }
        });
        flashStatus(
          tr ? 'Seçili bölüm güncellendi.' : 'Selection updated in place.'
        );
      } else {
        setSelection({ start: 0, end: 0 });
        flashStatus(tr ? 'Belge güncellendi.' : 'Document updated.');
      }
    } catch (err: unknown) {
      setEditError(
        err instanceof Error
          ? err.message
          : tr
            ? 'Düzenleme tamamlanamadı.'
            : 'Could not complete the edit.'
      );
    } finally {
      setIsEditingAi(false);
      setActiveAction(null);
    }
  };

  const handleCopy = async () => {
    const ok = await copyTextReliable(canvas.content);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  const handleDownload = () => {
    downloadMarkdownFile(canvas.title || 'longclaw-draft', canvas.content);
    flashStatus(tr ? 'Markdown (.md) olarak indirildi.' : 'Downloaded as Markdown (.md).');
  };

  const handleSaveToMessage = () => {
    if (!canvas.messageId || !onSaveToMessage) return;
    onSaveToMessage(canvas.messageId, canvas.content);
    setSavedFeedback(true);
    flashStatus(tr ? 'Değişiklikler sohbete kaydedildi.' : 'Changes saved to chat.');
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  const quickActions: Array<{
    id: CanvasEditAction;
    label: string;
    Icon?: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'polish', label: tr ? 'İyileştir' : 'Polish', Icon: Sparkles },
    { id: 'shorten', label: tr ? 'Kısalt' : 'Shorten' },
    { id: 'expand', label: tr ? 'Genişlet' : 'Expand' },
    { id: 'formal', label: tr ? 'Resmi' : 'Formal' },
    { id: 'casual', label: tr ? 'Samimi' : 'Casual' },
    { id: 'translate', label: tr ? 'Çevir' : 'Translate', Icon: Languages },
    { id: 'bullets', label: tr ? 'Maddeler' : 'Bullets', Icon: List },
  ];

  const handlePanelKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    const key = e.key.toLowerCase();
    // Intercept Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z only when Canvas has version snapshots
    if (key === 'z' && !e.shiftKey && canUndo && !isEditingAi) {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT') return;
      e.preventDefault();
      handleUndo();
    } else if (((key === 'z' && e.shiftKey) || key === 'y') && canRedo && !isEditingAi) {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT') return;
      e.preventDefault();
      handleRedo();
    }
  };

  return (
    <aside
      aria-label={tr ? 'Etkileşimli Yazı Tuvali' : 'Interactive Writing Canvas'}
      onKeyDown={handlePanelKeyDown}
      className={
        isExpanded
          ? '@container fixed inset-0 z-50 h-[100dvh] flex flex-col bg-[var(--bg)] text-[var(--tx)]'
          : '@container fixed inset-0 z-40 h-[100dvh] lg:h-full lg:static lg:z-auto lg:w-[48%] lg:min-w-[420px] lg:max-w-[780px] flex flex-col bg-[var(--bg)] text-[var(--tx)] lg:border-l border-[var(--bd)] shrink-0'
      }
    >
      {/* Calm Editorial Top Bar */}
      <header className="h-[calc(54px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] px-3 @[520px]:px-4 border-b border-[var(--bd)]/80 bg-[var(--bg)] flex items-center justify-between gap-2 shrink-0 overflow-x-clip">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          <PenLine className="w-4 h-4 text-[var(--editorial-accent)] shrink-0" />
          <span className="text-[13.5px] font-semibold text-[var(--tx)] truncate">
            {tr ? 'Yazı Tuvali' : 'Writing Canvas'}
          </span>
          {projectContext?.name && (
            <span className="hidden @[560px]:inline text-xs text-[var(--mut)] truncate">
              · {projectContext.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 @[520px]:gap-1.5 shrink-0">
          {/* Write / Preview Underline Switch */}
          <div className="h-full flex items-center gap-1 text-xs shrink-0 mr-1">
            <button
              type="button"
              onClick={() => setActiveTab('write')}
              className={`h-8 flex items-center justify-center gap-1.5 px-2 border-b-2 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'write'
                  ? 'border-[var(--editorial-accent)] text-[var(--tx)] font-semibold'
                  : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              <PenLine className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden @[380px]:inline">{tr ? 'Yaz' : 'Write'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`h-8 flex items-center justify-center gap-1.5 px-2 border-b-2 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'preview'
                  ? 'border-[var(--editorial-accent)] text-[var(--tx)] font-semibold'
                  : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden @[380px]:inline">{tr ? 'Önizle' : 'Preview'}</span>
            </button>
          </div>

          {/* Undo / Redo History */}
          <div className="flex items-center gap-0.5 border-l border-[var(--bd)] pl-1.5 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo || isEditingAi}
              title={tr ? 'Geri al' : 'Undo'}
              aria-label={tr ? 'Geri al' : 'Undo'}
              className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer shrink-0"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo || isEditingAi}
              title={tr ? 'Yinele' : 'Redo'}
              aria-label={tr ? 'Yinele' : 'Redo'}
              className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer shrink-0"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Copy */}
          <button
            type="button"
            onClick={handleCopy}
            title={tr ? 'Metni kopyala' : 'Copy text'}
            aria-label={tr ? 'Metni kopyala' : 'Copy text'}
            className="hidden @[440px]:flex w-8 h-8 items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>

          {/* Download Markdown */}
          <button
            type="button"
            onClick={handleDownload}
            title={tr ? 'Markdown (.md) indir' : 'Download Markdown (.md)'}
            aria-label={tr ? 'Markdown (.md) indir' : 'Download Markdown (.md)'}
            className="hidden @[480px]:flex w-8 h-8 items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Expand / Restore */}
          <button
            type="button"
            onClick={onToggleExpand}
            title={isExpanded ? (tr ? 'Küçült' : 'Restore') : tr ? 'Tam ekran' : 'Expand'}
            aria-label={isExpanded ? (tr ? 'Küçült' : 'Restore') : tr ? 'Tam ekran' : 'Expand'}
            className="hidden lg:flex w-8 h-8 items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
          >
            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Close */}
          <button
            type="button"
            onClick={onClose}
            title={tr ? 'Tuvali kapat' : 'Close canvas'}
            aria-label={tr ? 'Tuvali kapat' : 'Close canvas'}
            className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-xl text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] active:scale-[0.96] transition-all cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Contextual Selection Edit Bar — appears smoothly whenever user highlights text in Write mode */}
      {activeTab === 'write' && hasSelection && (
        <div className="px-4 sm:px-6 py-2.5 border-b border-[var(--bd)]/80 bg-[var(--surf)]/85 space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
              <span className="font-medium text-[var(--tx)] truncate">
                {tr
                  ? `${selectedWordCount} kelime seçili`
                  : `${selectedWordCount} word${selectedWordCount === 1 ? '' : 's'} selected`}
              </span>
              <span className="text-[var(--mut)] hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-[var(--mut)] hidden sm:inline truncate">
                {tr ? 'Yalnızca bu bölümü yerinde düzenle' : 'Edit just this passage in place'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelection({ start: 0, end: 0 })}
              className="text-[11px] font-medium text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer shrink-0"
            >
              {tr ? 'Seçimi kaldır' : 'Clear'}
            </button>
          </div>

          {/* Horizontal scrollable one-click actions */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {quickActions.map(({ id, label, Icon }) => {
              const busy = isEditingAi && activeAction === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={isEditingAi}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void runAiEdit(id)}
                  className="inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-0 px-2.5 py-1 rounded-lg border border-[var(--bd)] bg-[var(--card)] hover:bg-[var(--bg)] text-xs font-medium text-[var(--tx)] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
                >
                  {busy ? (
                    <Loader2 className="w-3 h-3 animate-spin text-[var(--editorial-accent)]" />
                  ) : Icon ? (
                    <Icon className="w-3 h-3 text-[var(--editorial-accent)]" />
                  ) : null}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Editorial Writing / Preview Surface */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 py-6 sm:py-8">
        <div className="max-w-[66ch] mx-auto space-y-4">
          {/* Editable Document Title */}
          <input
            type="text"
            value={canvas.title}
            onChange={(e) => onChangeTitle(e.target.value)}
            maxLength={96}
            placeholder={tr ? 'Belge başlığı…' : 'Document title…'}
            aria-label={tr ? 'Belge başlığı' : 'Document title'}
            className="w-full bg-transparent border-0 outline-none font-display text-2xl sm:text-[1.75rem] font-medium tracking-[-0.025em] leading-tight text-[var(--tx)] placeholder:text-[var(--mut)]/60"
          />

          {/* Quiet Unboxed Editorial Metadata + Mobile Copy/Download Fallback */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mut)] pb-3 border-b border-[var(--bd)]/70">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span className="tabular-nums">
                {tr ? `${totalWordCount} kelime` : `${totalWordCount} words`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {tr ? `~${readMinutes} dk okuma` : `~${readMinutes} min read`}
              </span>
              {history.length > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {tr
                      ? `Sürüm ${historyIdx + 1}/${history.length}`
                      : `Draft ${historyIdx + 1}/${history.length}`}
                  </span>
                </>
              )}
              {activeTab === 'write' && !hasSelection && totalWordCount > 0 && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline">
                    ·
                  </span>
                  <span className="hidden sm:inline">
                    {tr
                      ? 'Yerinde düzenlemek için herhangi bir bölümü seç'
                      : 'Highlight any passage to rewrite in place'}
                  </span>
                </>
              )}
            </div>

            {/* Compact Copy & Download controls for narrow viewports where header icons collapse */}
            <div className="flex @[480px]:hidden items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="@[440px]:hidden inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                aria-label={tr ? 'Metni kopyala' : 'Copy text'}
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? (tr ? 'Kopyalandı' : 'Copied') : tr ? 'Kopyala' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                aria-label={tr ? 'Markdown (.md) indir' : 'Download Markdown (.md)'}
              >
                <Download className="w-3.5 h-3.5" />
                <span>.md</span>
              </button>
            </div>
          </div>

          {activeTab === 'write' ? (
            <textarea
              ref={textareaRef}
              value={canvas.content}
              onChange={(e) => handleManualTextChange(e.target.value)}
              onSelect={syncSelectionFromTextarea}
              onMouseUp={syncSelectionFromTextarea}
              onKeyUp={syncSelectionFromTextarea}
              onTouchEnd={() => window.setTimeout(syncSelectionFromTextarea, 40)}
              placeholder={
                tr
                  ? 'Buraya yazmaya başla ya da bir sohbet yanıtını tuvale aç…'
                  : 'Start drafting here, or open any chat reply in Canvas…'
              }
              spellCheck
              className="w-full min-h-[360px] overflow-hidden bg-transparent border-0 outline-none resize-none text-[15.5px] sm:text-[15px] leading-[1.82] text-[var(--tx)] placeholder:text-[var(--mut)]/65 font-soft selection:bg-[var(--editorial-accent-soft)] selection:text-[var(--tx)] pb-8"
            />
          ) : (
            <div className="prose-longclaw text-[15px] leading-[1.8] text-[var(--tx)] space-y-3 pb-10">
              {canvas.content.trim() ? (
                renderMarkdown(canvas.content, {
                  lang,
                  enablePreviewButtons: false,
                })
              ) : (
                <p className="text-sm text-[var(--mut)] italic">
                  {tr ? 'Henüz önizlenecek metin yok.' : 'Nothing to preview yet.'}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Status / Error Feedback Strip */}
      {(statusNotice || editError) && (
        <div className="px-4 sm:px-6 py-2 border-t border-[var(--bd)]/75 bg-[var(--surf)]/65 flex items-center justify-between gap-2 text-xs shrink-0">
          <span className={editError ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--tx)]'}>
            {editError || statusNotice}
          </span>
          {!editError && canUndo && (
            <button
              type="button"
              onClick={handleUndo}
              className="text-xs font-medium text-[var(--editorial-accent)] hover:underline cursor-pointer shrink-0"
            >
              {tr ? 'Geri al' : 'Undo'}
            </button>
          )}
        </div>
      )}

      {/* Calm Bottom AI Edit & Save Dock */}
      <div className="px-4 sm:px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-[var(--bd)]/80 bg-[var(--bg)] space-y-2.5 shrink-0">
        {/* Whole-Document Quick Actions when nothing is highlighted */}
        {!hasSelection && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {quickActions.slice(0, 6).map(({ id, label, Icon }) => {
              const busy = isEditingAi && activeAction === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={isEditingAi || !canvas.content.trim()}
                  onClick={() => void runAiEdit(id)}
                  className="inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-0 px-2.5 py-1 rounded-lg border border-[var(--bd)]/85 bg-[var(--card)]/75 hover:bg-[var(--surf)] text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-35 disabled:pointer-events-none"
                >
                  {busy ? (
                    <Loader2 className="w-3 h-3 animate-spin text-[var(--editorial-accent)]" />
                  ) : Icon ? (
                    <Icon className="w-3 h-3" />
                  ) : null}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Custom AI Edit Prompt + Save / Send Action */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAiEdit('custom');
          }}
          className="flex items-center gap-2"
        >
          <div className="flex-1 min-w-0 flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--bd)] bg-[var(--card)] focus-within:border-[var(--editorial-accent)] transition-colors">
            <input
              type="text"
              value={customInstruction}
              onChange={(e) => setCustomInstruction(e.target.value)}
              disabled={isEditingAi}
              maxLength={600}
              placeholder={
                hasSelection
                  ? tr
                    ? 'Seçili bölüm için özel talimat yaz…'
                    : 'Ask Longclaw to edit this selection…'
                  : tr
                    ? 'Tüm belge için düzenleme talimatı yaz…'
                    : 'Ask Longclaw to edit this document…'
              }
              className="flex-1 min-w-0 bg-transparent border-0 outline-none text-sm sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] min-h-[30px]"
            />
            <button
              type="submit"
              disabled={isEditingAi || !customInstruction.trim() || !canvas.content.trim()}
              aria-label={tr ? 'Düzenlemeyi uygula' : 'Apply edit'}
              className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg bg-[var(--tx)] text-[var(--bg)] hover:opacity-85 disabled:opacity-30 flex items-center justify-center transition-opacity cursor-pointer shrink-0"
            >
              {isEditingAi && activeAction === 'custom' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {canvas.messageId && onSaveToMessage ? (
            <button
              type="button"
              onClick={handleSaveToMessage}
              disabled={!hasUnsavedChanges && !savedFeedback}
              className="btn-3d-primary min-h-[40px] sm:min-h-[36px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {savedFeedback
                  ? tr
                    ? 'Kaydedildi'
                    : 'Saved'
                  : tr
                    ? 'Sohbete kaydet'
                    : 'Save to chat'}
              </span>
            </button>
          ) : onSendToChat ? (
            <button
              type="button"
              onClick={() => onSendToChat(canvas.title, canvas.content)}
              disabled={!canvas.content.trim()}
              className="btn-3d-soft min-h-[40px] sm:min-h-[36px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-35"
              title={tr ? 'Taslağı sohbete aktar' : 'Send draft to chat'}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tr ? 'Sohbete aktar' : 'Send to chat'}</span>
            </button>
          ) : null}
        </form>
      </div>
    </aside>
  );
}
