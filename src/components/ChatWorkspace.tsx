import React, { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import {
  SquarePen,
  Search,
  Pin,
  Trash2,
  Pencil,
  Check,
  X,
  Send,
  ArrowUp,
  Square,
  Paperclip,
  Globe,
  Sun,
  Moon,
  LogOut,
  ChevronDown,
  ChevronUp,
  Copy,
  Menu,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  FileText,
  ArrowUpRight,
  Image as ImageIcon,
  Settings,
  Terminal,
  User as UserIcon,
  Mic,
  Bot,
  Volume2,
  AudioLines,
  Loader2,
  LogIn,
  Pause,
  Activity,
  CalendarClock,
  Lock,
  Sparkles,
  Telescope,
  PenLine,
  Compass,
  Code2,
  Blocks,
  GitBranch,
  Download,
  Printer,
  Command,
  MoreHorizontal,
  Plus,
  BookMarked,
  BookOpen,
  BookmarkPlus,
  Brain,
  Cpu,
  Folder,
  FolderPlus,
  Tag,
  Bell,
  ShieldAlert,
  BarChart3,
  ListTree,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  LIQUID_MORPH,
  LIQUID_SPRING,
  LIQUID_TAP,
  MESSAGE_ENTRY_INITIAL,
  MESSAGE_ENTRY_SPRING,
  SPRING_ENTRY_ANIMATE,
  TOOL_CARD_INITIAL,
  TOOL_CARD_SPRING,
} from '../lib/motion';
import {
  AgentRunSummary,
  AgentStepRecord,
  AttachedImage,
  BotActionReceipt,
  BotDiscussionTurn,
  ChatFolder,
  ChatIntelligenceReceipt,
  ChatSession,
  ChatMessage,
  CustomPersona,
  CustomSlashCommand,
  DEFAULT_PLATFORM_CONFIG,
  DeepResearchSummary,
  FolderColor,
  GeneratedImageData,
  ModelMemoryItem,
  PersonaIcon,
  PersonaTone,
  PlatformConfig,
  ProjectDoc,
  PromptCategory,
  SavedPrompt,
  ScheduledTask,
  UserMemory,
  UserMemoryCategory,
  computeNextScheduledRunMs,
  deleteChatFolder,
  deleteScheduledTask,
  deleteUserCommand,
  deleteUserMemory,
  deleteUserPersona,
  deleteUserPrompt,
  loadGuestFolders,
  loadGuestMemories,
  loadGuestPersonas,
  loadGuestPrompts,
  loadGuestScheduledTasks,
  saveChatFolder,
  saveGuestFolders,
  saveGuestMemories,
  saveGuestPersonas,
  saveGuestPrompts,
  saveGuestScheduledTasks,
  saveScheduledTask,
  saveUserCommand,
  saveUserMemory,
  saveUserPersona,
  saveUserPrompt,
  sendEmailVerification,
  subscribeToUserCommands,
  subscribeToUserFolders,
  subscribeToUserMemories,
  subscribeToUserPersonas,
  subscribeToUserPrompts,
  subscribeToUserScheduledTasks,
  syncUserProfile,
} from '../lib/firebase';
import { verifyPanelTrigger } from '../lib/panelGate';
import { CustomMedal, MedalId } from '../lib/medals';
import { MedalIconsRow } from './MedalIconsRow';
import {
  BalancedDepthIcon,
  ConnectorsIcon,
  DeepDepthIcon,
  FastDepthIcon,
  GitHubIcon,
  GmailIcon,
  GoogleCalendarIcon,
  GoogleContactsIcon,
  GoogleDocsIcon,
  GoogleDriveIcon,
  GoogleMapsIcon,
  GoogleSheetsIcon,
  GoogleSlidesIcon,
  GoogleTasksIcon,
  LinearIcon,
  LongclawLogo,
  ModelLogo,
  NotionIcon,
  ReasoningIcon,
  VisionDepthIcon,
} from './Icons';
import { CodePreviewPanel } from './CodePreviewPanel';
import { ChatOutlinePanel, PinnedChatQuote } from './ChatOutlinePanel';
import {
  WritingCanvasPanel,
  WritingCanvasState,
  deriveCanvasTitle,
} from './WritingCanvasPanel';
import {
  GeneratedImageCard,
  cacheGeneratedImageDataUrl,
  getCachedGeneratedImageDataUrl,
} from './GeneratedImageCard';
import {
  ConnectorsModal,
  GmailConfirmActionDialog,
  PendingGmailAction,
} from './ConnectorsModal';
import { ScheduledChatsModal } from './ScheduledChatsModal';
import { DeepResearchCard, LiveDeepResearchState } from './DeepResearchCard';
import { AgentMissionCard, LiveAgentMissionState } from './AgentMissionCard';
import { AgentInspectorPanel } from './AgentInspectorPanel';
import { ProactiveAgentModal } from './ProactiveAgentModal';
import {
  EdgeGlowMode,
  IconSwap,
  OdometerNumber,
  ScreenEdgeGlow,
  TextMorph,
} from './HighCraftMotion';
import {
  BrowserNotificationPermissionState,
  ProactiveAgentConfig,
  ProactiveAgentLogEntry,
  ProactiveFlaggedEmail,
  getBrowserNotificationPermission,
  loadProactiveAgentConfig,
  requestBrowserNotificationPermission,
  saveProactiveAgentConfig,
  sendProactiveBrowserNotification,
} from '../lib/proactiveAgent';
import { IntelligenceReceiptBar } from './IntelligenceReceiptBar';
import {
  GitHubUserProfile,
  getCachedGitHubUser,
  isGitHubConnected,
  listGitHubRepos,
  shouldFetchGitHubContext,
} from '../lib/github';
import {
  NotionWorkspaceProfile,
  getCachedNotionProfile,
  getNotionPageExcerpt,
  initNotionSessionCleanup,
  isNotionConnected,
  searchNotionPages,
  shouldFetchNotionContext,
} from '../lib/notion';
import {
  LinearViewerProfile,
  getCachedLinearViewer,
  initLinearSessionCleanup,
  isLinearConnected,
  listLinearIssues,
  shouldFetchLinearContext,
} from '../lib/linear';
import { FontPreference, SettingsModal, SettingsTab } from './SettingsModal';
import { RELEASE_NOTES_STORAGE_KEY, ReleaseNotesModal } from './ReleaseNotesModal';
import { LegalDocType } from './LegalModal';
import { VoiceChatOverlay } from './VoiceChatOverlay';
import { BotDiscussionCard } from './BotDiscussionCard';
import { CommandPalette } from './CommandPalette';
import { PromptLibraryModal } from './PromptLibraryModal';
import { PersonaIconGlyph, PersonalizationModal } from './PersonalizationModal';
import {
  ActivePersonaPayload,
  BUILTIN_PERSONAS,
  DEFAULT_PERSONA_ID,
  buildActivePersonaPayload,
  getActiveMemoryTexts,
  loadActivePersonaId,
  loadPersonalMemoryEnabled,
  resolveActivePersona,
  saveActivePersonaId,
  savePersonalMemoryEnabled,
} from '../lib/personas';
import {
  ChatOrganizerModal,
  FOLDER_COLORS,
  FOLDER_COLOR_SWATCH,
} from './ChatOrganizerModal';
import { ProjectWorkspaceModal } from './ProjectWorkspaceModal';
import type { AndroidLaunchIntent } from '../hooks/usePWAInstall';
import { readAloudController, ReadAloudState } from '../lib/readAloud';
import { copyTextReliable } from '../lib/clipboard';
import {
  buildSmartFollowUps,
  clearChatDraft,
  downloadMarkdownFile,
  formatChatAsMarkdown,
  loadChatDraft,
  saveChatDraft,
} from '../lib/chatExport';
import { InlineWidgetsSection, QuickAddWidgetPill } from './InlineWidgetsSection';
import {
  ChatVisualsSection,
  StreamingVisualPlaceholder,
  extractChatVisualBlocks,
  hasIncompleteVisualBlock,
  stripChatVisualBlocks,
} from './ChatVisualCard';
import {
  StreamingActionPlaceholder,
  WorkspaceActionsSection,
  extractWorkspaceActionBlocks,
  hasIncompleteWorkspaceActionBlock,
  stripWorkspaceActionBlocks,
} from './WorkspaceActionCard';
import {
  extractWidgetBlocks,
  InlineWidgetSpec,
  stripWidgetBlocks,
  WidgetType,
} from '../lib/widgets';
import {
  SlashCommandItem,
  filterSlashCommands,
  getAllSlashCommands,
  parseSlashCommandInput,
} from '../lib/commands';
import {
  apiUrl,
  getStaticHostNotice,
  isStaticHostErrorResponse,
  isStaticHostWithoutBackend,
} from '../lib/api';
import {
  buildGmailSearchQueryFromPrompt,
  createGmailDraft,
  extractGmailDraftBlocks,
  listGmailMessages,
  sendGmailMessage,
  shouldFetchGmailContext,
  stripGmailDraftBlocks,
} from '../lib/gmail';
import {
  ConnectorId,
  DEFAULT_CONNECTOR_TOGGLES,
  WorkspaceConnectorToggles,
  connectWorkspace,
  getCachedWorkspaceEmail,
  getGoogleDocText,
  getGoogleSheetPreview,
  getGoogleSlideOutline,
  getWorkspaceAccessToken,
  initWorkspaceSessionCleanup,
  listCalendarEvents,
  listDriveFiles,
  listGoogleContacts,
  listGoogleDocs,
  listGoogleSheets,
  listGoogleSlides,
  listGoogleTasks,
  shouldFetchCalendarContext,
  shouldFetchContactsContext,
  shouldFetchDocsContext,
  shouldFetchDriveContext,
  shouldFetchSheetsContext,
  shouldFetchSlidesContext,
  shouldFetchTasksContext,
} from '../lib/workspace';
import {
  PendingWorkspaceMutation,
  runWorkspaceSlashCommand,
} from '../lib/workspaceCommandRunner';
import {
  extractCodeBlocks,
  getSiblingWebAssets,
  isPreviewableCode,
  normalizeCodeLanguage,
} from '../lib/codeRunner';
import { renderMarkdown } from '../lib/markdown';
import { useKeyboardShortcuts, formatModKey } from '../hooks/useKeyboardShortcuts';
import { useVoiceInput } from '../hooks/useVoiceInput';
import {
  FAMILY_MODELS,
  OTHER_MODELS,
  GUEST_MODELS,
  ChatDepth,
  ChatModelId,
  DEFAULT_CHAT_MODEL,
  DEFAULT_GUEST_MODEL,
  clampModelForGuest,
  getChatModelOption,
  isGuestAllowedModel,
  isUltraCodeModel,
  isValidChatModel,
} from '../lib/models';
import { Language, TRANSLATIONS } from '../lib/i18n';

/**
 * Defensively strips any leaked internal bot protocol tags ([NOVA], [KAEL], [VEX],
 * [RUN], [FILE:...], [/FILE], [ANSWER], [/ANSWER]) or trailing bot crew sign-offs
 * from assistant messages (including any older saved messages) while preserving
 * fenced code blocks intact.
 */
function stripBotProtocolArtifacts(raw: string): string {
  if (!raw) return '';
  // Split around fenced code blocks so we sanitize prose aggressively and only trim tag leaks at the tail of code blocks
  const parts = raw.split(/(```[\s\S]*?```)/g);
  const cleanedParts = parts.map((part, i) => {
    if (i % 2 === 1) {
      // Inside fenced code block: only strip leaked [/FILE] or [ANSWER] tags right before closing ```
      return part
        .replace(/\r?\n?\[\/?(?:FILE|ANSWER)\]\s*(\r?\n```)$/i, '$1')
        .replace(/\r?\n\s*\[(NOVA|KAEL|VEX|RUN)\][^\n]*(\r?\n```)$/i, '$2');
    }
    return part
      .replace(/\[FILE:[^\]]+\][\s\S]*?(?:\[\/FILE\]|$)/gi, '')
      .replace(/\[\/?(?:ANSWER|FILE)\]/gi, '')
      .replace(/^\s*(?:\*{1,2})?\[(NOVA|KAEL|VEX|RUN)\](?:\*{1,2})?.*$/gim, '')
      .replace(/\s*\[(NOVA|KAEL|VEX|RUN)\][^\n]*$/gi, '');
  });

  let joined = cleanedParts.join('').replace(/\n{3,}/g, '\n\n').trim();

  // Strip any trailing bot sign-off line at the very end of the message (outside code blocks)
  if (!joined.endsWith('```')) {
    joined = joined
      .replace(
        /(?:\r?\n)+\s*(?:[—–\-•*]+\s*)?(?:\*{1,2})?(?:Nova|Kael|Vex)(?:\s*[,&]\s*(?:Nova|Kael|Vex))*(?:\s*(?:and|ve)\s*(?:Nova|Kael|Vex))?(?:\*{1,2})?\s*(?::[^\n]*|[\.\!]*)\s*$/gi,
        ''
      )
      .replace(/\s*\[\/?(?:ANSWER|FILE)\]\s*$/gi, '')
      .trim();
  }

  return joined;
}

interface ChatWorkspaceProps {
  user: User | null;
  chats: ChatSession[];
  currentChatId: string | null;
  onSelectChat: (id: string) => void;
  onNewChat: () => void;
  onCreateChat: (initialDepth?: ChatDepth, initialFolderId?: string) => ChatSession;
  onDeleteChat: (id: string) => void;
  onTogglePinChat: (id: string) => void;
  onRenameChat: (id: string, newTitle: string) => void;
  onUpdateChatMeta?: (chatId: string, patch: { folderId?: string; tags?: string[] }) => void;
  onClearFolderFromChats?: (folderId: string) => void;
  onUpdateChatMessages: (chatId: string, messages: ChatMessage[], newTitle?: string) => Promise<void>;
  onSignOut: () => void;
  onDeleteAccount: () => Promise<void>;
  onOpenAuth?: (tab: 'in' | 'up') => void;
  onOpenLegal?: (type: LegalDocType) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  fontPref: FontPreference;
  onChangeFontPref: (pref: FontPreference) => void;
  onBackToLanding: () => void;
  onOpenCodeSpace?: () => void;
  sidebarOpen: boolean;
  onOpenSidebar: () => void;
  onToggleSidebar: () => void;
  mobileMenuOpen: boolean;
  onSetMobileMenuOpen: (open: boolean) => void;
  composerFocusTick: number;
  modalsOpen?: boolean;
  platformConfig?: PlatformConfig;
  modelMemories?: ModelMemoryItem[];
  isAdminUser?: boolean;
  userMedals?: MedalId[];
  userCustomMedals?: CustomMedal[];
  onOpenControlPanel?: () => void;
  androidLaunchIntent?: AndroidLaunchIntent | null;
  onConsumeAndroidIntent?: () => void;
}

export function ChatWorkspace({
  user,
  chats,
  currentChatId,
  onSelectChat,
  onNewChat,
  onCreateChat,
  onDeleteChat,
  onTogglePinChat,
  onRenameChat,
  onUpdateChatMeta,
  onClearFolderFromChats,
  onUpdateChatMessages,
  onSignOut,
  onDeleteAccount,
  onOpenAuth,
  onOpenLegal,
  theme,
  onToggleTheme,
  lang,
  onChangeLang,
  fontPref,
  onChangeFontPref,
  onBackToLanding,
  onOpenCodeSpace,
  sidebarOpen,
  onOpenSidebar,
  onToggleSidebar,
  mobileMenuOpen,
  onSetMobileMenuOpen,
  composerFocusTick,
  modalsOpen = false,
  platformConfig = DEFAULT_PLATFORM_CONFIG,
  modelMemories = [],
  isAdminUser = false,
  userMedals = [],
  userCustomMedals = [],
  onOpenControlPanel,
  androidLaunchIntent = null,
  onConsumeAndroidIntent,
}: ChatWorkspaceProps) {
  const t = TRANSLATIONS[lang];
  const cText = t.chat;
  const currentChat = currentChatId ? chats.find((c) => c.id === currentChatId) || null : null;
  const modKey = formatModKey();
  const modelMemoriesRef = useRef<ModelMemoryItem[]>(modelMemories);
  modelMemoriesRef.current = modelMemories;

  const isDefaultChatTitle = (title?: string | null) =>
    !title || title === 'Yeni sohbet' || title === 'New chat';
  const formatChatTitle = (title?: string | null) =>
    isDefaultChatTitle(title) ? t.common.newChat : title!;

  const triggerFileDownload = (filename: string, content: string, mimeType: string) => {
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {}
  };

  const handleExportAllChatsJson = () => {
    if (chats.length === 0) return;
    const payload = {
      app: 'Longclaw',
      exportedAt: new Date().toISOString(),
      chatCount: chats.length,
      chats: chats.map((c) => ({
        id: c.id,
        title: formatChatTitle(c.title),
        pinned: Boolean(c.pin),
        depth: c.depth,
        messages: (c.messages || []).map((m) => ({
          id: m.id,
          role: m.role,
          content: stripGmailDraftBlocks(stripWidgetBlocks(m.content || '')).trim(),
          sources: m.sources || [],
        })),
      })),
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `longclaw-backup-${dateStamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    showWorkspaceToast(lang === 'tr' ? 'Tüm sohbetler JSON olarak indirildi.' : 'All chats exported as JSON.');
  };

  // Local chat settings
  const [depth, setDepth] = useState<ChatDepth>(
    currentChat?.depth || platformConfig.defaultDepth || 'mid'
  );
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState<string | null>(null);
  const isGuest = !user;
  const prevIsGuestRef = useRef<boolean>(isGuest);
  const [selectedModel, setSelectedModel] = useState<ChatModelId>(() => {
    try {
      if (!user) {
        const savedGuest = localStorage.getItem('lc_guest_selected_model');
        return isGuestAllowedModel(savedGuest) ? savedGuest : DEFAULT_GUEST_MODEL;
      }
      const saved = localStorage.getItem('lc_selected_model');
      if (saved === 'longclaw-clawing-1-low') {
        return 'longclaw-clawing-1.1-low';
      }
      if (saved === 'longclaw-clawing-1') {
        return 'longclaw-clawing-1.1';
      }
      return isValidChatModel(saved) ? saved : DEFAULT_CHAT_MODEL;
    } catch {
      return !user ? DEFAULT_GUEST_MODEL : DEFAULT_CHAT_MODEL;
    }
  });
  const [streamingModelId, setStreamingModelId] = useState<ChatModelId | null>(null);
  const [imageCooldownUntil, setImageCooldownUntil] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('lc_image_cooldown_until') || 0);
      return Number.isFinite(saved) && saved > Date.now() ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [imageCooldownSec, setImageCooldownSec] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('lc_image_cooldown_until') || 0);
      return saved > Date.now() ? Math.ceil((saved - Date.now()) / 1000) : 0;
    } catch {
      return 0;
    }
  });
  const startImageCooldown = (seconds: number) => {
    const safeSec = Math.max(1, Math.min(120, Math.ceil(seconds)));
    const until = Date.now() + safeSec * 1000;
    setImageCooldownUntil(until);
    setImageCooldownSec(safeSec);
    try {
      localStorage.setItem('lc_image_cooldown_until', String(until));
    } catch {}
  };
  const isAutoModel = selectedModel === 'longclaw-auto';
  const isUltraCodeSelected = isUltraCodeModel(selectedModel);
  const activeModel = getChatModelOption(selectedModel);
  const activeModelDisplayName =
    selectedModel === 'longclaw-auto'
      ? lang === 'tr'
        ? 'Otomatik'
        : 'Auto'
      : activeModel.name;
  const activeModelShortName =
    selectedModel === 'longclaw-auto'
      ? lang === 'tr'
        ? 'Otomatik'
        : 'Auto'
      : activeModel.shortName;

  // UI state
  const prefersReducedMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [commandPaletteInitialQuery, setCommandPaletteInitialQuery] = useState('');
  const [pendingJumpTarget, setPendingJumpTarget] = useState<{
    chatId: string;
    messageId: string;
  } | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const highlightClearTimerRef = useRef<number | null>(null);
  const [chatOutlineOpen, setChatOutlineOpen] = useState(false);
  const [pinnedQuotesByChat, setPinnedQuotesByChat] = useState<Record<string, PinnedChatQuote[]>>(
    () => {
      try {
        const raw = localStorage.getItem('lc_pinned_quotes_v1');
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        return {};
      }
    }
  );
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [composerToolsOpen, setComposerToolsOpen] = useState(false);
  const [emptyStarterTab, setEmptyStarterTab] = useState<'everyday' | 'write' | 'code' | 'gmail'>('everyday');
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const composerToolsRef = useRef<HTMLDivElement | null>(null);
  const [otherModelsOpen, setOtherModelsOpen] = useState(() =>
    OTHER_MODELS.some((m) => m.id === selectedModel)
  );
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [editTitleInput, setEditTitleInput] = useState('');

  // Chat Folders, Tags & Saved Prompt Library state
  const [folders, setFolders] = useState<ChatFolder[]>([]);
  const [savedPrompts, setSavedPrompts] = useState<SavedPrompt[]>([]);
  const [activeFolderFilter, setActiveFolderFilter] = useState<string>('all');
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
  const [promptLibraryOpen, setPromptLibraryOpen] = useState(false);
  const [promptDraftContent, setPromptDraftContent] = useState<string | null>(null);
  const [promptDraftTitle, setPromptDraftTitle] = useState<string | null>(null);

  // Longclaw 1.5 — Personal Memory & Custom Personas state
  const personalizationScopeId = user?.uid || 'guest';
  const [userMemories, setUserMemories] = useState<UserMemory[]>([]);
  const [customPersonas, setCustomPersonas] = useState<CustomPersona[]>([]);
  const [activePersonaId, setActivePersonaId] = useState<string>(() =>
    loadActivePersonaId(user?.uid || 'guest')
  );
  const [personalMemoryEnabled, setPersonalMemoryEnabled] = useState<boolean>(() =>
    loadPersonalMemoryEnabled(user?.uid || 'guest')
  );
  const [personalizationOpen, setPersonalizationOpen] = useState(false);
  const [personalizationTab, setPersonalizationTab] = useState<'memory' | 'personas'>('memory');
  const [personalizationMemoryDraft, setPersonalizationMemoryDraft] = useState<string | null>(null);
  const [personaSwitcherOpen, setPersonaSwitcherOpen] = useState(false);
  const [quickMemoryInput, setQuickMemoryInput] = useState('');
  const [savingQuickMemory, setSavingQuickMemory] = useState(false);
  const personaSwitcherRef = useRef<HTMLDivElement | null>(null);

  const activePersona = resolveActivePersona(activePersonaId, customPersonas, lang);
  const activePersonaLabel =
    activePersona?.name || (lang === 'tr' ? 'Longclaw Klasik' : 'Longclaw Classic');
  const activeMemoryTexts = getActiveMemoryTexts(userMemories, personalMemoryEnabled);
  const activePersonaPayload = buildActivePersonaPayload(activePersona);
  const activeMemoryTextsRef = useRef<string[]>(activeMemoryTexts);
  activeMemoryTextsRef.current = activeMemoryTexts;
  const activePersonaPayloadRef = useRef<ActivePersonaPayload | null>(activePersonaPayload);
  activePersonaPayloadRef.current = activePersonaPayload;
  const activeProjectPayloadRef = useRef<{
    name: string;
    instructions?: string;
    docs?: Array<{ name: string; content: string }>;
  } | null>(null);

  const [organizerChatId, setOrganizerChatId] = useState<string | null>(null);
  const [editingProjectFolderId, setEditingProjectFolderId] = useState<string | null>(null);
  const [creatingFolderInSidebar, setCreatingFolderInSidebar] = useState(false);
  const [sidebarNewFolderName, setSidebarNewFolderName] = useState('');
  const [sidebarNewFolderColor, setSidebarNewFolderColor] = useState<FolderColor>('clay');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editFolderName, setEditFolderName] = useState('');
  const [armedDeleteFolderId, setArmedDeleteFolderId] = useState<string | null>(null);
  const [deleteArm, setDeleteArm] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [emailVerifyStatus, setEmailVerifyStatus] = useState<string | null>(null);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [userVersion, setUserVersion] = useState(0);
  const [codePreview, setCodePreview] = useState<{
    code: string;
    language: string;
    siblingCss?: string;
    siblingJs?: string;
  } | null>(null);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [writingCanvas, setWritingCanvas] = useState<WritingCanvasState | null>(null);
  const [canvasExpanded, setCanvasExpanded] = useState(false);

  // Connectors (Google Workspace 8 apps + GitHub + Notion + Linear); session tokens live strictly in memory
  const [connectorsOpen, setConnectorsOpen] = useState(false);
  const [initialConnector, setInitialConnector] = useState<ConnectorId>('gmail');
  const [workspaceConnected, setWorkspaceConnected] = useState<boolean>(() =>
    Boolean(getWorkspaceAccessToken())
  );
  const [workspaceEmail, setWorkspaceEmail] = useState<string | null>(() =>
    getCachedWorkspaceEmail()
  );
  const [githubConnected, setGitHubConnected] = useState<boolean>(() => isGitHubConnected());
  const [githubUser, setGitHubUser] = useState<GitHubUserProfile | null>(() =>
    getCachedGitHubUser()
  );
  const [notionConnected, setNotionConnected] = useState<boolean>(() => isNotionConnected());
  const [notionProfile, setNotionProfile] = useState<NotionWorkspaceProfile | null>(() =>
    getCachedNotionProfile()
  );
  const [linearConnected, setLinearConnected] = useState<boolean>(() => isLinearConnected());
  const [linearViewer, setLinearViewer] = useState<LinearViewerProfile | null>(() =>
    getCachedLinearViewer()
  );
  const [connectorToggles, setConnectorToggles] = useState<WorkspaceConnectorToggles>(
    DEFAULT_CONNECTOR_TOGGLES
  );
  const [checkingWorkspaceLabel, setCheckingWorkspaceLabel] = useState<string | null>(null);
  const [pendingChatGmailAction, setPendingChatGmailAction] = useState<PendingGmailAction | null>(
    null
  );
  const [submittingChatGmailAction, setSubmittingChatGmailAction] = useState(false);
  const [pendingWorkspaceMutation, setPendingWorkspaceMutation] = useState<{
    mutation: PendingWorkspaceMutation;
    chatId: string;
    assistantMsgId: string;
  } | null>(null);
  const [submittingWorkspaceMutation, setSubmittingWorkspaceMutation] = useState(false);
  const [workspaceToast, setWorkspaceToast] = useState<string | null>(null);

  // Scheduled Chats & Tasks state
  const [scheduledModalOpen, setScheduledModalOpen] = useState(false);
  const [scheduledDraftPrompt, setScheduledDraftPrompt] = useState('');
  const [scheduledTasks, setScheduledTasks] = useState<ScheduledTask[]>(() =>
    loadGuestScheduledTasks()
  );
  const scheduledTasksRef = useRef<ScheduledTask[]>(scheduledTasks);
  scheduledTasksRef.current = scheduledTasks;
  const [runningScheduledIds, setRunningScheduledIds] = useState<string[]>([]);
  const runningScheduledIdsRef = useRef<Set<string>>(new Set());

  // Sidebar Proactive Agent Mode (checks Gmail, texts user first, notifies on issues)
  const [proactiveAgentOpen, setProactiveAgentOpen] = useState(false);
  const [proactiveAgentConfig, setProactiveAgentConfig] = useState<ProactiveAgentConfig>(() =>
    loadProactiveAgentConfig(user?.uid || 'guest')
  );
  const proactiveAgentConfigRef = useRef<ProactiveAgentConfig>(proactiveAgentConfig);
  proactiveAgentConfigRef.current = proactiveAgentConfig;
  const [proactiveCheckingNow, setProactiveCheckingNow] = useState(false);
  const proactiveCheckingRef = useRef(false);
  const [proactiveConnectingGmail, setProactiveConnectingGmail] = useState(false);
  const [proactiveNotificationPerm, setProactiveNotificationPerm] =
    useState<BrowserNotificationPermissionState>(() => getBrowserNotificationPermission());
  const [proactiveAlertBanner, setProactiveAlertBanner] = useState<{
    severity: 'warning' | 'critical' | 'error' | 'info';
    title: string;
    body: string;
    chatId?: string | null;
    needsReconnect?: boolean;
  } | null>(null);
  const proactiveChatsRef = useRef<ChatSession[]>(chats);
  proactiveChatsRef.current = chats;

  // Progressive sidebar disclosure for secondary workspace tools
  const [sidebarMoreToolsOpen, setSidebarMoreToolsOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('lc_sidebar_more_tools_v1') === '1';
    } catch {
      return false;
    }
  });
  const toggleSidebarMoreTools = () => {
    setSidebarMoreToolsOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('lc_sidebar_more_tools_v1', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  // Native mobile edge-swipe gesture (swipe right from left edge opens 3-lines drawer; swipe left closes)
  const mobileSwipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const handleRootTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    mobileSwipeStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
  };
  const handleRootTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = mobileSwipeStartRef.current;
    mobileSwipeStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    const dt = Date.now() - start.time;
    if (dt > 550 || dy > 56) return;
    if (!mobileMenuOpen && start.x <= 32 && dx >= 58) {
      onSetMobileMenuOpen(true);
    } else if (mobileMenuOpen && dx <= -58) {
      onSetMobileMenuOpen(false);
    }
  };

  // Reload proactive agent config when user scope changes
  useEffect(() => {
    const loaded = loadProactiveAgentConfig(personalizationScopeId);
    setProactiveAgentConfig(loaded);
  }, [personalizationScopeId]);

  const updateProactiveAgentConfig = (
    patch:
      | Partial<ProactiveAgentConfig>
      | ((prev: ProactiveAgentConfig) => ProactiveAgentConfig)
  ) => {
    setProactiveAgentConfig((prev) => {
      const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      saveProactiveAgentConfig(personalizationScopeId, next);
      return next;
    });
  };

  const getOrCreateProactiveAgentChat = (): ChatSession => {
    const savedId = proactiveAgentConfigRef.current.agentChatId;
    const existingById = savedId ? proactiveChatsRef.current.find((c) => c.id === savedId) : null;
    if (existingById) return existingById;

    const agentTitle = lang === 'tr' ? 'Ajan Gelen Kutusu' : 'Agent Inbox Watch';
    const existingByTitle = proactiveChatsRef.current.find(
      (c) => c.title === 'Agent Inbox Watch' || c.title === 'Ajan Gelen Kutusu'
    );
    if (existingByTitle) {
      updateProactiveAgentConfig({ agentChatId: existingByTitle.id });
      return existingByTitle;
    }

    const created = onCreateChat(depth);
    updateProactiveAgentConfig({ agentChatId: created.id });
    return { ...created, title: agentTitle };
  };

  const postProactiveAgentMessage = async (content: string): Promise<string> => {
    const targetChat = getOrCreateProactiveAgentChat();
    const agentTitle = lang === 'tr' ? 'Ajan Gelen Kutusu' : 'Agent Inbox Watch';
    const assistantMsg: ChatMessage = {
      id: `agent-proactive-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'assistant',
      content,
      createdAt: Date.now(),
    };
    const currentExisting = proactiveChatsRef.current.find((c) => c.id === targetChat.id);
    const nextMessages = [...(currentExisting?.messages || targetChat.messages || []), assistantMsg];
    await onUpdateChatMessages(targetChat.id, nextMessages, agentTitle);
    return targetChat.id;
  };

  const fireProactiveAlertNotification = async (params: {
    severity: 'warning' | 'critical' | 'error' | 'info';
    title: string;
    body: string;
    chatId?: string | null;
    needsReconnect?: boolean;
  }) => {
    setProactiveAlertBanner(params);

    if (
      proactiveAgentConfigRef.current.notifyOnIssues &&
      proactiveAgentConfigRef.current.browserNotifications
    ) {
      await sendProactiveBrowserNotification({
        title: params.title,
        body: params.body,
        onClick: () => {
          if (params.chatId) {
            onSelectChat(params.chatId);
          } else {
            setProactiveAgentOpen(true);
          }
        },
      });
    }
  };

  const runProactiveInboxCheck = async (options?: { manual?: boolean }) => {
    const isManual = Boolean(options?.manual);
    if (proactiveCheckingRef.current) return;

    const currentConfig = proactiveAgentConfigRef.current;
    const hasWorkspace = Boolean(getWorkspaceAccessToken());
    const hasGitHub = isGitHubConnected();

    if (!hasWorkspace) setWorkspaceConnected(false);

    const watchGmail = currentConfig.sources.gmail && hasWorkspace;
    const watchCalendar = currentConfig.sources.calendar && hasWorkspace;
    const watchTasks = currentConfig.sources.tasks && hasWorkspace;
    const watchGitHub = currentConfig.sources.github && hasGitHub;

    if (!watchGmail && !watchCalendar && !watchTasks && !watchGitHub) {
      if (isManual || currentConfig.enabled) {
        const title =
          lang === 'tr'
            ? 'Ajan Modu: Bağlı kaynak gerekli'
            : 'Agent Mode: Connect a source';
        const body =
          lang === 'tr'
            ? 'Gmail, Takvim, Görevler veya GitHub kaynaklarından en az birini bağlayıp etkinleştir.'
            : 'Connect and enable at least one source (Gmail, Calendar, Tasks, or GitHub) so Agent Mode can monitor it.';
        const errLog: ProactiveAgentLogEntry = {
          id: `log-${Date.now()}`,
          createdAt: Date.now(),
          status: 'error',
          title,
          summary: body,
          scannedCount: 0,
          newCount: 0,
          flaggedEmails: [],
        };
        updateProactiveAgentConfig((prev) => ({
          ...prev,
          lastCheckedAt: Date.now(),
          lastStatus: 'error',
          unreadAlertCount: prev.unreadAlertCount + 1,
          logs: [errLog, ...prev.logs].slice(0, 20),
        }));
        if (currentConfig.notifyOnIssues || isManual) {
          await fireProactiveAlertNotification({
            severity: 'error',
            title,
            body,
            needsReconnect: true,
          });
        }
      }
      return;
    }

    proactiveCheckingRef.current = true;
    setProactiveCheckingNow(true);

    try {
      const [gmailRes, calRes, tasksRes, ghRes] = await Promise.allSettled([
        watchGmail ? listGmailMessages({ query: 'in:inbox', maxResults: 12 }) : Promise.resolve([]),
        watchCalendar ? listCalendarEvents(10) : Promise.resolve([]),
        watchTasks ? listGoogleTasks(15) : Promise.resolve([]),
        watchGitHub ? listGitHubRepos({ perPage: 10 }) : Promise.resolve([]),
      ]);

      // Check if Google Workspace auth expired across any workspace call
      for (const r of [gmailRes, calRes, tasksRes]) {
        if (
          r.status === 'rejected' &&
          ((r.reason as any)?.code === 'GMAIL_TOKEN_EXPIRED' ||
            (r.reason as any)?.code === 'GMAIL_AUTH_REQUIRED')
        ) {
          throw r.reason;
        }
      }

      const messages = gmailRes.status === 'fulfilled' ? gmailRes.value : [];
      const calendarEvents = calRes.status === 'fulfilled' ? calRes.value : [];
      const tasks = tasksRes.status === 'fulfilled' ? tasksRes.value : [];
      const githubRepos = ghRes.status === 'fulfilled' ? ghRes.value : [];

      const seenSet = new Set(proactiveAgentConfigRef.current.seenEmailIds);
      const unseenMessages = messages.filter((m) => !seenSet.has(m.id));
      const emailsToAnalyze = isManual
        ? unseenMessages.length > 0
          ? unseenMessages.slice(0, 10)
          : messages.filter((m) => m.unread).slice(0, 8).length > 0
            ? messages.filter((m) => m.unread).slice(0, 8)
            : messages.slice(0, 6)
        : unseenMessages.slice(0, 10);

      // Compute fingerprint for non-email items so background polling only alerts on fresh issues or manual check
      const calKeys = calendarEvents.map((ev) => `cal:${ev.id}:${ev.start}`);
      const taskKeys = tasks
        .filter((t) => t.status !== 'completed')
        .map((t) => `task:${t.id}:${t.due}`);
      const ghKeys = githubRepos
        .filter((r) => r.openIssuesCount > 0)
        .map((r) => `gh:${r.fullName}:${r.openIssuesCount}`);

      const unseenOtherCount =
        calKeys.filter((k) => !seenSet.has(k)).length +
        taskKeys.filter((k) => !seenSet.has(k)).length +
        ghKeys.filter((k) => !seenSet.has(k)).length;

      // Nothing new across any source during background poll — mark healthy quietly
      if (!isManual && emailsToAnalyze.length === 0 && unseenOtherCount === 0) {
        updateProactiveAgentConfig((prev) => ({
          ...prev,
          lastCheckedAt: Date.now(),
          lastStatus: prev.lastStatus === 'error' ? 'ok' : prev.lastStatus || 'ok',
        }));
        return;
      }

      const watchKeywords = proactiveAgentConfigRef.current.watchKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);

      const authToken = user ? await user.getIdToken().catch(() => '') : '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch(apiUrl('/api/agent/inbox-watch'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          lang,
          isManualCheck: isManual,
          userName: user?.displayName || undefined,
          watchKeywords,
          personalMemories: activeMemoryTextsRef.current.slice(0, 6),
          emails: emailsToAnalyze.map((m) => ({
            id: m.id,
            from: m.from,
            subject: m.subject,
            snippet: m.snippet || m.body.slice(0, 320),
            date: m.date,
            unread: m.unread,
          })),
          calendarEvents: calendarEvents.slice(0, 10).map((ev) => ({
            id: ev.id,
            summary: ev.summary,
            start: ev.start,
            end: ev.end,
            location: ev.location,
          })),
          tasks: tasks
            .filter((t) => t.status !== 'completed')
            .slice(0, 12)
            .map((t) => ({
              id: t.id,
              title: t.title,
              due: t.due,
              status: t.status,
              notes: t.notes,
            })),
          githubRepos: githubRepos.slice(0, 8).map((r) => ({
            fullName: r.fullName,
            openIssuesCount: r.openIssuesCount,
            updatedAt: r.updatedAt,
            language: r.language,
            description: r.description,
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.analysis) {
        throw new Error(
          data?.error ||
            (lang === 'tr' ? 'Çalışma alanı analizi başarısız oldu.' : 'Workspace scan failed.')
        );
      }

      const analysis = data.analysis as {
        hasProblem: boolean;
        severity: 'ok' | 'info' | 'warning' | 'critical';
        shouldTextFirst: boolean;
        proactiveMessage: string;
        notificationTitle: string;
        notificationBody: string;
        flaggedEmails: ProactiveFlaggedEmail[];
      };

      const mergedSeenIds = Array.from(
        new Set([
          ...proactiveAgentConfigRef.current.seenEmailIds,
          ...messages.map((m) => m.id),
          ...calKeys,
          ...taskKeys,
          ...ghKeys,
        ])
      ).slice(-180);

      let targetChatId: string | null = proactiveAgentConfigRef.current.agentChatId;

      if (
        analysis.proactiveMessage &&
        (isManual ||
          (proactiveAgentConfigRef.current.textFirstEnabled && analysis.shouldTextFirst))
      ) {
        targetChatId = await postProactiveAgentMessage(analysis.proactiveMessage);
      }

      const totalScanned =
        messages.length + calendarEvents.length + tasks.length + githubRepos.length;

      const scannedLabels: string[] = [];
      if (watchGmail) scannedLabels.push('Gmail');
      if (watchCalendar) scannedLabels.push(lang === 'tr' ? 'Takvim' : 'Calendar');
      if (watchTasks) scannedLabels.push(lang === 'tr' ? 'Görevler' : 'Tasks');
      if (watchGitHub) scannedLabels.push('GitHub');

      const logTitle = analysis.hasProblem
        ? analysis.notificationTitle ||
          (lang === 'tr' ? 'Çalışma alanında sorun tespit edildi' : 'Issue spotted by Agent')
        : totalScanned > 0
          ? lang === 'tr'
            ? `${scannedLabels.join(' · ')} tarandı`
            : `Scanned ${scannedLabels.join(' · ')}`
          : lang === 'tr'
            ? 'Her şey yolunda'
            : 'Workspace all clear';

      const logSummary = analysis.hasProblem
        ? analysis.notificationBody ||
          analysis.flaggedEmails[0]?.reason ||
          (lang === 'tr' ? 'Dikkat gerektiren madde bulundu.' : 'Action needed on flagged item.')
        : analysis.flaggedEmails.length > 0
          ? lang === 'tr'
            ? `${analysis.flaggedEmails.length} öne çıkan gelişme sohbetine özetlendi.`
            : `Summarized ${analysis.flaggedEmails.length} notable item(s) in Agent chat.`
          : lang === 'tr'
            ? 'Acil bir sorun tespit edilmedi.'
            : 'No urgent problems detected.';

      const newLog: ProactiveAgentLogEntry = {
        id: `log-${Date.now()}`,
        createdAt: Date.now(),
        status: analysis.severity,
        title: logTitle,
        summary: logSummary,
        scannedCount: totalScanned,
        newCount: unseenMessages.length + unseenOtherCount,
        flaggedEmails: analysis.flaggedEmails || [],
        chatId: targetChatId,
      };

      const shouldBumpBadge = analysis.hasProblem || (!isManual && analysis.shouldTextFirst);

      updateProactiveAgentConfig((prev) => ({
        ...prev,
        agentChatId: targetChatId || prev.agentChatId,
        seenEmailIds: mergedSeenIds,
        lastCheckedAt: Date.now(),
        lastStatus: analysis.severity,
        unreadAlertCount: shouldBumpBadge ? prev.unreadAlertCount + 1 : prev.unreadAlertCount,
        logs: [newLog, ...prev.logs].slice(0, 20),
      }));

      if (analysis.hasProblem && proactiveAgentConfigRef.current.notifyOnIssues) {
        await fireProactiveAlertNotification({
          severity: analysis.severity === 'critical' ? 'critical' : 'warning',
          title:
            analysis.notificationTitle ||
            (lang === 'tr' ? 'Longclaw Ajan Uyarısı' : 'Longclaw Agent Alert'),
          body: analysis.notificationBody || logSummary,
          chatId: targetChatId,
        });
      } else if (!isManual && analysis.shouldTextFirst && proactiveAgentConfigRef.current.textFirstEnabled) {
        setProactiveAlertBanner({
          severity: 'info',
          title:
            lang === 'tr'
              ? 'Longclaw sana ilk mesajı attı'
              : 'Longclaw messaged you first',
          body: logSummary,
          chatId: targetChatId,
        });
      }
    } catch (err: any) {
      const isAuthErr =
        err?.code === 'GMAIL_TOKEN_EXPIRED' || err?.code === 'GMAIL_AUTH_REQUIRED';
      if (isAuthErr) {
        setWorkspaceConnected(false);
      }
      const errTitle = isAuthErr
        ? lang === 'tr'
          ? 'Ajan Modu: Workspace oturumu sona erdi'
          : 'Agent Mode: Workspace session expired'
        : lang === 'tr'
          ? 'Ajan Modu taramasında hata oluştu'
          : 'Agent Mode scan failed';
      const errBody = isAuthErr
        ? lang === 'tr'
          ? 'Gmail, Takvim ve Görevler izlemesi için Google Workspace bağlantısını yenile.'
          : 'Reconnect Google Workspace to keep background monitoring running.'
        : String(err?.message || (lang === 'tr' ? 'Bağlantı hatası.' : 'Connection error.')).slice(0, 180);

      const errLog: ProactiveAgentLogEntry = {
        id: `log-${Date.now()}`,
        createdAt: Date.now(),
        status: 'error',
        title: errTitle,
        summary: errBody,
        scannedCount: 0,
        newCount: 0,
        flaggedEmails: [],
      };

      updateProactiveAgentConfig((prev) => ({
        ...prev,
        lastCheckedAt: Date.now(),
        lastStatus: 'error',
        unreadAlertCount: prev.unreadAlertCount + 1,
        logs: [errLog, ...prev.logs].slice(0, 20),
      }));

      if (proactiveAgentConfigRef.current.notifyOnIssues || isManual) {
        await fireProactiveAlertNotification({
          severity: 'error',
          title: errTitle,
          body: errBody,
          needsReconnect: isAuthErr,
        });
      }
    } finally {
      proactiveCheckingRef.current = false;
      setProactiveCheckingNow(false);
    }
  };

  const handleConnectGmailForProactiveAgent = async () => {
    if (proactiveConnectingGmail) return;
    setProactiveConnectingGmail(true);
    try {
      const result = await connectWorkspace();
      setWorkspaceConnected(true);
      setWorkspaceEmail(result.emailAddress);
      setProactiveAlertBanner(null);
      setWorkspaceToast(
        lang === 'tr'
          ? `Google Workspace bağlandı (${result.emailAddress})`
          : `Google Workspace connected (${result.emailAddress})`
      );
      setTimeout(() => setWorkspaceToast(null), 3200);
      void runProactiveInboxCheck({ manual: true });
    } catch {
      openConnectors('gmail');
    } finally {
      setProactiveConnectingGmail(false);
    }
  };

  // Background watcher timer for Proactive Agent Mode (Gmail, Calendar, Tasks, GitHub)
  useEffect(() => {
    if (!proactiveAgentConfig.enabled || (!workspaceConnected && !githubConnected)) return;
    const intervalMs = Math.max(2, proactiveAgentConfig.intervalMinutes) * 60_000;
    const initialTimer = window.setTimeout(() => {
      void runProactiveInboxCheck({ manual: false });
    }, 2500);
    const intervalId = window.setInterval(() => {
      void runProactiveInboxCheck({ manual: false });
    }, intervalMs);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [proactiveAgentConfig.enabled, proactiveAgentConfig.intervalMinutes, workspaceConnected, githubConnected]);

  // Image Generation, Image & PDF Document Attachment state
  const [imageMode, setImageMode] = useState(false);
  const [imageAspectRatio, setImageAspectRatio] = useState<GeneratedImageData['aspectRatio']>('1:1');
  const [generatingImage, setGeneratingImage] = useState(false);
  const [attachedImages, setAttachedImages] = useState<AttachedImage[]>([]);
  const [attachedDocs, setAttachedDocs] = useState<
    Array<{ id: string; name: string; mimeType: 'application/pdf'; dataUrl: string; sizeBytes: number }>
  >([]);
  const sessionDocsByMsgIdRef = useRef<
    Map<string, Array<{ name: string; mimeType: 'application/pdf'; dataUrl: string }>>
  >(new Map());
  const [memorySuggestion, setMemorySuggestion] = useState<{
    id: string;
    text: string;
    category: UserMemoryCategory;
  } | null>(null);
  const [undoingAutoMemory, setUndoingAutoMemory] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [lightboxImageSrc, setLightboxImageSrc] = useState<string | null>(null);

  useEffect(() => {
    setMemorySuggestion(null);
  }, [currentChatId]);

  useEffect(() => {
    if (!memorySuggestion) return;
    const timer = window.setTimeout(() => {
      setMemorySuggestion(null);
    }, 7500);
    return () => window.clearTimeout(timer);
  }, [memorySuggestion]);

  // Settings & Slash Commands state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const [hasSeenRelease14, setHasSeenRelease14] = useState<boolean>(() => {
    try {
      return localStorage.getItem(RELEASE_NOTES_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const openReleaseNotes = () => {
    setReleaseNotesOpen(true);
    setHasSeenRelease14(true);
    try {
      localStorage.setItem(RELEASE_NOTES_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('profile');
  const [sidebarAvatarFailed, setSidebarAvatarFailed] = useState(false);
  const [customCommands, setCustomCommands] = useState<CustomSlashCommand[]>([]);
  const [slashMenuDismissed, setSlashMenuDismissed] = useState(false);
  const [slashSelectedIndex, setSlashSelectedIndex] = useState(0);

  // Inline safety & message editing states
  const [armedDeleteChatId, setArmedDeleteChatId] = useState<string | null>(null);
  const deleteArmTimerRef = useRef<number | null>(null);
  const [editingUserMsgId, setEditingUserMsgId] = useState<string | null>(null);
  const [editingUserMsgDraft, setEditingUserMsgDraft] = useState('');

  // Input & streaming
  const [inputMessage, setInputMessage] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingChatId, setStreamingChatId] = useState<string | null>(null);
  const [streamingThoughts, setStreamingThoughts] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [streamingSearches, setStreamingSearches] = useState<string[]>([]);
  const [streamingSources, setStreamingSources] = useState<{ url: string; title: string }[]>([]);
  const [streamingIntel, setStreamingIntel] = useState<ChatIntelligenceReceipt | null>(null);
  const [isVoiceChatOpen, setIsVoiceChatOpen] = useState(false);
  const [botMode, setBotMode] = useState(false);
  const [botStatusLabel, setBotStatusLabel] = useState<string | null>(null);
  const [streamingBotTurns, setStreamingBotTurns] = useState<BotDiscussionTurn[]>([]);
  const [streamingBotActions, setStreamingBotActions] = useState<BotActionReceipt[]>([]);
  const [deepResearchMode, setDeepResearchMode] = useState(false);
  const [streamingDeepResearch, setStreamingDeepResearch] = useState<LiveDeepResearchState | null>(null);
  const [agentMode, setAgentMode] = useState(false);
  const [agentAutoRun, setAgentAutoRun] = useState(true);
  const [streamingAgent, setStreamingAgent] = useState<LiveAgentMissionState | null>(null);
  const streamingAgentRef = useRef<LiveAgentMissionState | null>(null);
  useEffect(() => {
    streamingAgentRef.current = streamingAgent;
  }, [streamingAgent]);
  const [pendingAgentExecution, setPendingAgentExecution] = useState<{
    chatId: string;
    chatTitle: string;
    goal: string;
    updatedWithUser: ChatMessage[];
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
  } | null>(null);
  const [inspectedAgent, setInspectedAgent] = useState<{
    run: AgentRunSummary;
    content?: string;
  } | null>(null);
  const hiddenOsFilesRef = useRef<
    Array<{ path: string; content: string; updatedAt: number; kind: 'note' | 'code' | 'data' }>
  >([]);
  const hiddenOsHistoryRef = useRef<Array<{ task: string; summary: string }>>([]);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [readAloudState, setReadAloudState] = useState<ReadAloudState>(() =>
    readAloudController.getState()
  );

  useEffect(() => {
    const unsub = readAloudController.subscribe(setReadAloudState);
    return () => {
      unsub();
      readAloudController.stop();
    };
  }, []);

  useEffect(() => {
    readAloudController.stop();
  }, [currentChatId]);

  useEffect(() => {
    if (isVoiceChatOpen) {
      readAloudController.stop();
    }
  }, [isVoiceChatOpen]);

  // Execute Android launcher shortcut (?action=new|voice|ultracode) or Share Target payload
  useEffect(() => {
    if (!androidLaunchIntent) return;
    if (androidLaunchIntent.action === 'voice') {
      setIsVoiceChatOpen(true);
    } else if (androidLaunchIntent.action === 'ultracode') {
      const targetUltraCode: ChatModelId = isGuest
        ? 'longclaw-ultracode-1'
        : 'longclaw-ultracode-1.1';
      setSelectedModel(targetUltraCode);
      try {
        localStorage.setItem(
          isGuest ? 'lc_guest_selected_model' : 'lc_selected_model',
          targetUltraCode
        );
      } catch {}
      onNewChat();
      showWorkspaceToast(
        isGuest
          ? lang === 'tr'
            ? 'UltraCode 1 (1.0) kısayolu açıldı.'
            : 'Launched UltraCode 1 (1.0) shortcut.'
          : lang === 'tr'
            ? 'UltraCode 1.1 kısayolu açıldı.'
            : 'Launched UltraCode 1.1 shortcut.'
      );
    } else if (androidLaunchIntent.action === 'new') {
      onNewChat();
    }

    if (androidLaunchIntent.sharedPrompt) {
      setInputMessage(androidLaunchIntent.sharedPrompt);
      showWorkspaceToast(
        lang === 'tr'
          ? 'Android’den paylaşılan içerik sohbete aktarıldı.'
          : 'Shared content from Android loaded into composer.'
      );
    }

    onConsumeAndroidIntent?.();
  }, [androidLaunchIntent]);
  const voiceErrorTimerRef = useRef<number | null>(null);
  const chatsRef = useRef(chats);
  const currentChatIdRef = useRef(currentChatId);
  useEffect(() => {
    chatsRef.current = chats;
  }, [chats]);
  useEffect(() => {
    currentChatIdRef.current = currentChatId;
  }, [currentChatId]);

  const showVoiceError = (msg: string) => {
    setVoiceError(msg);
    if (voiceErrorTimerRef.current !== null) {
      window.clearTimeout(voiceErrorTimerRef.current);
    }
    voiceErrorTimerRef.current = window.setTimeout(() => {
      setVoiceError((curr) => (curr === msg ? null : curr));
      voiceErrorTimerRef.current = null;
    }, 6000);
  };

  useEffect(() => {
    return () => {
      if (voiceErrorTimerRef.current !== null) {
        window.clearTimeout(voiceErrorTimerRef.current);
      }
    };
  }, []);

  const voice = useVoiceInput({
    lang,
    onTranscript: (spokenText) => {
      setVoiceError(null);
      setSlashMenuDismissed(false);
      setInputMessage((prev) => {
        const trimmedPrev = prev.trimEnd();
        return trimmedPrev ? `${trimmedPrev} ${spokenText}` : spokenText;
      });
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
        const end = el.value.length;
        el.setSelectionRange(end, end);
      });
    },
    onError: showVoiceError,
  });

  const formatVoiceDuration = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // Derived slash command autocomplete list
  const slashQuery =
    !slashMenuDismissed && inputMessage.startsWith('/') && !/\s/.test(inputMessage)
      ? inputMessage.slice(1)
      : null;
  const allSlashCommands = getAllSlashCommands(customCommands, lang).filter(
    (cmd) => !cmd.ultraCodeOnly || isUltraCodeSelected
  );
  const filteredSlashCommands =
    slashQuery !== null ? filterSlashCommands(allSlashCommands, slashQuery) : [];
  const slashMenuOpen = slashQuery !== null && filteredSlashCommands.length > 0;

  const enabledGoogleConnectorCount = workspaceConnected
    ? (['gmail', 'calendar', 'drive', 'docs', 'sheets', 'slides', 'contacts', 'tasks'] as const).filter(
        (id) => connectorToggles[id]
      ).length
    : 0;
  const enabledConnectorCount =
    enabledGoogleConnectorCount +
    (githubConnected && connectorToggles.github ? 1 : 0) +
    (notionConnected && connectorToggles.notion ? 1 : 0) +
    (linearConnected && connectorToggles.linear ? 1 : 0);
  const anyConnectorConnected =
    workspaceConnected || githubConnected || notionConnected || linearConnected;

  const activeScheduledCount = scheduledTasks.filter((t) => t.status === 'active').length;

  const openConnectors = (tab: ConnectorId = 'gmail') => {
    setInitialConnector(tab);
    setConnectorsOpen(true);
  };

  const openScheduledChats = (prefillDraft = '') => {
    setScheduledDraftPrompt(prefillDraft);
    setScheduledModalOpen(true);
  };

  const handleToggleConnector = (id: ConnectorId, enabled: boolean) => {
    setConnectorToggles((prev) => ({ ...prev, [id]: enabled }));
  };

  // Subscribe to user's scheduled tasks in Firestore (or localStorage for guests)
  useEffect(() => {
    if (!user?.uid) {
      setScheduledTasks(loadGuestScheduledTasks());
      return;
    }
    const unsub = subscribeToUserScheduledTasks(
      user.uid,
      (list) => setScheduledTasks(list),
      () => {}
    );
    return () => unsub();
  }, [user?.uid]);

  // Subscribe to user's chat folders in Firestore (or localStorage for guests)
  useEffect(() => {
    if (!user?.uid) {
      setFolders(loadGuestFolders());
      return;
    }
    const unsub = subscribeToUserFolders(
      user.uid,
      (list) => setFolders(list),
      () => {}
    );
    return () => unsub();
  }, [user?.uid]);

  // Subscribe to user's saved prompt library in Firestore (or localStorage for guests)
  useEffect(() => {
    if (!user?.uid) {
      setSavedPrompts(loadGuestPrompts());
      return;
    }
    const unsub = subscribeToUserPrompts(
      user.uid,
      (list) => setSavedPrompts(list),
      () => {}
    );
    return () => unsub();
  }, [user?.uid]);

  // Sync Personal Memory & Custom Personas (Firestore when signed in, localStorage for guests)
  useEffect(() => {
    setActivePersonaId(loadActivePersonaId(personalizationScopeId));
    setPersonalMemoryEnabled(loadPersonalMemoryEnabled(personalizationScopeId));
    if (!user?.uid) {
      setUserMemories(loadGuestMemories());
      setCustomPersonas(loadGuestPersonas());
      return;
    }
    const unsubMemories = subscribeToUserMemories(
      user.uid,
      (list) => setUserMemories(list),
      () => {}
    );
    const unsubPersonas = subscribeToUserPersonas(
      user.uid,
      (list) => setCustomPersonas(list),
      () => {}
    );
    return () => {
      unsubMemories();
      unsubPersonas();
    };
  }, [user?.uid, personalizationScopeId]);

  // Fall back cleanly to Longclaw Classic if a previously active custom persona was deleted
  useEffect(() => {
    if (
      activePersonaId !== DEFAULT_PERSONA_ID &&
      !BUILTIN_PERSONAS.some((p) => p.id === activePersonaId) &&
      customPersonas.length > 0 &&
      !customPersonas.some((p) => p.id === activePersonaId)
    ) {
      setActivePersonaId(DEFAULT_PERSONA_ID);
      saveActivePersonaId(personalizationScopeId, DEFAULT_PERSONA_ID);
    }
  }, [activePersonaId, customPersonas, personalizationScopeId]);

  const openPersonalization = (
    tab: 'memory' | 'personas' = 'memory',
    memoryDraft: string | null = null
  ) => {
    setPersonaSwitcherOpen(false);
    setPersonalizationTab(tab);
    setPersonalizationMemoryDraft(memoryDraft);
    setPersonalizationOpen(true);
  };

  const handleSelectPersona = (personaId: string) => {
    setActivePersonaId(personaId);
    saveActivePersonaId(personalizationScopeId, personaId);
    const nextResolved = resolveActivePersona(personaId, customPersonas, lang);
    const nextLabel =
      nextResolved?.name || (lang === 'tr' ? 'Longclaw Klasik' : 'Longclaw Classic');
    showWorkspaceToast(
      lang === 'tr' ? `Aktif kişilik: ${nextLabel}` : `Active persona: ${nextLabel}`
    );
  };

  const handleTogglePersonalMemoryEnabled = (enabled: boolean) => {
    setPersonalMemoryEnabled(enabled);
    savePersonalMemoryEnabled(personalizationScopeId, enabled);
  };

  const handleSaveUserMemory = async (
    memory: {
      id: string;
      text: string;
      category: UserMemoryCategory;
      pinned: boolean;
      enabled: boolean;
    },
    isNew: boolean
  ) => {
    if (user?.uid) {
      await saveUserMemory(user.uid, memory, isNew);
    } else {
      const now = Date.now();
      const fullMemory: UserMemory = {
        ...memory,
        userId: 'guest',
        createdAt: now,
        updatedAt: now,
      };
      setUserMemories((prev) => {
        const next = isNew
          ? [fullMemory, ...prev]
          : prev.map((m) => (m.id === fullMemory.id ? { ...m, ...fullMemory } : m));
        next.sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return 0;
        });
        saveGuestMemories(next);
        return next;
      });
    }
    showWorkspaceToast(
      isNew
        ? lang === 'tr'
          ? 'Kişisel hafızaya kaydedildi.'
          : 'Saved to personal memory.'
        : lang === 'tr'
          ? 'Hafıza güncellendi.'
          : 'Memory updated.'
    );
  };

  const handleDeleteUserMemory = async (memoryId: string) => {
    if (user?.uid) {
      await deleteUserMemory(user.uid, memoryId);
    } else {
      setUserMemories((prev) => {
        const next = prev.filter((m) => m.id !== memoryId);
        saveGuestMemories(next);
        return next;
      });
    }
    showWorkspaceToast(lang === 'tr' ? 'Hafıza silindi.' : 'Memory removed.');
  };

  const handleSaveUserPersona = async (
    persona: {
      id: string;
      name: string;
      tagline: string;
      instructions: string;
      tone: PersonaTone;
      icon: PersonaIcon;
    },
    isNew: boolean
  ) => {
    if (user?.uid) {
      await saveUserPersona(user.uid, persona, isNew);
    } else {
      const now = Date.now();
      const fullPersona: CustomPersona = {
        ...persona,
        userId: 'guest',
        createdAt: now,
        updatedAt: now,
      };
      setCustomPersonas((prev) => {
        const next = isNew
          ? [fullPersona, ...prev]
          : prev.map((p) => (p.id === fullPersona.id ? { ...p, ...fullPersona } : p));
        next.sort((a, b) => a.name.localeCompare(b.name));
        saveGuestPersonas(next);
        return next;
      });
    }
    showWorkspaceToast(
      isNew
        ? lang === 'tr'
          ? `“${persona.name}” kişiliği oluşturuldu.`
          : `Persona “${persona.name}” created.`
        : lang === 'tr'
          ? 'Kişilik güncellendi.'
          : 'Persona updated.'
    );
  };

  const handleDeleteUserPersona = async (personaId: string) => {
    if (user?.uid) {
      await deleteUserPersona(user.uid, personaId);
    } else {
      setCustomPersonas((prev) => {
        const next = prev.filter((p) => p.id !== personaId);
        saveGuestPersonas(next);
        return next;
      });
    }
    if (activePersonaId === personaId) {
      setActivePersonaId(DEFAULT_PERSONA_ID);
      saveActivePersonaId(personalizationScopeId, DEFAULT_PERSONA_ID);
    }
    showWorkspaceToast(lang === 'tr' ? 'Kişilik silindi.' : 'Persona deleted.');
  };

  const handleQuickRememberFact = async (rawFact: string) => {
    const cleanText = rawFact.trim().replace(/\s+/g, ' ').slice(0, 300);
    if (!cleanText || savingQuickMemory) return;
    setSavingQuickMemory(true);
    try {
      const id = `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await handleSaveUserMemory(
        {
          id,
          text: cleanText,
          category: 'preference',
          pinned: false,
          enabled: true,
        },
        true
      );
      if (!personalMemoryEnabled) {
        handleTogglePersonalMemoryEnabled(true);
      }
      setQuickMemoryInput('');
    } catch {
      showWorkspaceToast(
        lang === 'tr' ? 'Hafıza kaydedilemedi.' : 'Could not save memory.'
      );
    } finally {
      setSavingQuickMemory(false);
    }
  };

  const handleUndoAutoLearnedMemory = async () => {
    if (!memorySuggestion || undoingAutoMemory) return;
    const targetId = memorySuggestion.id;
    setUndoingAutoMemory(true);
    try {
      if (user?.uid) {
        await deleteUserMemory(user.uid, targetId);
      } else {
        setUserMemories((prev) => {
          const next = prev.filter((m) => m.id !== targetId);
          saveGuestMemories(next);
          return next;
        });
      }
      setMemorySuggestion(null);
      showWorkspaceToast(
        lang === 'tr' ? 'Geri alındı — hafızadan kaldırıldı.' : 'Undone — removed from memory.'
      );
    } catch {
      showWorkspaceToast(
        lang === 'tr' ? 'Hafıza geri alınamadı.' : 'Could not undo memory.'
      );
    } finally {
      setUndoingAutoMemory(false);
    }
  };

  // Keep activeFolderFilter valid if a folder is removed
  useEffect(() => {
    if (
      activeFolderFilter !== 'all' &&
      !folders.some((f) => f.id === activeFolderFilter)
    ) {
      setActiveFolderFilter('all');
    }
  }, [folders, activeFolderFilter]);

  const handleCreateFolder = async (
    name: string,
    color: FolderColor
  ): Promise<ChatFolder | null> => {
    const cleanName = name.trim().slice(0, 48);
    if (!cleanName) return null;
    const newFolder: ChatFolder = {
      id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: user?.uid || 'guest',
      name: cleanName,
      color,
    };
    if (user?.uid) {
      await saveChatFolder(user.uid, { id: newFolder.id, name: cleanName, color }, true);
    } else {
      setFolders((prev) => {
        const next = [...prev, newFolder].sort((a, b) => a.name.localeCompare(b.name));
        saveGuestFolders(next);
        return next;
      });
    }
    showWorkspaceToast(
      lang === 'tr' ? `“${cleanName}” klasörü oluşturuldu.` : `Folder “${cleanName}” created.`
    );
    return newFolder;
  };

  const handleRenameFolder = async (folder: ChatFolder, nextName: string) => {
    const cleanName = nextName.trim().slice(0, 48);
    if (!cleanName || cleanName === folder.name) return;
    if (user?.uid) {
      await saveChatFolder(
        user.uid,
        {
          id: folder.id,
          name: cleanName,
          color: folder.color,
          instructions: folder.instructions,
          docs: folder.docs,
        },
        false
      );
    } else {
      setFolders((prev) => {
        const next = prev
          .map((f) => (f.id === folder.id ? { ...f, name: cleanName } : f))
          .sort((a, b) => a.name.localeCompare(b.name));
        saveGuestFolders(next);
        return next;
      });
    }
  };

  const handleSaveProjectWorkspace = async (
    folderId: string,
    patch: {
      name: string;
      color: FolderColor;
      instructions: string;
      docs: ProjectDoc[];
    }
  ) => {
    const cleanName = patch.name.trim().slice(0, 48);
    if (!cleanName) return;
    const cleanInstructions = patch.instructions.trim().slice(0, 2000);
    const cleanDocs = Array.isArray(patch.docs) ? patch.docs.slice(0, 8) : [];
    if (user?.uid) {
      await saveChatFolder(
        user.uid,
        {
          id: folderId,
          name: cleanName,
          color: patch.color,
          instructions: cleanInstructions,
          docs: cleanDocs,
        },
        false
      );
    } else {
      setFolders((prev) => {
        const next = prev
          .map((f) =>
            f.id === folderId
              ? {
                  ...f,
                  name: cleanName,
                  color: patch.color,
                  instructions: cleanInstructions || undefined,
                  docs: cleanDocs.length > 0 ? cleanDocs : undefined,
                }
              : f
          )
          .sort((a, b) => a.name.localeCompare(b.name));
        saveGuestFolders(next);
        return next;
      });
    }
    showWorkspaceToast(
      lang === 'tr'
        ? `“${cleanName}” proje çalışma alanı güncellendi.`
        : `Project workspace “${cleanName}” updated.`
    );
  };

  const handleDeleteFolder = async (folderId: string) => {
    if (user?.uid) {
      await deleteChatFolder(user.uid, folderId);
    } else {
      setFolders((prev) => {
        const next = prev.filter((f) => f.id !== folderId);
        saveGuestFolders(next);
        return next;
      });
    }
    if (activeFolderFilter === folderId) {
      setActiveFolderFilter('all');
    }
    onClearFolderFromChats?.(folderId);
    showWorkspaceToast(lang === 'tr' ? 'Klasör silindi.' : 'Folder deleted.');
  };

  const handleSavePrompt = async (
    prompt: {
      id: string;
      title: string;
      content: string;
      category: PromptCategory;
      tags: string[];
      favorite: boolean;
      usageCount: number;
    },
    isNew: boolean
  ) => {
    if (user?.uid) {
      await saveUserPrompt(user.uid, prompt, isNew);
    } else {
      const fullPrompt: SavedPrompt = {
        ...prompt,
        userId: 'guest',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setSavedPrompts((prev) => {
        const next = isNew
          ? [...prev, fullPrompt]
          : prev.map((p) => (p.id === fullPrompt.id ? { ...p, ...fullPrompt } : p));
        next.sort((a, b) => {
          if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
          if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
          return a.title.localeCompare(b.title);
        });
        saveGuestPrompts(next);
        return next;
      });
    }
    showWorkspaceToast(
      isNew
        ? lang === 'tr'
          ? 'İstem kütüphaneye kaydedildi.'
          : 'Prompt saved to library.'
        : lang === 'tr'
          ? 'İstem güncellendi.'
          : 'Prompt updated.'
    );
  };

  const handleDeletePrompt = async (promptId: string) => {
    if (user?.uid) {
      await deleteUserPrompt(user.uid, promptId);
    } else {
      setSavedPrompts((prev) => {
        const next = prev.filter((p) => p.id !== promptId);
        saveGuestPrompts(next);
        return next;
      });
    }
    showWorkspaceToast(lang === 'tr' ? 'İstem silindi.' : 'Prompt deleted.');
  };

  const bumpPromptUsage = (promptId?: string) => {
    if (!promptId) return;
    const existing = savedPrompts.find((p) => p.id === promptId);
    if (!existing) return;
    const nextCount = Math.min(100000, (existing.usageCount || 0) + 1);
    if (user?.uid) {
      void saveUserPrompt(
        user.uid,
        {
          id: existing.id,
          title: existing.title,
          content: existing.content,
          category: existing.category,
          tags: existing.tags || [],
          favorite: existing.favorite,
          usageCount: nextCount,
        },
        false
      ).catch(() => {});
    } else {
      setSavedPrompts((prev) => {
        const next = prev.map((p) =>
          p.id === promptId ? { ...p, usageCount: nextCount } : p
        );
        saveGuestPrompts(next);
        return next;
      });
    }
  };

  const handleUsePromptText = (text: string, promptId?: string, autoSend = false) => {
    const clean = text.trim();
    if (!clean) return;
    bumpPromptUsage(promptId);
    if (autoSend) {
      void handleSendMessage(clean);
      return;
    }
    setInputMessage((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${clean}` : clean));
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 176)}px`;
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  };

  const openPromptLibrary = (draftContent: string | null = null, draftTitle: string | null = null) => {
    setPromptDraftContent(draftContent);
    setPromptDraftTitle(draftTitle);
    setPromptLibraryOpen(true);
  };

  const handleSaveScheduledTask = async (
    task: Omit<ScheduledTask, 'userId' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    if (user?.uid) {
      await saveScheduledTask(user.uid, task, isNew);
    } else {
      const fullTask: ScheduledTask = {
        ...task,
        userId: 'guest',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setScheduledTasks((prev) => {
        const next = isNew
          ? [...prev, fullTask]
          : prev.map((t) => (t.id === fullTask.id ? { ...t, ...fullTask } : t));
        next.sort((a, b) => a.nextRunAt - b.nextRunAt);
        saveGuestScheduledTasks(next);
        return next;
      });
    }
    showWorkspaceToast(
      isNew
        ? lang === 'tr'
          ? 'Zamanlanmış sohbet eklendi.'
          : 'Scheduled chat created.'
        : lang === 'tr'
          ? 'Zamanlanmış sohbet güncellendi.'
          : 'Scheduled chat updated.'
    );
  };

  const handleDeleteScheduledTask = async (taskId: string) => {
    if (user?.uid) {
      await deleteScheduledTask(user.uid, taskId);
    } else {
      setScheduledTasks((prev) => {
        const next = prev.filter((t) => t.id !== taskId);
        saveGuestScheduledTasks(next);
        return next;
      });
    }
    showWorkspaceToast(
      lang === 'tr' ? 'Zamanlanmış sohbet silindi.' : 'Scheduled chat deleted.'
    );
  };

  const handleTogglePauseScheduledTask = async (task: ScheduledTask) => {
    const nextStatus = task.status === 'paused' ? 'active' : 'paused';
    const nextRunAt =
      nextStatus === 'active' && task.nextRunAt <= Date.now()
        ? computeNextScheduledRunMs(
            task.scheduleType === 'once' ? 'hourly' : task.scheduleType,
            Date.now()
          )
        : task.nextRunAt;
    await handleSaveScheduledTask(
      {
        id: task.id,
        title: task.title,
        prompt: task.prompt,
        scheduleType: task.scheduleType,
        model: task.model,
        depth: task.depth,
        status: nextStatus,
        nextRunAt,
        lastRunAt: task.lastRunAt ?? null,
        lastChatId: task.lastChatId || '',
        runCount: task.runCount,
      },
      false
    );
  };

  const executeScheduledTask = async (task: ScheduledTask) => {
    if (runningScheduledIdsRef.current.has(task.id)) return;
    runningScheduledIdsRef.current.add(task.id);
    setRunningScheduledIds(Array.from(runningScheduledIdsRef.current));

    const runStartedAt = Date.now();
    try {
      const safeDepth: ChatDepth =
        task.depth === 'vision' && !isUltraCodeModel(task.model) ? 'deep' : task.depth;
      const newChat = onCreateChat(safeDepth);
      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        content: task.prompt,
        createdAt: Date.now(),
      };
      const chatTitle = `${task.title}`.slice(0, 120);
      await onUpdateChatMessages(newChat.id, [userMsg], chatTitle);

      let githubContext: any[] = [];
      if (
        githubConnected &&
        connectorToggles.github &&
        shouldFetchGitHubContext(task.prompt)
      ) {
        try {
          const repos = await listGitHubRepos({ perPage: 15 });
          githubContext = repos.map((r) => ({
            fullName: r.fullName,
            private: r.private,
            language: r.language,
            stargazersCount: r.stargazersCount,
            openIssuesCount: r.openIssuesCount,
            description: r.description,
            htmlUrl: r.htmlUrl,
          }));
        } catch {}
      }

      const effectiveTaskModel: ChatModelId = isGuest
        ? clampModelForGuest(task.model)
        : isValidChatModel(task.model)
          ? task.model
          : DEFAULT_CHAT_MODEL;
      const taskAuthToken = user ? await user.getIdToken().catch(() => '') : '';
      const taskHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (taskAuthToken) {
        taskHeaders.Authorization = `Bearer ${taskAuthToken}`;
      }

      const res = await fetch(apiUrl('/api/chat'), {
        method: 'POST',
        headers: taskHeaders,
        body: JSON.stringify({
          messages: [{ role: 'user', content: task.prompt }],
          depth: safeDepth,
          mode: 'chat',
          model: effectiveTaskModel,
          autoSwitchModel: !isGuest && effectiveTaskModel === 'longclaw-auto',
          isGuest,
          lang,
          nowIso: new Date().toISOString(),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          workspaceContext: githubContext.length > 0 ? { github: githubContext } : {},
          modelMemories: modelMemoriesRef.current.map((m) => m.text),
          personalMemories: activeMemoryTextsRef.current,
          activePersona: activePersonaPayloadRef.current,
        }),
      });

      let fullText = '';
      let fullThoughts = '';
      const searches: string[] = [];
      const sources: { url: string; title: string }[] = [];
      let routedModelId: string = effectiveTaskModel;

      if (res.ok && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) continue;
            try {
              const ev = JSON.parse(line);
              if (ev.t === 'tx' && typeof ev.x === 'string') fullText += ev.x;
              else if (ev.t === 'th' && typeof ev.x === 'string') fullThoughts += ev.x;
              else if (ev.t === 'meta' && typeof ev.model === 'string') routedModelId = ev.model;
              else if (ev.t === 'sc' && typeof ev.q === 'string') searches.push(ev.q);
              else if (ev.t === 'sr' && Array.isArray(ev.s)) {
                for (const s of ev.s) {
                  if (s?.url) sources.push({ url: String(s.url), title: String(s.title || s.url) });
                }
              }
            } catch {}
          }
        }
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        content:
          fullText.trim() ||
          (lang === 'tr'
            ? '⚠️ Zamanlanmış sohbet şu anda yanıt üretemedi.'
            : '⚠️ Scheduled chat could not produce a reply right now.'),
        thoughts: fullThoughts || undefined,
        searches: searches.length > 0 ? searches : undefined,
        sources: sources.length > 0 ? sources : undefined,
        dur: Math.max(1, Math.round((Date.now() - runStartedAt) / 1000)),
        modelId: routedModelId,
        createdAt: Date.now(),
      };

      await onUpdateChatMessages(newChat.id, [userMsg, assistantMsg], chatTitle);

      const nextStatus = task.scheduleType === 'once' ? 'completed' : 'active';
      const nextRunAt =
        task.scheduleType === 'once'
          ? runStartedAt
          : computeNextScheduledRunMs(task.scheduleType, Date.now());

      const updatedPayload = {
        id: task.id,
        title: task.title,
        prompt: task.prompt,
        scheduleType: task.scheduleType,
        model: task.model,
        depth: safeDepth,
        status: nextStatus as 'active' | 'paused' | 'completed',
        nextRunAt,
        lastRunAt: Date.now(),
        lastChatId: newChat.id,
        runCount: (task.runCount || 0) + 1,
      };

      if (user?.uid) {
        await saveScheduledTask(user.uid, updatedPayload, false);
      } else {
        setScheduledTasks((prev) => {
          const next = prev.map((t) =>
            t.id === task.id ? { ...t, ...updatedPayload, updatedAt: Date.now() } : t
          );
          saveGuestScheduledTasks(next);
          return next;
        });
      }

      showWorkspaceToast(
        lang === 'tr'
          ? `Zamanlanmış sohbet çalıştı: ${task.title}`
          : `Scheduled chat completed: ${task.title}`
      );
    } catch {
      showWorkspaceToast(
        lang === 'tr'
          ? `Zamanlanmış sohbet çalıştırılamadı: ${task.title}`
          : `Scheduled chat failed: ${task.title}`
      );
    } finally {
      runningScheduledIdsRef.current.delete(task.id);
      setRunningScheduledIds(Array.from(runningScheduledIdsRef.current));
    }
  };

  // Automatic background scheduler tick (checks every 15s for due scheduled chats)
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const due = scheduledTasksRef.current.filter(
        (t) =>
          t.status === 'active' &&
          t.nextRunAt > 0 &&
          t.nextRunAt <= now &&
          !runningScheduledIdsRef.current.has(t.id)
      );
      if (due.length > 0) {
        void executeScheduledTask(due[0]);
      }
    };
    const interval = window.setInterval(tick, 15_000);
    return () => window.clearInterval(interval);
  }, [user?.uid, lang, githubConnected, connectorToggles.github]);

  const createMessageId = () =>
    `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const isSyntheticErrorContent = (content?: string): boolean =>
    Boolean(
      content &&
        /^(?:⚠️|\[?(?:Hata|Error)\]?:|I couldn['’]t respond right now:|Şu an yanıt veremedim:)/i.test(
          content.trim()
        )
    );

  const sanitizeSafeSourceUrl = (rawUrl: string): string | null => {
    try {
      const parsed = new URL(rawUrl.trim());
      return parsed.protocol === 'https:' || parsed.protocol === 'http:'
        ? parsed.toString()
        : null;
    } catch {
      return null;
    }
  };

  const formatSourceHost = (rawUrl: string): string => {
    try {
      return new URL(rawUrl).hostname.replace(/^www\./i, '');
    } catch {
      return '';
    }
  };

  const isImageGenerationPrompt = (prompt: string): boolean => {
    const trimmed = prompt.trim();
    if (!trimmed) return false;
    // Never hijack data/statistical/comparison tables (e.g., "sıklık tablosu çiz", "çetele tablosu yap", "frequency table")
    // unless the user clearly refers to an art painting ("yağlı boya tablo", "tuval", "sanat tablosu").
    const asksForArtPainting =
      /(yağlı\s*boya|suluboya|akrilik|tuval|sanat\s+tablo|duvar\s+tablo|röprodüksiyon|manzara\s+tablo|portre\s+tablo|soyut\s+tablo|\boil\s+painting\b|\bcanvas\s+painting\b)/i.test(
        trimmed
      );
    const asksForDataTable =
      !asksForArtPainting &&
      /((sıklık|frekans|çetele|dağılım|doğruluk|karşılaştırma|kıyaslama|çarpım|periyodik|veri|özet|bütçe|ders|çalışma|puan|not|istatistik|kümülatif|birikimli|göreli)\s+tablo|\btablo(?:su|sunu|ları|larını)?\s*(oluştur|yap|hazırla|çiz|çıkar|göster|ver|düzenle|kur)\b|\b(bir\s+)?tablo\s+(halinde|olarak|şeklinde)\b|\b(frequency|tally|truth|pivot|comparison|summary|data|markdown|multiplication|periodic|schedule|budget)\s+tables?\b|\b(make|create|build|draw|generate|show)\s+(me\s+)?(a\s+)?table\b)/i.test(
        trimmed
      );
    if (asksForDataTable) {
      return false;
    }
    // Skip if the user is clearly asking for source code, UI components, diagrams, or interactive inline widgets
    const asksForCodeOrApp =
      /\b(html|css|react|tsx|jsx|python|javascript|typescript|svg\s+kodu|kod\s+yaz|kodla|chart|diagram|flowchart|mermaid|component|button|dashboard|navbar|shader|three\.?js|webgl|api|sql|class|function|grafik|diyagram|bileşen|arayüz|web\s+sitesi|uygulama|takvim|calendar|satranç|satranc|chess|pomodoro|timer|sayaç|kronometre|hesap\s+makinesi|calculator|çizim\s+tahtası|whiteboard|sketchpad|2048|xox|tic-?tac-?toe|hafıza\s+oyunu|memory\s+game|flashcards?|çalışma\s+kart|renk\s+paleti|color\s+palette|birim\s+dönüştürücü|unit\s+converter|dünya\s+saat|world\s+clock|görev\s+listesi|todo|checklist)\b/i.test(
        trimmed
      );
    const explicitVisualNoun =
      /\b(image|picture|photo|photograph|artwork|illustration|painting|portrait|poster|wallpaper|avatar|thumbnail|banner)\b|(resim|resmi|resmini|görsel|görseli|görselini|fotoğraf|fotoğrafı|illüstrasyon|yağlı\s*boya\s*tablo|sanat\s+tablo|tuval\s+tablo|duvar\s*kağıdı)/i.test(
        trimmed
      );
    if (asksForCodeOrApp && !explicitVisualNoun) {
      return false;
    }
    // Never hijack "write code for an image gallery / upload" prompts
    if (
      /\b(html|css|react|tsx|jsx|python|javascript|typescript|code|kod\s+yaz|component|function|class|api|sql)\b/i.test(
        trimmed
      )
    ) {
      return false;
    }
    return /(resim\s*(çiz|oluştur|yap|üret|hazırla|tasarla)|resmi(ni)?\s*(çiz|oluştur|yap|üret|hazırla)|görsel(i|ini)?\s*(çiz|oluştur|yap|üret|hazırla|tasarla)|fotoğraf(ı|ını)?\s*(çiz|oluştur|yap|üret|hazırla)|illüstrasyon(u|unu)?\s*(çiz|oluştur|yap|üret)|çizim\s*(yap|oluştur|üret)|duvar\s*kağıdı\s*(yap|oluştur|üret|tasarla)|poster\s*(yap|oluştur|üret|tasarla)|.+\s+(çiz|resmet|görselleştir)\b|\b(draw|paint|sketch|illustrate)\s+(me\s+)?(a|an|the|[a-z]{2,})\b|\b(generate|create|make|render|produce|design)\s+(me\s+)?((a|an|some)\s+)?(image|picture|photo|photograph|artwork|illustration|painting|drawing|portrait|poster|wallpaper|logo|avatar|thumbnail|banner|scene)\b|^\s*(an?\s+)?(image|picture|photo|photograph|illustration|painting|drawing|wallpaper|poster)\s+of\b)/i.test(
      trimmed
    );
  };

  const isImageEditPrompt = (
    prompt: string,
    hasAttachedImages: boolean,
    hasRecentChatImage: boolean
  ): boolean => {
    const trimmed = prompt.trim();
    if (!trimmed) return false;
    if (
      /\b(html|css|react|tsx|jsx|python|javascript|typescript|kod\s+yaz|api|sql|function|class|component|web\s+sitesi|uygulama)\b/i.test(
        trimmed
      )
    ) {
      return false;
    }
    // Never hijack image-reading / OCR / Q&A questions into image editing
    if (
      /(ne\s+yazıyor|ne\s+var|bu\s+nedir|bunu\s+oku|metni\s+oku|açıkla|analiz\s+et|özetle|tanımla|soruyu\s+çöz|çöz\s+bunu|hesapla|türkçeye\s+çevir|ingilizceye\s+çevir|\b(what\s+is|what's\s+in|read\s+this|explain|describe|analyze|summarize|solve|transcribe|ocr|translate)\b)/i.test(
        trimmed
      )
    ) {
      return false;
    }

    const strongEditPattern =
      /(düzenle|editle|düzelt|rötuşla|rötuş\s+yap|iyileştir|netleştir|güzelleştir|renklendir|arka\s*planı?\s*(sil|kaldır|değiştir|yap|ekle|bulanıklaştır)|rengini\s*(değiştir|yap)|üzerine\s+.*\s*(ekle|yaz)|yerine\s+.*\s*(koy|ekle|yap)|(gözlük|şapka|yazı|metin|kişi|nesne|logo|filigran|leke|arka\s*plan|el|parmak|yüz|saç|göz|kıyafet|elbise|tişört|ceket|ışık|gölge)[a-zçğıöşü]*\s*(sil|kaldır|düzelt|değiştir|ekle|yap)|(bunu|şunu|onu|resmi|görseli|fotoğrafı|fotoyu)\s+.*(düzelt|düzenle|editle|değiştir|sil|kaldır|ekle|yap|dönüştür)|(anime|karikatür|çizgi\s*film|yağlı\s*boya|suluboya|siyah\s*beyaz|3d|pixel\s*art|sinematik|gerçekçi|realistik)\s*(yap|tarzına\s*çevir|haline\s*getir|dönüştür)|\b(edit|fix|retouch|recolor|upscale|restore|sharpen|photoshop)\b|\b(remove|erase|delete|replace|change|swap|blur)\s+(the\s+)?(background|text|object|person|hat|glasses|logo|watermark|hand|face|hair|color|clothes|sky|lighting|this|it)\b|\b(add|put)\s+.*\b(to|on|in)\s+(the\s+)?(image|photo|picture|this|it)\b|\b(turn|convert|transform)\s+(this|it|me|him|her)\s+into\b|\bmake\s+(this|it|the\s+(image|photo|picture|background|lighting|colors?))\s+)/i;

    if (hasAttachedImages) {
      return strongEditPattern.test(trimmed);
    }

    if (hasRecentChatImage) {
      if (strongEditPattern.test(trimmed)) return true;
      // Follow-up refinements right after a generated image (e.g. "daha gerçekçi olsun", "gece olsun", "mavi yap")
      return /(daha\s+(gerçekçi|net|parlak|karanlık|aydınlık|minimal|canlı|doğal|keskin|büyük|küçük|yakın|uzak|detaylı|modern|şık|sıcak|soğuk|renkli|sade)|olsun\b|\b(kaldır|sil|ekle|değiştir|düzelt|tekrar\s+yap|yeniden\s+yap)\b|(kırmızı|mavi|yeşil|sarı|siyah|beyaz|mor|turuncu|pembe|gri|altın|gece|gündüz|gün\s*batımı|yağmurlu|karlı)\s*(yap|olsun)|\b(make\s+it|more\s+(realistic|detailed|bright|dark|colorful|minimal|cinematic|sharp)|change\s+to|try\s+again|redo|tweak|adjust|refine)\b)/i.test(
        trimmed
      );
    }

    return false;
  };

  const prepareReferenceImageDataUrl = async (source: string): Promise<string | null> => {
    if (!source) return null;
    try {
      let loadableSrc = source;
      let objectUrlToRevoke: string | null = null;
      if (!source.startsWith('data:')) {
        const res = await fetch(source);
        if (!res.ok) return null;
        const blob = await res.blob();
        objectUrlToRevoke = URL.createObjectURL(blob);
        loadableSrc = objectUrlToRevoke;
      }

      try {
        return await new Promise<string | null>((resolve) => {
          const img = new Image();
          img.onload = () => {
            try {
              const maxSide = 512; // Recommended FLUX.2-dev input_image_0 size for fast, crisp edits
              let { width, height } = img;
              if (width > maxSide || height > maxSide) {
                const scale = maxSide / Math.max(width, height);
                width = Math.max(1, Math.round(width * scale));
                height = Math.max(1, Math.round(height * scale));
              }
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                resolve(source.startsWith('data:') ? source : null);
                return;
              }
              ctx.drawImage(img, 0, 0, width, height);
              resolve(canvas.toDataURL('image/jpeg', 0.88));
            } catch {
              resolve(source.startsWith('data:') ? source : null);
            }
          };
          img.onerror = () => resolve(source.startsWith('data:') ? source : null);
          img.src = loadableSrc;
        });
      } finally {
        if (objectUrlToRevoke) {
          URL.revokeObjectURL(objectUrlToRevoke);
        }
      }
    } catch {
      return source.startsWith('data:') ? source : null;
    }
  };

  const handleEditGeneratedImage = async (image: GeneratedImageData, resolvedSrc: string) => {
    const prepared = await prepareReferenceImageDataUrl(resolvedSrc);
    if (!prepared) return;
    const attachment: AttachedImage = {
      id: `edit-img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `${image.title || 'image'}.jpg`,
      mimeType: 'image/jpeg',
      dataUrl: prepared,
    };
    setAttachedImages([attachment]);
    setImageMode(true);
    if (
      image.aspectRatio === '1:1' ||
      image.aspectRatio === '16:9' ||
      image.aspectRatio === '4:3' ||
      image.aspectRatio === '9:16'
    ) {
      setImageAspectRatio(image.aspectRatio);
    }
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  // Per-message interactive inline widgets (Calendar, Chess, Pomodoro, Calculator, +10 more)
  const [userWidgetsByMsg, setUserWidgetsByMsg] = useState<Record<string, InlineWidgetSpec[]>>({});
  const [dismissedAiWidgets, setDismissedAiWidgets] = useState<Record<string, boolean>>({});
  const [widgetPickerMsgId, setWidgetPickerMsgId] = useState<string | null>(null);

  const handleOpenWidgetForMessage = (msgId: string, type: WidgetType) => {
    setUserWidgetsByMsg((prev) => {
      const existing = prev[msgId] || [];
      // Focus/avoid duplicate same-type user widgets on the same message
      if (existing.some((w) => w.type === type)) {
        return prev;
      }
      const nextSpec: InlineWidgetSpec = {
        id: `usr-widget-${Date.now()}-${type}`,
        type,
      };
      return { ...prev, [msgId]: [...existing, nextSpec] };
    });
  };

  const handleRemoveWidgetForMessage = (msgId: string, widgetId: string, isAiWidget: boolean) => {
    if (isAiWidget) {
      setDismissedAiWidgets((prev) => ({ ...prev, [`${msgId}:${widgetId}`]: true }));
    } else {
      setUserWidgetsByMsg((prev) => ({
        ...prev,
        [msgId]: (prev[msgId] || []).filter((w) => w.id !== widgetId),
      }));
    }
  };

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeStreamIdRef = useRef<number>(0);
  const streamingChatRef = useRef<{ id: string; messages: ChatMessage[] } | null>(null);
  const streamTargetTextRef = useRef<string>('');
  const streamDisplayedLenRef = useRef<number>(0);
  const streamDisplayedTextRef = useRef<string>('');
  const streamDoneRef = useRef<boolean>(false);
  const streamCancelledRef = useRef<boolean>(false);
  const streamRafRef = useRef<number | null>(null);
  const streamDrainResolveRef = useRef<(() => void) | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollCheckRafRef = useRef<number | null>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const prevChatIdRef = useRef<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  const stopTypewriterPacer = () => {
    if (streamRafRef.current !== null) {
      cancelAnimationFrame(streamRafRef.current);
      streamRafRef.current = null;
    }
    if (streamDrainResolveRef.current) {
      const resolve = streamDrainResolveRef.current;
      streamDrainResolveRef.current = null;
      resolve();
    }
  };

  const startTypewriterPacer = () => {
    if (streamRafRef.current !== null || streamCancelledRef.current) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const full = streamTargetTextRef.current;
      streamDisplayedLenRef.current = full.length;
      streamDisplayedTextRef.current = full;
      setStreamingText(full);
      if (streamDoneRef.current && streamDrainResolveRef.current) {
        const resolve = streamDrainResolveRef.current;
        streamDrainResolveRef.current = null;
        resolve();
      }
      return;
    }

    let lastFrameTime = performance.now();
    let charBudget = 1; // reveal the very first character immediately on frame 1

    const tick = (now: number) => {
      if (streamCancelledRef.current) {
        streamRafRef.current = null;
        return;
      }

      const dt = Math.min(64, Math.max(4, now - lastFrameTime));
      lastFrameTime = now;

      const target = streamTargetTextRef.current;
      const shown = streamDisplayedLenRef.current;
      const remaining = target.length - shown;

      if (remaining > 0) {
        // Smooth adaptive cadence: crisp typing for prose, smoothly accelerating for large code bursts
        let charsPerSec: number;
        if (streamDoneRef.current) {
          charsPerSec =
            remaining > 400
              ? Math.min(3600, Math.max(480, remaining * 2.2))
              : Math.min(680, Math.max(84, 60 + remaining * 1.35));
        } else if (remaining <= 36) {
          charsPerSec = 46 + remaining * 0.4;
        } else if (remaining > 400) {
          charsPerSec = Math.min(2400, 320 + remaining * 1.4);
        } else {
          charsPerSec = Math.min(540, 56 + remaining * 0.85);
        }

        charBudget += (charsPerSec * dt) / 1000;
        const step = Math.floor(charBudget);
        if (step >= 1) {
          charBudget -= step;
          let nextLen = Math.min(target.length, shown + step);
          // Avoid splitting UTF-16 surrogate pairs (emojis)
          if (nextLen < target.length) {
            const code = target.charCodeAt(nextLen - 1);
            if (code >= 0xd800 && code <= 0xdbff) {
              nextLen = Math.min(target.length, nextLen + 1);
            }
          }
          streamDisplayedLenRef.current = nextLen;
          const nextSlice = target.slice(0, nextLen);
          streamDisplayedTextRef.current = nextSlice;
          setStreamingText(nextSlice);
        }
      }

      if (streamDoneRef.current && streamDisplayedLenRef.current >= streamTargetTextRef.current.length) {
        streamRafRef.current = null;
        if (streamDrainResolveRef.current) {
          const resolve = streamDrainResolveRef.current;
          streamDrainResolveRef.current = null;
          resolve();
        }
        return;
      }

      if (!streamDoneRef.current && streamDisplayedLenRef.current >= streamTargetTextRef.current.length) {
        // Caught up to current buffer; pause RAF until the next chunk arrives
        streamRafRef.current = null;
        return;
      }

      streamRafRef.current = requestAnimationFrame(tick);
    };

    streamRafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    // Reset on mount so React StrictMode double-invocation never leaves streams permanently cancelled
    streamCancelledRef.current = false;
    const handleVisibility = () => {
      if (
        typeof document !== 'undefined' &&
        !document.hidden &&
        !streamCancelledRef.current &&
        streamDisplayedLenRef.current < streamTargetTextRef.current.length
      ) {
        startTypewriterPacer();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      streamCancelledRef.current = true;
      stopTypewriterPacer();
    };
  }, []);

  // Enforce guest 1.0-only model restriction and restore signed-in preference cleanly on auth change
  useEffect(() => {
    const wasGuest = prevIsGuestRef.current;
    prevIsGuestRef.current = isGuest;

    if (isGuest) {
      if (!isGuestAllowedModel(selectedModel)) {
        setSelectedModel(clampModelForGuest(selectedModel));
      }
      return;
    }

    // User just signed in from guest mode -> restore their full account preference (or default Auto/1.3)
    if (wasGuest && !isGuest) {
      try {
        const saved = localStorage.getItem('lc_selected_model');
        if (isValidChatModel(saved)) {
          setSelectedModel(saved);
        } else {
          setSelectedModel(DEFAULT_CHAT_MODEL);
        }
      } catch {
        setSelectedModel(DEFAULT_CHAT_MODEL);
      }
    }
  }, [isGuest, selectedModel]);

  // Persist selected model (keep guest 1.0 preference separate so it never overwrites account preference)
  useEffect(() => {
    try {
      if (isGuest) {
        if (isGuestAllowedModel(selectedModel)) {
          localStorage.setItem('lc_guest_selected_model', selectedModel);
        }
      } else {
        localStorage.setItem('lc_selected_model', selectedModel);
      }
    } catch {}
  }, [selectedModel, isGuest]);

  // Live 1-second countdown for the 30s per-user image cooldown
  useEffect(() => {
    if (!imageCooldownUntil || imageCooldownUntil <= Date.now()) {
      setImageCooldownSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.ceil((imageCooldownUntil - Date.now()) / 1000);
      if (rem <= 0) {
        setImageCooldownSec(0);
        setImageCooldownUntil(0);
        try {
          localStorage.removeItem('lc_image_cooldown_until');
        } catch {}
      } else {
        setImageCooldownSec(rem);
      }
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [imageCooldownUntil]);

  // Close model selector when clicking outside
  useEffect(() => {
    if (!modelMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [modelMenuOpen]);

  // Close profile menu when clicking outside
  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [profileMenuOpen]);

  useEffect(() => {
    if (!exportMenuOpen && !composerToolsOpen && !personaSwitcherOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (exportMenuOpen && exportMenuRef.current && !exportMenuRef.current.contains(target)) {
        setExportMenuOpen(false);
      }
      if (composerToolsOpen && composerToolsRef.current && !composerToolsRef.current.contains(target)) {
        setComposerToolsOpen(false);
      }
      if (
        personaSwitcherOpen &&
        personaSwitcherRef.current &&
        !personaSwitcherRef.current.contains(target)
      ) {
        setPersonaSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [exportMenuOpen, composerToolsOpen, personaSwitcherOpen]);

  // Sync depth, restore per-chat draft, and reset active code preview when chat changes
  useEffect(() => {
    const nextDepth: ChatDepth = currentChat?.depth || platformConfig.defaultDepth || 'mid';
    setDepth(nextDepth === 'vision' && !isUltraCodeModel(selectedModel) ? 'deep' : nextDepth);
    setCodePreview(null);
    setPreviewExpanded(false);
    setExportMenuOpen(false);
    isNearBottomRef.current = true;
    setShowScrollToBottom(false);
    const savedDraft = loadChatDraft(currentChat?.id);
    setInputMessage(savedDraft);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.style.height = 'auto';
        if (savedDraft) {
          el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
        }
      }
    });
    if (voice.isRecording || voice.isTranscribing) {
      voice.cancelRecording();
    }
    setVoiceError(null);
  }, [currentChat?.id, platformConfig.defaultDepth]);

  // Auto-save unsent composer drafts per chat ID
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveChatDraft(currentChat?.id, inputMessage);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [inputMessage, currentChat?.id]);

  // VisionDepth is exclusive to UltraCode models — automatically fall back when switching away
  useEffect(() => {
    if (!isUltraCodeSelected && depth === 'vision') {
      setDepth('deep');
    }
  }, [isUltraCodeSelected, depth]);

  useEffect(() => {
    if (!platformConfig.imageGenEnabled && !isAdminUser && imageMode) {
      setImageMode(false);
    }
  }, [platformConfig.imageGenEnabled, isAdminUser, imageMode]);

  // Reset slash menu highlight when query changes
  useEffect(() => {
    setSlashSelectedIndex(0);
  }, [slashQuery]);

  // Subscribe to custom slash commands (Firestore when authenticated, localStorage when guest)
  useEffect(() => {
    const LOCAL_KEY = 'lc_custom_commands';
    if (!user) {
      try {
        const raw = localStorage.getItem(LOCAL_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setCustomCommands(parsed);
        } else {
          setCustomCommands([]);
        }
      } catch {
        setCustomCommands([]);
      }
      return;
    }

    const unsubscribe = subscribeToUserCommands(
      user.uid,
      (fetched) => {
        setCustomCommands(fetched);
      },
      (err) => {
        console.warn('Custom commands subscription notice:', err);
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);

  const handleSaveCustomCommand = async (cmd: {
    id?: string;
    name: string;
    description: string;
    prompt: string;
  }) => {
    const isNew = !cmd.id;
    const cmdId = cmd.id || `cmd-${Date.now()}`;
    const entry: CustomSlashCommand = {
      id: cmdId,
      userId: user?.uid || 'guest',
      name: cmd.name,
      description: cmd.description,
      prompt: cmd.prompt,
    };

    if (user) {
      await saveUserCommand(
        user.uid,
        { id: cmdId, name: cmd.name, description: cmd.description, prompt: cmd.prompt },
        isNew
      );
    } else {
      setCustomCommands((prev) => {
        const next = isNew
          ? [...prev, entry]
          : prev.map((c) => (c.id === cmdId ? entry : c));
        next.sort((a, b) => a.name.localeCompare(b.name));
        try {
          localStorage.setItem('lc_custom_commands', JSON.stringify(next));
        } catch {}
        return next;
      });
    }
  };

  const handleDeleteCustomCommand = async (commandId: string) => {
    if (user) {
      await deleteUserCommand(user.uid, commandId);
    } else {
      setCustomCommands((prev) => {
        const next = prev.filter((c) => c.id !== commandId);
        try {
          localStorage.setItem('lc_custom_commands', JSON.stringify(next));
        } catch {}
        return next;
      });
    }
  };

  const openSettings = (tab: SettingsTab = 'profile') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
    setProfileMenuOpen(false);
  };

  const effectiveDisplayName = (() => {
    void userVersion;
    if (user?.displayName?.trim()) return user.displayName.trim();
    if (!user) {
      try {
        const guest = localStorage.getItem('lc_guest_name')?.trim();
        if (guest) return guest;
      } catch {}
    }
    return t.common.defaultUser;
  })();

  const sanitizeSafePhotoUrl = (raw: string): string => {
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
    } catch {
      return '';
    }
  };

  const effectivePhotoUrl = (() => {
    void userVersion;
    if (user?.photoURL?.trim()) return sanitizeSafePhotoUrl(user.photoURL.trim());
    if (!user) {
      try {
        const guestPhoto = localStorage.getItem('lc_guest_photo')?.trim();
        if (guestPhoto) return sanitizeSafePhotoUrl(guestPhoto);
      } catch {}
    }
    return '';
  })();

  const handleCommitVoiceExchange = (userText: string, assistantText: string) => {
    const existingId = currentChatIdRef.current;
    const existingChat = existingId
      ? chatsRef.current.find((c) => c.id === existingId) || null
      : null;
    const targetChat = existingChat || onCreateChat(depth);
    currentChatIdRef.current = targetChat.id;

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `m-v-u-${now}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      content: userText,
      createdAt: now,
    };
    const assistantMsg: ChatMessage = {
      id: `m-v-a-${now + 1}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'assistant',
      content: assistantText,
      createdAt: now + 1,
    };

    const nextMessages = [...targetChat.messages, userMsg, assistantMsg];
    const shouldName =
      targetChat.messages.length === 0 || isDefaultChatTitle(targetChat.title);
    const quickTitle = shouldName
      ? userText.trim().slice(0, 48) + (userText.trim().length > 48 ? '…' : '')
      : undefined;

    chatsRef.current = chatsRef.current.some((c) => c.id === targetChat.id)
      ? chatsRef.current.map((c) =>
          c.id === targetChat.id
            ? { ...c, messages: nextMessages, ...(quickTitle ? { title: quickTitle } : {}) }
            : c
        )
      : [{ ...targetChat, messages: nextMessages, ...(quickTitle ? { title: quickTitle } : {}) }, ...chatsRef.current];

    void onUpdateChatMessages(targetChat.id, nextMessages, quickTitle);
  };

  useEffect(() => {
    setSidebarAvatarFailed(false);
  }, [effectivePhotoUrl]);

  const openCodePreview = (
    messageContent: string,
    code: string,
    rawLanguage: string,
    blockIndex: number
  ) => {
    const normalized = normalizeCodeLanguage(rawLanguage, code) || rawLanguage;
    const assets =
      normalized === 'html'
        ? getSiblingWebAssets(messageContent, blockIndex)
        : { siblingCss: undefined, siblingJs: undefined };
    setWritingCanvas(null);
    setCanvasExpanded(false);
    setCodePreview({
      code,
      language: normalized,
      siblingCss: assets.siblingCss || undefined,
      siblingJs: assets.siblingJs || undefined,
    });
  };

  const openWritingCanvas = (opts?: {
    messageId?: string | null;
    title?: string;
    content?: string;
  }) => {
    setCodePreview(null);
    setPreviewExpanded(false);
    const fallbackTitle =
      opts?.title ||
      (currentChat?.title ? formatChatTitle(currentChat.title) : '') ||
      (lang === 'tr' ? 'Adsız Taslak' : 'Untitled Draft');
    const initialContent = opts?.content ?? '';
    setWritingCanvas({
      sessionId: `canvas-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      messageId: opts?.messageId ?? null,
      title: deriveCanvasTitle(initialContent, fallbackTitle),
      content: initialContent,
      originalContent: initialContent,
    });
  };

  // Clear message-bound Writing Canvas when switching chats so edits never target a stale conversation
  const prevCanvasChatIdRef = useRef<string | undefined>(currentChat?.id);
  useEffect(() => {
    if (prevCanvasChatIdRef.current !== currentChat?.id) {
      prevCanvasChatIdRef.current = currentChat?.id;
      setWritingCanvas((prev) => (prev?.messageId ? null : prev));
    }
  }, [currentChat?.id]);

  const handleSaveCanvasToMessage = (messageId: string, nextContent: string) => {
    if (!currentChat) return;
    const updatedMessages = (currentChat.messages || []).map((m) =>
      m.id === messageId ? { ...m, content: nextContent } : m
    );
    void onUpdateChatMessages(currentChat.id, updatedMessages);
    setWritingCanvas((prev) =>
      prev && prev.messageId === messageId
        ? { ...prev, content: nextContent, originalContent: nextContent }
        : prev
    );
  };

  const handleSendCanvasToChat = (title: string, content: string) => {
    const clean = content.trim();
    if (!clean) return;
    const formatted = title.trim() ? `# ${title.trim()}\n\n${clean}` : clean;
    setInputMessage(formatted);
    showWorkspaceToast(
      lang === 'tr'
        ? 'Taslak yazma alanına aktarıldı.'
        : 'Draft placed in the composer.'
    );
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  // Focus composer when a new chat is triggered via shortcut or button
  useEffect(() => {
    if (composerFocusTick > 0) {
      const timer = setTimeout(() => textareaRef.current?.focus(), 40);
      return () => clearTimeout(timer);
    }
  }, [composerFocusTick]);

  const focusSidebarSearch = () => {
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches) {
      onOpenSidebar();
    } else {
      onSetMobileMenuOpen(true);
    }
    setTimeout(() => searchInputRef.current?.focus(), 80);
  };

  const handleExportCurrentChatMarkdown = () => {
    if (!currentChat || !currentChat.messages?.length) return;
    const md = formatChatAsMarkdown(currentChat, lang);
    downloadMarkdownFile(formatChatTitle(currentChat.title), md);
    setExportMenuOpen(false);
    showWorkspaceToast(
      lang === 'tr' ? 'Sohbet Markdown (.md) olarak indirildi.' : 'Chat downloaded as Markdown (.md).'
    );
  };

  const handleCopyCurrentChatMarkdown = async () => {
    if (!currentChat || !currentChat.messages?.length) return;
    const md = formatChatAsMarkdown(currentChat, lang);
    const copied = await copyTextReliable(md);
    setExportMenuOpen(false);
    if (copied) {
      showWorkspaceToast(
        lang === 'tr' ? 'Tüm sohbet Markdown olarak kopyalandı.' : 'Full chat copied as Markdown.'
      );
    }
  };

  const handlePrintCurrentChat = () => {
    setExportMenuOpen(false);
    window.setTimeout(() => window.print(), 60);
  };

  const handleBranchFromMessage = (msgIdx: number) => {
    if (!currentChat || !currentChat.messages?.length || isStreaming) return;
    const sliced = currentChat.messages.slice(0, msgIdx + 1).map((m, i) => ({
      ...m,
      id: `${m.id || `msg-${i}`}-br-${Date.now().toString(36)}`,
    }));
    const baseTitle = formatChatTitle(currentChat.title);
    const branchSuffix = lang === 'tr' ? 'Dal' : 'Branch';
    const branchTitle = baseTitle.includes(`· ${branchSuffix}`)
      ? baseTitle
      : `${baseTitle} · ${branchSuffix}`;
    const newChat = onCreateChat(depth);
    void onUpdateChatMessages(newChat.id, sliced, branchTitle);
    showWorkspaceToast(
      lang === 'tr' ? 'Bu yanıttan yeni bir sohbet dalı açıldı.' : 'Branched into a new conversation.'
    );
  };

  useEffect(() => {
    try {
      localStorage.setItem('lc_pinned_quotes_v1', JSON.stringify(pinnedQuotesByChat));
    } catch {}
  }, [pinnedQuotesByChat]);

  const currentChatPinnedQuotes = currentChat?.id
    ? pinnedQuotesByChat[currentChat.id] || []
    : [];

  const handlePinMessageQuote = (msg: ChatMessage) => {
    if (!currentChat?.id) return;
    const chatId = currentChat.id;
    const selectedText =
      typeof window !== 'undefined' ? (window.getSelection()?.toString() || '').trim() : '';
    const hasCustomSelection =
      selectedText.length >= 4 && selectedText.length <= 420 && msg.content.includes(selectedText);

    const existingList = pinnedQuotesByChat[chatId] || [];

    if (!hasCustomSelection) {
      const alreadyPinnedFull = existingList.find((q) => q.messageId === msg.id);
      if (alreadyPinnedFull) {
        setPinnedQuotesByChat((prev) => ({
          ...prev,
          [chatId]: (prev[chatId] || []).filter((q) => q.messageId !== msg.id),
        }));
        showWorkspaceToast(lang === 'tr' ? 'Alıntı sabitlemesi kaldırıldı.' : 'Quote unpinned.');
        return;
      }
    }

    const cleanExcerpt = hasCustomSelection
      ? selectedText.replace(/\s+/g, ' ').trim()
      : msg.content
          .replace(/```[\s\S]*?```/g, '[code]')
          .replace(/[#>*_`~]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 220);

    if (!cleanExcerpt) return;

    const newQuote: PinnedChatQuote = {
      id: `pin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      messageId: msg.id,
      role: msg.role,
      excerpt: cleanExcerpt,
      createdAt: Date.now(),
    };

    setPinnedQuotesByChat((prev) => ({
      ...prev,
      [chatId]: [newQuote, ...(prev[chatId] || [])].slice(0, 40),
    }));
    showWorkspaceToast(
      hasCustomSelection
        ? lang === 'tr'
          ? 'Seçili alıntı sabitlendi.'
          : 'Selected quote pinned.'
        : lang === 'tr'
          ? 'Mesaj alıntılara sabitlendi.'
          : 'Message pinned to quotes.'
    );
  };

  const handleRemovePinnedQuote = (quoteId: string) => {
    if (!currentChat?.id) return;
    const chatId = currentChat.id;
    setPinnedQuotesByChat((prev) => ({
      ...prev,
      [chatId]: (prev[chatId] || []).filter((q) => q.id !== quoteId),
    }));
  };

  const handleClearAllPins = () => {
    if (!currentChat?.id) return;
    const chatId = currentChat.id;
    setPinnedQuotesByChat((prev) => {
      const next = { ...prev };
      delete next[chatId];
      return next;
    });
    showWorkspaceToast(lang === 'tr' ? 'Tüm sabitli alıntılar temizlendi.' : 'Cleared pinned quotes.');
  };

  useKeyboardShortcuts([
    {
      key: 'j',
      mod: true,
      shift: false,
      alt: false,
      allowInInput: true,
      enabled: !modalsOpen,
      handler: () => {
        setCommandPaletteInitialQuery('');
        setCommandPaletteOpen((prev) => !prev);
      },
    },
    {
      key: 'f',
      mod: true,
      shift: true,
      alt: false,
      allowInInput: true,
      enabled: !modalsOpen,
      handler: focusSidebarSearch,
    },
    {
      key: '/',
      mod: false,
      shift: false,
      alt: false,
      allowInInput: false,
      enabled:
        !modalsOpen &&
        !settingsOpen &&
        !connectorsOpen &&
        !commandPaletteOpen &&
        !promptLibraryOpen &&
        !personalizationOpen &&
        !organizerChatId,
      handler: () => {
        setSlashMenuDismissed(false);
        setInputMessage((prev) => (prev.trim() ? prev : '/'));
        setTimeout(() => {
          const el = textareaRef.current;
          if (el) {
            el.focus();
            el.setSelectionRange(el.value.length, el.value.length);
          }
        }, 10);
      },
    },
    {
      key: 'Escape',
      allowInInput: true,
      enabled:
        !modalsOpen &&
        Boolean(
          commandPaletteOpen ||
            chatOutlineOpen ||
            exportMenuOpen ||
            slashMenuOpen ||
            settingsOpen ||
            promptLibraryOpen ||
            personalizationOpen ||
            personaSwitcherOpen ||
            organizerChatId ||
            creatingFolderInSidebar ||
            editingFolderId ||
            editingTitleId ||
            editingUserMsgId ||
            armedDeleteChatId ||
            armedDeleteFolderId ||
            modelMenuOpen ||
            profileMenuOpen ||
            mobileMenuOpen ||
            codePreview ||
            writingCanvas ||
            connectorsOpen ||
            scheduledModalOpen ||
            pendingChatGmailAction ||
            pendingWorkspaceMutation ||
            lightboxImageSrc ||
            voice.isRecording ||
            voice.isTranscribing ||
            isStreaming
        ),
      handler: () => {
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
          setCommandPaletteInitialQuery('');
        } else if (chatOutlineOpen) {
          setChatOutlineOpen(false);
        } else if (personaSwitcherOpen) {
          setPersonaSwitcherOpen(false);
        } else if (personalizationOpen) {
          setPersonalizationOpen(false);
        } else if (organizerChatId) {
          setOrganizerChatId(null);
        } else if (promptLibraryOpen) {
          setPromptLibraryOpen(false);
        } else if (creatingFolderInSidebar) {
          setCreatingFolderInSidebar(false);
          setSidebarNewFolderName('');
        } else if (editingFolderId) {
          setEditingFolderId(null);
        } else if (armedDeleteFolderId) {
          setArmedDeleteFolderId(null);
        } else if (exportMenuOpen) {
          setExportMenuOpen(false);
        } else if (voice.isRecording || voice.isTranscribing) {
          voice.cancelRecording();
        } else if (slashMenuOpen) {
          setSlashMenuDismissed(true);
        } else if (editingUserMsgId) {
          setEditingUserMsgId(null);
          setEditingUserMsgDraft('');
        } else if (armedDeleteChatId) {
          setArmedDeleteChatId(null);
        } else if (lightboxImageSrc) {
          setLightboxImageSrc(null);
        } else if (pendingWorkspaceMutation && !submittingWorkspaceMutation) {
          setPendingWorkspaceMutation(null);
        } else if (pendingChatGmailAction && !submittingChatGmailAction) {
          setPendingChatGmailAction(null);
        } else if (settingsOpen) {
          setSettingsOpen(false);
        } else if (scheduledModalOpen) {
          setScheduledModalOpen(false);
        } else if (connectorsOpen) {
          setConnectorsOpen(false);
        } else if (editingTitleId) {
          setEditingTitleId(null);
        } else if (modelMenuOpen) {
          setModelMenuOpen(false);
        } else if (profileMenuOpen) {
          setProfileMenuOpen(false);
        } else if (mobileMenuOpen) {
          onSetMobileMenuOpen(false);
        } else if (writingCanvas) {
          setWritingCanvas(null);
          setCanvasExpanded(false);
        } else if (codePreview) {
          setCodePreview(null);
          setPreviewExpanded(false);
        } else if (isStreaming) {
          handleStopStreaming();
        }
      },
    },
  ]);

  // Clear in-memory Workspace, Notion, and Linear sessions on Firebase sign-out
  useEffect(() => {
    const unsubWorkspace = initWorkspaceSessionCleanup(() => {
      setWorkspaceConnected(false);
      setWorkspaceEmail(null);
    });
    const unsubNotion = initNotionSessionCleanup(() => {
      setNotionConnected(false);
      setNotionProfile(null);
    });
    const unsubLinear = initLinearSessionCleanup(() => {
      setLinearConnected(false);
      setLinearViewer(null);
    });
    return () => {
      unsubWorkspace();
      unsubNotion();
      unsubLinear();
    };
  }, []);

  const showWorkspaceToast = (message: string) => {
    setWorkspaceToast(message);
    setTimeout(() => {
      setWorkspaceToast((curr) => (curr === message ? null : curr));
    }, 3500);
  };

  const handleAttachContextToChat = (formattedSnippet: string) => {
    setInputMessage((prev) => `${formattedSnippet}\n\n${prev}`);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  const handleConfirmChatGmailAction = async () => {
    if (!pendingChatGmailAction) return;
    setSubmittingChatGmailAction(true);
    try {
      if (pendingChatGmailAction.mode === 'send') {
        await sendGmailMessage(pendingChatGmailAction.payload);
        showWorkspaceToast(cText.connectors.sentSuccess);
      } else {
        await createGmailDraft(pendingChatGmailAction.payload);
        showWorkspaceToast(cText.connectors.draftSavedSuccess);
      }
      setPendingChatGmailAction(null);
    } catch (err: any) {
      if (
        err?.code === 'GMAIL_TOKEN_EXPIRED' ||
        err?.code === 'GMAIL_AUTH_REQUIRED' ||
        err?.code === 'WORKSPACE_TOKEN_EXPIRED' ||
        err?.code === 'WORKSPACE_AUTH_REQUIRED'
      ) {
        setWorkspaceConnected(false);
        setWorkspaceEmail(null);
        showWorkspaceToast(cText.connectors.sessionExpired);
      } else {
        showWorkspaceToast(err?.message || cText.connectors.connectFailed);
      }
      setPendingChatGmailAction(null);
    } finally {
      setSubmittingChatGmailAction(false);
    }
  };

  const handleConfirmWorkspaceMutation = async () => {
    if (!pendingWorkspaceMutation) return;
    const { mutation, chatId, assistantMsgId } = pendingWorkspaceMutation;
    setSubmittingWorkspaceMutation(true);
    try {
      const finalMarkdown = await mutation.execute();
      const targetChat = chatsRef.current.find((c) => c.id === chatId);
      if (targetChat) {
        const updatedMsgs = (targetChat.messages || []).map((m) =>
          m.id === assistantMsgId ? { ...m, content: finalMarkdown } : m
        );
        void onUpdateChatMessages(chatId, updatedMsgs);
      }
      showWorkspaceToast(lang === 'tr' ? 'İşlem tamamlandı.' : 'Action completed.');
      setPendingWorkspaceMutation(null);
    } catch (err: any) {
      if (
        err?.code === 'WORKSPACE_TOKEN_EXPIRED' ||
        err?.code === 'WORKSPACE_AUTH_REQUIRED' ||
        err?.code === 'WORKSPACE_REAUTH_REQUIRED' ||
        err?.code === 'GMAIL_TOKEN_EXPIRED' ||
        err?.code === 'GMAIL_AUTH_REQUIRED'
      ) {
        setWorkspaceConnected(false);
        setWorkspaceEmail(null);
        showWorkspaceToast(
          lang === 'tr'
            ? 'Güncel Google Workspace izinleri için tekrar bağlan.'
            : 'Please reconnect Google Workspace to refresh permissions.'
        );
        openConnectors(mutation.connector);
      } else {
        showWorkspaceToast(
          err?.message || (lang === 'tr' ? 'İşlem tamamlanamadı.' : 'Could not complete action.')
        );
      }
      setPendingWorkspaceMutation(null);
    } finally {
      setSubmittingWorkspaceMutation(false);
    }
  };

  // Smart auto-scroll: follow new messages/streaming only when user is already near the bottom
  const handleMessagesScroll = () => {
    if (scrollCheckRafRef.current !== null) return;
    scrollCheckRafRef.current = requestAnimationFrame(() => {
      scrollCheckRafRef.current = null;
      const el = messagesScrollRef.current;
      if (!el) return;
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const nearBottom = distanceFromBottom < 120;
      isNearBottomRef.current = nearBottom;
      const shouldShow = !nearBottom && (currentChat?.messages?.length || 0) > 0;
      setShowScrollToBottom((prev) => (prev === shouldShow ? prev : shouldShow));
    });
  };

  useEffect(() => {
    return () => {
      if (scrollCheckRafRef.current !== null) {
        cancelAnimationFrame(scrollCheckRafRef.current);
      }
      if (deleteArmTimerRef.current !== null) {
        window.clearTimeout(deleteArmTimerRef.current);
      }
    };
  }, []);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    isNearBottomRef.current = true;
    setShowScrollToBottom(false);
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    const el = messagesScrollRef.current;
    const activeId = currentChat?.id ?? null;
    const chatSwitched = prevChatIdRef.current !== activeId;
    prevChatIdRef.current = activeId;

    if (chatSwitched) {
      isNearBottomRef.current = true;
      setShowScrollToBottom(false);
      if (el) {
        requestAnimationFrame(() => {
          el.scrollTop = el.scrollHeight;
        });
      }
      return;
    }

    if (!isNearBottomRef.current) return;

    const isActiveStreaming = streamingChatId === activeId && isStreaming;
    if (isActiveStreaming && el) {
      el.scrollTop = el.scrollHeight;
      return;
    }

    if (!streamingText) {
      messagesEndRef.current?.scrollIntoView({
        behavior: 'smooth',
      });
    }
  }, [
    currentChat?.messages?.length,
    streamingText,
    streamingThoughts,
    streamingDeepResearch,
    streamingBotTurns.length,
    streamingChatId,
    isStreaming,
    currentChat?.id,
  ]);

  // Adjust textarea height dynamically
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextVal = e.target.value;
    setInputMessage(nextVal);
    if (slashMenuDismissed) setSlashMenuDismissed(false);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
  };

  const launchInlineMapsFromSlash = (rawArgs: string) => {
    const trimmed = rawArgs.trim();
    let payload: Record<string, string> = { type: 'maps' };
    let assistantLead =
      lang === 'tr'
        ? 'Canlı Google Haritalar aracını açtım. Aşağıdan yer arayabilir veya adım adım yol tarifi alabilirsin.'
        : 'Opened Google Maps below. You can search live places or get turn-by-turn directions directly here.';

    if (trimmed) {
      const arrowMatch = trimmed.match(/^(.+?)\s*(?:->|→)\s*(.+)$/);
      const fromToMatch = trimmed.match(/^(?:from\s+)?(.+?)\s+to\s+(.+)$/i);
      if (arrowMatch && arrowMatch[1].trim() && arrowMatch[2].trim()) {
        const origin = arrowMatch[1].trim();
        const destination = arrowMatch[2].trim();
        payload = {
          type: 'maps',
          origin,
          destination,
          travelMode: 'DRIVING',
          title: `${origin} → ${destination}`,
        };
        assistantLead =
          lang === 'tr'
            ? `**${origin}** → **${destination}** için canlı Google Haritalar yol tarifini açtım.`
            : `Loaded live Google Maps directions from **${origin}** to **${destination}** below.`;
      } else if (fromToMatch && fromToMatch[1].trim() && fromToMatch[2].trim() && /^from\s+/i.test(trimmed)) {
        const origin = fromToMatch[1].trim();
        const destination = fromToMatch[2].trim();
        payload = {
          type: 'maps',
          origin,
          destination,
          travelMode: 'DRIVING',
          title: `${origin} → ${destination}`,
        };
        assistantLead =
          lang === 'tr'
            ? `**${origin}** → **${destination}** için canlı Google Haritalar yol tarifini açtım.`
            : `Loaded live Google Maps directions from **${origin}** to **${destination}** below.`;
      } else {
        payload = {
          type: 'maps',
          query: trimmed,
          title: trimmed.slice(0, 64),
        };
        assistantLead =
          lang === 'tr'
            ? `**${trimmed}** için canlı Google Haritalar sonuçlarını aşağıda açtım.`
            : `Showing live Google Maps results for **${trimmed}** below.`;
      }
    }

    const activeChat = currentChat || onCreateChat(depth);
    const userDisplay = trimmed
      ? `/${lang === 'tr' ? 'harita' : 'maps'} ${trimmed}`
      : `/${lang === 'tr' ? 'harita' : 'maps'}`;
    const now = Date.now();
    const userMsg: ChatMessage = {
      id: createMessageId(),
      role: 'user',
      content: userDisplay,
      createdAt: now,
    };
    const assistantMsg: ChatMessage = {
      id: createMessageId(),
      role: 'assistant',
      content: `${assistantLead}\n\n\`\`\`longclaw-widget\n${JSON.stringify(payload)}\n\`\`\``,
      modelId: selectedModel,
      createdAt: now + 1,
    };
    const nextMessages = [...(activeChat.messages || []), userMsg, assistantMsg];
    const nextTitle =
      activeChat.messages.length === 0
        ? trimmed
          ? trimmed.slice(0, 48)
          : lang === 'tr'
            ? 'Google Haritalar'
            : 'Google Maps'
        : undefined;
    void onUpdateChatMessages(activeChat.id, nextMessages, nextTitle);
  };

  const handleSelectSlashCommand = (cmd: SlashCommandItem, runIfImmediate = true) => {
    if (cmd.kind === 'action' && runIfImmediate) {
      setInputMessage('');
      setSlashMenuDismissed(false);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';

      if (cmd.actionType === 'new') {
        onNewChat();
        return;
      }
      if (cmd.actionType === 'deep_research') {
        setImageMode(false);
        setBotMode(false);
        setDeepResearchMode(true);
        textareaRef.current?.focus();
        return;
      }
      if (cmd.actionType === 'connectors') {
        openConnectors('gmail');
        return;
      }
      if (cmd.actionType === 'schedule') {
        openScheduledChats('');
        return;
      }
      if (cmd.actionType === 'maps') {
        launchInlineMapsFromSlash('');
        return;
      }
      if (cmd.actionType === 'settings') {
        openSettings('commands');
        return;
      }
      if (cmd.actionType === 'remember') {
        openPersonalization('memory', null);
        return;
      }
      if (cmd.actionType === 'persona') {
        openPersonalization('personas', null);
        return;
      }
      if (cmd.actionType === 'canvas') {
        const lastAssistant = [...(currentChat?.messages || [])]
          .reverse()
          .find((m) => m.role === 'assistant' && m.content.trim().length > 0);
        const seedContent = lastAssistant
          ? stripBotProtocolArtifacts(stripWidgetBlocks(lastAssistant.content)).trim()
          : '';
        openWritingCanvas({
          messageId: lastAssistant?.id ?? null,
          content: seedContent,
        });
        return;
      }
      if (cmd.actionType === 'depth_fast') {
        setDepth('fast');
        showWorkspaceToast(lang === 'tr' ? 'Derinlik: Hızlı' : 'Depth: Fast');
        textareaRef.current?.focus();
        return;
      }
      if (cmd.actionType === 'depth_mid') {
        setDepth('mid');
        showWorkspaceToast(lang === 'tr' ? 'Derinlik: Dengeli' : 'Depth: Balanced');
        textareaRef.current?.focus();
        return;
      }
      if (cmd.actionType === 'depth_deep') {
        setDepth('deep');
        showWorkspaceToast(lang === 'tr' ? 'Derinlik: Derin' : 'Depth: Deep');
        textareaRef.current?.focus();
        return;
      }
      if (cmd.actionType === 'depth_vision') {
        if (!isUltraCodeSelected) {
          showWorkspaceToast(
            lang === 'tr'
              ? 'VisionDepth yalnızca UltraCode modellerinde kullanılabilir.'
              : 'VisionDepth is exclusive to UltraCode models.'
          );
          textareaRef.current?.focus();
          return;
        }
        setDepth('vision');
        showWorkspaceToast(
          lang === 'tr'
            ? 'Derinlik: VisionDepth (Saf Kodlama Zihni)'
            : 'Depth: VisionDepth (Pure Coding Mind)'
        );
        textareaRef.current?.focus();
        return;
      }
    }

    const filled = `/${cmd.name} `;
    setInputMessage(filled);
    setSlashMenuDismissed(false);
    setTimeout(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(filled.length, filled.length);
      }
    }, 10);
  };

  const abortActiveStreamSilently = () => {
    activeStreamIdRef.current += 1;
    streamCancelledRef.current = true;
    stopTypewriterPacer();
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    streamingChatRef.current = null;
    streamTargetTextRef.current = '';
    streamDisplayedLenRef.current = 0;
    streamDisplayedTextRef.current = '';
    streamDoneRef.current = false;
    setIsStreaming(false);
    setStreamingChatId(null);
    setGeneratingImage(false);
    setCheckingWorkspaceLabel(null);
    setBotStatusLabel(null);
    setStreamingBotTurns([]);
    setStreamingBotActions([]);
    setStreamingDeepResearch(null);
    setStreamingText('');
    setStreamingThoughts('');
    setStreamingSearches([]);
    setStreamingSources([]);
    setStreamingIntel(null);
  };

  const handleJumpToMessage = (chatId: string, messageId: string) => {
    if (currentChat?.id !== chatId) {
      onSelectChat(chatId);
    }
    onSetMobileMenuOpen(false);
    setPendingJumpTarget({ chatId, messageId });
  };

  useEffect(() => {
    if (!pendingJumpTarget || currentChat?.id !== pendingJumpTarget.chatId) return;
    const targetMsgId = pendingJumpTarget.messageId;
    let attempts = 0;
    let retryTimer: number | null = null;
    let rafId: number | null = null;

    const tryScroll = () => {
      const container = messagesScrollRef.current || document;
      const escapedId =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(targetMsgId)
          : targetMsgId.replace(/"/g, '\\"');
      const el = container.querySelector<HTMLElement>(`[data-message-id="${escapedId}"]`);
      if (el) {
        el.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: 'center',
        });
        setHighlightedMessageId(targetMsgId);
        if (highlightClearTimerRef.current) {
          window.clearTimeout(highlightClearTimerRef.current);
        }
        highlightClearTimerRef.current = window.setTimeout(() => {
          setHighlightedMessageId((prev) => (prev === targetMsgId ? null : prev));
        }, 2400);
        setPendingJumpTarget(null);
        return;
      }
      attempts += 1;
      if (attempts < 8) {
        retryTimer = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(tryScroll);
        }, 65);
      } else {
        setPendingJumpTarget(null);
      }
    };

    rafId = window.requestAnimationFrame(tryScroll);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [currentChat?.id, currentChat?.messages?.length, pendingJumpTarget, prefersReducedMotion]);

  useEffect(() => {
    return () => {
      if (highlightClearTimerRef.current) {
        window.clearTimeout(highlightClearTimerRef.current);
      }
    };
  }, []);

  const handleDeleteChatSafe = (id: string) => {
    if (streamingChatRef.current?.id === id) {
      abortActiveStreamSilently();
    }
    onDeleteChat(id);
  };

  const handleStopStreaming = () => {
    activeStreamIdRef.current += 1;
    streamCancelledRef.current = true;
    stopTypewriterPacer();

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setStreamingChatId(null);
    setGeneratingImage(false);
    setCheckingWorkspaceLabel(null);
    setBotStatusLabel(null);
    setStreamingBotTurns([]);
    setStreamingBotActions([]);
    setStreamingDeepResearch(null);

    const activeAgentState = streamingAgentRef.current;
    setStreamingAgent(null);
    setPendingAgentExecution(null);

    const activeStreamTarget = streamingChatRef.current;
    streamingChatRef.current = null;

    const visiblePartialText = streamDisplayedTextRef.current || streamingText;
    const hasCompletedAgentSteps = Boolean(
      activeAgentState &&
        activeAgentState.steps.some((s) => s.status === 'done' || s.status === 'failed')
    );

    if ((visiblePartialText || hasCompletedAgentSteps) && (activeStreamTarget || currentChat)) {
      const targetId = activeStreamTarget?.id || currentChat!.id;
      const baseMessages = activeStreamTarget?.messages || currentChat?.messages || [];
      const stoppedAgentRun: AgentRunSummary | undefined =
        activeAgentState && hasCompletedAgentSteps
          ? {
              objective: activeAgentState.objective || activeAgentState.goal.slice(0, 180),
              status: 'stopped',
              autoMode: activeAgentState.autoMode,
              totalDurationMs: Math.max(500, Date.now() - activeAgentState.startedAt),
              steps: activeAgentState.steps.map((s) =>
                s.status === 'running' || s.status === 'retrying' || s.status === 'pending'
                  ? { ...s, status: 'skipped' }
                  : s
              ),
            }
          : undefined;
      const updatedMessages = [
        ...baseMessages,
        {
          id: createMessageId(),
          role: 'assistant' as const,
          content: visiblePartialText || cText.stoppedFallback,
          thoughts: streamingThoughts,
          ...(streamingSearches.length > 0 ? { searches: streamingSearches } : {}),
          ...(streamingSources.length > 0 ? { sources: streamingSources } : {}),
          ...(streamingIntel ? { intel: streamingIntel } : {}),
          ...(stoppedAgentRun ? { agentRun: stoppedAgentRun } : {}),
          stopped: true,
          modelId: selectedModel,
          createdAt: Date.now(),
        },
      ];
      void onUpdateChatMessages(targetId, updatedMessages);
    }
    streamTargetTextRef.current = '';
    streamDisplayedLenRef.current = 0;
    streamDisplayedTextRef.current = '';
    streamDoneRef.current = false;
    setStreamingText('');
    setStreamingThoughts('');
    setStreamingSearches([]);
    setStreamingSources([]);
    setStreamingIntel(null);
  };

  const executeAgentMissionStream = async (params: {
    chatId: string;
    chatTitle: string;
    goal: string;
    updatedWithUser: ChatMessage[];
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    autoMode: boolean;
    approvedPlan?: { objective: string; steps: AgentStepRecord[] } | null;
  }) => {
    const { chatId, chatTitle, goal, updatedWithUser, history, autoMode, approvedPlan } = params;
    const myStreamId = ++activeStreamIdRef.current;
    streamCancelledRef.current = false;
    const isMyStreamCancelled = () =>
      streamCancelledRef.current || activeStreamIdRef.current !== myStreamId;

    const startTime = Date.now();
    streamingChatRef.current = { id: chatId, messages: updatedWithUser };
    setIsStreaming(true);
    setStreamingChatId(chatId);
    setStreamingText('');
    setStreamingThoughts('');
    setStreamingSearches([]);
    setStreamingSources([]);
    setStreamingIntel(null);
    setPendingAgentExecution(null);

    let agentState: LiveAgentMissionState = {
      phase: approvedPlan ? 'running' : 'planning',
      goal,
      objective: approvedPlan?.objective || goal.slice(0, 180),
      autoMode,
      steps: approvedPlan ? approvedPlan.steps : [],
      startedAt: startTime,
      sources: [],
      errorMsg: null,
    };
    setStreamingAgent(agentState);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let reportText = '';
    let collectedSources: Array<{ url: string; title: string }> = [];
    let finalRunFromServer: AgentRunSummary | null = null;

    try {
      const response = await fetch(apiUrl('/api/agent/run'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          goal,
          history,
          lang,
          autoMode,
          ...(approvedPlan ? { approvedPlan } : {}),
          projectContext: activeProjectPayloadRef.current,
          personalMemories: activeMemoryTextsRef.current,
          modelMemories: modelMemories.map((m) => m.text),
          activePersona: activePersonaPayload,
        }),
      });

      if (isStaticHostErrorResponse(response)) {
        throw new Error(
          lang === 'tr'
            ? 'Otonom Ajan için canlı sunucu bağlantısı gerekli.'
            : 'Autonomous Agent requires the live backend server.'
        );
      }

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(
          errData?.error ||
            (lang === 'tr'
              ? 'Otonom Ajan başlatılamadı.'
              : 'Could not start the Autonomous Agent.')
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processLine = (rawLine: string) => {
        const trimmed = rawLine.trim();
        if (!trimmed.startsWith('data:')) return;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') return;
        let ev: any;
        try {
          ev = JSON.parse(payload);
        } catch {
          return;
        }
        if (isMyStreamCancelled()) return;

        if (ev.t === 'agent_plan') {
          agentState = {
            ...agentState,
            phase: 'running',
            objective: typeof ev.objective === 'string' ? ev.objective : agentState.objective,
            steps: Array.isArray(ev.steps) ? ev.steps : agentState.steps,
          };
          setStreamingAgent({ ...agentState });
        } else if (ev.t === 'agent_step_start') {
          const nextSteps = agentState.steps.map((s) =>
            s.id === ev.stepId
              ? { ...s, status: 'running' as const, attempt: ev.attempt || 1 }
              : s
          );
          agentState = {
            ...agentState,
            phase: ev.tool === 'synthesize' ? 'synthesizing' : 'running',
            steps: nextSteps,
          };
          setStreamingAgent({ ...agentState });
        } else if (ev.t === 'agent_step_retry') {
          const nextSteps = agentState.steps.map((s) =>
            s.id === ev.stepId
              ? {
                  ...s,
                  status: 'retrying' as const,
                  attempt: ev.attempt || s.attempt + 1,
                  errorNote: typeof ev.reason === 'string' ? ev.reason : s.errorNote,
                }
              : s
          );
          agentState = { ...agentState, steps: nextSteps };
          setStreamingAgent({ ...agentState });
        } else if (ev.t === 'agent_step_done' && ev.step) {
          const completedStep = ev.step as AgentStepRecord;
          const exists = agentState.steps.some((s) => s.id === completedStep.id);
          const nextSteps = exists
            ? agentState.steps.map((s) => (s.id === completedStep.id ? completedStep : s))
            : [...agentState.steps, completedStep];
          agentState = { ...agentState, steps: nextSteps };
          setStreamingAgent({ ...agentState });
          if (Array.isArray(completedStep.queries) && completedStep.queries.length > 0) {
            setStreamingSearches((prev) =>
              Array.from(new Set([...prev, ...completedStep.queries!])).slice(0, 8)
            );
          }
        } else if (ev.t === 'agent_sources' && Array.isArray(ev.sources)) {
          collectedSources = ev.sources.filter(
            (s: any) => s && typeof s.url === 'string' && typeof s.title === 'string'
          );
          setStreamingSources(collectedSources);
          agentState = { ...agentState, sources: collectedSources };
          setStreamingAgent({ ...agentState });
        } else if (ev.t === 'tx' && typeof ev.x === 'string') {
          reportText += ev.x;
          streamDisplayedTextRef.current = reportText;
          setStreamingText(reportText);
        } else if (ev.t === 'agent_complete' && ev.run) {
          finalRunFromServer = ev.run as AgentRunSummary;
        } else if (ev.t === 'err') {
          throw new Error(
            typeof ev.msg === 'string'
              ? ev.msg
              : lang === 'tr'
                ? 'Ajan yürütmesi sırasında bir hata oluştu.'
                : 'An error occurred during Autonomous Agent execution.'
          );
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          processLine(line);
        }
      }
      if (buffer.trim()) {
        processLine(buffer);
      }

      if (isMyStreamCancelled()) return;

      const finalDuration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
      const finalRun: AgentRunSummary = finalRunFromServer || {
        objective: agentState.objective || goal.slice(0, 180),
        status: 'completed',
        autoMode,
        totalDurationMs: Math.max(500, Date.now() - startTime),
        steps: agentState.steps,
      };
      const allQueries = Array.from(
        new Set(finalRun.steps.flatMap((s) => s.queries || []))
      ).slice(0, 8);

      const newAssistantMsg: ChatMessage = {
        id: createMessageId(),
        role: 'assistant',
        content:
          reportText.trim() ||
          (lang === 'tr'
            ? 'Görev tamamlandı ancak nihai rapor oluşturulamadı.'
            : 'Mission completed but no final summary was returned.'),
        agentRun: finalRun,
        ...(allQueries.length > 0 ? { searches: allQueries } : {}),
        ...(collectedSources.length > 0 ? { sources: collectedSources } : {}),
        dur: finalDuration,
        modelId: selectedModel,
        createdAt: Date.now(),
      };

      const finalMessages = [...updatedWithUser, newAssistantMsg];
      const quickTitle =
        isDefaultChatTitle(chatTitle) && updatedWithUser.length === 1
          ? goal.slice(0, 48) + (goal.length > 48 ? '…' : '')
          : undefined;

      setIsStreaming(false);
      setStreamingChatId(null);
      setStreamingAgent(null);
      setStreamingText('');
      setStreamingSearches([]);
      setStreamingSources([]);
      streamingChatRef.current = null;
      abortControllerRef.current = null;
      void onUpdateChatMessages(chatId, finalMessages, quickTitle);
    } catch (err: any) {
      if (err?.name === 'AbortError' || isMyStreamCancelled()) return;
      const errorMsg: ChatMessage = {
        id: createMessageId(),
        role: 'assistant',
        content: cText.chatErrorMessage(err?.message || cText.connectionError),
        createdAt: Date.now(),
      };
      setIsStreaming(false);
      setStreamingChatId(null);
      setStreamingAgent(null);
      setStreamingText('');
      setStreamingSearches([]);
      setStreamingSources([]);
      streamingChatRef.current = null;
      abortControllerRef.current = null;
      void onUpdateChatMessages(chatId, [...updatedWithUser, errorMsg]);
    }
  };

  const handleApproveAgentPlan = (editedObjective: string, editedSteps: AgentStepRecord[]) => {
    if (!pendingAgentExecution) return;
    const pending = pendingAgentExecution;
    void executeAgentMissionStream({
      ...pending,
      autoMode: false,
      approvedPlan: {
        objective: editedObjective,
        steps: editedSteps,
      },
    });
  };

  const handleCancelAgentPlan = () => {
    setStreamingAgent(null);
    setPendingAgentExecution(null);
    setStreamingChatId(null);
    streamingChatRef.current = null;
  };

  const handleSendMessage = async (
    textToSend?: string,
    overrideImages?: AttachedImage[],
    options?: {
      reuseExistingHistory?: ChatMessage[];
      targetChatOverride?: ChatSession;
    }
  ) => {
    if (isStreaming || voice.isRecording || voice.isTranscribing) return;
    const rawText = (textToSend !== undefined ? textToSend : inputMessage).trim();
    const imagesToSend =
      overrideImages !== undefined ? overrideImages : textToSend !== undefined ? [] : attachedImages;
    const docsToSend = textToSend !== undefined ? [] : attachedDocs;

    if (!rawText && imagesToSend.length === 0 && docsToSend.length === 0) return;

    // Silent trigger check — never logs to chat history or sends to AI
    if (
      rawText &&
      imagesToSend.length === 0 &&
      docsToSend.length === 0 &&
      (await verifyPanelTrigger(rawText))
    ) {
      setInputMessage('');
      setSlashMenuDismissed(false);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      onOpenControlPanel?.();
      return;
    }

    // Platform Setting 00: End of an Era lockdown — no one can talk to Longclaw while active
    if (platformConfig.endOfEraEnabled) {
      showWorkspaceToast(
        lang === 'tr'
          ? 'Longclaw isim değişikliği sürecinde kapatıldı. Sohbetler devre dışı.'
          : 'Longclaw is closed during our name transition. Conversations are disabled.'
      );
      return;
    }

    // Platform Setting 01: Maintenance Mode enforcement
    if (platformConfig.maintenanceMode && !isAdminUser) {
      showWorkspaceToast(
        platformConfig.maintenanceMessage ||
          (lang === 'tr'
            ? 'Longclaw şu anda bakımda. Kısa süre sonra tekrar dene.'
            : 'Longclaw is currently in maintenance mode. Please try again shortly.')
      );
      return;
    }

    // Platform Setting 03: Guest Access Control enforcement
    if (!user && !platformConfig.allowGuestAccess) {
      showWorkspaceToast(
        lang === 'tr'
          ? 'Mesaj göndermek için oturum açman gerekiyor.'
          : 'Please sign in to send messages.'
      );
      onOpenAuth?.('in');
      return;
    }

    // Platform Setting 05: Max prompt length enforcement
    if (!isAdminUser && rawText.length > platformConfig.maxMessageChars) {
      showWorkspaceToast(
        lang === 'tr'
          ? `Mesaj sınırı aşıldı (maksimum ${platformConfig.maxMessageChars.toLocaleString('tr-TR')} karakter).`
          : `Message exceeds the ${platformConfig.maxMessageChars.toLocaleString('en-US')} character limit.`
      );
      return;
    }

    // Intercept `/bot [task]` or `/os [task]` to run Longclaw Bot (headless background OS)
    const isBotSlashCmd = /^\/(?:bot|os)(?:\s+|$)/i.test(rawText);
    const botSlashTask = isBotSlashCmd ? rawText.replace(/^\/(?:bot|os)\s*/i, '').trim() : '';
    if (isBotSlashCmd && !botSlashTask) {
      setInputMessage('');
      setSlashMenuDismissed(false);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      setImageMode(false);
      setDeepResearchMode(false);
      setBotMode(true);
      textareaRef.current?.focus();
      return;
    }

    // Intercept slash commands (/command ...)
    const parsedCmd = rawText ? parseSlashCommandInput(rawText, customCommands, lang) : null;
    let effectiveDepth: ChatDepth =
      depth === 'vision' && !isUltraCodeSelected ? 'deep' : depth;
    let displayText = rawText;
    let promptForApi = rawText;
    let imagePromptOverride: string | null = null;
    let deepResearchTopicOverride: string | null = null;
    let connectorCommand: { connectorId: ConnectorId; instruction: string } | null = null;

    if (parsedCmd) {
      if (parsedCmd.command.kind === 'connector' && parsedCmd.command.connectorId) {
        connectorCommand = {
          connectorId: parsedCmd.command.connectorId,
          instruction: parsedCmd.args,
        };
        displayText = parsedCmd.displayContent;
      } else if (parsedCmd.command.kind === 'action') {
        const clearComposer = () => {
          setInputMessage('');
          setSlashMenuDismissed(false);
          if (textareaRef.current) textareaRef.current.style.height = 'auto';
        };

        if (parsedCmd.command.actionType === 'new') {
          clearComposer();
          onNewChat();
          return;
        }
        if (parsedCmd.command.actionType === 'deep_research') {
          if (!parsedCmd.args) {
            clearComposer();
            setImageMode(false);
            setBotMode(false);
            setDeepResearchMode(true);
            textareaRef.current?.focus();
            return;
          }
          deepResearchTopicOverride = parsedCmd.args;
          displayText = parsedCmd.args;
          promptForApi = parsedCmd.args;
        }
        if (parsedCmd.command.actionType === 'connectors') {
          clearComposer();
          openConnectors('gmail');
          return;
        }
        if (parsedCmd.command.actionType === 'schedule') {
          clearComposer();
          openScheduledChats(parsedCmd.args || '');
          return;
        }
        if (parsedCmd.command.actionType === 'maps') {
          clearComposer();
          launchInlineMapsFromSlash(parsedCmd.args || '');
          return;
        }
        if (parsedCmd.command.actionType === 'settings') {
          clearComposer();
          openSettings('commands');
          return;
        }
        if (parsedCmd.command.actionType === 'remember') {
          clearComposer();
          if (parsedCmd.args) {
            void handleQuickRememberFact(parsedCmd.args);
          } else {
            openPersonalization('memory', null);
          }
          return;
        }
        if (parsedCmd.command.actionType === 'persona') {
          clearComposer();
          openPersonalization('personas', null);
          return;
        }
        if (parsedCmd.command.actionType === 'canvas') {
          clearComposer();
          if (parsedCmd.args) {
            openWritingCanvas({
              messageId: null,
              title: parsedCmd.args.slice(0, 64),
              content: parsedCmd.args,
            });
          } else {
            const lastAssistant = [...(currentChat?.messages || [])]
              .reverse()
              .find((m) => m.role === 'assistant' && m.content.trim().length > 0);
            const seedContent = lastAssistant
              ? stripBotProtocolArtifacts(stripWidgetBlocks(lastAssistant.content)).trim()
              : '';
            openWritingCanvas({
              messageId: lastAssistant?.id ?? null,
              content: seedContent,
            });
          }
          return;
        }
        if (parsedCmd.overrideDepth) {
          if (parsedCmd.overrideDepth === 'vision' && !isUltraCodeSelected) {
            clearComposer();
            showWorkspaceToast(
              lang === 'tr'
                ? 'VisionDepth yalnızca UltraCode modellerinde kullanılabilir.'
                : 'VisionDepth is exclusive to UltraCode models.'
            );
            textareaRef.current?.focus();
            return;
          }
          effectiveDepth = parsedCmd.overrideDepth;
          setDepth(parsedCmd.overrideDepth);
          if (!parsedCmd.args && imagesToSend.length === 0) {
            clearComposer();
            const labelMap: Record<ChatDepth, string> = {
              fast: lang === 'tr' ? 'Derinlik: Hızlı' : 'Depth: Fast',
              mid: lang === 'tr' ? 'Derinlik: Dengeli' : 'Depth: Balanced',
              deep: lang === 'tr' ? 'Derinlik: Derin' : 'Depth: Deep',
              vision:
                lang === 'tr'
                  ? 'Derinlik: VisionDepth (Saf Kodlama Zihni)'
                  : 'Depth: VisionDepth (Pure Coding Mind)',
            };
            showWorkspaceToast(labelMap[parsedCmd.overrideDepth]);
            textareaRef.current?.focus();
            return;
          }
          displayText = parsedCmd.args;
          promptForApi = parsedCmd.args;
        }
      } else if (parsedCmd.command.kind === 'image') {
        if (!parsedCmd.args) {
          setInputMessage('');
          setSlashMenuDismissed(false);
          if (textareaRef.current) textareaRef.current.style.height = 'auto';
          setImageMode(true);
          textareaRef.current?.focus();
          return;
        }
        imagePromptOverride = parsedCmd.args;
        displayText = parsedCmd.displayContent;
        promptForApi = parsedCmd.args;
      } else if (parsedCmd.command.kind === 'prompt' || parsedCmd.command.kind === 'custom') {
        if (parsedCmd.command.expectsArgs && !parsedCmd.args && imagesToSend.length === 0) {
          setInputMessage(`/${parsedCmd.command.name} `);
          showWorkspaceToast(
            lang === 'tr'
              ? `/${parsedCmd.command.name} komutundan sonra metnini ekle.`
              : `Add your text after /${parsedCmd.command.name}.`
          );
          textareaRef.current?.focus();
          return;
        }
        displayText = parsedCmd.displayContent;
        promptForApi = parsedCmd.expandedPrompt || rawText;
      }
    }

    isNearBottomRef.current = true;
    setShowScrollToBottom(false);

    // Handle context-driven connector slash commands (/github, /sheets, /slides, /contacts, /notion, /linear)
    let forceGitHubContext = false;
    let forceSheetsContext = false;
    let forceSlidesContext = false;
    let forceContactsContext = false;
    let forceNotionContext = false;
    let forceLinearContext = false;

    if (
      connectorCommand &&
      (connectorCommand.connectorId === 'github' ||
        connectorCommand.connectorId === 'sheets' ||
        connectorCommand.connectorId === 'slides' ||
        connectorCommand.connectorId === 'contacts' ||
        connectorCommand.connectorId === 'notion' ||
        connectorCommand.connectorId === 'linear')
    ) {
      const targetId = connectorCommand.connectorId;
      const targetConnected =
        targetId === 'github'
          ? githubConnected
          : targetId === 'notion'
            ? notionConnected
            : targetId === 'linear'
              ? linearConnected
              : workspaceConnected;

      if (!targetConnected || !connectorCommand.instruction.trim()) {
        setInputMessage('');
        setSlashMenuDismissed(false);
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
        openConnectors(targetId);
        return;
      }
      promptForApi = connectorCommand.instruction.trim();
      displayText = connectorCommand.instruction.trim();
      if (targetId === 'github') forceGitHubContext = true;
      if (targetId === 'sheets') forceSheetsContext = true;
      if (targetId === 'slides') forceSlidesContext = true;
      if (targetId === 'contacts') forceContactsContext = true;
      if (targetId === 'notion') forceNotionContext = true;
      if (targetId === 'linear') forceLinearContext = true;
      connectorCommand = null;
    }

    // If a direct Workspace connector command (/gmail, /calendar, /drive, /docs, /tasks) was invoked
    // and Workspace is not connected yet, initiate Google Workspace connection inside this user gesture.
    if (connectorCommand && !getWorkspaceAccessToken()) {
      try {
        const connected = await connectWorkspace();
        setWorkspaceConnected(true);
        setWorkspaceEmail(connected.emailAddress || null);
      } catch (connErr: any) {
        showWorkspaceToast(
          lang === 'tr'
            ? 'Bu komutu çalıştırmak için önce Google Workspace hesabını bağla.'
            : 'Connect Google Workspace first to run this command.'
        );
        openConnectors(connectorCommand.connectorId);
        return;
      }
    }

    const liveCurrentChat =
      options?.targetChatOverride ||
      (currentChatIdRef.current
        ? chatsRef.current.find((c) => c.id === currentChatIdRef.current) || currentChat
        : currentChat);

    // Clear saved draft immediately once a message is dispatched
    clearChatDraft(liveCurrentChat?.id);

    // Find the most recent generated or attached image in the active chat for seamless follow-up edits ("şunu düzelt", etc.)
    const existingMessagesForContext =
      options?.reuseExistingHistory && options.reuseExistingHistory.length > 1
        ? options.reuseExistingHistory.slice(0, -1)
        : liveCurrentChat?.messages || [];

    let recentChatImageRef: {
      src: string;
      previousPrompt?: string;
      aspectRatio?: '1:1' | '16:9' | '4:3' | '9:16';
      isImmediatelyPrevious: boolean;
    } | null = null;

    for (let i = existingMessagesForContext.length - 1; i >= 0; i--) {
      const m = existingMessagesForContext[i];
      const distanceFromEnd = existingMessagesForContext.length - 1 - i;
      if (m.generatedImage && (m.generatedImage.dataUrl || m.generatedImage.url)) {
        const imgSrc =
          m.generatedImage.dataUrl ||
          (m.generatedImage.url
            ? getCachedGeneratedImageDataUrl(m.generatedImage.url) ||
              (isStaticHostWithoutBackend()
                ? m.generatedImage.url
                : apiUrl(`/api/image-proxy?url=${encodeURIComponent(m.generatedImage.url)}`))
            : '');
        if (imgSrc) {
          recentChatImageRef = {
            src: imgSrc,
            previousPrompt: m.generatedImage.enhancedPrompt || m.generatedImage.prompt,
            aspectRatio: m.generatedImage.aspectRatio,
            isImmediatelyPrevious: distanceFromEnd <= 1,
          };
          break;
        }
      }
      if (m.images && m.images.length > 0 && m.images[0]?.dataUrl) {
        recentChatImageRef = {
          src: m.images[0].dataUrl,
          isImmediatelyPrevious: distanceFromEnd <= 2,
        };
        break;
      }
      if (distanceFromEnd >= 5) break;
    }

    const wantsAttachedImageEdit =
      imagesToSend.length > 0 &&
      (imagePromptOverride !== null ||
        imageMode ||
        isImageEditPrompt(promptForApi, true, false));

    const wantsFollowUpImageEdit =
      imagesToSend.length === 0 &&
      Boolean(recentChatImageRef) &&
      (recentChatImageRef!.isImmediatelyPrevious || imageMode || imagePromptOverride !== null) &&
      isImageEditPrompt(promptForApi, false, true) &&
      !isImageGenerationPrompt(promptForApi);

    // Route to image generation / editing when requested, while never hijacking connector commands, PDFs, or image-analysis questions
    const wantsImage =
      !connectorCommand &&
      !isBotSlashCmd &&
      docsToSend.length === 0 &&
      (wantsAttachedImageEdit ||
        wantsFollowUpImageEdit ||
        (imagesToSend.length === 0 &&
          (imagePromptOverride !== null || imageMode || isImageGenerationPrompt(promptForApi))));

    // Route to Longclaw Bot (powered by the AI's private invisible headless OS) when Bot mode or /bot is active
    const wantsBot =
      !connectorCommand &&
      !wantsImage &&
      !deepResearchTopicOverride &&
      imagesToSend.length === 0 &&
      docsToSend.length === 0 &&
      (botMode || isBotSlashCmd);

    // Route to Longclaw Deep Research when Deep Research mode or /research is active
    const wantsDeepResearch =
      !connectorCommand &&
      !wantsImage &&
      !wantsBot &&
      docsToSend.length === 0 &&
      (deepResearchTopicOverride !== null || deepResearchMode);

    // Route to Autonomous Multi-Step Research & Coding Agent when Agent Mode is active
    const wantsAgent =
      !connectorCommand &&
      !wantsImage &&
      !wantsBot &&
      !wantsDeepResearch &&
      docsToSend.length === 0 &&
      agentMode;

    setInputMessage('');
    setSlashMenuDismissed(false);
    setMemorySuggestion(null);
    if (overrideImages === undefined && textToSend === undefined) {
      setAttachedImages([]);
    }
    if (textToSend === undefined && docsToSend.length > 0) {
      setAttachedDocs([]);
    }
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    const targetChat =
      liveCurrentChat ||
      onCreateChat(
        effectiveDepth,
        activeFolderFilter !== 'all' ? activeFolderFilter : undefined
      );

    let updatedWithUser: ChatMessage[];
    let activeUserMsgId: string;

    if (options?.reuseExistingHistory && options.reuseExistingHistory.length > 0) {
      updatedWithUser = options.reuseExistingHistory;
      activeUserMsgId = updatedWithUser[updatedWithUser.length - 1].id;
    } else {
      const pdfLabels = docsToSend.map((d) => `[PDF: ${d.name}]`).join(' ');
      const persistedUserContent =
        pdfLabels && displayText
          ? `${pdfLabels}\n\n${displayText}`
          : pdfLabels || displayText;
      const newUserMsg: ChatMessage = {
        id: createMessageId(),
        role: 'user',
        content: persistedUserContent,
        ...(imagesToSend.length > 0 ? { images: imagesToSend } : {}),
        createdAt: Date.now(),
      };
      if (docsToSend.length > 0) {
        sessionDocsByMsgIdRef.current.set(
          newUserMsg.id,
          docsToSend.map((d) => ({ name: d.name, mimeType: d.mimeType, dataUrl: d.dataUrl }))
        );
        // Keep session PDF cache bounded to the most recent 6 messages
        if (sessionDocsByMsgIdRef.current.size > 6) {
          const oldestKey = sessionDocsByMsgIdRef.current.keys().next().value;
          if (oldestKey) sessionDocsByMsgIdRef.current.delete(oldestKey);
        }
      }
      const currentList = targetChat.messages || [];
      updatedWithUser = [...currentList, newUserMsg];
      activeUserMsgId = newUserMsg.id;
      // Optimistically update without blocking the network request
      void onUpdateChatMessages(targetChat.id, updatedWithUser);

      // Quietly detect durable personal facts/preferences in the background for 1-click saving
      if (
        personalMemoryEnabled &&
        !isBotSlashCmd &&
        !wantsImage &&
        !wantsBot &&
        !connectorCommand &&
        !parsedCmd &&
        displayText.length >= 18 &&
        userMemories.length < 60 &&
        !isStaticHostWithoutBackend()
      ) {
        const expectedChatId = targetChat.id;
        void fetch(apiUrl('/api/memory/suggest'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: displayText,
            existingMemories: userMemories.map((m) => m.text),
            lang,
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then(async (data) => {
            const s = data?.suggestion;
            const learnedText =
              s && typeof s.text === 'string' ? s.text.trim().replace(/\s+/g, ' ').slice(0, 260) : '';
            if (
              learnedText.length >= 6 &&
              streamingChatRef.current?.id === expectedChatId
            ) {
              const category = (s.category as UserMemoryCategory) || 'preference';
              const newId = `mem-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
              try {
                if (user?.uid) {
                  await saveUserMemory(
                    user.uid,
                    {
                      id: newId,
                      text: learnedText,
                      category,
                      pinned: false,
                      enabled: true,
                    },
                    true
                  );
                } else {
                  const now = Date.now();
                  const fullMemory: UserMemory = {
                    id: newId,
                    userId: 'guest',
                    text: learnedText,
                    category,
                    pinned: false,
                    enabled: true,
                    createdAt: now,
                    updatedAt: now,
                  };
                  setUserMemories((prev) => {
                    const next = [fullMemory, ...prev];
                    saveGuestMemories(next);
                    return next;
                  });
                }
                setMemorySuggestion({
                  id: newId,
                  text: learnedText,
                  category,
                });
              } catch {
                // Silent failure — never interrupt chat flow
              }
            }
          })
          .catch(() => {});
      }
    }

    streamingChatRef.current = { id: targetChat.id, messages: updatedWithUser };

    // Prepare API call
    setIsStreaming(true);
    setStreamingChatId(targetChat.id);
    setStreamingText('');
    setStreamingThoughts('');
    setStreamingSearches([]);
    setStreamingSources([]);
    setGeneratingImage(wantsImage);
    setStreamingBotTurns([]);
    setStreamingBotActions([]);
    setStreamingDeepResearch(
      wantsDeepResearch
        ? {
            stage: 'planning',
            angles: [],
            queries: [],
            followUpQueries: [],
            pagesRead: 0,
            sourceCount: 0,
          }
        : null
    );
    setBotStatusLabel(
      wantsBot
        ? lang === 'tr'
          ? 'Botlar konuyu inceliyor…'
          : 'Bots are on it…'
        : null
    );

    const myStreamId = ++activeStreamIdRef.current;
    streamCancelledRef.current = false;
    const myAbortController = new AbortController();
    abortControllerRef.current = myAbortController;
    const isMyStreamCancelled = () =>
      streamCancelledRef.current ||
      activeStreamIdRef.current !== myStreamId ||
      myAbortController.signal.aborted;
    const startTime = Date.now();

    try {
      // Autonomous Longclaw Bot path (3 engineers debating & building inside the AI's private, invisible headless OS)
      if (wantsBot) {
        if (isStaticHostWithoutBackend()) {
          throw new Error(getStaticHostNotice(lang));
        }
        const effectiveBotTask = isBotSlashCmd ? botSlashTask : promptForApi;

        const botRes = await fetch(apiUrl('/api/os-agent'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: myAbortController.signal,
          body: JSON.stringify({
            task: effectiveBotTask,
            lang,
            existingFiles: hiddenOsFilesRef.current,
            history: hiddenOsHistoryRef.current,
            modelMemories: modelMemoriesRef.current.map((m) => m.text),
          }),
        });

        if (isStaticHostErrorResponse(botRes)) {
          throw new Error(getStaticHostNotice(lang));
        }
        if (!botRes.ok || !botRes.body) {
          let errMsg =
            lang === 'tr' ? 'Longclaw Bot şu anda yanıt veremedi.' : 'Longclaw Bot could not respond right now.';
          try {
            const errJson = await botRes.json();
            if (errJson?.error) errMsg = errJson.error;
          } catch {}
          throw new Error(errMsg);
        }

        const reader = botRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let finalSummary = '';
        let finalKeyPoints: string[] = [];
        let finalSources: Array<{
          title: string;
          url: string;
          snippet?: string;
          source?: string;
          publishedAt?: string;
        }> = [];
        const liveTurns: BotDiscussionTurn[] = [];
        const liveActions: BotActionReceipt[] = [];
        const createdCodeFiles: Array<{ path: string; content: string }> = [];
        const createdNoteFiles: Array<{ path: string; content: string }> = [];

        const pushReceipt = (receipt: BotActionReceipt) => {
          liveActions.push(receipt);
          setStreamingBotActions([...liveActions]);
        };

        const handleBotEvent = (ev: Record<string, any>) => {
          if (ev.type === 'bot_message') {
            if (liveTurns.length >= 3) return;
            const botId =
              ev.bot === 'kael' || ev.bot === 'vex' || ev.bot === 'nova' ? ev.bot : 'nova';
            const text = String(ev.text || '').trim();
            if (!text) return;
            const turn: BotDiscussionTurn = {
              id: String(ev.id || `bot-turn-${Date.now()}-${liveTurns.length + 1}`),
              bot: botId,
              text,
            };
            liveTurns.push(turn);
            setStreamingBotTurns([...liveTurns]);
            setBotStatusLabel(
              lang === 'tr' ? 'Botlar planlıyor…' : 'Bots are aligning…'
            );
          } else if (ev.type === 'thinking') {
            setBotStatusLabel(
              String(
                ev.label ||
                  (lang === 'tr' ? 'Botlar çalışıyor…' : 'Bots are working…')
              )
            );
          } else if (ev.type === 'step_start') {
            const action = String(ev.action || '');
            if (typeof ev.label === 'string' && ev.label.trim()) {
              setBotStatusLabel(ev.label.trim());
            } else if (action === 'web_search') {
              setBotStatusLabel(
                lang === 'tr' ? 'Nova web’de kaynak arıyor…' : 'Nova is searching the web…'
              );
            } else if (action === 'write_file') {
              setBotStatusLabel(
                lang === 'tr' ? 'Vex kodu yazıyor…' : 'Vex is writing the code…'
              );
            }
          } else if (ev.type === 'step_result') {
            if (Array.isArray(ev.fsSnapshot)) {
              hiddenOsFilesRef.current = ev.fsSnapshot;
            }
            const action = String(ev.action || '');
            if (action === 'web_search' && Array.isArray(ev.payload?.results)) {
              const count = ev.payload.results.length;
              pushReceipt({
                id: `act-${Date.now()}-${liveActions.length + 1}`,
                kind: 'search',
                label: lang === 'tr' ? 'Canlı web araması' : 'Live web search',
                detail: lang === 'tr' ? `${count} kaynak` : `${count} sources`,
              });
            } else if (action === 'run_terminal' && ev.payload?.output) {
              pushReceipt({
                id: `act-${Date.now()}-${liveActions.length + 1}`,
                kind: 'terminal',
                label: String(ev.payload.command || 'calc'),
                detail: String(ev.payload.output).slice(0, 70),
              });
            }
            const file = ev.payload?.file;
            if (file && typeof file.path === 'string' && typeof file.content === 'string' && file.content.trim()) {
              const fileName = file.path.split('/').pop() || 'file';
              const lineCount = file.content.split('\n').length;
              if (file.kind === 'code') {
                createdCodeFiles.push({ path: file.path, content: file.content });
                pushReceipt({
                  id: `act-${Date.now()}-${liveActions.length + 1}`,
                  kind: 'code',
                  label: fileName,
                  detail: lang === 'tr' ? `${lineCount} satır kod` : `${lineCount} lines`,
                });
              } else if (file.kind === 'note') {
                createdNoteFiles.push({ path: file.path, content: file.content });
                pushReceipt({
                  id: `act-${Date.now()}-${liveActions.length + 1}`,
                  kind: 'note',
                  label: fileName,
                  detail: lang === 'tr' ? `${lineCount} satır` : `${lineCount} lines`,
                });
              }
            }
          } else if (ev.type === 'complete') {
            if (Array.isArray(ev.fsSnapshot)) {
              hiddenOsFilesRef.current = ev.fsSnapshot;
            }
            finalSummary = String(ev.summary || '').trim();
            finalKeyPoints = Array.isArray(ev.keyPoints)
              ? ev.keyPoints.map((x: unknown) => String(x || '').trim()).filter(Boolean)
              : [];
            finalSources = Array.isArray(ev.sources)
              ? ev.sources
                  .filter((s: any) => s && typeof s.url === 'string')
                  .map((s: any) => ({
                    title: String(s.title || s.source || s.url),
                    url: String(s.url),
                    snippet: typeof s.snippet === 'string' ? s.snippet : undefined,
                    source: typeof s.source === 'string' ? s.source : undefined,
                    publishedAt: typeof s.publishedAt === 'string' ? s.publishedAt : undefined,
                  }))
              : [];
          } else if (ev.type === 'error') {
            throw new Error(
              String(
                ev.message ||
                  (lang === 'tr' ? 'Longclaw Bot görev sırasında hata aldı.' : 'Longclaw Bot encountered an error.')
              )
            );
          }
        };

        let receivedComplete = false;
        while (!receivedComplete) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split('\n\n');
          buffer = chunks.pop() || '';
          for (const chunk of chunks) {
            for (const line of chunk.split('\n')) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data: ')) continue;
              const payloadStr = trimmed.slice(6).trim();
              if (!payloadStr) continue;
              if (payloadStr === '[DONE]') {
                receivedComplete = true;
                break;
              }
              const parsed = JSON.parse(payloadStr);
              handleBotEvent(parsed);
              if (parsed?.type === 'complete') {
                receivedComplete = true;
                break;
              }
            }
            if (receivedComplete) break;
          }
        }
        void reader.cancel().catch(() => {});

        // Compose a clean, direct user-facing Markdown answer (with runnable code blocks for built files)
        const cleanSummary = stripBotProtocolArtifacts(finalSummary);
        const replyParts: string[] = [];
        if (cleanSummary) {
          replyParts.push(cleanSummary);
        }

        if (finalKeyPoints.length > 0) {
          const alreadyHasBullets = cleanSummary.includes('\n- ') || cleanSummary.includes('\n* ');
          if (!alreadyHasBullets) {
            replyParts.push(finalKeyPoints.map((kp) => `- ${kp}`).join('\n'));
          }
        }

        const summaryAlreadyHasCodeFence = /```[\s\S]+```/.test(cleanSummary);
        if (!summaryAlreadyHasCodeFence) {
          for (const cf of createdCodeFiles) {
            const cleanCode = cf.content
              .replace(/\[\/?(?:FILE|ANSWER)\]\s*$/gi, '')
              .replace(/\r?\n\s*\[(NOVA|KAEL|VEX|RUN)\][^\n]*$/gi, '')
              .trim();
            if (!cleanCode) continue;
            const ext = cf.path.split('.').pop()?.toLowerCase() || 'html';
            const fenceLang =
              ext === 'htm' || ext === 'html'
                ? 'html'
                : ext === 'ts' || ext === 'tsx'
                  ? 'tsx'
                  : ext === 'js' || ext === 'jsx'
                    ? 'javascript'
                    : ext === 'py'
                      ? 'python'
                      : ext === 'css'
                        ? 'css'
                        : ext === 'json'
                          ? 'json'
                          : 'text';
            replyParts.push(`\`\`\`${fenceLang}\n${cleanCode}\n\`\`\``);
          }
        }

        const composedContent =
          stripBotProtocolArtifacts(replyParts.join('\n\n')) ||
          (lang === 'tr' ? 'Görev tamamlandı.' : 'Task completed.');

        hiddenOsHistoryRef.current = [
          ...hiddenOsHistoryRef.current.slice(-3),
          { task: effectiveBotTask, summary: finalSummary || composedContent.slice(0, 260) },
        ];

        const finalDuration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
        const newAssistantMsg: ChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content: composedContent,
          ...(liveTurns.length > 0 ? { botDiscussion: liveTurns } : {}),
          ...(liveActions.length > 0 ? { botActions: liveActions } : {}),
          ...(finalSources.length > 0 ? { sources: finalSources } : {}),
          dur: finalDuration,
          modelId: selectedModel,
          createdAt: Date.now(),
        };

        const finalMessages = [...updatedWithUser, newAssistantMsg];
        const quickTitle =
          isDefaultChatTitle(targetChat.title) && updatedWithUser.length === 1
            ? effectiveBotTask.slice(0, 48) + (effectiveBotTask.length > 48 ? '…' : '')
            : undefined;
        // Immediately tear down the live streaming bot bubble BEFORE committing the final message,
        // and persist to Firestore in the background so a slow/blocked write can never leave the
        // live bot window stuck beneath the completed reply.
        setIsStreaming(false);
        setStreamingChatId(null);
        setBotStatusLabel(null);
        setStreamingBotTurns([]);
        setStreamingBotActions([]);
        void onUpdateChatMessages(targetChat.id, finalMessages, quickTitle);
        return;
      }

      // Multi-step Autonomous Deep Research path (Planning -> Parallel Search -> Reading & Cross-Check -> Cited Report)
      if (wantsDeepResearch) {
        if (isStaticHostWithoutBackend()) {
          throw new Error(getStaticHostNotice(lang));
        }

        const effectiveResearchTopic = (deepResearchTopicOverride || promptForApi || displayText).trim();
        const recentHistoryForResearch = updatedWithUser.slice(-5, -1).map((m) => ({
          role: m.role,
          content: (m.content || '').slice(0, 400),
        }));

        const drResponse = await fetch(apiUrl('/api/deep-research'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: effectiveResearchTopic,
            lang,
            history: recentHistoryForResearch,
          }),
          signal: myAbortController.signal,
        });

        if (!drResponse.ok) {
          let errMsg = lang === 'tr' ? 'Derin araştırma başlatılamadı.' : 'Deep Research could not start.';
          try {
            const errJson = await drResponse.json();
            if (errJson?.error) errMsg = String(errJson.error);
          } catch {}
          throw new Error(errMsg);
        }

        const reader = drResponse.body?.getReader();
        if (!reader) {
          throw new Error(lang === 'tr' ? 'Araştırma akışı okunamadı.' : 'Failed to read Deep Research stream.');
        }

        const decoder = new TextDecoder();
        let buffer = '';
        let reportText = '';
        let collectedSources: { url: string; title: string }[] = [];
        let collectedQueries: string[] = [];
        let drState: LiveDeepResearchState = {
          stage: 'planning',
          angles: [],
          queries: [],
          followUpQueries: [],
          pagesRead: 0,
          sourceCount: 0,
        };

        const processDrLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          let ev: any;
          try {
            ev = JSON.parse(trimmed);
          } catch {
            return;
          }
          if (!ev || typeof ev !== 'object') return;
          if (ev.t === 'hb') return;

          if (ev.t === 'dr_stage') {
            drState = {
              stage:
                ev.stage === 'planning' ||
                ev.stage === 'searching' ||
                ev.stage === 'reading' ||
                ev.stage === 'writing'
                  ? ev.stage
                  : drState.stage,
              objective: typeof ev.objective === 'string' ? ev.objective : drState.objective,
              angles: Array.isArray(ev.angles) ? ev.angles : drState.angles,
              queries: Array.isArray(ev.queries) ? ev.queries : drState.queries,
              followUpQueries: Array.isArray(ev.followUpQueries)
                ? ev.followUpQueries
                : drState.followUpQueries,
              pagesRead: typeof ev.pagesRead === 'number' ? ev.pagesRead : drState.pagesRead,
              sourceCount: typeof ev.sourceCount === 'number' ? ev.sourceCount : drState.sourceCount,
            };
            if (drState.queries.length > 0) {
              collectedQueries = drState.queries;
              setStreamingSearches(drState.queries);
            }
            setStreamingDeepResearch({ ...drState });
          } else if (ev.t === 'dr_sources') {
            if (Array.isArray(ev.sources)) {
              collectedSources = ev.sources.filter(
                (s: any) => s && typeof s.url === 'string' && typeof s.title === 'string'
              );
              setStreamingSources(collectedSources);
              drState = { ...drState, sourceCount: collectedSources.length };
              setStreamingDeepResearch({ ...drState });
            }
            if (Array.isArray(ev.queries)) {
              collectedQueries = ev.queries;
              setStreamingSearches(collectedQueries);
            }
          } else if (ev.t === 'tx' && typeof ev.x === 'string') {
            reportText += ev.x;
            streamDisplayedTextRef.current = reportText;
            setStreamingText(reportText);
          } else if (ev.t === 'dr_done') {
            drState = {
              stage: 'writing',
              objective: typeof ev.objective === 'string' ? ev.objective : drState.objective,
              angles: Array.isArray(ev.angles) ? ev.angles : drState.angles,
              queries: Array.isArray(ev.queries) ? ev.queries : collectedQueries,
              followUpQueries: Array.isArray(ev.followUpQueries)
                ? ev.followUpQueries
                : drState.followUpQueries,
              pagesRead: typeof ev.pagesRead === 'number' ? ev.pagesRead : drState.pagesRead,
              sourceCount:
                typeof ev.sourceCount === 'number' ? ev.sourceCount : collectedSources.length,
            };
            collectedQueries = drState.queries;
          } else if (ev.t === 'err') {
            throw new Error(
              typeof ev.msg === 'string'
                ? ev.msg
                : lang === 'tr'
                  ? 'Derin araştırma sırasında bir hata oluştu.'
                  : 'An error occurred during Deep Research.'
            );
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            processDrLine(line);
          }
        }
        if (buffer.trim()) {
          processDrLine(buffer);
        }

        if (isMyStreamCancelled()) return;

        const finalDuration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
        const finalSummary: DeepResearchSummary = {
          objective: drState.objective || effectiveResearchTopic.slice(0, 180),
          angles: drState.angles,
          queries: collectedQueries.length > 0 ? collectedQueries : drState.queries,
          ...(drState.followUpQueries.length > 0 ? { followUpQueries: drState.followUpQueries } : {}),
          pagesRead: drState.pagesRead,
          sourceCount: collectedSources.length || drState.sourceCount,
        };

        const newAssistantMsg: ChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content:
            reportText.trim() ||
            (lang === 'tr'
              ? 'Araştırma raporu oluşturulamadı. Lütfen farklı bir soruyla tekrar dene.'
              : 'Could not synthesize a research report. Please try refining your topic.'),
          deepResearch: finalSummary,
          ...(collectedQueries.length > 0 ? { searches: collectedQueries } : {}),
          ...(collectedSources.length > 0 ? { sources: collectedSources } : {}),
          dur: finalDuration,
          modelId: selectedModel,
          createdAt: Date.now(),
        };

        const finalMessages = [...updatedWithUser, newAssistantMsg];
        const quickTitle =
          isDefaultChatTitle(targetChat.title) && updatedWithUser.length === 1
            ? effectiveResearchTopic.slice(0, 48) + (effectiveResearchTopic.length > 48 ? '…' : '')
            : undefined;

        setIsStreaming(false);
        setStreamingChatId(null);
        setStreamingDeepResearch(null);
        setStreamingText('');
        setStreamingSearches([]);
        setStreamingSources([]);
        void onUpdateChatMessages(targetChat.id, finalMessages, quickTitle);
        return;
      }

      // Autonomous Multi-Step Research & Coding Agent execution path
      if (wantsAgent) {
        const agentGoal = (promptForApi || displayText).trim();
        const recentAgentHistory = updatedWithUser
          .slice(0, -1)
          .slice(-8)
          .map((m) => ({
            role: m.role,
            content: m.content.slice(0, 600),
          }));

        if (agentAutoRun) {
          // Hand off directly to the dedicated streaming Agent runner
          setIsStreaming(false);
          await executeAgentMissionStream({
            chatId: targetChat.id,
            chatTitle: targetChat.title,
            goal: agentGoal,
            updatedWithUser,
            history: recentAgentHistory,
            autoMode: true,
          });
          return;
        }

        // Review Plan Mode: request structured Mission Plan first, then pause for user approval
        setStreamingAgent({
          phase: 'planning',
          goal: agentGoal,
          objective: agentGoal.slice(0, 180),
          autoMode: false,
          steps: [],
          startedAt: Date.now(),
          sources: [],
        });

        const planRes = await fetch(apiUrl('/api/agent/plan'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: myAbortController.signal,
          body: JSON.stringify({
            goal: agentGoal,
            history: recentAgentHistory,
            lang,
            projectContext: activeProjectPayloadRef.current,
          }),
        });

        if (isStaticHostErrorResponse(planRes)) {
          throw new Error(
            lang === 'tr'
              ? 'Otonom Ajan için canlı sunucu bağlantısı gerekli.'
              : 'Autonomous Agent requires the live backend server.'
          );
        }

        const planData = await planRes.json().catch(() => ({}));
        if (!planRes.ok || !planData?.plan) {
          throw new Error(
            planData?.error ||
              (lang === 'tr'
                ? 'Görev planı oluşturulamadı.'
                : 'Could not generate a mission plan.')
          );
        }

        if (isMyStreamCancelled()) return;

        const plannedSteps: AgentStepRecord[] = Array.isArray(planData.plan.steps)
          ? planData.plan.steps.map((s: any, idx: number) => ({
              id: typeof s.id === 'string' ? s.id : `step-${idx + 1}`,
              title: typeof s.title === 'string' ? s.title : `Step ${idx + 1}`,
              tool: s.tool || 'research',
              rationale: typeof s.rationale === 'string' ? s.rationale : undefined,
              inputHint: typeof s.inputHint === 'string' ? s.inputHint : undefined,
              status: 'pending',
              attempt: 0,
            }))
          : [];

        // Pause streaming cleanly so the user can review, edit, and approve the mission steps
        activeStreamIdRef.current += 1;
        setIsStreaming(false);
        abortControllerRef.current = null;
        setPendingAgentExecution({
          chatId: targetChat.id,
          chatTitle: targetChat.title,
          goal: agentGoal,
          updatedWithUser,
          history: recentAgentHistory,
        });
        setStreamingAgent({
          phase: 'awaiting_approval',
          goal: agentGoal,
          objective:
            typeof planData.plan.objective === 'string'
              ? planData.plan.objective
              : agentGoal.slice(0, 180),
          autoMode: false,
          steps: plannedSteps,
          startedAt: Date.now(),
          sources: [],
        });
        return;
      }

      // Direct Google Workspace connector execution path (/gmail, /takvim, /drive, /döküman, /görev)
      if (connectorCommand) {
        const connectorNames: Record<ConnectorId, string> =
          lang === 'tr'
            ? {
                gmail: 'Gmail',
                calendar: 'Google Takvim',
                drive: 'Google Drive',
                docs: 'Google Dokümanlar',
                sheets: 'Google E-Tablolar',
                slides: 'Google Slaytlar',
                contacts: 'Google Kişiler',
                tasks: 'Google Görevler',
                github: 'GitHub',
                notion: 'Notion',
                linear: 'Linear',
              }
            : {
                gmail: 'Gmail',
                calendar: 'Google Calendar',
                drive: 'Google Drive',
                docs: 'Google Docs',
                sheets: 'Google Sheets',
                slides: 'Google Slides',
                contacts: 'Google Contacts',
                tasks: 'Google Tasks',
                github: 'GitHub',
                notion: 'Notion',
                linear: 'Linear',
              };

        setCheckingWorkspaceLabel(
          lang === 'tr'
            ? `${connectorNames[connectorCommand.connectorId]} üzerinde işlem yapılıyor…`
            : `Working in ${connectorNames[connectorCommand.connectorId]}…`
        );

        try {
          const outcome = await runWorkspaceSlashCommand({
            connector: connectorCommand.connectorId,
            instruction: connectorCommand.instruction,
            lang,
            signal: abortControllerRef.current.signal,
          });
          setCheckingWorkspaceLabel(null);

          const finalDuration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
          const assistantMsgId = createMessageId();
          const content =
            outcome.status === 'done' ? outcome.markdown : outcome.previewMarkdown;

          const newAssistantMsg: ChatMessage = {
            id: assistantMsgId,
            role: 'assistant',
            content,
            dur: finalDuration,
            modelId: selectedModel,
            createdAt: Date.now(),
          };

          const finalMessages = [...updatedWithUser, newAssistantMsg];
          void onUpdateChatMessages(targetChat.id, finalMessages);

          if (isDefaultChatTitle(targetChat.title) && updatedWithUser.length === 1) {
            const fallbackTitle =
              outcome.titleHint ||
              `${connectorNames[connectorCommand.connectorId]} · ${displayText.slice(0, 24)}`;
            void onUpdateChatMessages(targetChat.id, finalMessages, fallbackTitle);
          }

          if (outcome.status === 'confirm') {
            setPendingWorkspaceMutation({
              mutation: outcome.pending,
              chatId: targetChat.id,
              assistantMsgId,
            });
          }
          return;
        } catch (wsErr: any) {
          setCheckingWorkspaceLabel(null);
          if (
            wsErr?.code === 'WORKSPACE_REAUTH_REQUIRED' ||
            wsErr?.code === 'WORKSPACE_TOKEN_EXPIRED' ||
            wsErr?.code === 'WORKSPACE_AUTH_REQUIRED' ||
            wsErr?.code === 'GMAIL_TOKEN_EXPIRED' ||
            wsErr?.code === 'GMAIL_AUTH_REQUIRED'
          ) {
            setWorkspaceConnected(false);
            setWorkspaceEmail(null);
            const reauthMsg: ChatMessage = {
              id: createMessageId(),
              role: 'assistant',
              content:
                lang === 'tr'
                  ? `**${connectorNames[connectorCommand.connectorId]}** için güncel yazma izni gerekiyor. Bağlayıcılar penceresinden Google Workspace'i tekrar bağladıktan sonra komutu yeniden çalıştırabilirsin.`
                  : `Updated access permission is needed for **${connectorNames[connectorCommand.connectorId]}**. Reconnect Google Workspace in Connectors and run the command again.`,
              modelId: selectedModel,
              createdAt: Date.now(),
            };
            void onUpdateChatMessages(targetChat.id, [...updatedWithUser, reauthMsg]);
            openConnectors(connectorCommand.connectorId);
            return;
          }
          throw wsErr;
        }
      }

      // Background Image Generation & Editing path (Cloudflare FLUX.1-schnell / FLUX.2-dev + Gemini art director)
      if (wantsImage) {
        if (!platformConfig.imageGenEnabled && !isAdminUser) {
          throw new Error(
            lang === 'tr'
              ? 'Görsel üretimi şu anda platform ayarlarından devre dışı bırakılmış.'
              : 'Image generation is currently disabled in platform settings.'
          );
        }
        if (isStaticHostWithoutBackend()) {
          throw new Error(getStaticHostNotice(lang));
        }
        const liveRemainingSec =
          imageCooldownUntil > Date.now()
            ? Math.ceil((imageCooldownUntil - Date.now()) / 1000)
            : 0;
        if (liveRemainingSec > 0) {
          throw new Error(
            lang === 'tr'
              ? `Yeni bir görsel oluşturmak için ${liveRemainingSec} saniye bekle.`
              : `Please wait ${liveRemainingSec}s before creating another image.`
          );
        }
        const effectiveImagePrompt = imagePromptOverride || promptForApi;

        // Collect & compact reference images (up to 4, max 512px) when editing an attached or previously generated image
        const rawRefSources: string[] =
          imagesToSend.length > 0
            ? imagesToSend.slice(0, 4).map((img) => img.dataUrl)
            : wantsFollowUpImageEdit && recentChatImageRef
              ? [recentChatImageRef.src]
              : [];

        const referenceImages: string[] = [];
        for (const src of rawRefSources) {
          const prepared = await prepareReferenceImageDataUrl(src);
          if (prepared) referenceImages.push(prepared);
        }

        const effectiveAspectRatio =
          !imageMode && wantsFollowUpImageEdit && recentChatImageRef?.aspectRatio
            ? recentChatImageRef.aspectRatio
            : imageAspectRatio;

        const previousPromptForEdit =
          wantsFollowUpImageEdit && recentChatImageRef?.previousPrompt
            ? recentChatImageRef.previousPrompt
            : undefined;

        const imgRes = await fetch(apiUrl('/api/generate-image'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortControllerRef.current.signal,
          body: JSON.stringify({
            prompt: effectiveImagePrompt,
            aspectRatio: effectiveAspectRatio,
            lang,
            ...(referenceImages.length > 0 ? { referenceImages } : {}),
            ...(previousPromptForEdit ? { previousPrompt: previousPromptForEdit } : {}),
          }),
        });

        if (isStaticHostErrorResponse(imgRes)) {
          throw new Error(getStaticHostNotice(lang));
        }

        const rawImgText = await imgRes.text().catch(() => '');
        let imgData: any = {};
        if (rawImgText) {
          try {
            imgData = JSON.parse(rawImgText);
          } catch {
            imgData = {};
          }
        }
        if (!imgRes.ok || (!imgData?.imageDataUrl && !imgData?.imageUrl && !imgData?.svg)) {
          if (imgRes.status === 429 && Number(imgData?.retryAfterSeconds) > 0) {
            startImageCooldown(Number(imgData.retryAfterSeconds));
          }
          const statusSuffix = !imgRes.ok ? ` (HTTP ${imgRes.status})` : '';
          const fallbackMsg =
            imgRes.status === 504
              ? lang === 'tr'
                ? 'Görsel oluşturma zaman aşımına uğradı, birkaç saniye sonra tekrar dene'
                : 'Image generation timed out, please try again in a few seconds'
              : lang === 'tr'
                ? `Görsel oluşturulamadı${statusSuffix}`
                : `Could not generate the image${statusSuffix}`;
          throw new Error(imgData?.error || fallbackMsg);
        }

        startImageCooldown(
          Math.max(Number(imgData?.cooldownSeconds) || 0, platformConfig.imageCooldownSeconds || 30)
        );

        if (imgData.imageUrl && imgData.imageDataUrl) {
          cacheGeneratedImageDataUrl(imgData.imageUrl, imgData.imageDataUrl);
        }

        // For direct base64 engines (e.g. Cloudflare Workers AI without a remote URL),
        // compact oversized payloads via canvas so they always render and fit comfortably in Firestore.
        let resolvedDataUrl: string | undefined =
          typeof imgData.imageDataUrl === 'string' ? imgData.imageDataUrl : undefined;
        if (resolvedDataUrl && !imgData.imageUrl && resolvedDataUrl.length > 210_000) {
          try {
            resolvedDataUrl = await new Promise<string>((resolve) => {
              const img = new Image();
              img.onload = () => {
                const maxSide = 896;
                let { width, height } = img;
                if (width > maxSide || height > maxSide) {
                  const scale = maxSide / Math.max(width, height);
                  width = Math.max(1, Math.round(width * scale));
                  height = Math.max(1, Math.round(height * scale));
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                  resolve(resolvedDataUrl!);
                  return;
                }
                ctx.drawImage(img, 0, 0, width, height);
                let compacted = canvas.toDataURL('image/jpeg', 0.82);
                if (compacted.length > 220_000) {
                  compacted = canvas.toDataURL('image/jpeg', 0.68);
                }
                resolve(compacted);
              };
              img.onerror = () => resolve(resolvedDataUrl!);
              img.src = resolvedDataUrl!;
            });
          } catch {
            // Keep original dataUrl if browser canvas compression is unavailable
          }
        }

        // Persist inline dataUrl when small enough for Firestore (or always when no remote URL exists)
        const existingImageBytes = updatedWithUser.reduce(
          (sum, m) => sum + (m.generatedImage?.dataUrl?.length || 0),
          0
        );
        const persistDataUrl =
          resolvedDataUrl &&
          (!imgData.imageUrl ||
            (resolvedDataUrl.length < 220_000 &&
              existingImageBytes + resolvedDataUrl.length < 650_000))
            ? resolvedDataUrl
            : undefined;

        const finalDuration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
        const newAssistantMsg: ChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content:
            imgData.caption ||
            (lang === 'tr' ? 'İstediğin görseli oluşturdum.' : 'Here is your generated image.'),
          generatedImage: {
            ...(imgData.imageUrl ? { url: imgData.imageUrl } : {}),
            ...(persistDataUrl ? { dataUrl: persistDataUrl } : {}),
            ...(imgData.svg ? { svg: imgData.svg } : {}),
            title: imgData.title || effectiveImagePrompt.slice(0, 48),
            prompt: effectiveImagePrompt,
            ...(imgData.enhancedPrompt ? { enhancedPrompt: imgData.enhancedPrompt } : {}),
            aspectRatio: imgData.aspectRatio || imageAspectRatio,
          },
          dur: finalDuration,
          modelId: selectedModel,
          createdAt: Date.now(),
        };

        const finalMessages = [...updatedWithUser, newAssistantMsg];
        void onUpdateChatMessages(targetChat.id, finalMessages);
        setImageMode(false);

        if (isDefaultChatTitle(targetChat.title) && updatedWithUser.length === 1) {
          const chatIdToTitle = targetChat.id;
          const fallbackTitle = String(imgData.title || effectiveImagePrompt).slice(0, 36);
          void onUpdateChatMessages(chatIdToTitle, finalMessages, fallbackTitle);
        }
        return;
      }

      // Multi-connector Google Workspace context fetching (only when connected & relevant)
      let gmailContext: Array<{
        from: string;
        subject: string;
        date: string;
        snippet: string;
        body: string;
        unread: boolean;
      }> = [];
      const workspaceContext: {
        calendar: Array<{
          summary: string;
          start: string;
          end: string;
          location: string;
          description: string;
        }>;
        drive: Array<{ name: string; mimeType: string; modifiedTime: string }>;
        docs: Array<{ name: string; modifiedTime: string; excerpt: string }>;
        sheets: Array<{ name: string; sheetName: string; modifiedTime: string; preview: string }>;
        slides: Array<{ name: string; slideCount: number; outline: string }>;
        contacts: Array<{ name: string; email: string; phone: string; organization: string }>;
        tasks: Array<{ title: string; notes: string; due: string; status: string }>;
        github: Array<{
          fullName: string;
          private: boolean;
          language: string;
          stargazersCount: number;
          openIssuesCount: number;
          description: string;
          htmlUrl: string;
        }>;
        notion: Array<{ title: string; object: string; url: string; excerpt: string }>;
        linear: Array<{
          identifier: string;
          title: string;
          stateName: string;
          teamKey: string;
          assigneeName: string;
          description: string;
          url: string;
        }>;
      } = {
        calendar: [],
        drive: [],
        docs: [],
        sheets: [],
        slides: [],
        contacts: [],
        tasks: [],
        github: [],
        notion: [],
        linear: [],
      };

      if (workspaceConnected || githubConnected || notionConnected || linearConnected) {
        const needGmail = workspaceConnected && connectorToggles.gmail && shouldFetchGmailContext(promptForApi);
        const needCalendar = workspaceConnected && connectorToggles.calendar && shouldFetchCalendarContext(promptForApi);
        const needDrive = workspaceConnected && connectorToggles.drive && shouldFetchDriveContext(promptForApi);
        const needDocs = workspaceConnected && connectorToggles.docs && shouldFetchDocsContext(promptForApi);
        const needSheets =
          workspaceConnected &&
          connectorToggles.sheets &&
          (forceSheetsContext || shouldFetchSheetsContext(promptForApi));
        const needSlides =
          workspaceConnected &&
          connectorToggles.slides &&
          (forceSlidesContext || shouldFetchSlidesContext(promptForApi));
        const needContacts =
          workspaceConnected &&
          connectorToggles.contacts &&
          (forceContactsContext || shouldFetchContactsContext(promptForApi));
        const needTasks = workspaceConnected && connectorToggles.tasks && shouldFetchTasksContext(promptForApi);
        const needGitHub =
          githubConnected &&
          connectorToggles.github &&
          (forceGitHubContext || shouldFetchGitHubContext(promptForApi));
        const needNotion =
          notionConnected &&
          connectorToggles.notion &&
          (forceNotionContext || shouldFetchNotionContext(promptForApi));
        const needLinear =
          linearConnected &&
          connectorToggles.linear &&
          (forceLinearContext || shouldFetchLinearContext(promptForApi));

        const activeLabels: string[] = [];
        if (needGmail) activeLabels.push('Gmail');
        if (needCalendar) activeLabels.push(lang === 'tr' ? 'Takvim' : 'Calendar');
        if (needDrive) activeLabels.push('Drive');
        if (needDocs) activeLabels.push(lang === 'tr' ? 'Dokümanlar' : 'Docs');
        if (needSheets) activeLabels.push(lang === 'tr' ? 'E-Tablolar' : 'Sheets');
        if (needSlides) activeLabels.push(lang === 'tr' ? 'Slaytlar' : 'Slides');
        if (needContacts) activeLabels.push(lang === 'tr' ? 'Kişiler' : 'Contacts');
        if (needTasks) activeLabels.push(lang === 'tr' ? 'Görevler' : 'Tasks');
        if (needGitHub) activeLabels.push('GitHub');
        if (needNotion) activeLabels.push('Notion');
        if (needLinear) activeLabels.push('Linear');

        if (activeLabels.length > 0) {
          setCheckingWorkspaceLabel(
            lang === 'tr'
              ? `${activeLabels.join(', ')} verileri okunuyor…`
              : `Reading ${activeLabels.join(', ')}…`
          );

          let sessionExpired = false;
          let githubExpired = false;
          const handleErr = (err: any) => {
            if (
              err?.code === 'GMAIL_TOKEN_EXPIRED' ||
              err?.code === 'GMAIL_AUTH_REQUIRED' ||
              err?.code === 'WORKSPACE_TOKEN_EXPIRED' ||
              err?.code === 'WORKSPACE_AUTH_REQUIRED'
            ) {
              sessionExpired = true;
            }
          };

          await Promise.race([
            Promise.all([
              needGmail
                ? (async () => {
                    try {
                      const query = buildGmailSearchQueryFromPrompt(promptForApi);
                      const fetched = await listGmailMessages({ query, maxResults: 8 });
                      gmailContext = fetched.map((m) => ({
                        from: m.from,
                        subject: m.subject,
                        date: m.date,
                        snippet: m.snippet,
                        body: m.body.slice(0, 1200),
                        unread: m.unread,
                      }));
                    } catch (err) {
                      handleErr(err);
                    }
                  })()
                : Promise.resolve(),
              needCalendar
                ? (async () => {
                    try {
                      const events = await listCalendarEvents(10);
                      workspaceContext.calendar = events.map((ev) => ({
                        summary: ev.summary,
                        start: ev.start,
                        end: ev.end,
                        location: ev.location,
                        description: ev.description.slice(0, 300),
                      }));
                    } catch (err) {
                      handleErr(err);
                    }
                  })()
                : Promise.resolve(),
              needDrive
                ? (async () => {
                    try {
                      const files = await listDriveFiles({ maxResults: 12 });
                      workspaceContext.drive = files.map((f) => ({
                        name: f.name,
                        mimeType: f.mimeType,
                        modifiedTime: f.modifiedTime,
                      }));
                    } catch (err) {
                      handleErr(err);
                    }
                  })()
                : Promise.resolve(),
              needDocs
                ? (async () => {
                    try {
                      const docs = await listGoogleDocs({ maxResults: 6 });
                      const withExcerpts = await Promise.all(
                        docs.map(async (d, idx) => {
                          let excerpt = '';
                          if (idx < 2) {
                            try {
                              excerpt = (await getGoogleDocText(d.id)).slice(0, 1200);
                            } catch {}
                          }
                          return {
                            name: d.name,
                            modifiedTime: d.modifiedTime,
                            excerpt,
                          };
                        })
                      );
                      workspaceContext.docs = withExcerpts;
                    } catch (err) {
                      handleErr(err);
                    }
                  })()
                : Promise.resolve(),
              needSheets
                ? (async () => {
                    try {
                      const sheets = await listGoogleSheets({ maxResults: 5 });
                      const enriched = await Promise.all(
                        sheets.map(async (s, idx) => {
                          let sheetName = '';
                          let preview = '';
                          if (idx < 2) {
                            try {
                              const data = await getGoogleSheetPreview(s.id);
                              sheetName = data.sheetName;
                              preview = data.preview.slice(0, 1200);
                            } catch {}
                          }
                          return {
                            name: s.name,
                            sheetName,
                            modifiedTime: s.modifiedTime,
                            preview,
                          };
                        })
                      );
                      workspaceContext.sheets = enriched;
                    } catch (err) {
                      handleErr(err);
                    }
                  })()
                : Promise.resolve(),
              needSlides
                ? (async () => {
                    try {
                      const decks = await listGoogleSlides({ maxResults: 5 });
                      const enriched = await Promise.all(
                        decks.map(async (d, idx) => {
                          let slideCount = 0;
                          let outline = '';
                          if (idx < 2) {
                            try {
                              const data = await getGoogleSlideOutline(d.id);
                              slideCount = data.slideCount;
                              outline = data.outline.slice(0, 1300);
                            } catch {}
                          }
                          return {
                            name: d.name,
                            slideCount,
                            outline,
                          };
                        })
                      );
                      workspaceContext.slides = enriched;
                    } catch (err) {
                      handleErr(err);
                    }
                  })()
                : Promise.resolve(),
              needContacts
                ? (async () => {
                    try {
                      const contacts = await listGoogleContacts({ pageSize: 25 });
                      workspaceContext.contacts = contacts.slice(0, 20).map((c) => ({
                        name: c.name,
                        email: c.email,
                        phone: c.phone,
                        organization: c.organization,
                      }));
                    } catch (err) {
                      handleErr(err);
                    }
                  })()
                : Promise.resolve(),
              needTasks
                ? (async () => {
                    try {
                      const tasks = await listGoogleTasks(15);
                      workspaceContext.tasks = tasks.map((tk) => ({
                        title: tk.title,
                        notes: tk.notes.slice(0, 200),
                        due: tk.due,
                        status: tk.status,
                      }));
                    } catch (err) {
                      handleErr(err);
                    }
                  })()
                : Promise.resolve(),
              needGitHub
                ? (async () => {
                    try {
                      const repos = await listGitHubRepos({ perPage: 15 });
                      workspaceContext.github = repos.map((r) => ({
                        fullName: r.fullName,
                        private: r.private,
                        language: r.language,
                        stargazersCount: r.stargazersCount,
                        openIssuesCount: r.openIssuesCount,
                        description: r.description,
                        htmlUrl: r.htmlUrl,
                      }));
                    } catch (err: any) {
                      if (
                        err?.code === 'GITHUB_TOKEN_EXPIRED' ||
                        err?.code === 'GITHUB_AUTH_REQUIRED'
                      ) {
                        githubExpired = true;
                      }
                    }
                  })()
                : Promise.resolve(),
              needNotion
                ? (async () => {
                    try {
                      const pages = await searchNotionPages({ pageSize: 8 });
                      const enriched = await Promise.all(
                        pages.map(async (p, idx) => {
                          let excerpt = '';
                          if (idx < 2 && p.object === 'page') {
                            try {
                              excerpt = (await getNotionPageExcerpt(p.id)).slice(0, 1200);
                            } catch {}
                          }
                          return {
                            title: p.title,
                            object: p.object,
                            url: p.url,
                            excerpt,
                          };
                        })
                      );
                      workspaceContext.notion = enriched;
                    } catch {}
                  })()
                : Promise.resolve(),
              needLinear
                ? (async () => {
                    try {
                      const issues = await listLinearIssues({ first: 14 });
                      workspaceContext.linear = issues.map((i) => ({
                        identifier: i.identifier,
                        title: i.title,
                        stateName: i.stateName,
                        teamKey: i.teamKey,
                        assigneeName: i.assigneeName || '',
                        description: (i.description || '').slice(0, 300),
                        url: i.url,
                      }));
                    } catch {}
                  })()
                : Promise.resolve(),
            ]),
            new Promise<void>((resolve) => window.setTimeout(resolve, 6_000)),
          ]);

          setCheckingWorkspaceLabel(null);
          if (sessionExpired) {
            setWorkspaceConnected(false);
            setWorkspaceEmail(null);
            showWorkspaceToast(cText.connectors.sessionExpired);
          }
          if (githubExpired) {
            setGitHubConnected(false);
            setGitHubUser(null);
            showWorkspaceToast(
              lang === 'tr'
                ? 'GitHub oturumunun süresi doldu. Bağlayıcılardan tekrar bağlan.'
                : 'GitHub session expired. Reconnect in Connectors.'
            );
          }
        }
      }

      // Include image payloads for the latest 4 messages that contain images so follow-up vision questions work cleanly
      const imageMsgIndices = new Set<number>();
      for (let i = updatedWithUser.length - 1; i >= 0 && imageMsgIndices.size < 4; i--) {
        if (updatedWithUser[i].images && updatedWithUser[i].images!.length > 0) {
          imageMsgIndices.add(i);
        }
      }

      // Include in-session PDF payloads for up to 2 recent messages so follow-up PDF questions work seamlessly
      const docMsgIndices = new Set<number>();
      for (let i = updatedWithUser.length - 1; i >= 0 && docMsgIndices.size < 2; i--) {
        if (sessionDocsByMsgIdRef.current.has(updatedWithUser[i].id)) {
          docMsgIndices.add(i);
        }
      }

      if (isStaticHostWithoutBackend()) {
        throw new Error(getStaticHostNotice(lang));
      }

      const apiMessages = updatedWithUser
        .map((m, idx) => ({
          m,
          idx,
          content: m.id === activeUserMsgId ? promptForApi : m.content,
        }))
        .filter(({ m, content }) => !(m.role === 'assistant' && isSyntheticErrorContent(content)))
        .map(({ m, idx, content }) => {
          const attachedSessionDocs = docMsgIndices.has(idx)
            ? sessionDocsByMsgIdRef.current.get(m.id)
            : undefined;
          return {
            role: m.role,
            content,
            ...(imageMsgIndices.has(idx) && m.images?.length
              ? {
                  images: m.images.map((img) => ({
                    mimeType: img.mimeType,
                    dataUrl: img.dataUrl,
                    name: img.name,
                  })),
                }
              : {}),
            ...(attachedSessionDocs && attachedSessionDocs.length > 0
              ? { documents: attachedSessionDocs }
              : {}),
          };
        });

      const MAX_CHAT_ATTEMPTS = 3;
      const requestModel: ChatModelId = isGuest ? clampModelForGuest(selectedModel) : selectedModel;
      const requestAutoSwitch = !isGuest && requestModel === 'longclaw-auto';
      const firebaseAuthToken = user
        ? await Promise.race([
            user.getIdToken().catch(() => ''),
            new Promise<string>((resolve) => window.setTimeout(() => resolve(''), 3_000)),
          ])
        : '';
      const chatRequestHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (firebaseAuthToken) {
        chatRequestHeaders.Authorization = `Bearer ${firebaseAuthToken}`;
      }
      const chatPayload = JSON.stringify({
        messages: apiMessages,
        depth: effectiveDepth,
        mode: 'chat',
        model: requestModel,
        autoSwitchModel: requestAutoSwitch,
        isGuest,
        lang,
        nowIso: new Date().toISOString(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        gmailConnected: workspaceConnected && connectorToggles.gmail,
        gmailContext,
        workspaceContext,
        modelMemories: modelMemoriesRef.current.map((m) => m.text),
        personalMemories: activeMemoryTextsRef.current,
        activePersona: activePersonaPayloadRef.current,
        projectContext: activeProjectPayloadRef.current,
      });

      const waitAbortable = (ms: number, signal: AbortSignal) =>
        new Promise<void>((resolve, reject) => {
          if (signal.aborted) {
            reject(new DOMException('Aborted', 'AbortError'));
            return;
          }
          const onAbort = () => {
            window.clearTimeout(timer);
            reject(new DOMException('Aborted', 'AbortError'));
          };
          const timer = window.setTimeout(() => {
            signal.removeEventListener('abort', onAbort);
            resolve();
          }, ms);
          signal.addEventListener('abort', onAbort, { once: true });
        });

      const isNonRetriableChatError = (err: any): boolean => {
        if (!err) return false;
        if (isMyStreamCancelled()) return true;
        if (err.nonRetriable) return true;
        const status = Number(err.httpStatus);
        if (status && [400, 401, 403, 404, 413, 422].includes(status)) return true;
        return false;
      };

      let accumulatedText = '';
      let accumulatedThoughts = '';
      let accumulatedSearches: string[] = [];
      let accumulatedSources: { url: string; title: string }[] = [];
      let accumulatedIntel: ChatIntelligenceReceipt | null = null;
      let resolvedModelId: ChatModelId = selectedModel;
      let lastAttemptError: any = null;

      for (let attempt = 1; attempt <= MAX_CHAT_ATTEMPTS; attempt++) {
        if (isMyStreamCancelled()) {
          return;
        }

        accumulatedText = '';
        accumulatedThoughts = '';
        accumulatedSearches = [];
        accumulatedSources = [];
        accumulatedIntel = null;
        resolvedModelId = selectedModel;

        stopTypewriterPacer();
        streamTargetTextRef.current = '';
        streamDisplayedLenRef.current = 0;
        streamDisplayedTextRef.current = '';
        streamDoneRef.current = false;
        setStreamingText('');
        setStreamingThoughts('');
        setStreamingSearches([]);
        setStreamingSources([]);
        setStreamingIntel(null);
        setStreamingModelId(selectedModel);

        if (attempt > 1) {
          setCheckingWorkspaceLabel(
            lang === 'tr'
              ? `Yanıt alınamadı, tekrar deneniyor (${attempt}/${MAX_CHAT_ATTEMPTS})…`
              : `Retrying automatically (${attempt}/${MAX_CHAT_ATTEMPTS})…`
          );
        }

        const parentSignal = myAbortController.signal;
        const attemptController = new AbortController();
        let attemptTimedOut = false;
        const onParentAbort = () => attemptController.abort();
        parentSignal.addEventListener('abort', onParentAbort, { once: true });

        let stallTimer: number | null = null;
        const resetStallTimer = () => {
          if (stallTimer !== null) window.clearTimeout(stallTimer);
          stallTimer = window.setTimeout(() => {
            attemptTimedOut = true;
            attemptController.abort();
          }, 58_000);
        };
        const clearStallTimer = () => {
          if (stallTimer !== null) {
            window.clearTimeout(stallTimer);
            stallTimer = null;
          }
        };

        try {
          resetStallTimer();
          const response = await fetch(apiUrl('/api/chat'), {
            method: 'POST',
            headers: chatRequestHeaders,
            signal: attemptController.signal,
            body: chatPayload,
          });
          resetStallTimer();

          if (!response.ok) {
            if (isStaticHostErrorResponse(response)) {
              const staticErr: any = new Error(getStaticHostNotice(lang));
              staticErr.nonRetriable = true;
              throw staticErr;
            }
            const errJson = await response.json().catch(() => ({}));
            const httpErr: any = new Error(errJson.error || `HTTP ${response.status}`);
            httpErr.httpStatus = response.status;
            throw httpErr;
          }

          const reader = response.body?.getReader();
          if (!reader) throw new Error(cText.readBodyError);

          const decoder = new TextDecoder();
          let buffer = '';

          const processNdjsonLine = (rawLine: string) => {
            const line = rawLine.trim();
            if (!line) return;
            try {
              const event = JSON.parse(line);
              if (event.t === 'hb') {
                return;
              } else if (event.t === 'meta' && isValidChatModel(event.model)) {
                resolvedModelId = event.model;
                setStreamingModelId(event.model);
                return;
              } else if (event.t === 'intel') {
                const nextIntel: ChatIntelligenceReceipt = {};
                if (
                  event.python &&
                  typeof event.python.code === 'string' &&
                  typeof event.python.output === 'string'
                ) {
                  nextIntel.python = {
                    code: event.python.code.slice(0, 3500),
                    output: event.python.output.slice(0, 2200),
                  };
                }
                if (event.googleGrounded === true) {
                  nextIntel.googleGrounded = true;
                  if (typeof event.googleSourceCount === 'number' && event.googleSourceCount > 0) {
                    nextIntel.googleSourceCount = event.googleSourceCount;
                  }
                }
                if (typeof event.urlsRead === 'number' && event.urlsRead > 0) {
                  nextIntel.urlsRead = event.urlsRead;
                }
                if (typeof event.projectRagPassages === 'number' && event.projectRagPassages > 0) {
                  nextIntel.projectRagPassages = event.projectRagPassages;
                  if (typeof event.projectRagDocs === 'number' && event.projectRagDocs > 0) {
                    nextIntel.projectRagDocs = event.projectRagDocs;
                  }
                }
                if (typeof event.compressedTurns === 'number' && event.compressedTurns > 0) {
                  nextIntel.compressedTurns = event.compressedTurns;
                }
                if (Object.keys(nextIntel).length > 0) {
                  accumulatedIntel = nextIntel;
                  setStreamingIntel(nextIntel);
                }
                return;
              } else if (event.t === 'ws' && Array.isArray(event.q)) {
                const qs = event.q
                  .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
                  .map((q: string) => q.trim());
                if (qs.length > 0) {
                  setCheckingWorkspaceLabel(null);
                  accumulatedSearches = Array.from(new Set([...accumulatedSearches, ...qs]));
                  setStreamingSearches(accumulatedSearches);
                }
              } else if (event.t === 'src') {
                if (Array.isArray(event.searches)) {
                  const qs = event.searches
                    .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
                    .map((q: string) => q.trim());
                  if (qs.length > 0) {
                    accumulatedSearches = Array.from(new Set([...accumulatedSearches, ...qs]));
                    setStreamingSearches(accumulatedSearches);
                  }
                }
                if (Array.isArray(event.sources)) {
                  const validSources = event.sources
                    .map((s: any) => {
                      const safeUrl = typeof s?.url === 'string' ? sanitizeSafeSourceUrl(s.url) : null;
                      const title = typeof s?.title === 'string' ? s.title.trim() : '';
                      return safeUrl ? { url: safeUrl, title: title || formatSourceHost(safeUrl) } : null;
                    })
                    .filter(
                      (s: { url: string; title: string } | null): s is { url: string; title: string } =>
                        Boolean(s)
                    );
                  if (validSources.length > 0) {
                    accumulatedSources = validSources;
                    setStreamingSources(validSources);
                  }
                }
              } else if (event.t === 'tx') {
                if (attempt > 1) setCheckingWorkspaceLabel(null);
                accumulatedText += event.x;
                streamTargetTextRef.current = accumulatedText;
                startTypewriterPacer();
              } else if (event.t === 'th') {
                if (attempt > 1) setCheckingWorkspaceLabel(null);
                accumulatedThoughts += event.x;
                setStreamingThoughts(accumulatedThoughts);
              } else if (event.t === 'err') {
                throw new Error(event.x || cText.streamError);
              }
            } catch (parseErr: any) {
              if (!(parseErr instanceof SyntaxError)) {
                throw parseErr;
              }
            }
          };

          while (true) {
            const { done, value } = await reader.read();
            resetStallTimer();
            if (done) {
              buffer += decoder.decode();
              if (buffer.trim()) {
                processNdjsonLine(buffer);
                buffer = '';
              }
              break;
            }

            buffer += decoder.decode(value, { stream: true });
            let newlineIndex: number;

            while ((newlineIndex = buffer.indexOf('\n')) >= 0) {
              const line = buffer.slice(0, newlineIndex);
              buffer = buffer.slice(newlineIndex + 1);
              processNdjsonLine(line);
            }
          }

          clearStallTimer();
          parentSignal.removeEventListener('abort', onParentAbort);

          if (!accumulatedText.trim()) {
            throw new Error(cText.noResponseFallback);
          }

          setCheckingWorkspaceLabel(null);
          lastAttemptError = null;
          break;
        } catch (rawAttemptErr: any) {
          clearStallTimer();
          parentSignal.removeEventListener('abort', onParentAbort);

          // If the stream already delivered a meaningful answer and dropped on the tail,
          // preserve the received reply instead of discarding it or failing on the final attempt.
          if (
            !isMyStreamCancelled() &&
            accumulatedText.trim().length >= 80 &&
            (attempt >= MAX_CHAT_ATTEMPTS || rawAttemptErr?.name !== 'AbortError')
          ) {
            setCheckingWorkspaceLabel(null);
            lastAttemptError = null;
            break;
          }

          const attemptErr =
            attemptTimedOut && !isMyStreamCancelled()
              ? new Error(
                  lang === 'tr'
                    ? 'Bağlantı zaman aşımına uğradı.'
                    : 'Connection timed out while waiting for a reply.'
                )
              : rawAttemptErr;

          lastAttemptError = attemptErr;
          if (isNonRetriableChatError(attemptErr) || attempt >= MAX_CHAT_ATTEMPTS) {
            setCheckingWorkspaceLabel(null);
            throw attemptErr;
          }
          setCheckingWorkspaceLabel(
            lang === 'tr'
              ? `Yanıt alınamadı, tekrar deneniyor (${attempt + 1}/${MAX_CHAT_ATTEMPTS})…`
              : `Retrying automatically (${attempt + 1}/${MAX_CHAT_ATTEMPTS})…`
          );
          await waitAbortable(attempt * 1_100, parentSignal);
        }
      }

      if (lastAttemptError) {
        throw lastAttemptError;
      }

      // Let the smooth character-by-character typewriter finish draining the tail cleanly
      streamDoneRef.current = true;
      if (
        !isMyStreamCancelled() &&
        streamDisplayedLenRef.current < streamTargetTextRef.current.length
      ) {
        if (typeof document !== 'undefined' && document.hidden) {
          streamDisplayedLenRef.current = streamTargetTextRef.current.length;
          streamDisplayedTextRef.current = streamTargetTextRef.current;
          setStreamingText(streamTargetTextRef.current);
        } else {
          await new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              window.clearTimeout(safetyTimer);
              streamDrainResolveRef.current = null;
              resolve();
            };
            const safetyTimer = window.setTimeout(() => {
              if (!isMyStreamCancelled()) {
                streamDisplayedLenRef.current = streamTargetTextRef.current.length;
                streamDisplayedTextRef.current = streamTargetTextRef.current;
                setStreamingText(streamTargetTextRef.current);
              }
              finish();
            }, 2800);
            streamDrainResolveRef.current = finish;
            startTypewriterPacer();
          });
        }
      }

      if (isMyStreamCancelled()) return;

      const finalDuration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
      const newAssistantMsg: ChatMessage = {
        id: createMessageId(),
        role: 'assistant',
        content: accumulatedText || cText.noResponseFallback,
        thoughts: accumulatedThoughts,
        ...(accumulatedSearches.length > 0 ? { searches: accumulatedSearches } : {}),
        ...(accumulatedSources.length > 0 ? { sources: accumulatedSources } : {}),
        ...(accumulatedIntel ? { intel: accumulatedIntel } : {}),
        dur: finalDuration,
        modelId: resolvedModelId,
        createdAt: Date.now(),
      };

      const finalMessages = [...updatedWithUser, newAssistantMsg];
      void onUpdateChatMessages(targetChat.id, finalMessages);

      // Auto-title in the background so the chat completes immediately without waiting for a second API round-trip
      if (isDefaultChatTitle(targetChat.title) && updatedWithUser.length === 1) {
        const chatIdToTitle = targetChat.id;
        void (async () => {
          let newTitle = displayText.slice(0, 30);
          try {
            const titleRes = await fetch(apiUrl('/api/name-chat'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userMessage: displayText,
                assistantMessage: accumulatedText,
                lang,
              }),
            });
            if (titleRes.ok) {
              const titleData = await titleRes.json();
              if (titleData.title) {
                newTitle = titleData.title;
              }
            }
          } catch {}
          if (newTitle) {
            await onRenameChat(chatIdToTitle, newTitle);
          }
        })();
      }
    } catch (err: any) {
      if (
        isMyStreamCancelled() ||
        (err?.name === 'AbortError' && myAbortController.signal.aborted)
      ) {
        return;
      }
      console.error('Chat error:', err);
      const errorMsg: ChatMessage = {
        id: createMessageId(),
        role: 'assistant',
        content: cText.chatErrorMessage(err.message || cText.connectionError),
        createdAt: Date.now(),
      };
      if (activeStreamIdRef.current === myStreamId) {
        setIsStreaming(false);
        setStreamingChatId(null);
        setBotStatusLabel(null);
        setStreamingBotTurns([]);
        setStreamingBotActions([]);
        setStreamingDeepResearch(null);
        setStreamingAgent(null);
      }
      void onUpdateChatMessages(targetChat.id, [...updatedWithUser, errorMsg]);
    } finally {
      if (activeStreamIdRef.current === myStreamId) {
        stopTypewriterPacer();
        streamTargetTextRef.current = '';
        streamDisplayedLenRef.current = 0;
        streamDisplayedTextRef.current = '';
        streamDoneRef.current = false;
        setIsStreaming(false);
        setStreamingChatId(null);
        setGeneratingImage(false);
        setCheckingWorkspaceLabel(null);
        setBotStatusLabel(null);
        setStreamingBotTurns([]);
        setStreamingBotActions([]);
        setStreamingDeepResearch(null);
        setStreamingAgent(null);
        setStreamingText('');
        setStreamingThoughts('');
        setStreamingSearches([]);
        setStreamingSources([]);
        setStreamingIntel(null);
        setStreamingModelId(null);
        abortControllerRef.current = null;
        streamingChatRef.current = null;
      }
    }
  };

  const handleRegenerate = async () => {
    if (isStreaming) return;
    const liveChat =
      (currentChatIdRef.current
        ? chatsRef.current.find((c) => c.id === currentChatIdRef.current)
        : null) || currentChat;
    if (!liveChat?.messages?.length) return;

    const msgs = [...liveChat.messages];
    while (msgs.length > 0 && msgs[msgs.length - 1].role === 'assistant') {
      msgs.pop();
    }
    const lastUser = msgs[msgs.length - 1];
    if (lastUser && lastUser.role === 'user') {
      void onUpdateChatMessages(liveChat.id, msgs);
      void handleSendMessage(lastUser.content, lastUser.images || [], {
        reuseExistingHistory: msgs,
        targetChatOverride: { ...liveChat, messages: msgs },
      });
    }
  };

  const handleSaveEditedUserMessage = (msgIndex: number) => {
    if (isStreaming) return;
    const trimmed = editingUserMsgDraft.trim();
    if (!trimmed) return;
    const liveChat =
      (currentChatIdRef.current
        ? chatsRef.current.find((c) => c.id === currentChatIdRef.current)
        : null) || currentChat;
    if (!liveChat?.messages?.length || msgIndex < 0 || msgIndex >= liveChat.messages.length) return;
    const targetMsg = liveChat.messages[msgIndex];
    if (!targetMsg || targetMsg.role !== 'user') return;

    const updatedUserMsg: ChatMessage = {
      ...targetMsg,
      content: trimmed,
    };
    const truncatedHistory = [...liveChat.messages.slice(0, msgIndex), updatedUserMsg];
    setEditingUserMsgId(null);
    setEditingUserMsgDraft('');
    void onUpdateChatMessages(liveChat.id, truncatedHistory);
    void handleSendMessage(trimmed, targetMsg.images || [], {
      reuseExistingHistory: truncatedHistory,
      targetChatOverride: { ...liveChat, messages: truncatedHistory },
    });
  };

  const optimizeImageFile = (file: File): Promise<AttachedImage> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image file'));
      reader.onload = () => {
        const originalDataUrl = String(reader.result || '');
        if (!originalDataUrl.startsWith('data:image/')) {
          reject(new Error('Unsupported image format'));
          return;
        }

        const img = new Image();
        img.onerror = () => {
          // Fallback to original dataUrl if browser cannot draw into canvas (e.g. certain GIFs)
          if (originalDataUrl.length < 350_000) {
            resolve({
              id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              name: file.name || 'image',
              mimeType: file.type || 'image/jpeg',
              dataUrl: originalDataUrl,
            });
          } else {
            reject(new Error('Could not process image'));
          }
        };
        img.onload = () => {
          const MAX_SIDE = 1280;
          let { width, height } = img;
          if (width > MAX_SIDE || height > MAX_SIDE) {
            const scale = MAX_SIDE / Math.max(width, height);
            width = Math.max(1, Math.round(width * scale));
            height = Math.max(1, Math.round(height * scale));
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas unavailable'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);

          const isPngWithTransparency = file.type === 'image/png' && file.size < 250_000;
          const targetMime = isPngWithTransparency ? 'image/png' : 'image/jpeg';
          let dataUrl = canvas.toDataURL(targetMime, 0.84);

          // If still large, compress gently to stay crisp and lightweight for chat + Firestore
          if (dataUrl.length > 260_000) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          }

          resolve({
            id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name || 'image.jpg',
            mimeType: dataUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
            dataUrl,
          });
        };
        img.src = originalDataUrl;
      };
      reader.readAsDataURL(file);
    });
  };

  const processIncomingFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;

    const imageFiles = list.filter((f) => f.type.startsWith('image/'));
    const pdfFiles = list.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    const textFiles = list.filter(
      (f) =>
        !f.type.startsWith('image/') &&
        f.type !== 'application/pdf' &&
        !f.name.toLowerCase().endsWith('.pdf')
    );

    if (imageFiles.length > 0) {
      const remainingSlots = Math.max(0, 4 - attachedImages.length);
      if (remainingSlots === 0) {
        showWorkspaceToast(
          lang === 'tr' ? 'En fazla 4 görsel ekleyebilirsin.' : 'You can attach up to 4 images.'
        );
      } else {
        const toProcess = imageFiles.slice(0, remainingSlots);
        const processed: AttachedImage[] = [];
        for (const f of toProcess) {
          try {
            const optimized = await optimizeImageFile(f);
            processed.push(optimized);
          } catch {
            showWorkspaceToast(
              lang === 'tr'
                ? `"${f.name}" görseli eklenemedi.`
                : `Could not attach image "${f.name}".`
            );
          }
        }
        if (processed.length > 0) {
          setAttachedImages((prev) => [...prev, ...processed].slice(0, 4));
          setImageMode(false);
          textareaRef.current?.focus();
        }
      }
    }

    if (pdfFiles.length > 0) {
      const MAX_PDF_BYTES = 6 * 1024 * 1024;
      const remainingPdfSlots = Math.max(0, 2 - attachedDocs.length);
      if (remainingPdfSlots === 0) {
        showWorkspaceToast(
          lang === 'tr' ? 'En fazla 2 PDF ekleyebilirsin.' : 'You can attach up to 2 PDFs.'
        );
      } else {
        const toProcess = pdfFiles.slice(0, remainingPdfSlots);
        const processedDocs: Array<{
          id: string;
          name: string;
          mimeType: 'application/pdf';
          dataUrl: string;
          sizeBytes: number;
        }> = [];
        for (const f of toProcess) {
          if (f.size > MAX_PDF_BYTES) {
            showWorkspaceToast(
              lang === 'tr'
                ? `"${f.name}" 6 MB sınırını aşıyor.`
                : `"${f.name}" exceeds the 6 MB PDF limit.`
            );
            continue;
          }
          try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => reject(new Error('Read failed'));
              reader.readAsDataURL(f);
            });
            if (dataUrl.startsWith('data:application/pdf')) {
              processedDocs.push({
                id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                name: f.name || 'document.pdf',
                mimeType: 'application/pdf',
                dataUrl,
                sizeBytes: f.size,
              });
            }
          } catch {
            showWorkspaceToast(
              lang === 'tr'
                ? `"${f.name}" PDF dosyası okunamadı.`
                : `Could not read PDF "${f.name}".`
            );
          }
        }
        if (processedDocs.length > 0) {
          setAttachedDocs((prev) => [...prev, ...processedDocs].slice(0, 2));
          setImageMode(false);
          textareaRef.current?.focus();
        }
      }
    }

    for (const file of textFiles) {
      const reader = new FileReader();
      reader.onload = () => {
        const fileContent = String(reader.result || '').slice(0, 30000);
        const snippet = `[${cText.fileLabel}: ${file.name}]\n\`\`\`\n${fileContent}\n\`\`\`\n\n`;
        setInputMessage((prev) => snippet + prev);
        if (textareaRef.current) {
          textareaRef.current.focus();
        }
      };
      reader.readAsText(file);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void processIncomingFiles(e.target.files);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleTextareaPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedImages: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) pastedImages.push(file);
      }
    }
    if (pastedImages.length > 0) {
      e.preventDefault();
      void processIncomingFiles(pastedImages);
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    const ok = await copyTextReliable(text);
    if (ok) {
      setCopiedMessageId(id);
      setTimeout(() => setCopiedMessageId(null), 1600);
    }
  };

  // Folder lookup, all unique tags, and filtered chats list
  const folderById = new Map(folders.map((f) => [f.id, f]));
  const allChatTags = Array.from(
    new Set(chats.flatMap((c) => (Array.isArray(c.tags) ? c.tags : [])))
  ).sort((a, b) => a.localeCompare(b));
  const organizerChat = organizerChatId
    ? chats.find((c) => c.id === organizerChatId) || null
    : null;
  const activeChatFolder = currentChat?.folderId
    ? folderById.get(currentChat.folderId) || null
    : null;
  const editingProjectFolder = editingProjectFolderId
    ? folderById.get(editingProjectFolderId) || null
    : null;
  const activeProjectInstructions = activeChatFolder?.instructions?.trim() || '';
  const activeProjectDocs = activeChatFolder?.docs || [];
  activeProjectPayloadRef.current =
    activeChatFolder && (activeProjectInstructions || activeProjectDocs.length > 0)
      ? {
          name: activeChatFolder.name,
          ...(activeProjectInstructions ? { instructions: activeProjectInstructions } : {}),
          ...(activeProjectDocs.length > 0
            ? {
                docs: activeProjectDocs.map((d) => ({
                  name: d.name,
                  content: d.content,
                })),
              }
            : {}),
        }
      : null;

  const filteredChats = chats
    .filter((c) => {
      if (activeFolderFilter !== 'all' && (c.folderId || '') !== activeFolderFilter) {
        return false;
      }
      if (activeTagFilter && !(c.tags || []).includes(activeTagFilter)) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      const tagQ = q.replace(/^#/, '');
      const matchTitle = c.title?.toLowerCase().includes(q);
      const matchContent = c.messages?.some((m) => m.content.toLowerCase().includes(q));
      const matchTags = (c.tags || []).some((tag) => tag.toLowerCase().includes(tagQ));
      const folderName = c.folderId ? folderById.get(c.folderId)?.name : '';
      const matchFolder = !!folderName && folderName.toLowerCase().includes(q);
      return matchTitle || matchContent || matchTags || matchFolder;
    })
    .sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0));

  return (
    <div
      onTouchStart={handleRootTouchStart}
      onTouchEnd={handleRootTouchEnd}
      className="canvas-tactile flex h-[100dvh] w-full overflow-hidden bg-[var(--bg)] text-[var(--tx)]"
    >
      {/* Sidebar Overlay on mobile */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[2px] md:hidden"
          onClick={() => onSetMobileMenuOpen(false)}
        />
      )}

      {/* Screen Edge Glow — active strictly during Agent Mode */}
      <ScreenEdgeGlow
        mode={(streamingAgent || proactiveCheckingNow ? 'agent' : 'idle') as EdgeGlowMode}
        zIndexClass="z-[72]"
      />

      {/* Architectural Sidebar */}
      <aside
        className={`sidebar-3d fixed md:static inset-y-0 left-0 z-40 h-full shrink-0 overflow-hidden border-[var(--bd)] transition-transform md:transition-[width,opacity,transform] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform w-[82vw] max-w-[288px] md:w-[264px] border-r ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } md:translate-x-0 ${
          sidebarOpen
            ? 'md:w-[264px] md:border-r md:opacity-100'
            : 'md:w-0 md:border-r-0 md:opacity-0 md:pointer-events-none'
        }`}
      >
        <div className="w-[82vw] max-w-[288px] md:w-[264px] h-full flex flex-col px-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-[max(0.875rem,env(safe-area-inset-bottom))] gap-3">
          {/* Brand Header + Collapse */}
          <div className="flex items-center justify-between px-1 py-0.5">
            <button
              onClick={onBackToLanding}
              className="flex items-center gap-2 font-space font-semibold text-[15px] tracking-[-0.02em] text-[var(--tx)] hover:opacity-75 transition-opacity cursor-pointer"
              title={cText.backToLandingTitle}
            >
              <LongclawLogo className="w-[21px] h-[21px] text-[var(--tx)]" />
              <span>Longclaw</span>
            </button>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={onToggleSidebar}
                className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)]/70 transition-colors cursor-pointer"
                aria-label={cText.hideSidebar}
                title={`${cText.hideSidebar} (${modKey}+B)`}
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
              <button
                onClick={() => onSetMobileMenuOpen(false)}
                className="md:hidden w-8 h-8 flex items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)]/70 transition-colors cursor-pointer"
                aria-label={cText.closeMenuAria}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Primary Action + Always-Visible Search + Direct Workspace Tools */}
          <div className="space-y-2 pb-3 border-b border-[var(--bd)] shrink-0">
            <button
              onClick={() => {
                onNewChat();
                onSetMobileMenuOpen(false);
              }}
              title={`${cText.newChatTitle} (${modKey}+K)`}
              className="btn-3d-primary w-full flex items-center justify-between py-2.5 px-3.5 rounded-xl font-medium text-[13px] cursor-pointer whitespace-nowrap"
            >
              <span className="flex items-center gap-2">
                <SquarePen className="w-3.5 h-3.5 shrink-0" />
                <span>{cText.newChatTitle}</span>
              </span>
              <span className="hidden sm:inline text-[10.5px] tabular-nums opacity-65">
                {modKey}K
              </span>
            </button>

            {/* Always-Visible Sidebar Search */}
            <div className="space-y-1.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder={cText.searchPlaceholder}
                  title={cText.searchTitle}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && searchQuery) {
                      setSearchQuery('');
                    } else if (e.key === 'Enter' && searchQuery.trim().length >= 2) {
                      e.preventDefault();
                      setCommandPaletteInitialQuery(searchQuery.trim());
                      setCommandPaletteOpen(true);
                    }
                  }}
                  className="well-3d w-full rounded-xl pl-8.5 pr-7 py-1.5 text-base md:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={lang === 'tr' ? 'Aramayı temizle' : 'Clear search'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {searchQuery.trim().length >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    setCommandPaletteInitialQuery(searchQuery.trim());
                    setCommandPaletteOpen(true);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] text-[var(--editorial-accent)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {lang === 'tr'
                        ? 'Tüm yanıtlarda anlamsal ara'
                        : 'Search answers by meaning'}
                    </span>
                  </span>
                  <span className="text-[10.5px] font-mono opacity-70 shrink-0">↵</span>
                </button>
              )}
            </div>

            {/* Core Workspace Shortcuts (Clean Top 2 + Progressive Disclosure) */}
            <div className="space-y-0.5 pt-0.5">
              {/* 1. Proactive Multi-Source Agent Mode (3-lines bar) */}
              <button
                type="button"
                onClick={() => {
                  setProactiveAgentOpen(true);
                  if (proactiveAgentConfig.unreadAlertCount > 0) {
                    updateProactiveAgentConfig({ unreadAlertCount: 0 });
                  }
                  onSetMobileMenuOpen(false);
                }}
                className={`w-full min-h-[42px] md:min-h-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] md:text-xs font-medium transition-colors cursor-pointer ${
                  proactiveAgentConfig.unreadAlertCount > 0 || proactiveAgentConfig.enabled
                    ? 'bg-[var(--surf)] text-[var(--tx)] hover:bg-[var(--surf-hover)]'
                    : 'text-[var(--tx)]/90 hover:text-[var(--tx)] hover:bg-[var(--card)]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Bot
                    className={`w-4 h-4 md:w-3.5 md:h-3.5 shrink-0 ${
                      proactiveAgentConfig.unreadAlertCount > 0 || proactiveAgentConfig.enabled
                        ? 'text-[var(--tx)]'
                        : 'text-[var(--mut)]'
                    }`}
                  />
                  <span className="truncate">
                    {lang === 'tr' ? 'Ajan Modu' : 'Agent Mode'}
                  </span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] shrink-0 tabular-nums ${
                    proactiveAgentConfig.unreadAlertCount > 0
                      ? 'text-[var(--tx)] font-semibold'
                      : proactiveAgentConfig.enabled
                        ? 'text-[var(--tx)] font-medium'
                        : 'text-[var(--mut)]'
                  }`}
                >
                  {proactiveCheckingNow ? (
                    <Loader2 className="w-3 h-3 animate-spin text-[var(--tx)]" />
                  ) : proactiveAgentConfig.unreadAlertCount > 0 ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--tx)] animate-pulse" />
                      <OdometerNumber value={proactiveAgentConfig.unreadAlertCount} />
                      <span>{lang === 'tr' ? 'uyarı' : 'alert'}</span>
                    </>
                  ) : proactiveAgentConfig.enabled && (workspaceConnected || githubConnected) ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--tx)]" />
                      <TextMorph text={lang === 'tr' ? 'Aktif' : 'Active'} />
                    </>
                  ) : proactiveAgentConfig.enabled ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--tx)]/50" />
                      <TextMorph text={lang === 'tr' ? 'Bağla' : 'Connect'} />
                    </>
                  ) : (
                    <TextMorph text={lang === 'tr' ? 'Kapalı' : 'Off'} />
                  )}
                </span>
              </button>

              {/* 2. Connectors */}
              <button
                type="button"
                onClick={() => {
                  openConnectors(
                    workspaceConnected
                      ? 'gmail'
                      : githubConnected
                        ? 'github'
                        : notionConnected
                          ? 'notion'
                          : linearConnected
                            ? 'linear'
                            : 'gmail'
                  );
                  onSetMobileMenuOpen(false);
                }}
                className="w-full min-h-[42px] md:min-h-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] md:text-xs font-medium text-[var(--tx)]/85 hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ConnectorsIcon className="w-4 h-4 md:w-3.5 md:h-3.5 text-[var(--mut)] shrink-0" />
                  <span className="truncate">{cText.connectors.title}</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] shrink-0 tabular-nums ${
                    anyConnectorConnected
                      ? 'text-[var(--tx)] font-medium'
                      : 'text-[var(--mut)]'
                  }`}
                >
                  {anyConnectorConnected && <span className="w-1.5 h-1.5 rounded-full bg-[var(--tx)]" />}
                  {anyConnectorConnected ? (
                    <OdometerNumber value={enabledConnectorCount} suffix="/11" />
                  ) : (
                    <span>11</span>
                  )}
                </span>
              </button>

              {/* Progressive Disclosure for Secondary Workspace Tools */}
              <button
                type="button"
                onClick={toggleSidebarMoreTools}
                aria-expanded={sidebarMoreToolsOpen}
                className="w-full min-h-[40px] md:min-h-0 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-[12px] md:text-[11.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Blocks className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {lang === 'tr' ? 'Çalışma Alanı Araçları' : 'Workspace Tools'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  {(activeScheduledCount > 0 || activePersona || !hasSeenRelease14) &&
                    !sidebarMoreToolsOpen && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--editorial-accent)]" />
                    )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      sidebarMoreToolsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              <AnimatePresence initial={false}>
                {sidebarMoreToolsOpen && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden pl-2 space-y-0.5"
                  >
                    {onOpenCodeSpace && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenCodeSpace();
                          onSetMobileMenuOpen(false);
                        }}
                        className="w-full min-h-[40px] md:min-h-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] md:text-xs font-medium text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Code2 className="w-3.5 h-3.5 text-[var(--code-accent)] shrink-0" />
                          <span className="truncate">LongClaw Code</span>
                        </span>
                        <span className="text-[11px] font-medium text-[var(--code-accent)] shrink-0">
                          {lang === 'tr' ? 'Stüdyo' : 'Studio'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        openPromptLibrary(null, null);
                        onSetMobileMenuOpen(false);
                      }}
                      className="w-full min-h-[40px] md:min-h-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] md:text-xs font-medium text-[var(--tx)]/85 hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <BookMarked className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                        <span className="truncate">
                          {lang === 'tr' ? 'İstem Kütüphanesi' : 'Prompt Library'}
                        </span>
                      </span>
                      <OdometerNumber
                        value={savedPrompts.length}
                        className="text-[11px] shrink-0 text-[var(--mut)]"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        openPersonalization('memory', null);
                        onSetMobileMenuOpen(false);
                      }}
                      className="w-full min-h-[40px] md:min-h-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] md:text-xs font-medium text-[var(--tx)]/85 hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Brain
                          className={`w-3.5 h-3.5 shrink-0 ${
                            activePersona || activeMemoryTexts.length > 0
                              ? 'text-[var(--editorial-accent)]'
                              : 'text-[var(--mut)]'
                          }`}
                        />
                        <span className="truncate">
                          {lang === 'tr' ? 'Hafıza ve Kişilik' : 'Memory & Personas'}
                        </span>
                      </span>
                      <span className="text-[11px] shrink-0 text-[var(--mut)] truncate max-w-[92px]">
                        {activePersona ? (
                          activePersona.name
                        ) : (
                          <OdometerNumber value={activeMemoryTexts.length} />
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        openScheduledChats('');
                        onSetMobileMenuOpen(false);
                      }}
                      className="w-full min-h-[40px] md:min-h-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] md:text-xs font-medium text-[var(--tx)]/85 hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <CalendarClock className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                        <span className="truncate">
                          {lang === 'tr' ? 'Zamanlanmış Görevler' : 'Scheduled Tasks'}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] shrink-0 tabular-nums text-[var(--mut)]">
                        {runningScheduledIds.length > 0 && (
                          <Loader2 className="w-3 h-3 text-[var(--tx)] animate-spin shrink-0" />
                        )}
                        <OdometerNumber value={activeScheduledCount} />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        openReleaseNotes();
                        onSetMobileMenuOpen(false);
                      }}
                      className="w-full min-h-[40px] md:min-h-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] md:text-xs font-medium text-[var(--tx)]/85 hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
                        <span className="truncate">
                          {lang === 'tr' ? '1.5 Yenilikleri' : 'What’s New · 1.5'}
                        </span>
                      </span>
                      {!hasSeenRelease14 && (
                        <span className="text-[10.5px] font-semibold text-[var(--editorial-accent)] shrink-0">
                          {lang === 'tr' ? 'Yeni' : 'New'}
                        </span>
                      )}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Chats List + Folders & Tags */}
          <div className="scroll-touch-smooth flex-1 overflow-y-auto space-y-3 pr-0.5">
            {/* Compact Projects Strip */}
            <div className="space-y-1">
              <div className="flex items-center justify-between px-2 pt-0.5">
                <span className="text-[11px] font-medium text-[var(--mut)]/90 select-none">
                  {lang === 'tr' ? 'Projeler' : 'Projects'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingFolderInSidebar((prev) => !prev);
                    setSidebarNewFolderName('');
                  }}
                  className="w-6 h-6 sm:w-5 sm:h-5 rounded-md flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                  title={lang === 'tr' ? 'Yeni proje çalışma alanı' : 'New project workspace'}
                  aria-label={lang === 'tr' ? 'Yeni proje çalışma alanı' : 'New project workspace'}
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>

              {creatingFolderInSidebar && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!sidebarNewFolderName.trim()) return;
                    await handleCreateFolder(sidebarNewFolderName, sidebarNewFolderColor);
                    setSidebarNewFolderName('');
                    setCreatingFolderInSidebar(false);
                  }}
                  className="p-2 rounded-xl bg-[var(--card)] border border-[var(--bd)] space-y-2"
                >
                  <input
                    type="text"
                    value={sidebarNewFolderName}
                    onChange={(e) => setSidebarNewFolderName(e.target.value)}
                    maxLength={48}
                    autoFocus
                    placeholder={lang === 'tr' ? 'Proje adı…' : 'Project name…'}
                    className="w-full h-8 sm:h-7 px-2 rounded-lg bg-[var(--bg)] border border-[var(--bd)] text-sm sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none focus:border-[var(--editorial-accent)]"
                  />
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1">
                      {FOLDER_COLORS.map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => setSidebarNewFolderColor(col)}
                          className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                            FOLDER_COLOR_SWATCH[col].dot
                          } ${
                            sidebarNewFolderColor === col
                              ? 'ring-2 ring-offset-1 ring-offset-[var(--card)] ring-[var(--tx)] scale-110'
                              : 'opacity-70 hover:opacity-100'
                          }`}
                          aria-label={col}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setCreatingFolderInSidebar(false);
                          setSidebarNewFolderName('');
                        }}
                        className="p-1 text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                        aria-label={lang === 'tr' ? 'İptal' : 'Cancel'}
                      >
                        <X className="w-3 h-3" />
                      </button>
                      <button
                        type="submit"
                        disabled={!sidebarNewFolderName.trim()}
                        className="h-6 px-2 rounded-md bg-[var(--tx)] text-[var(--bg)] text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                      >
                        {lang === 'tr' ? 'Ekle' : 'Add'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {folders.length > 0 && (
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveFolderFilter('all')}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs transition-colors cursor-pointer ${
                      activeFolderFilter === 'all'
                        ? 'bg-[var(--card)] text-[var(--tx)] font-semibold border border-[var(--bd)]/75'
                        : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]/60 border border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Folder className="w-3.5 h-3.5 shrink-0 opacity-75" />
                      <span className="truncate">
                        {lang === 'tr' ? 'Tüm sohbetler' : 'All chats'}
                      </span>
                    </span>
                    <span className="text-[11px] tabular-nums opacity-75 shrink-0">
                      {chats.length}
                    </span>
                  </button>

                  {folders.map((folder) => {
                    const isSelected = activeFolderFilter === folder.id;
                    const isEditingThis = editingFolderId === folder.id;
                    const swatch =
                      FOLDER_COLOR_SWATCH[folder.color] || FOLDER_COLOR_SWATCH.stone;
                    const count = chats.filter((c) => c.folderId === folder.id).length;
                    const docCount = folder.docs?.length || 0;
                    const hasProjectSetup = Boolean(folder.instructions?.trim()) || docCount > 0;

                    return (
                      <div
                        key={folder.id}
                        onClick={() => {
                          if (!isEditingThis) {
                            setActiveFolderFilter(isSelected ? 'all' : folder.id);
                          }
                        }}
                        className={`group relative flex items-center justify-between gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--card)] text-[var(--tx)] font-semibold border border-[var(--bd)]/75'
                            : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]/60 border border-transparent'
                        }`}
                      >
                        {isEditingThis ? (
                          <div
                            className="flex items-center gap-1 w-full"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              value={editFolderName}
                              onChange={(e) => setEditFolderName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  void handleRenameFolder(folder, editFolderName);
                                  setEditingFolderId(null);
                                } else if (e.key === 'Escape') {
                                  setEditingFolderId(null);
                                }
                              }}
                              autoFocus
                              maxLength={48}
                              className="flex-1 bg-[var(--bg)] border border-[var(--bd)] px-2 py-0.5 rounded-md text-xs text-[var(--tx)] outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                void handleRenameFolder(folder, editFolderName);
                                setEditingFolderId(null);
                              }}
                              className="p-1 text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingFolderId(null)}
                              className="p-1 text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-2 min-w-0 flex-1">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${swatch.dot}`} />
                              <span className="truncate">{folder.name}</span>
                              {hasProjectSetup && (
                                <BookOpen
                                  className="w-3 h-3 shrink-0 text-[var(--editorial-accent)] opacity-80"
                                  aria-hidden="true"
                                />
                              )}
                            </span>

                            <span className="hidden sm:inline text-[11px] tabular-nums opacity-70 shrink-0 group-hover:opacity-0 transition-opacity">
                              {count}
                            </span>

                            <div
                              className={`flex items-center gap-0.5 shrink-0 sm:absolute sm:right-1 sm:top-1/2 sm:-translate-y-1/2 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity sm:pl-4 sm:pr-0.5 sm:rounded-r-xl ${
                                isSelected
                                  ? 'sm:bg-gradient-to-l sm:from-[var(--card)] sm:via-[var(--card)] sm:to-transparent'
                                  : 'sm:bg-gradient-to-l sm:from-[var(--surf)] sm:via-[var(--surf)] sm:to-transparent'
                              }`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => setEditingProjectFolderId(folder.id)}
                                className={`p-1.5 sm:p-1 rounded-md transition-colors cursor-pointer ${
                                  hasProjectSetup
                                    ? 'text-[var(--editorial-accent)] hover:bg-[var(--surf-hover)]'
                                    : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)]'
                                }`}
                                title={
                                  lang === 'tr'
                                    ? 'Proje kuralları ve dokümanları'
                                    : 'Project rules & docs'
                                }
                              >
                                <BookOpen className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingFolderId(folder.id);
                                  setEditFolderName(folder.name);
                                }}
                                className="p-1.5 sm:p-1 rounded-md text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)] cursor-pointer"
                                title={lang === 'tr' ? 'Projeyi yeniden adlandır' : 'Rename project'}
                              >
                                <Pencil className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (armedDeleteFolderId === folder.id) {
                                    setArmedDeleteFolderId(null);
                                    void handleDeleteFolder(folder.id);
                                  } else {
                                    setArmedDeleteFolderId(folder.id);
                                    window.setTimeout(() => {
                                      setArmedDeleteFolderId((curr) =>
                                        curr === folder.id ? null : curr
                                      );
                                    }, 3200);
                                  }
                                }}
                                className={`p-1.5 sm:p-1 rounded-md transition-colors cursor-pointer ${
                                  armedDeleteFolderId === folder.id
                                    ? 'bg-rose-600 text-white'
                                    : 'text-[var(--mut)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-[var(--surf-hover)]'
                                }`}
                                title={
                                  armedDeleteFolderId === folder.id
                                    ? lang === 'tr'
                                      ? 'Silmek için tekrar tıkla'
                                      : 'Click again to delete'
                                    : lang === 'tr'
                                      ? 'Projeyi sil'
                                      : 'Delete project'
                                }
                              >
                                {armedDeleteFolderId === folder.id ? (
                                  <Check className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                )}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Tag Filter Strip (only shown when chats have tags) */}
            {allChatTags.length > 0 && (
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between px-2">
                  <span className="text-[11px] font-medium text-[var(--mut)]/90 select-none">
                    {lang === 'tr' ? 'Etiketler' : 'Tags'}
                  </span>
                  {activeTagFilter && (
                    <button
                      type="button"
                      onClick={() => setActiveTagFilter(null)}
                      className="text-[10.5px] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                    >
                      {lang === 'tr' ? 'Temizle' : 'Clear'}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1 px-1">
                  {allChatTags.slice(0, 12).map((tag) => {
                    const isSelected = activeTagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setActiveTagFilter(isSelected ? null : tag)}
                        className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--tx)] text-[var(--bg)]'
                            : 'bg-[var(--card)]/75 text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] border border-[var(--bd)]/65'
                        }`}
                      >
                        <span className="opacity-65">#</span>
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {filteredChats.length === 0 ? (
              <div className="text-center py-8 px-2 space-y-2 text-xs text-[var(--mut)]">
                <p>
                  {searchQuery || activeFolderFilter !== 'all' || activeTagFilter
                    ? cText.noResults
                    : cText.noChatsYet}
                </p>
                {(activeFolderFilter !== 'all' || activeTagFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFolderFilter('all');
                      setActiveTagFilter(null);
                    }}
                    className="text-[11.5px] font-medium text-[var(--tx)] underline underline-offset-2 hover:opacity-75 cursor-pointer"
                  >
                    {lang === 'tr' ? 'Filtreleri sıfırla' : 'Reset filters'}
                  </button>
                )}
              </div>
            ) : (
              (() => {
                const pinnedChats = filteredChats.filter((c) => c.pin);
                const recentChats = filteredChats.filter((c) => !c.pin);
                const sections = [
                  ...(pinnedChats.length > 0
                    ? [
                        {
                          id: 'pinned',
                          label: lang === 'tr' ? 'Sabitlenenler' : 'Pinned',
                          items: pinnedChats,
                        },
                      ]
                    : []),
                  ...(recentChats.length > 0
                    ? [
                        {
                          id: 'recent',
                          label: lang === 'tr' ? 'Son sohbetler' : 'Recent',
                          items: recentChats,
                        },
                      ]
                    : []),
                ];

                const renderChatRow = (c: ChatSession) => {
                  const isActive = c.id === currentChat?.id;
                  const isEditing = editingTitleId === c.id;

                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        onSelectChat(c.id);
                        onSetMobileMenuOpen(false);
                      }}
                      className={`group relative flex items-center gap-2 px-2.5 py-2 md:py-1.5 min-h-[38px] md:min-h-0 rounded-xl text-[13px] cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[var(--card)] text-[var(--tx)] font-semibold shadow-[0_1px_2px_rgba(28,27,25,0.05)] border border-[var(--bd)]/75'
                          : 'text-[var(--mut)] hover:bg-[var(--card)]/65 hover:text-[var(--tx)] font-normal border border-transparent'
                      }`}
                    >
                      {isEditing ? (
                        <div
                          className="flex items-center gap-1.5 w-full"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={editTitleInput}
                            onChange={(e) => setEditTitleInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                onRenameChat(c.id, editTitleInput);
                                setEditingTitleId(null);
                              } else if (e.key === 'Escape') {
                                setEditingTitleId(null);
                              }
                            }}
                            autoFocus
                            className="flex-1 bg-[var(--bg)] border border-[var(--bd)] px-2 py-1 rounded-lg text-base md:text-xs text-[var(--tx)] outline-none focus:border-[var(--tx)]/40"
                          />
                          <button
                            onClick={() => {
                              onRenameChat(c.id, editTitleInput);
                              setEditingTitleId(null);
                            }}
                            className="p-1.5 text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingTitleId(null)}
                            className="p-1.5 text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          {(() => {
                            const chatFolder = c.folderId ? folderById.get(c.folderId) : null;
                            const folderSwatch = chatFolder
                              ? FOLDER_COLOR_SWATCH[chatFolder.color] || FOLDER_COLOR_SWATCH.stone
                              : null;
                            const rowTags = Array.isArray(c.tags) ? c.tags : [];
                            return (
                              <div className="flex-1 min-w-0 pr-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {c.pin && (
                                    <Pin className="w-3 h-3 text-[var(--editorial-accent)] shrink-0" />
                                  )}
                                  {activeFolderFilter === 'all' && folderSwatch && (
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${folderSwatch.dot}`}
                                      title={chatFolder?.name}
                                    />
                                  )}
                                  <span className="truncate">{formatChatTitle(c.title)}</span>
                                </div>
                                {rowTags.length > 0 && (
                                  <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[var(--mut)] font-normal truncate">
                                    {rowTags.slice(0, 2).map((tag) => (
                                      <span key={tag} className="truncate">
                                        #{tag}
                                      </span>
                                    ))}
                                    {rowTags.length > 2 && <span>+{rowTags.length - 2}</span>}
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          <div
                            className={`items-center gap-0.5 shrink-0 transition-opacity md:absolute md:right-1 md:top-1/2 md:-translate-y-1/2 md:pl-4 md:pr-0.5 md:rounded-r-xl ${
                              isActive
                                ? 'flex opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 md:bg-gradient-to-l md:from-[var(--card)] md:via-[var(--card)] md:to-transparent'
                                : 'hidden md:flex md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 md:bg-gradient-to-l md:from-[var(--surf)] md:via-[var(--surf)] md:to-transparent'
                            }`}
                          >
                            {onUpdateChatMeta && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOrganizerChatId(c.id);
                                }}
                                className={`p-2 md:p-1 rounded-lg hover:bg-[var(--surf-hover)] cursor-pointer ${
                                  c.folderId || (c.tags && c.tags.length > 0)
                                    ? 'text-[var(--tx)]'
                                    : 'text-[var(--mut)] hover:text-[var(--tx)]'
                                }`}
                                title={lang === 'tr' ? 'Klasör ve etiketler' : 'Folder & tags'}
                              >
                                <Tag className="w-3.5 h-3.5 md:w-3 md:h-3" />
                              </button>
                            )}

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onTogglePinChat(c.id);
                              }}
                              className={`p-2 md:p-1 rounded-lg hover:bg-[var(--surf-hover)] cursor-pointer ${
                                c.pin ? 'text-[var(--editorial-accent)]' : 'text-[var(--mut)] hover:text-[var(--tx)]'
                              }`}
                              title={c.pin ? cText.unpinTitle : cText.pinTitle}
                            >
                              <Pin className="w-3.5 h-3.5 md:w-3 md:h-3" />
                            </button>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingTitleId(c.id);
                                setEditTitleInput(formatChatTitle(c.title));
                              }}
                              className="p-2 md:p-1 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)] cursor-pointer"
                              title={cText.renameTitle}
                            >
                              <Pencil className="w-3.5 h-3.5 md:w-3 md:h-3" />
                            </button>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (deleteArmTimerRef.current !== null) {
                                  window.clearTimeout(deleteArmTimerRef.current);
                                  deleteArmTimerRef.current = null;
                                }
                                if (armedDeleteChatId === c.id) {
                                  setArmedDeleteChatId(null);
                                  handleDeleteChatSafe(c.id);
                                } else {
                                  setArmedDeleteChatId(c.id);
                                  deleteArmTimerRef.current = window.setTimeout(() => {
                                    deleteArmTimerRef.current = null;
                                    setArmedDeleteChatId((curr) => (curr === c.id ? null : curr));
                                  }, 3500);
                                }
                              }}
                              className={`p-2 md:p-1 rounded-md transition-colors cursor-pointer ${
                                armedDeleteChatId === c.id
                                  ? 'bg-rose-600 text-white'
                                  : 'text-[var(--mut)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-[var(--surf-hover)]'
                              }`}
                              title={
                                armedDeleteChatId === c.id
                                  ? lang === 'tr'
                                    ? 'Silmek için tekrar tıkla'
                                    : 'Click again to delete'
                                  : cText.deleteTitle
                              }
                              aria-label={
                                armedDeleteChatId === c.id
                                  ? lang === 'tr'
                                    ? 'Silmeyi onayla'
                                    : 'Confirm delete'
                                  : cText.deleteTitle
                              }
                            >
                              {armedDeleteChatId === c.id ? (
                                <Check className="w-3.5 h-3.5 md:w-3 md:h-3" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5 md:w-3 md:h-3" />
                              )}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                };

                return sections.map((section) => (
                  <div key={section.id} className="space-y-1">
                    {pinnedChats.length > 0 && (
                      <div className="px-2.5 pt-1 pb-0.5 text-[11px] font-medium text-[var(--mut)]/85 select-none">
                        {section.label}
                      </div>
                    )}
                    {section.items.map(renderChatRow)}
                  </div>
                ));
              })()
            )}
          </div>

        {/* User Profile Footer */}
        <div ref={profileMenuRef} className="relative pt-2 border-t border-[var(--bd)]">
          <AnimatePresence>
            {profileMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="surface-3d-elevated absolute bottom-14 left-0 right-0 rounded-xl p-1.5 space-y-0.5 text-xs z-50"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-3 py-2 border-b border-[var(--bd)] space-y-1">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <p className="font-medium text-[var(--tx)] truncate">
                      {effectiveDisplayName}
                    </p>
                    <MedalIconsRow
                      medals={userMedals}
                      customMedals={userCustomMedals}
                      lang={lang}
                      size="xs"
                    />
                  </div>
                  <p className="text-[11px] text-[var(--mut)] truncate">
                    {user?.email || ''}
                  </p>
                  {user?.email && (
                    <div className="pt-0.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                          user.emailVerified
                            ? 'text-[var(--tx)]'
                            : 'text-[var(--mut)]'
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        {user.emailVerified ? cText.emailVerified : cText.emailUnverified}
                      </span>
                    </div>
                  )}
                </div>

              <button
                onClick={() => openSettings('profile')}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer"
              >
                <UserIcon className="w-4 h-4" />
                <span>{lang === 'tr' ? 'Profil' : 'Profile'}</span>
              </button>

              <button
                onClick={() => openSettings('commands')}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>{lang === 'tr' ? 'Ayarlar ve komutlar' : 'Settings & commands'}</span>
              </button>

              <button
                onClick={() => {
                  setProfileMenuOpen(false);
                  openSettings('usage');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer"
              >
                <Activity className="w-4 h-4" />
                <span>{lang === 'tr' ? 'API kullanımı ve kota' : 'API usage & quota'}</span>
              </button>

              <button
                onClick={() => {
                  setProfileMenuOpen(false);
                  openReleaseNotes();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{lang === 'tr' ? '1.5 Yenilikleri' : 'What’s new in 1.5'}</span>
              </button>

              <button
                onClick={() => {
                  onToggleTheme();
                  setProfileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{theme === 'dark' ? cText.switchToLight : cText.switchToDark}</span>
              </button>

              <button
                onClick={() => {
                  onChangeLang(lang === 'tr' ? 'en' : 'tr');
                  setProfileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                <span>{cText.switchLanguageLabel}</span>
              </button>

              {user ? (
                <>
                  <button
                    onClick={() => {
                      onSignOut();
                      setProfileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{cText.signOut}</span>
                  </button>

                  <button
                    onClick={async () => {
                      if (!deleteArm) {
                        setDeleteArm(true);
                        setTimeout(() => setDeleteArm(false), 4000);
                        return;
                      }
                      await onDeleteAccount();
                      setProfileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors font-medium cursor-pointer ${
                      deleteArm
                        ? 'bg-rose-600 text-white'
                        : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{deleteArm ? cText.deleteAccountConfirm : cText.deleteAccount}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    onOpenAuth?.('up');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left bg-[var(--surf)] hover:bg-[var(--card)] text-[var(--tx)] font-medium cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {lang === 'tr' ? 'Eşitlemek için giriş yap' : 'Sign in to sync chats'}
                  </span>
                </button>
              )}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setProfileMenuOpen(!profileMenuOpen)}
              className="flex-1 min-w-0 flex items-center gap-2.5 p-2 rounded-lg hover:bg-[var(--card)] text-left transition-colors cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-[var(--ac)] text-[var(--on)] flex items-center justify-center font-display font-bold text-xs shrink-0 overflow-hidden">
                {effectivePhotoUrl && !sidebarAvatarFailed ? (
                  <img
                    src={effectivePhotoUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setSidebarAvatarFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (effectiveDisplayName || user?.email || 'U')[0].toUpperCase()
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-xs font-semibold text-[var(--tx)] truncate">
                    {effectiveDisplayName}
                  </p>
                  <MedalIconsRow
                    medals={userMedals}
                    customMedals={userCustomMedals}
                    lang={lang}
                    size="xs"
                    maxVisible={3}
                  />
                </div>
                <p className="text-[10px] text-[var(--mut)] truncate">
                  {user?.email || (lang === 'tr' ? 'Misafir · Bu cihazda' : 'Guest · Local only')}
                </p>
              </div>
              <ChevronUp className={`w-3.5 h-3.5 text-[var(--mut)] shrink-0 transition-transform duration-200 ${profileMenuOpen ? 'rotate-180' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => openSettings('profile')}
              title={lang === 'tr' ? 'Ayarlar ve profil' : 'Settings & profile'}
              aria-label={lang === 'tr' ? 'Ayarlar' : 'Settings'}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
        </div>
      </aside>

      {/* Main Chat Canvas */}
      <main className="ambient-chat-canvas flex-1 flex flex-col min-w-0 h-full relative">
        {/* Classic Editorial Top Bar */}
        <header className="@container relative z-20 h-[calc(52px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] px-3 @[520px]:px-5 flex items-center justify-between gap-2 bg-[var(--bg)]/95 backdrop-blur-sm border-b border-[var(--bd)] shrink-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
            <button
              onClick={() => onSetMobileMenuOpen(true)}
              className="relative md:hidden w-11 h-11 -ml-1.5 flex items-center justify-center rounded-xl text-[var(--tx)]/80 hover:text-[var(--tx)] hover:bg-[var(--surf)] active:scale-[0.95] transition-all cursor-pointer shrink-0"
              aria-label={cText.openSidebarAria}
              title={`${cText.sidebarLabel} (${modKey}+B)`}
            >
              <Menu className="w-5 h-5" />
              {proactiveAgentConfig.unreadAlertCount > 0 && (
                <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-[var(--bg)]" />
              )}
            </button>

            {!sidebarOpen && (
              <>
                <button
                  onClick={onToggleSidebar}
                  className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-xl text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                  aria-label={cText.showSidebar}
                  title={`${cText.showSidebar} (${modKey}+B)`}
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onNewChat}
                  className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-xl text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                  aria-label={cText.newChatTitle}
                  title={`${cText.newChatTitle} (${modKey}+K)`}
                >
                  <SquarePen className="w-4 h-4" />
                </button>
              </>
            )}

            {currentChat?.messages && currentChat.messages.length > 0 ? (
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                <h2 className="font-soft text-[13.5px] font-semibold tracking-[-0.015em] text-[var(--tx)] truncate min-w-0">
                  {formatChatTitle(currentChat?.title)}
                </h2>
                {onUpdateChatMeta && (
                  <div className="hidden sm:inline-flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setOrganizerChatId(currentChat.id)}
                      className="inline-flex items-center gap-1.5 h-6 px-2 rounded-lg border border-[var(--bd)]/80 bg-[var(--card)]/70 hover:bg-[var(--surf)] text-[11px] font-medium text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer shrink-0 max-w-[210px]"
                      title={lang === 'tr' ? 'Klasör ve etiketleri düzenle' : 'Organize folder & tags'}
                    >
                      {activeChatFolder ? (
                        <>
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              (
                                FOLDER_COLOR_SWATCH[activeChatFolder.color] ||
                                FOLDER_COLOR_SWATCH.stone
                              ).dot
                            }`}
                          />
                          <span className="truncate text-[var(--tx)]">{activeChatFolder.name}</span>
                          {(activeProjectDocs.length > 0 || activeProjectInstructions) && (
                            <span className="text-[10.5px] text-[var(--mut)] shrink-0 whitespace-nowrap">
                              ·{' '}
                              {activeProjectDocs.length > 0
                                ? lang === 'tr'
                                  ? `${activeProjectDocs.length} dok.`
                                  : `${activeProjectDocs.length} doc${activeProjectDocs.length > 1 ? 's' : ''}`
                                : lang === 'tr'
                                  ? 'kurallar'
                                  : 'rules'}
                            </span>
                          )}
                        </>
                      ) : (
                        <Tag className="w-3 h-3 shrink-0" />
                      )}
                      {currentChat.tags && currentChat.tags.length > 0 && (
                        <span className="truncate opacity-80">
                          #{currentChat.tags[0]}
                          {currentChat.tags.length > 1 ? ` +${currentChat.tags.length - 1}` : ''}
                        </span>
                      )}
                    </button>
                    {activeChatFolder && (
                      <button
                        type="button"
                        onClick={() => setEditingProjectFolderId(activeChatFolder.id)}
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                          activeProjectDocs.length > 0 || activeProjectInstructions
                            ? 'border-[var(--editorial-accent)]/35 bg-[var(--editorial-accent-soft)] text-[var(--editorial-accent)] hover:opacity-90'
                            : 'border-[var(--bd)]/80 bg-[var(--card)]/70 text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                        }`}
                        title={
                          lang === 'tr'
                            ? 'Proje kuralları ve kalıcı dokümanlar'
                            : 'Project rules & persistent docs'
                        }
                        aria-label={
                          lang === 'tr'
                            ? 'Proje kuralları ve kalıcı dokümanlar'
                            : 'Project rules & persistent docs'
                        }
                      >
                        <BookOpen className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 min-w-0" />
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Classic Segmented Depth Control */}
            <div
              role="radiogroup"
              aria-label={lang === 'tr' ? 'Düşünme derinliği' : 'Reasoning depth'}
              className="segmented-track-3d inline-flex items-center p-0.5 rounded-xl shrink-0"
            >
              {(
                [
                  { id: 'fast' as const, label: cText.depthFast, title: cText.depthFastTitle, Icon: FastDepthIcon },
                  { id: 'mid' as const, label: cText.depthMid, title: cText.depthMidTitle, Icon: BalancedDepthIcon },
                  { id: 'deep' as const, label: cText.depthDeep, title: cText.depthDeepTitle, Icon: DeepDepthIcon },
                  ...(isUltraCodeSelected
                    ? [
                        {
                          id: 'vision' as const,
                          label: cText.depthVision,
                          title: cText.depthVisionTitle,
                          Icon: VisionDepthIcon,
                        },
                      ]
                    : []),
                ]
              ).map(({ id, label, title, Icon }) => {
                const active = depth === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setDepth(id)}
                    title={title}
                    className={`relative inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-0 px-2 sm:px-2.5 py-1 rounded-[9px] text-xs active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-[var(--tx)] font-semibold'
                        : 'text-[var(--mut)] hover:text-[var(--tx)] font-medium'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="chat-depth-pill"
                        transition={LIQUID_MORPH}
                        className="segmented-thumb-3d absolute inset-0 rounded-[9px]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                    <span className={`relative z-10 ${active ? 'inline' : 'hidden @[560px]:inline'}`}>
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Direct Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
              title={`${lang === 'tr' ? 'Komut Paleti' : 'Command Palette'} (${modKey}+J)`}
              aria-label={lang === 'tr' ? 'Komut Paleti' : 'Command Palette'}
            >
              <Command className="w-3.5 h-3.5 shrink-0" />
              <kbd className="text-[10.5px] font-mono opacity-80 tabular-nums">{modKey}J</kbd>
            </button>

            {/* Conversation Outline & Pinned Quotes Trigger (shown when chat has messages) */}
            {currentChat?.messages && currentChat.messages.length > 0 && (
              <button
                type="button"
                onClick={() => setChatOutlineOpen((prev) => !prev)}
                className={`relative h-10 sm:h-8 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                  chatOutlineOpen
                    ? 'bg-[var(--tx)] text-[var(--bg)]'
                    : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                }`}
                title={
                  lang === 'tr'
                    ? 'Sohbet akışı ve sabitlenen alıntılar'
                    : 'Message outline & pinned quotes'
                }
                aria-label={
                  lang === 'tr'
                    ? 'Sohbet akışı ve sabitlenen alıntılar'
                    : 'Message outline & pinned quotes'
                }
                aria-expanded={chatOutlineOpen}
              >
                <ListTree className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">
                  {lang === 'tr' ? 'Akış' : 'Outline'}
                </span>
                {currentChatPinnedQuotes.length > 0 && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-mono tabular-nums ${
                      chatOutlineOpen
                        ? 'bg-[var(--bg)] text-[var(--tx)]'
                        : 'bg-[var(--tx)] text-[var(--bg)]'
                    }`}
                  >
                    {currentChatPinnedQuotes.length}
                  </span>
                )}
              </button>
            )}

            {/* Export / Print Menu (shown when chat has messages) */}
            {currentChat?.messages && currentChat.messages.length > 0 && (
              <div ref={exportMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((prev) => !prev)}
                  className={`w-10 h-10 sm:w-8 sm:h-8 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                    exportMenuOpen
                      ? 'bg-[var(--surf)] text-[var(--tx)]'
                      : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                  }`}
                  title={lang === 'tr' ? 'Dışa aktar veya yazdır' : 'Export or print'}
                  aria-label={lang === 'tr' ? 'Dışa aktar veya yazdır' : 'Export or print'}
                  aria-expanded={exportMenuOpen}
                >
                  <Download className="w-4 h-4" />
                </button>

                <AnimatePresence>
                  {exportMenuOpen && (
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0, y: 3 }}
                      transition={{ duration: 0.14 }}
                      className="surface-3d-elevated absolute right-0 top-full mt-2 w-56 rounded-xl p-1.5 z-40 space-y-0.5"
                    >
                      <button
                        type="button"
                        onClick={handleExportCurrentChatMarkdown}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                      >
                        <Download className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                        <span>{lang === 'tr' ? 'Markdown (.md) indir' : 'Download Markdown (.md)'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyCurrentChatMarkdown()}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                      >
                        <Copy className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                        <span>{lang === 'tr' ? 'Markdown kopyala' : 'Copy as Markdown'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handlePrintCurrentChat}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                      >
                        <Printer className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                        <span>{lang === 'tr' ? 'Yazdır / PDF kaydet' : 'Print / Save PDF'}</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Direct Theme Toggle (hidden on narrow phones during active chats to keep header airy) */}
            <button
              type="button"
              onClick={onToggleTheme}
              className={`w-10 h-10 sm:w-8 sm:h-8 items-center justify-center rounded-xl text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0 ${
                currentChat?.messages && currentChat.messages.length > 0
                  ? 'hidden sm:inline-flex'
                  : 'inline-flex'
              }`}
              title={theme === 'dark' ? cText.switchToLight : cText.switchToDark}
              aria-label={theme === 'dark' ? cText.switchToLight : cText.switchToDark}
            >
              <IconSwap iconKey={theme}>
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </IconSwap>
            </button>
          </div>
        </header>

        {/* Platform Maintenance Banner */}
        {platformConfig.maintenanceMode && !isAdminUser && (
          <div className="bg-[var(--surf)] border-b border-[var(--bd)] px-4 py-2 text-xs flex items-center gap-2 text-[var(--tx)]">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {platformConfig.maintenanceMessage ||
                (lang === 'tr'
                  ? 'Longclaw şu anda bakım modunda.'
                  : 'Longclaw is currently in maintenance mode.')}
            </span>
          </div>
        )}

        {/* Global Announcement Banner */}
        {platformConfig.announcementEnabled &&
          platformConfig.announcementText.trim() &&
          dismissedAnnouncement !== platformConfig.announcementText.trim() && (
            <div className="bg-[var(--surf)] border-b border-[var(--bd)] px-4 py-2 text-xs flex items-center justify-between gap-3 text-[var(--tx)]">
              <span className="truncate">{platformConfig.announcementText.trim()}</span>
              <button
                type="button"
                onClick={() => setDismissedAnnouncement(platformConfig.announcementText.trim())}
                className="p-1 rounded text-[var(--mut)] hover:text-[var(--tx)] shrink-0"
                aria-label={lang === 'tr' ? 'Kapat' : 'Dismiss'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

        {/* Email Verification Banner (when user has an unverified email) */}
        {user && user.email && !user.emailVerified && userVersion >= 0 && (
          <div className="bg-[var(--surf)] border-b border-[var(--bd)] px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[var(--tx)]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {emailVerifyStatus || cText.emailUnverifiedBanner(user.email)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={checkingVerify}
                onClick={async () => {
                  try {
                    setCheckingVerify(true);
                    await sendEmailVerification(user);
                    setEmailVerifyStatus(cText.emailVerificationSent);
                  } catch (err: any) {
                    setEmailVerifyStatus(err.message || cText.emailSendFailed);
                  } finally {
                    setCheckingVerify(false);
                  }
                }}
                className="btn-3d-primary px-3 py-1 rounded-full font-medium cursor-pointer"
              >
                {cText.sendVerification}
              </button>
              <button
                type="button"
                disabled={checkingVerify}
                onClick={async () => {
                  try {
                    setCheckingVerify(true);
                    await user.reload();
                    await syncUserProfile(user);
                    setUserVersion((v) => v + 1);
                    if (!user.emailVerified) {
                      setEmailVerifyStatus(cText.emailStillUnverified);
                    }
                  } finally {
                    setCheckingVerify(false);
                  }
                }}
                className="btn-3d-soft inline-flex items-center gap-1 px-3 py-1 rounded-full font-medium cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${checkingVerify ? 'animate-spin' : ''}`} />
                <span>{cText.checkAgain}</span>
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Messages Thread */}
        <div
          ref={messagesScrollRef}
          onScroll={handleMessagesScroll}
          className={`scroll-touch-smooth flex-1 overflow-y-auto overflow-x-hidden px-3.5 pt-5 pb-10 sm:px-8 sm:pt-8 sm:pb-12 flex flex-col ${
            !currentChat?.messages || currentChat.messages.length === 0 ? 'workspace-welcome-aura' : ''
          }`}
        >
          <div className="w-full max-w-[46rem] mx-auto space-y-6 sm:space-y-8 min-w-0 flex-1 flex flex-col">
            {(!currentChat?.messages || currentChat.messages.length === 0) &&
              (() => {
                const ew = cText.emptyWorkspace;
                const hour = new Date().getHours();
                const firstName =
                  effectiveDisplayName && effectiveDisplayName !== t.common.defaultUser
                    ? effectiveDisplayName.split(' ')[0]
                    : cText.defaultFriendName;
                const greeting =
                  hour < 12
                    ? ew.greetingMorning(firstName)
                    : hour < 18
                      ? ew.greetingAfternoon(firstName)
                      : ew.greetingEvening(firstName);

                const tabDefs: Array<{
                  id: 'everyday' | 'write' | 'code' | 'gmail';
                  label: string;
                  Icon: React.ComponentType<{ className?: string }>;
                }> = [
                  { id: 'everyday', label: ew.tabs.everyday, Icon: Compass },
                  { id: 'write', label: ew.tabs.write, Icon: PenLine },
                  { id: 'code', label: ew.tabs.code, Icon: Code2 },
                  { id: 'gmail', label: ew.tabs.gmail, Icon: GmailIcon },
                ];

                const activeStarters = ew.starters[emptyStarterTab] || ew.starters.everyday;
                const recentWithMessages = chats
                  .filter((c) => Array.isArray(c.messages) && c.messages.length > 0)
                  .slice(0, 3);

                return (
                  <div className="flex-1 flex flex-col items-center justify-center py-6 sm:py-12 px-1 space-y-7 animate-up max-w-[44rem] mx-auto w-full">
                    {/* Warm Editorial Welcome Header */}
                    <div className="flex flex-col items-center text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-[var(--card)] border border-[var(--bd)] shadow-[0_4px_14px_-6px_rgba(28,27,25,0.12)] flex items-center justify-center">
                        <LongclawLogo
                          className="w-7 h-7 text-[var(--tx)] select-none"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <h3 className="font-display text-[1.95rem] sm:text-[2.5rem] font-normal tracking-[-0.03em] leading-[1.1] text-balance text-[var(--tx)]">
                          {greeting}
                        </h3>
                        <MedalIconsRow
                          medals={userMedals}
                          customMedals={userCustomMedals}
                          lang={lang}
                          size="md"
                        />
                      </div>
                      <p className="text-[13.5px] sm:text-[14px] text-[var(--mut)] max-w-md leading-relaxed">
                        {ew.subtitle}
                      </p>
                    </div>

                    {/* Classic Category Tabs */}
                    <div
                      role="tablist"
                      aria-label={lang === 'tr' ? 'Başlangıç kategorileri' : 'Starter categories'}
                      className="segmented-track-3d inline-flex flex-wrap items-center justify-center p-1 rounded-xl gap-0.5"
                    >
                      {tabDefs.map(({ id, label, Icon }) => {
                        const active = emptyStarterTab === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setEmptyStarterTab(id)}
                            className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-xs transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'text-[var(--tx)] font-semibold'
                                : 'text-[var(--mut)] hover:text-[var(--tx)] font-medium'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="empty-starter-tab"
                                transition={LIQUID_MORPH}
                                className="segmented-thumb-3d absolute inset-0 rounded-[9px]"
                                aria-hidden="true"
                              />
                            )}
                            <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                            <span className="relative z-10">{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Optional Gmail Connect Banner inside Gmail Tab */}
                    {emptyStarterTab === 'gmail' && !workspaceConnected && (
                      <div className="w-full rounded-2xl bg-[var(--card)] border border-[var(--bd)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center shrink-0 mt-0.5">
                            <GmailIcon className="w-4.5 h-4.5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[var(--tx)]">
                              {ew.gmailPromptConnectTitle}
                            </p>
                            <p className="text-xs text-[var(--mut)] leading-relaxed mt-0.5">
                              {ew.gmailPromptConnectDesc}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openConnectors('gmail')}
                          className="btn-3d-primary px-3.5 py-2 rounded-xl text-xs font-medium shrink-0 cursor-pointer"
                        >
                          {ew.gmailConnectAction}
                        </button>
                      </div>
                    )}

                    {/* Native Thumb-Friendly Quick Launch Strip */}
                    <div className="grid grid-cols-4 gap-2 w-full">
                      <button
                        type="button"
                        onClick={() => {
                          setAgentMode(true);
                          setImageMode(false);
                          setBotMode(false);
                          setDeepResearchMode(false);
                          textareaRef.current?.focus();
                        }}
                        className="min-h-[48px] flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-2xl border border-[var(--bd)] bg-[var(--card)] hover:bg-[var(--surf)] active:scale-[0.97] transition-all cursor-pointer"
                      >
                        <Cpu className="w-4 h-4 text-[var(--tx)]" />
                        <span className="text-[11px] font-medium text-[var(--tx)] truncate">
                          {lang === 'tr' ? 'Ajan' : 'Agent'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInputMessage(
                            lang === 'tr'
                              ? 'Etkileşimli bir grafik ve sıralanabilir tablo ile şunu karşılaştır: '
                              : 'Create an interactive chart and sortable table comparing '
                          );
                          requestAnimationFrame(() => textareaRef.current?.focus());
                        }}
                        className="min-h-[48px] flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-2xl border border-[var(--bd)] bg-[var(--card)] hover:bg-[var(--surf)] active:scale-[0.97] transition-all cursor-pointer"
                      >
                        <BarChart3 className="w-4 h-4 text-[var(--tx)]" />
                        <span className="text-[11px] font-medium text-[var(--tx)] truncate">
                          {lang === 'tr' ? 'Grafik' : 'Chart'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInputMessage(
                            lang === 'tr'
                              ? 'Şu konu için etkileşimli bir zihin haritası (mind map) oluştur: '
                              : 'Build an interactive visual mind map for '
                          );
                          requestAnimationFrame(() => textareaRef.current?.focus());
                        }}
                        className="min-h-[48px] flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-2xl border border-[var(--bd)] bg-[var(--card)] hover:bg-[var(--surf)] active:scale-[0.97] transition-all cursor-pointer"
                      >
                        <GitBranch className="w-4 h-4 text-[var(--tx)]" />
                        <span className="text-[11px] font-medium text-[var(--tx)] truncate">
                          {lang === 'tr' ? 'Harita' : 'Mind Map'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceError(null);
                          setIsVoiceChatOpen(true);
                        }}
                        className="min-h-[48px] flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-2xl border border-[var(--bd)] bg-[var(--card)] hover:bg-[var(--surf)] active:scale-[0.97] transition-all cursor-pointer"
                      >
                        <AudioLines className="w-4 h-4 text-[var(--tx)]" />
                        <span className="text-[11px] font-medium text-[var(--tx)] truncate">
                          {lang === 'tr' ? 'Sesli' : 'Voice'}
                        </span>
                      </button>
                    </div>

                    {/* Tactile 2x2 Starter Prompt Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                      {activeStarters.map((card, cardIdx) => (
                        <button
                          key={`${emptyStarterTab}-${cardIdx}`}
                          type="button"
                          onClick={() => {
                            if (emptyStarterTab === 'gmail' && !workspaceConnected) {
                              openConnectors('gmail');
                              return;
                            }
                            if (card.prompt.endsWith(':')) {
                              setInputMessage(`${card.prompt} `);
                              requestAnimationFrame(() => textareaRef.current?.focus());
                            } else {
                              void handleSendMessage(card.prompt);
                            }
                          }}
                          className="group text-left p-4 rounded-2xl bg-[var(--card)] border border-[var(--bd)] hover:border-[var(--editorial-accent)]/45 hover:bg-[var(--surf)]/45 hover:-translate-y-[1px] hover:shadow-[0_10px_24px_-16px_rgba(28,27,25,0.2)] dark:hover:shadow-[0_12px_28px_-14px_rgba(0,0,0,0.55)] transition-all duration-150 cursor-pointer shadow-[0_1px_2px_rgba(28,27,25,0.03)]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-[13.5px] font-semibold text-[var(--tx)] leading-snug">
                              {card.title}
                            </p>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[var(--mut)] group-hover:text-[var(--editorial-accent)] group-hover:translate-x-[1.5px] group-hover:-translate-y-[1.5px] transition-all shrink-0 mt-0.5" />
                          </div>
                          <p className="text-xs text-[var(--mut)] mt-1.5 leading-relaxed">
                            {card.subtitle}
                          </p>
                        </button>
                      ))}
                    </div>

                    {/* Pick Up Where You Left Off (Recent Chats) */}
                    {recentWithMessages.length > 0 && (
                      <div className="w-full pt-1 space-y-2">
                        <p className="text-[11.5px] font-medium text-[var(--mut)] px-1">
                          {ew.recentChatsTitle}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {recentWithMessages.map((rc) => (
                            <button
                              key={rc.id}
                              type="button"
                              onClick={() => onSelectChat(rc.id)}
                              className="group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[var(--card)]/75 hover:bg-[var(--card)] border border-[var(--bd)]/80 hover:border-[var(--tx)]/25 transition-colors text-left cursor-pointer min-w-0"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-[var(--tx)] truncate">
                                  {formatChatTitle(rc.title)}
                                </p>
                                <p className="text-[11px] text-[var(--mut)] tabular-nums mt-0.5">
                                  {ew.messagesCount(rc.messages.length)}
                                </p>
                              </div>
                              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--mut)] group-hover:text-[var(--tx)] shrink-0" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

            {/* Render Existing Messages */}
            {currentChat?.messages?.map((msg, idx) => {
              const isFreshMsg =
                !prefersReducedMotion &&
                typeof msg.createdAt === 'number' &&
                Date.now() - msg.createdAt < 6000;
              const isHighlighted = Boolean(msg.id && highlightedMessageId === msg.id);
              return (
              <motion.div
                key={msg.id || idx}
                data-message-id={msg.id || undefined}
                initial={isFreshMsg ? MESSAGE_ENTRY_INITIAL : false}
                animate={SPRING_ENTRY_ANIMATE}
                transition={MESSAGE_ENTRY_SPRING}
                className={`group/msg flex flex-col transition-[background-color,box-shadow] duration-500 ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                } ${
                  isHighlighted
                    ? 'ring-1 ring-[var(--editorial-accent)]/65 bg-[var(--editorial-accent-soft)]/55 rounded-2xl px-3 py-2.5 -mx-3'
                    : ''
                }`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[86%] sm:max-w-[78%] flex flex-col items-end gap-1.5">
                    {msg.images && msg.images.length > 0 && (
                      <div
                        className={`grid gap-2 ${
                          msg.images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                        }`}
                      >
                        {msg.images.map((img) => (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() => setLightboxImageSrc(img.dataUrl)}
                            className="photo-frame-3d overflow-hidden rounded-2xl bg-[var(--surf)] cursor-zoom-in block"
                          >
                            <img
                              src={img.dataUrl}
                              alt={img.name || 'Attached image'}
                              className="max-h-56 max-w-[260px] w-full h-full object-cover block"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                    {editingUserMsgId === (msg.id || String(idx)) ? (
                      <div className="w-full min-w-[240px] sm:min-w-[340px] rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-3 shadow-sm space-y-2.5">
                        <textarea
                          value={editingUserMsgDraft}
                          onChange={(e) => setEditingUserMsgDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSaveEditedUserMessage(idx);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingUserMsgId(null);
                              setEditingUserMsgDraft('');
                            }
                          }}
                          rows={Math.min(6, Math.max(2, editingUserMsgDraft.split('\n').length))}
                          autoFocus
                          className="w-full bg-transparent text-sm leading-relaxed text-[var(--tx)] outline-none resize-none"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUserMsgId(null);
                              setEditingUserMsgDraft('');
                            }}
                            className="px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                          >
                            {lang === 'tr' ? 'Vazgeç' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            disabled={!editingUserMsgDraft.trim() || isStreaming}
                            onClick={() => handleSaveEditedUserMessage(idx)}
                            className="btn-3d-primary px-3 py-1 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45"
                          >
                            {lang === 'tr' ? 'Kaydet ve gönder' : 'Save & send'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {msg.content && (
                          <div className="bubble-3d-user px-4 py-2.5 rounded-[20px] rounded-br-[6px] text-[15px] sm:text-[14.5px] leading-[1.65] whitespace-pre-wrap break-words">
                            {(() => {
                              const cmdMatch = msg.content.match(/^(\/[\p{L}\p{N}_-]+)([\s\S]*)$/u);
                              if (!cmdMatch) return msg.content;
                              return (
                                <>
                                  <span className="font-semibold underline underline-offset-2">
                                    {cmdMatch[1]}
                                  </span>
                                  {cmdMatch[2]}
                                </>
                              );
                            })()}
                          </div>
                        )}
                        {msg.content && !isStreaming && (
                          <div className="flex flex-wrap items-center justify-end gap-1 pr-0.5 text-[11px] text-[var(--mut)] opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(`user-${msg.id || idx}`, msg.content)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[var(--surf)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                              title={cText.copy}
                            >
                              {copiedMessageId === `user-${msg.id || idx}` ? (
                                <>
                                  <Check className="w-3 h-3 text-[var(--tx)]" />
                                  <span className="text-[var(--tx)] font-medium">{cText.copied}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>{cText.copy}</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePinMessageQuote(msg)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full transition-colors cursor-pointer ${
                                currentChatPinnedQuotes.some((q) => q.messageId === msg.id)
                                  ? 'bg-[var(--surf)] text-[var(--tx)] font-medium'
                                  : 'hover:bg-[var(--surf)] hover:text-[var(--tx)]'
                              }`}
                              title={
                                lang === 'tr'
                                  ? 'Mesajı veya seçili metni sabitle'
                                  : 'Pin message or highlighted quote'
                              }
                            >
                              <Pin className="w-3 h-3" />
                              <span>
                                {currentChatPinnedQuotes.some((q) => q.messageId === msg.id)
                                  ? lang === 'tr'
                                    ? 'Sabitli'
                                    : 'Pinned'
                                  : lang === 'tr'
                                    ? 'Sabitle'
                                    : 'Pin'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleBranchFromMessage(idx)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[var(--surf)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                              title={
                                lang === 'tr'
                                  ? 'Bu mesajdan sohbeti çatalla'
                                  : 'Fork conversation from here'
                              }
                            >
                              <GitBranch className="w-3 h-3" />
                              <span>{lang === 'tr' ? 'Çatalla' : 'Fork'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUserMsgId(msg.id || String(idx));
                                setEditingUserMsgDraft(msg.content);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[var(--surf)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                              title={lang === 'tr' ? 'Düzenle ve tekrar gönder' : 'Edit & resend'}
                            >
                              <Pencil className="w-3 h-3" />
                              <span>{lang === 'tr' ? 'Düzenle' : 'Edit'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openPromptLibrary(msg.content, null)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[var(--surf)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                              title={
                                lang === 'tr'
                                  ? 'İstem Kütüphanesine kaydet'
                                  : 'Save to Prompt Library'
                              }
                            >
                              <BookmarkPlus className="w-3 h-3" />
                              <span>{lang === 'tr' ? 'Kaydet' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openPersonalization(
                                  'memory',
                                  msg.content.trim().replace(/\s+/g, ' ').slice(0, 240)
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[var(--surf)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                              title={
                                lang === 'tr'
                                  ? 'Kişisel hafızaya ekle'
                                  : 'Save to personal memory'
                              }
                            >
                              <Brain className="w-3 h-3" />
                              <span>{lang === 'tr' ? 'Hatırla' : 'Remember'}</span>
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="w-full flex gap-3.5 items-start">
                    <div className="w-7 h-7 rounded-xl bg-[var(--card)] border border-[var(--bd)] shadow-[0_1px_2px_rgba(28,25,23,0.04)] flex items-center justify-center shrink-0 mt-0.5 text-[var(--tx)]">
                      <LongclawLogo className="w-[15px] h-[15px]" />
                    </div>

                    <div className="flex-1 min-w-0 space-y-3">
                      {/* Thought block — Tactile 3D Disclosure */}
                      {msg.thoughts && (
                        <div className="text-xs">
                          <button
                            onClick={() =>
                              setExpandedThoughts((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="btn-3d-soft inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                          >
                            <ReasoningIcon className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
                            <span className="font-medium">
                              {cText.thoughtsLabel}{' '}
                              {msg.dur ? `· ${msg.dur} ${cText.secondsShort}` : ''}
                            </span>
                            {expandedThoughts[msg.id] ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <AnimatePresence initial={false}>
                            {expandedThoughts[msg.id] && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                                className="overflow-hidden"
                              >
                                <div className="well-3d mt-2 p-3.5 rounded-xl text-[13px] text-[var(--mut)] whitespace-pre-line leading-relaxed">
                                  {msg.thoughts}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      )}

                      {/* Multi-bot live/saved discussion transcript with work receipts */}
                      {((msg.botDiscussion && msg.botDiscussion.length > 0) ||
                        (msg.botActions && msg.botActions.length > 0)) && (
                        <BotDiscussionCard
                          turns={msg.botDiscussion || []}
                          actions={msg.botActions || []}
                          lang={lang}
                          defaultOpen={false}
                        />
                      )}

                      {/* Deep Research persisted audit summary */}
                      {msg.deepResearch && (
                        <DeepResearchCard
                          lang={lang}
                          summary={msg.deepResearch}
                          durationSec={msg.dur}
                        />
                      )}

                      {/* Autonomous Agent persisted mission summary */}
                      {msg.agentRun && (
                        <AgentMissionCard
                          lang={lang}
                          summary={msg.agentRun}
                          onOpenInspector={(run) =>
                            setInspectedAgent({ run, content: msg.content })
                          }
                        />
                      )}

                      {/* Dynamic per-turn proof-of-work receipt (Python verification, Google grounding, Project RAG, URL reading, long-chat memory) */}
                      {msg.intel && <IntelligenceReceiptBar intel={msg.intel} lang={lang} />}

                      {/* Content */}
                      {(() => {
                        const draftProposals = extractGmailDraftBlocks(msg.content);
                        const visualBlocks = extractChatVisualBlocks(msg.content);
                        const actionProposals = extractWorkspaceActionBlocks(msg.content);
                        const aiWidgets = extractWidgetBlocks(msg.content).filter(
                          (w) => !dismissedAiWidgets[`${msg.id}:${w.id}`]
                        );
                        const userWidgets = userWidgetsByMsg[msg.id] || [];
                        const withoutDrafts =
                          draftProposals.length > 0
                            ? stripGmailDraftBlocks(msg.content)
                            : msg.content;
                        const withoutVisuals =
                          visualBlocks.length > 0
                            ? stripChatVisualBlocks(withoutDrafts)
                            : withoutDrafts;
                        const withoutActions =
                          actionProposals.length > 0
                            ? stripWorkspaceActionBlocks(withoutVisuals)
                            : withoutVisuals;
                        const displayMarkdown = stripBotProtocolArtifacts(
                          stripWidgetBlocks(withoutActions)
                        );
                        return (
                          <>
                            {displayMarkdown && (
                              <div className="text-[15.5px] sm:text-[15px] leading-[1.72] text-[var(--tx)] break-words">
                                {renderMarkdown(displayMarkdown, {
                                  onOpenPreview: (code, language, blockIndex) =>
                                    openCodePreview(displayMarkdown, code, language, blockIndex),
                                  openResultLabel: cText.codePreview.openResult,
                                  copyCodeLabel: cText.codePreview.copyCode,
                                  copiedCodeLabel: cText.codePreview.copiedCode,
                                  enablePreviewButtons: true,
                                  lang,
                                })}
                              </div>
                            )}

                            {visualBlocks.length > 0 && (
                              <ChatVisualsSection blocks={visualBlocks} lang={lang} />
                            )}

                            {actionProposals.length > 0 && (
                              <WorkspaceActionsSection
                                actions={actionProposals}
                                lang={lang}
                                workspaceConnected={workspaceConnected}
                                githubConnected={githubConnected}
                                onConnectWorkspace={() => openConnectors('gmail')}
                                onConnectGitHub={() => openConnectors('github')}
                              />
                            )}

                            {draftProposals.map((draft, dIdx) => (
                              <motion.div
                                key={`${msg.id}-draft-${dIdx}`}
                                initial={isFreshMsg ? TOOL_CARD_INITIAL : false}
                                animate={SPRING_ENTRY_ANIMATE}
                                transition={{ ...TOOL_CARD_SPRING, delay: Math.min(dIdx * 0.04, 0.16) }}
                                className="mt-4 py-4 border-y border-[var(--bd)] space-y-3"
                              >
                                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--tx)]">
                                  <GmailIcon className="w-4 h-4 shrink-0" />
                                  <span>{cText.connectors.draftCardTitle}</span>
                                </div>
                                <div className="space-y-1.5 text-xs py-1">
                                  <div className="flex items-baseline gap-2">
                                    <span className="text-[var(--mut)] shrink-0">
                                      {cText.connectors.toLabel}:
                                    </span>
                                    <span className="font-medium text-[var(--tx)] break-all">
                                      {draft.to || '—'}
                                    </span>
                                  </div>
                                  <div className="flex items-baseline gap-2">
                                    <span className="text-[var(--mut)] shrink-0">
                                      {cText.connectors.subjectLabel}:
                                    </span>
                                    <span className="font-medium text-[var(--tx)] break-words">
                                      {draft.subject || '—'}
                                    </span>
                                  </div>
                                  <p className="pt-1.5 text-[13px] text-[var(--tx)]/90 whitespace-pre-wrap leading-relaxed">
                                    {draft.body}
                                  </p>
                                </div>

                                {workspaceConnected ? (
                                  <div className="flex flex-wrap items-center gap-3 pt-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPendingChatGmailAction({ mode: 'draft', payload: draft })
                                      }
                                      className="inline-flex items-center gap-1.5 py-1.5 text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>{cText.connectors.reviewAndSaveDraft}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPendingChatGmailAction({ mode: 'send', payload: draft })
                                      }
                                      className="btn-3d-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium cursor-pointer"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      <span>{cText.connectors.reviewAndSend}</span>
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openConnectors('gmail')}
                                    className="inline-flex items-center gap-2 text-xs font-medium text-[var(--tx)] underline underline-offset-4 cursor-pointer"
                                  >
                                    <span>{cText.connectors.connectToSendHint}</span>
                                  </button>
                                )}
                              </motion.div>
                            ))}

                            {msg.generatedImage && (
                              <GeneratedImageCard
                                image={msg.generatedImage}
                                lang={lang}
                                onEditImage={handleEditGeneratedImage}
                              />
                            )}

                            {msg.sources && msg.sources.length > 0 && (
                              <motion.div
                                initial={isFreshMsg ? TOOL_CARD_INITIAL : false}
                                animate={SPRING_ENTRY_ANIMATE}
                                transition={TOOL_CARD_SPRING}
                                className="pt-3 mt-2 border-t border-[var(--bd)]/75 space-y-2"
                              >
                                <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--mut)]">
                                  <Globe className="w-3.5 h-3.5 shrink-0" />
                                  <span>{cText.sourcesLabel}</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {msg.sources.map((src, sIdx) => {
                                    const safeHref = sanitizeSafeSourceUrl(src.url);
                                    if (!safeHref) return null;
                                    const host = formatSourceHost(safeHref);
                                    return (
                                      <motion.a
                                        key={`${msg.id}-src-${sIdx}`}
                                        initial={isFreshMsg ? { opacity: 0, y: 8, scale: 0.98 } : false}
                                        animate={SPRING_ENTRY_ANIMATE}
                                        transition={{
                                          ...TOOL_CARD_SPRING,
                                          delay: Math.min(sIdx * 0.03, 0.18),
                                        }}
                                        href={safeHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[var(--bd)]/80 hover:border-[var(--tx)]/35 hover:bg-[var(--surf)]/70 transition-colors min-w-0"
                                      >
                                        <div className="min-w-0">
                                          <p className="text-xs font-medium text-[var(--tx)] truncate">
                                            {src.title || host}
                                          </p>
                                          {host && (
                                            <p className="text-[11px] text-[var(--mut)] truncate">
                                              {host}
                                            </p>
                                          )}
                                        </div>
                                        <ArrowUpRight className="w-3.5 h-3.5 text-[var(--mut)] group-hover:text-[var(--tx)] shrink-0 transition-colors" />
                                      </motion.a>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            )}

                            {/* Interactive Inline Apps (Calendar, Chess, Pomodoro, Calculator, +10 more) */}
                            <InlineWidgetsSection
                              messageId={msg.id}
                              lang={lang}
                              aiWidgets={aiWidgets}
                              userWidgets={userWidgets}
                              pickerOpen={widgetPickerMsgId === msg.id}
                              onClosePicker={() => setWidgetPickerMsgId(null)}
                              onOpenWidget={(type) => handleOpenWidgetForMessage(msg.id, type)}
                              onRemoveWidget={(widgetId, isAi) =>
                                handleRemoveWidgetForMessage(msg.id, widgetId, isAi)
                              }
                            />
                          </>
                        );
                      })()}

                      {/* Action Tools */}
                      {(() => {
                        const previewableBlocks = extractCodeBlocks(msg.content).filter((b) =>
                          isPreviewableCode(b.language, b.code)
                        );
                        const primaryBlock =
                          previewableBlocks.find((b) =>
                            ['html', 'jsx', 'tsx', 'react', 'svg', 'mermaid'].includes(b.language)
                          ) || previewableBlocks[0];

                        const cleanSpeechText = stripBotProtocolArtifacts(
                          stripWidgetBlocks(msg.content)
                        ).trim();
                        const isReadingThis =
                          readAloudState.messageId === msg.id &&
                          readAloudState.status !== 'idle';
                        const isReadingPaused =
                          isReadingThis && readAloudState.status === 'paused';

                        const isLatestMsg = idx === (currentChat?.messages?.length || 0) - 1;
                        const isErrorMsg = isSyntheticErrorContent(msg.content);
                        if (isErrorMsg) {
                          return (
                            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                              {isLatestMsg && !isStreaming && (
                                <button
                                  type="button"
                                  onClick={handleRegenerate}
                                  className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[var(--tx)] font-medium cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>{lang === 'tr' ? 'Tekrar dene' : 'Try again'}</span>
                                </button>
                              )}
                            </div>
                          );
                        }
                        const followUps =
                          isLatestMsg && !isStreaming && !isErrorMsg
                            ? buildSmartFollowUps(cleanSpeechText, lang)
                            : [];
                        return (
                          <div className="print-hide space-y-2.5">
                          <div
                            className={`flex flex-wrap items-center gap-1.5 pt-1 text-xs text-[var(--mut)] transition-opacity duration-200 ${
                              isLatestMsg || isReadingThis || widgetPickerMsgId === msg.id
                                ? 'opacity-100'
                                : 'opacity-70 group-hover/msg:opacity-100'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg.id, cleanSpeechText)}
                              className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-full hover:bg-[var(--surf)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                            >
                              <IconSwap iconKey={copiedMessageId === msg.id ? 'copied' : 'copy'}>
                                {copiedMessageId === msg.id ? (
                                  <Check className="w-3 h-3 text-[var(--tx)]" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </IconSwap>
                              <TextMorph
                                text={copiedMessageId === msg.id ? cText.copied : cText.copy}
                                className={
                                  copiedMessageId === msg.id
                                    ? 'text-[var(--tx)] font-medium'
                                    : ''
                                }
                              />
                            </button>

                            {readAloudState.supported && cleanSpeechText && (
                              isReadingThis ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => readAloudController.togglePause()}
                                    className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-lg bg-[var(--surf)] text-[var(--tx)] font-medium hover:opacity-90 transition-colors cursor-pointer whitespace-nowrap"
                                    aria-label={
                                      isReadingPaused ? cText.resumeReading : cText.pauseReading
                                    }
                                  >
                                    {isReadingPaused ? (
                                      <>
                                        <Play className="w-3 h-3 fill-current" />
                                        <span>{cText.resumeReading}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Pause className="w-3 h-3" />
                                        <span>{cText.pauseReading}</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => readAloudController.stop()}
                                    className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-lg hover:bg-[var(--surf)] hover:text-[var(--tx)] transition-colors cursor-pointer whitespace-nowrap"
                                    aria-label={cText.stopReading}
                                  >
                                    <Square className="w-2.5 h-2.5 fill-current" />
                                    <span>{cText.stopReading}</span>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    readAloudController.play(msg.id, cleanSpeechText, lang);
                                  }}
                                  className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-lg hover:bg-[var(--surf)] hover:text-[var(--tx)] transition-colors cursor-pointer whitespace-nowrap"
                                  aria-label={cText.readAloud}
                                >
                                  <Volume2 className="w-3 h-3" />
                                  <span>{cText.readAloud}</span>
                                </button>
                              )
                            )}

                            <QuickAddWidgetPill
                              lang={lang}
                              active={widgetPickerMsgId === msg.id}
                              onClick={() =>
                                setWidgetPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                              }
                            />

                            {primaryBlock && (
                              <button
                                onClick={() =>
                                  openCodePreview(
                                    msg.content,
                                    primaryBlock.code,
                                    primaryBlock.language,
                                    primaryBlock.index
                                  )
                                }
                                className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-lg text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer font-medium"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                <span>{cText.codePreview.openResult}</span>
                              </button>
                            )}

                            {!isStreaming && cleanSpeechText.length >= 20 && (
                              <button
                                type="button"
                                onClick={() =>
                                  openWritingCanvas({
                                    messageId: msg.id,
                                    content: cleanSpeechText,
                                  })
                                }
                                title={
                                  lang === 'tr'
                                    ? 'Etkileşimli Yazı Tuvalinde düzenle'
                                    : 'Edit in Interactive Writing Canvas'
                                }
                                className={`flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-lg transition-colors cursor-pointer ${
                                  writingCanvas?.messageId === msg.id
                                    ? 'bg-[var(--editorial-accent-soft)] text-[var(--editorial-accent)] font-medium'
                                    : 'hover:bg-[var(--surf)] hover:text-[var(--tx)]'
                                }`}
                              >
                                <PenLine className="w-3 h-3" />
                                <span>{lang === 'tr' ? 'Tuval' : 'Canvas'}</span>
                              </button>
                            )}

                            {!isStreaming && cleanSpeechText && (
                              <button
                                type="button"
                                onClick={() => handlePinMessageQuote(msg)}
                                title={
                                  lang === 'tr'
                                    ? 'Yanıtı veya seçili metni alıntılara sabitle'
                                    : 'Pin reply or highlighted quote'
                                }
                                className={`flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-full transition-colors cursor-pointer ${
                                  currentChatPinnedQuotes.some((q) => q.messageId === msg.id)
                                    ? 'bg-[var(--surf)] text-[var(--tx)] font-medium'
                                    : 'hover:bg-[var(--surf)] hover:text-[var(--tx)]'
                                }`}
                              >
                                <Pin className="w-3 h-3" />
                                <span>
                                  {currentChatPinnedQuotes.some((q) => q.messageId === msg.id)
                                    ? lang === 'tr'
                                      ? 'Sabitli'
                                      : 'Pinned'
                                    : lang === 'tr'
                                      ? 'Sabitle'
                                      : 'Pin'}
                                </span>
                              </button>
                            )}

                            {!isStreaming && (
                              <button
                                type="button"
                                onClick={() => handleBranchFromMessage(idx)}
                                title={
                                  lang === 'tr'
                                    ? 'Bu yanıttan yeni bir sohbet dalı başlat'
                                    : 'Fork a new conversation from here'
                                }
                                className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-full hover:bg-[var(--surf)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                              >
                                <GitBranch className="w-3 h-3" />
                                <span>{lang === 'tr' ? 'Çatalla' : 'Fork'}</span>
                              </button>
                            )}

                            {idx === (currentChat?.messages?.length || 0) - 1 && (
                              <button
                                onClick={handleRegenerate}
                                className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-lg hover:bg-[var(--surf)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>{cText.regenerate}</span>
                              </button>
                            )}

                            {msg.modelId && isValidChatModel(msg.modelId) && (
                              <span
                                className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] text-[var(--mut)]/90 select-none sm:ml-auto"
                                title={getChatModelOption(msg.modelId).name}
                              >
                                <ModelLogo modelId={msg.modelId} className="w-[15px] h-[15px] shrink-0" />
                                <span>{getChatModelOption(msg.modelId).shortName}</span>
                              </span>
                            )}
                          </div>

                          {/* Contextual Zero-Pill Editorial Follow-Up Actions */}
                          {followUps.length > 0 && (
                            <div className="pt-2 border-t border-[var(--bd)]/55 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px]">
                              {followUps.map((fu) => (
                                <button
                                  key={fu.label}
                                  type="button"
                                  onClick={() => void handleSendMessage(fu.prompt)}
                                  className="group/fu inline-flex items-center gap-1 text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                                >
                                  <span>{fu.label}</span>
                                  <ArrowUpRight className="w-3 h-3 opacity-55 group-hover/fu:opacity-100 group-hover/fu:text-[var(--editorial-accent)] group-hover/fu:translate-x-[1px] group-hover/fu:-translate-y-[1px] transition-all" />
                                </button>
                              ))}
                            </div>
                          )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </motion.div>
              );
            })}

            {/* Live Streaming Bubble (scoped strictly to the chat being streamed or awaiting Agent plan approval) */}
            {(isStreaming || streamingAgent?.phase === 'awaiting_approval') &&
              streamingChatId === currentChat?.id && (
              <motion.div
                initial={prefersReducedMotion ? false : MESSAGE_ENTRY_INITIAL}
                animate={SPRING_ENTRY_ANIMATE}
                transition={MESSAGE_ENTRY_SPRING}
                className="w-full flex gap-3.5 items-start"
              >
                <div className="w-7 h-7 rounded-xl bg-[var(--card)] border border-[var(--bd)] shadow-[0_1px_2px_rgba(28,25,23,0.04)] flex items-center justify-center shrink-0 mt-0.5 text-[var(--tx)]">
                  <LongclawLogo className="w-[15px] h-[15px]" />
                </div>

                <div className="flex-1 min-w-0 space-y-2.5">
                  {streamingThoughts && (
                    <div className="text-xs text-[var(--mut)] space-y-2">
                      <div className="flex flex-col gap-1.5 pt-1">
                        <div className="flex items-center gap-2 font-medium">
                          <ReasoningIcon className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
                          <span className="animate-shimmer">{cText.thinking}</span>
                        </div>
                        {!streamingText && (
                          <div
                            className="w-28 h-[2px] rounded-full bg-[var(--bd)]/75 overflow-hidden relative"
                            aria-hidden="true"
                          >
                            <motion.span
                              className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-[var(--editorial-accent)]/85"
                              initial={{ x: '-100%' }}
                              animate={{ x: '220%' }}
                              transition={{
                                duration: 1.35,
                                repeat: Infinity,
                                ease: [0.4, 0, 0.2, 1],
                              }}
                            />
                          </div>
                        )}
                      </div>
                      <p className="well-3d p-3 rounded-xl text-[13px] whitespace-pre-line leading-relaxed">
                        {streamingThoughts}
                      </p>
                    </div>
                  )}

                  {streamingDeepResearch && (
                    <DeepResearchCard
                      lang={lang}
                      isLive
                      hasStreamingText={Boolean(streamingText)}
                      liveState={streamingDeepResearch}
                    />
                  )}

                  {streamingAgent && (
                    <AgentMissionCard
                      lang={lang}
                      isLive
                      hasStreamingText={Boolean(streamingText)}
                      liveState={streamingAgent}
                      hasProjectDocs={Boolean(activeProjectPayloadRef.current?.docs?.length)}
                      onApprovePlan={handleApproveAgentPlan}
                      onCancelPlan={handleCancelAgentPlan}
                      onStopRun={handleStopStreaming}
                      onOpenInspector={(run) =>
                        setInspectedAgent({ run, content: streamingText })
                      }
                    />
                  )}

                  {streamingIntel && <IntelligenceReceiptBar intel={streamingIntel} lang={lang} />}

                  {streamingText ? (
                    (() => {
                      const readyVisuals = extractChatVisualBlocks(streamingText);
                      const pendingVisual = hasIncompleteVisualBlock(streamingText);
                      const readyActions = extractWorkspaceActionBlocks(streamingText);
                      const pendingAction = hasIncompleteWorkspaceActionBlock(streamingText);
                      const cleanStreamMd = stripWorkspaceActionBlocks(
                        stripChatVisualBlocks(
                          stripWidgetBlocks(stripGmailDraftBlocks(streamingText), true),
                          true
                        ),
                        true
                      );
                      return (
                        <>
                          {cleanStreamMd && (
                            <div className="text-[15px] leading-[1.65] sm:leading-relaxed text-[var(--tx)] font-soft break-words">
                              {renderMarkdown(cleanStreamMd, {
                                copyCodeLabel: cText.codePreview.copyCode,
                                copiedCodeLabel: cText.codePreview.copiedCode,
                                enablePreviewButtons: false,
                                isStreaming: true,
                                lang,
                              })}
                            </div>
                          )}
                          {readyVisuals.length > 0 && (
                            <ChatVisualsSection blocks={readyVisuals} lang={lang} />
                          )}
                          {pendingVisual && (
                            <StreamingVisualPlaceholder kind={pendingVisual} lang={lang} />
                          )}
                          {readyActions.length > 0 && (
                            <WorkspaceActionsSection
                              actions={readyActions}
                              lang={lang}
                              workspaceConnected={workspaceConnected}
                              githubConnected={githubConnected}
                              onConnectWorkspace={() => openConnectors('gmail')}
                              onConnectGitHub={() => openConnectors('github')}
                            />
                          )}
                          {pendingAction && (
                            <StreamingActionPlaceholder type={pendingAction} lang={lang} />
                          )}
                        </>
                      );
                    })()
                  ) : streamingDeepResearch || streamingAgent ? null : generatingImage ? (
                    <motion.div
                      initial={prefersReducedMotion ? false : TOOL_CARD_INITIAL}
                      animate={SPRING_ENTRY_ANIMATE}
                      transition={TOOL_CARD_SPRING}
                      className="space-y-2.5 py-1"
                    >
                      <div className="flex items-center gap-2 text-xs text-[var(--mut)]">
                        <ImageIcon className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
                        <span className="animate-shimmer">
                          {lang === 'tr'
                            ? 'Görselin oluşturuluyor…'
                            : 'Creating your image…'}
                        </span>
                      </div>
                      <div className="w-full max-w-[360px] aspect-square rounded-2xl border border-[var(--bd)]/70 bg-[var(--surf)]/80 animate-pulse flex items-center justify-center">
                        <ImageIcon className="w-8 h-8 text-[var(--mut)]/40" />
                      </div>
                    </motion.div>
                  ) : botStatusLabel || streamingBotTurns.length > 0 || streamingBotActions.length > 0 ? (
                    <BotDiscussionCard
                      turns={streamingBotTurns}
                      actions={streamingBotActions}
                      lang={lang}
                      isLive
                      statusLabel={botStatusLabel}
                    />
                  ) : checkingWorkspaceLabel ? (
                    <motion.div
                      initial={prefersReducedMotion ? false : TOOL_CARD_INITIAL}
                      animate={SPRING_ENTRY_ANIMATE}
                      transition={TOOL_CARD_SPRING}
                      className="flex items-center gap-2 py-2 text-xs text-[var(--mut)]"
                    >
                      <ConnectorsIcon className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
                      <TextMorph text={checkingWorkspaceLabel} className="animate-shimmer" />
                    </motion.div>
                  ) : streamingSearches.length > 0 ? (
                    <motion.div
                      initial={prefersReducedMotion ? false : TOOL_CARD_INITIAL}
                      animate={SPRING_ENTRY_ANIMATE}
                      transition={TOOL_CARD_SPRING}
                      className="flex flex-col gap-2 py-1.5"
                      role="status"
                      aria-label={cText.searchingWeb}
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-[var(--mut)]">
                        <Globe className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        <span className="animate-shimmer inline-flex items-center gap-1.5 flex-wrap">
                          <TextMorph text={cText.searchingWeb} />
                          <span className="font-normal opacity-80">
                            “{streamingSearches[streamingSearches.length - 1]}”
                          </span>
                        </span>
                      </div>
                      <div
                        className="w-28 h-[2px] rounded-full bg-[var(--bd)]/75 overflow-hidden relative"
                        aria-hidden="true"
                      >
                        <motion.span
                          className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-sky-500/85"
                          initial={{ x: '-100%' }}
                          animate={{ x: '220%' }}
                          transition={{
                            duration: 1.25,
                            repeat: Infinity,
                            ease: [0.4, 0, 0.2, 1],
                          }}
                        />
                      </div>
                    </motion.div>
                  ) : !streamingThoughts ? (
                    <div
                      className="flex flex-col justify-center gap-2 min-h-[28px] py-0.5"
                      role="status"
                      aria-label={cText.thinking}
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-[var(--mut)]">
                        <ReasoningIcon className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
                        <TextMorph text={cText.thinking} className="animate-shimmer" />
                      </div>
                      <div
                        className="w-28 h-[2px] rounded-full bg-[var(--bd)]/75 overflow-hidden relative"
                        aria-hidden="true"
                      >
                        <motion.span
                          className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-[var(--editorial-accent)]/85"
                          initial={{ x: '-100%' }}
                          animate={{ x: '220%' }}
                          transition={{
                            duration: 1.35,
                            repeat: Infinity,
                            ease: [0.4, 0, 0.2, 1],
                          }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              </motion.div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Bottom Floating Composer Dock with Soft Top Dissolve */}
        <div className="print-hide relative z-10 px-3 pt-1 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-1 sm:pb-6 bg-transparent shrink-0">
          <div
            aria-hidden="true"
            className="chat-composer-fade pointer-events-none absolute inset-x-0 -top-9 h-10"
          />
          <div className="max-w-[46rem] mx-auto relative">
            {/* Subtle Floating Scroll-to-Bottom Button */}
            <AnimatePresence>
              {showScrollToBottom && !slashMenuOpen && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => scrollToBottom('smooth')}
                  aria-label={lang === 'tr' ? 'En alta kaydır' : 'Scroll to bottom'}
                  title={lang === 'tr' ? 'En alta kaydır' : 'Scroll to bottom'}
                  className="surface-3d-elevated absolute -top-11 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer z-30"
                >
                  <ChevronDown className="w-4 h-4" />
                </motion.button>
              )}
            </AnimatePresence>

            {/* Slash Command Autocomplete Popover */}
            <AnimatePresence>
              {slashMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.99 }}
                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  role="listbox"
                  aria-label={lang === 'tr' ? 'Komutlar' : 'Commands'}
                  className="surface-3d-elevated absolute left-0 right-0 bottom-full mb-2 rounded-2xl overflow-hidden z-40"
                >
                  <div className="px-3.5 py-2 border-b border-[var(--bd)]/75 flex items-center justify-between gap-2 text-[11px] text-[var(--mut)]">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Terminal className="w-3 h-3" />
                      <span>{lang === 'tr' ? 'Komutlar' : 'Commands'}</span>
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSlashMenuDismissed(true);
                        openSettings('commands');
                      }}
                      className="text-[11px] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                    >
                      {lang === 'tr' ? '+ Ayarlarda komut ekle' : '+ Add command in Settings'}
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto py-1">
                    {filteredSlashCommands.map((cmd, idx) => {
                      const active = idx === slashSelectedIndex;
                      return (
                        <button
                          key={cmd.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onMouseEnter={() => setSlashSelectedIndex(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectSlashCommand(cmd, true);
                          }}
                          className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            active ? 'bg-[var(--surf)] text-[var(--tx)]' : 'text-[var(--tx)]/90 hover:bg-[var(--surf)]/60'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {cmd.connectorId === 'gmail' && <GmailIcon className="w-3.5 h-3.5 shrink-0" />}
                            {cmd.connectorId === 'calendar' && (
                              <GoogleCalendarIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.connectorId === 'drive' && (
                              <GoogleDriveIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.connectorId === 'docs' && (
                              <GoogleDocsIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.connectorId === 'sheets' && (
                              <GoogleSheetsIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.connectorId === 'slides' && (
                              <GoogleSlidesIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.connectorId === 'contacts' && (
                              <GoogleContactsIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.connectorId === 'tasks' && (
                              <GoogleTasksIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.connectorId === 'github' && (
                              <GitHubIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.connectorId === 'notion' && (
                              <NotionIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.connectorId === 'linear' && (
                              <LinearIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.actionType === 'deep_research' && (
                              <Telescope className="w-3.5 h-3.5 shrink-0 text-[var(--editorial-accent)]" />
                            )}
                            {cmd.actionType === 'schedule' && (
                              <CalendarClock className="w-3.5 h-3.5 shrink-0 text-[var(--mut)]" />
                            )}
                            {cmd.actionType === 'maps' && (
                              <GoogleMapsIcon className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {cmd.actionType === 'remember' && (
                              <Brain className="w-3.5 h-3.5 shrink-0 text-[var(--editorial-accent)]" />
                            )}
                            {cmd.actionType === 'persona' && (
                              <Sparkles className="w-3.5 h-3.5 shrink-0 text-[var(--editorial-accent)]" />
                            )}
                            {cmd.actionType === 'canvas' && (
                              <PenLine className="w-3.5 h-3.5 shrink-0 text-[var(--editorial-accent)]" />
                            )}
                            <span
                              className={`text-xs font-semibold shrink-0 ${
                                active ? 'text-[var(--editorial-accent)]' : 'text-[var(--tx)]'
                              }`}
                            >
                              /{cmd.name}
                            </span>
                            <span className="text-xs text-[var(--mut)] truncate">
                              {cmd.description}
                            </span>
                          </div>
                          {cmd.isCustom && (
                            <span className="text-[10px] font-medium text-[var(--mut)] shrink-0">
                              {lang === 'tr' ? 'Özel' : 'Custom'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Silent Auto-Learned Memory Confirmation Pill with 1-Tap Undo */}
            <AnimatePresence>
              {memorySuggestion && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] as const }}
                  className="mb-2 px-3.5 py-2 rounded-xl bg-[var(--card)] border border-[var(--tx)]/25 flex items-center justify-between gap-3 text-xs shadow-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Brain className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                    <span className="text-[var(--mut)] shrink-0 font-medium">
                      {lang === 'tr' ? 'Hatırlandı:' : 'Remembered:'}
                    </span>
                    <span className="text-[var(--tx)] font-semibold truncate">
                      “{memorySuggestion.text}”
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleUndoAutoLearnedMemory()}
                      disabled={undoingAutoMemory}
                      className="px-2.5 py-1 rounded-md border border-[var(--tx)] text-[var(--tx)] hover:bg-[var(--tx)] hover:text-[var(--bg)] text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-40"
                    >
                      {lang === 'tr' ? 'Geri Al' : 'Undo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMemorySuggestion(null)}
                      aria-label={lang === 'tr' ? 'Kapat' : 'Dismiss'}
                      className="w-6 h-6 rounded-md text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Sculpted 3D Floating Command Composer Dock */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isDraggingFiles) setIsDraggingFiles(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setIsDraggingFiles(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFiles(false);
                if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
                  void processIncomingFiles(e.dataTransfer.files);
                }
              }}
              className={`composer-3d relative rounded-[24px] px-4 pt-3.5 pb-2.5 sm:px-4.5 sm:pt-4 sm:pb-3 ${
                isDraggingFiles ? 'ring-2 ring-[var(--editorial-accent)]/35 border-[var(--editorial-accent)]' : ''
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.txt,.md,.json,.csv,.py,.js,.html,.ts,.tsx,.jsx,.css"
                multiple
                onChange={handleFileUpload}
                className="hidden"
              />

              {(attachedImages.length > 0 || attachedDocs.length > 0) && (
                <div className="flex flex-wrap items-center gap-2 pb-2.5 mb-2 border-b border-[var(--bd)]/65">
                  {attachedImages.map((img) => (
                    <div
                      key={img.id}
                      className="photo-frame-3d relative group w-14 h-14 rounded-xl overflow-hidden bg-[var(--surf)] shrink-0"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="w-full h-full object-cover block cursor-zoom-in"
                        onClick={() => setLightboxImageSrc(img.dataUrl)}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setAttachedImages((prev) => prev.filter((item) => item.id !== img.id))
                        }
                        aria-label={lang === 'tr' ? 'Görseli kaldır' : 'Remove image'}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {attachedDocs.map((doc) => {
                    const sizeLabel =
                      doc.sizeBytes >= 1024 * 1024
                        ? `${(doc.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                        : `${Math.max(1, Math.round(doc.sizeBytes / 1024))} KB`;
                    return (
                      <div
                        key={doc.id}
                        className="relative flex items-center gap-2 pl-2.5 pr-2 py-2 rounded-xl bg-[var(--surf)] border border-[var(--bd)] max-w-[220px] shrink-0"
                      >
                        <FileText className="w-4 h-4 text-[var(--editorial-accent)] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--tx)] truncate">
                            {doc.name}
                          </div>
                          <div className="text-[10px] text-[var(--mut)] tabular-nums">
                            PDF · {sizeLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachedDocs((prev) => prev.filter((item) => item.id !== doc.id))
                          }
                          aria-label={lang === 'tr' ? 'PDF dosyasını kaldır' : 'Remove PDF'}
                          className="w-5 h-5 rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--bg)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {imageMode && (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--bd)]/65 text-xs">
                  <div className="flex items-center gap-2 text-[var(--tx)] font-medium">
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {attachedImages.length > 0
                        ? lang === 'tr'
                          ? 'Görsel düzenleme modu'
                          : 'Image edit mode'
                        : lang === 'tr'
                          ? 'Görsel oluşturma modu'
                          : 'Image creation mode'}
                    </span>
                    {imageCooldownSec > 0 && (
                      <span className="text-[11px] font-normal text-[var(--mut)] tabular-nums">
                        · {lang === 'tr' ? `${imageCooldownSec} sn` : `${imageCooldownSec}s`}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {(['1:1', '16:9', '4:3', '9:16'] as const).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setImageAspectRatio(ratio)}
                        className={`px-1.5 py-0.5 text-[11px] tabular-nums transition-colors cursor-pointer border-b ${
                          imageAspectRatio === ratio
                            ? 'text-[var(--tx)] border-[var(--editorial-accent)] font-semibold'
                            : 'text-[var(--mut)] border-transparent hover:text-[var(--tx)]'
                        }`}
                      >
                        {ratio}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setImageMode(false)}
                      className="p-1 ml-1 rounded-full text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                      aria-label={lang === 'tr' ? 'Görsel modunu kapat' : 'Exit image mode'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {botMode && !imageMode && (
                <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--bd)]/65 text-xs">
                  <div className="flex items-center gap-2 text-[var(--tx)] font-medium min-w-0">
                    <Bot className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {lang === 'tr'
                        ? 'Longclaw Botlar · Nova, Kael ve Vex canlı tartışır'
                        : 'Longclaw Bots · Nova, Kael & Vex debate live'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBotMode(false)}
                    className="p-1 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                    aria-label={lang === 'tr' ? 'Bot modunu kapat' : 'Exit bot mode'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {deepResearchMode && !imageMode && !botMode && !agentMode && (
                <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--bd)]/65 text-xs">
                  <div className="flex items-center gap-2 text-[var(--tx)] font-medium min-w-0">
                    <Telescope className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
                    <span className="truncate">
                      {lang === 'tr'
                        ? 'Deep Research · Çok adımlı web taraması, okuma ve kaynaklı rapor'
                        : 'Deep Research · Multi-step web search, source reading & cited report'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeepResearchMode(false)}
                    className="p-1 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                    aria-label={lang === 'tr' ? 'Deep Research modunu kapat' : 'Exit Deep Research mode'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {agentMode && !imageMode && !botMode && !deepResearchMode && (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--bd)]/65 text-xs">
                  <div className="flex items-center gap-2 text-[var(--tx)] font-medium min-w-0">
                    <Cpu className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
                    <span className="truncate">
                      {lang === 'tr'
                        ? 'Otonom Ajan · Planla, web araştır, Python çalıştır ve doğrula'
                        : 'Autonomous Agent · Plan, research web, run Python & verify'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div
                      role="group"
                      aria-label={lang === 'tr' ? 'Ajan çalışma modu' : 'Agent execution mode'}
                      className="inline-flex items-center p-0.5 rounded-lg bg-[var(--surf)] border border-[var(--bd)]"
                    >
                      <button
                        type="button"
                        onClick={() => setAgentAutoRun(true)}
                        aria-pressed={agentAutoRun}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          agentAutoRun
                            ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                            : 'text-[var(--mut)] hover:text-[var(--tx)]'
                        }`}
                      >
                        {lang === 'tr' ? 'Otomatik' : 'Auto-Run'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAgentAutoRun(false)}
                        aria-pressed={!agentAutoRun}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          !agentAutoRun
                            ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                            : 'text-[var(--mut)] hover:text-[var(--tx)]'
                        }`}
                      >
                        {lang === 'tr' ? 'Planı Onayla' : 'Review Plan'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setAgentMode(false)}
                      className="p-1 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                      aria-label={lang === 'tr' ? 'Otonom Ajan modunu kapat' : 'Exit Autonomous Agent mode'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <AnimatePresence initial={false}>
                {(voice.isRecording || voice.isTranscribing) && (
                  <motion.div
                    key="voice-bar"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center justify-between gap-3 pb-2.5 mb-2 border-b border-[var(--bd)]/65 text-xs"
                    role="status"
                    aria-live="polite"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {voice.isRecording ? (
                        <>
                          <span className="w-2 h-2 rounded-full bg-[var(--tx)] animate-pulse shrink-0" />
                          <div
                            className="flex items-center gap-[3px] h-4 shrink-0"
                            aria-hidden="true"
                          >
                            {voice.audioLevels.map((lvl, idx) => (
                              <span
                                key={idx}
                                className="w-[2.5px] rounded-full bg-[var(--tx)] transition-[height] duration-75"
                                style={{ height: `${Math.round(4 + lvl * 13)}px` }}
                              />
                            ))}
                          </div>
                          <span className="font-medium text-[var(--tx)] truncate">
                            {voice.interimTranscript || cText.voice.listeningLabel}
                          </span>
                          <span className="text-[11px] text-[var(--mut)] tabular-nums shrink-0">
                            {formatVoiceDuration(voice.elapsedSeconds)}
                          </span>
                        </>
                      ) : (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--tx)] shrink-0" />
                          <span className="font-medium text-[var(--tx)] truncate">
                            {cText.voice.transcribingLabel}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={voice.cancelRecording}
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                        title={cText.voice.cancelTitle}
                        aria-label={cText.voice.cancelTitle}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      {voice.isRecording && (
                        <button
                          type="button"
                          onClick={voice.stopRecording}
                          className="w-7 h-7 rounded-full bg-[var(--ac)] text-[var(--on)] hover:opacity-90 flex items-center justify-center transition-opacity cursor-pointer"
                          title={cText.voice.stopTitle}
                          aria-label={cText.voice.stopTitle}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.3]" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}

                {voiceError && !voice.isRecording && !voice.isTranscribing && (
                  <motion.div
                    key="voice-error"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--bd)] text-xs text-[var(--tx)]"
                    role="alert"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{voiceError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVoiceError(null)}
                      aria-label={t.common.close}
                      className="p-0.5 rounded-full hover:bg-[var(--surf)] text-current shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              <textarea
                ref={textareaRef}
                rows={1}
                value={inputMessage}
                onChange={handleInputChange}
                onPaste={handleTextareaPaste}
                onKeyDown={(e) => {
                  if (slashMenuOpen) {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setSlashSelectedIndex((prev) => (prev + 1) % filteredSlashCommands.length);
                      return;
                    }
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setSlashSelectedIndex(
                        (prev) =>
                          (prev - 1 + filteredSlashCommands.length) % filteredSlashCommands.length
                      );
                      return;
                    }
                    if (e.key === 'Tab') {
                      e.preventDefault();
                      const chosen = filteredSlashCommands[slashSelectedIndex];
                      if (chosen) handleSelectSlashCommand(chosen, false);
                      return;
                    }
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      const chosen = filteredSlashCommands[slashSelectedIndex];
                      if (chosen) {
                        // If user typed an exact custom command that does not expect extra input, run it directly
                        const exactTyped =
                          inputMessage.trim().slice(1).toLowerCase() === chosen.name.toLowerCase();
                        if (exactTyped && chosen.kind === 'custom' && !chosen.expectsArgs) {
                          handleSendMessage();
                        } else {
                          handleSelectSlashCommand(chosen, true);
                        }
                      }
                      return;
                    }
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setSlashMenuDismissed(true);
                      return;
                    }
                  }

                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={
                  imageMode
                    ? lang === 'tr'
                      ? 'Nasıl bir görsel çizmemi istersin? (örn. gün batımında İstanbul Boğazı)'
                      : 'Describe the picture you have in mind...'
                    : botMode
                      ? lang === 'tr'
                        ? 'Longclaw Bot’a görev ver (araştır, hesapla, kod yaz…)'
                        : 'Give Longclaw Bot a task (search, compute, build code…)'
                      : deepResearchMode
                        ? lang === 'tr'
                          ? 'Deep Research için bir konu veya soru yaz… (örn. 2026 katı hal batarya kıyaslaması)'
                          : 'Enter a topic or question for Deep Research…'
                        : agentMode
                          ? lang === 'tr'
                            ? 'Otonom Ajana çok adımlı araştırma veya kodlama görevi ver…'
                            : 'Give the Autonomous Agent a multi-step research or coding goal…'
                          : attachedDocs.length > 0
                            ? lang === 'tr'
                              ? 'Eklediğin PDF hakkında ne soracaksın?'
                              : 'Ask anything about your PDF...'
                            : attachedImages.length > 0
                              ? lang === 'tr'
                                ? 'Eklediğin görsel hakkında ne soracaksın?'
                                : 'What should we look at in this image?'
                              : cText.inputPlaceholder
                }
                className="w-full bg-transparent border-0 outline-none focus:outline-none focus-visible:outline-none appearance-none resize-none px-1 pb-2 text-base sm:text-sm leading-relaxed text-[var(--tx)] placeholder:text-[var(--mut)] max-h-40 sm:max-h-44 min-h-[42px] sm:min-h-[38px]"
              />

              <div className="flex items-center justify-between gap-2 pt-1.5">
                <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1">
                  {/* Direct Attach File Button (44px native mobile target) */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-11 h-11 sm:w-8 sm:h-8 flex items-center justify-center rounded-xl text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] active:scale-[0.95] transition-all cursor-pointer shrink-0"
                    title={cText.attachFileTitle}
                    aria-label={cText.attachFileTitle}
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  {/* Unified Progressive + Tools Menu (Desktop Popover + Native Mobile Bottom Sheet) */}
                  <div ref={composerToolsRef} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setModelMenuOpen(false);
                        setPersonaSwitcherOpen(false);
                        setComposerToolsOpen((prev) => !prev);
                      }}
                      className={`h-11 sm:h-8 px-3 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-xl active:scale-[0.96] transition-all cursor-pointer text-xs font-medium ${
                        imageMode || botMode || deepResearchMode || agentMode || writingCanvas
                          ? 'bg-[var(--editorial-accent)] text-[var(--on)]'
                          : composerToolsOpen
                            ? 'bg-[var(--surf)] text-[var(--tx)]'
                            : 'text-[var(--tx)]/80 hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                      }`}
                      title={lang === 'tr' ? 'Araçlar ve Modlar' : 'Tools & Modes'}
                      aria-label={lang === 'tr' ? 'Araçlar ve Modlar' : 'Tools & Modes'}
                      aria-expanded={composerToolsOpen}
                    >
                      <Plus
                        className={`w-4 h-4 transition-transform duration-150 shrink-0 ${
                          composerToolsOpen ? 'rotate-45' : ''
                        }`}
                      />
                      <span className="hidden sm:inline">
                        {lang === 'tr' ? 'Araçlar' : 'Tools'}
                      </span>
                      {anyConnectorConnected &&
                        enabledConnectorCount > 0 &&
                        !(imageMode || botMode || deepResearchMode || agentMode || writingCanvas) && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                        )}
                    </button>

                    {/* Mobile Backdrop for Native Tools Bottom Sheet */}
                    <AnimatePresence>
                      {composerToolsOpen && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.16 }}
                          onClick={() => setComposerToolsOpen(false)}
                          className="fixed inset-0 z-[84] bg-black/50 backdrop-blur-[2px] sm:hidden"
                        />
                      )}
                    </AnimatePresence>

                    <AnimatePresence>
                      {composerToolsOpen && (
                        <motion.div
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, y: 18 }}
                          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                          className="fixed inset-x-0 bottom-0 z-[85] rounded-t-3xl border-t border-[var(--bd)] bg-[var(--bg)] shadow-2xl pb-[max(1rem,env(safe-area-inset-bottom))] max-h-[82dvh] overflow-y-auto scroll-touch-smooth sm:surface-3d-elevated sm:absolute sm:inset-x-auto sm:left-0 sm:bottom-full sm:mb-2 sm:w-80 sm:max-h-[min(70vh,28rem)] sm:rounded-2xl sm:border sm:pb-1.5 sm:z-50"
                        >
                          {/* Native Mobile Drag Handle + Title */}
                          <div className="sm:hidden sticky top-0 z-10 bg-[var(--bg)]/95 backdrop-blur-sm pt-2.5 pb-2 px-4 border-b border-[var(--bd)]">
                            <div className="w-10 h-1 rounded-full bg-[var(--bd)] mx-auto mb-2.5" />
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-semibold text-[var(--tx)]">
                                {lang === 'tr' ? 'Araçlar ve Modlar' : 'Tools & Modes'}
                              </span>
                              <button
                                type="button"
                                onClick={() => setComposerToolsOpen(false)}
                                className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
                                aria-label={lang === 'tr' ? 'Kapat' : 'Close'}
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="p-3 sm:p-2 space-y-3 sm:space-y-2">
                            {/* Section 1: Modes & Visual Creation (2-col tactile grid) */}
                            <div>
                              <p className="px-1.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--mut)]">
                                {lang === 'tr' ? 'Modlar ve Oluşturma' : 'Modes & Create'}
                              </p>
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerToolsOpen(false);
                                    setAgentMode((prev) => {
                                      const next = !prev;
                                      if (next) {
                                        setImageMode(false);
                                        setBotMode(false);
                                        setDeepResearchMode(false);
                                      }
                                      return next;
                                    });
                                    textareaRef.current?.focus();
                                  }}
                                  className={`min-h-[48px] sm:min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer text-left ${
                                    agentMode
                                      ? 'border-[var(--editorial-accent)] bg-[var(--editorial-accent)] text-[var(--on)]'
                                      : 'border-[var(--bd)] bg-[var(--card)]/70 text-[var(--tx)] hover:bg-[var(--surf)]'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <Cpu className="w-4 h-4 shrink-0" />
                                    <span className="truncate">
                                      {lang === 'tr' ? 'Otonom Ajan' : 'Agent'}
                                    </span>
                                  </span>
                                  {agentMode && <Check className="w-3.5 h-3.5 shrink-0" />}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerToolsOpen(false);
                                    setDeepResearchMode((prev) => {
                                      const next = !prev;
                                      if (next) {
                                        setImageMode(false);
                                        setBotMode(false);
                                        setAgentMode(false);
                                      }
                                      return next;
                                    });
                                    textareaRef.current?.focus();
                                  }}
                                  className={`min-h-[48px] sm:min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer text-left ${
                                    deepResearchMode
                                      ? 'border-[var(--editorial-accent)] bg-[var(--editorial-accent)] text-[var(--on)]'
                                      : 'border-[var(--bd)] bg-[var(--card)]/70 text-[var(--tx)] hover:bg-[var(--surf)]'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <Telescope className="w-4 h-4 shrink-0" />
                                    <span className="truncate">
                                      {lang === 'tr' ? 'Araştırma' : 'Research'}
                                    </span>
                                  </span>
                                  {deepResearchMode && <Check className="w-3.5 h-3.5 shrink-0" />}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerToolsOpen(false);
                                    if (!platformConfig.imageGenEnabled && !isAdminUser) {
                                      showWorkspaceToast(
                                        lang === 'tr'
                                          ? 'Görsel üretimi şu anda platform ayarlarından devre dışı.'
                                          : 'Image generation is currently disabled in platform settings.'
                                      );
                                      return;
                                    }
                                    setImageMode((prev) => {
                                      const next = !prev;
                                      if (next) {
                                        setBotMode(false);
                                        setDeepResearchMode(false);
                                        setAgentMode(false);
                                      }
                                      return next;
                                    });
                                    textareaRef.current?.focus();
                                  }}
                                  className={`min-h-[48px] sm:min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer text-left ${
                                    imageMode
                                      ? 'border-[var(--editorial-accent)] bg-[var(--editorial-accent)] text-[var(--on)]'
                                      : 'border-[var(--bd)] bg-[var(--card)]/70 text-[var(--tx)] hover:bg-[var(--surf)]'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <ImageIcon className="w-4 h-4 shrink-0" />
                                    <span className="truncate">
                                      {lang === 'tr' ? 'Görsel' : 'Image'}
                                    </span>
                                  </span>
                                  {imageMode && <Check className="w-3.5 h-3.5 shrink-0" />}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerToolsOpen(false);
                                    setBotMode((prev) => {
                                      const next = !prev;
                                      if (next) {
                                        setImageMode(false);
                                        setDeepResearchMode(false);
                                        setAgentMode(false);
                                      }
                                      return next;
                                    });
                                    textareaRef.current?.focus();
                                  }}
                                  className={`min-h-[48px] sm:min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer text-left ${
                                    botMode
                                      ? 'border-[var(--editorial-accent)] bg-[var(--editorial-accent)] text-[var(--on)]'
                                      : 'border-[var(--bd)] bg-[var(--card)]/70 text-[var(--tx)] hover:bg-[var(--surf)]'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <Bot className="w-4 h-4 shrink-0" />
                                    <span className="truncate">Longclaw Bots</span>
                                  </span>
                                  {botMode && <Check className="w-3.5 h-3.5 shrink-0" />}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerToolsOpen(false);
                                    setInputMessage((prev) =>
                                      prev.trim()
                                        ? prev
                                        : lang === 'tr'
                                          ? 'Etkileşimli grafik ve sıralanabilir tablo oluştur: '
                                          : 'Create an interactive chart and sortable table for: '
                                    );
                                    requestAnimationFrame(() => textareaRef.current?.focus());
                                  }}
                                  className="min-h-[48px] sm:min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--bd)] bg-[var(--card)]/70 text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                                >
                                  <BarChart3 className="w-4 h-4 shrink-0 text-[var(--tx)]" />
                                  <span className="truncate">
                                    {lang === 'tr' ? 'Grafik / Tablo' : 'Chart & Table'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerToolsOpen(false);
                                    setInputMessage((prev) =>
                                      prev.trim()
                                        ? prev
                                        : lang === 'tr'
                                          ? 'Etkileşimli görsel zihin haritası (mind map) oluştur: '
                                          : 'Create an interactive visual mind map for: '
                                    );
                                    requestAnimationFrame(() => textareaRef.current?.focus());
                                  }}
                                  className="min-h-[48px] sm:min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--bd)] bg-[var(--card)]/70 text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                                >
                                  <GitBranch className="w-4 h-4 shrink-0 text-[var(--tx)]" />
                                  <span className="truncate">
                                    {lang === 'tr' ? 'Zihin Haritası' : 'Mind Map'}
                                  </span>
                                </button>
                              </div>
                            </div>

                            {/* Section 2: Workspace & Context */}
                            <div className="pt-2 border-t border-[var(--bd)] space-y-0.5">
                              <p className="px-1.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--mut)]">
                                {lang === 'tr' ? 'Çalışma Alanı' : 'Workspace'}
                              </p>

                              {currentChat && onUpdateChatMeta && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setComposerToolsOpen(false);
                                    if (activeChatFolder) {
                                      setEditingProjectFolderId(activeChatFolder.id);
                                    } else {
                                      setOrganizerChatId(currentChat.id);
                                    }
                                  }}
                                  className="w-full min-h-[46px] sm:min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] sm:text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                                >
                                  <span className="inline-flex items-center gap-2.5 min-w-0">
                                    <BookOpen className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[var(--mut)] shrink-0" />
                                    <span className="truncate">
                                      {activeChatFolder
                                        ? activeChatFolder.name
                                        : lang === 'tr'
                                          ? 'Proje ve Etiket Ata'
                                          : 'Assign Project & Tags'}
                                    </span>
                                  </span>
                                  {activeChatFolder && (
                                    <span className="text-[11px] text-[var(--mut)] shrink-0">
                                      {activeProjectDocs.length > 0
                                        ? `${activeProjectDocs.length} doc`
                                        : lang === 'tr'
                                          ? 'Düzenle'
                                          : 'Edit'}
                                    </span>
                                  )}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setComposerToolsOpen(false);
                                  if (writingCanvas) {
                                    setWritingCanvas(null);
                                    setCanvasExpanded(false);
                                  } else {
                                    const lastAssistant = [...(currentChat?.messages || [])]
                                      .reverse()
                                      .find((m) => m.role === 'assistant' && m.content.trim().length > 0);
                                    const seedContent = lastAssistant
                                      ? stripBotProtocolArtifacts(
                                          stripWidgetBlocks(lastAssistant.content)
                                        ).trim()
                                      : '';
                                    openWritingCanvas({
                                      messageId: lastAssistant?.id ?? null,
                                      content: seedContent,
                                    });
                                  }
                                }}
                                className="w-full min-h-[46px] sm:min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] sm:text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                              >
                                <span className="inline-flex items-center gap-2.5">
                                  <PenLine className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[var(--mut)] shrink-0" />
                                  <span>{lang === 'tr' ? 'Yazı Tuvali' : 'Writing Canvas'}</span>
                                </span>
                                {writingCanvas && <Check className="w-3.5 h-3.5 text-[var(--tx)]" />}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setComposerToolsOpen(false);
                                  openConnectors('gmail');
                                }}
                                className="w-full min-h-[46px] sm:min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] sm:text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                              >
                                <span className="inline-flex items-center gap-2.5">
                                  <ConnectorsIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[var(--mut)] shrink-0" />
                                  <span>{cText.connectors.title}</span>
                                </span>
                                {anyConnectorConnected && enabledConnectorCount > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    {enabledConnectorCount}/11
                                  </span>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setComposerToolsOpen(false);
                                  openPersonalization('memory', null);
                                }}
                                className="w-full min-h-[46px] sm:min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] sm:text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                              >
                                <span className="inline-flex items-center gap-2.5 min-w-0">
                                  <Brain className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[var(--mut)] shrink-0" />
                                  <span className="truncate">
                                    {lang === 'tr' ? 'Hafıza ve Kişilik' : 'Memory & Personas'}
                                  </span>
                                </span>
                                <span className="text-[11px] text-[var(--mut)] truncate max-w-[92px] shrink-0">
                                  {activePersona
                                    ? activePersona.name
                                    : activeMemoryTexts.length > 0
                                      ? `${activeMemoryTexts.length}`
                                      : ''}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setComposerToolsOpen(false);
                                  openPromptLibrary(null, null);
                                }}
                                className="w-full min-h-[46px] sm:min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] sm:text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                              >
                                <span className="inline-flex items-center gap-2.5">
                                  <BookMarked className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[var(--mut)] shrink-0" />
                                  <span>{lang === 'tr' ? 'İstem Kütüphanesi' : 'Prompt Library'}</span>
                                </span>
                                {savedPrompts.length > 0 && (
                                  <span className="text-[11px] text-[var(--mut)] tabular-nums">
                                    {savedPrompts.length}
                                  </span>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setComposerToolsOpen(false);
                                  openScheduledChats(inputMessage.trim());
                                }}
                                className="w-full min-h-[46px] sm:min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] sm:text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer text-left"
                              >
                                <span className="inline-flex items-center gap-2.5">
                                  <CalendarClock className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[var(--mut)] shrink-0" />
                                  <span>{lang === 'tr' ? 'Sohbeti zamanla' : 'Schedule chat'}</span>
                                </span>
                                {activeScheduledCount > 0 && (
                                  <span className="text-[11px] text-[var(--mut)] tabular-nums">
                                    {activeScheduledCount}
                                  </span>
                                )}
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Active Mode Indicator Chip (1-tap clear) */}
                  {(agentMode || deepResearchMode || imageMode || botMode) && (
                    <button
                      type="button"
                      onClick={() => {
                        setAgentMode(false);
                        setDeepResearchMode(false);
                        setImageMode(false);
                        setBotMode(false);
                      }}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-[var(--surf)] border border-[var(--bd)] text-[11.5px] font-medium text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer shrink-0 max-w-[128px]"
                      title={lang === 'tr' ? 'Modu kapat' : 'Clear active mode'}
                    >
                      <span className="truncate">
                        {agentMode
                          ? lang === 'tr'
                            ? 'Ajan'
                            : 'Agent'
                          : deepResearchMode
                            ? lang === 'tr'
                              ? 'Araştırma'
                              : 'Research'
                            : imageMode
                              ? lang === 'tr'
                                ? 'Görsel'
                                : 'Image'
                              : 'Bots'}
                      </span>
                      <X className="w-3 h-3 text-[var(--mut)] shrink-0" />
                    </button>
                  )}

                  <span
                    aria-hidden="true"
                    className="hidden sm:block w-px h-4 bg-[var(--bd)] mx-0.5 shrink-0"
                  />

                  {/* Model Selector inside Typing Bar (Desktop Popover + Native Mobile Bottom Sheet) */}
                  <div ref={modelMenuRef} className="min-w-0 max-w-full">
                    <button
                      type="button"
                      onClick={() => {
                        setComposerToolsOpen(false);
                        setModelMenuOpen((prev) => !prev);
                      }}
                      aria-expanded={modelMenuOpen}
                      aria-haspopup="listbox"
                      className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 min-h-[44px] sm:min-h-[34px] max-w-full rounded-xl text-xs font-medium text-[var(--tx)]/85 hover:text-[var(--tx)] hover:bg-[var(--surf)] active:scale-[0.97] transition-all cursor-pointer"
                      title={cText.selectModelTitle}
                    >
                      <ModelLogo modelId={selectedModel} className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px] shrink-0" />
                      <span className="hidden sm:inline truncate">{activeModelDisplayName}</span>
                      <span className="sm:hidden truncate max-w-[96px]">{activeModelShortName}</span>
                      <ChevronUp
                        className={`w-3.5 h-3.5 text-[var(--mut)] shrink-0 transition-transform duration-200 ${
                          modelMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {/* Mobile Backdrop for Native Model Bottom Sheet */}
                    <AnimatePresence>
                      {modelMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.16 }}
                          onClick={() => setModelMenuOpen(false)}
                          className="fixed inset-0 z-[84] bg-black/50 backdrop-blur-[2px] sm:hidden"
                        />
                      )}
                    </AnimatePresence>

                    <AnimatePresence>
                      {modelMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 18 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 18 }}
                          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                          role="listbox"
                          aria-label={cText.modelSelectionAria}
                          className="fixed inset-x-0 bottom-0 z-[85] rounded-t-3xl border-t border-[var(--bd)] bg-[var(--bg)] shadow-2xl pb-[max(1rem,env(safe-area-inset-bottom))] max-h-[82dvh] overflow-y-auto scroll-touch-smooth p-2.5 space-y-0.5 sm:surface-3d-elevated sm:absolute sm:inset-x-auto sm:left-3 sm:bottom-14 sm:w-80 sm:max-w-[calc(100%-1.5rem)] sm:max-h-[min(65dvh,28rem)] sm:rounded-2xl sm:border sm:p-1.5 sm:z-50"
                        >
                          {/* Native Mobile Drag Handle */}
                          <div className="sm:hidden sticky top-0 z-10 bg-[var(--bg)]/95 backdrop-blur-sm pt-1 pb-2 px-2 mb-1 border-b border-[var(--bd)]">
                            <div className="w-10 h-1 rounded-full bg-[var(--bd)] mx-auto mb-2" />
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-semibold text-[var(--tx)]">
                                {cText.chooseModel}
                              </span>
                              <button
                                type="button"
                                onClick={() => setModelMenuOpen(false)}
                                className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
                                aria-label={lang === 'tr' ? 'Kapat' : 'Close'}
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {isGuest ? (
                            <>
                              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--mut)]">
                                <span>
                                  {lang === 'tr' ? 'Misafir · 1.0 Modelleri' : 'Guest · 1.0 Models'}
                                </span>
                                <span className="text-[10px] font-semibold text-[var(--editorial-accent)]">
                                  1.0
                                </span>
                              </div>
                              {GUEST_MODELS.map((m) => {
                                const isSelected = m.id === selectedModel;
                                const localizedModel = t.models[m.id];
                                return (
                                  <button
                                    key={m.id}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => {
                                      setSelectedModel(m.id);
                                      setModelMenuOpen(false);
                                    }}
                                    className={`w-full min-h-[54px] sm:min-h-0 flex items-start gap-3 p-3 sm:p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                                      isSelected
                                        ? 'bg-[var(--surf)]/90 text-[var(--tx)]'
                                        : 'hover:bg-[var(--surf)]/55 text-[var(--tx)]'
                                    }`}
                                  >
                                    <ModelLogo modelId={m.id} className="w-[22px] h-[22px] shrink-0 mt-0.5" />
                                    <div className="flex-1 min-w-0">
                                      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs font-semibold text-[var(--tx)]">
                                        <span>{m.shortName}</span>
                                        <span className="text-[11px] font-normal text-[var(--mut)]">
                                          · {localizedModel.tagline}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-[var(--mut)] leading-snug mt-0.5">
                                        {localizedModel.description}
                                      </p>
                                    </div>
                                    {isSelected && (
                                      <Check className="w-4 h-4 text-[var(--editorial-accent)] shrink-0 mt-0.5" />
                                    )}
                                  </button>
                                );
                              })}

                              <div className="pt-1.5 mt-1.5 border-t border-[var(--bd)] space-y-0.5">
                                <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--mut)]">
                                  <button
                                    type="button"
                                    onClick={() => setOtherModelsOpen((prev) => !prev)}
                                    className="inline-flex items-center gap-1.5 hover:text-[var(--tx)] transition-colors cursor-pointer"
                                  >
                                    <Lock className="w-3 h-3 shrink-0" />
                                    <span>
                                      {lang === 'tr'
                                        ? '1.1+ Modeller · Hesap gerekir'
                                        : '1.1+ Models · Sign in to unlock'}
                                    </span>
                                    <ChevronDown
                                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                        otherModelsOpen ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </button>
                                  {onOpenAuth && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setModelMenuOpen(false);
                                        onOpenAuth('up');
                                      }}
                                      className="text-[11px] font-semibold text-[var(--editorial-accent)] hover:underline cursor-pointer shrink-0"
                                    >
                                      {lang === 'tr' ? 'Giriş yap' : 'Sign in'}
                                    </button>
                                  )}
                                </div>
                                {otherModelsOpen &&
                                  [...FAMILY_MODELS, ...OTHER_MODELS.filter((m) => !isGuestAllowedModel(m.id))].map(
                                    (m) => {
                                      const localizedModel = t.models[m.id];
                                      const optionLabel =
                                        m.id === 'longclaw-auto'
                                          ? lang === 'tr'
                                            ? 'Otomatik'
                                            : 'Auto'
                                          : m.shortName;
                                      return (
                                        <button
                                          key={m.id}
                                          type="button"
                                          role="option"
                                          aria-selected={false}
                                          aria-disabled="true"
                                          onClick={() => {
                                            setModelMenuOpen(false);
                                            showWorkspaceToast(
                                              lang === 'tr'
                                                ? 'Misafir hesaplar yalnızca 1.0 modellerini kullanabilir. 1.1+ modelleri açmak için giriş yap.'
                                                : 'Guest accounts can only use 1.0 models. Sign in to unlock 1.1+ models.'
                                            );
                                            onOpenAuth?.('up');
                                          }}
                                          className="w-full min-h-[54px] sm:min-h-0 flex items-start gap-3 p-3 sm:p-2.5 rounded-xl text-left transition-colors cursor-pointer opacity-60 hover:opacity-85 hover:bg-[var(--surf)]/45 text-[var(--tx)]"
                                        >
                                          <ModelLogo modelId={m.id} className="w-[22px] h-[22px] shrink-0 mt-0.5 grayscale-[35%]" />
                                          <div className="flex-1 min-w-0">
                                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs font-semibold text-[var(--tx)]">
                                              <span>{optionLabel}</span>
                                              <span className="text-[11px] font-normal text-[var(--mut)]">
                                                · {localizedModel.tagline}
                                              </span>
                                            </div>
                                            <p className="text-[11px] text-[var(--mut)] leading-snug mt-0.5">
                                              {localizedModel.description}
                                            </p>
                                          </div>
                                          <Lock className="w-3.5 h-3.5 text-[var(--mut)] shrink-0 mt-1" />
                                        </button>
                                      );
                                    }
                                  )}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="hidden sm:block px-2.5 py-1.5 text-[11px] font-medium text-[var(--mut)]">
                                {cText.chooseModel}
                              </div>
                              {FAMILY_MODELS.map((m) => {
                                const isSelected = m.id === selectedModel;
                                const localizedModel = t.models[m.id];
                                const optionLabel =
                                  m.id === 'longclaw-auto'
                                    ? lang === 'tr'
                                      ? 'Otomatik'
                                      : 'Auto'
                                    : m.shortName;
                                return (
                                  <button
                                    key={m.id}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => {
                                      setSelectedModel(m.id);
                                      setModelMenuOpen(false);
                                    }}
                                    className={`w-full min-h-[54px] sm:min-h-0 flex items-start gap-3 p-3 sm:p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                                      isSelected
                                        ? 'bg-[var(--surf)]/90 text-[var(--tx)]'
                                        : 'hover:bg-[var(--surf)]/55 text-[var(--tx)]'
                                    }`}
                                  >
                                    <ModelLogo modelId={m.id} className="w-[22px] h-[22px] shrink-0 mt-0.5" />
                                    <div className="flex-1 min-w-0">
                                      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs font-semibold text-[var(--tx)]">
                                        <span>{optionLabel}</span>
                                        <span className="text-[11px] font-normal text-[var(--mut)]">
                                          · {localizedModel.tagline}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-[var(--mut)] leading-snug mt-0.5">
                                        {localizedModel.description}
                                      </p>
                                    </div>
                                    {isSelected && (
                                      <Check className="w-4 h-4 text-[var(--editorial-accent)] shrink-0 mt-0.5" />
                                    )}
                                  </button>
                                );
                              })}

                              {OTHER_MODELS.length > 0 && (
                                <div className="pt-1 mt-1 border-t border-[var(--bd)] space-y-0.5">
                                  <button
                                    type="button"
                                    onClick={() => setOtherModelsOpen((prev) => !prev)}
                                    className="w-full min-h-[44px] sm:min-h-0 flex items-center justify-between px-2.5 py-2.5 sm:py-1.5 rounded-xl text-[11px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]/50 transition-colors cursor-pointer"
                                  >
                                    <span>{cText.otherModels}</span>
                                    <ChevronDown
                                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                        otherModelsOpen ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </button>

                                  {otherModelsOpen &&
                                    OTHER_MODELS.map((m) => {
                                      const isSelected = m.id === selectedModel;
                                      const localizedModel = t.models[m.id];
                                      return (
                                        <button
                                          key={m.id}
                                          type="button"
                                          role="option"
                                          aria-selected={isSelected}
                                          onClick={() => {
                                            setSelectedModel(m.id);
                                            setModelMenuOpen(false);
                                          }}
                                          className={`w-full min-h-[54px] sm:min-h-0 flex items-start gap-3 p-3 sm:p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                                            isSelected
                                              ? 'bg-[var(--surf)]/90 text-[var(--tx)]'
                                              : 'hover:bg-[var(--surf)]/55 text-[var(--tx)]'
                                          }`}
                                        >
                                          <ModelLogo modelId={m.id} className="w-[22px] h-[22px] shrink-0 mt-0.5" />
                                          <div className="flex-1 min-w-0">
                                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs font-semibold text-[var(--tx)]">
                                              <span>{m.shortName}</span>
                                              <span className="text-[11px] font-normal text-[var(--mut)]">
                                                · {localizedModel.tagline}
                                              </span>
                                            </div>
                                            <p className="text-[11px] text-[var(--mut)] leading-snug mt-0.5">
                                              {localizedModel.description}
                                            </p>
                                          </div>
                                          {isSelected && (
                                            <Check className="w-4 h-4 text-[var(--editorial-accent)] shrink-0 mt-0.5" />
                                          )}
                                        </button>
                                      );
                                    })}
                                </div>
                              )}
                            </>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  {voice.isSupported && !isStreaming && (
                    <button
                      type="button"
                      onClick={() => {
                        setVoiceError(null);
                        voice.toggleRecording();
                      }}
                      disabled={voice.isTranscribing}
                      aria-pressed={voice.isRecording}
                      aria-label={
                        voice.isRecording
                          ? cText.voice.stopTitle
                          : voice.isTranscribing
                            ? cText.voice.transcribingLabel
                            : cText.voice.startTitle
                      }
                      title={
                        voice.isRecording
                          ? cText.voice.stopTitle
                          : voice.isTranscribing
                            ? cText.voice.transcribingLabel
                            : cText.voice.startTitle
                      }
                      className={`w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-lg flex items-center justify-center shrink-0 active:scale-[0.95] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait ${
                        voice.isRecording
                          ? 'bg-[var(--tx)] text-[var(--bg)]'
                          : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                      }`}
                    >
                      <IconSwap
                        iconKey={
                          voice.isTranscribing
                            ? 'transcribing'
                            : voice.isRecording
                              ? 'recording'
                              : 'mic'
                        }
                      >
                        {voice.isTranscribing ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : voice.isRecording ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                      </IconSwap>
                    </button>
                  )}

                  {!isStreaming && (
                    <button
                      type="button"
                      onClick={() => {
                        setVoiceError(null);
                        if (voice.isRecording || voice.isTranscribing) {
                          voice.cancelRecording();
                        }
                        setIsVoiceChatOpen(true);
                      }}
                      aria-label={cText.voiceChat.openTitle}
                      title={cText.voiceChat.openTitle}
                      className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shrink-0 active:scale-[0.95] transition-all cursor-pointer text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]"
                    >
                      <AudioLines className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={isStreaming ? handleStopStreaming : () => handleSendMessage()}
                    disabled={
                      !isStreaming &&
                      (voice.isRecording ||
                        voice.isTranscribing ||
                        (!inputMessage.trim() &&
                          attachedImages.length === 0 &&
                          attachedDocs.length === 0))
                    }
                    className={`w-11 h-11 sm:w-8.5 sm:h-8.5 rounded-full flex items-center justify-center shrink-0 active:scale-[0.93] transition-all cursor-pointer ${
                      isStreaming
                        ? 'bg-[var(--tx)] text-[var(--bg)] hover:opacity-85'
                        : 'btn-3d-primary disabled:opacity-30 disabled:pointer-events-none'
                    }`}
                    title={isStreaming ? cText.stopTitle : cText.sendTitle}
                    aria-label={isStreaming ? cText.stopTitle : cText.sendTitle}
                  >
                    <IconSwap iconKey={isStreaming ? 'stop' : 'send'}>
                      {isStreaming ? (
                        <Square className="w-3 h-3 fill-current" />
                      ) : (
                        <ArrowUp className="w-4 h-4 stroke-[2.2]" />
                      )}
                    </IconSwap>
                  </button>
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-center text-center select-none">
              <span className="text-[10.5px] text-[var(--mut)]/80">
                {lang === 'tr'
                  ? 'Longclaw hata yapabilir. Önemli bilgileri doğrulayın.'
                  : 'Longclaw can make mistakes. Verify important information.'}
              </span>
            </div>
          </div>
        </div>
      </main>

      <AnimatePresence>
        {lightboxImageSrc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxImageSrc(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxImageSrc(null)}
              aria-label={t.common.close}
              className="fixed top-4 right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <motion.img
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              src={lightboxImageSrc}
              alt="Preview"
              className="max-w-[92vw] max-h-[86dvh] rounded-2xl shadow-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {codePreview && (
        <CodePreviewPanel
          code={codePreview.code}
          language={codePreview.language}
          siblingCss={codePreview.siblingCss}
          siblingJs={codePreview.siblingJs}
          theme={theme}
          lang={lang}
          isExpanded={previewExpanded}
          isStreaming={isStreaming}
          onToggleExpand={() => setPreviewExpanded((prev) => !prev)}
          onClose={() => {
            setCodePreview(null);
            setPreviewExpanded(false);
          }}
          onFixError={({ errorText, code: brokenCode, language: brokenLang }) => {
            const snippet = brokenCode.length > 9000 ? `${brokenCode.slice(0, 9000)}\n/* ... */` : brokenCode;
            const fixPrompt =
              lang === 'tr'
                ? `Canlı Önizleme şu çalışma zamanı hatasını verdi:\n\`\`\`\n${errorText}\n\`\`\`\nLütfen kök nedeni bulup aşağıdaki ${brokenLang} kodunun eksiksiz, tek seferde çalışan düzeltilmiş halini ver:\n\`\`\`${brokenLang}\n${snippet}\n\`\`\``
                : `Live Preview threw this runtime error:\n\`\`\`\n${errorText}\n\`\`\`\nPlease diagnose the root cause and return the complete, drop-in fixed ${brokenLang} code:\n\`\`\`${brokenLang}\n${snippet}\n\`\`\``;
            void handleSendMessage(fixPrompt);
          }}
        />
      )}

      {writingCanvas && (
        <WritingCanvasPanel
          canvas={writingCanvas}
          lang={lang}
          isExpanded={canvasExpanded}
          activePersona={activePersonaPayload}
          projectContext={activeProjectPayloadRef.current}
          onChangeTitle={(nextTitle) =>
            setWritingCanvas((prev) => (prev ? { ...prev, title: nextTitle } : prev))
          }
          onChangeContent={(nextContent) =>
            setWritingCanvas((prev) => (prev ? { ...prev, content: nextContent } : prev))
          }
          onToggleExpand={() => setCanvasExpanded((prev) => !prev)}
          onClose={() => {
            setWritingCanvas(null);
            setCanvasExpanded(false);
          }}
          onSaveToMessage={handleSaveCanvasToMessage}
          onSendToChat={handleSendCanvasToChat}
        />
      )}

      <AgentInspectorPanel
        run={inspectedAgent?.run || null}
        messageContent={inspectedAgent?.content}
        lang={lang}
        onClose={() => setInspectedAgent(null)}
        onOpenInCanvas={(content, title) => openWritingCanvas({ content, title })}
        onOpenCodePreview={(code, language) =>
          openCodePreview(inspectedAgent?.content || code, code, language, 0)
        }
      />

      {workspaceToast && (
        <div className="surface-3d-elevated fixed top-4 right-4 z-[65] max-w-xs px-4 py-2.5 rounded-xl text-xs font-medium text-[var(--tx)] flex items-center gap-2">
          <ConnectorsIcon className="w-4 h-4 shrink-0 text-[var(--tx)]" />
          <span>{workspaceToast}</span>
        </div>
      )}

      <AnimatePresence>
        {proactiveAlertBanner && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            role="alert"
            className={`fixed top-14 right-4 z-[75] w-[calc(100vw-2rem)] max-w-sm rounded-2xl border p-3.5 shadow-xl backdrop-blur-md ${
              proactiveAlertBanner.severity === 'critical' ||
              proactiveAlertBanner.severity === 'error'
                ? 'border-red-500/40 bg-[var(--bg)]/95'
                : proactiveAlertBanner.severity === 'warning'
                  ? 'border-amber-500/40 bg-[var(--bg)]/95'
                  : 'border-[var(--editorial-accent)]/35 bg-[var(--bg)]/95'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                  proactiveAlertBanner.severity === 'critical' ||
                  proactiveAlertBanner.severity === 'error'
                    ? 'bg-red-500/12 text-red-500'
                    : proactiveAlertBanner.severity === 'warning'
                      ? 'bg-amber-500/12 text-amber-500'
                      : 'bg-[var(--editorial-accent)]/12 text-[var(--editorial-accent)]'
                }`}
              >
                {proactiveAlertBanner.severity === 'critical' ||
                proactiveAlertBanner.severity === 'error' ? (
                  <ShieldAlert className="w-4 h-4" />
                ) : proactiveAlertBanner.severity === 'warning' ? (
                  <AlertTriangle className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--tx)] leading-snug">
                  {proactiveAlertBanner.title}
                </p>
                <p className="text-[11.5px] text-[var(--mut)] mt-0.5 leading-relaxed line-clamp-3">
                  {proactiveAlertBanner.body}
                </p>
                <div className="flex items-center gap-2 mt-2.5">
                  {proactiveAlertBanner.needsReconnect ? (
                    <button
                      type="button"
                      onClick={() => {
                        setProactiveAlertBanner(null);
                        void handleConnectGmailForProactiveAgent();
                      }}
                      className="h-7 px-2.5 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[11px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      {lang === 'tr' ? 'Gmail Bağla' : 'Reconnect Gmail'}
                    </button>
                  ) : proactiveAlertBanner.chatId ? (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = proactiveAlertBanner.chatId;
                        setProactiveAlertBanner(null);
                        updateProactiveAgentConfig({ unreadAlertCount: 0 });
                        if (targetId) onSelectChat(targetId);
                      }}
                      className="h-7 px-2.5 rounded-lg bg-[var(--editorial-accent)] text-[var(--on)] text-[11px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      {lang === 'tr' ? 'Mesajı Gör' : 'Open Message'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setProactiveAlertBanner(null);
                      setProactiveAgentOpen(true);
                    }}
                    className="h-7 px-2.5 rounded-lg border border-[var(--bd)] bg-[var(--surf)] text-[11px] font-medium text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                  >
                    {lang === 'tr' ? 'Ajan Modu' : 'Agent Mode'}
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProactiveAlertBanner(null)}
                className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer shrink-0"
                aria-label={lang === 'tr' ? 'Kapat' : 'Dismiss'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ProactiveAgentModal
        isOpen={proactiveAgentOpen}
        onClose={() => setProactiveAgentOpen(false)}
        lang={lang}
        config={proactiveAgentConfig}
        onUpdateConfig={(patch) => updateProactiveAgentConfig(patch)}
        gmailConnected={workspaceConnected}
        gmailEmail={workspaceEmail}
        githubConnected={githubConnected}
        githubLogin={githubUser?.login || null}
        connectingGmail={proactiveConnectingGmail}
        checkingNow={proactiveCheckingNow}
        notificationPermission={proactiveNotificationPerm}
        onConnectGmail={() => void handleConnectGmailForProactiveAgent()}
        onConnectGitHub={() => {
          setProactiveAgentOpen(false);
          openConnectors('github');
        }}
        onCheckNow={() => void runProactiveInboxCheck({ manual: true })}
        onRequestNotificationPermission={() => {
          void requestBrowserNotificationPermission().then((perm) => {
            setProactiveNotificationPerm(perm);
          });
        }}
        onTestNotification={() => {
          void fireProactiveAlertNotification({
            severity: 'warning',
            title:
              lang === 'tr'
                ? 'Longclaw Ajan Test Bildirimi'
                : 'Longclaw Agent Test Alert',
            body:
              lang === 'tr'
                ? 'Gmail, Takvim, Görevler veya GitHub kaynaklarında bir sorun algılandığında uyarıların tam olarak böyle görünecek.'
                : 'When an issue is spotted across Gmail, Calendar, Tasks, or GitHub, your alerts will appear just like this.',
            chatId: proactiveAgentConfig.agentChatId,
          });
        }}
        onOpenAgentChat={() => {
          const chat = getOrCreateProactiveAgentChat();
          onSelectChat(chat.id);
          setProactiveAgentOpen(false);
          onSetMobileMenuOpen(false);
        }}
        onDraftReplyForEmail={(item) => {
          const chat = getOrCreateProactiveAgentChat();
          onSelectChat(chat.id);
          if (item.source === 'calendar') {
            setInputMessage(
              lang === 'tr'
                ? `"${item.subject}" takvim etkinliği için hazırlık özeti veya yeniden planlama önerisi hazırla.`
                : `Help me prep for or reschedule the calendar event "${item.subject}".`
            );
          } else if (item.source === 'tasks') {
            setInputMessage(
              lang === 'tr'
                ? `"${item.subject}" görevini tamamlamak için hızlı ve net bir aksiyon planı çıkar.`
                : `Break down a quick action plan to finish the task "${item.subject}".`
            );
          } else if (item.source === 'github') {
            setInputMessage(
              lang === 'tr'
                ? `${item.subject} için açık GitHub issue'larını inceleyip önceliklendirme planı öner.`
                : `Help me triage the open GitHub issues for ${item.subject}.`
            );
          } else {
            setInputMessage(
              lang === 'tr'
                ? `"${item.subject}" (${item.from}) e-postası için kısa, net ve profesyonel bir yanıt taslağı hazırla.`
                : `Draft a clear, professional reply to the email "${item.subject}" from ${item.from}.`
            );
          }
          setProactiveAgentOpen(false);
          onSetMobileMenuOpen(false);
        }}
        onClearLogs={() =>
          updateProactiveAgentConfig({
            logs: [],
            unreadAlertCount: 0,
            lastStatus: null,
          })
        }
      />

      <ConnectorsModal
        isOpen={connectorsOpen}
        initialConnector={initialConnector}
        lang={lang}
        workspaceConnected={workspaceConnected}
        workspaceEmail={workspaceEmail}
        githubConnected={githubConnected}
        githubUser={githubUser}
        notionConnected={notionConnected}
        notionProfile={notionProfile}
        linearConnected={linearConnected}
        linearViewer={linearViewer}
        connectorToggles={connectorToggles}
        onToggleConnector={handleToggleConnector}
        onWorkspaceConnected={(email) => {
          setWorkspaceConnected(true);
          setWorkspaceEmail(email);
        }}
        onWorkspaceDisconnected={() => {
          setWorkspaceConnected(false);
          setWorkspaceEmail(null);
        }}
        onGitHubConnected={(ghUser) => {
          setGitHubConnected(true);
          setGitHubUser(ghUser);
        }}
        onGitHubDisconnected={() => {
          setGitHubConnected(false);
          setGitHubUser(null);
        }}
        onNotionConnected={(profile) => {
          setNotionConnected(true);
          setNotionProfile(profile);
        }}
        onNotionDisconnected={() => {
          setNotionConnected(false);
          setNotionProfile(null);
        }}
        onLinearConnected={(viewer) => {
          setLinearConnected(true);
          setLinearViewer(viewer);
        }}
        onLinearDisconnected={() => {
          setLinearConnected(false);
          setLinearViewer(null);
        }}
        onAttachContextToChat={handleAttachContextToChat}
        onClose={() => setConnectorsOpen(false)}
      />

      <ScheduledChatsModal
        isOpen={scheduledModalOpen}
        lang={lang}
        tasks={scheduledTasks}
        runningTaskIds={runningScheduledIds}
        initialPromptDraft={scheduledDraftPrompt}
        defaultModel={selectedModel}
        defaultDepth={depth}
        isGuest={isGuest}
        onSaveTask={handleSaveScheduledTask}
        onDeleteTask={handleDeleteScheduledTask}
        onTogglePause={handleTogglePauseScheduledTask}
        onRunTaskNow={executeScheduledTask}
        onOpenChat={(chatId) => {
          onSelectChat(chatId);
          setScheduledModalOpen(false);
        }}
        onClose={() => {
          setScheduledModalOpen(false);
          setScheduledDraftPrompt('');
        }}
      />

      <SettingsModal
        isOpen={settingsOpen}
        initialTab={settingsTab}
        user={user}
        lang={lang}
        theme={theme}
        fontPref={fontPref}
        customCommands={customCommands}
        workspaceConnected={workspaceConnected}
        workspaceEmail={workspaceEmail}
        onSaveCommand={handleSaveCustomCommand}
        onDeleteCommand={handleDeleteCustomCommand}
        onToggleTheme={onToggleTheme}
        onChangeLang={onChangeLang}
        onChangeFontPref={onChangeFontPref}
        onOpenConnectors={() => openConnectors('gmail')}
        onProfileUpdated={() => setUserVersion((v) => v + 1)}
        onExportAllChats={handleExportAllChatsJson}
        chatCount={chats.length}
        userMedals={userMedals}
        userCustomMedals={userCustomMedals}
        onOpenLegal={onOpenLegal}
        onClose={() => setSettingsOpen(false)}
      />

      <ReleaseNotesModal
        isOpen={releaseNotesOpen}
        lang={lang}
        isGuest={!user}
        onClose={() => setReleaseNotesOpen(false)}
        onSelectModel={(modelId) => {
          setSelectedModel(modelId);
          textareaRef.current?.focus();
        }}
        onOpenConnectors={() => openConnectors('gmail')}
        onOpenPersonalization={() => openPersonalization('memory', null)}
        onOpenProjects={() => {
          if (activeChatFolder) {
            setEditingProjectFolderId(activeChatFolder.id);
          } else if (folders.length > 0) {
            setEditingProjectFolderId(folders[0].id);
          } else if (currentChat) {
            setOrganizerChatId(currentChat.id);
          } else {
            setCreatingFolderInSidebar(true);
            onSetMobileMenuOpen(true);
          }
        }}
        onTryMaps={() => {
          const cmd = lang === 'tr' ? '/harita ' : '/maps ';
          setInputMessage(cmd);
          setSlashMenuDismissed(false);
          requestAnimationFrame(() => textareaRef.current?.focus());
        }}
        onOpenAuth={onOpenAuth}
      />

      <GmailConfirmActionDialog
        action={pendingChatGmailAction}
        lang={lang}
        submitting={submittingChatGmailAction}
        onCancel={() => setPendingChatGmailAction(null)}
        onConfirm={handleConfirmChatGmailAction}
      />

      {/* Explicit Confirmation Dialog for Mutating / External Google Workspace Command Actions */}
      <AnimatePresence>
        {pendingWorkspaceMutation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => !submittingWorkspaceMutation && setPendingWorkspaceMutation(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.985 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="surface-3d-elevated w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-4 text-[var(--tx)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-semibold">
                    {pendingWorkspaceMutation.mutation.title}
                  </h3>
                  <p className="text-xs text-[var(--mut)] leading-relaxed">
                    {pendingWorkspaceMutation.mutation.description}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submittingWorkspaceMutation}
                  onClick={() => setPendingWorkspaceMutation(null)}
                  aria-label={t.common.close}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {pendingWorkspaceMutation.mutation.details.length > 0 && (
                <div className="divide-y divide-[var(--bd)]/75 border-y border-[var(--bd)]/75 text-xs">
                  {pendingWorkspaceMutation.mutation.details.map((row, idx) => (
                    <div key={idx} className="py-2.5 flex flex-col gap-0.5">
                      <span className="text-[11px] font-medium text-[var(--mut)]">
                        {row.label}
                      </span>
                      <span className="text-[var(--tx)] whitespace-pre-wrap break-words max-h-36 overflow-y-auto">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={submittingWorkspaceMutation}
                  onClick={() => setPendingWorkspaceMutation(null)}
                  className="btn-3d-soft px-4 py-2 rounded-full text-xs font-medium cursor-pointer disabled:opacity-40"
                >
                  {lang === 'tr' ? 'Vazgeç' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={submittingWorkspaceMutation}
                  onClick={() => void handleConfirmWorkspaceMutation()}
                  className="btn-3d-primary px-4 py-2 rounded-lg text-xs font-medium cursor-pointer transition-opacity disabled:opacity-40"
                >
                  {submittingWorkspaceMutation
                    ? lang === 'tr'
                      ? 'İşleniyor…'
                      : 'Working…'
                    : pendingWorkspaceMutation.mutation.confirmLabel}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <VoiceChatOverlay
        isOpen={isVoiceChatOpen}
        onClose={() => setIsVoiceChatOpen(false)}
        lang={lang}
        history={(currentChat?.messages || []).slice(-12).map((m) => ({
          role: m.role,
          content: m.content,
        }))}
        modelMemories={modelMemories}
        personalMemories={activeMemoryTexts}
        activePersona={activePersonaPayload}
        onCommitExchange={handleCommitVoiceExchange}
      />

      <PromptLibraryModal
        isOpen={promptLibraryOpen}
        lang={lang}
        prompts={savedPrompts}
        initialDraftContent={promptDraftContent}
        initialDraftTitle={promptDraftTitle}
        onClose={() => {
          setPromptLibraryOpen(false);
          setPromptDraftContent(null);
          setPromptDraftTitle(null);
        }}
        onSavePrompt={handleSavePrompt}
        onDeletePrompt={handleDeletePrompt}
        onUsePrompt={handleUsePromptText}
      />

      <PersonalizationModal
        isOpen={personalizationOpen}
        initialTab={personalizationTab}
        initialMemoryDraft={personalizationMemoryDraft}
        lang={lang}
        isSignedIn={Boolean(user)}
        memories={userMemories}
        personalMemoryEnabled={personalMemoryEnabled}
        onTogglePersonalMemoryEnabled={handleTogglePersonalMemoryEnabled}
        onSaveMemory={handleSaveUserMemory}
        onDeleteMemory={handleDeleteUserMemory}
        customPersonas={customPersonas}
        activePersonaId={activePersonaId}
        onSelectPersona={handleSelectPersona}
        onSavePersona={handleSaveUserPersona}
        onDeletePersona={handleDeleteUserPersona}
        onClose={() => {
          setPersonalizationOpen(false);
          setPersonalizationMemoryDraft(null);
        }}
      />

      {onUpdateChatMeta && (
        <ChatOrganizerModal
          chat={organizerChat}
          chatTitle={organizerChat ? formatChatTitle(organizerChat.title) : ''}
          folders={folders}
          existingTags={allChatTags}
          lang={lang}
          onClose={() => setOrganizerChatId(null)}
          onUpdateChatMeta={onUpdateChatMeta}
          onCreateFolder={handleCreateFolder}
          onOpenProjectWorkspace={(folder) => setEditingProjectFolderId(folder.id)}
        />
      )}

      <ProjectWorkspaceModal
        folder={editingProjectFolder}
        chatCount={
          editingProjectFolder
            ? chats.filter((c) => c.folderId === editingProjectFolder.id).length
            : 0
        }
        lang={lang}
        onClose={() => setEditingProjectFolderId(null)}
        onSaveProject={handleSaveProjectWorkspace}
      />

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => {
          setCommandPaletteOpen(false);
          setCommandPaletteInitialQuery('');
        }}
        initialQuery={commandPaletteInitialQuery}
        lang={lang}
        theme={theme}
        modKey={modKey}
        chats={chats}
        folders={folders}
        savedPrompts={savedPrompts}
        currentChatId={currentChat?.id || null}
        hasActiveMessages={Boolean(currentChat?.messages && currentChat.messages.length > 0)}
        selectedModel={selectedModel}
        availableModels={isGuest ? GUEST_MODELS : [...FAMILY_MODELS, ...OTHER_MODELS]}
        depth={depth}
        botMode={botMode}
        deepResearchMode={deepResearchMode}
        imageMode={imageMode}
        canUseImageGen={platformConfig.imageGenEnabled || isAdminUser}
        onSelectChat={(id) => {
          onSelectChat(id);
          onSetMobileMenuOpen(false);
        }}
        onJumpToMessage={handleJumpToMessage}
        onNewChat={() => {
          onNewChat();
          onSetMobileMenuOpen(false);
        }}
        onOpenCodeSpace={onOpenCodeSpace}
        onOpenPromptLibrary={() => openPromptLibrary(null, null)}
        onUseSavedPrompt={(prompt) => handleUsePromptText(prompt.content, prompt.id, false)}
        onOpenPersonalization={(tab) => openPersonalization(tab || 'memory', null)}
        activePersonaName={activePersonaLabel}
        activeMemoryCount={activeMemoryTexts.length}
        onOpenNewFolder={() => {
          onOpenSidebar();
          setCreatingFolderInSidebar(true);
          setSidebarNewFolderName('');
        }}
        onSelectModel={(modelId) => {
          const nextId = isGuest ? clampModelForGuest(modelId) : modelId;
          setSelectedModel(nextId);
          try {
            localStorage.setItem(isGuest ? 'lc_guest_selected_model' : 'lc_selected_model', nextId);
          } catch {}
        }}
        onSelectDepth={(nextDepth) => setDepth(nextDepth)}
        onToggleTheme={onToggleTheme}
        onToggleLang={() => onChangeLang(lang === 'tr' ? 'en' : 'tr')}
        onOpenConnectors={() => openConnectors('gmail')}
        onOpenScheduled={() => openScheduledChats('')}
        onOpenSettings={() => openSettings('profile')}
        onToggleBotMode={() => setBotMode((prev) => !prev)}
        onToggleDeepResearch={() => setDeepResearchMode((prev) => !prev)}
        onToggleImageMode={() => setImageMode((prev) => !prev)}
        onExportMarkdown={handleExportCurrentChatMarkdown}
        onCopyMarkdown={() => void handleCopyCurrentChatMarkdown()}
        onPrintChat={handlePrintCurrentChat}
      />

      <ChatOutlinePanel
        open={chatOutlineOpen}
        onClose={() => setChatOutlineOpen(false)}
        messages={currentChat?.messages || []}
        pinnedQuotes={currentChatPinnedQuotes}
        lang={lang}
        onJumpToMessage={(messageId) => {
          if (currentChat?.id) {
            handleJumpToMessage(currentChat.id, messageId);
          }
        }}
        onBranchFromMessage={handleBranchFromMessage}
        onRemovePinnedQuote={handleRemovePinnedQuote}
        onClearAllPins={handleClearAllPins}
      />
    </div>
  );
}
