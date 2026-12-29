import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BookMarked,
  Bot,
  Brain,
  CalendarClock,
  Check,
  Code2,
  Copy,
  CornerDownRight,
  Download,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Moon,
  Pin,
  Printer,
  Search,
  Settings,
  Sparkles,
  SquarePen,
  Star,
  Sun,
  Telescope,
  X,
} from 'lucide-react';
import { ChatFolder, ChatMessage, ChatSession, SavedPrompt } from '../lib/firebase';
import { apiUrl } from '../lib/api';
import { Language } from '../lib/i18n';
import {
  ChatDepth,
  ChatModelId,
  ChatModelOption,
  isUltraCodeModel,
} from '../lib/models';
import {
  BalancedDepthIcon,
  ConnectorsIcon,
  DeepDepthIcon,
  FastDepthIcon,
  ModelLogo,
  VisionDepthIcon,
} from './Icons';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  theme: 'light' | 'dark';
  modKey: string;
  chats: ChatSession[];
  folders?: ChatFolder[];
  savedPrompts?: SavedPrompt[];
  currentChatId: string | null;
  hasActiveMessages: boolean;
  selectedModel: ChatModelId;
  availableModels: ChatModelOption[];
  depth: ChatDepth;
  botMode: boolean;
  deepResearchMode: boolean;
  imageMode: boolean;
  canUseImageGen: boolean;
  initialQuery?: string;
  onSelectChat: (id: string) => void;
  onJumpToMessage?: (chatId: string, messageId: string) => void;
  onNewChat: () => void;
  onOpenCodeSpace?: () => void;
  onOpenPromptLibrary?: () => void;
  onUseSavedPrompt?: (prompt: SavedPrompt) => void;
  onOpenNewFolder?: () => void;
  onOpenPersonalization?: (tab?: 'memory' | 'personas') => void;
  activePersonaName?: string;
  activeMemoryCount?: number;
  onSelectModel: (id: ChatModelId) => void;
  onSelectDepth: (d: ChatDepth) => void;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onOpenConnectors: () => void;
  onOpenScheduled: () => void;
  onOpenSettings: () => void;
  onToggleBotMode: () => void;
  onToggleDeepResearch: () => void;
  onToggleImageMode: () => void;
  onExportMarkdown: () => void;
  onCopyMarkdown: () => void;
  onPrintChat: () => void;
}

interface PaletteItem {
  id: string;
  group: 'messages' | 'actions' | 'prompts' | 'chats' | 'models' | 'depth';
  label: string;
  subtitle?: string;
  metaRight?: string;
  isSemanticMatch?: boolean;
  multilineSubtitle?: boolean;
  keywords?: string;
  shortcut?: string;
  active?: boolean;
  icon: React.ReactNode;
  run: () => void;
}

interface SemanticApiHit {
  chatId: string;
  messageId: string;
  score: number;
  matchType: 'semantic' | 'hybrid';
}

function cleanSnippetText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, (block) => {
      const inner = block.replace(/^```[^\n]*\n?/, '').replace(/```$/, '');
      return inner.replace(/\s+/g, ' ').trim().slice(0, 140);
    })
    .replace(/[#*_`>~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMessageSnippet(content: string, query: string): string {
  const cleaned = cleanSnippetText(content);
  if (!cleaned) return '';
  const q = query.trim().toLowerCase();
  if (!q) return cleaned.slice(0, 130);

  const lower = cleaned.toLowerCase();
  let idx = lower.indexOf(q);
  let matchLen = q.length;
  if (idx === -1) {
    const terms = q.split(/\s+/).filter((t) => t.length >= 2);
    for (const term of terms) {
      const tIdx = lower.indexOf(term);
      if (tIdx !== -1) {
        idx = tIdx;
        matchLen = term.length;
        break;
      }
    }
  }

  if (idx === -1) {
    return cleaned.length > 135 ? `${cleaned.slice(0, 135).trim()}…` : cleaned;
  }

  const start = Math.max(0, idx - 38);
  const end = Math.min(cleaned.length, idx + matchLen + 88);
  const slice = cleaned.slice(start, end).trim();
  return `${start > 0 ? '…' : ''}${slice}${end < cleaned.length ? '…' : ''}`;
}

function renderHighlightedSnippet(text: string, query: string): React.ReactNode {
  const terms = query
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 5);
  if (terms.length === 0) return text;
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={idx} className="font-semibold text-[var(--tx)]">
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function findMatchingMessageHit(
  chat: ChatSession,
  q: string
): { message: ChatMessage; snippet: string } | undefined {
  if (!q) return undefined;
  const lower = q.toLowerCase();
  const terms = lower.split(/\s+/).filter((t) => t.length >= 2);
  for (let i = (chat.messages?.length || 0) - 1; i >= 0; i--) {
    const msg = chat.messages[i];
    const content = msg?.content || '';
    const lowerContent = content.toLowerCase();
    const exactHit = lowerContent.includes(lower);
    const allTermsHit = terms.length >= 2 && terms.every((t) => lowerContent.includes(t));
    if (exactHit || allTermsHit) {
      return {
        message: msg,
        snippet: extractMessageSnippet(content, q),
      };
    }
  }
  return undefined;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  lang,
  theme,
  modKey,
  chats,
  folders = [],
  savedPrompts = [],
  currentChatId,
  hasActiveMessages,
  selectedModel,
  availableModels,
  depth,
  botMode,
  deepResearchMode,
  imageMode,
  canUseImageGen,
  initialQuery = '',
  onSelectChat,
  onJumpToMessage,
  onNewChat,
  onOpenCodeSpace,
  onOpenPromptLibrary,
  onUseSavedPrompt,
  onOpenNewFolder,
  onOpenPersonalization,
  activePersonaName,
  activeMemoryCount = 0,
  onSelectModel,
  onSelectDepth,
  onToggleTheme,
  onToggleLang,
  onOpenConnectors,
  onOpenScheduled,
  onOpenSettings,
  onToggleBotMode,
  onToggleDeepResearch,
  onToggleImageMode,
  onExportMarkdown,
  onCopyMarkdown,
  onPrintChat,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isTr = lang === 'tr';
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [semanticHits, setSemanticHits] = useState<SemanticApiHit[]>([]);
  const [semanticLoading, setSemanticLoading] = useState(false);
  const semanticCacheRef = useRef<Map<string, SemanticApiHit[]>>(new Map());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery || '');
      setSelectedIdx(0);
      setSemanticHits([]);
      setSemanticLoading(false);
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
        if (initialQuery) {
          inputRef.current?.setSelectionRange(initialQuery.length, initialQuery.length);
        }
      }, 20);
      return () => window.clearTimeout(timer);
    }
  }, [open, initialQuery]);

  // Build compact high-signal candidate pool across all conversations for semantic embedding search
  const semanticCandidates = useMemo(() => {
    const pool: Array<{
      chatId: string;
      messageId: string;
      role: 'user' | 'assistant';
      chatTitle: string;
      text: string;
    }> = [];
    for (const chat of chats) {
      const msgs = chat.messages || [];
      if (msgs.length === 0) continue;
      const title = chat.title || (isTr ? 'Yeni sohbet' : 'New chat');
      // Walk newest messages first inside each chat so recent & substantive answers are prioritized
      for (let i = msgs.length - 1; i >= 0; i--) {
        const m = msgs[i];
        if (!m?.id || !m?.content) continue;
        const cleaned = cleanSnippetText(m.content);
        if (cleaned.length < 18) continue;
        pool.push({
          chatId: chat.id,
          messageId: m.id,
          role: m.role === 'user' ? 'user' : 'assistant',
          chatTitle: title.slice(0, 100),
          text: cleaned.slice(0, 560),
        });
        if (pool.length >= 76) return pool;
      }
    }
    return pool;
  }, [chats, isTr]);

  // Debounced AI semantic cross-chat search via POST /api/search-chats (gemini-embedding-2)
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 3 || semanticCandidates.length === 0) {
      setSemanticHits([]);
      setSemanticLoading(false);
      return;
    }

    const cacheKey = `${trimmed.toLowerCase()}|${semanticCandidates.length}`;
    const cached = semanticCacheRef.current.get(cacheKey);
    if (cached) {
      setSemanticHits(cached);
      setSemanticLoading(false);
      return;
    }

    const controller = new AbortController();
    setSemanticLoading(true);
    const debounceTimer = window.setTimeout(async () => {
      try {
        const res = await fetch(apiUrl('/api/search-chats'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: trimmed,
            candidates: semanticCandidates,
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          setSemanticHits([]);
          return;
        }
        const data = await res.json();
        const hits: SemanticApiHit[] = Array.isArray(data?.results)
          ? data.results.filter(
              (h: any): h is SemanticApiHit =>
                h &&
                typeof h.chatId === 'string' &&
                typeof h.messageId === 'string' &&
                typeof h.score === 'number'
            )
          : [];
        if (!controller.signal.aborted) {
          semanticCacheRef.current.set(cacheKey, hits);
          if (semanticCacheRef.current.size > 40) {
            const oldest = semanticCacheRef.current.keys().next().value;
            if (oldest) semanticCacheRef.current.delete(oldest);
          }
          setSemanticHits(hits);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setSemanticHits([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSemanticLoading(false);
        }
      }
    }, 320);

    return () => {
      window.clearTimeout(debounceTimer);
      controller.abort();
    };
  }, [open, query, semanticCandidates]);

  const items = useMemo<PaletteItem[]>(() => {
    const trimmed = query.trim();
    const q = trimmed.toLowerCase();
    const result: PaletteItem[] = [];

    const matches = (label: string, subtitle?: string, keywords?: string) => {
      if (!q) return true;
      return (
        label.toLowerCase().includes(q) ||
        (subtitle && subtitle.toLowerCase().includes(q)) ||
        (keywords && keywords.toLowerCase().includes(q))
      );
    };

    // 1. Workspace Actions
    const actionItems: PaletteItem[] = [
      ...(onOpenCodeSpace
        ? [
            {
              id: 'act-open-code-space',
              group: 'actions' as const,
              label: isTr ? 'LongClaw Code Stüdyosunu Aç' : 'Open LongClaw Code Studio',
              subtitle: isTr
                ? 'Web siteleri, uygulamalar ve canlı önizleme'
                : 'Build sites, apps, and games with live preview',
              keywords: 'longclaw code studio ide site web app preview kodlama',
              icon: <Code2 className="w-4 h-4 text-[var(--editorial-accent)]" />,
              run: onOpenCodeSpace,
            },
          ]
        : []),
      {
        id: 'act-new-chat',
        group: 'actions',
        label: isTr ? 'Yeni sohbet başlat' : 'Start new chat',
        shortcut: `${modKey}K`,
        keywords: 'new chat yeni sohbet create',
        icon: <SquarePen className="w-4 h-4" />,
        run: onNewChat,
      },
      ...(onOpenPromptLibrary
        ? [
            {
              id: 'act-prompt-library',
              group: 'actions' as const,
              label: isTr ? 'İstem Kütüphanesini Aç' : 'Open Prompt Library',
              subtitle: isTr
                ? `${savedPrompts.length} kayıtlı istem ve hazır şablonlar`
                : `${savedPrompts.length} saved prompts & starter templates`,
              keywords: 'prompt library template saved istem kutuphane sablon',
              icon: <BookMarked className="w-4 h-4" />,
              run: onOpenPromptLibrary,
            },
          ]
        : []),
      ...(onOpenPersonalization
        ? [
            {
              id: 'act-personal-memory',
              group: 'actions' as const,
              label: isTr ? 'Kişisel Hafızayı Yönet' : 'Manage Personal Memory',
              subtitle: isTr
                ? `${activeMemoryCount} aktif bilgi Longclaw yanıtlarına ekleniyor`
                : `${activeMemoryCount} active facts shaping Longclaw replies`,
              keywords: 'memory remember personal context profile hafiza hatirla kisisel',
              icon: <Brain className="w-4 h-4 text-[var(--editorial-accent)]" />,
              run: () => onOpenPersonalization('memory'),
            },
            {
              id: 'act-switch-persona',
              group: 'actions' as const,
              label: isTr ? 'Kişilik (Persona) Değiştir' : 'Switch AI Persona',
              subtitle: activePersonaName
                ? isTr
                  ? `Aktif: ${activePersonaName}`
                  : `Active: ${activePersonaName}`
                : isTr
                  ? 'Hazır ve özel yapay zekâ kişilikleri'
                  : 'Built-in & custom AI personas',
              keywords: 'persona role tone custom assistant kisilik rol ton ozel',
              icon: <Sparkles className="w-4 h-4" />,
              run: () => onOpenPersonalization('personas'),
            },
          ]
        : []),
      ...(onOpenNewFolder
        ? [
            {
              id: 'act-new-folder',
              group: 'actions' as const,
              label: isTr ? 'Yeni sohbet klasörü oluştur' : 'Create new chat folder',
              keywords: 'folder organize group klasor duzenle',
              icon: <FolderPlus className="w-4 h-4" />,
              run: onOpenNewFolder,
            },
          ]
        : []),
      ...(hasActiveMessages
        ? [
            {
              id: 'act-export-md',
              group: 'actions' as const,
              label: isTr ? 'Sohbeti Markdown (.md) olarak indir' : 'Download chat as Markdown (.md)',
              keywords: 'export download markdown md save indir',
              icon: <Download className="w-4 h-4" />,
              run: onExportMarkdown,
            },
            {
              id: 'act-copy-md',
              group: 'actions' as const,
              label: isTr ? 'Tüm sohbeti Markdown olarak kopyala' : 'Copy full chat as Markdown',
              keywords: 'copy thread markdown clipboard kopyala',
              icon: <Copy className="w-4 h-4" />,
              run: onCopyMarkdown,
            },
            {
              id: 'act-print',
              group: 'actions' as const,
              label: isTr ? 'Sohbeti yazdır / PDF kaydet' : 'Print chat / Save as PDF',
              keywords: 'print pdf yazdır',
              icon: <Printer className="w-4 h-4" />,
              run: onPrintChat,
            },
          ]
        : []),
      {
        id: 'act-bot-mode',
        group: 'actions',
        label: isTr ? 'Bot Ekibi modunu aç/kapat' : 'Toggle Bot Crew mode',
        subtitle: botMode ? (isTr ? 'Aktif' : 'Active') : undefined,
        keywords: 'bot crew ekip nova kael vex multi',
        active: botMode,
        icon: <Bot className="w-4 h-4" />,
        run: onToggleBotMode,
      },
      {
        id: 'act-deep-research',
        group: 'actions',
        label: isTr ? 'Derin Araştırma modunu aç/kapat' : 'Toggle Deep Research mode',
        subtitle: deepResearchMode ? (isTr ? 'Aktif' : 'Active') : undefined,
        keywords: 'deep research derin araştırma web report',
        active: deepResearchMode,
        icon: <Telescope className="w-4 h-4" />,
        run: onToggleDeepResearch,
      },
      ...(canUseImageGen
        ? [
            {
              id: 'act-image-mode',
              group: 'actions' as const,
              label: isTr ? 'Görsel oluşturma modunu aç/kapat' : 'Toggle Image Generation mode',
              subtitle: imageMode ? (isTr ? 'Aktif' : 'Active') : undefined,
              keywords: 'image generate görsel resim çiz',
              active: imageMode,
              icon: <ImageIcon className="w-4 h-4" />,
              run: onToggleImageMode,
            },
          ]
        : []),
      {
        id: 'act-connectors',
        group: 'actions',
        label: isTr ? 'Bağlayıcıları aç' : 'Open Connectors',
        subtitle: 'Gmail, Sheets, Slides, GitHub, Notion, Linear',
        keywords: 'connectors gmail github notion linear sheets drive calendar',
        icon: <ConnectorsIcon className="w-4 h-4" />,
        run: onOpenConnectors,
      },
      {
        id: 'act-scheduled',
        group: 'actions',
        label: isTr ? 'Zamanlanmış görevleri aç' : 'Open Scheduled Tasks',
        keywords: 'schedule cron timer automation zamanlanmış görev',
        icon: <CalendarClock className="w-4 h-4" />,
        run: onOpenScheduled,
      },
      {
        id: 'act-theme',
        group: 'actions',
        label:
          theme === 'dark'
            ? isTr
              ? 'Açık temaya geç'
              : 'Switch to light theme'
            : isTr
              ? 'Koyu temaya geç'
              : 'Switch to dark theme',
        keywords: 'theme dark light mode tema koyu açık',
        icon: theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />,
        run: onToggleTheme,
      },
      {
        id: 'act-lang',
        group: 'actions',
        label: isTr ? 'Dili İngilizce yap (English)' : 'Switch language to Turkish (Türkçe)',
        keywords: 'language english turkish dil türkçe ingilizce',
        icon: <Globe className="w-4 h-4" />,
        run: onToggleLang,
      },
      {
        id: 'act-settings',
        group: 'actions',
        label: isTr ? 'Ayarları aç' : 'Open Settings',
        keywords: 'settings preferences memory profile ayarlar',
        icon: <Settings className="w-4 h-4" />,
        run: onOpenSettings,
      },
    ];

    for (const item of actionItems) {
      if (matches(item.label, item.subtitle, item.keywords)) {
        result.push(item);
      }
    }

    // 1.5 Saved Prompts (search title, content, tags, category)
    if (onUseSavedPrompt && savedPrompts.length > 0) {
      const promptCandidates: PaletteItem[] = [];
      const tagQ = q.replace(/^#/, '');
      for (const prompt of savedPrompts) {
        const tagText = (prompt.tags || []).map((t) => `#${t}`).join(' ');
        if (
          !q ||
          prompt.title.toLowerCase().includes(q) ||
          prompt.content.toLowerCase().includes(q) ||
          prompt.category.toLowerCase().includes(q) ||
          (prompt.tags || []).some((t) => t.toLowerCase().includes(tagQ))
        ) {
          promptCandidates.push({
            id: `prompt-${prompt.id}`,
            group: 'prompts',
            label: prompt.title,
            subtitle: tagText
              ? `${tagText} · ${prompt.content.slice(0, 68)}`
              : prompt.content.slice(0, 80),
            icon: prompt.favorite ? (
              <Star className="w-3.5 h-3.5 text-amber-500 fill-current" />
            ) : (
              <BookMarked className="w-3.5 h-3.5" />
            ),
            run: () => onUseSavedPrompt(prompt),
          });
        }
      }
      result.push(...promptCandidates.slice(0, q ? 8 : 4));
    }

    // 1.8 Matched Messages across ALL chats (instant exact keyword matches + AI semantic embedding hits)
    if (trimmed.length >= 2) {
      const chatById = new Map(chats.map((c) => [c.id, c]));
      const seenMsgKeys = new Set<string>();
      const messageItems: PaletteItem[] = [];
      const queryTerms = q.split(/\s+/).filter((t) => t.length >= 2);

      const jumpOrSelect = (chatId: string, messageId: string) => {
        if (onJumpToMessage) {
          onJumpToMessage(chatId, messageId);
        } else {
          onSelectChat(chatId);
        }
      };

      const pushMessageItem = (
        chat: ChatSession,
        msg: ChatMessage,
        kind: 'exact' | 'semantic' | 'hybrid'
      ) => {
        const key = `${chat.id}:${msg.id}`;
        if (seenMsgKeys.has(key)) return;
        seenMsgKeys.add(key);

        const chatTitle =
          !chat.title || chat.title === 'Yeni sohbet' || chat.title === 'New chat'
            ? isTr
              ? 'Yeni sohbet'
              : 'New chat'
            : chat.title;
        const roleLabel =
          msg.role === 'assistant'
            ? 'Longclaw'
            : isTr
              ? 'Sen'
              : 'You';
        const snippet = extractMessageSnippet(msg.content || '', trimmed);
        if (!snippet) return;

        const isSemantic = kind === 'semantic';
        messageItems.push({
          id: `msg-${key}`,
          group: 'messages',
          label: `${chatTitle} · ${roleLabel}`,
          subtitle: snippet,
          metaRight: isSemantic
            ? isTr
              ? 'Anlamsal'
              : 'Semantic'
            : isTr
              ? 'Atla'
              : 'Jump',
          isSemanticMatch: isSemantic,
          multilineSubtitle: true,
          icon: isSemantic ? (
            <Sparkles className="w-3.5 h-3.5 text-[var(--editorial-accent)]" />
          ) : (
            <CornerDownRight className="w-3.5 h-3.5" />
          ),
          run: () => jumpOrSelect(chat.id, msg.id),
        });
      };

      // Instant exact/multi-term keyword message scan (0ms)
      for (const chat of chats) {
        const msgs = chat.messages || [];
        let perChatExact = 0;
        for (let i = msgs.length - 1; i >= 0; i--) {
          const msg = msgs[i];
          if (!msg?.id || !msg?.content) continue;
          const lower = msg.content.toLowerCase();
          const exactHit = lower.includes(q);
          const allTermsHit =
            queryTerms.length >= 2 && queryTerms.every((t) => lower.includes(t));
          if (exactHit || allTermsHit) {
            pushMessageItem(chat, msg, 'exact');
            perChatExact += 1;
            if (perChatExact >= 2 || messageItems.length >= 6) break;
          }
        }
        if (messageItems.length >= 6) break;
      }

      // Merge AI Semantic hits from gemini-embedding-2 (surfaces conceptual matches missed by keywords)
      for (const hit of semanticHits) {
        const chat = chatById.get(hit.chatId);
        if (!chat) continue;
        const msg = (chat.messages || []).find((m) => m.id === hit.messageId);
        if (!msg) continue;
        pushMessageItem(chat, msg, hit.matchType);
        if (messageItems.length >= 9) break;
      }

      result.push(...messageItems);
    }

    // 2. Conversations (search title, folder name, #tags, and message content)
    const folderNameMap = new Map(folders.map((f) => [f.id, f.name]));
    const chatCandidates: PaletteItem[] = [];
    const normalizedTagQ = q.replace(/^#/, '');
    for (const chat of chats) {
      const title =
        !chat.title || chat.title === 'Yeni sohbet' || chat.title === 'New chat'
          ? isTr
            ? 'Yeni sohbet'
            : 'New chat'
          : chat.title;
      const folderName = chat.folderId ? folderNameMap.get(chat.folderId) : undefined;
      const chatTags = chat.tags || [];
      const titleHit = !q || title.toLowerCase().includes(q);
      const folderHit = !!q && !!folderName && folderName.toLowerCase().includes(q);
      const tagHit =
        !!q && chatTags.some((t) => t.toLowerCase().includes(normalizedTagQ));
      const matchedMsgHit = q ? findMatchingMessageHit(chat, trimmed) : undefined;
      if (!q || titleHit || folderHit || tagHit || matchedMsgHit) {
        const msgCount = chat.messages?.length || 0;
        const metaParts: string[] = [];
        if (folderName) metaParts.push(folderName);
        if (chatTags.length > 0) metaParts.push(chatTags.slice(0, 3).map((t) => `#${t}`).join(' '));
        if (metaParts.length === 0) {
          metaParts.push(
            msgCount > 0
              ? isTr
                ? `${msgCount} mesaj`
                : `${msgCount} message${msgCount === 1 ? '' : 's'}`
              : isTr
                ? 'Boş sohbet'
                : 'Empty chat'
          );
        }
        chatCandidates.push({
          id: `chat-${chat.id}`,
          group: 'chats',
          label: title,
          subtitle: matchedMsgHit?.snippet || metaParts.join(' · '),
          active: chat.id === currentChatId,
          icon: chat.pin ? (
            <Pin className="w-3.5 h-3.5 text-[var(--editorial-accent)]" />
          ) : (
            <MessageSquare className="w-3.5 h-3.5" />
          ),
          run: () => {
            if (matchedMsgHit?.message?.id && onJumpToMessage) {
              onJumpToMessage(chat.id, matchedMsgHit.message.id);
            } else {
              onSelectChat(chat.id);
            }
          },
        });
      }
    }
    result.push(...chatCandidates.slice(0, q ? 8 : 6));

    // 3. Reasoning Depth
    const isUltraCode = isUltraCodeModel(selectedModel);
    const depthOptions: Array<{
      id: ChatDepth;
      label: string;
      subtitle: string;
      icon: React.ReactNode;
    }> = [
      {
        id: 'fast',
        label: isTr ? 'Derinlik: Hızlı' : 'Depth: Fast',
        subtitle: isTr ? 'Anlık, kısa ve net yanıtlar' : 'Instant, concise replies',
        icon: <FastDepthIcon className="w-4 h-4" />,
      },
      {
        id: 'mid',
        label: isTr ? 'Derinlik: Dengeli' : 'Depth: Balanced',
        subtitle: isTr ? 'Günlük işler için hız ve derinlik dengesi' : 'Everyday balance of speed & clarity',
        icon: <BalancedDepthIcon className="w-4 h-4" />,
      },
      {
        id: 'deep',
        label: isTr ? 'Derinlik: Derin' : 'Depth: Deep',
        subtitle: isTr ? 'Adım adım muhakeme ve analiz' : 'Step-by-step deep reasoning',
        icon: <DeepDepthIcon className="w-4 h-4" />,
      },
      ...(isUltraCode
        ? [
            {
              id: 'vision' as ChatDepth,
              label: 'Depth: VisionDepth',
              subtitle: isTr ? 'UltraCode mimari derinliği' : 'UltraCode architectural depth',
              icon: <VisionDepthIcon className="w-4 h-4" />,
            },
          ]
        : []),
    ];

    for (const d of depthOptions) {
      if (matches(d.label, d.subtitle, `depth reasoning ${d.id}`)) {
        result.push({
          id: `depth-${d.id}`,
          group: 'depth',
          label: d.label,
          subtitle: d.subtitle,
          active: depth === d.id,
          icon: d.icon,
          run: () => onSelectDepth(d.id),
        });
      }
    }

    // 4. Models
    for (const m of availableModels) {
      if (matches(m.name, m.tagline, `${m.id} ${m.shortName} model`)) {
        result.push({
          id: `model-${m.id}`,
          group: 'models',
          label: m.name,
          subtitle: m.tagline,
          active: selectedModel === m.id,
          icon: <ModelLogo modelId={m.id} className="w-4 h-4" />,
          run: () => onSelectModel(m.id),
        });
      }
    }

    return result;
  }, [
    query,
    isTr,
    modKey,
    hasActiveMessages,
    botMode,
    deepResearchMode,
    imageMode,
    canUseImageGen,
    theme,
    chats,
    folders,
    savedPrompts,
    currentChatId,
    selectedModel,
    availableModels,
    depth,
    onNewChat,
    onOpenCodeSpace,
    onOpenPromptLibrary,
    onUseSavedPrompt,
    onOpenNewFolder,
    onOpenPersonalization,
    activePersonaName,
    activeMemoryCount,
    onExportMarkdown,
    onCopyMarkdown,
    onPrintChat,
    onToggleBotMode,
    onToggleDeepResearch,
    onToggleImageMode,
    onOpenConnectors,
    onOpenScheduled,
    onToggleTheme,
    onToggleLang,
    onOpenSettings,
    onSelectChat,
    onJumpToMessage,
    onSelectDepth,
    onSelectModel,
    semanticHits,
  ]);

  const groupLabels: Record<PaletteItem['group'], string> = isTr
    ? {
        messages: 'Eşleşen Mesajlar ve Yanıtlar',
        actions: 'Hızlı İşlemler',
        prompts: 'Kayıtlı İstemler',
        chats: 'Sohbetler',
        depth: 'Düşünme Derinliği',
        models: 'Modeller',
      }
    : {
        messages: 'Matched Answers & Messages',
        actions: 'Quick Actions',
        prompts: 'Saved Prompts',
        chats: 'Conversations',
        depth: 'Reasoning Depth',
        models: 'Models',
      };

  const orderedItems = useMemo(() => {
    const groupedOrder: PaletteItem['group'][] = query.trim()
      ? ['messages', 'chats', 'prompts', 'actions', 'models', 'depth']
      : ['actions', 'prompts', 'chats', 'models', 'depth'];

    const list: Array<{ item: PaletteItem; flatIndex: number; showHeader: boolean }> = [];
    let runningIdx = 0;
    for (const grp of groupedOrder) {
      const grpItems = items.filter((i) => i.group === grp);
      grpItems.forEach((item, idxInGrp) => {
        list.push({
          item,
          flatIndex: runningIdx++,
          showHeader: idxInGrp === 0,
        });
      });
    }
    return list;
  }, [items, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (selectedIdx >= orderedItems.length && orderedItems.length > 0) {
      setSelectedIdx(orderedItems.length - 1);
    }
  }, [orderedItems.length, selectedIdx]);

  useEffect(() => {
    if (!open) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>(`[data-palette-idx="${selectedIdx}"]`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [selectedIdx, open]);

  const executeItem = (item: PaletteItem) => {
    onClose();
    item.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (orderedItems.length > 0) setSelectedIdx((prev) => (prev + 1) % orderedItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (orderedItems.length > 0)
        setSelectedIdx((prev) => (prev - 1 + orderedItems.length) % orderedItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = orderedItems[selectedIdx]?.item;
      if (target) executeItem(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[13vh] px-3 sm:px-4 bg-black/45 backdrop-blur-[3px]"
          role="dialog"
          aria-modal="true"
          aria-label={isTr ? 'Komut Paleti' : 'Command Palette'}
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: -10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6, scale: 0.99 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-[580px] rounded-2xl bg-[var(--card)] border border-[var(--bd)] shadow-[var(--sh)] overflow-hidden flex flex-col max-h-[72vh]"
          >
            {/* Search Input Bar */}
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--bd)]/80">
              <Search className="w-4 h-4 text-[var(--mut)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isTr
                    ? 'Tüm sohbetlerde anlamla ara, mesaja atla veya komut çalıştır…'
                    : 'Search answers by meaning across chats, or run a command…'
                }
                className="flex-1 bg-transparent text-[14.5px] text-[var(--tx)] placeholder:text-[var(--mut)] outline-none min-w-0"
              />
              {semanticLoading && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--mut)] shrink-0"
                  aria-live="polite"
                >
                  <Loader2 className="w-3 h-3 animate-spin text-[var(--editorial-accent)]" />
                  <span className="hidden sm:inline">
                    {isTr ? 'Anlamsal…' : 'Semantic…'}
                  </span>
                </span>
              )}
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="p-1 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                  aria-label={isTr ? 'Temizle' : 'Clear'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md border border-[var(--bd)] text-[11px] font-mono text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
              >
                Esc
              </button>
            </div>

            {/* Results List */}
            <div ref={listRef} className="overflow-y-auto px-2 py-2 flex-1 scroll-touch-smooth">
              {orderedItems.length === 0 ? (
                <div className="py-12 text-center space-y-1.5">
                  {semanticLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 text-[var(--editorial-accent)] animate-spin mx-auto" />
                      <p className="text-xs text-[var(--mut)]">
                        {isTr
                          ? 'Eski sohbetlerde anlamsal olarak aranıyor…'
                          : 'Searching past answers by meaning…'}
                      </p>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5 text-[var(--mut)]/60 mx-auto" />
                      <p className="text-xs text-[var(--mut)]">
                        {isTr ? 'Eşleşen sohbet, yanıt veya komut bulunamadı.' : 'No matching chats, answers, or commands.'}
                      </p>
                    </>
                  )}
                </div>
              ) : (
                orderedItems.map(({ item, flatIndex, showHeader }) => {
                  const isSelected = flatIndex === selectedIdx;
                  return (
                    <React.Fragment key={item.id}>
                      {showHeader && (
                        <div
                          className={`px-2.5 pb-1 text-[11px] font-medium text-[var(--mut)] select-none flex items-center justify-between ${
                            flatIndex === 0 ? 'pt-1' : 'pt-3 mt-1 border-t border-[var(--bd)]/55'
                          }`}
                        >
                          <span>{groupLabels[item.group]}</span>
                          {item.group === 'messages' && semanticHits.length > 0 && !semanticLoading && (
                            <span className="inline-flex items-center gap-1 text-[10.5px] text-[var(--editorial-accent)] font-normal">
                              <Sparkles className="w-2.5 h-2.5" />
                              <span>{isTr ? 'Anlamsal arama aktif' : 'AI semantic active'}</span>
                            </span>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        data-palette-idx={flatIndex}
                        onMouseEnter={() => setSelectedIdx(flatIndex)}
                        onClick={() => executeItem(item)}
                        className={`w-full flex items-start justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--surf)] text-[var(--tx)]'
                            : 'text-[var(--tx)]/88 hover:bg-[var(--surf)]/65'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span
                            className={`shrink-0 flex items-center justify-center w-6 h-6 rounded-lg mt-0.5 ${
                              isSelected ? 'text-[var(--tx)]' : 'text-[var(--mut)]'
                            }`}
                          >
                            {item.icon}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13.5px] font-medium truncate leading-snug">
                              {item.label}
                            </div>
                            {item.subtitle && (
                              <div
                                className={`text-[11.5px] text-[var(--mut)] leading-snug mt-0.5 ${
                                  item.multilineSubtitle ? 'line-clamp-2' : 'truncate'
                                }`}
                              >
                                {item.group === 'messages' && query.trim()
                                  ? renderHighlightedSnippet(item.subtitle, query)
                                  : item.subtitle}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 mt-0.5">
                          {item.metaRight && (
                            <span
                              className={`text-[10.5px] font-medium ${
                                item.isSemanticMatch
                                  ? 'text-[var(--editorial-accent)]'
                                  : 'text-[var(--mut)]'
                              }`}
                            >
                              {item.metaRight}
                            </span>
                          )}
                          {item.active && (
                            <Check className="w-3.5 h-3.5 text-[var(--editorial-accent)]" />
                          )}
                          {item.shortcut && (
                            <span className="text-[11px] font-mono tabular-nums text-[var(--mut)]">
                              {item.shortcut}
                            </span>
                          )}
                        </div>
                      </button>
                    </React.Fragment>
                  );
                })
              )}
            </div>

            {/* Footer Keyboard Hints */}
            <div className="px-4 py-2 border-t border-[var(--bd)]/75 bg-[var(--surf)]/45 flex items-center justify-between text-[11px] text-[var(--mut)]">
              <div className="flex items-center gap-3">
                <span>↑↓ {isTr ? 'Gezin' : 'Navigate'}</span>
                <span>↵ {isTr ? 'Seç' : 'Select'}</span>
              </div>
              <span className="font-mono tabular-nums">{modKey}J</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
