import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Ban,
  Check,
  ChevronRight,
  Clock,
  LogIn,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AdminRecord,
  ChatSession,
  DEFAULT_PLATFORM_CONFIG,
  PRIMARY_ADMIN_EMAIL,
  PlatformConfig,
  UserAccountRecord,
  checkIsCurrentUserAdmin,
  deleteUserChatAsAdmin,
  fetchCoAdmins,
  grantCoAdmin,
  purgeAccountDataAsAdmin,
  revokeCoAdmin,
  savePlatformConfig,
  setAccountTermination,
  subscribeToAllUserAccounts,
  subscribeToSingleUserChatAsAdmin,
  subscribeToUserChatsAsAdmin,
  updateAccountAdminNote,
  updateAccountMedals,
} from '../lib/firebase';
import { MEDAL_CATALOG, MedalId } from '../lib/medals';
import { Language } from '../lib/i18n';
import { MedalGlyph, MedalIconsRow } from './MedalIconsRow';

interface ControlPanelProps {
  user: User | null;
  lang: Language;
  platformConfig: PlatformConfig;
  onClose: () => void;
  onOpenAuth: (tab: 'in' | 'up') => void;
}

type PanelSection = 'accounts' | 'live_chats' | 'medals' | 'settings';
type AccountFilter = 'all' | 'active' | 'terminated' | 'with_medals' | 'maxed';
type LiveChatFilter = 'all' | 'active_now' | 'open_chat';
type InspectorTab = 'medals' | 'chats' | 'moderation';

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

export function ControlPanel({
  user,
  lang,
  platformConfig,
  onClose,
  onOpenAuth,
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
  const [terminateReason, setTerminateReason] = useState('');
  const [wipeChatsOnTerminate, setWipeChatsOnTerminate] = useState(false);
  const [confirmTerminate, setConfirmTerminate] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Medals catalog view: selected medal to assign/inspect
  const [focusedMedalId, setFocusedMedalId] = useState<MedalId>(MEDAL_CATALOG[0].id);

  // 5 Platform settings draft
  const [settingsDraft, setSettingsDraft] = useState<PlatformConfig>(platformConfig);
  const [cooldownInput, setCooldownInput] = useState<string>(String(platformConfig.imageCooldownSeconds));
  const [maxCharsInput, setMaxCharsInput] = useState<string>(String(platformConfig.maxMessageChars));
  const [savingSettings, setSavingSettings] = useState(false);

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
      if (accountFilter === 'active' && acc.terminated) return false;
      if (accountFilter === 'terminated' && !acc.terminated) return false;
      if (accountFilter === 'with_medals' && acc.medals.length === 0) return false;
      if (accountFilter === 'maxed' && acc.medals.length < 10) return false;
      if (!q) return true;
      return (
        (acc.displayName || '').toLowerCase().includes(q) ||
        (acc.email || '').toLowerCase().includes(q) ||
        acc.id.toLowerCase().includes(q)
      );
    });
  }, [accounts, searchQuery, accountFilter]);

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
    const totalMedals = accounts.reduce((sum, a) => sum + a.medals.length, 0);
    const maxedAccounts = accounts.filter((a) => a.medals.length === 10).length;
    const activeNow = accounts.filter((a) => isAccountActiveNow(a, nowMs)).length;
    const withOpenChat = accounts.filter((a) => !!a.activeChatId).length;
    return { total, terminated, totalMedals, maxedAccounts, activeNow, withOpenChat };
  }, [accounts, nowMs]);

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

  const settingsDirty = useMemo(() => {
    return (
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
              <span>{tr ? 'Verilen Madalya' : 'Medals Awarded'}</span>
              <span className="tabular-nums text-[var(--tx)] font-medium">{stats.totalMedals}</span>
            </div>
            <div className="flex items-center justify-between text-[var(--mut)]">
              <span>{tr ? '10/10 Madalyalı' : '10/10 Full Medal'}</span>
              <span className="tabular-nums text-[var(--tx)] font-medium">{stats.maxedAccounts}</span>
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
                                <MedalIconsRow medals={acc.medals} lang={lang} size="xs" maxVisible={4} />
                              </div>
                              <span className="text-xs tabular-nums text-[var(--mut)] shrink-0">
                                {acc.medals.length}/10
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-[var(--mut)] mt-0.5 truncate">
                              <span className="truncate">{acc.email || acc.id}</span>
                              {acc.terminated && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-red-600 dark:text-red-400 font-medium shrink-0">
                                    {tr ? 'Sonlandırıldı' : 'Terminated'}
                                  </span>
                                </>
                              )}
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
                            <MedalIconsRow medals={selectedAccount.medals} lang={lang} size="sm" />
                            {selectedAccount.terminated ? (
                              <span className="text-xs font-medium text-red-600 dark:text-red-400">
                                {tr ? '· Sonlandırılmış Hesap' : '· Terminated'}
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
                              {selectedAccount.medals.length}/10 {tr ? 'madalya' : 'medals'}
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
                          <span>
                            {tr ? 'Madalyalar' : 'Medals'} ({selectedAccount.medals.length}/10)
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
                          <span>{tr ? 'Sonlandırma & Notlar' : 'Termination & Notes'}</span>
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
                                              <span className="font-mono tabular-nums">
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
                              <span className="text-xs font-mono tabular-nums text-[var(--mut)]">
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
                                <MedalIconsRow medals={acc.medals} lang={lang} size="xs" maxVisible={3} />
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
                          <MedalIconsRow medals={selectedLiveAccount.medals} lang={lang} size="sm" />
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

          {/* SECTION 2: 10-MEDAL REGISTRY */}
          {section === 'medals' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-8">
              <div className="max-w-5xl mx-auto space-y-6">
                <div className="space-y-1">
                  <h1 className="text-xl font-semibold tracking-tight text-[var(--tx)]">
                    {tr ? '10 Madalya Kataloğu' : '10-Medal Registry'}
                  </h1>
                  <p className="text-sm text-[var(--mut)]">
                    {tr
                      ? 'Bir madalya seç ve hangi hesaplara ekleneceğini tek tıkla yönet.'
                      : 'Select any of the 10 medals to inspect holders and toggle assignments across accounts.'}
                  </p>
                </div>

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
                              <span className="font-mono text-xs tabular-nums text-[var(--mut)] shrink-0">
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
                          ? 'Duyuru metni (ör. Longclaw Clawing 1.2 artık aktif.)'
                          : 'Announcement message shown to workspace users'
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
