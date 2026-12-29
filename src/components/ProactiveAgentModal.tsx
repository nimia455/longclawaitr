import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Bot,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  GitBranch,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Language } from '../lib/i18n';
import {
  BrowserNotificationPermissionState,
  ProactiveAgentConfig,
  ProactiveFlaggedEmail,
  ProactiveIntervalMinutes,
  ProactiveWatchSource,
} from '../lib/proactiveAgent';
import { IconSwap, TextMorph } from './HighCraftMotion';

interface ProactiveAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  config: ProactiveAgentConfig;
  onUpdateConfig: (patch: Partial<ProactiveAgentConfig>) => void;
  gmailConnected: boolean;
  gmailEmail: string | null;
  githubConnected: boolean;
  githubLogin: string | null;
  connectingGmail: boolean;
  checkingNow: boolean;
  notificationPermission: BrowserNotificationPermissionState;
  onConnectGmail: () => void;
  onConnectGitHub: () => void;
  onCheckNow: () => void;
  onRequestNotificationPermission: () => void;
  onTestNotification: () => void;
  onOpenAgentChat: () => void;
  onDraftReplyForEmail: (email: ProactiveFlaggedEmail) => void;
  onClearLogs: () => void;
}

const INTERVAL_OPTIONS: ProactiveIntervalMinutes[] = [2, 5, 15, 30];

export function ProactiveAgentModal({
  isOpen,
  onClose,
  lang,
  config,
  onUpdateConfig,
  gmailConnected,
  gmailEmail,
  githubConnected,
  githubLogin,
  connectingGmail,
  checkingNow,
  notificationPermission,
  onConnectGmail,
  onConnectGitHub,
  onCheckNow,
  onRequestNotificationPermission,
  onTestNotification,
  onOpenAgentChat,
  onDraftReplyForEmail,
  onClearLogs,
}: ProactiveAgentModalProps) {
  const tr = lang === 'tr';

  const anySourceConnected = gmailConnected || githubConnected;
  const activeWatchedCount =
    (config.sources.gmail && gmailConnected ? 1 : 0) +
    (config.sources.calendar && gmailConnected ? 1 : 0) +
    (config.sources.tasks && gmailConnected ? 1 : 0) +
    (config.sources.github && githubConnected ? 1 : 0);

  const toggleSource = (key: ProactiveWatchSource) => {
    onUpdateConfig({
      sources: {
        ...config.sources,
        [key]: !config.sources[key],
      },
    });
  };

  const formatTime = (ts: number | null) => {
    if (!ts) return tr ? 'Henüz kontrol edilmedi' : 'Not checked yet';
    try {
      return new Intl.DateTimeFormat(tr ? 'tr-TR' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        month: 'short',
        day: 'numeric',
      }).format(new Date(ts));
    } catch {
      return new Date(ts).toLocaleTimeString();
    }
  };

  const statusTone = (() => {
    if (!config.enabled) {
      return {
        label: tr ? 'Duraklatıldı' : 'Paused',
        dot: 'bg-[var(--mut)]/60',
        text: 'text-[var(--mut)]',
      };
    }
    if (!anySourceConnected) {
      return {
        label: tr ? 'Kaynak Bağlantısı Bekleniyor' : 'Waiting for Connection',
        dot: 'bg-sky-500',
        text: 'text-sky-600 dark:text-sky-400',
      };
    }
    if (config.lastStatus === 'critical' || config.lastStatus === 'error') {
      return {
        label: tr ? 'Dikkat Gerekiyor' : 'Attention Needed',
        dot: 'bg-red-500 animate-pulse',
        text: 'text-red-600 dark:text-red-400',
      };
    }
    if (config.lastStatus === 'warning') {
      return {
        label: tr ? 'Uyarı Tespit Edildi' : 'Warning Flagged',
        dot: 'bg-red-500',
        text: 'text-red-600 dark:text-red-400',
      };
    }
    return {
      label: tr
        ? `${activeWatchedCount} Kaynak İzleniyor`
        : `Watching ${activeWatchedCount} Source${activeWatchedCount === 1 ? '' : 's'}`,
      dot: 'bg-emerald-500',
      text: 'text-emerald-600 dark:text-emerald-400',
    };
  })();

  const sourceCards: Array<{
    key: ProactiveWatchSource;
    label: string;
    detail: string;
    connected: boolean;
    Icon: React.ComponentType<{ className?: string }>;
    onConnect: () => void;
  }> = [
    {
      key: 'gmail',
      label: 'Gmail',
      detail: gmailConnected
        ? gmailEmail || (tr ? 'Gelen kutusu bağlı' : 'Inbox connected')
        : tr
          ? 'Google Workspace bağla'
          : 'Connect Workspace',
      connected: gmailConnected,
      Icon: Mail,
      onConnect: onConnectGmail,
    },
    {
      key: 'calendar',
      label: tr ? 'Takvim' : 'Calendar',
      detail: gmailConnected
        ? tr
          ? 'Çakışma & yaklaşan toplantılar'
          : 'Conflicts & upcoming events'
        : tr
          ? 'Google Workspace bağla'
          : 'Connect Workspace',
      connected: gmailConnected,
      Icon: Calendar,
      onConnect: onConnectGmail,
    },
    {
      key: 'tasks',
      label: tr ? 'Görevler' : 'Tasks',
      detail: gmailConnected
        ? tr
          ? 'Geciken & bugünkü görevler'
          : 'Overdue & due-today tasks'
        : tr
          ? 'Google Workspace bağla'
          : 'Connect Workspace',
      connected: gmailConnected,
      Icon: CheckSquare,
      onConnect: onConnectGmail,
    },
    {
      key: 'github',
      label: 'GitHub',
      detail: githubConnected
        ? githubLogin
          ? `@${githubLogin}`
          : tr
            ? 'Açık issue & repo takibi'
            : 'Open issues & repo triage'
        : tr
          ? 'GitHub hesabını bağla'
          : 'Connect GitHub account',
      connected: githubConnected,
      Icon: GitBranch,
      onConnect: onConnectGitHub,
    },
  ];

  const sourceLabelMap: Record<ProactiveWatchSource, string> = {
    gmail: 'Gmail',
    calendar: tr ? 'Takvim' : 'Calendar',
    tasks: tr ? 'Görev' : 'Task',
    github: 'GitHub',
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[115] bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={tr ? 'Ajan Modu' : 'Agent Mode'}
            className="w-full sm:max-w-2xl max-h-[90dvh] sm:max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl border-t sm:border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0"
          >
            {/* Mobile Drag Handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[var(--surf)]/70 shrink-0">
              <span className="w-10 h-1 rounded-full bg-[var(--bd)]" />
            </div>

            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--bd)] bg-[var(--surf)]/70 shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--editorial-accent)]/10 border border-[var(--bd)] flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4.5 h-4.5 text-[var(--tx)]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="font-soft text-[15px] font-semibold tracking-[-0.015em] text-[var(--tx)]">
                      {tr ? 'Ajan Modu · Proaktif Gözcü' : 'Agent Mode · Proactive Watch'}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium ${statusTone.text}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusTone.dot}`} />
                      <TextMorph text={statusTone.label} />
                    </span>
                  </div>
                  <p className="text-xs text-[var(--mut)] mt-0.5">
                    {tr
                      ? 'Gmail, Takvim, Görevler ve GitHub’ı birlikte izler, önemli durumlarda sana ilk mesajı atar ve sorun çıkarsa anında bildirir.'
                      : 'Monitors Gmail, Calendar, Tasks, and GitHub together, texts you first on important updates, and alerts you when anything goes wrong.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 sm:w-8 sm:h-8 rounded-xl sm:rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer shrink-0"
                aria-label={tr ? 'Kapat' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 scroll-touch-smooth">
              {/* Master Switch + Quick Run Bar */}
              <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)]/70 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[var(--tx)]">
                      {tr ? 'Arka Plan Ajanı' : 'Background Agent'}
                    </p>
                    <p className="text-[11.5px] text-[var(--mut)] mt-0.5">
                      {config.enabled
                        ? tr
                          ? `Her ${config.intervalMinutes} dakikada bir otomatik tarama aktif`
                          : `Auto-scanning every ${config.intervalMinutes} min`
                        : tr
                          ? 'Otomatik arka plan taraması kapalı'
                          : 'Automatic background watch is off'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.enabled}
                    onClick={() => onUpdateConfig({ enabled: !config.enabled })}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      config.enabled ? 'bg-[var(--editorial-accent)]' : 'bg-[var(--bd)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full shadow transition-transform ${
                        config.enabled
                          ? 'translate-x-5.5 bg-[var(--on)]'
                          : 'translate-x-1 bg-[var(--bg)]'
                      }`}
                    />
                  </button>
                </div>

                <div className="pt-2.5 border-t border-[var(--bd)]/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--mut)] tabular-nums">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {tr ? 'Son kontrol:' : 'Last check:'}{' '}
                      <strong className="font-medium text-[var(--tx)]">
                        {formatTime(config.lastCheckedAt)}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={onOpenAgentChat}
                      className="flex-1 sm:flex-none min-h-[38px] sm:min-h-[34px] px-3 rounded-xl border border-[var(--bd)] bg-[var(--bg)] hover:bg-[var(--surf)] text-xs font-medium text-[var(--tx)] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {tr ? 'Ajan Sohbeti' : 'Agent Chat'}
                    </button>
                    <button
                      type="button"
                      onClick={anySourceConnected ? onCheckNow : onConnectGmail}
                      disabled={checkingNow || connectingGmail}
                      className="flex-1 sm:flex-none min-h-[38px] sm:min-h-[34px] px-3.5 rounded-xl bg-[var(--editorial-accent)] text-[var(--on)] text-xs font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <IconSwap iconKey={checkingNow ? 'checking' : 'idle'}>
                        {checkingNow ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                      </IconSwap>
                      <TextMorph
                        text={
                          checkingNow
                            ? tr
                              ? 'Taranıyor…'
                              : 'Scanning…'
                            : tr
                              ? 'Şimdi Tara'
                              : 'Scan Now'
                        }
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Watched Sources Grid (Gmail, Calendar, Tasks, GitHub) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--mut)]">
                    {tr ? 'İzlenen Kaynaklar' : 'Watched Sources'}
                  </h3>
                  <span className="text-[11px] text-[var(--mut)] tabular-nums">
                    {activeWatchedCount}/4 {tr ? 'aktif' : 'active'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {sourceCards.map(({ key, label, detail, connected, Icon, onConnect }) => {
                    const enabled = config.sources[key];
                    return (
                      <div
                        key={key}
                        className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 transition-colors ${
                          connected && enabled
                            ? 'border-[var(--tx)]/25 bg-[var(--card)]/80'
                            : 'border-[var(--bd)] bg-[var(--bg)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              connected && enabled
                                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                                : 'bg-[var(--surf)] text-[var(--mut)]'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-semibold text-[var(--tx)] truncate">
                              {label}
                            </p>
                            <p className="text-[11px] text-[var(--mut)] truncate">{detail}</p>
                          </div>
                        </div>

                        {connected ? (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`${label}`}
                            onClick={() => toggleSource(key)}
                            className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                              enabled ? 'bg-[var(--editorial-accent)]' : 'bg-[var(--bd)]'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full shadow transition-transform ${
                                enabled
                                  ? 'translate-x-5 bg-[var(--on)]'
                                  : 'translate-x-0.5 bg-[var(--bg)]'
                              }`}
                            />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onConnect}
                            disabled={key !== 'github' && connectingGmail}
                            className="min-h-[32px] px-2.5 rounded-lg border border-[var(--bd)] bg-[var(--surf)] hover:bg-[var(--card)] text-[11.5px] font-medium text-[var(--tx)] transition-colors cursor-pointer shrink-0"
                          >
                            {tr ? 'Bağla' : 'Connect'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Behavior Settings */}
              <div className="rounded-xl border border-[var(--bd)] divide-y divide-[var(--bd)] bg-[var(--bg)]">
                {/* Interval */}
                <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-medium text-[var(--tx)]">
                      {tr ? 'Kontrol Sıklığı' : 'Check Frequency'}
                    </p>
                    <p className="text-[11.5px] text-[var(--mut)]">
                      {tr
                        ? 'Uygulama açıkken bağlı kaynakların taranma aralığı'
                        : 'How often Agent Mode checks connected sources'}
                    </p>
                  </div>
                  <div className="inline-flex items-center rounded-lg border border-[var(--bd)] bg-[var(--surf)] p-0.5">
                    {INTERVAL_OPTIONS.map((mins) => {
                      const active = config.intervalMinutes === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => onUpdateConfig({ intervalMinutes: mins })}
                          className={`px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--bg)] text-[var(--tx)] shadow-xs'
                              : 'text-[var(--mut)] hover:text-[var(--tx)]'
                          }`}
                        >
                          {mins}
                          {tr ? 'dk' : 'm'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Text Me First */}
                <div className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[var(--tx)]">
                      {tr ? 'Önce Bana Mesaj At' : 'Text Me First in Chat'}
                    </p>
                    <p className="text-[11.5px] text-[var(--mut)]">
                      {tr
                        ? 'Önemli gelişme veya acil durumlarda Longclaw sana doğrudan ilk mesajı atar'
                        : 'Longclaw proactively starts or updates your Agent chat on urgent updates'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.textFirstEnabled}
                    onClick={() => onUpdateConfig({ textFirstEnabled: !config.textFirstEnabled })}
                    className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      config.textFirstEnabled ? 'bg-[var(--editorial-accent)]' : 'bg-[var(--bd)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full shadow transition-transform ${
                        config.textFirstEnabled
                          ? 'translate-x-5 bg-[var(--on)]'
                          : 'translate-x-0.5 bg-[var(--bg)]'
                      }`}
                    />
                  </button>
                </div>

                {/* Alerts When Something Goes Wrong */}
                <div className="p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[var(--tx)]">
                        {tr
                          ? 'Sorun Çıkarsa Bildirim Gönder'
                          : 'Send Notifications If Something Goes Wrong'}
                      </p>
                      <p className="text-[11.5px] text-[var(--mut)]">
                        {tr
                          ? 'Güvenlik uyarısı, takvim çakışması, geciken görev veya hata tespitinde anında uyarır'
                          : 'Alerts you immediately on security warnings, calendar conflicts, overdue tasks, or sync errors'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.notifyOnIssues}
                      onClick={() => onUpdateConfig({ notifyOnIssues: !config.notifyOnIssues })}
                      className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        config.notifyOnIssues ? 'bg-[var(--editorial-accent)]' : 'bg-[var(--bd)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full shadow transition-transform ${
                          config.notifyOnIssues
                            ? 'translate-x-5 bg-[var(--on)]'
                            : 'translate-x-0.5 bg-[var(--bg)]'
                        }`}
                      />
                    </button>
                  </div>

                  {config.notifyOnIssues && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[var(--mut)]">
                        {notificationPermission === 'granted' ? (
                          <Bell className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <BellOff className="w-3.5 h-3.5 text-[var(--mut)]" />
                        )}
                        {notificationPermission === 'granted'
                          ? tr
                            ? 'Tarayıcı bildirimleri + uygulama içi uyarılar açık'
                            : 'Browser alerts + in-app banners active'
                          : notificationPermission === 'denied'
                            ? tr
                              ? 'Tarayıcı bildirimleri engelli — uygulama içi uyarılar kullanılacak'
                              : 'Browser notifications blocked — using in-app alert banners'
                            : notificationPermission === 'unsupported'
                              ? tr
                                ? 'Uygulama içi uyarı şeridi aktif'
                                : 'In-app alert banners active'
                              : tr
                                ? 'Masaüstü bildirim izni henüz verilmedi'
                                : 'Desktop notification permission not enabled yet'}
                      </span>
                      <div className="flex items-center gap-2">
                        {notificationPermission === 'default' && (
                          <button
                            type="button"
                            onClick={onRequestNotificationPermission}
                            className="h-8 sm:h-7 px-2.5 rounded-lg border border-[var(--bd)] bg-[var(--surf)] hover:bg-[var(--card)] text-[11.5px] font-medium text-[var(--tx)] transition-colors cursor-pointer"
                          >
                            {tr ? 'Tarayıcı Bildirimini Aç' : 'Enable Browser Alerts'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onTestNotification}
                          className="h-8 sm:h-7 px-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] hover:bg-[var(--card)] text-[11.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                        >
                          {tr ? 'Bildirimi Test Et' : 'Test Alert'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Watch Keywords */}
                <div className="p-3.5 space-y-1.5">
                  <label
                    htmlFor="agent-watch-keywords"
                    className="block text-[13px] font-medium text-[var(--tx)]"
                  >
                    {tr ? 'Özel İzleme Kelimeleri' : 'Priority Watch Keywords'}
                  </label>
                  <input
                    id="agent-watch-keywords"
                    type="text"
                    value={config.watchKeywords}
                    onChange={(e) => onUpdateConfig({ watchKeywords: e.target.value })}
                    placeholder={
                      tr
                        ? 'acil, güvenlik, ödeme, fatura, hata, kesinti'
                        : 'urgent, security, failed, payment, invoice, outage'
                    }
                    className="w-full h-10 sm:h-9 px-3 rounded-lg border border-[var(--bd)] bg-[var(--surf)]/60 text-sm sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none focus:border-[var(--editorial-accent)]"
                  />
                </div>
              </div>

              {/* Activity & Flagged Issues Log */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--mut)]">
                    {tr ? 'Son Kontroller ve Uyarılar' : 'Recent Checks & Alerts'}
                  </h3>
                  {config.logs.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearLogs}
                      className="inline-flex items-center gap-1 text-[11.5px] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      {tr ? 'Temizle' : 'Clear'}
                    </button>
                  )}
                </div>

                {config.logs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--bd)] bg-[var(--surf)]/35 px-4 py-6 text-center">
                    <Sparkles className="w-5 h-5 text-[var(--mut)] mx-auto mb-2" />
                    <p className="text-xs font-medium text-[var(--tx)]">
                      {tr ? 'Henüz tarama yapılmadı' : 'No workspace scans yet'}
                    </p>
                    <p className="text-[11.5px] text-[var(--mut)] mt-1">
                      {tr
                        ? 'En az bir kaynak bağlıyken "Şimdi Tara"ya bas veya Arka Plan Ajanını aç.'
                        : 'Click "Scan Now" or enable Background Agent once at least one source is connected.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {config.logs.slice(0, 8).map((entry) => {
                      const isCritical = entry.status === 'critical' || entry.status === 'error';
                      const isWarning = entry.status === 'warning';
                      return (
                        <div
                          key={entry.id}
                          className={`rounded-xl border p-3 space-y-2 ${
                            isCritical
                              ? 'border-red-500/35 bg-red-500/[0.04]'
                              : isWarning
                                ? 'border-[var(--tx)]/25 bg-[var(--surf)]/75'
                                : 'border-[var(--bd)] bg-[var(--card)]/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              {isCritical ? (
                                <ShieldAlert className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                              ) : isWarning ? (
                                <AlertTriangle className="w-4 h-4 text-[var(--tx)] shrink-0 mt-0.5" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[var(--tx)]">
                                  {entry.title}
                                </p>
                                <p className="text-[11.5px] text-[var(--mut)] mt-0.5 leading-relaxed">
                                  {entry.summary}
                                </p>
                              </div>
                            </div>
                            <span className="text-[11px] text-[var(--mut)] shrink-0 tabular-nums">
                              {formatTime(entry.createdAt)}
                            </span>
                          </div>

                          {entry.flaggedEmails && entry.flaggedEmails.length > 0 && (
                            <div className="space-y-1.5 pt-1 border-t border-[var(--bd)]/70">
                              {entry.flaggedEmails.slice(0, 4).map((item) => (
                                <div
                                  key={`${entry.id}-${item.id}`}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg)]/80 border border-[var(--bd)]/70 px-2.5 py-2"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      {item.source && (
                                        <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[var(--surf)] text-[var(--mut)] shrink-0">
                                          {sourceLabelMap[item.source]}
                                        </span>
                                      )}
                                      <p className="text-[11.5px] font-medium text-[var(--tx)] truncate">
                                        {item.subject}
                                      </p>
                                    </div>
                                    <p className="text-[11px] text-[var(--mut)] truncate mt-0.5">
                                      {item.from.replace(/<[^>]+>/g, '').trim()} · {item.reason}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => onDraftReplyForEmail(item)}
                                    className="text-[11px] font-medium text-[var(--tx)] underline underline-offset-2 shrink-0 cursor-pointer"
                                  >
                                    {item.source === 'calendar'
                                      ? tr
                                        ? 'Düzenle'
                                        : 'Plan'
                                      : item.source === 'github'
                                        ? tr
                                          ? 'İncele'
                                          : 'Triage'
                                        : tr
                                          ? 'Yanıtla'
                                          : 'Follow up'}
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
