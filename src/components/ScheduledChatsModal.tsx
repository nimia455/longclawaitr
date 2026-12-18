import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Clock,
  Play,
  Pause,
  Trash2,
  Check,
  Pencil,
  MessageSquare,
  CalendarClock,
  Loader2,
  Repeat,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  MODAL_BACKDROP_ENTER,
  MODAL_BACKDROP_EXIT,
  MODAL_SHEET_ENTER,
  MODAL_SHEET_EXIT,
} from '../lib/motion';
import {
  ScheduledTask,
  ScheduledTaskFrequency,
} from '../lib/firebase';
import {
  CHAT_MODELS,
  GUEST_MODELS,
  ChatDepth,
  ChatModelId,
  DEFAULT_CHAT_MODEL,
  clampModelForGuest,
  isUltraCodeModel,
} from '../lib/models';
import { Language } from '../lib/i18n';

interface ScheduledChatsModalProps {
  isOpen: boolean;
  lang: Language;
  tasks: ScheduledTask[];
  runningTaskIds: string[];
  initialPromptDraft?: string;
  defaultModel: ChatModelId;
  defaultDepth: ChatDepth;
  isGuest?: boolean;
  onSaveTask: (
    task: Omit<ScheduledTask, 'userId' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onTogglePause: (task: ScheduledTask) => Promise<void>;
  onRunTaskNow: (task: ScheduledTask) => Promise<void>;
  onOpenChat: (chatId: string) => void;
  onClose: () => void;
}

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatFrequencyLabel(freq: ScheduledTaskFrequency, lang: Language): string {
  const tr = lang === 'tr';
  switch (freq) {
    case 'once':
      return tr ? 'Tek sefer' : 'One-time';
    case 'hourly':
      return tr ? 'Saatlik' : 'Hourly';
    case 'daily':
      return tr ? 'Her gün' : 'Daily';
    case 'weekdays':
      return tr ? 'Hafta içi' : 'Weekdays';
    case 'weekly':
      return tr ? 'Haftalık' : 'Weekly';
  }
}

function formatRunDateTime(ms: number | null | undefined, lang: Language): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  try {
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
}

function formatCountdown(targetMs: number, nowMs: number, lang: Language): string {
  const diff = targetMs - nowMs;
  const tr = lang === 'tr';
  if (diff <= 0) return tr ? 'Çalışmaya hazır' : 'Due now';
  const totalMin = Math.ceil(diff / 60_000);
  if (totalMin < 60) return tr ? `${totalMin} dk sonra` : `in ${totalMin}m`;
  const hrs = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  if (hrs < 24) {
    return tr
      ? remMin > 0
        ? `${hrs} sa ${remMin} dk`
        : `${hrs} sa sonra`
      : remMin > 0
        ? `in ${hrs}h ${remMin}m`
        : `in ${hrs}h`;
  }
  const days = Math.floor(hrs / 24);
  return tr ? `${days} gün sonra` : `in ${days}d`;
}

export function ScheduledChatsModal({
  isOpen,
  lang,
  tasks,
  runningTaskIds,
  initialPromptDraft = '',
  defaultModel,
  defaultDepth,
  isGuest = false,
  onSaveTask,
  onDeleteTask,
  onTogglePause,
  onRunTaskNow,
  onOpenChat,
  onClose,
}: ScheduledChatsModalProps) {
  const tr = lang === 'tr';
  const selectableModels = isGuest ? GUEST_MODELS : CHAT_MODELS;
  const [view, setView] = useState<'list' | 'form'>('list');
  const [editingTask, setEditingTask] = useState<ScheduledTask | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [scheduleType, setScheduleType] = useState<ScheduledTaskFrequency>('daily');
  const [runAtInput, setRunAtInput] = useState('');
  const [model, setModel] = useState<ChatModelId>(
    isGuest ? clampModelForGuest(defaultModel) : defaultModel || DEFAULT_CHAT_MODEL
  );
  const [depth, setDepth] = useState<ChatDepth>(defaultDepth || 'mid');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 20_000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  useEffect(() => {
    if (!armedDeleteId) return;
    const t = window.setTimeout(() => setArmedDeleteId(null), 3500);
    return () => window.clearTimeout(t);
  }, [armedDeleteId]);

  useEffect(() => {
    if (isOpen) {
      setFormError(null);
      setArmedDeleteId(null);
      if (initialPromptDraft.trim()) {
        openCreateForm(initialPromptDraft.trim());
      } else {
        setView('list');
        setEditingTask(null);
      }
    }
  }, [isOpen, initialPromptDraft]);

  const openCreateForm = (prefillPrompt = '') => {
    setEditingTask(null);
    setTitle(prefillPrompt ? prefillPrompt.slice(0, 48) : '');
    setPrompt(prefillPrompt);
    setScheduleType('daily');
    setRunAtInput(toDatetimeLocalValue(Date.now() + 10 * 60_000));
    const nextModel = isGuest
      ? clampModelForGuest(defaultModel)
      : defaultModel || DEFAULT_CHAT_MODEL;
    setModel(nextModel);
    setDepth(defaultDepth === 'vision' && !isUltraCodeModel(nextModel) ? 'mid' : defaultDepth || 'mid');
    setFormError(null);
    setView('form');
  };

  const openEditForm = (task: ScheduledTask) => {
    setEditingTask(task);
    setTitle(task.title);
    setPrompt(task.prompt);
    setScheduleType(task.scheduleType);
    setRunAtInput(
      toDatetimeLocalValue(
        task.nextRunAt > Date.now() ? task.nextRunAt : Date.now() + 10 * 60_000
      )
    );
    const rawTaskModel = (CHAT_MODELS.some((m) => m.id === task.model)
      ? task.model
      : DEFAULT_CHAT_MODEL) as ChatModelId;
    const taskModel = isGuest ? clampModelForGuest(rawTaskModel) : rawTaskModel;
    setModel(taskModel);
    setDepth(task.depth === 'vision' && !isUltraCodeModel(taskModel) ? 'deep' : task.depth);
    setFormError(null);
    setView('form');
  };

  const applyQuickTime = (preset: 'in1m' | 'in1h' | 'tomorrow9') => {
    const now = new Date();
    if (preset === 'in1m') {
      setRunAtInput(toDatetimeLocalValue(now.getTime() + 60_000));
    } else if (preset === 'in1h') {
      setRunAtInput(toDatetimeLocalValue(now.getTime() + 60 * 60_000));
    } else {
      const tmr = new Date(now);
      tmr.setDate(tmr.getDate() + 1);
      tmr.setHours(9, 0, 0, 0);
      setRunAtInput(toDatetimeLocalValue(tmr.getTime()));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setFormError(tr ? 'Lütfen çalıştırılacak istemi yaz.' : 'Please enter a prompt to run.');
      return;
    }
    const parsedTime = runAtInput ? new Date(runAtInput).getTime() : Date.now() + 60_000;
    if (!Number.isFinite(parsedTime)) {
      setFormError(tr ? 'Geçerli bir tarih ve saat seç.' : 'Please pick a valid date and time.');
      return;
    }

    const safeTitle =
      title.trim().slice(0, 120) || cleanPrompt.replace(/\s+/g, ' ').slice(0, 56);
    const safeDepth: ChatDepth =
      depth === 'vision' && !isUltraCodeModel(model) ? 'deep' : depth;

    setSaving(true);
    setFormError(null);
    try {
      const id =
        editingTask?.id || `sched_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await onSaveTask(
        {
          id,
          title: safeTitle,
          prompt: cleanPrompt.slice(0, 2000),
          scheduleType,
          model,
          depth: safeDepth,
          status: editingTask && editingTask.status === 'paused' ? 'paused' : 'active',
          nextRunAt: parsedTime,
          lastRunAt: editingTask?.lastRunAt ?? null,
          lastChatId: editingTask?.lastChatId || '',
          runCount: editingTask?.runCount ?? 0,
        },
        !editingTask
      );
      setView('list');
      setEditingTask(null);
    } catch (err: any) {
      setFormError(
        err?.message ||
          (tr ? 'Zamanlanmış sohbet kaydedilemedi.' : 'Could not save scheduled chat.')
      );
    } finally {
      setSaving(false);
    }
  };

  const activeCount = useMemo(
    () => tasks.filter((t) => t.status === 'active').length,
    [tasks]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="scheduled-chats-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: MODAL_BACKDROP_ENTER }}
          exit={{ opacity: 0, transition: MODAL_BACKDROP_EXIT }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-black/52 dark:bg-black/68"
          onClick={onClose}
        >
          <motion.div
            key="scheduled-chats-sheet"
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.985, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: MODAL_SHEET_ENTER }}
            exit={{ opacity: 0, scale: 0.985, y: 8, transition: MODAL_SHEET_EXIT }}
            className="surface-3d-elevated w-full max-w-[640px] max-h-[90dvh] flex flex-col text-[var(--tx)] rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 pt-5 pb-4 sm:px-7 sm:pt-6 border-b border-[var(--bd)]/70 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <h3 className="font-display text-xl sm:text-2xl font-normal tracking-[-0.02em]">
                    {tr ? 'Zamanlanmış Sohbetler' : 'Scheduled Chats'}
                  </h3>
                  <span
                    className={`text-xs tabular-nums ${
                      activeCount > 0
                        ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                        : 'text-[var(--mut)]'
                    }`}
                  >
                    · {activeCount} {tr ? 'aktif' : 'active'}
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] text-[var(--mut)] mt-1 leading-relaxed">
                  {tr
                    ? 'Longclaw’un belirlediğin saatte otomatik çalıştıracağı yinelenen veya tek seferlik sohbet görevleri planla.'
                    : 'Schedule one-time or recurring prompts that Longclaw runs automatically into fresh chats.'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {view === 'list' && (
                  <button
                    type="button"
                    onClick={() => openCreateForm()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr ? 'Yeni Plan' : 'New Schedule'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-10 h-10 -mr-1.5 flex items-center justify-center rounded-full hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                  aria-label={tr ? 'Kapat' : 'Close'}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
              {view === 'form' ? (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--tx)]">
                      {tr ? 'Başlık' : 'Title'}
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={120}
                      placeholder={
                        tr
                          ? 'Örn: Sabah teknoloji özeti, Haftalık GitHub PR kontrolü'
                          : 'e.g., Morning tech briefing, Weekly GitHub PR digest'
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surf)]/80 border border-[var(--bd)]/70 focus:border-[var(--tx)]/40 text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--tx)]">
                      {tr ? 'Çalıştırılacak istem' : 'Prompt to run'}
                    </label>
                    <textarea
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      rows={4}
                      maxLength={2000}
                      placeholder={
                        tr
                          ? 'Zamanı geldiğinde Longclaw’a gönderilecek mesajı yaz...'
                          : 'Write the prompt Longclaw should execute when this schedule triggers...'
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surf)]/80 border border-[var(--bd)]/70 focus:border-[var(--tx)]/40 text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none resize-y"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-[var(--tx)]">
                        {tr ? 'Tekrarlama' : 'Repeat'}
                      </label>
                      <select
                        value={scheduleType}
                        onChange={(e) => setScheduleType(e.target.value as ScheduledTaskFrequency)}
                        className="w-full px-3 py-2.5 rounded-xl bg-[var(--surf)]/80 border border-[var(--bd)]/70 text-base sm:text-xs text-[var(--tx)] outline-none"
                      >
                        <option value="once">{tr ? 'Tek sefer' : 'One-time'}</option>
                        <option value="hourly">{tr ? 'Her saat' : 'Every hour'}</option>
                        <option value="daily">{tr ? 'Her gün' : 'Every day'}</option>
                        <option value="weekdays">{tr ? 'Hafta içi (Pzt–Cum)' : 'Weekdays (Mon–Fri)'}</option>
                        <option value="weekly">{tr ? 'Her hafta' : 'Every week'}</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-[var(--tx)]">
                        {tr ? 'Sonraki çalışma zamanı' : 'Next run time'}
                      </label>
                      <input
                        type="datetime-local"
                        value={runAtInput}
                        onChange={(e) => setRunAtInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[var(--surf)]/80 border border-[var(--bd)]/70 text-base sm:text-xs text-[var(--tx)] outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[var(--mut)] mr-1">
                      {tr ? 'Hızlı zaman:' : 'Quick set:'}
                    </span>
                    <button
                      type="button"
                      onClick={() => applyQuickTime('in1m')}
                      className="px-2.5 py-1 rounded-lg bg-[var(--surf)] hover:bg-[var(--bd)]/60 text-[11px] font-medium text-[var(--tx)] cursor-pointer"
                    >
                      {tr ? '1 dk sonra' : 'In 1 min'}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyQuickTime('in1h')}
                      className="px-2.5 py-1 rounded-lg bg-[var(--surf)] hover:bg-[var(--bd)]/60 text-[11px] font-medium text-[var(--tx)] cursor-pointer"
                    >
                      {tr ? '1 saat sonra' : 'In 1 hour'}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyQuickTime('tomorrow9')}
                      className="px-2.5 py-1 rounded-lg bg-[var(--surf)] hover:bg-[var(--bd)]/60 text-[11px] font-medium text-[var(--tx)] cursor-pointer"
                    >
                      {tr ? 'Yarın 09:00' : 'Tomorrow 09:00'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-[var(--tx)]">
                        {tr ? 'Model' : 'Model'}
                      </label>
                      <select
                        value={model}
                        onChange={(e) => {
                          const nextM = e.target.value as ChatModelId;
                          setModel(nextM);
                          if (depth === 'vision' && !isUltraCodeModel(nextM)) {
                            setDepth('deep');
                          }
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-[var(--surf)]/80 border border-[var(--bd)]/70 text-base sm:text-xs text-[var(--tx)] outline-none"
                      >
                        {selectableModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.shortName}
                          </option>
                        ))}
                      </select>
                      {isGuest && (
                        <p className="text-[11px] text-[var(--mut)]">
                          {tr
                            ? 'Misafir hesaplar yalnızca 1.0 modellerini kullanabilir.'
                            : 'Guest accounts are limited to 1.0 models.'}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-[var(--tx)]">
                        {tr ? 'Düşünme derinliği' : 'Thinking depth'}
                      </label>
                      <select
                        value={depth}
                        onChange={(e) => setDepth(e.target.value as ChatDepth)}
                        className="w-full px-3 py-2.5 rounded-xl bg-[var(--surf)]/80 border border-[var(--bd)]/70 text-base sm:text-xs text-[var(--tx)] outline-none"
                      >
                        <option value="fast">{tr ? 'Hızlı' : 'Fast'}</option>
                        <option value="mid">{tr ? 'Dengeli' : 'Balanced'}</option>
                        <option value="deep">{tr ? 'Derin' : 'Deep'}</option>
                        {isUltraCodeModel(model) && (
                          <option value="vision">VisionDepth</option>
                        )}
                      </select>
                    </div>
                  </div>

                  {formError && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 font-medium border-y border-rose-500/30 py-2">
                      {formError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--bd)]/60">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setView('list');
                        setEditingTask(null);
                      }}
                      className="px-4 py-2 rounded-full text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
                    >
                      {tr ? 'Vazgeç' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
                    >
                      {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {editingTask
                          ? tr
                            ? 'Güncelle'
                            : 'Save changes'
                          : tr
                            ? 'Zamanla'
                            : 'Schedule chat'}
                      </span>
                    </button>
                  </div>
                </form>
              ) : tasks.length === 0 ? (
                <div className="py-10 text-center space-y-4">
                  <div className="w-11 h-11 rounded-2xl bg-[var(--surf)] border border-[var(--bd)]/80 flex items-center justify-center mx-auto text-[var(--mut)]">
                    <CalendarClock className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 max-w-sm mx-auto">
                    <h4 className="text-sm font-semibold text-[var(--tx)]">
                      {tr ? 'Henüz zamanlanmış sohbet yok' : 'No scheduled chats yet'}
                    </h4>
                    <p className="text-xs text-[var(--mut)] leading-relaxed">
                      {tr
                        ? 'Sabah özetleri, günlük kod kontrolleri veya haftalık hatırlatmalar için otomatik çalışan sohbetler oluştur.'
                        : 'Set up recurring briefings, code reviews, or reminders that Longclaw runs automatically on your schedule.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateForm()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr ? 'İlk sohbeti zamanla' : 'Schedule your first chat'}</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[var(--bd)]/65">
                  {tasks.map((task) => {
                    const isRunning = runningTaskIds.includes(task.id);
                    const isArmed = armedDeleteId === task.id;
                    const modelMeta = CHAT_MODELS.find((m) => m.id === task.model);
                    return (
                      <div key={task.id} className="py-3.5 first:pt-0 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  isRunning
                                    ? 'bg-amber-500 animate-pulse'
                                    : task.status === 'active'
                                      ? 'bg-emerald-500'
                                      : task.status === 'paused'
                                        ? 'bg-amber-500/50'
                                        : 'bg-[var(--mut)]/45'
                                }`}
                              />
                              <h4 className="text-[14px] font-semibold text-[var(--tx)] truncate">
                                {task.title}
                              </h4>
                            </div>
                            <p className="text-xs text-[var(--mut)] mt-1 line-clamp-2 leading-relaxed">
                              {task.prompt}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={isRunning}
                              onClick={() => void onRunTaskNow(task)}
                              title={tr ? 'Şimdi çalıştır' : 'Run now'}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surf)] hover:bg-[var(--bd)]/65 text-[11px] font-medium text-[var(--tx)] cursor-pointer disabled:opacity-50"
                            >
                              {isRunning ? (
                                <Loader2 className="w-3 h-3 animate-spin text-amber-600 dark:text-amber-400" />
                              ) : (
                                <Play className="w-3 h-3" />
                              )}
                              <span>{isRunning ? (tr ? 'Çalışıyor' : 'Running') : (tr ? 'Çalıştır' : 'Run')}</span>
                            </button>

                            {task.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() => void onTogglePause(task)}
                                title={
                                  task.status === 'paused'
                                    ? tr
                                      ? 'Devam ettir'
                                      : 'Resume'
                                    : tr
                                      ? 'Duraklat'
                                      : 'Pause'
                                }
                                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                              >
                                {task.status === 'paused' ? (
                                  <Play className="w-3.5 h-3.5" />
                                ) : (
                                  <Pause className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openEditForm(task)}
                              title={tr ? 'Düzenle' : 'Edit'}
                              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (isArmed) {
                                  setArmedDeleteId(null);
                                  void onDeleteTask(task.id);
                                } else {
                                  setArmedDeleteId(task.id);
                                }
                              }}
                              title={
                                isArmed
                                  ? tr
                                    ? 'Silmeyi onayla'
                                    : 'Confirm delete'
                                  : tr
                                    ? 'Sil'
                                    : 'Delete'
                              }
                              className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                                isArmed
                                  ? 'bg-rose-600 text-white'
                                  : 'hover:bg-[var(--surf)] text-[var(--mut)] hover:text-rose-600 dark:hover:text-rose-400'
                              }`}
                            >
                              {isArmed ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--mut)]">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="inline-flex items-center gap-1">
                              <Repeat className="w-3 h-3" />
                              {formatFrequencyLabel(task.scheduleType, lang)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {task.status === 'completed'
                                ? tr
                                  ? 'Tamamlandı'
                                  : 'Completed'
                                : task.status === 'paused'
                                  ? tr
                                    ? 'Duraklatıldı'
                                    : 'Paused'
                                  : `${formatRunDateTime(task.nextRunAt, lang)} (${formatCountdown(task.nextRunAt, nowMs, lang)})`}
                            </span>
                            <span>{modelMeta?.shortName || task.model}</span>
                            {task.runCount > 0 && (
                              <span className="tabular-nums">
                                {task.runCount}× {tr ? 'çalıştı' : 'runs'}
                              </span>
                            )}
                          </div>

                          {task.lastChatId && (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenChat(task.lastChatId!);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 text-[var(--tx)] font-medium hover:underline underline-offset-2 cursor-pointer"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>{tr ? 'Son sohbeti aç' : 'Open last chat'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
