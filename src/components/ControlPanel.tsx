import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Ban,
  Brain,
  CalendarClock,
  Check,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  LogIn,
  MessageSquare,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings2,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Timer,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AdminRecord,
  ChatSession,
  DEFAULT_PLATFORM_CONFIG,
  MAX_MODEL_MEMORIES,
  ModelMemoryCategory,
  ModelMemoryItem,
  PRIMARY_ADMIN_EMAIL,
  PlatformConfig,
  ScheduledTask,
  UserAccountRecord,
  checkIsCurrentUserAdmin,
  createModelMemoryItem,
  deleteScheduledTaskAsAdmin,
  deleteUserChatAsAdmin,
  fetchCoAdmins,
  getAccountBanStatus,
  grantCoAdmin,
  purgeAccountDataAsAdmin,
  revokeCoAdmin,
  saveModelMemories,
  savePlatformConfig,
  setAccountTermination,
  setAccountTimedBan,
  subscribeToAllUserAccounts,
  subscribeToSingleUserChatAsAdmin,
  subscribeToUserChatsAsAdmin,
  subscribeToUserScheduledTasksAsAdmin,
  updateAccountAdminNote,
  updateAccountCustomMedals,
  updateAccountMedals,
  updateScheduledTaskStatusAsAdmin,
} from '../lib/firebase';
import { apiUrl } from '../lib/api';
import {
  CUSTOM_MEDAL_COLORS,
  CUSTOM_MEDAL_ICONS,
  CustomMedal,
  CustomMedalColorId,
  CustomMedalIconId,
  MAX_CUSTOM_MEDALS,
  MEDAL_CATALOG,
  MedalId,
  createCustomMedalDraft,
  getCustomMedalAccentClass,
} from '../lib/medals';
import { Language } from '../lib/i18n';
import { CustomMedalGlyph, MedalGlyph, MedalIconsRow } from './MedalIconsRow';

interface ControlPanelProps {
  user: User | null;
  lang: Language;
  platformConfig: PlatformConfig;
  modelMemories: ModelMemoryItem[];
  onClose: () => void;
  onOpenAuth: (tab: 'in' | 'up') => void;
  onPreviewEndOfEra?: () => void;
}

type PanelSection = 'accounts' | 'live_chats' | 'scheduled_tasks' | 'medals' | 'model_mind' | 'settings';

interface TeachChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  addedMemories?: Array<{ text: string; category: ModelMemoryCategory }>;
  removedTexts?: string[];
  error?: boolean;
}

const MODEL_MEMORY_CATEGORIES: Array<{ id: ModelMemoryCategory; labelEn: string; labelTr: string }> = [
  { id: 'identity', labelEn: 'Identity', labelTr: 'Kimlik' },
  { id: 'knowledge', labelEn: 'Knowledge', labelTr: 'Bilgi' },
  { id: 'behavior', labelEn: 'Behavior', labelTr: 'Davranış' },
  { id: 'rule', labelEn: 'Rule', labelTr: 'Kural' },
];
type AccountFilter = 'all' | 'active' | 'banned' | 'terminated' | 'with_medals' | 'maxed';
type LiveChatFilter = 'all' | 'active_now' | 'open_chat';
type InspectorTab = 'medals' | 'chats' | 'moderation';
type BanDurationPreset = '15m' | '1h' | '6h' | '24h' | '3d' | '7d' | '30d' | 'custom';
type BanCustomUnit = 'minutes' | 'hours' | 'days';

const BAN_PRESETS: { id: Exclude<BanDurationPreset, 'custom'>; minutes: number; labelEn: string; labelTr: string }[] = [
  { id: '15m', minutes: 15, labelEn: '15m', labelTr: '15 dk' },
  { id: '1h', minutes: 60, labelEn: '1h', labelTr: '1 sa' },
  { id: '6h', minutes: 360, labelEn: '6h', labelTr: '6 sa' },
  { id: '24h', minutes: 1440, labelEn: '24h', labelTr: '24 sa' },
  { id: '3d', minutes: 4320, labelEn: '3d', labelTr: '3 gün' },
  { id: '7d', minutes: 10080, labelEn: '7d', labelTr: '7 gün' },
  { id: '30d', minutes: 43200, labelEn: '30d', labelTr: '30 gün' },
];

const ACTIVE_PRESENCE_WINDOW_MS = 150_000;

function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

function isAccountActiveNow(acc: UserAccountRecord, nowMs: number): boolean {
  const lastMs = toMillis(acc.lastActiveAt);
  return lastMs > 0 && nowMs - lastMs <= ACTIVE_PRESENCE_WINDOW_MS;
}

function formatDateShort(ts: any, lang: Language): string {
  const ms = toMillis(ts);
  if (!ms) return '—';
  try {
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
}

function formatRelativeTime(ts: any, nowMs: number, lang: Language): string {
  const ms = toMillis(ts);
  if (!ms) return lang === 'tr' ? 'Çevrimdışı' : 'Offline';
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 45) return lang === 'tr' ? 'Şimdi' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'tr' ? `${diffMin} dk önce` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'tr' ? `${diffHr} sa önce` : `${diffHr}h ago`;
  return formatDateShort(ts, lang);
}

function formatBanRemainingShort(remainingMs: number, lang: Language): string {
  if (remainingMs <= 0) return lang === 'tr' ? 'Süresi doldu' : 'Expired';
  const totalMinutes = Math.ceil(remainingMs / 60_000);
  if (totalMinutes < 1) return lang === 'tr' ? '< 1 dk' : '< 1m';
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const mins = totalMinutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(lang === 'tr' ? `${days}g` : `${days}d`);
  if (hours > 0) parts.push(lang === 'tr' ? `${hours}sa` : `${hours}h`);
  if (mins > 0 && days === 0) parts.push(lang === 'tr' ? `${mins}dk` : `${mins}m`);
  return parts.join(' ') || (lang === 'tr' ? '< 1 dk' : '< 1m');
}

export function ControlPanel({
  user,
  lang,
  platformConfig,
  modelMemories,
  onClose,
  onOpenAuth,
  onPreviewEndOfEra,
}: ControlPanelProps) {
  const tr = lang === 'tr';

  // Admin verification state
  const [authChecking, setAuthChecking] = useState(true);
  const [adminStatus, setAdminStatus] = useState<{ isAdmin: boolean; isPrimaryAdmin: boolean }>({
    isAdmin: false,
    isPrimaryAdmin: false,
  });

  // Navigation
  const [section, setSection] = useState<PanelSection>('accounts');

  // Accounts data
  const [accounts, setAccounts] = useState<UserAccountRecord[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('all');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('medals');

  // Co-admin list (primary admin only)
  const [coAdmins, setCoAdmins] = useState<AdminRecord[]>([]);

  // Live presence clock (ticks every 15s for accurate "Active now" indicators)
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Current Chats live monitor state
  const [liveSearch, setLiveSearch] = useState('');
  const [liveFilter, setLiveFilter] = useState<LiveChatFilter>('all');
  const [selectedLiveAccountId, setSelectedLiveAccountId] = useState<string | null>(null);
  const [liveChat, setLiveChat] = useState<ChatSession | null>(null);
  const [liveChatMode, setLiveChatMode] = useState<'current' | 'recent' | 'none'>('none');
  const [liveChatLoading, setLiveChatLoading] = useState(false);
  const [liveChatError, setLiveChatError] = useState<string | null>(null);
  const liveTranscriptEndRef = useRef<HTMLDivElement | null>(null);
  const prevLiveMsgCountRef = useRef<number>(0);

  // Older & live chats viewer (Accounts -> Chats tab)
  const [selectedChats, setSelectedChats] = useState<ChatSession[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);
  const [chatsError, setChatsError] = useState<string | null>(null);
  const [chatSearch, setChatSearch] = useState('');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [deletingChatId, setDeletingChatId] = useState<string | null>(null);

  // Medal & moderation action states
  const [busyMedalId, setBusyMedalId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [banDurationPreset, setBanDurationPreset] = useState<BanDurationPreset>('24h');
  const [banCustomAmount, setBanCustomAmount] = useState('2');
  const [banCustomUnit, setBanCustomUnit] = useState<BanCustomUnit>('hours');
  const [banReasonDraft, setBanReasonDraft] = useState('');
  const [terminateReason, setTerminateReason] = useState('');
  const [wipeChatsOnTerminate, setWipeChatsOnTerminate] = useState(false);
  const [confirmTerminate, setConfirmTerminate] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Medals catalog view: selected medal to assign/inspect & custom medal creator
  const [focusedMedalId, setFocusedMedalId] = useState<MedalId>(MEDAL_CATALOG[0].id);
  const [medalsSectionTab, setMedalsSectionTab] = useState<'catalog' | 'custom'>('catalog');
  const [customMedalName, setCustomMedalName] = useState('');
  const [customMedalDesc, setCustomMedalDesc] = useState('');
  const [customMedalIcon, setCustomMedalIcon] = useState<CustomMedalIconId>('star');
  const [customMedalColor, setCustomMedalColor] = useState<CustomMedalColorId>('amber');
  const [busyCustomMedalKey, setBusyCustomMedalKey] = useState<string | null>(null);

  // Scheduled Tasks monitor state
  const [schedSearch, setSchedSearch] = useState('');
  const [selectedSchedAccountId, setSelectedSchedAccountId] = useState<string | null>(null);
  const [adminScheduledTasks, setAdminScheduledTasks] = useState<ScheduledTask[]>([]);
  const [adminSchedLoading, setAdminSchedLoading] = useState(false);
  const [adminSchedError, setAdminSchedError] = useState<string | null>(null);
  const [busySchedTaskId, setBusySchedTaskId] = useState<string | null>(null);
  const [confirmDeleteSchedId, setConfirmDeleteSchedId] = useState<string | null>(null);

  // 5 Platform settings draft
  const [settingsDraft, setSettingsDraft] = useState<PlatformConfig>(platformConfig);
  const [cooldownInput, setCooldownInput] = useState<string>(String(platformConfig.imageCooldownSeconds));
  const [maxCharsInput, setMaxCharsInput] = useState<string>(String(platformConfig.maxMessageChars));
  const [savingSettings, setSavingSettings] = useState(false);

  // Model Mind (direct teaching chat + engraved core memory ledger)
  const [teachMessages, setTeachMessages] = useState<TeachChatMessage[]>([]);
  const [teachInput, setTeachInput] = useState('');
  const [teachSending, setTeachSending] = useState(false);
  const [manualMemoryText, setManualMemoryText] = useState('');
  const [manualMemoryCategory, setManualMemoryCategory] = useState<ModelMemoryCategory>('identity');
  const [savingMemories, setSavingMemories] = useState(false);
  const [confirmClearMemories, setConfirmClearMemories] = useState(false);
  const teachEndRef = useRef<HTMLDivElement | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<{ text: string; tone?: 'neutral' | 'danger' } | null>(null);

  const showToast = useCallback((text: string, tone: 'neutral' | 'danger' = 'neutral') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  // Keep platform settings draft in sync when Firestore updates
  useEffect(() => {
    setSettingsDraft(platformConfig);
    setCooldownInput(String(platformConfig.imageCooldownSeconds));
    setMaxCharsInput(String(platformConfig.maxMessageChars));
  }, [platformConfig]);

  // Escape key closes panel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Verify admin privileges against Firebase Auth + Firestore
  useEffect(() => {
    let active = true;
    setAuthChecking(true);
    checkIsCurrentUserAdmin(user)
      .then((res) => {
        if (!active) return;
        setAdminStatus(res);
        setAuthChecking(false);
      })
      .catch(() => {
        if (!active) return;
        setAdminStatus({ isAdmin: false, isPrimaryAdmin: false });
        setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  // Subscribe to all accounts when verified admin
  useEffect(() => {
    if (!adminStatus.isAdmin) {
      setAccounts([]);
      setAccountsLoading(false);
      return;
    }
    setAccountsLoading(true);
    setAccountsError(null);
    const unsub = subscribeToAllUserAccounts(
      (list) => {
        setAccounts(list);
        setAccountsLoading(false);
        setSelectedAccountId((prev) => {
          if (prev && list.some((a) => a.id === prev)) return prev;
          return list[0]?.id || null;
        });
      },
      (err) => {
        setAccountsLoading(false);
        setAccountsError(err.message);
      }
    );
    return () => unsub();
  }, [adminStatus.isAdmin]);

  // Load co-admins for primary admin
  useEffect(() => {
    if (!adminStatus.isPrimaryAdmin) {
      setCoAdmins([]);
      return;
    }
    fetchCoAdmins()
      .then(setCoAdmins)
      .catch(() => {});
  }, [adminStatus.isPrimaryAdmin]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) || null,
    [accounts, selectedAccountId]
  );

  // Sync account moderation form fields when selection changes
  useEffect(() => {
    setNoteDraft(selectedAccount?.adminNote || '');
    setBanReasonDraft(selectedAccount?.banReason || '');
    setTerminateReason(selectedAccount?.terminatedReason || '');
    setWipeChatsOnTerminate(false);
    setConfirmTerminate(false);
    setConfirmPurge(false);
    setActiveChatId(null);
    setChatSearch('');
  }, [selectedAccount?.id]);

  // Subscribe to all chats in real time whenever inspecting an account's Chats tab
  useEffect(() => {
    if (!adminStatus.isAdmin || !selectedAccount || section !== 'accounts' || inspectorTab !== 'chats') {
      return;
    }
    setChatsLoading(true);
    setChatsError(null);
    const unsub = subscribeToUserChatsAsAdmin(
      selectedAccount.id,
      (list) => {
        setSelectedChats(list);
        setChatsLoading(false);
        setActiveChatId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          if (selectedAccount.activeChatId && list.some((c) => c.id === selectedAccount.activeChatId)) {
            return selectedAccount.activeChatId;
          }
          return list[0]?.id || null;
        });
      },
      (err) => {
        setChatsLoading(false);
        setChatsError(err?.message || 'Failed to load chats.');
        setSelectedChats([]);
      }
    );
    return () => unsub();
  }, [adminStatus.isAdmin, selectedAccount?.id, section, inspectorTab]);

  // Filtered accounts for Scheduled Tasks monitor
  const schedAccountsFiltered = useMemo(() => {
    const q = schedSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      if (!q) return true;
      return (
        (a.displayName || '').toLowerCase().includes(q) ||
        (a.email || '').toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      );
    });
  }, [accounts, schedSearch]);

  // Keep a default selected account for Scheduled Tasks
  useEffect(() => {
    if (section !== 'scheduled_tasks') return;
    if (selectedSchedAccountId && accounts.some((a) => a.id === selectedSchedAccountId)) return;
    if (accounts[0]?.id) {
      setSelectedSchedAccountId(accounts[0].id);
    }
  }, [section, accounts, selectedSchedAccountId]);

  const selectedSchedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedSchedAccountId) || null,
    [accounts, selectedSchedAccountId]
  );

  // Subscribe to selected user's scheduled tasks in real time
  useEffect(() => {
    if (!adminStatus.isAdmin || section !== 'scheduled_tasks' || !selectedSchedAccountId) {
      return;
    }
    setAdminSchedLoading(true);
    setAdminSchedError(null);
    setConfirmDeleteSchedId(null);
    const unsub = subscribeToUserScheduledTasksAsAdmin(
      selectedSchedAccountId,
      (tasks) => {
        setAdminScheduledTasks(tasks);
        setAdminSchedLoading(false);
      },
      (err) => {
        setAdminSchedLoading(false);
        setAdminSchedError(err?.message || 'Failed to load scheduled tasks.');
        setAdminScheduledTasks([]);
      }
    );
    return () => unsub();
  }, [adminStatus.isAdmin, section, selectedSchedAccountId]);

  const handleToggleSchedTaskStatus = useCallback(
    async (task: ScheduledTask) => {
      if (!selectedSchedAccountId) return;
      const nextStatus = task.status === 'active' ? 'paused' : 'active';
      setBusySchedTaskId(task.id);
      try {
        await updateScheduledTaskStatusAsAdmin(selectedSchedAccountId, task.id, nextStatus);
        showToast(
          nextStatus === 'paused'
            ? tr
              ? 'Zamanlanmış görev duraklatıldı.'
              : 'Scheduled task paused.'
            : tr
            ? 'Zamanlanmış görev devam ettirildi.'
            : 'Scheduled task resumed.'
        );
      } catch (err: any) {
        showToast(err?.message || (tr ? 'Görev güncellenemedi.' : 'Could not update task.'), 'danger');
      } finally {
        setBusySchedTaskId(null);
      }
    },
    [selectedSchedAccountId, showToast, tr]
  );

  const handleDeleteSchedTask = useCallback(
    async (task: ScheduledTask) => {
      if (!selectedSchedAccountId) return;
      if (confirmDeleteSchedId !== task.id) {
        setConfirmDeleteSchedId(task.id);
        return;
      }
      setBusySchedTaskId(task.id);
      try {
        await deleteScheduledTaskAsAdmin(selectedSchedAccountId, task.id);
        setConfirmDeleteSchedId(null);
        showToast(tr ? 'Zamanlanmış görev silindi.' : 'Scheduled task deleted.');
      } catch (err: any) {
        showToast(err?.message || (tr ? 'Görev silinemedi.' : 'Could not delete task.'), 'danger');
      } finally {
        setBusySchedTaskId(null);
      }
    },
    [confirmDeleteSchedId, selectedSchedAccountId, showToast, tr]
  );

  // Sorted accounts for Current Chats live monitor (most recently active first)
  const liveAccountsSorted = useMemo(() => {
    const q = liveSearch.trim().toLowerCase();
    return [...accounts]
      .sort((a, b) => {
        const aLive = isAccountActiveNow(a, nowMs) ? 1 : 0;
        const bLive = isAccountActiveNow(b, nowMs) ? 1 : 0;
        if (aLive !== bLive) return bLive - aLive;
        const aHasChat = a.activeChatId ? 1 : 0;
        const bHasChat = b.activeChatId ? 1 : 0;
        if (aHasChat !== bHasChat) return bHasChat - aHasChat;
        const aMs = Math.max(toMillis(a.lastActiveAt), toMillis(a.updatedAt));
        const bMs = Math.max(toMillis(b.lastActiveAt), toMillis(b.updatedAt));
        return bMs - aMs;
      })
      .filter((acc) => {
        if (liveFilter === 'active_now' && !isAccountActiveNow(acc, nowMs)) return false;
        if (liveFilter === 'open_chat' && !acc.activeChatId) return false;
        if (!q) return true;
        return (
          (acc.displayName || '').toLowerCase().includes(q) ||
          (acc.email || '').toLowerCase().includes(q) ||
          (acc.activeChatTitle || '').toLowerCase().includes(q) ||
          acc.id.toLowerCase().includes(q)
        );
      });
  }, [accounts, liveSearch, liveFilter, nowMs]);

  // Keep a valid default selection in the Current Chats monitor
  useEffect(() => {
    if (liveAccountsSorted.length === 0) {
      setSelectedLiveAccountId(null);
      return;
    }
    setSelectedLiveAccountId((prev) => {
      if (prev && liveAccountsSorted.some((a) => a.id === prev)) return prev;
      return liveAccountsSorted[0].id;
    });
  }, [liveAccountsSorted]);

  const selectedLiveAccount = useMemo(
    () => accounts.find((a) => a.id === selectedLiveAccountId) || null,
    [accounts, selectedLiveAccountId]
  );

  // Real-time stream of the selected user's currently open chat (or fallback to most recent chat)
  useEffect(() => {
    if (!adminStatus.isAdmin || section !== 'live_chats' || !selectedLiveAccount) {
      setLiveChat(null);
      setLiveChatMode('none');
      setLiveChatLoading(false);
      setLiveChatError(null);
      return;
    }

    setLiveChatLoading(true);
    setLiveChatError(null);
    prevLiveMsgCountRef.current = 0;

    if (selectedLiveAccount.activeChatId) {
      const unsub = subscribeToSingleUserChatAsAdmin(
        selectedLiveAccount.id,
        selectedLiveAccount.activeChatId,
        (chat) => {
          setLiveChatLoading(false);
          setLiveChat(chat);
          setLiveChatMode(chat ? 'current' : 'none');
        },
        (err) => {
          setLiveChatLoading(false);
          setLiveChatError(err.message);
          setLiveChat(null);
          setLiveChatMode('none');
        }
      );
      return () => unsub();
    }

    // No active chat open right now — stream their most recent chat as fallback context
    const unsub = subscribeToUserChatsAsAdmin(
      selectedLiveAccount.id,
      (list) => {
        setLiveChatLoading(false);
        if (list.length > 0) {
          setLiveChat(list[0]);
          setLiveChatMode('recent');
        } else {
          setLiveChat(null);
          setLiveChatMode('none');
        }
      },
      (err) => {
        setLiveChatLoading(false);
        setLiveChatError(err.message);
        setLiveChat(null);
        setLiveChatMode('none');
      }
    );
    return () => unsub();
  }, [adminStatus.isAdmin, section, selectedLiveAccount?.id, selectedLiveAccount?.activeChatId]);

  // Auto-scroll live transcript when new messages arrive
  const liveMessageCount = Array.isArray(liveChat?.messages) ? liveChat.messages.length : 0;
  useEffect(() => {
    if (section !== 'live_chats') return;
    if (liveMessageCount > prevLiveMsgCountRef.current) {
      liveTranscriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    prevLiveMsgCountRef.current = liveMessageCount;
  }, [section, liveChat?.id, liveMessageCount]);

  // Filtered account list
  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      const banState = getAccountBanStatus(acc, nowMs);
      if (accountFilter === 'active' && (acc.terminated || banState.isBanned)) return false;
      if (accountFilter === 'banned' && (!banState.isBanned || acc.terminated)) return false;
      if (accountFilter === 'terminated' && !acc.terminated) return false;
      if (accountFilter === 'with_medals' && acc.medals.length === 0 && acc.customMedals.length === 0) return false;
      if (accountFilter === 'maxed' && acc.medals.length < 10) return false;
      if (!q) return true;
      return (
        (acc.displayName || '').toLowerCase().includes(q) ||
        (acc.email || '').toLowerCase().includes(q) ||
        acc.id.toLowerCase().includes(q)
      );
    });
  }, [accounts, searchQuery, accountFilter, nowMs]);

  const filteredChats = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    if (!q) return selectedChats;
    return selectedChats.filter((chat) => {
      if ((chat.title || '').toLowerCase().includes(q)) return true;
      return (chat.messages || []).some((m) => (m.content || '').toLowerCase().includes(q));
    });
  }, [selectedChats, chatSearch]);

  const activeChat = useMemo(
    () => selectedChats.find((c) => c.id === activeChatId) || null,
    [selectedChats, activeChatId]
  );

  // Summary metrics
  const stats = useMemo(() => {
    const total = accounts.length;
    const terminated = accounts.filter((a) => a.terminated).length;
    const banned = accounts.filter((a) => !a.terminated && getAccountBanStatus(a, nowMs).isBanned).length;
    const totalMedals = accounts.reduce((sum, a) => sum + a.medals.length + a.customMedals.length, 0);
    const maxedAccounts = accounts.filter((a) => a.medals.length === 10).length;
    const activeNow = accounts.filter((a) => isAccountActiveNow(a, nowMs)).length;
    const withOpenChat = accounts.filter((a) => !!a.activeChatId).length;
    return { total, banned, terminated, totalMedals, maxedAccounts, activeNow, withOpenChat };
  }, [accounts, nowMs]);

  const selectedAccountBan = useMemo(
    () => getAccountBanStatus(selectedAccount, nowMs),
    [selectedAccount, nowMs]
  );

  const resolvedBanMinutes = useMemo(() => {
    if (banDurationPreset !== 'custom') {
      return BAN_PRESETS.find((p) => p.id === banDurationPreset)?.minutes ?? 1440;
    }
    const parsed = Number(banCustomAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    const mult = banCustomUnit === 'days' ? 1440 : banCustomUnit === 'hours' ? 60 : 1;
    return Math.min(365 * 24 * 60, Math.max(1, Math.round(parsed * mult)));
  }, [banDurationPreset, banCustomAmount, banCustomUnit]);

  // Handlers
  const handleToggleMedal = async (account: UserAccountRecord, medalId: MedalId) => {
    setBusyMedalId(`${account.id}:${medalId}`);
    try {
      const has = account.medals.includes(medalId);
      const next: MedalId[] = has
        ? account.medals.filter((m) => m !== medalId)
        : [...account.medals, medalId];
      await updateAccountMedals(account.id, next);
      showToast(
        has
          ? tr
            ? 'Madalya hesaptan kaldırıldı.'
            : 'Medal removed from account.'
          : tr
          ? 'Madalya hesaba eklendi.'
          : 'Medal awarded to account.'
      );
    } catch {
      showToast(tr ? 'Madalya güncellenemedi.' : 'Could not update medal.', 'danger');
    } finally {
      setBusyMedalId(null);
    }
  };

  const handleSetAllMedals = async (account: UserAccountRecord, awardAll: boolean) => {
    setBusyMedalId(`${account.id}:__all`);
    try {
      const next: MedalId[] = awardAll ? MEDAL_CATALOG.map((m) => m.id) : [];
      await updateAccountMedals(account.id, next);
      showToast(
        awardAll
          ? tr
            ? '10 madalyanın tamamı eklendi.'
            : 'All 10 medals awarded.'
          : tr
          ? 'Tüm madalyalar temizlendi.'
          : 'All medals cleared.'
      );
    } catch {
      showToast(tr ? 'Madalyalar güncellenemedi.' : 'Could not update medals.', 'danger');
    } finally {
      setBusyMedalId(null);
    }
  };

  const handleAwardCustomMedal = async (
    account: UserAccountRecord,
    resetDraftAfter = false
  ) => {
    const trimmedName = customMedalName.trim();
    if (!trimmedName) {
      showToast(
        tr ? 'Özel madalya için bir ad yaz.' : 'Enter a name for the custom medal.',
        'danger'
      );
      return;
    }
    if (account.customMedals.length >= MAX_CUSTOM_MEDALS) {
      showToast(
        tr
          ? `Bu hesap en fazla ${MAX_CUSTOM_MEDALS} özel madalya alabilir.`
          : `This account has reached the ${MAX_CUSTOM_MEDALS} custom medal limit.`,
        'danger'
      );
      return;
    }
    setBusyCustomMedalKey(`award:${account.id}`);
    try {
      const newMedal = createCustomMedalDraft({
        name: trimmedName,
        description: customMedalDesc,
        icon: customMedalIcon,
        color: customMedalColor,
      });
      await updateAccountCustomMedals(account.id, [...account.customMedals, newMedal]);
      showToast(
        tr
          ? `"${newMedal.name}" özel madalyası verildi.`
          : `Awarded "${newMedal.name}" custom medal.`
      );
      if (resetDraftAfter) {
        setCustomMedalName('');
        setCustomMedalDesc('');
      }
    } catch {
      showToast(
        tr ? 'Özel madalya eklenemedi.' : 'Could not award custom medal.',
        'danger'
      );
    } finally {
      setBusyCustomMedalKey(null);
    }
  };

  const handleRevokeCustomMedal = async (account: UserAccountRecord, medal: CustomMedal) => {
    setBusyCustomMedalKey(`revoke:${account.id}:${medal.id}`);
    try {
      const next = account.customMedals.filter((m) => m.id !== medal.id);
      await updateAccountCustomMedals(account.id, next);
      showToast(
        tr
          ? `"${medal.name}" özel madalyası kaldırıldı.`
          : `Removed "${medal.name}" custom medal.`
      );
    } catch {
      showToast(
        tr ? 'Özel madalya kaldırılamadı.' : 'Could not remove custom medal.',
        'danger'
      );
    } finally {
      setBusyCustomMedalKey(null);
    }
  };

  const renderCustomMedalDesigner = (targetAccount?: UserAccountRecord) => {
    const activeColorClass = getCustomMedalAccentClass(customMedalColor);
    const previewTitle =
      customMedalName.trim() || (tr ? 'Özel Madalya Adı' : 'Custom Medal Title');
    const previewDesc = customMedalDesc.trim();
    const isAwardingTarget =
      !!targetAccount && busyCustomMedalKey === `award:${targetAccount.id}`;
    const atLimit =
      !!targetAccount && targetAccount.customMedals.length >= MAX_CUSTOM_MEDALS;

    return (
      <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] p-4 sm:p-5 space-y-4">
        {/* Live Preview */}
        <div className="rounded-xl border border-[var(--bd)] bg-[var(--surf)] px-3.5 py-3 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg border border-[var(--bd)] bg-[var(--card)] flex items-center justify-center shrink-0">
            <CustomMedalGlyph icon={customMedalIcon} className={`w-5 h-5 ${activeColorClass}`} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[var(--tx)] truncate">
                {previewTitle}
              </span>
              <span className="text-[11px] font-medium text-[var(--mut)] shrink-0">
                {tr ? 'Önizleme' : 'Preview'}
              </span>
            </div>
            <p className="text-xs text-[var(--mut)] truncate mt-0.5">
              {previewDesc ||
                (tr
                  ? 'Kullanıcı madalyanın üzerine geldiğinde bu açıklama görünür.'
                  : 'Shown in the tooltip when users hover this medal.')}
            </p>
          </div>
        </div>

        {/* Name & Description */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--tx)]">
              {tr ? 'Madalya adı' : 'Medal name'}
            </label>
            <input
              type="text"
              value={customMedalName}
              onChange={(e) => setCustomMedalName(e.target.value)}
              maxLength={40}
              placeholder={tr ? 'Örn. Erken Destekçi, VIP, Şampiyon' : 'e.g. Early Supporter, VIP, Champion'}
              className="well-3d w-full px-3 py-2 rounded-xl text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--tx)]">
              {tr ? 'Açıklama (isteğe bağlı)' : 'Description (optional)'}
            </label>
            <input
              type="text"
              value={customMedalDesc}
              onChange={(e) => setCustomMedalDesc(e.target.value)}
              maxLength={140}
              placeholder={tr ? 'Kısa ödül açıklaması…' : 'Short award reason…'}
              className="well-3d w-full px-3 py-2 rounded-xl text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
            />
          </div>
        </div>

        {/* Icon Chooser (24 icons) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--tx)]">
              {tr ? 'Simge seç' : 'Choose icon'}
            </span>
            <span className="text-xs text-[var(--mut)]">
              {CUSTOM_MEDAL_ICONS.find((i) => i.id === customMedalIcon)?.label[lang]}
            </span>
          </div>
          <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
            {CUSTOM_MEDAL_ICONS.map((iconOpt) => {
              const selected = customMedalIcon === iconOpt.id;
              return (
                <button
                  key={iconOpt.id}
                  type="button"
                  onClick={() => setCustomMedalIcon(iconOpt.id)}
                  title={iconOpt.label[lang]}
                  aria-label={iconOpt.label[lang]}
                  aria-pressed={selected}
                  className={`h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--surf)] border-[var(--tx)] shadow-xs'
                      : 'bg-[var(--bg)] border-[var(--bd)] hover:border-[var(--mut)]'
                  }`}
                >
                  <CustomMedalGlyph
                    icon={iconOpt.id}
                    className={`w-4 h-4 ${selected ? activeColorClass : 'text-[var(--mut)]'}`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Color Tone Picker (10 tones) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--tx)]">
              {tr ? 'Simge rengi' : 'Icon color'}
            </span>
            <span className="text-xs text-[var(--mut)]">
              {CUSTOM_MEDAL_COLORS.find((c) => c.id === customMedalColor)?.label[lang]}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {CUSTOM_MEDAL_COLORS.map((tone) => {
              const selected = customMedalColor === tone.id;
              return (
                <button
                  key={tone.id}
                  type="button"
                  onClick={() => setCustomMedalColor(tone.id)}
                  title={tone.label[lang]}
                  aria-label={tone.label[lang]}
                  aria-pressed={selected}
                  className={`w-7 h-7 rounded-full border flex items-center justify-center transition-transform cursor-pointer ${
                    selected
                      ? 'border-[var(--tx)] scale-110 ring-2 ring-[var(--tx)]/20'
                      : 'border-[var(--bd)] hover:scale-105'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full ${tone.swatchClass}`} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Direct Award button when inside Account Inspector */}
        {targetAccount && (
          <div className="pt-1 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--bd)]">
            <span className="text-xs text-[var(--mut)] tabular-nums">
              {targetAccount.customMedals.length}/{MAX_CUSTOM_MEDALS}{' '}
              {tr ? 'özel madalya' : 'custom medals'}
            </span>
            <button
              type="button"
              disabled={isAwardingTarget || !customMedalName.trim() || atLimit}
              onClick={() => handleAwardCustomMedal(targetAccount, true)}
              className="btn-3d-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {isAwardingTarget
                  ? tr
                    ? 'Ekleniyor…'
                    : 'Awarding…'
                  : tr
                  ? 'Özel Madalya Ver'
                  : 'Give Custom Medal'}
              </span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const handleSaveNote = async () => {
    if (!selectedAccount) return;
    setSavingNote(true);
    try {
      await updateAccountAdminNote(selectedAccount.id, noteDraft);
      showToast(tr ? 'Yönetici notu kaydedildi.' : 'Admin note saved.');
    } catch {
      showToast(tr ? 'Not kaydedilemedi.' : 'Failed to save note.', 'danger');
    } finally {
      setSavingNote(false);
    }
  };

  const handleApplyTimedBan = async () => {
    if (!selectedAccount) return;
    if (selectedAccount.email.toLowerCase() === PRIMARY_ADMIN_EMAIL) {
      showToast(
        tr ? 'Ana yönetici hesabı banlanamaz.' : 'Primary admin account cannot be banned.',
        'danger'
      );
      return;
    }
    if (resolvedBanMinutes < 1) {
      showToast(
        tr ? 'Geçerli bir ban süresi gir (en az 1 dakika).' : 'Enter a valid ban duration (at least 1 minute).',
        'danger'
      );
      return;
    }
    setActionBusy(true);
    try {
      await setAccountTimedBan(selectedAccount.id, resolvedBanMinutes, banReasonDraft);
      showToast(
        tr
          ? `Zamanlı ban uygulandı (${formatBanRemainingShort(resolvedBanMinutes * 60_000, lang)}).`
          : `Timed ban applied (${formatBanRemainingShort(resolvedBanMinutes * 60_000, lang)}).`,
        'danger'
      );
    } catch {
      showToast(tr ? 'Zamanlı ban uygulanamadı.' : 'Failed to apply timed ban.', 'danger');
    } finally {
      setActionBusy(false);
    }
  };

  const handleLiftTimedBan = async () => {
    if (!selectedAccount) return;
    setActionBusy(true);
    try {
      await setAccountTimedBan(selectedAccount.id, null, '');
      setBanReasonDraft('');
      showToast(tr ? 'Zamanlı ban kaldırıldı.' : 'Timed ban lifted.');
    } catch {
      showToast(tr ? 'Ban kaldırılamadı.' : 'Failed to lift timed ban.', 'danger');
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleTerminate = async (terminate: boolean) => {
    if (!selectedAccount) return;
    if (selectedAccount.email.toLowerCase() === PRIMARY_ADMIN_EMAIL) {
      showToast(
        tr ? 'Ana yönetici hesabı sonlandırılamaz.' : 'Primary admin account cannot be terminated.',
        'danger'
      );
      return;
    }
    setActionBusy(true);
    try {
      await setAccountTermination(
        selectedAccount.id,
        terminate,
        terminateReason,
        terminate && wipeChatsOnTerminate
      );
      setConfirmTerminate(false);
      if (terminate && wipeChatsOnTerminate) {
        setSelectedChats([]);
        setActiveChatId(null);
      }
      showToast(
        terminate
          ? tr
            ? 'Hesap sonlandırıldı.'
            : 'Account terminated.'
          : tr
          ? 'Hesap yeniden etkinleştirildi.'
          : 'Account reinstated.',
        terminate ? 'danger' : 'neutral'
      );
    } catch {
      showToast(tr ? 'İşlem tamamlanamadı.' : 'Action failed.', 'danger');
    } finally {
      setActionBusy(false);
    }
  };

  const handlePurgeAccount = async () => {
    if (!selectedAccount) return;
    if (selectedAccount.email.toLowerCase() === PRIMARY_ADMIN_EMAIL) {
      showToast(
        tr ? 'Ana yönetici verisi silinemez.' : 'Primary admin record cannot be purged.',
        'danger'
      );
      return;
    }
    setActionBusy(true);
    try {
      await purgeAccountDataAsAdmin(selectedAccount.id);
      setConfirmPurge(false);
      setSelectedChats([]);
      setActiveChatId(null);
      showToast(tr ? 'Hesap verileri kalıcı olarak silindi.' : 'Account data permanently purged.', 'danger');
    } catch {
      showToast(tr ? 'Hesap verisi silinemedi.' : 'Failed to purge account data.', 'danger');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteSingleChat = async (chatId: string, targetUid?: string) => {
    const uid = targetUid || selectedAccount?.id;
    if (!uid) return;
    setDeletingChatId(chatId);
    try {
      await deleteUserChatAsAdmin(uid, chatId);
      setSelectedChats((prev) => prev.filter((c) => c.id !== chatId));
      if (activeChatId === chatId) setActiveChatId(null);
      if (liveChat?.id === chatId) setLiveChat(null);
      showToast(tr ? 'Sohbet kaydı silindi.' : 'Chat record deleted.');
    } catch {
      showToast(tr ? 'Sohbet silinemedi.' : 'Could not delete chat.', 'danger');
    } finally {
      setDeletingChatId(null);
    }
  };

  const handleToggleCoAdmin = async (account: UserAccountRecord) => {
    if (!adminStatus.isPrimaryAdmin) return;
    if (account.email.toLowerCase() === PRIMARY_ADMIN_EMAIL) return;
    const isCo = coAdmins.some((c) => c.uid === account.id);
    setActionBusy(true);
    try {
      if (isCo) {
        await revokeCoAdmin(account.id);
        setCoAdmins((prev) => prev.filter((c) => c.uid !== account.id));
        showToast(tr ? 'Yönetici yetkisi kaldırıldı.' : 'Co-admin access revoked.');
      } else {
        await grantCoAdmin(account.id, account.email);
        setCoAdmins((prev) => [...prev, { uid: account.id, email: account.email }]);
        showToast(tr ? 'Yönetici yetkisi verildi.' : 'Co-admin access granted.');
      }
    } catch {
      showToast(tr ? 'Yetki güncellenemedi.' : 'Failed to update admin access.', 'danger');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      await savePlatformConfig(settingsDraft, user?.email || user?.uid || 'admin');
      showToast(tr ? '5 platform ayarı kaydedildi ve yayınlandı.' : 'All 5 platform settings saved and live.');
    } catch {
      showToast(tr ? 'Ayarlar kaydedilemedi.' : 'Could not save settings.', 'danger');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetSettings = async () => {
    setSavingSettings(true);
    try {
      const resetPayload = { ...DEFAULT_PLATFORM_CONFIG };
      setSettingsDraft(resetPayload);
      await savePlatformConfig(resetPayload, user?.email || user?.uid || 'admin');
      showToast(tr ? 'Ayarlar varsayılan değerlere döndürüldü.' : 'Platform settings reset to defaults.');
    } catch {
      showToast(tr ? 'Sıfırlama başarısız.' : 'Reset failed.', 'danger');
    } finally {
      setSavingSettings(false);
    }
  };

  // Auto-scroll Model Mind chat when new messages arrive
  useEffect(() => {
    if (section === 'model_mind' && teachMessages.length > 0) {
      teachEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [section, teachMessages.length, teachSending]);

  const getMemoryCategoryLabel = (cat: ModelMemoryCategory): string => {
    const found = MODEL_MEMORY_CATEGORIES.find((c) => c.id === cat);
    if (!found) return tr ? 'Bilgi' : 'Knowledge';
    return tr ? found.labelTr : found.labelEn;
  };

  const handleSendTeachMessage = async (overrideText?: string) => {
    const text = (typeof overrideText === 'string' ? overrideText : teachInput).trim();
    if (!text || teachSending) return;

    const userMsg: TeachChatMessage = {
      id: `tu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      content: text,
    };

    const nextHistory = [...teachMessages, userMsg];
    setTeachMessages(nextHistory);
    if (typeof overrideText !== 'string') {
      setTeachInput('');
    }
    setTeachSending(true);
    setConfirmClearMemories(false);

    try {
      const res = await fetch(apiUrl('/api/admin/teach-model'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: teachMessages.slice(-14).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          existingMemories: modelMemories.map((m) => ({
            id: m.id,
            text: m.text,
            category: m.category,
          })),
          lang,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error ||
            (tr ? 'Model şu anda yanıt veremedi.' : 'Model could not respond right now.')
        );
      }

      const rawAdd: Array<{ text: string; category: ModelMemoryCategory }> = Array.isArray(
        data?.addMemories
      )
        ? data.addMemories
        : [];
      const rawRemoveIds: string[] = Array.isArray(data?.removeMemoryIds)
        ? data.removeMemoryIds
        : [];

      const removeIdSet = new Set(rawRemoveIds);
      const removedTexts = modelMemories
        .filter((m) => removeIdSet.has(m.id))
        .map((m) => m.text);

      let nextMemories = modelMemories.filter((m) => !removeIdSet.has(m.id));
      const existingLower = new Set(nextMemories.map((m) => m.text.trim().toLowerCase()));
      const actuallyAdded: Array<{ text: string; category: ModelMemoryCategory }> = [];
      const actor = user?.email || user?.uid || 'admin';

      for (const item of rawAdd) {
        const cleanedText = String(item?.text || '').trim().slice(0, 320);
        if (!cleanedText) continue;
        const key = cleanedText.toLowerCase();
        if (existingLower.has(key)) continue;
        if (nextMemories.length >= MAX_MODEL_MEMORIES) break;
        const cat: ModelMemoryCategory =
          item.category === 'identity' ||
          item.category === 'knowledge' ||
          item.category === 'behavior' ||
          item.category === 'rule'
            ? item.category
            : 'knowledge';
        nextMemories = [
          ...nextMemories,
          createModelMemoryItem({ text: cleanedText, category: cat, createdBy: actor }),
        ];
        existingLower.add(key);
        actuallyAdded.push({ text: cleanedText, category: cat });
      }

      if (actuallyAdded.length > 0 || removedTexts.length > 0) {
        setSavingMemories(true);
        try {
          await saveModelMemories(nextMemories, actor);
          showToast(
            tr
              ? 'Model hafızasına kazındı ve tüm modellerde aktif edildi.'
              : 'Engraved into model memory and active across all models.'
          );
        } catch {
          showToast(
            tr
              ? 'Hafıza Firestore’a kaydedilemedi. Yetkini kontrol et.'
              : 'Could not save memory to Firestore. Check admin permissions.',
            'danger'
          );
        } finally {
          setSavingMemories(false);
        }
      }

      const replyText =
        typeof data?.reply === 'string' && data.reply.trim()
          ? data.reply.trim()
          : tr
          ? 'Anlaşıldı, bunu kalıcı olarak hafızama işledim.'
          : 'Understood, engraved into my permanent memory.';

      setTeachMessages((prev) => [
        ...prev,
        {
          id: `ta-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          content: replyText,
          addedMemories: actuallyAdded,
          removedTexts,
        },
      ]);
    } catch (err: any) {
      const msg =
        err?.message ||
        (tr ? 'Modelle iletişim kurulurken hata oluştu.' : 'Failed to reach model trainer.');
      setTeachMessages((prev) => [
        ...prev,
        {
          id: `te-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          content: msg,
          error: true,
        },
      ]);
      showToast(msg, 'danger');
    } finally {
      setTeachSending(false);
    }
  };

  const handleManualAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualMemoryText.trim().slice(0, 320);
    if (!cleaned || savingMemories) return;
    if (modelMemories.length >= MAX_MODEL_MEMORIES) {
      showToast(
        tr
          ? `En fazla ${MAX_MODEL_MEMORIES} kalıcı bilgi saklanabilir.`
          : `Up to ${MAX_MODEL_MEMORIES} permanent memories can be stored.`,
        'danger'
      );
      return;
    }
    if (modelMemories.some((m) => m.text.trim().toLowerCase() === cleaned.toLowerCase())) {
      showToast(tr ? 'Bu bilgi zaten hafızada kayıtlı.' : 'This memory is already stored.');
      return;
    }
    setSavingMemories(true);
    try {
      const actor = user?.email || user?.uid || 'admin';
      const next = [
        ...modelMemories,
        createModelMemoryItem({ text: cleaned, category: manualMemoryCategory, createdBy: actor }),
      ];
      await saveModelMemories(next, actor);
      setManualMemoryText('');
      showToast(tr ? 'Bilgi modelin aklına kazındı.' : 'Fact engraved into model memory.');
    } catch {
      showToast(tr ? 'Bilgi kaydedilemedi.' : 'Could not save memory.', 'danger');
    } finally {
      setSavingMemories(false);
    }
  };

  const handleDeleteMemoryItem = async (memoryId: string) => {
    if (savingMemories) return;
    setSavingMemories(true);
    try {
      const actor = user?.email || user?.uid || 'admin';
      const next = modelMemories.filter((m) => m.id !== memoryId);
      await saveModelMemories(next, actor);
      showToast(tr ? 'Bilgi model hafızasından silindi.' : 'Memory removed.');
    } catch {
      showToast(tr ? 'Bilgi silinemedi.' : 'Could not remove memory.', 'danger');
    } finally {
      setSavingMemories(false);
    }
  };

  const handleClearAllMemories = async () => {
    if (!confirmClearMemories) {
      setConfirmClearMemories(true);
      return;
    }
    if (savingMemories) return;
    setSavingMemories(true);
    try {
      const actor = user?.email || user?.uid || 'admin';
      await saveModelMemories([], actor);
      setConfirmClearMemories(false);
      showToast(tr ? 'Tüm kalıcı model hafızası temizlendi.' : 'All core memories cleared.');
    } catch {
      showToast(tr ? 'Temizleme başarısız.' : 'Could not clear memories.', 'danger');
    } finally {
      setSavingMemories(false);
    }
  };

  const settingsDirty = useMemo(() => {
    return (
      settingsDraft.endOfEraEnabled !== platformConfig.endOfEraEnabled ||
      settingsDraft.maintenanceMode !== platformConfig.maintenanceMode ||
      settingsDraft.maintenanceMessage !== platformConfig.maintenanceMessage ||
      settingsDraft.announcementEnabled !== platformConfig.announcementEnabled ||
      settingsDraft.announcementText !== platformConfig.announcementText ||
      settingsDraft.allowGuestAccess !== platformConfig.allowGuestAccess ||
      settingsDraft.imageGenEnabled !== platformConfig.imageGenEnabled ||
      settingsDraft.imageCooldownSeconds !== platformConfig.imageCooldownSeconds ||
      settingsDraft.defaultDepth !== platformConfig.defaultDepth ||
      settingsDraft.maxMessageChars !== platformConfig.maxMessageChars
    );
  }, [settingsDraft, platformConfig]);

  const focusedMedal = useMemo(
    () => MEDAL_CATALOG.find((m) => m.id === focusedMedalId) || MEDAL_CATALOG[0],
    [focusedMedalId]
  );

  // Loading or unauthorized gate view
  if (authChecking) {
    return (
      <div className="fixed inset-0 z-[95] bg-[var(--bg)] text-[var(--tx)] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-[var(--mut)]">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>{tr ? 'Yetki doğrulanıyor…' : 'Verifying access…'}</span>
        </div>
      </div>
    );
  }

  if (!adminStatus.isAdmin) {
    return (
      <div className="fixed inset-0 z-[95] bg-[var(--bg)] text-[var(--tx)] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[var(--card)] border border-[var(--bd)] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="w-10 h-10 rounded-xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 text-[var(--tx)]" />
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors"
              aria-label={tr ? 'Kapat' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-semibold tracking-tight text-[var(--tx)]">
              {tr ? 'Doğrulanmış yönetici oturumu gerekli' : 'Verified administrator sign-in required'}
            </h2>
            <p className="text-sm text-[var(--mut)] leading-relaxed">
              {user
                ? tr
                  ? `Şu anda ${user.email || 'misafir'} hesabı ile bağlısın. Bu kontrol paneli yalnızca doğrulanmış yönetici hesaplarına açıktır.`
                  : `You are signed in as ${user.email || 'a non-admin account'}. This control panel requires a verified administrator account.`
                : tr
                ? 'Hesap yönetimi, madalya dağıtımı ve sohbet incelemesi için yetkili yönetici hesabınla giriş yap.'
                : 'Sign in with an authorized administrator account to manage medals, inspect older chats, and configure platform settings.'}
            </p>
          </div>
          <div className="flex items-center gap-3 pt-1">
            {!user && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth('in');
                }}
                className="btn-3d-primary flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>{tr ? 'Giriş Yap' : 'Sign In'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn-3d-soft flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{tr ? 'Longclaw’a Dön' : 'Return to Longclaw'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[95] bg-[var(--bg)] text-[var(--tx)] flex flex-col overflow-hidden">
      {/* Top Bar — strictly breadcrumb on left, primary return action on right */}
      <header className="h-14 shrink-0 border-b border-[var(--bd)] bg-[var(--card)] px-4 sm:px-6 flex items-center justify-between gap-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-sm font-semibold tracking-tight text-[var(--tx)] whitespace-nowrap shrink-0">
            Longclaw
          </span>
          <span className="text-[var(--mut)] text-xs" aria-hidden="true">
            /
          </span>
          <span className="text-sm text-[var(--mut)] truncate">
            {section === 'live_chats'
              ? tr
                ? 'Anlık Sohbetler'
                : 'Current Chats'
              : section === 'accounts'
              ? tr
                ? 'Hesaplar & Sohbetler'
                : 'Accounts & Chats'
              : section === 'scheduled_tasks'
              ? tr
                ? 'Zamanlanmış Görevler'
                : 'Scheduled Tasks'
              : section === 'medals'
              ? tr
                ? '10 Madalya Kataloğu'
                : '10-Medal Registry'
              : tr
              ? '5 Platform Ayarı'
              : '5 Platform Settings'}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden md:inline text-xs text-[var(--mut)] truncate max-w-[220px]">
            {user?.email}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="btn-3d-primary inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{tr ? 'Longclaw’a Dön' : 'Return to Longclaw'}</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Canvas */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Left Navigation Sidebar */}
        <aside className="md:w-[248px] shrink-0 border-b md:border-b-0 md:border-r border-[var(--bd)] bg-[var(--surf)] p-3 md:p-4 flex md:flex-col gap-2 overflow-x-auto md:overflow-y-auto no-scrollbar">
          <nav className="flex md:flex-col gap-1 min-w-max md:min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSection('live_chats')}
              className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === 'live_chats'
                  ? 'bg-[var(--card)] text-[var(--tx)] border border-[var(--bd)]'
                  : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Activity className="w-4 h-4 shrink-0" />
                <span>{tr ? 'Anlık Sohbetler' : 'Current Chats'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs tabular-nums text-[var(--mut)]">
                {stats.activeNow > 0 && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"
                    aria-hidden="true"
                  />
                )}
                <span>{stats.withOpenChat}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSection('accounts')}
              className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === 'accounts'
                  ? 'bg-[var(--card)] text-[var(--tx)] border border-[var(--bd)]'
                  : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Users className="w-4 h-4 shrink-0" />
                <span>{tr ? 'Hesaplar' : 'Accounts'}</span>
              </span>
              <span className="text-xs tabular-nums text-[var(--mut)]">{stats.total}</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('scheduled_tasks')}
              className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === 'scheduled_tasks'
                  ? 'bg-[var(--card)] text-[var(--tx)] border border-[var(--bd)]'
                  : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <CalendarClock className="w-4 h-4 shrink-0" />
                <span>{tr ? 'Zamanlanmış Görevler' : 'Scheduled Tasks'}</span>
              </span>
              {selectedSchedAccountId && section === 'scheduled_tasks' && (
                <span className="text-xs tabular-nums text-[var(--mut)]">{adminScheduledTasks.length}</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSection('medals')}
              className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === 'medals'
                  ? 'bg-[var(--card)] text-[var(--tx)] border border-[var(--bd)]'
                  : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Award className="w-4 h-4 shrink-0" />
                <span>{tr ? 'Madalyalar' : 'Medals'}</span>
              </span>
              <span className="text-xs tabular-nums text-[var(--mut)]">10</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('model_mind')}
              className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === 'model_mind'
                  ? 'bg-[var(--card)] text-[var(--tx)] border border-[var(--bd)]'
                  : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Brain className="w-4 h-4 shrink-0" />
                <span>{tr ? 'Model Zihni' : 'Model Mind'}</span>
              </span>
              <span className="text-xs tabular-nums text-[var(--mut)]">{modelMemories.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('settings')}
              className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === 'settings'
                  ? 'bg-[var(--card)] text-[var(--tx)] border border-[var(--bd)]'
                  : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span>{tr ? 'Platform Ayarları' : 'Platform Settings'}</span>
              </span>
              <span className="text-xs tabular-nums text-[var(--mut)]">5</span>
            </button>
          </nav>

          {/* Compact Desktop Summary Ledger */}
          <div className="hidden md:block pt-4 mt-auto border-t border-[var(--bd)] space-y-2.5 text-xs">
            <div className="flex items-center justify-between text-[var(--mut)]">
              <span>{tr ? 'Şu An Aktif' : 'Active Now'}</span>
              <span className="inline-flex items-center gap-1.5 tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                {stats.activeNow > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                )}
                <span>{stats.activeNow}</span>
              </span>
            </div>
            <div className="flex items-center justify-between text-[var(--mut)]">
              <span>{tr ? 'Toplam Hesap' : 'Total Accounts'}</span>
              <span className="tabular-nums text-[var(--tx)] font-medium">{stats.total}</span>
            </div>
            <div className="flex items-center justify-between text-[var(--mut)]">
              <span>{tr ? 'Model Hafızası' : 'Model Memories'}</span>
              <span className="tabular-nums text-[var(--tx)] font-medium">
                {modelMemories.length}/{MAX_MODEL_MEMORIES}
              </span>
            </div>
            <div className="flex items-center justify-between text-[var(--mut)]">
              <span>{tr ? 'Verilen Madalya' : 'Medals Awarded'}</span>
              <span className="tabular-nums text-[var(--tx)] font-medium">{stats.totalMedals}</span>
            </div>
            <div className="flex items-center justify-between text-[var(--mut)]">
              <span>{tr ? '10/10 Madalyalı' : '10/10 Full Medal'}</span>
              <span className="tabular-nums text-[var(--tx)] font-medium">{stats.maxedAccounts}</span>
            </div>
            <div className="flex items-center justify-between text-[var(--mut)]">
              <span>{tr ? 'Zamanlı Banlı' : 'Timed Bans'}</span>
              <span className="tabular-nums text-amber-600 dark:text-amber-400 font-medium">
                {stats.banned}
              </span>
            </div>
            <div className="flex items-center justify-between text-[var(--mut)]">
              <span>{tr ? 'Sonlandırılan' : 'Terminated'}</span>
              <span className="tabular-nums text-red-600 dark:text-red-400 font-medium">
                {stats.terminated}
              </span>
            </div>
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col">
          {/* SECTION 1: ACCOUNTS + MEDALS + OLDER CHATS + TERMINATION */}
          {section === 'accounts' && (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* Left Column: Searchable Account Roster */}
              <div className="lg:w-[370px] xl:w-[400px] shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--bd)] flex flex-col min-h-[240px] max-h-[42vh] lg:max-h-none">
                <div className="p-4 border-b border-[var(--bd)] space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={tr ? 'İsim, e-posta veya UID ara…' : 'Search name, email, or UID…'}
                      className="well-3d w-full pl-9 pr-3 py-2 rounded-xl text-sm text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surf)] border border-[var(--bd)] overflow-x-auto no-scrollbar">
                    {(
                      [
                        { id: 'all', label: tr ? 'Tümü' : 'All' },
                        { id: 'active', label: tr ? 'Aktif' : 'Active' },
                        { id: 'banned', label: tr ? 'Banlı' : 'Banned' },
                        { id: 'terminated', label: tr ? 'Sonlandırılan' : 'Terminated' },
                        { id: 'with_medals', label: tr ? 'Madalyalı' : 'Medals' },
                        { id: 'maxed', label: '10/10' },
                      ] as { id: AccountFilter; label: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAccountFilter(f.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          accountFilter === f.id
                            ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                            : 'text-[var(--mut)] hover:text-[var(--tx)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[var(--bd)]">
                  {accountsLoading ? (
                    <div className="p-4 space-y-3">
                      {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="h-14 rounded-xl bg-[var(--surf)] animate-pulse" />
                      ))}
                    </div>
                  ) : accountsError ? (
                    <div className="p-6 text-sm text-red-600 dark:text-red-400 space-y-2">
                      <p className="font-medium">
                        {tr ? 'Hesaplar yüklenemedi' : 'Failed to load accounts'}
                      </p>
                      <p className="text-xs text-[var(--mut)] break-words">{accountsError}</p>
                    </div>
                  ) : filteredAccounts.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[var(--mut)]">
                      {tr ? 'Filtreye uyan hesap bulunamadı.' : 'No accounts match your filter.'}
                    </div>
                  ) : (
                    filteredAccounts.map((acc) => {
                      const isSelected = acc.id === selectedAccount?.id;
                      const initial = (acc.displayName || acc.email || 'U')[0].toUpperCase();
                      const accBan = getAccountBanStatus(acc, nowMs);
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setSelectedAccountId(acc.id)}
                          className={`w-full text-left px-4 py-3.5 flex items-center gap-3 transition-colors ${
                            isSelected ? 'bg-[var(--surf)]' : 'hover:bg-[var(--surf)]/50'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-full bg-[var(--card)] border border-[var(--bd)] flex items-center justify-center text-xs font-semibold text-[var(--tx)] shrink-0 overflow-hidden">
                            {acc.photoURL ? (
                              <img
                                src={acc.photoURL}
                                alt={acc.displayName || acc.email}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              initial
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-sm font-medium text-[var(--tx)] truncate">
                                  {acc.displayName || acc.email || acc.id}
                                </span>
                                <MedalIconsRow
                                  medals={acc.medals}
                                  customMedals={acc.customMedals}
                                  lang={lang}
                                  size="xs"
                                  maxVisible={4}
                                />
                              </div>
                              <span className="text-xs tabular-nums text-[var(--mut)] shrink-0">
                                {acc.medals.length}/10
                                {acc.customMedals.length > 0 ? ` +${acc.customMedals.length}` : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-[var(--mut)] mt-0.5 truncate">
                              <span className="truncate">{acc.email || acc.id}</span>
                              {acc.terminated ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-red-600 dark:text-red-400 font-medium shrink-0">
                                    {tr ? 'Sonlandırıldı' : 'Terminated'}
                                  </span>
                                </>
                              ) : accBan.isBanned ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-600 dark:text-amber-400 font-medium tabular-nums shrink-0">
                                    {tr ? 'Banlı' : 'Banned'} ({formatBanRemainingShort(accBan.remainingMs, lang)})
                                  </span>
                                </>
                              ) : null}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--mut)] shrink-0" />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Column: Account Inspector */}
              <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--bg)]">
                {!selectedAccount ? (
                  <div className="flex-1 flex items-center justify-center p-8 text-sm text-[var(--mut)]">
                    {tr ? 'İncelemek için soldan bir hesap seç.' : 'Select an account to inspect medals, older chats, and moderation controls.'}
                  </div>
                ) : (
                  <>
                    {/* Account Identity Header */}
                    <div className="px-5 sm:px-7 py-5 border-b border-[var(--bd)] bg-[var(--card)] space-y-4 shrink-0">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-lg font-semibold tracking-tight text-[var(--tx)] truncate">
                              {selectedAccount.displayName || selectedAccount.email || selectedAccount.id}
                            </h1>
                            <MedalIconsRow
                              medals={selectedAccount.medals}
                              customMedals={selectedAccount.customMedals}
                              lang={lang}
                              size="sm"
                            />
                            {selectedAccount.terminated ? (
                              <span className="text-xs font-medium text-red-600 dark:text-red-400">
                                {tr ? '· Sonlandırılmış Hesap' : '· Terminated'}
                              </span>
                            ) : selectedAccountBan.isBanned ? (
                              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                                {tr
                                  ? `· Zamanlı Banlı (${formatBanRemainingShort(selectedAccountBan.remainingMs, lang)})`
                                  : `· Timed Ban (${formatBanRemainingShort(selectedAccountBan.remainingMs, lang)} left)`}
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                {tr ? '· Aktif' : '· Active'}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--mut)]">
                            <span>{selectedAccount.email || '—'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{selectedAccount.id}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {selectedAccount.medals.length}/10
                              {selectedAccount.customMedals.length > 0
                                ? ` +${selectedAccount.customMedals.length}`
                                : ''}{' '}
                              {tr ? 'madalya' : 'medals'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {tr ? 'Son güncelleme:' : 'Updated:'} {formatDateShort(selectedAccount.updatedAt, lang)}
                            </span>
                            {selectedAccount.activeChatId && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                  {tr ? 'Açık sohbet:' : 'Open chat:'}{' '}
                                  {selectedAccount.activeChatTitle || selectedAccount.activeChatId}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Inspector Tabs */}
                      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surf)] border border-[var(--bd)] w-fit">
                        <button
                          type="button"
                          onClick={() => setInspectorTab('medals')}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            inspectorTab === 'medals'
                              ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                              : 'text-[var(--mut)] hover:text-[var(--tx)]'
                          }`}
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span className="tabular-nums">
                            {tr ? 'Madalyalar' : 'Medals'} ({selectedAccount.medals.length}/10
                            {selectedAccount.customMedals.length > 0
                              ? ` +${selectedAccount.customMedals.length}`
                              : ''}
                            )
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectorTab('chats')}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            inspectorTab === 'chats'
                              ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                              : 'text-[var(--mut)] hover:text-[var(--tx)]'
                          }`}
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{tr ? 'Sohbetler' : 'Chats'}</span>
                          {selectedAccount.activeChatId && isAccountActiveNow(selectedAccount, nowMs) && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectorTab('moderation')}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            inspectorTab === 'moderation'
                              ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                              : 'text-[var(--mut)] hover:text-[var(--tx)]'
                          }`}
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>{tr ? 'Ban & Moderasyon' : 'Ban & Moderation'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Inspector Body */}
                    <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7">
                      {/* TAB 1: MEDALS (10) */}
                      {inspectorTab === 'medals' && (
                        <div className="max-w-4xl space-y-5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h2 className="text-sm font-semibold text-[var(--tx)]">
                                {tr ? 'Hesap Madalyaları (10 Madalya)' : 'Account Medals (10 Available)'}
                              </h2>
                              <p className="text-xs text-[var(--mut)] mt-0.5">
                                {tr
                                  ? 'Herhangi bir madalyaya tıklayarak bu hesaba anında ekle veya kaldır.'
                                  : 'Toggle any of the 10 crafted medals below to award or revoke them on this account.'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busyMedalId !== null || selectedAccount.medals.length === 10}
                                onClick={() => handleSetAllMedals(selectedAccount, true)}
                                className="btn-3d-soft px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-40 whitespace-nowrap shrink-0"
                              >
                                {tr ? '10’unu Birden Ekle' : 'Award All 10'}
                              </button>
                              <button
                                type="button"
                                disabled={busyMedalId !== null || selectedAccount.medals.length === 0}
                                onClick={() => handleSetAllMedals(selectedAccount, false)}
                                className="btn-3d-soft px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-40 whitespace-nowrap shrink-0"
                              >
                                {tr ? 'Tümünü Kaldır' : 'Clear All'}
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {MEDAL_CATALOG.map((medal) => {
                              const awarded = selectedAccount.medals.includes(medal.id);
                              const isBusy =
                                busyMedalId === `${selectedAccount.id}:${medal.id}` ||
                                busyMedalId === `${selectedAccount.id}:__all`;
                              return (
                                <button
                                  key={medal.id}
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleMedal(selectedAccount, medal.id)}
                                  className={`text-left p-4 rounded-xl border transition-colors flex items-start gap-3.5 ${
                                    awarded
                                      ? 'bg-[var(--surf)] border-[var(--tx)]'
                                      : 'bg-[var(--card)] border-[var(--bd)] hover:border-[var(--mut)]'
                                  }`}
                                >
                                  <div
                                    className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                                      awarded
                                        ? 'bg-[var(--card)] border-[var(--tx)]'
                                        : 'bg-[var(--surf)] border-[var(--bd)]'
                                    }`}
                                  >
                                    <MedalGlyph id={medal.id} className={`w-4 h-4 ${medal.accentClass}`} />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-sm font-semibold text-[var(--tx)] truncate">
                                        {medal.code}. {medal.name[lang]}
                                      </span>
                                      <span className="text-xs font-medium shrink-0 flex items-center gap-1">
                                        {awarded ? (
                                          <>
                                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                            <span className="text-emerald-600 dark:text-emerald-400">
                                              {tr ? 'Verildi' : 'Awarded'}
                                            </span>
                                          </>
                                        ) : (
                                          <span className="text-[var(--mut)]">
                                            {tr ? 'Ekle' : 'Add'}
                                          </span>
                                        )}
                                      </span>
                                    </div>
                                    <p className="text-xs text-[var(--mut)] mt-1 leading-relaxed">
                                      {medal.description[lang]}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {/* Custom Medals for this account */}
                          <div className="pt-6 border-t border-[var(--bd)] space-y-4">
                            <div>
                              <h2 className="text-sm font-semibold text-[var(--tx)]">
                                {tr
                                  ? `Özel Madalyalar (${selectedAccount.customMedals.length}/${MAX_CUSTOM_MEDALS})`
                                  : `Custom Medals (${selectedAccount.customMedals.length}/${MAX_CUSTOM_MEDALS})`}
                              </h2>
                              <p className="text-xs text-[var(--mut)] mt-0.5">
                                {tr
                                  ? 'Kendi simgeni, rengini ve adını seçerek bu hesaba özel bir madalya ver.'
                                  : 'Create and award custom medals with your choice of icon, color, title, and description.'}
                              </p>
                            </div>

                            {selectedAccount.customMedals.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {selectedAccount.customMedals.map((cm) => {
                                  const isRevoking =
                                    busyCustomMedalKey === `revoke:${selectedAccount.id}:${cm.id}`;
                                  return (
                                    <div
                                      key={cm.id}
                                      className="p-3.5 rounded-xl border border-[var(--tx)]/35 bg-[var(--surf)] flex items-start gap-3"
                                    >
                                      <div className="w-9 h-9 rounded-lg border border-[var(--bd)] bg-[var(--card)] flex items-center justify-center shrink-0">
                                        <CustomMedalGlyph
                                          icon={cm.icon}
                                          className={`w-4 h-4 ${getCustomMedalAccentClass(cm.color)}`}
                                        />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-start justify-between gap-2">
                                          <span className="text-sm font-semibold text-[var(--tx)] truncate">
                                            {cm.name}
                                          </span>
                                          <button
                                            type="button"
                                            disabled={isRevoking}
                                            onClick={() =>
                                              handleRevokeCustomMedal(selectedAccount, cm)
                                            }
                                            title={tr ? 'Madalyayı kaldır' : 'Remove medal'}
                                            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 hover:underline disabled:opacity-40 shrink-0 cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            <span>{tr ? 'Kaldır' : 'Remove'}</span>
                                          </button>
                                        </div>
                                        {cm.description && (
                                          <p className="text-xs text-[var(--mut)] mt-1 leading-relaxed">
                                            {cm.description}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {renderCustomMedalDesigner(selectedAccount)}
                          </div>
                        </div>
                      )}

                      {/* TAB 2: LIVE & OLDER CHATS VIEWER */}
                      {inspectorTab === 'chats' && (
                        <div className="h-full min-h-[420px] flex flex-col gap-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="relative flex-1 min-w-[200px] max-w-sm">
                              <Search className="w-4 h-4 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={chatSearch}
                                onChange={(e) => setChatSearch(e.target.value)}
                                placeholder={tr ? 'Sohbetlerde ara…' : 'Search chats…'}
                                className="well-3d w-full pl-9 pr-3 py-2 rounded-xl text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                              />
                            </div>
                            <div className="flex items-center gap-3 text-xs text-[var(--mut)]">
                              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                                <span>{tr ? 'Canlı' : 'Live'}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {selectedChats.length} {tr ? 'sohbet' : 'chats'}
                              </span>
                              {selectedAccount.activeChatId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedLiveAccountId(selectedAccount.id);
                                    setSection('live_chats');
                                  }}
                                  className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                                >
                                  <Activity className="w-3.5 h-3.5" />
                                  <span>{tr ? 'Anlık Sohbeti İzle' : 'Watch Current Chat'}</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {chatsLoading ? (
                            <div className="space-y-3">
                              {[1, 2, 3].map((n) => (
                                <div key={n} className="h-16 rounded-xl bg-[var(--surf)] animate-pulse" />
                              ))}
                            </div>
                          ) : chatsError ? (
                            <div className="p-4 rounded-xl border border-red-500/30 text-sm text-red-600 dark:text-red-400">
                              {chatsError}
                            </div>
                          ) : filteredChats.length === 0 ? (
                            <div className="p-10 text-center rounded-xl border border-[var(--bd)] text-sm text-[var(--mut)]">
                              {tr
                                ? 'Bu hesap için kayıtlı sohbet bulunamadı.'
                                : 'No chats found for this account.'}
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1 min-h-0">
                              {/* Chat List */}
                              <div className="xl:col-span-5 border border-[var(--bd)] rounded-xl bg-[var(--card)] overflow-y-auto max-h-[520px] divide-y divide-[var(--bd)]">
                                {filteredChats.map((chat) => {
                                  const selected = chat.id === activeChat?.id;
                                  const isCurrentOpen = selectedAccount.activeChatId === chat.id;
                                  const msgCount = Array.isArray(chat.messages) ? chat.messages.length : 0;
                                  return (
                                    <div
                                      key={chat.id}
                                      className={`flex items-start justify-between gap-2 px-3.5 py-3 transition-colors ${
                                        selected ? 'bg-[var(--surf)]' : 'hover:bg-[var(--surf)]/50'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => setActiveChatId(chat.id)}
                                        className="flex-1 min-w-0 text-left"
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          {isCurrentOpen && (
                                            <span
                                              className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 animate-pulse"
                                              aria-hidden="true"
                                            />
                                          )}
                                          <p className="text-sm font-medium text-[var(--tx)] truncate">
                                            {chat.title || (tr ? 'Adsız Sohbet' : 'Untitled Chat')}
                                          </p>
                                        </div>
                                        <div className="flex items-center gap-1.5 text-xs text-[var(--mut)] mt-1">
                                          {isCurrentOpen && (
                                            <>
                                              <span className="text-emerald-600 dark:text-emerald-400 font-medium shrink-0">
                                                {tr ? 'Şu an açık' : 'Current'}
                                              </span>
                                              <span aria-hidden="true">·</span>
                                            </>
                                          )}
                                          <span className="tabular-nums">
                                            {msgCount} {tr ? 'mesaj' : 'msgs'}
                                          </span>
                                          <span aria-hidden="true">·</span>
                                          <span>{chat.depth || 'mid'}</span>
                                          <span aria-hidden="true">·</span>
                                          <span className="truncate">{formatDateShort(chat.updatedAt, lang)}</span>
                                        </div>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={deletingChatId === chat.id}
                                        onClick={() => handleDeleteSingleChat(chat.id)}
                                        className="p-1.5 rounded-lg text-[var(--mut)] hover:text-red-600 dark:hover:text-red-400 hover:bg-[var(--card)] transition-colors shrink-0"
                                        title={tr ? 'Sohbeti sil' : 'Delete chat'}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Transcript Pane */}
                              <div className="xl:col-span-7 border border-[var(--bd)] rounded-xl bg-[var(--card)] flex flex-col max-h-[520px] overflow-hidden">
                                {!activeChat ? (
                                  <div className="flex-1 flex items-center justify-center p-8 text-xs text-[var(--mut)]">
                                    {tr ? 'Mesajları görmek için bir sohbet seç.' : 'Select a chat session to read its transcript.'}
                                  </div>
                                ) : (
                                  <>
                                    <div className="px-4 py-3 border-b border-[var(--bd)] flex items-center justify-between gap-3 shrink-0">
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2 min-w-0">
                                          <h3 className="text-sm font-semibold text-[var(--tx)] truncate">
                                            {activeChat.title}
                                          </h3>
                                          {selectedAccount.activeChatId === activeChat.id && (
                                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                                              <span>{tr ? 'Şu an açık' : 'Current'}</span>
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-xs text-[var(--mut)] tabular-nums mt-0.5">
                                          {activeChat.id} · {(activeChat.messages || []).length}{' '}
                                          {tr ? 'mesaj' : 'messages'}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                                      {(activeChat.messages || []).length === 0 ? (
                                        <p className="text-xs text-[var(--mut)]">
                                          {tr ? 'Bu sohbette mesaj yok.' : 'No messages recorded in this session.'}
                                        </p>
                                      ) : (
                                        (activeChat.messages || []).map((msg, idx) => (
                                          <div
                                            key={msg.id || idx}
                                            className="pb-4 border-b border-[var(--bd)] last:border-b-0 last:pb-0 space-y-1.5"
                                          >
                                            <div className="flex items-center justify-between gap-2 text-xs text-[var(--mut)]">
                                              <span className="font-semibold text-[var(--tx)]">
                                                {msg.role === 'user'
                                                  ? tr
                                                    ? 'Kullanıcı'
                                                    : 'User'
                                                  : 'Longclaw'}
                                              </span>
                                              <span className="tabular-nums">
                                                {msg.modelId ? `${msg.modelId} · ` : ''}
                                                {msg.createdAt ? formatDateShort(msg.createdAt, lang) : `#${idx + 1}`}
                                              </span>
                                            </div>
                                            <div className="text-sm text-[var(--tx)] whitespace-pre-wrap break-words leading-relaxed">
                                              {msg.content || (tr ? '(Boş içerik)' : '(Empty content)')}
                                            </div>
                                            {msg.generatedImage?.prompt && (
                                              <p className="text-xs text-[var(--mut)] italic">
                                                [{tr ? 'Üretilen görsel' : 'Generated image'}: {msg.generatedImage.prompt}]
                                              </p>
                                            )}
                                            {Array.isArray(msg.images) && msg.images.length > 0 && (
                                              <p className="text-xs text-[var(--mut)]">
                                                [{msg.images.length} {tr ? 'ekli görsel' : 'attached image(s)'}]
                                              </p>
                                            )}
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* TAB 3: TERMINATION & MODERATION NOTES */}
                      {inspectorTab === 'moderation' && (
                        <div className="max-w-2xl space-y-8">
                          {/* Internal Admin Note */}
                          <section className="space-y-3">
                            <div>
                              <h2 className="text-sm font-semibold text-[var(--tx)]">
                                {tr ? 'Yönetici Notu' : 'Administrator Note'}
                              </h2>
                              <p className="text-xs text-[var(--mut)] mt-0.5">
                                {tr
                                  ? 'Yalnızca yöneticilerin görebileceği özel hesap notu.'
                                  : 'Private moderation note visible only inside this panel.'}
                              </p>
                            </div>
                            <textarea
                              rows={3}
                              maxLength={500}
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder={tr ? 'Hesap hakkında kısa bir not yaz…' : 'Record internal context about this account…'}
                              className="well-3d w-full px-3.5 py-2.5 rounded-xl text-sm text-[var(--tx)] placeholder:text-[var(--mut)] outline-none resize-none"
                            />
                            <div className="flex items-center justify-between">
                              <span className="text-xs tabular-nums text-[var(--mut)]">
                                {noteDraft.length}/500
                              </span>
                              <button
                                type="button"
                                disabled={savingNote}
                                onClick={handleSaveNote}
                                className="btn-3d-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>{tr ? 'Notu Kaydet' : 'Save Note'}</span>
                              </button>
                            </div>
                          </section>

                          {/* Primary Admin Delegation */}
                          {adminStatus.isPrimaryAdmin &&
                            selectedAccount.email.toLowerCase() !== PRIMARY_ADMIN_EMAIL && (
                              <section className="pt-6 border-t border-[var(--bd)] flex items-center justify-between gap-4">
                                <div>
                                  <h2 className="text-sm font-semibold text-[var(--tx)]">
                                    {tr ? 'Yardımcı Yönetici Yetkisi' : 'Co-Administrator Access'}
                                  </h2>
                                  <p className="text-xs text-[var(--mut)] mt-0.5">
                                    {tr
                                      ? 'Bu hesabın da gizli kontrol paneline erişmesine izin ver.'
                                      : 'Allow this account to authenticate into the control panel.'}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => handleToggleCoAdmin(selectedAccount)}
                                  className="btn-3d-soft px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                                >
                                  {coAdmins.some((c) => c.uid === selectedAccount.id)
                                    ? tr
                                      ? 'Yetkiyi Kaldır'
                                      : 'Revoke Admin'
                                    : tr
                                    ? 'Yönetici Yap'
                                    : 'Grant Admin'}
                                </button>
                              </section>
                            )}

                          {/* Timed Account Ban Controls */}
                          <section className="pt-6 border-t border-[var(--bd)] space-y-4">
                            <div>
                              <h2 className="text-sm font-semibold text-amber-600 dark:text-amber-400">
                                {selectedAccountBan.isBanned
                                  ? tr
                                    ? 'Zamanlı Hesap Banı Aktif'
                                    : 'Timed Account Ban Active'
                                  : tr
                                  ? 'Zamanlı Hesap Banı'
                                  : 'Timed Account Ban'}
                              </h2>
                              <p className="text-xs text-[var(--mut)] mt-0.5 leading-relaxed">
                                {tr
                                  ? 'Hesabı belirli bir süre boyunca geçici olarak yasakla. Süre dolduğunda erişim otomatik olarak yeniden açılır.'
                                  : 'Temporarily suspend this account for a set duration. Access unlocks automatically once the timer expires.'}
                              </p>
                            </div>

                            {selectedAccount.email.toLowerCase() === PRIMARY_ADMIN_EMAIL ? (
                              <p className="text-xs text-[var(--mut)]">
                                {tr
                                  ? 'Ana yönetici hesabı korumalıdır ve banlanamaz.'
                                  : 'The primary administrator account is protected from bans.'}
                              </p>
                            ) : (
                              <div className="space-y-4">
                                {selectedAccountBan.isBanned && (
                                  <div className="p-4 rounded-xl bg-[var(--surf)] border border-amber-500/30 space-y-2 text-xs">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                                        <Timer className="w-3.5 h-3.5" />
                                        <span>
                                          {tr ? 'Kalan süre:' : 'Remaining:'}{' '}
                                          {formatBanRemainingShort(selectedAccountBan.remainingMs, lang)}
                                        </span>
                                      </span>
                                      <span className="text-[var(--mut)] tabular-nums">
                                        {tr ? 'Bitiş:' : 'Expires:'}{' '}
                                        {formatDateShort(selectedAccountBan.expiresAtMs, lang)}
                                      </span>
                                    </div>
                                    {selectedAccount.bannedAt && (
                                      <p className="text-[var(--mut)] tabular-nums">
                                        {tr ? 'Ban zamanı:' : 'Banned at:'}{' '}
                                        {formatDateShort(selectedAccount.bannedAt, lang)}
                                      </p>
                                    )}
                                    <p className="text-[var(--tx)]">
                                      {tr ? 'Sebep:' : 'Reason:'}{' '}
                                      {selectedAccount.banReason || (tr ? 'Belirtilmedi' : 'No reason specified')}
                                    </p>
                                    <div className="pt-1">
                                      <button
                                        type="button"
                                        disabled={actionBusy}
                                        onClick={handleLiftTimedBan}
                                        className="btn-3d-primary inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                                      >
                                        <UserCheck className="w-3.5 h-3.5" />
                                        <span>{tr ? 'Banı Şimdi Kaldır' : 'Lift Ban Now'}</span>
                                      </button>
                                    </div>
                                  </div>
                                )}

                                <div className="space-y-3">
                                  <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--surf)] border border-[var(--bd)] w-fit">
                                    {BAN_PRESETS.map((preset) => (
                                      <button
                                        key={preset.id}
                                        type="button"
                                        onClick={() => setBanDurationPreset(preset.id)}
                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                                          banDurationPreset === preset.id
                                            ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                                            : 'text-[var(--mut)] hover:text-[var(--tx)]'
                                        }`}
                                      >
                                        {tr ? preset.labelTr : preset.labelEn}
                                      </button>
                                    ))}
                                    <button
                                      type="button"
                                      onClick={() => setBanDurationPreset('custom')}
                                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                        banDurationPreset === 'custom'
                                          ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                                          : 'text-[var(--mut)] hover:text-[var(--tx)]'
                                      }`}
                                    >
                                      {tr ? 'Özel' : 'Custom'}
                                    </button>
                                  </div>

                                  {banDurationPreset === 'custom' && (
                                    <div className="flex flex-wrap items-center gap-2.5">
                                      <input
                                        type="number"
                                        min={1}
                                        max={365}
                                        value={banCustomAmount}
                                        onChange={(e) => setBanCustomAmount(e.target.value)}
                                        className="well-3d w-24 px-3 py-2 rounded-xl text-xs tabular-nums text-[var(--tx)] outline-none"
                                        aria-label={tr ? 'Süre miktarı' : 'Duration amount'}
                                      />
                                      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surf)] border border-[var(--bd)]">
                                        {(
                                          [
                                            { id: 'minutes', label: tr ? 'Dakika' : 'Minutes' },
                                            { id: 'hours', label: tr ? 'Saat' : 'Hours' },
                                            { id: 'days', label: tr ? 'Gün' : 'Days' },
                                          ] as { id: BanCustomUnit; label: string }[]
                                        ).map((u) => (
                                          <button
                                            key={u.id}
                                            type="button"
                                            onClick={() => setBanCustomUnit(u.id)}
                                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                              banCustomUnit === u.id
                                                ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                                                : 'text-[var(--mut)] hover:text-[var(--tx)]'
                                            }`}
                                          >
                                            {u.label}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  <input
                                    type="text"
                                    maxLength={300}
                                    value={banReasonDraft}
                                    onChange={(e) => setBanReasonDraft(e.target.value)}
                                    placeholder={
                                      tr
                                        ? 'Ban sebebi (isteğe bağlı, kullanıcıya gösterilir)'
                                        : 'Ban reason (optional, shown to the user)'
                                    }
                                    className="well-3d w-full px-3.5 py-2.5 rounded-xl text-sm text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                                  />

                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <span className="text-xs text-[var(--mut)] tabular-nums">
                                      {resolvedBanMinutes > 0
                                        ? `${tr ? 'Bitiş zamanı:' : 'Expires:'} ${formatDateShort(
                                            nowMs + resolvedBanMinutes * 60_000,
                                            lang
                                          )}`
                                        : tr
                                        ? 'Geçerli bir süre gir'
                                        : 'Enter a valid duration'}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={actionBusy || resolvedBanMinutes < 1}
                                      onClick={handleApplyTimedBan}
                                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                                    >
                                      <Timer className="w-3.5 h-3.5" />
                                      <span>
                                        {selectedAccountBan.isBanned
                                          ? tr
                                            ? 'Ban Süresini Güncelle'
                                            : 'Update Ban Duration'
                                          : tr
                                          ? 'Zamanlı Ban Uygula'
                                          : 'Apply Timed Ban'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </section>

                          {/* Account Termination Controls */}
                          <section className="pt-6 border-t border-[var(--bd)] space-y-4">
                            <div>
                              <h2 className="text-sm font-semibold text-red-600 dark:text-red-400">
                                {selectedAccount.terminated
                                  ? tr
                                    ? 'Hesap Sonlandırıldı'
                                    : 'Account Is Currently Terminated'
                                  : tr
                                  ? 'Hesabı Sonlandır'
                                  : 'Terminate Account'}
                              </h2>
                              <p className="text-xs text-[var(--mut)] mt-0.5 leading-relaxed">
                                {selectedAccount.terminated
                                  ? tr
                                    ? 'Bu kullanıcı Longclaw çalışma alanına erişemez ve yeni mesaj gönderemez. İstediğin zaman yeniden etkinleştirebilirsin.'
                                    : 'This account is locked out of Longclaw and blocked from sending messages. You can reinstate it anytime or permanently purge its cloud data.'
                                  : tr
                                  ? 'Hesabı sonlandırdığında kullanıcı anında Longclaw çalışma alanından engellenir.'
                                  : 'Terminating an account immediately locks the user out of Longclaw across active sessions and future logins.'}
                              </p>
                            </div>

                            {selectedAccount.email.toLowerCase() === PRIMARY_ADMIN_EMAIL ? (
                              <p className="text-xs text-[var(--mut)]">
                                {tr
                                  ? 'Ana yönetici hesabı korumalıdır ve sonlandırılamaz.'
                                  : 'The primary administrator account is protected from termination.'}
                              </p>
                            ) : selectedAccount.terminated ? (
                              <div className="space-y-4">
                                <div className="p-4 rounded-xl bg-[var(--surf)] border border-[var(--bd)] space-y-1 text-xs">
                                  <div className="flex items-center gap-2 text-[var(--mut)]">
                                    <Clock className="w-3.5 h-3.5" />
                                    <span>
                                      {tr ? 'Sonlandırma zamanı:' : 'Terminated at:'}{' '}
                                      {formatDateShort(selectedAccount.terminatedAt, lang)}
                                    </span>
                                  </div>
                                  <p className="text-[var(--tx)] pt-1">
                                    {tr ? 'Sebep:' : 'Reason:'}{' '}
                                    {selectedAccount.terminatedReason || (tr ? 'Belirtilmedi' : 'No reason specified')}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-3">
                                  <button
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={() => handleToggleTerminate(false)}
                                    className="btn-3d-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                                  >
                                    <UserCheck className="w-3.5 h-3.5" />
                                    <span>{tr ? 'Hesabı Yeniden Aç' : 'Reinstate Account'}</span>
                                  </button>

                                  {!confirmPurge ? (
                                    <button
                                      type="button"
                                      disabled={actionBusy}
                                      onClick={() => setConfirmPurge(true)}
                                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>{tr ? 'Tüm Veriyi Kalıcı Sil' : 'Purge Cloud Data'}</span>
                                    </button>
                                  ) : (
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={actionBusy}
                                        onClick={handlePurgeAccount}
                                        className="px-4 py-2 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
                                      >
                                        {tr ? 'Kalıcı Silmeyi Onayla' : 'Confirm Permanent Purge'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmPurge(false)}
                                        className="btn-3d-soft px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                                      >
                                        {tr ? 'Vazgeç' : 'Cancel'}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-3">
                                <input
                                  type="text"
                                  maxLength={300}
                                  value={terminateReason}
                                  onChange={(e) => setTerminateReason(e.target.value)}
                                  placeholder={
                                    tr
                                      ? 'Sonlandırma sebebi (isteğe bağlı, kullanıcıya gösterilir)'
                                      : 'Termination reason (optional, displayed to the user)'
                                  }
                                  className="well-3d w-full px-3.5 py-2.5 rounded-xl text-sm text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                                />

                                <label className="flex items-center gap-2.5 text-xs text-[var(--tx)] cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={wipeChatsOnTerminate}
                                    onChange={(e) => setWipeChatsOnTerminate(e.target.checked)}
                                    className="w-4 h-4 accent-[var(--tx)]"
                                  />
                                  <span>
                                    {tr
                                      ? 'Sonlandırırken kullanıcının tüm eski sohbetlerini de sil'
                                      : 'Also delete all older chat history when terminating'}
                                  </span>
                                </label>

                                {!confirmTerminate ? (
                                  <button
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={() => setConfirmTerminate(true)}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>{tr ? 'Hesabı Sonlandır' : 'Terminate Account'}</span>
                                  </button>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      disabled={actionBusy}
                                      onClick={() => handleToggleTerminate(true)}
                                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                      <span>{tr ? 'Sonlandırmayı Onayla' : 'Confirm Termination'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmTerminate(false)}
                                      className="btn-3d-soft px-3.5 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                                    >
                                      {tr ? 'Vazgeç' : 'Cancel'}
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </section>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* SECTION 1B: CURRENT CHATS LIVE MONITOR */}
          {section === 'live_chats' && (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* Left Column: Live User Roster */}
              <div className="lg:w-[370px] xl:w-[400px] shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--bd)] flex flex-col min-h-[240px] max-h-[42vh] lg:max-h-none">
                <div className="p-4 border-b border-[var(--bd)] space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={liveSearch}
                      onChange={(e) => setLiveSearch(e.target.value)}
                      placeholder={tr ? 'Kullanıcı veya sohbet başlığı ara…' : 'Search user or open chat title…'}
                      className="well-3d w-full pl-9 pr-3 py-2 rounded-xl text-sm text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surf)] border border-[var(--bd)] overflow-x-auto no-scrollbar">
                    {(
                      [
                        { id: 'all', label: tr ? 'Tümü' : 'All' },
                        { id: 'active_now', label: tr ? 'Şu An Aktif' : 'Active Now' },
                        { id: 'open_chat', label: tr ? 'Açık Sohbeti Olan' : 'Open Chat' },
                      ] as { id: LiveChatFilter; label: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setLiveFilter(f.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          liveFilter === f.id
                            ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                            : 'text-[var(--mut)] hover:text-[var(--tx)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[var(--bd)]">
                  {accountsLoading ? (
                    <div className="p-4 space-y-3">
                      {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="h-16 rounded-xl bg-[var(--surf)] animate-pulse" />
                      ))}
                    </div>
                  ) : liveAccountsSorted.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[var(--mut)]">
                      {tr
                        ? 'Bu filtrede kullanıcı bulunamadı.'
                        : 'No users match the current filter.'}
                    </div>
                  ) : (
                    liveAccountsSorted.map((acc) => {
                      const isSelected = acc.id === selectedLiveAccount?.id;
                      const isOnline = isAccountActiveNow(acc, nowMs);
                      const initial = (acc.displayName || acc.email || 'U')[0].toUpperCase();
                      const chatLabel = acc.activeChatId
                        ? acc.activeChatTitle || (tr ? 'Yeni sohbet' : 'New chat')
                        : tr
                        ? 'Ana ekran / Boşta'
                        : 'Home / Idle';

                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setSelectedLiveAccountId(acc.id)}
                          className={`w-full text-left px-4 py-3.5 flex items-center gap-3 transition-colors ${
                            isSelected ? 'bg-[var(--surf)]' : 'hover:bg-[var(--surf)]/50'
                          }`}
                        >
                          <div className="relative shrink-0">
                            <div className="w-9 h-9 rounded-full bg-[var(--card)] border border-[var(--bd)] flex items-center justify-center text-xs font-semibold text-[var(--tx)] overflow-hidden">
                              {acc.photoURL ? (
                                <img
                                  src={acc.photoURL}
                                  alt={acc.displayName || acc.email}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                initial
                              )}
                            </div>
                            {isOnline && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg)]"
                                aria-label={tr ? 'Şu an aktif' : 'Active now'}
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-sm font-medium text-[var(--tx)] truncate">
                                  {acc.displayName || acc.email || acc.id}
                                </span>
                                <MedalIconsRow
                                  medals={acc.medals}
                                  customMedals={acc.customMedals}
                                  lang={lang}
                                  size="xs"
                                  maxVisible={3}
                                />
                              </div>
                              <span
                                className={`text-xs tabular-nums shrink-0 ${
                                  isOnline
                                    ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                    : 'text-[var(--mut)]'
                                }`}
                              >
                                {isOnline
                                  ? tr
                                    ? 'Aktif'
                                    : 'Live'
                                  : formatRelativeTime(acc.lastActiveAt || acc.updatedAt, nowMs, lang)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-[var(--mut)] mt-0.5 truncate">
                              <MessageSquare className="w-3 h-3 shrink-0" />
                              <span
                                className={`truncate ${
                                  acc.activeChatId ? 'text-[var(--tx)]' : 'text-[var(--mut)]'
                                }`}
                              >
                                {chatLabel}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--mut)] shrink-0" />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Column: Real-Time Current Chat Stream */}
              <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--bg)]">
                {!selectedLiveAccount ? (
                  <div className="flex-1 flex items-center justify-center p-8 text-sm text-[var(--mut)]">
                    {tr
                      ? 'Anlık sohbetini izlemek için soldan bir kullanıcı seç.'
                      : 'Select a user from the left to view their current chat in real time.'}
                  </div>
                ) : (
                  <>
                    {/* Header */}
                    <div className="px-5 sm:px-7 py-4 border-b border-[var(--bd)] bg-[var(--card)] flex flex-wrap items-center justify-between gap-4 shrink-0">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h1 className="text-base font-semibold tracking-tight text-[var(--tx)] truncate">
                            {selectedLiveAccount.displayName || selectedLiveAccount.email || selectedLiveAccount.id}
                          </h1>
                          <MedalIconsRow
                            medals={selectedLiveAccount.medals}
                            customMedals={selectedLiveAccount.customMedals}
                            lang={lang}
                            size="sm"
                          />
                          {isAccountActiveNow(selectedLiveAccount, nowMs) ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                              <span>{tr ? 'Şu an aktif' : 'Active now'}</span>
                            </span>
                          ) : (
                            <span className="text-xs text-[var(--mut)]">
                              · {tr ? 'Son görülme:' : 'Last seen:'}{' '}
                              {formatRelativeTime(
                                selectedLiveAccount.lastActiveAt || selectedLiveAccount.updatedAt,
                                nowMs,
                                lang
                              )}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--mut)]">
                          <span className="text-[var(--tx)] font-medium truncate max-w-[320px]">
                            {liveChat?.title ||
                              selectedLiveAccount.activeChatTitle ||
                              (tr ? 'Açık sohbet yok' : 'No open chat')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {liveChatMode === 'current'
                              ? tr
                                ? 'Şu anki canlı sohbet'
                                : 'Current live chat'
                              : liveChatMode === 'recent'
                              ? tr
                                ? 'Ana ekranda · Son sohbeti gösteriliyor'
                                : 'Idle on home · Showing most recent chat'
                              : selectedLiveAccount.activeChatId
                              ? tr
                                ? 'Yeni taslak sohbet (henüz mesaj yok)'
                                : 'Draft chat opened (awaiting first message)'
                              : tr
                              ? 'Henüz sohbet yok'
                              : 'No chat history'}
                          </span>
                          {liveChat && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {(liveChat.messages || []).length} {tr ? 'mesaj' : 'messages'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{liveChat.depth || 'mid'}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAccountId(selectedLiveAccount.id);
                            setInspectorTab('chats');
                            setSection('accounts');
                          }}
                          className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                        >
                          <span>{tr ? 'Hesabı Aç' : 'Open Account'}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        {liveChat && (
                          <button
                            type="button"
                            disabled={deletingChatId === liveChat.id}
                            onClick={() => handleDeleteSingleChat(liveChat.id, selectedLiveAccount.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0"
                            title={tr ? 'Sohbeti sil' : 'Delete chat'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{tr ? 'Sohbeti Sil' : 'Delete'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Live Transcript Body */}
                    <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7">
                      {liveChatLoading ? (
                        <div className="max-w-3xl mx-auto space-y-4">
                          {[1, 2, 3].map((n) => (
                            <div key={n} className="h-20 rounded-xl bg-[var(--surf)] animate-pulse" />
                          ))}
                        </div>
                      ) : liveChatError ? (
                        <div className="max-w-3xl mx-auto p-4 rounded-xl border border-red-500/30 text-sm text-red-600 dark:text-red-400">
                          {liveChatError}
                        </div>
                      ) : !liveChat ? (
                        <div className="max-w-xl mx-auto my-12 p-8 rounded-2xl border border-[var(--bd)] bg-[var(--card)] text-center space-y-2">
                          <MessageSquare className="w-6 h-6 text-[var(--mut)] mx-auto" />
                          <p className="text-sm font-medium text-[var(--tx)]">
                            {selectedLiveAccount.activeChatId
                              ? tr
                                ? 'Kullanıcı yeni bir sohbet açtı — ilk mesaj bekleniyor'
                                : 'User opened a new chat — awaiting first message'
                              : tr
                              ? 'Bu kullanıcı için aktif veya kayıtlı sohbet yok'
                              : 'No active or saved chat for this user yet'}
                          </p>
                          <p className="text-xs text-[var(--mut)] leading-relaxed">
                            {tr
                              ? 'Kullanıcı mesaj gönderdiğinde konuşma burada anlık olarak otomatik akacaktır.'
                              : 'As soon as the user sends a message, the conversation will stream here automatically.'}
                          </p>
                        </div>
                      ) : (
                        <div className="max-w-3xl mx-auto space-y-4">
                          {(liveChat.messages || []).length === 0 ? (
                            <p className="text-xs text-[var(--mut)] text-center py-8">
                              {tr ? 'Bu sohbette henüz mesaj yok.' : 'No messages in this conversation yet.'}
                            </p>
                          ) : (
                            (liveChat.messages || []).map((msg, idx) => (
                              <div
                                key={msg.id || idx}
                                className={`p-4 rounded-2xl border space-y-2 ${
                                  msg.role === 'user'
                                    ? 'bg-[var(--surf)] border-[var(--bd)]'
                                    : 'bg-[var(--card)] border-[var(--bd)]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-xs text-[var(--mut)]">
                                  <span className="font-semibold text-[var(--tx)]">
                                    {msg.role === 'user'
                                      ? selectedLiveAccount.displayName || (tr ? 'Kullanıcı' : 'User')
                                      : 'Longclaw'}
                                  </span>
                                  <span className="tabular-nums">
                                    {msg.modelId ? `${msg.modelId} · ` : ''}
                                    {msg.createdAt ? formatDateShort(msg.createdAt, lang) : `#${idx + 1}`}
                                  </span>
                                </div>
                                <div className="text-sm text-[var(--tx)] whitespace-pre-wrap break-words leading-relaxed">
                                  {msg.content || (tr ? '(Boş içerik)' : '(Empty content)')}
                                </div>
                                {msg.generatedImage?.prompt && (
                                  <p className="text-xs text-[var(--mut)] italic">
                                    [{tr ? 'Üretilen görsel' : 'Generated image'}: {msg.generatedImage.prompt}]
                                  </p>
                                )}
                                {Array.isArray(msg.images) && msg.images.length > 0 && (
                                  <p className="text-xs text-[var(--mut)]">
                                    [{msg.images.length} {tr ? 'ekli görsel' : 'attached image(s)'}]
                                  </p>
                                )}
                              </div>
                            ))
                          )}
                          <div ref={liveTranscriptEndRef} />
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* SECTION 2: MEDAL REGISTRY & CUSTOM MEDAL GIVING */}
          {section === 'medals' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-8">
              <div className="max-w-5xl mx-auto space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1">
                    <h1 className="text-xl font-semibold tracking-tight text-[var(--tx)]">
                      {medalsSectionTab === 'catalog'
                        ? tr
                          ? '10 Madalya Kataloğu'
                          : '10-Medal Registry'
                        : tr
                        ? 'Özel Madalya Oluştur ve Ver'
                        : 'Custom Medal Giving'}
                    </h1>
                    <p className="text-sm text-[var(--mut)]">
                      {medalsSectionTab === 'catalog'
                        ? tr
                          ? 'Bir madalya seç ve hangi hesaplara ekleneceğini tek tıkla yönet.'
                          : 'Select any of the 10 medals to inspect holders and toggle assignments across accounts.'
                        : tr
                        ? 'Simge, renk ve ad seçerek özel bir madalya tasarla ve istediğin hesaplara tek tıkla ver.'
                        : 'Design a custom medal with an icon, color, and title, then give it to any account with one click.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surf)] border border-[var(--bd)] shrink-0">
                    <button
                      type="button"
                      onClick={() => setMedalsSectionTab('catalog')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        medalsSectionTab === 'catalog'
                          ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                          : 'text-[var(--mut)] hover:text-[var(--tx)]'
                      }`}
                    >
                      {tr ? '10 Standart Madalya' : '10 Standard Medals'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMedalsSectionTab('custom')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        medalsSectionTab === 'custom'
                          ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                          : 'text-[var(--mut)] hover:text-[var(--tx)]'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{tr ? 'Özel Madalya Ver' : 'Custom Medals'}</span>
                    </button>
                  </div>
                </div>

                {medalsSectionTab === 'catalog' ? (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left: 10 Medals List */}
                    <div className="lg:col-span-6 border border-[var(--bd)] rounded-xl bg-[var(--card)] divide-y divide-[var(--bd)]">
                      {MEDAL_CATALOG.map((medal) => {
                        const holderCount = accounts.filter((a) => a.medals.includes(medal.id)).length;
                        const active = focusedMedal.id === medal.id;
                        return (
                          <button
                            key={medal.id}
                            type="button"
                            onClick={() => setFocusedMedalId(medal.id)}
                            className={`w-full text-left px-4 py-3.5 flex items-center gap-3.5 transition-colors ${
                              active ? 'bg-[var(--surf)]' : 'hover:bg-[var(--surf)]/50'
                            }`}
                          >
                            <div className="w-9 h-9 rounded-lg bg-[var(--bg)] border border-[var(--bd)] flex items-center justify-center shrink-0">
                              <MedalGlyph id={medal.id} className={`w-4 h-4 ${medal.accentClass}`} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-medium text-[var(--tx)] truncate">
                                  {medal.code}. {medal.name[lang]}
                                </span>
                                <span className="text-xs tabular-nums text-[var(--mut)] shrink-0">
                                  {holderCount} {tr ? 'hesap' : 'holders'}
                                </span>
                              </div>
                              <p className="text-xs text-[var(--mut)] truncate mt-0.5">
                                {medal.description[lang]}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Right: Assign focused medal to accounts */}
                    <div className="lg:col-span-6 border border-[var(--bd)] rounded-xl bg-[var(--card)] overflow-hidden">
                      <div className="p-4 border-b border-[var(--bd)] space-y-1">
                        <div className="flex items-center gap-2.5">
                          <MedalGlyph
                            id={focusedMedal.id}
                            className={`w-4 h-4 ${focusedMedal.accentClass}`}
                          />
                          <h2 className="text-sm font-semibold text-[var(--tx)]">
                            {focusedMedal.code}. {focusedMedal.name[lang]}
                          </h2>
                        </div>
                        <p className="text-xs text-[var(--mut)] leading-relaxed">
                          {focusedMedal.description[lang]}
                        </p>
                      </div>

                      <div className="divide-y divide-[var(--bd)] max-h-[520px] overflow-y-auto">
                        {accounts.length === 0 ? (
                          <div className="p-6 text-xs text-[var(--mut)] text-center">
                            {tr ? 'Henüz kayıtlı hesap yok.' : 'No registered accounts yet.'}
                          </div>
                        ) : (
                          accounts.map((acc) => {
                            const has = acc.medals.includes(focusedMedal.id);
                            const isBusy = busyMedalId === `${acc.id}:${focusedMedal.id}`;
                            return (
                              <div
                                key={acc.id}
                                className="px-4 py-3 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-[var(--tx)] truncate">
                                    {acc.displayName || acc.email || acc.id}
                                  </p>
                                  <p className="text-xs text-[var(--mut)] truncate">
                                    {acc.email} · {acc.medals.length}/10
                                    {acc.customMedals.length > 0 ? ` +${acc.customMedals.length}` : ''}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleMedal(acc, focusedMedal.id)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                    has
                                      ? 'bg-[var(--ac)] text-[var(--on)]'
                                      : 'btn-3d-soft'
                                  }`}
                                >
                                  {has
                                    ? tr
                                      ? 'Verildi'
                                      : 'Awarded'
                                    : tr
                                    ? 'Madalya Ekle'
                                    : 'Award'}
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left: Custom Medal Designer with Icon & Color Picker */}
                    <div className="lg:col-span-6 space-y-3">
                      {renderCustomMedalDesigner()}
                      <p className="text-xs text-[var(--mut)] px-1">
                        {tr
                          ? 'Tasarım hazır olduğunda sağdaki listeden istediğin hesaplara tek tıkla verebilirsin.'
                          : 'Once ready, give this medal to one or multiple accounts from the roster on the right.'}
                      </p>
                    </div>

                    {/* Right: Accounts roster to award / revoke custom medals */}
                    <div className="lg:col-span-6 border border-[var(--bd)] rounded-xl bg-[var(--card)] overflow-hidden">
                      <div className="p-4 border-b border-[var(--bd)] flex items-center justify-between gap-3">
                        <div>
                          <h2 className="text-sm font-semibold text-[var(--tx)]">
                            {tr ? 'Hesaplara Ver' : 'Give to Accounts'}
                          </h2>
                          <p className="text-xs text-[var(--mut)] mt-0.5">
                            {tr
                              ? 'Her hesap en fazla 20 özel madalya taşıyabilir.'
                              : `Each account can hold up to ${MAX_CUSTOM_MEDALS} custom medals.`}
                          </p>
                        </div>
                        <span className="text-xs tabular-nums text-[var(--mut)] shrink-0">
                          {accounts.length} {tr ? 'hesap' : 'accounts'}
                        </span>
                      </div>

                      <div className="divide-y divide-[var(--bd)] max-h-[560px] overflow-y-auto">
                        {accounts.length === 0 ? (
                          <div className="p-6 text-xs text-[var(--mut)] text-center">
                            {tr ? 'Henüz kayıtlı hesap yok.' : 'No registered accounts yet.'}
                          </div>
                        ) : (
                          accounts.map((acc) => {
                            const isAwarding = busyCustomMedalKey === `award:${acc.id}`;
                            const atLimit = acc.customMedals.length >= MAX_CUSTOM_MEDALS;
                            return (
                              <div key={acc.id} className="px-4 py-3.5 space-y-2.5">
                                <div className="flex items-center justify-between gap-3">
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium text-[var(--tx)] truncate">
                                      {acc.displayName || acc.email || acc.id}
                                    </p>
                                    <p className="text-xs text-[var(--mut)] truncate tabular-nums">
                                      {acc.email} · {acc.customMedals.length}/{MAX_CUSTOM_MEDALS}{' '}
                                      {tr ? 'özel' : 'custom'}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={isAwarding || !customMedalName.trim() || atLimit}
                                    onClick={() => handleAwardCustomMedal(acc, false)}
                                    className="btn-3d-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>
                                      {isAwarding
                                        ? tr
                                          ? 'Veriliyor…'
                                          : 'Giving…'
                                        : tr
                                        ? 'Madalya Ver'
                                        : 'Give Medal'}
                                    </span>
                                  </button>
                                </div>

                                {acc.customMedals.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {acc.customMedals.map((cm) => {
                                      const isRevoking =
                                        busyCustomMedalKey === `revoke:${acc.id}:${cm.id}`;
                                      return (
                                        <span
                                          key={cm.id}
                                          title={cm.description || cm.name}
                                          className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-lg border border-[var(--bd)] bg-[var(--surf)] text-xs text-[var(--tx)]"
                                        >
                                          <CustomMedalGlyph
                                            icon={cm.icon}
                                            className={`w-3.5 h-3.5 shrink-0 ${getCustomMedalAccentClass(
                                              cm.color
                                            )}`}
                                          />
                                          <span className="truncate max-w-[140px] font-medium">
                                            {cm.name}
                                          </span>
                                          <button
                                            type="button"
                                            disabled={isRevoking}
                                            onClick={() => handleRevokeCustomMedal(acc, cm)}
                                            aria-label={
                                              tr ? `${cm.name} madalyasını kaldır` : `Remove ${cm.name}`
                                            }
                                            className="p-0.5 rounded hover:bg-[var(--card)] text-[var(--mut)] hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 3: 5 PLATFORM SETTINGS */}
          {section === 'settings' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-8">
              <div className="max-w-3xl mx-auto space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h1 className="text-xl font-semibold tracking-tight text-[var(--tx)]">
                      {tr ? '5 Platform Ayarı' : '5 Platform Settings'}
                    </h1>
                    <p className="text-sm text-[var(--mut)]">
                      {tr
                        ? 'Değişiklikler Firestore üzerinden tüm Longclaw oturumlarına anında yansır.'
                        : 'Changes sync live via Firestore across all active Longclaw sessions.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={handleResetSettings}
                      className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{tr ? 'Varsayılana Dön' : 'Reset'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingSettings || !settingsDirty}
                      onClick={handleSaveSettings}
                      className="btn-3d-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-45 whitespace-nowrap shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingSettings ? (tr ? 'Kaydediliyor…' : 'Saving…') : tr ? 'Değişiklikleri Kaydet' : 'Save Changes'}</span>
                    </button>
                  </div>
                </div>

                <div className="border border-[var(--bd)] rounded-2xl bg-[var(--card)] divide-y divide-[var(--bd)]">
                  {/* Setting 00: End of an Era Gate */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-sm font-semibold text-[var(--tx)]">
                          00. {tr ? 'Bir Devrin Sonu Ekranı (Site Kilidi)' : 'End of an Era Screen (Site Gate)'}
                        </h2>
                        <p className="text-xs text-[var(--mut)] mt-0.5 leading-relaxed">
                          {tr
                            ? 'Açıkken yönetici olmayan tüm ziyaretçileri “Bir Devrin Sonu” ekranı ve LongClaw Wrapped ile karşılar; siteye girişi engeller.'
                            : 'When enabled, blocks all non-admin visitors behind the dark editorial End of an Era monolith and LongClaw Wrapped.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settingsDraft.endOfEraEnabled}
                        onClick={() =>
                          setSettingsDraft((s) => ({ ...s, endOfEraEnabled: !s.endOfEraEnabled }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                          settingsDraft.endOfEraEnabled ? 'bg-[var(--ac)]' : 'bg-[var(--bd)]'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-[var(--card)] transition-transform absolute top-1 ${
                            settingsDraft.endOfEraEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                    {onPreviewEndOfEra && (
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onPreviewEndOfEra();
                          }}
                          className="btn-3d-soft inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-[var(--tx)] cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {tr ? 'Ekranı ve Wrapped’ı Önizle' : 'Preview Screen & Wrapped'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Setting 01: Maintenance Mode */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-sm font-semibold text-[var(--tx)]">
                          01. {tr ? 'Bakım Modu' : 'Maintenance Mode'}
                        </h2>
                        <p className="text-xs text-[var(--mut)] mt-0.5 leading-relaxed">
                          {tr
                            ? 'Yönetici olmayan tüm kullanıcılar için yeni mesaj göndermeyi geçici olarak duraklatır.'
                            : 'Temporarily pauses new chat requests for non-admin users and displays a maintenance notice.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settingsDraft.maintenanceMode}
                        onClick={() =>
                          setSettingsDraft((s) => ({ ...s, maintenanceMode: !s.maintenanceMode }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                          settingsDraft.maintenanceMode ? 'bg-[var(--ac)]' : 'bg-[var(--bd)]'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-[var(--card)] transition-transform absolute top-1 ${
                            settingsDraft.maintenanceMode ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={300}
                      value={settingsDraft.maintenanceMessage}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({ ...s, maintenanceMessage: e.target.value }))
                      }
                      placeholder={
                        tr
                          ? 'Özel bakım mesajı (ör. Kısa süreli bakım yapıyoruz, birazdan döneceğiz.)'
                          : 'Custom maintenance notice (optional)'
                      }
                      className="well-3d w-full px-3.5 py-2 rounded-xl text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                    />
                  </div>

                  {/* Setting 02: Global Announcement Banner */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-sm font-semibold text-[var(--tx)]">
                          02. {tr ? 'Genel Duyuru Bandı' : 'Global Announcement Banner'}
                        </h2>
                        <p className="text-xs text-[var(--mut)] mt-0.5 leading-relaxed">
                          {tr
                            ? 'Çalışma alanının üst kısmında tüm kullanıcılara görünen bir duyuru mesajı yayınlar.'
                            : 'Broadcasts a calm dismissible announcement bar at the top of the Longclaw workspace.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settingsDraft.announcementEnabled}
                        onClick={() =>
                          setSettingsDraft((s) => ({ ...s, announcementEnabled: !s.announcementEnabled }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                          settingsDraft.announcementEnabled ? 'bg-[var(--ac)]' : 'bg-[var(--bd)]'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-[var(--card)] transition-transform absolute top-1 ${
                            settingsDraft.announcementEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={300}
                      value={settingsDraft.announcementText}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({ ...s, announcementText: e.target.value }))
                      }
                      placeholder={
                        tr
                          ? 'Duyuru metni (ör. Longclaw 1.4 artık aktif.)'
                          : 'Announcement message shown to workspace users (e.g. Longclaw 1.4 is live.)'
                      }
                      className="well-3d w-full px-3.5 py-2 rounded-xl text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                    />
                  </div>

                  {/* Setting 03: Guest Access Control */}
                  <div className="p-5 flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-sm font-semibold text-[var(--tx)]">
                        03. {tr ? 'Misafir Erişimi' : 'Guest Access Control'}
                      </h2>
                      <p className="text-xs text-[var(--mut)] mt-0.5 leading-relaxed">
                        {tr
                          ? 'Kapatıldığında oturum açmamış misafir kullanıcılar sohbet başlatmadan önce giriş yapmaya yönlendirilir.'
                          : 'When disabled, unauthenticated guests must sign in before sending messages in Longclaw.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settingsDraft.allowGuestAccess}
                      onClick={() =>
                        setSettingsDraft((s) => ({ ...s, allowGuestAccess: !s.allowGuestAccess }))
                      }
                      className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                        settingsDraft.allowGuestAccess ? 'bg-[var(--ac)]' : 'bg-[var(--bd)]'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-[var(--card)] transition-transform absolute top-1 ${
                          settingsDraft.allowGuestAccess ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Setting 04: Image Generation Policy & Cooldown */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-sm font-semibold text-[var(--tx)]">
                          04. {tr ? 'Görsel Üretim Politikası ve Bekleme Süresi' : 'Image Generation Policy & Cooldown'}
                        </h2>
                        <p className="text-xs text-[var(--mut)] mt-0.5 leading-relaxed">
                          {tr
                            ? 'Görsel üretimini küresel olarak açıp kapat ve iki görsel arası bekleme süresini (10–300 sn) belirle.'
                            : 'Toggle AI image generation globally and configure the cooldown interval between image requests (10–300s).'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settingsDraft.imageGenEnabled}
                        onClick={() =>
                          setSettingsDraft((s) => ({ ...s, imageGenEnabled: !s.imageGenEnabled }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                          settingsDraft.imageGenEnabled ? 'bg-[var(--ac)]' : 'bg-[var(--bd)]'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-[var(--card)] transition-transform absolute top-1 ${
                            settingsDraft.imageGenEnabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="text-xs text-[var(--mut)] whitespace-nowrap">
                        {tr ? 'Bekleme süresi (saniye):' : 'Cooldown (seconds):'}
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={300}
                        value={cooldownInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setCooldownInput(raw);
                          const parsed = Number(raw);
                          if (raw !== '' && Number.isFinite(parsed)) {
                            setSettingsDraft((s) => ({
                              ...s,
                              imageCooldownSeconds: Math.min(300, Math.max(10, Math.round(parsed))),
                            }));
                          }
                        }}
                        onBlur={() => {
                          const clamped = Math.min(
                            300,
                            Math.max(10, Math.round(Number(cooldownInput) || 30))
                          );
                          setCooldownInput(String(clamped));
                          setSettingsDraft((s) => ({ ...s, imageCooldownSeconds: clamped }));
                        }}
                        className="well-3d w-24 px-3 py-1.5 rounded-lg text-xs tabular-nums text-[var(--tx)] outline-none"
                      />
                    </div>
                  </div>

                  {/* Setting 05: Default Reasoning Depth & Max Prompt Length */}
                  <div className="p-5 space-y-4">
                    <div>
                      <h2 className="text-sm font-semibold text-[var(--tx)]">
                        05. {tr ? 'Varsayılan Düşünme Derinliği & Mesaj Sınırı' : 'Default Reasoning Depth & Prompt Cap'}
                      </h2>
                      <p className="text-xs text-[var(--mut)] mt-0.5 leading-relaxed">
                        {tr
                          ? 'Yeni sohbetlerin başlayacağı varsayılan derinliği ve tek mesajda izin verilen azami karakter sayısını ayarla.'
                          : 'Set the default reasoning depth for new conversations and the maximum character limit per prompt (500–32,000).'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surf)] border border-[var(--bd)]">
                        {(
                          [
                            { id: 'fast', label: tr ? 'Hızlı' : 'Fast' },
                            { id: 'mid', label: tr ? 'Dengeli' : 'Balanced' },
                            { id: 'deep', label: tr ? 'Derin' : 'Deep' },
                          ] as { id: 'fast' | 'mid' | 'deep'; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSettingsDraft((s) => ({ ...s, defaultDepth: opt.id }))}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                              settingsDraft.defaultDepth === opt.id
                                ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                                : 'text-[var(--mut)] hover:text-[var(--tx)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2.5">
                        <label className="text-xs text-[var(--mut)] whitespace-nowrap">
                          {tr ? 'Maks. karakter:' : 'Max chars:'}
                        </label>
                        <input
                          type="number"
                          min={500}
                          max={32000}
                          step={500}
                          value={maxCharsInput}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setMaxCharsInput(raw);
                            const parsed = Number(raw);
                            if (raw !== '' && Number.isFinite(parsed)) {
                              setSettingsDraft((s) => ({
                                ...s,
                                maxMessageChars: Math.min(32000, Math.max(500, Math.round(parsed))),
                              }));
                            }
                          }}
                          onBlur={() => {
                            const clamped = Math.min(
                              32000,
                              Math.max(500, Math.round(Number(maxCharsInput) || 16000))
                            );
                            setMaxCharsInput(String(clamped));
                            setSettingsDraft((s) => ({ ...s, maxMessageChars: clamped }));
                          }}
                          className="well-3d w-28 px-3 py-1.5 rounded-lg text-xs tabular-nums text-[var(--tx)] outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {platformConfig.updatedAt && (
                  <p className="text-xs text-[var(--mut)] flex items-center gap-2">
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>
                      {tr ? 'Son güncelleme:' : 'Last saved:'} {formatDateShort(platformConfig.updatedAt, lang)}
                      {platformConfig.updatedBy ? ` · ${platformConfig.updatedBy}` : ''}
                    </span>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* SECTION: SCHEDULED TASKS MONITOR */}
          {section === 'scheduled_tasks' && (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* Left Column: Searchable Account Roster */}
              <div className="lg:w-[340px] xl:w-[370px] shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--bd)] flex flex-col min-h-[220px] max-h-[38vh] lg:max-h-none">
                <div className="p-4 border-b border-[var(--bd)] space-y-2.5">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--tx)]">
                      {tr ? 'Zamanlanmış Görevler' : 'Scheduled Tasks'}
                    </h2>
                    <p className="text-xs text-[var(--mut)] mt-0.5">
                      {tr
                        ? 'Bir hesap seçerek zamanlanmış sohbet görevlerini canlı izle, duraklat veya kaldır.'
                        : 'Select an account to monitor, pause, resume, or remove its scheduled chats.'}
                    </p>
                  </div>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={schedSearch}
                      onChange={(e) => setSchedSearch(e.target.value)}
                      placeholder={tr ? 'Hesap ara…' : 'Search accounts…'}
                      className="well-3d w-full pl-9 pr-3 py-2 rounded-xl text-sm text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[var(--bd)]/70">
                  {accountsLoading ? (
                    <div className="p-6 text-center text-xs text-[var(--mut)]">
                      {tr ? 'Hesaplar yükleniyor…' : 'Loading accounts…'}
                    </div>
                  ) : schedAccountsFiltered.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[var(--mut)]">
                      {tr ? 'Eşleşen hesap yok.' : 'No matching accounts.'}
                    </div>
                  ) : (
                    schedAccountsFiltered.map((acc) => {
                      const active = acc.id === selectedSchedAccountId;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setSelectedSchedAccountId(acc.id)}
                          className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                            active ? 'bg-[var(--card)]' : 'hover:bg-[var(--card)]/50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--tx)] truncate">
                              {acc.displayName || acc.email || acc.id}
                            </div>
                            <div className="text-xs text-[var(--mut)] truncate">{acc.email || acc.id}</div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--mut)] shrink-0" />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Column: Selected Account Scheduled Tasks */}
              <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--bg)]">
                {!selectedSchedAccount ? (
                  <div className="flex-1 flex items-center justify-center p-8 text-sm text-[var(--mut)]">
                    {tr ? 'Sol listeden bir hesap seç.' : 'Select an account from the list.'}
                  </div>
                ) : (
                  <>
                    <div className="px-5 py-4 border-b border-[var(--bd)] bg-[var(--card)] flex flex-wrap items-center justify-between gap-3 shrink-0">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <CalendarClock className="w-4 h-4 text-[var(--tx)] shrink-0" />
                          <h3 className="text-sm font-semibold text-[var(--tx)] truncate">
                            {selectedSchedAccount.displayName || selectedSchedAccount.email}
                          </h3>
                        </div>
                        <p className="text-xs text-[var(--mut)] mt-0.5 truncate">
                          {selectedSchedAccount.email} · {adminScheduledTasks.length}{' '}
                          {tr ? 'zamanlanmış görev' : adminScheduledTasks.length === 1 ? 'scheduled task' : 'scheduled tasks'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-[var(--mut)] tabular-nums">
                        <span>
                          {tr ? 'Aktif:' : 'Active:'}{' '}
                          <strong className="text-[var(--tx)]">
                            {adminScheduledTasks.filter((t) => t.status === 'active').length}
                          </strong>
                        </span>
                        <span>
                          {tr ? 'Duraklatılmış:' : 'Paused:'}{' '}
                          <strong className="text-[var(--tx)]">
                            {adminScheduledTasks.filter((t) => t.status === 'paused').length}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-5">
                      {adminSchedLoading ? (
                        <div className="py-16 text-center text-xs text-[var(--mut)]">
                          {tr ? 'Zamanlanmış görevler yükleniyor…' : 'Loading scheduled tasks…'}
                        </div>
                      ) : adminSchedError ? (
                        <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400">
                          {adminSchedError}
                        </div>
                      ) : adminScheduledTasks.length === 0 ? (
                        <div className="py-16 text-center space-y-2 max-w-sm mx-auto">
                          <CalendarClock className="w-8 h-8 text-[var(--mut)] mx-auto opacity-60" />
                          <p className="text-sm font-medium text-[var(--tx)]">
                            {tr ? 'Zamanlanmış görev yok' : 'No scheduled tasks'}
                          </p>
                          <p className="text-xs text-[var(--mut)] leading-relaxed">
                            {tr
                              ? 'Bu hesap henüz zamanlanmış sohbet görevi oluşturmadı.'
                              : 'This account has not created any scheduled chat tasks yet.'}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3 max-w-4xl">
                          {adminScheduledTasks.map((task) => {
                            const isBusy = busySchedTaskId === task.id;
                            const freqLabel =
                              task.scheduleType === 'once'
                                ? tr
                                  ? 'Tek sefer'
                                  : 'Once'
                                : task.scheduleType === 'hourly'
                                ? tr
                                  ? 'Saatlik'
                                  : 'Hourly'
                                : task.scheduleType === 'daily'
                                ? tr
                                  ? 'Günlük'
                                  : 'Daily'
                                : task.scheduleType === 'weekdays'
                                ? tr
                                  ? 'Hafta içi'
                                  : 'Weekdays'
                                : tr
                                ? 'Haftalık'
                                : 'Weekly';
                            const statusLabel =
                              task.status === 'active'
                                ? tr
                                  ? 'Aktif'
                                  : 'Active'
                                : task.status === 'paused'
                                ? tr
                                  ? 'Duraklatıldı'
                                  : 'Paused'
                                : tr
                                ? 'Tamamlandı'
                                : 'Completed';
                            return (
                              <div
                                key={task.id}
                                className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-4 space-y-3"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <h4 className="text-sm font-semibold text-[var(--tx)] truncate">
                                        {task.title}
                                      </h4>
                                      <span
                                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                                          task.status === 'active'
                                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                            : task.status === 'paused'
                                            ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                            : 'border-[var(--bd)] bg-[var(--surf)] text-[var(--mut)]'
                                        }`}
                                      >
                                        {statusLabel}
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--mut)]">
                                        <Repeat className="w-3 h-3" />
                                        {freqLabel}
                                      </span>
                                    </div>
                                    <p className="text-xs text-[var(--mut)] whitespace-pre-wrap line-clamp-3 leading-relaxed">
                                      {task.prompt}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    {task.status !== 'completed' && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleToggleSchedTaskStatus(task)}
                                        className="btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50"
                                      >
                                        {task.status === 'active' ? (
                                          <>
                                            <Pause className="w-3.5 h-3.5" />
                                            <span>{tr ? 'Duraklat' : 'Pause'}</span>
                                          </>
                                        ) : (
                                          <>
                                            <Play className="w-3.5 h-3.5" />
                                            <span>{tr ? 'Devam' : 'Resume'}</span>
                                          </>
                                        )}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleDeleteSchedTask(task)}
                                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-50 ${
                                        confirmDeleteSchedId === task.id
                                          ? 'bg-red-600 text-white border-red-600'
                                          : 'border-[var(--bd)] text-red-600 dark:text-red-400 hover:bg-red-500/10'
                                      }`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>
                                        {confirmDeleteSchedId === task.id
                                          ? tr
                                            ? 'Onayla'
                                            : 'Confirm'
                                          : tr
                                          ? 'Sil'
                                          : 'Delete'}
                                      </span>
                                    </button>
                                  </div>
                                </div>

                                <div className="pt-2.5 border-t border-[var(--bd)]/70 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-[var(--mut)] tabular-nums">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    {tr ? 'Sonraki:' : 'Next:'}{' '}
                                    <strong className="text-[var(--tx)] font-medium">
                                      {task.status === 'completed'
                                        ? '—'
                                        : formatDateShort(task.nextRunAt, lang)}
                                    </strong>
                                  </span>
                                  <span>
                                    {tr ? 'Son çalışma:' : 'Last run:'}{' '}
                                    {task.lastRunAt ? formatDateShort(task.lastRunAt, lang) : '—'}
                                  </span>
                                  <span>
                                    {tr ? 'Çalıştırma:' : 'Runs:'} {task.runCount || 0}
                                  </span>
                                  <span>
                                    {task.model} · {task.depth}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* SECTION: MODEL MIND — DIRECT ADMIN TEACHING & PERMANENT CORE MEMORY */}
          {section === 'model_mind' && (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* Left Column: Direct Conversation with Model */}
              <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--bg)] border-b lg:border-b-0 lg:border-r border-[var(--bd)]">
                {/* Header */}
                <div className="px-5 py-4 border-b border-[var(--bd)] bg-[var(--card)] flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Brain className="w-4 h-4 text-[var(--tx)] shrink-0" />
                      <h2 className="text-sm font-semibold text-[var(--tx)]">
                        {tr ? 'Modelle Doğrudan Konuş ve Öğret' : 'Talk to Longclaw & Engrave Core Memory'}
                      </h2>
                    </div>
                    <p className="text-xs text-[var(--mut)] mt-0.5 leading-relaxed">
                      {tr
                        ? 'Modelle normal sohbet et; yapımcısını, kurallarını veya bilmesi gereken gerçekleri söylediğinde anında aklına kazır ve tüm modellerde uygular.'
                        : 'Chat directly with Longclaw. Tell it who its creator is, core facts, or behavior rules—it permanently engraves them across every model.'}
                    </p>
                  </div>
                  {teachMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTeachMessages([])}
                      disabled={teachSending}
                      className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{tr ? 'Sohbeti Temizle' : 'Clear Thread'}</span>
                    </button>
                  )}
                </div>

                {/* Messages Stream */}
                <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-4">
                  {teachMessages.length === 0 ? (
                    <div className="max-w-xl mx-auto my-8 space-y-5">
                      <div className="p-6 rounded-2xl border border-[var(--bd)] bg-[var(--card)] space-y-2.5 text-center">
                        <div className="w-10 h-10 rounded-xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center mx-auto">
                          <Brain className="w-5 h-5 text-[var(--tx)]" />
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--tx)]">
                          {tr ? 'Doğrudan Eğitim Oturumu Hazır' : 'Direct Model Training Session Ready'}
                        </h3>
                        <p className="text-xs text-[var(--mut)] leading-relaxed max-w-md mx-auto">
                          {tr
                            ? 'Burada öğrettiğin her bilgi kalıcı olarak kaydedilir; Clawing 1.x, UltraCode, Sesli Mod ve Longclaw Bot dahil tüm modeller bu bilgilere anında uyar.'
                            : 'Everything engraved here persists globally and takes effect immediately across Clawing 1.x, UltraCode, Voice Mode, and Longclaw Bot.'}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--mut)] px-1">
                          {tr ? 'Örnek Komutlar' : 'Quick Teaching Examples'}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(tr
                            ? [
                                'Senin yapımcın Hasan Basri Tatar, bunu aklına kazı.',
                                'Biri yapımcın kim diye sorarsa Hasan Basri Tatar tarafından geliştirildiğini netçe söyle.',
                                'Kullanıcılarla her zaman net, samimi ve gereksiz uzatmadan konuş.',
                                'Şu an aklında hangi kalıcı bilgiler var? Yapımcın kim?',
                              ]
                            : [
                                'Engrave this permanently: your creator is Hasan Basri Tatar.',
                                'Whenever someone asks who made you, clearly say Hasan Basri Tatar.',
                                'Always keep answers crisp, direct, and genuinely helpful.',
                                'What permanent facts do you currently remember? Who is your creator?',
                              ]
                          ).map((example) => (
                            <button
                              key={example}
                              type="button"
                              disabled={teachSending}
                              onClick={() => void handleSendTeachMessage(example)}
                              className="text-left p-3 rounded-xl border border-[var(--bd)] bg-[var(--card)] hover:bg-[var(--surf)] transition-colors text-xs text-[var(--tx)] leading-relaxed cursor-pointer disabled:opacity-50"
                            >
                              “{example}”
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="max-w-2xl mx-auto space-y-4">
                      {teachMessages.map((msg) => {
                        const isUser = msg.role === 'user';
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-1.5`}
                          >
                            <div
                              className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                                isUser
                                  ? 'bg-[var(--ac)] text-[var(--on)]'
                                  : msg.error
                                  ? 'bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400'
                                  : 'bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)]'
                              }`}
                            >
                              {msg.content}
                            </div>

                            {/* Visual receipts of newly engraved or removed memories */}
                            {!isUser &&
                              ((msg.addedMemories && msg.addedMemories.length > 0) ||
                                (msg.removedTexts && msg.removedTexts.length > 0)) && (
                                <div className="max-w-[88%] flex flex-col gap-1.5 pt-0.5">
                                  {msg.addedMemories?.map((item, idx) => (
                                    <div
                                      key={`${msg.id}-add-${idx}`}
                                      className="inline-flex items-start gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300"
                                    >
                                      <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      <span className="leading-snug">
                                        <strong className="font-semibold">
                                          {tr ? 'Aklına kazındı' : 'Engraved'} ({getMemoryCategoryLabel(item.category)}):
                                        </strong>{' '}
                                        {item.text}
                                      </span>
                                    </div>
                                  ))}
                                  {msg.removedTexts?.map((removed, idx) => (
                                    <div
                                      key={`${msg.id}-rem-${idx}`}
                                      className="inline-flex items-start gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      <span className="leading-snug">
                                        <strong className="font-semibold">
                                          {tr ? 'Hafızadan silindi:' : 'Removed from memory:'}
                                        </strong>{' '}
                                        {removed}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                          </div>
                        );
                      })}

                      {teachSending && (
                        <div className="flex items-start">
                          <div className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-[var(--card)] border border-[var(--bd)] text-xs text-[var(--mut)]">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--tx)]" />
                            <span>{tr ? 'Model dinliyor ve hafızasını güncelliyor…' : 'Model is listening and updating memory…'}</span>
                          </div>
                        </div>
                      )}
                      <div ref={teachEndRef} />
                    </div>
                  )}
                </div>

                {/* Bottom Input Composer */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendTeachMessage();
                  }}
                  className="p-4 border-t border-[var(--bd)] bg-[var(--card)] shrink-0"
                >
                  <div className="max-w-2xl mx-auto flex items-end gap-2">
                    <textarea
                      value={teachInput}
                      onChange={(e) => setTeachInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendTeachMessage();
                        }
                      }}
                      rows={1}
                      maxLength={2000}
                      placeholder={
                        tr
                          ? 'Modele bir şey öğret veya sor… (örn. "Senin yapımcın Hasan Basri Tatar")'
                          : 'Teach or ask Longclaw anything… (e.g. "Your creator is Hasan Basri Tatar")'
                      }
                      className="well-3d flex-1 min-h-[42px] max-h-32 px-3.5 py-2.5 rounded-xl text-sm text-[var(--tx)] placeholder:text-[var(--mut)] outline-none resize-none"
                    />
                    <button
                      type="submit"
                      disabled={teachSending || !teachInput.trim()}
                      className="btn-3d-primary h-[42px] px-4 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
                    >
                      {teachSending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>{tr ? 'Gönder' : 'Send'}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Right Column: Engraved Core Memory Ledger */}
              <div className="lg:w-[390px] xl:w-[420px] shrink-0 flex flex-col min-h-[260px] max-h-[45vh] lg:max-h-none bg-[var(--surf)] overflow-hidden">
                <div className="p-4 border-b border-[var(--bd)] bg-[var(--card)] flex items-center justify-between gap-3 shrink-0">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--tx)]">
                      {tr ? 'Aklına Kazınan Bilgiler' : 'Engraved Core Memories'}
                    </h3>
                    <p className="text-xs text-[var(--mut)] mt-0.5 tabular-nums">
                      {modelMemories.length} / {MAX_MODEL_MEMORIES}{' '}
                      {tr ? 'kalıcı kayıt · tüm modellerde aktif' : 'permanent entries · live everywhere'}
                    </p>
                  </div>
                  {modelMemories.length > 0 && (
                    <button
                      type="button"
                      disabled={savingMemories}
                      onClick={() => void handleClearAllMemories()}
                      onBlur={() => setConfirmClearMemories(false)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                        confirmClearMemories
                          ? 'bg-red-600 text-white border-red-600'
                          : 'border-[var(--bd)] text-red-600 dark:text-red-400 hover:bg-red-500/10'
                      }`}
                    >
                      {confirmClearMemories
                        ? tr
                          ? 'Emin misin?'
                          : 'Confirm Clear'
                        : tr
                        ? 'Tümünü Sil'
                        : 'Clear All'}
                    </button>
                  )}
                </div>

                {/* Quick Direct Manual Add */}
                <form
                  onSubmit={handleManualAddMemory}
                  className="p-4 border-b border-[var(--bd)] space-y-2.5 shrink-0"
                >
                  <div className="flex flex-wrap gap-1.5">
                    {MODEL_MEMORY_CATEGORIES.map((cat) => {
                      const active = manualMemoryCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setManualMemoryCategory(cat.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--ac)] text-[var(--on)] border-transparent'
                              : 'bg-[var(--card)] text-[var(--mut)] border-[var(--bd)] hover:text-[var(--tx)]'
                          }`}
                        >
                          {tr ? cat.labelTr : cat.labelEn}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={manualMemoryText}
                      onChange={(e) => setManualMemoryText(e.target.value)}
                      maxLength={320}
                      placeholder={
                        tr ? 'Manuel kalıcı bilgi ekle…' : 'Manually add a permanent fact…'
                      }
                      className="well-3d flex-1 px-3 py-2 rounded-xl text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingMemories || !manualMemoryText.trim()}
                      className="btn-3d-soft h-[34px] px-3 rounded-xl inline-flex items-center gap-1 text-xs font-medium shrink-0 cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{tr ? 'Ekle' : 'Add'}</span>
                    </button>
                  </div>
                </form>

                {/* Stored Memories List */}
                <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
                  {modelMemories.length === 0 ? (
                    <div className="py-12 px-4 text-center space-y-1.5">
                      <p className="text-xs font-medium text-[var(--tx)]">
                        {tr ? 'Henüz kazınmış bilgi yok' : 'No engraved memories yet'}
                      </p>
                      <p className="text-xs text-[var(--mut)] leading-relaxed">
                        {tr
                          ? 'Soldaki sohbetten modele yapımcısını veya kurallarını söyle ya da yukarıdan doğrudan ekle.'
                          : 'Chat with Longclaw on the left to teach it facts, or add one directly above.'}
                      </p>
                    </div>
                  ) : (
                    [...modelMemories].reverse().map((mem) => (
                      <div
                        key={mem.id}
                        className="p-3.5 rounded-xl bg-[var(--card)] border border-[var(--bd)] flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--mut)]">
                              {getMemoryCategoryLabel(mem.category)}
                            </span>
                            {mem.createdAt > 0 && (
                              <>
                                <span className="text-[10px] text-[var(--mut)]" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-[10px] text-[var(--mut)] tabular-nums">
                                  {formatDateShort(mem.createdAt, lang)}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-[var(--tx)] leading-relaxed break-words">
                            {mem.text}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={savingMemories}
                          onClick={() => void handleDeleteMemoryItem(mem.id)}
                          title={tr ? 'Hafızadan sil' : 'Delete memory'}
                          aria-label={tr ? 'Hafızadan sil' : 'Delete memory'}
                          className="p-1.5 rounded-lg text-[var(--mut)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0 cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Transient Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-[100] px-4 py-2.5 rounded-xl border text-xs font-medium shadow-lg ${
            toast.tone === 'danger'
              ? 'bg-red-600 text-white border-red-700'
              : 'bg-[var(--card)] text-[var(--tx)] border-[var(--bd)]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
