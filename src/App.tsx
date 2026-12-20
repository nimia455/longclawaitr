import React, { useState, useEffect, useRef, useCallback } from 'react';
import { onAuthStateChanged, User, signOut } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import { WifiOff, Wifi } from 'lucide-react';
import { LIQUID_EASE } from './lib/motion';
import {
  auth,
  ChatSession,
  ChatMessage,
  DEFAULT_PLATFORM_CONFIG,
  ModelMemoryItem,
  PlatformConfig,
  UserAccountRecord,
  subscribeToUserChats,
  subscribeToOwnUserProfile,
  subscribeToPlatformConfig,
  subscribeToModelMemories,
  checkIsCurrentUserAdmin,
  getAccountBanStatus,
  saveChatSession,
  deleteChatSession,
  deleteUserProfileAndCommands,
  applyActionCode,
  syncUserProfile,
  updateUserActiveChatPresence,
  saveChatsToLocalCache,
  loadChatsFromLocalCache,
} from './lib/firebase';
import { LandingPage } from './components/LandingPage';
import { ChatWorkspace } from './components/ChatWorkspace';
import { LongClawCodeSpace } from './components/LongClawCodeSpace';
import { AuthModal } from './components/AuthModal';
import { LegalModal, LegalDocType } from './components/LegalModal';
import { ControlPanel } from './components/ControlPanel';
import { AccountRestrictionScreen } from './components/AccountRestrictionScreen';
import { EndOfEraScreen } from './components/EndOfEraScreen';
import { FontPreference, VALID_FONT_PREFERENCES } from './components/SettingsModal';
import { LoginLoadingScreen } from './components/LoginLoadingScreen';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { AndroidLaunchIntent, parseAndroidLaunchIntent } from './hooks/usePWAInstall';
import { Language, TRANSLATIONS, getInitialLanguage } from './lib/i18n';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const authFlowPendingRef = useRef(false);
  const handleAuthFlowPendingChange = useCallback((pending: boolean) => {
    authFlowPendingRef.current = pending;
  }, []);

  const parseRouteFromPath = (pathname: string): {
    initialView: 'landing' | 'chat' | 'code';
    landingPage: 'home' | 'benchmarks' | 'downloads' | 'android' | 'art';
    legalDoc: LegalDocType;
  } => {
    const clean = pathname.replace(/\/+$/, '').toLowerCase() || '/';
    if (clean === '/privacy' || clean === '/gizlilik') {
      return { initialView: 'landing', landingPage: 'home', legalDoc: 'gizlilik' };
    }
    if (clean === '/terms' || clean === '/sartlar') {
      return { initialView: 'landing', landingPage: 'home', legalDoc: 'sartlar' };
    }
    if (clean === '/kvkk') {
      return { initialView: 'landing', landingPage: 'home', legalDoc: 'kvkk' };
    }
    if (clean === '/benchmarks') {
      return { initialView: 'landing', landingPage: 'benchmarks', legalDoc: null };
    }
    if (clean === '/downloads' || clean === '/pc') {
      return { initialView: 'landing', landingPage: 'downloads', legalDoc: null };
    }
    if (clean === '/android') {
      return { initialView: 'landing', landingPage: 'android', legalDoc: null };
    }
    if (clean === '/art' || clean === '/community-art') {
      return { initialView: 'landing', landingPage: 'art', legalDoc: null };
    }
    if (clean === '/code') {
      return { initialView: 'code', landingPage: 'home', legalDoc: null };
    }
    if (clean === '/app') {
      return { initialView: 'chat', landingPage: 'home', legalDoc: null };
    }
    return { initialView: 'landing', landingPage: 'home', legalDoc: null };
  };

  const initialRoute =
    typeof window !== 'undefined'
      ? parseRouteFromPath(window.location.pathname)
      : { initialView: 'landing' as const, landingPage: 'home' as const, legalDoc: null as LegalDocType };

  const [androidLaunchIntent, setAndroidLaunchIntent] = useState<AndroidLaunchIntent | null>(() => {
    const intent = parseAndroidLaunchIntent();
    return intent.action || intent.sharedPrompt ? intent : null;
  });

  // App view: 'landing', 'chat', or 'code' (LongClaw Code Studio)
  const [view, setView] = useState<'landing' | 'chat' | 'code'>(() => {
    const intent = parseAndroidLaunchIntent();
    if (intent.action || intent.sharedPrompt || intent.fromAndroidPwa) {
      return 'chat';
    }
    return initialRoute.initialView;
  });
  const [landingPage, setLandingPage] = useState<'home' | 'benchmarks' | 'downloads' | 'android' | 'art'>(
    initialRoute.landingPage
  );
  const [artComposerSignal, setArtComposerSignal] = useState(0);

  // Chats state (synced with Firestore when authenticated, local fallback when guest)
  const [chats, setChats] = useState<ChatSession[]>([]);
  const chatsRef = useRef<ChatSession[]>([]);
  chatsRef.current = chats;
  const getChatSyncSignature = (chat: ChatSession): string => {
    const msgs = chat.messages || [];
    const last = msgs[msgs.length - 1];
    const tagsKey = Array.isArray(chat.tags) ? chat.tags.join(',') : '';
    return `${chat.title || ''}|${chat.pin ? 1 : 0}|${chat.folderId || ''}|${tagsKey}|${msgs.length}|${last?.id || ''}|${last?.content?.length || 0}|${last?.sources?.length || 0}`;
  };
  const pendingLocalChatsRef = useRef<
    Map<string, { chat: ChatSession; updatedAt: number; signature: string }>
  >(new Map());
  const deletedChatIdsRef = useRef<Set<string>>(new Set());
  const unpersistedChatIdsRef = useRef<Set<string>>(new Set());
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);

  // Modals state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'in' | 'up'>('in');
  const [initialResetCode, setInitialResetCode] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [legalModalType, setLegalModalType] = useState<LegalDocType>(initialRoute.legalDoc);
  const [controlPanelOpen, setControlPanelOpen] = useState(false);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [modelMemories, setModelMemories] = useState<ModelMemoryItem[]>([]);
  const [ownProfile, setOwnProfile] = useState<UserAccountRecord | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [adminCheckPending, setAdminCheckPending] = useState(false);
  const [adminPreviewEndOfEra, setAdminPreviewEndOfEra] = useState(false);
  const [banClockMs, setBanClockMs] = useState(() => Date.now());
  const [networkState, setNetworkState] = useState<'online' | 'offline' | 'reconnected'>(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online'
  );
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Theme state
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('lc_theme') as 'light' | 'dark' | null;
      if (saved) return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Language state ('en' | 'tr')
  const [lang, setLang] = useState<Language>(getInitialLanguage);
  const t = TRANSLATIONS[lang];

  // Font preference state ('auto' applies Plus Jakarta Sans + Source Serif 4 editorial typography)
  const [fontPref, setFontPref] = useState<FontPreference>(() => {
    try {
      const saved = localStorage.getItem('lc_font') as FontPreference | null;
      if (saved && VALID_FONT_PREFERENCES.includes(saved)) {
        return saved;
      }
    } catch {}
    return 'auto';
  });

  // Sidebar & composer focus state
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('lc_sidebar_open');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [composerFocusTick, setComposerFocusTick] = useState(0);

  // Sync theme with DOM & browser theme-color bar
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('lc_theme', theme);
    } catch {}
    const color = theme === 'dark' ? '#161614' : '#F9F8F4';
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', color);
    });
  }, [theme]);

  // Sync language, localized page title, description, canonical URL, and og:url
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('lc_lang', lang);
    } catch {}

    const title =
      lang === 'tr'
        ? 'Longclaw – Yazma, Kodlama ve Düşünme için Sakin Yapay Zekâ Çalışma Alanı'
        : 'Longclaw – Calm AI Workspace for Writing, Coding & Thinking';
    const description =
      lang === 'tr'
        ? 'Longclaw; otomatik canlı web araması, etkileşimli araçlar, canlı kod önizleme, sesli eşlikçi ve Google Workspace komutları sunan sakin bir yapay zekâ çalışma alanıdır.'
        : 'Longclaw is a calm AI workspace with automatic live web search, sandboxed code preview, interactive inline tools, voice companion, and Google Workspace commands.';

    document.title = title;

    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', description);

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', title);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', description);
    const twTitle = document.querySelector('meta[name="twitter:title"]');
    if (twTitle) twTitle.setAttribute('content', title);
    const twDesc = document.querySelector('meta[name="twitter:description"]');
    if (twDesc) twDesc.setAttribute('content', description);

    if (typeof window !== 'undefined') {
      const canonicalHref = `${window.location.origin}${window.location.pathname}`;
      let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.rel = 'canonical';
        document.head.appendChild(canonical);
      }
      canonical.href = canonicalHref;

      let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
      if (!ogUrl) {
        ogUrl = document.createElement('meta');
        ogUrl.setAttribute('property', 'og:url');
        document.head.appendChild(ogUrl);
      }
      ogUrl.setAttribute('content', canonicalHref);
    }
  }, [lang]);

  // Monitor browser online/offline transitions without cluttering idle UI
  useEffect(() => {
    let reconnectTimer: number | undefined;
    const handleOffline = () => {
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      setNetworkState('offline');
    };
    const handleOnline = () => {
      setNetworkState('reconnected');
      reconnectTimer = window.setTimeout(() => setNetworkState('online'), 2600);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Listen for Google Maps Platform demo-key quota-exceeded events
  useEffect(() => {
    const handleGmpQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleGmpQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleGmpQuota);
  }, []);

  // Support browser back/forward navigation across public routes (/privacy, /terms, /kvkk, /benchmarks, /app)
  useEffect(() => {
    const handlePopState = () => {
      const next = parseRouteFromPath(window.location.pathname);
      setLegalModalType(next.legalDoc);
      setLandingPage(next.landingPage);
      if (next.initialView === 'code') {
        setView('code');
      } else if (next.initialView === 'chat') {
        setView('chat');
      } else if (next.landingPage === 'art' || !auth.currentUser) {
        setView('landing');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const syncPathSilently = (targetPath: string) => {
    try {
      if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    } catch {}
  };

  const handleOpenLegal = (type: LegalDocType) => {
    setLegalModalType(type);
    if (view === 'landing') {
      if (type === 'gizlilik') syncPathSilently('/privacy');
      else if (type === 'sartlar') syncPathSilently('/terms');
      else if (type === 'kvkk') syncPathSilently('/kvkk');
      else if (landingPage === 'benchmarks') syncPathSilently('/benchmarks');
      else if (landingPage === 'downloads') syncPathSilently('/downloads');
      else if (landingPage === 'android') syncPathSilently('/android');
      else if (landingPage === 'art') syncPathSilently('/art');
      else syncPathSilently('/');
    }
  };

  const handleLandingPageChange = (page: 'home' | 'benchmarks' | 'downloads' | 'android' | 'art') => {
    setLandingPage(page);
    if (page === 'benchmarks') syncPathSilently('/benchmarks');
    else if (page === 'downloads') syncPathSilently('/downloads');
    else if (page === 'android') syncPathSilently('/android');
    else if (page === 'art') syncPathSilently('/art');
    else syncPathSilently('/');
  };

  const handleOpenCommunityArt = useCallback(() => {
    setView('landing');
    setLandingPage('art');
    syncPathSilently('/art');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleLaunchAndroidAction = (action?: 'new' | 'voice' | 'ultracode') => {
    if (action) {
      setAndroidLaunchIntent({ action, sharedPrompt: null, fromAndroidPwa: false });
    }
    setView('chat');
    syncPathSilently('/app');
  };

  // Sync font preference with DOM and localStorage
  useEffect(() => {
    if (fontPref === 'auto') {
      delete document.documentElement.dataset.font;
    } else {
      document.documentElement.dataset.font = fontPref;
    }
    try {
      localStorage.setItem('lc_font', fontPref);
    } catch {}
  }, [fontPref]);

  // Persist desktop sidebar state
  useEffect(() => {
    try {
      localStorage.setItem('lc_sidebar_open', String(sidebarOpen));
    } catch {}
  }, [sidebarOpen]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches) {
      setSidebarOpen((prev) => !prev);
    } else {
      setMobileMenuOpen((prev) => !prev);
    }
  };

  // Firebase Auth listener with safety fallback so cold boot can never stall indefinitely
  useEffect(() => {
    let resolved = false;
    const bootFallbackTimer = window.setTimeout(() => {
      if (!resolved) {
        resolved = true;
        setAuthLoading(false);
      }
    }, 2500);

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      resolved = true;
      window.clearTimeout(bootFallbackTimer);
      setUser(currentUser);
      setAuthLoading(false);

      if (currentUser) {
        // Non-blocking, deduplicated background profile sync
        void syncUserProfile(currentUser).catch(() => {});

        // Let AuthModal complete its active sign-in/sign-up handoff without racing
        if (authFlowPendingRef.current) {
          return;
        }
        setAuthModalOpen(false);
        setInitialResetCode(null);
        const currentPath =
          typeof window !== 'undefined'
            ? window.location.pathname.replace(/\/+$/, '').toLowerCase()
            : '';
        if (currentPath !== '/art' && currentPath !== '/community-art') {
          setView('chat');
        }
      } else {
        authFlowPendingRef.current = false;
      }
    });

    return () => {
      window.clearTimeout(bootFallbackTimer);
      unsubscribe();
    };
  }, []);

  // Handle Firebase Email Action Links (?mode=verifyEmail&oobCode=... or ?mode=resetPassword&oobCode=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');

    if (!mode || !oobCode) return;

    if (mode === 'verifyEmail') {
      applyActionCode(auth, oobCode)
        .then(async () => {
          if (auth.currentUser) {
            await auth.currentUser.reload();
            await syncUserProfile(auth.currentUser);
          }
          setActionBanner(TRANSLATIONS[getInitialLanguage()].app.emailVerifiedBanner);
          setTimeout(() => setActionBanner(null), 5000);
          window.history.replaceState({}, document.title, window.location.pathname);
        })
        .catch((err) => {
          console.error('Email verification link error:', err);
          setActionBanner(TRANSLATIONS[getInitialLanguage()].app.emailVerifyErrorBanner);
          setTimeout(() => setActionBanner(null), 5000);
        });
    } else if (mode === 'resetPassword') {
      setInitialResetCode(oobCode);
      setAuthModalOpen(true);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  // Subscribe to global platform settings (live across all sessions)
  useEffect(() => {
    const unsub = subscribeToPlatformConfig(
      (cfg) => setPlatformConfig(cfg),
      () => {}
    );
    return () => unsub();
  }, []);

  // Subscribe to permanent admin-engraved model memories (live across all models & chats)
  useEffect(() => {
    const unsub = subscribeToModelMemories(
      (items) => setModelMemories(items),
      () => {}
    );
    return () => unsub();
  }, []);

  // Subscribe to own user profile (for live termination enforcement) & check admin status
  useEffect(() => {
    if (!user) {
      setOwnProfile(null);
      setIsAdminUser(false);
      setAdminCheckPending(false);
      setAdminPreviewEndOfEra(false);
      return;
    }
    let active = true;
    setAdminCheckPending(true);
    void checkIsCurrentUserAdmin(user)
      .then((res) => {
        if (active) {
          setIsAdminUser(res.isAdmin);
          setAdminCheckPending(false);
        }
      })
      .catch(() => {
        if (active) {
          setIsAdminUser(false);
          setAdminCheckPending(false);
        }
      });
    const unsub = subscribeToOwnUserProfile(
      user.uid,
      (profile) => setOwnProfile(profile),
      () => {}
    );
    return () => {
      active = false;
      unsub();
    };
  }, [user?.uid, user?.email, user?.emailVerified]);

  // Sync currently open chat & live presence heartbeat so admins can inspect active conversations
  const activePresenceChat = currentChatId ? chats.find((c) => c.id === currentChatId) || null : null;
  const activePresenceChatId = view === 'chat' ? currentChatId : null;
  const activePresenceChatTitle = view === 'chat' ? activePresenceChat?.title || '' : '';
  const activePresenceMsgCount = view === 'chat' ? activePresenceChat?.messages?.length || 0 : 0;
  const hasOwnProfileDoc = !!user && ownProfile?.id === user.uid;

  useEffect(() => {
    if (!user || !hasOwnProfileDoc) return;

    const uid = user.uid;
    const syncPresence = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void updateUserActiveChatPresence(uid, activePresenceChatId, activePresenceChatTitle);
    };

    const debounceTimer = window.setTimeout(syncPresence, 400);
    const heartbeatTimer = window.setInterval(syncPresence, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncPresence();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearTimeout(debounceTimer);
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    user?.uid,
    hasOwnProfileDoc,
    activePresenceChatId,
    activePresenceChatTitle,
    activePresenceMsgCount,
  ]);

  // Real-time Firestore sync when user is authenticated
  useEffect(() => {
    if (!user) {
      pendingLocalChatsRef.current.clear();
      deletedChatIdsRef.current.clear();
      unpersistedChatIdsRef.current.clear();
      // Guest mode: always reset to guest chats (clears any previous signed-in account's chats)
      const guestChats = loadChatsFromLocalCache('lc_guest_chats');
      chatsRef.current = guestChats;
      setChats(guestChats);
      setCurrentChatId((prev) =>
        prev && guestChats.some((c) => c.id === prev) ? prev : null
      );
      return;
    }

    const userCacheKey = `lc_user_chats_${user.uid}`;
    let guestMigrationTriggered = false;

    // Immediately hydrate cached chats for this account (also clears any prior guest chats right away)
    const cachedUserChats = loadChatsFromLocalCache(userCacheKey);
    chatsRef.current = cachedUserChats;
    setChats(cachedUserChats);
    setCurrentChatId((prev) =>
      prev && cachedUserChats.some((c) => c.id === prev) ? prev : null
    );

    // Subscribe to Firestore /users/{uid}/chats
    const unsubscribe = subscribeToUserChats(
      user.uid,
      (fetchedChats) => {
        // Filter out chats explicitly deleted locally until Firestore confirms deletion
        const remoteIdSet = new Set(fetchedChats.map((c) => c.id));
        for (const deletedId of Array.from(deletedChatIdsRef.current)) {
          if (!remoteIdSet.has(deletedId)) {
            deletedChatIdsRef.current.delete(deletedId);
          }
        }
        const activeFetchedChats = fetchedChats.filter(
          (c) => !deletedChatIdsRef.current.has(c.id)
        );

        // Migrate any non-empty guest chats into the signed-in account (even if cloud chats already exist)
        // and only clear lc_guest_chats AFTER Firestore confirms the migration writes.
        if (!guestMigrationTriggered) {
          guestMigrationTriggered = true;
          const guestChats = loadChatsFromLocalCache('lc_guest_chats').filter(
            (c) => Array.isArray(c.messages) && c.messages.length > 0 && !remoteIdSet.has(c.id)
          );
          if (guestChats.length > 0) {
            const nowTs = Date.now();
            const migrated: ChatSession[] = guestChats.map((c, idx) => {
              const safeId =
                typeof c.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(c.id)
                  ? c.id
                  : `chat-${nowTs}-${idx}`;
              return {
                ...c,
                id: safeId,
                userId: user.uid,
                mode: c.mode === 'sum' || c.mode === 'write' ? c.mode : 'chat',
                depth:
                  c.depth === 'fast' || c.depth === 'deep' || c.depth === 'vision'
                    ? c.depth
                    : 'mid',
                folderId: typeof c.folderId === 'string' ? c.folderId : '',
                tags: Array.isArray(c.tags) ? c.tags : [],
                messages: c.messages,
              };
            });
            migrated.forEach((c) => {
              pendingLocalChatsRef.current.set(c.id, {
                chat: c,
                updatedAt: nowTs,
                signature: getChatSyncSignature(c),
              });
            });
            void Promise.all(migrated.map((c) => saveChatSession(user.uid, c, true)))
              .then(() => {
                try {
                  localStorage.removeItem('lc_guest_chats');
                } catch {}
              })
              .catch((err) => {
                console.warn('Guest chat migration will retry on next sign-in:', err);
              });
          }
        }

        // Preserve any locally created/updated chats (including renames, pins, regenerations)
        // until Firestore echoes back the matching state or the local grace window expires.
        const now = Date.now();
        const fetchedById = new Map(activeFetchedChats.map((c) => [c.id, c]));
        const merged: ChatSession[] = [];

        for (const [pendingId, pending] of pendingLocalChatsRef.current.entries()) {
          if (deletedChatIdsRef.current.has(pendingId)) {
            pendingLocalChatsRef.current.delete(pendingId);
            continue;
          }
          const remote = fetchedById.get(pendingId);
          if (!remote) {
            merged.push(pending.chat);
          } else {
            const remoteSig = getChatSyncSignature(remote);
            const expired = now - pending.updatedAt > 15_000;
            if (remoteSig === pending.signature || expired) {
              pendingLocalChatsRef.current.delete(pendingId);
            } else {
              merged.push({ ...remote, ...pending.chat });
              fetchedById.delete(pendingId);
            }
          }
        }

        for (const remoteChat of activeFetchedChats) {
          if (fetchedById.has(remoteChat.id)) {
            merged.push(remoteChat);
          }
        }

        chatsRef.current = merged;
        setChats(merged);
        saveChatsToLocalCache(userCacheKey, merged);
        setCurrentChatId((prev) =>
          prev && merged.some((c) => c.id === prev) ? prev : null
        );
      },
      (error) => {
        console.warn('Firestore subscription notice:', error);
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);

  // Operations
  // Create a chat synchronously so users can send their very first message without opening a chat first
  const handleCreateChat = (
    initialDepth: 'fast' | 'mid' | 'deep' | 'vision' = 'mid',
    initialFolderId?: string
  ): ChatSession => {
    const newChat: ChatSession = {
      id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: user?.uid || 'guest',
      title: t.common.newChat,
      mode: 'chat',
      depth: initialDepth,
      pin: false,
      folderId: initialFolderId || '',
      tags: [],
      messages: [],
    };

    const updated = [newChat, ...chatsRef.current];
    chatsRef.current = updated;
    setChats(updated);
    setCurrentChatId(newChat.id);
    setMobileMenuOpen(false);

    if (user) {
      pendingLocalChatsRef.current.set(newChat.id, {
        chat: newChat,
        updatedAt: Date.now(),
        signature: getChatSyncSignature(newChat),
      });
      unpersistedChatIdsRef.current.add(newChat.id);
      saveChatsToLocalCache(`lc_user_chats_${user.uid}`, updated);
    } else {
      saveChatsToLocalCache('lc_guest_chats', updated);
    }

    return newChat;
  };

  // Start a fresh blank composer without cluttering the sidebar with empty chats until a message is sent
  const handleNewChat = () => {
    setCurrentChatId(null);
    setMobileMenuOpen(false);
    setComposerFocusTick((tick) => tick + 1);
  };

  const handleDeleteChat = async (id: string) => {
    deletedChatIdsRef.current.add(id);
    pendingLocalChatsRef.current.delete(id);
    unpersistedChatIdsRef.current.delete(id);
    const remaining = chatsRef.current.filter((c) => c.id !== id);
    chatsRef.current = remaining;
    setChats(remaining);

    if (currentChatId === id) {
      setCurrentChatId(null);
    }

    if (user) {
      saveChatsToLocalCache(`lc_user_chats_${user.uid}`, remaining);
      try {
        await deleteChatSession(user.uid, id);
      } catch (err) {
        console.warn('Could not delete chat from Firestore:', err);
      }
    } else {
      saveChatsToLocalCache('lc_guest_chats', remaining);
    }
  };

  const handleTogglePinChat = async (id: string) => {
    if (deletedChatIdsRef.current.has(id)) return;
    const target = chatsRef.current.find((c) => c.id === id);
    if (!target) return;
    const updatedChat: ChatSession = { ...target, pin: !target.pin };

    const updated = chatsRef.current.map((c) => (c.id === id ? updatedChat : c));
    chatsRef.current = updated;
    setChats(updated);

    if (user) {
      saveChatsToLocalCache(`lc_user_chats_${user.uid}`, updated);
      pendingLocalChatsRef.current.set(id, {
        chat: updatedChat,
        updatedAt: Date.now(),
        signature: getChatSyncSignature(updatedChat),
      });
      try {
        await saveChatSession(user.uid, updatedChat, false);
      } catch (err) {
        console.warn('Could not update pin state:', err);
      }
    } else {
      saveChatsToLocalCache('lc_guest_chats', updated);
    }
  };

  const handleRenameChat = async (id: string, newTitle: string) => {
    if (deletedChatIdsRef.current.has(id)) return;
    const target = chatsRef.current.find((c) => c.id === id);
    if (!target || !newTitle.trim()) return;
    const updatedChat: ChatSession = { ...target, title: newTitle.trim() };

    const updated = chatsRef.current.map((c) => (c.id === id ? updatedChat : c));
    chatsRef.current = updated;
    setChats(updated);

    if (user) {
      saveChatsToLocalCache(`lc_user_chats_${user.uid}`, updated);
      pendingLocalChatsRef.current.set(id, {
        chat: updatedChat,
        updatedAt: Date.now(),
        signature: getChatSyncSignature(updatedChat),
      });
      try {
        await saveChatSession(user.uid, updatedChat, false);
      } catch (err) {
        console.warn('Could not persist chat rename:', err);
      }
    } else {
      saveChatsToLocalCache('lc_guest_chats', updated);
    }
  };

  const handleUpdateChatMeta = async (
    id: string,
    patch: { folderId?: string; tags?: string[] }
  ) => {
    if (deletedChatIdsRef.current.has(id)) return;
    const target = chatsRef.current.find((c) => c.id === id);
    if (!target) return;
    const updatedChat: ChatSession = {
      ...target,
      ...(patch.folderId !== undefined ? { folderId: patch.folderId } : {}),
      ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
    };

    const updated = chatsRef.current.map((c) => (c.id === id ? updatedChat : c));
    chatsRef.current = updated;
    setChats(updated);

    if (user) {
      saveChatsToLocalCache(`lc_user_chats_${user.uid}`, updated);
      pendingLocalChatsRef.current.set(id, {
        chat: updatedChat,
        updatedAt: Date.now(),
        signature: getChatSyncSignature(updatedChat),
      });
      if (!unpersistedChatIdsRef.current.has(id)) {
        try {
          await saveChatSession(user.uid, updatedChat, false);
        } catch (err) {
          console.warn('Could not persist chat folder/tags:', err);
        }
      }
    } else {
      saveChatsToLocalCache('lc_guest_chats', updated);
    }
  };

  const handleClearFolderFromChats = async (folderId: string) => {
    if (!folderId) return;
    const affected = chatsRef.current.filter((c) => c.folderId === folderId);
    if (affected.length === 0) return;
    const updated = chatsRef.current.map((c) =>
      c.folderId === folderId ? { ...c, folderId: '' } : c
    );
    chatsRef.current = updated;
    setChats(updated);

    if (user) {
      saveChatsToLocalCache(`lc_user_chats_${user.uid}`, updated);
      const now = Date.now();
      for (const chat of affected) {
        const nextChat: ChatSession = { ...chat, folderId: '' };
        pendingLocalChatsRef.current.set(chat.id, {
          chat: nextChat,
          updatedAt: now,
          signature: getChatSyncSignature(nextChat),
        });
        if (!unpersistedChatIdsRef.current.has(chat.id)) {
          void saveChatSession(user.uid, nextChat, false).catch((err) => {
            console.warn('Could not clear deleted folder from chat:', err);
          });
        }
      }
    } else {
      saveChatsToLocalCache('lc_guest_chats', updated);
    }
  };

  const handleUpdateChatMessages = async (
    chatId: string,
    messages: ChatMessage[],
    newTitle?: string
  ) => {
    if (deletedChatIdsRef.current.has(chatId)) return;
    const existing = chatsRef.current.find((c) => c.id === chatId);
    const isNewRecord = !existing || unpersistedChatIdsRef.current.has(chatId);
    unpersistedChatIdsRef.current.delete(chatId);
    const baseChat: ChatSession = existing || {
      id: chatId,
      userId: user?.uid || 'guest',
      title: newTitle || t.common.newChat,
      mode: 'chat',
      depth: 'mid',
      pin: false,
      messages: [],
    };

    const updatedChat: ChatSession = {
      ...baseChat,
      messages,
      ...(newTitle ? { title: newTitle } : {}),
    };

    const next = existing
      ? chatsRef.current.map((c) => (c.id === chatId ? updatedChat : c))
      : [updatedChat, ...chatsRef.current];

    chatsRef.current = next;
    setChats(next);

    if (!user) {
      saveChatsToLocalCache('lc_guest_chats', next);
      return;
    }

    saveChatsToLocalCache(`lc_user_chats_${user.uid}`, next);
    pendingLocalChatsRef.current.set(chatId, {
      chat: updatedChat,
      updatedAt: Date.now(),
      signature: getChatSyncSignature(updatedChat),
    });
    try {
      await saveChatSession(user.uid, updatedChat, isNewRecord);
    } catch (err) {
      if (isNewRecord) {
        unpersistedChatIdsRef.current.add(chatId);
      }
      console.warn('Could not persist chat update:', err);
    }
  };

  const handleSignOut = async () => {
    try {
      setControlPanelOpen(false);
      if (user) {
        await Promise.race([
          updateUserActiveChatPresence(user.uid, null, ''),
          new Promise<void>((resolve) => window.setTimeout(resolve, 600)),
        ]);
      }
      await signOut(auth);
      setView('landing');
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    const uidToClean = user.uid;
    try {
      setControlPanelOpen(false);
      // Delete all user's chats, custom commands, and profile document from Firestore
      for (const chat of chatsRef.current) {
        await deleteChatSession(uidToClean, chat.id);
      }
      await deleteUserProfileAndCommands(uidToClean);
      try {
        localStorage.removeItem(`lc_user_chats_${uidToClean}`);
      } catch {}
      // Delete user account
      await user.delete();
      setView('landing');
    } catch (err: any) {
      console.error('Delete account error:', err);
      // Fallback sign out if re-authentication is required
      await handleSignOut();
    }
  };

  const handleOpenAuth = (tab: 'in' | 'up') => {
    if (user) {
      if (!platformConfig.endOfEraEnabled) {
        setView('chat');
      }
      return;
    }
    setAuthModalTab(platformConfig.endOfEraEnabled ? 'in' : tab);
    setAuthModalOpen(true);
  };

  const ownBanStatus = getAccountBanStatus(ownProfile, banClockMs);
  const isUserTerminated = !!user && !!ownProfile?.terminated && !isAdminUser;
  const isUserTimedBanned = !!user && !isUserTerminated && ownBanStatus.isBanned && !isAdminUser;

  // Tick every second only while the signed-in user is actively under a timed ban so lockout lifts automatically
  useEffect(() => {
    if (!isUserTimedBanned) return;
    setBanClockMs(Date.now());
    const id = window.setInterval(() => setBanClockMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isUserTimedBanned, ownBanStatus.expiresAtMs]);

  const showLoginLoadingScreen = authLoading || adminCheckPending;
  const isEndOfEraGated =
    !showLoginLoadingScreen && platformConfig.endOfEraEnabled && !isAdminUser;
  const showEndOfEraScreen =
    isEndOfEraGated || (!showLoginLoadingScreen && isAdminUser && adminPreviewEndOfEra);

  const anyModalOpen =
    authModalOpen ||
    legalModalType !== null ||
    showLoginLoadingScreen ||
    controlPanelOpen ||
    isUserTerminated ||
    isUserTimedBanned ||
    showEndOfEraScreen;

  useKeyboardShortcuts([
    {
      key: 'k',
      mod: true,
      shift: false,
      alt: false,
      allowInInput: true,
      enabled: !anyModalOpen,
      handler: () => {
        if (view === 'landing') {
          if (user) {
            setView('chat');
            void handleNewChat();
          } else {
            handleOpenAuth('up');
          }
          return;
        }
        void handleNewChat();
      },
    },
    {
      key: 'b',
      mod: true,
      shift: false,
      alt: false,
      allowInInput: true,
      enabled: view === 'chat' && !anyModalOpen,
      handler: () => {
        handleToggleSidebar();
      },
    },
    {
      key: 'Escape',
      allowInInput: true,
      enabled: anyModalOpen,
      handler: () => {
        if (legalModalType !== null) {
          handleOpenLegal(null);
        } else if (controlPanelOpen) {
          setControlPanelOpen(false);
        } else if (authModalOpen) {
          const wasPending = authFlowPendingRef.current;
          authFlowPendingRef.current = false;
          setAuthModalOpen(false);
          setInitialResetCode(null);
          if (wasPending && auth.currentUser) {
            setUser(auth.currentUser);
            if (!platformConfig.endOfEraEnabled) {
              setView('chat');
            }
          }
        }
      },
    },
  ]);

  // Global hidden Ctrl + G + R chord to open the Community Art gallery publisher
  useEffect(() => {
    const pressed = new Set<string>();
    let lastCtrlGAt = 0;
    let lastCtrlRAt = 0;

    const triggerArtComposer = () => {
      pressed.clear();
      lastCtrlGAt = 0;
      lastCtrlRAt = 0;
      setView('landing');
      setLandingPage('art');
      syncPathSilently('/art');
      setArtComposerSignal((n) => n + 1);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (anyModalOpen) return;
      const key = e.key.toLowerCase();
      const hasMod = e.ctrlKey || e.metaKey;
      const now = Date.now();

      if (key === 'g' || key === 'r') {
        pressed.add(key);
      }

      if (hasMod && key === 'g') {
        if (pressed.has('r') || now - lastCtrlRAt < 1200) {
          e.preventDefault();
          e.stopPropagation();
          triggerArtComposer();
          return;
        }
        lastCtrlGAt = now;
        // Prevent browser Find Next while waiting for the R key on the art page or when chord is initiated
        e.preventDefault();
        return;
      }

      if (hasMod && key === 'r') {
        if (pressed.has('g') || now - lastCtrlGAt < 1200) {
          e.preventDefault();
          e.stopPropagation();
          triggerArtComposer();
          return;
        }
        lastCtrlRAt = now;
        return;
      }

      if ((key === 'control' || key === 'meta') && pressed.has('g') && pressed.has('r')) {
        e.preventDefault();
        e.stopPropagation();
        triggerArtComposer();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      pressed.delete(key);
      if (key === 'control' || key === 'meta') {
        pressed.clear();
      }
    };

    const onBlur = () => {
      pressed.clear();
      lastCtrlGAt = 0;
      lastCtrlRAt = 0;
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [anyModalOpen]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--tx)] font-sans antialiased">
      {gmpQuotaExceeded && (
        <div
          role="alert"
          className="bg-amber-500/10 border-b border-amber-500/35 text-amber-800 dark:text-amber-200 px-4 py-2.5 text-xs flex items-center justify-between gap-3 sticky top-0 z-50"
        >
          <p className="leading-snug">
            {lang === 'tr' ? (
              <>
                Google Haritalar demo API kotası geçici olarak doldu. Kesintisiz kullanım için kendi Google Cloud anahtarını bağlayabilirsin:{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold hover:opacity-75"
                >
                  Kota rehberini incele
                </a>
              </>
            ) : (
              <>
                Google Maps demo API quota has been reached. Connect your own Google Cloud key for higher limits:{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold hover:opacity-75"
                >
                  Learn how to resolve quota errors
                </a>
              </>
            )}
          </p>
          <button
            type="button"
            onClick={() => setGmpQuotaExceeded(false)}
            className="shrink-0 px-2.5 py-1 rounded-md border border-amber-500/40 text-amber-800 dark:text-amber-200 hover:bg-amber-500/15 transition-colors cursor-pointer font-medium"
          >
            {lang === 'tr' ? 'Gizle' : 'Dismiss'}
          </button>
        </div>
      )}
      <AnimatePresence>
        {networkState !== 'online' && (
          <motion.div
            key="network-banner"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: LIQUID_EASE }}
            className="surface-3d-elevated fixed top-4 left-1/2 -translate-x-1/2 z-[85] inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium text-[var(--tx)]"
          >
            {networkState === 'offline' ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {lang === 'tr'
                    ? 'İnternet bağlantısı kesildi. Çevrimdışısın.'
                    : 'Connection lost. You are currently offline.'}
                </span>
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {lang === 'tr' ? 'Bağlantı yeniden kuruldu.' : 'Back online.'}
                </span>
              </>
            )}
          </motion.div>
        )}

        {actionBanner && (
          <motion.div
            key="app-action-banner"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: LIQUID_EASE }}
            className="surface-3d-elevated fixed top-4 right-4 z-[80] px-4 py-3 rounded-2xl text-xs font-medium text-[var(--tx)]"
          >
            {actionBanner}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showLoginLoadingScreen && <LoginLoadingScreen lang={lang} />}
      </AnimatePresence>

      {!showLoginLoadingScreen && showEndOfEraScreen ? (
        <EndOfEraScreen
          user={user}
          chats={chats}
          lang={lang}
          onChangeLang={setLang}
          onOpenAuth={() => {
            setAuthModalTab('in');
            setAuthModalOpen(true);
          }}
          onSignOut={handleSignOut}
          isAdminUser={isAdminUser}
          onOpenControlPanel={() => setControlPanelOpen(true)}
          isAdminPreview={!platformConfig.endOfEraEnabled && isAdminUser && adminPreviewEndOfEra}
          onExitAdminPreview={() => setAdminPreviewEndOfEra(false)}
        />
      ) : !showLoginLoadingScreen && view === 'landing' ? (
        <div key="landing-shell" className="animate-fade">
          <LandingPage
            user={user}
            isAdminUser={isAdminUser}
            artComposerSignal={artComposerSignal}
            onOpenAuth={handleOpenAuth}
            onOpenLegal={handleOpenLegal}
            theme={theme}
            onToggleTheme={toggleTheme}
            lang={lang}
            onChangeLang={setLang}
            initialPage={landingPage}
            onPageChange={handleLandingPageChange}
            onLaunchAndroidAction={handleLaunchAndroidAction}
            onOpenCodeSpace={() => {
              setView('code');
              syncPathSilently('/code');
            }}
          />
        </div>
      ) : !showLoginLoadingScreen && view === 'code' ? (
        <div key="code-studio-shell" className="animate-fade">
          <LongClawCodeSpace
            user={user}
            lang={lang}
            theme={theme}
            onToggleTheme={toggleTheme}
            onBackToChat={() => {
              setView('chat');
              syncPathSilently('/app');
            }}
            onBackToLanding={() => {
              setView('landing');
              syncPathSilently('/');
            }}
          />
        </div>
      ) : !showLoginLoadingScreen ? (
        <div key="workspace-shell" className="animate-fade">
          <ChatWorkspace
            user={user}
            chats={chats}
            currentChatId={currentChatId}
            onSelectChat={(id) => setCurrentChatId(id)}
            onNewChat={handleNewChat}
            onCreateChat={handleCreateChat}
            onDeleteChat={handleDeleteChat}
            onTogglePinChat={handleTogglePinChat}
            onRenameChat={handleRenameChat}
            onUpdateChatMeta={handleUpdateChatMeta}
            onClearFolderFromChats={handleClearFolderFromChats}
            onUpdateChatMessages={handleUpdateChatMessages}
            onSignOut={handleSignOut}
            onDeleteAccount={handleDeleteAccount}
            onOpenAuth={handleOpenAuth}
            onOpenLegal={handleOpenLegal}
            theme={theme}
            onToggleTheme={toggleTheme}
            lang={lang}
            onChangeLang={setLang}
            fontPref={fontPref}
            onChangeFontPref={setFontPref}
            onBackToLanding={() => {
              setView('landing');
              setLandingPage('home');
              syncPathSilently('/');
            }}
            onOpenCommunityArt={handleOpenCommunityArt}
            onOpenCodeSpace={() => {
              setView('code');
              syncPathSilently('/code');
            }}
            sidebarOpen={sidebarOpen}
            onOpenSidebar={() => setSidebarOpen(true)}
            onToggleSidebar={handleToggleSidebar}
            mobileMenuOpen={mobileMenuOpen}
            onSetMobileMenuOpen={setMobileMenuOpen}
            composerFocusTick={composerFocusTick}
            modalsOpen={anyModalOpen}
            platformConfig={platformConfig}
            modelMemories={modelMemories}
            isAdminUser={isAdminUser}
            userMedals={ownProfile?.medals || []}
            userCustomMedals={ownProfile?.customMedals || []}
            onOpenControlPanel={() => setControlPanelOpen(true)}
            androidLaunchIntent={androidLaunchIntent}
            onConsumeAndroidIntent={() => {
              setAndroidLaunchIntent(null);
              syncPathSilently('/app');
            }}
          />
        </div>
      ) : null}

      {/* Full-Page Editorial Account Restriction Notice (Terminated or Timed Ban) */}
      {(isUserTerminated || isUserTimedBanned) && !showEndOfEraScreen && user && ownProfile && (
        <AccountRestrictionScreen
          mode={isUserTerminated ? 'terminated' : 'timed_ban'}
          user={user}
          profile={ownProfile}
          lang={lang}
          remainingMs={ownBanStatus.remainingMs}
          expiresAtMs={ownBanStatus.expiresAtMs}
          onSignOut={handleSignOut}
          onOpenLegal={handleOpenLegal}
        />
      )}

      {/* Hidden Control Panel — reachable exclusively via secret chat phrase */}
      {controlPanelOpen && (
        <ControlPanel
          user={user}
          lang={lang}
          platformConfig={platformConfig}
          modelMemories={modelMemories}
          onClose={() => setControlPanelOpen(false)}
          onOpenAuth={handleOpenAuth}
          onPreviewEndOfEra={() => setAdminPreviewEndOfEra(true)}
        />
      )}

      {/* Authentication Modal */}
      <AuthModal
        isOpen={authModalOpen}
        initialTab={platformConfig.endOfEraEnabled ? 'in' : authModalTab}
        initialResetCode={initialResetCode}
        lang={lang}
        disableSignUp={platformConfig.endOfEraEnabled}
        onAuthFlowPendingChange={handleAuthFlowPendingChange}
        onClose={() => {
          const wasPending = authFlowPendingRef.current;
          authFlowPendingRef.current = false;
          setAuthModalOpen(false);
          setInitialResetCode(null);
          if (wasPending && auth.currentUser) {
            setUser(auth.currentUser);
            if (!platformConfig.endOfEraEnabled && !(view === 'landing' && landingPage === 'art')) {
              setView('chat');
            }
          }
        }}
        onSuccess={() => {
          authFlowPendingRef.current = false;
          setAuthModalOpen(false);
          setInitialResetCode(null);
          if (auth.currentUser) {
            setUser(auth.currentUser);
            void syncUserProfile(auth.currentUser).catch(() => {});
          }
          if (!platformConfig.endOfEraEnabled && !(view === 'landing' && landingPage === 'art')) {
            setView('chat');
          }
        }}
        onContinueAsGuest={
          showEndOfEraScreen || platformConfig.endOfEraEnabled
            ? undefined
            : () => {
                authFlowPendingRef.current = false;
                setAuthModalOpen(false);
                setInitialResetCode(null);
                setView('chat');
              }
        }
        onOpenLegal={handleOpenLegal}
      />

      {/* Legal & Compliance Modal */}
      <LegalModal type={legalModalType} lang={lang} onClose={() => handleOpenLegal(null)} />
    </div>
  );
}
