export type ProactiveIntervalMinutes = 2 | 5 | 15 | 30;
export type ProactiveSeverity = 'ok' | 'info' | 'warning' | 'critical' | 'error';
export type ProactiveWatchSource = 'gmail' | 'calendar' | 'tasks' | 'github';

export interface ProactiveWatchedSources {
  gmail: boolean;
  calendar: boolean;
  tasks: boolean;
  github: boolean;
}

export interface ProactiveFlaggedEmail {
  id: string;
  source?: ProactiveWatchSource;
  from: string;
  subject: string;
  severity: 'info' | 'warning' | 'critical';
  reason: string;
  suggestedAction: string;
}

export interface ProactiveAgentLogEntry {
  id: string;
  createdAt: number;
  status: ProactiveSeverity;
  title: string;
  summary: string;
  scannedCount: number;
  newCount: number;
  flaggedEmails: ProactiveFlaggedEmail[];
  chatId?: string | null;
}

export interface ProactiveAgentConfig {
  enabled: boolean;
  intervalMinutes: ProactiveIntervalMinutes;
  textFirstEnabled: boolean;
  notifyOnIssues: boolean;
  browserNotifications: boolean;
  sources: ProactiveWatchedSources;
  watchKeywords: string;
  agentChatId: string | null;
  seenEmailIds: string[];
  lastCheckedAt: number | null;
  lastStatus: ProactiveSeverity | null;
  unreadAlertCount: number;
  logs: ProactiveAgentLogEntry[];
}

export const DEFAULT_PROACTIVE_SOURCES: ProactiveWatchedSources = {
  gmail: true,
  calendar: true,
  tasks: true,
  github: true,
};

export const DEFAULT_PROACTIVE_AGENT_CONFIG: ProactiveAgentConfig = {
  enabled: false,
  intervalMinutes: 5,
  textFirstEnabled: true,
  notifyOnIssues: true,
  browserNotifications: true,
  sources: { ...DEFAULT_PROACTIVE_SOURCES },
  watchKeywords: 'urgent, security, failed, payment, invoice, outage',
  agentChatId: null,
  seenEmailIds: [],
  lastCheckedAt: null,
  lastStatus: null,
  unreadAlertCount: 0,
  logs: [],
};

const STORAGE_PREFIX = 'lc_proactive_inbox_agent_v1_';

function getStorageKey(scopeId: string): string {
  return `${STORAGE_PREFIX}${scopeId || 'guest'}`;
}

export function loadProactiveAgentConfig(scopeId: string): ProactiveAgentConfig {
  try {
    const raw = localStorage.getItem(getStorageKey(scopeId));
    if (!raw) return { ...DEFAULT_PROACTIVE_AGENT_CONFIG, sources: { ...DEFAULT_PROACTIVE_SOURCES } };
    const parsed = JSON.parse(raw);
    const interval = parsed?.intervalMinutes;
    const safeInterval: ProactiveIntervalMinutes =
      interval === 2 || interval === 5 || interval === 15 || interval === 30 ? interval : 5;

    const rawSources = parsed?.sources && typeof parsed.sources === 'object' ? parsed.sources : {};

    return {
      enabled: Boolean(parsed?.enabled),
      intervalMinutes: safeInterval,
      textFirstEnabled: parsed?.textFirstEnabled !== false,
      notifyOnIssues: parsed?.notifyOnIssues !== false,
      browserNotifications: parsed?.browserNotifications !== false,
      sources: {
        gmail: rawSources.gmail !== false,
        calendar: rawSources.calendar !== false,
        tasks: rawSources.tasks !== false,
        github: rawSources.github !== false,
      },
      watchKeywords:
        typeof parsed?.watchKeywords === 'string'
          ? parsed.watchKeywords.slice(0, 240)
          : DEFAULT_PROACTIVE_AGENT_CONFIG.watchKeywords,
      agentChatId: typeof parsed?.agentChatId === 'string' ? parsed.agentChatId : null,
      seenEmailIds: Array.isArray(parsed?.seenEmailIds)
        ? parsed.seenEmailIds.filter((id: unknown): id is string => typeof id === 'string').slice(-180)
        : [],
      lastCheckedAt:
        typeof parsed?.lastCheckedAt === 'number' && Number.isFinite(parsed.lastCheckedAt)
          ? parsed.lastCheckedAt
          : null,
      lastStatus:
        parsed?.lastStatus === 'ok' ||
        parsed?.lastStatus === 'info' ||
        parsed?.lastStatus === 'warning' ||
        parsed?.lastStatus === 'critical' ||
        parsed?.lastStatus === 'error'
          ? parsed.lastStatus
          : null,
      unreadAlertCount:
        typeof parsed?.unreadAlertCount === 'number' && parsed.unreadAlertCount >= 0
          ? Math.min(99, Math.floor(parsed.unreadAlertCount))
          : 0,
      logs: Array.isArray(parsed?.logs) ? parsed.logs.slice(0, 20) : [],
    };
  } catch {
    return { ...DEFAULT_PROACTIVE_AGENT_CONFIG, sources: { ...DEFAULT_PROACTIVE_SOURCES } };
  }
}

export function saveProactiveAgentConfig(scopeId: string, config: ProactiveAgentConfig): void {
  try {
    const trimmed: ProactiveAgentConfig = {
      ...config,
      seenEmailIds: config.seenEmailIds.slice(-180),
      logs: config.logs.slice(0, 20),
    };
    localStorage.setItem(getStorageKey(scopeId), JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export type BrowserNotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission || 'denied';
  }
}

export async function sendProactiveBrowserNotification(params: {
  title: string;
  body: string;
  tag?: string;
  onClick?: () => void;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (window.Notification.permission !== 'granted') {
    return false;
  }

  try {
    const notification = new window.Notification(params.title, {
      body: params.body,
      tag: params.tag || 'longclaw-proactive-agent',
      icon: '/favicon.ico',
    });
    if (params.onClick) {
      notification.onclick = () => {
        try {
          window.focus();
        } catch {}
        params.onClick?.();
        notification.close();
      };
    }
    return true;
  } catch {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(params.title, {
            body: params.body,
            tag: params.tag || 'longclaw-proactive-agent',
            icon: '/favicon.ico',
          });
          return true;
        }
      }
    } catch {}
    return false;
  }
}
