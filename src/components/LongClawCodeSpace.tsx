import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  ArrowUpFromLine,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FilePlus2,
  FolderOpen,
  Hammer,
  History,
  Lightbulb,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Monitor,
  Moon,
  MoreHorizontal,
  MousePointerClick,
  PanelLeft,
  Paperclip,
  Plus,
  RotateCw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  Tablet,
  Terminal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import { copyTextReliable } from '../lib/clipboard';
import { Language } from '../lib/i18n';
import { renderMarkdown } from '../lib/markdown';
import {
  ChatDepth,
  ChatModelId,
  clampModelForGuest,
  isUltraCodeModel,
} from '../lib/models';
import {
  buildStandaloneExportHtml,
  buildStudioPreviewDocument,
  buildTargetedElementPrompt,
  CodeStudioFile,
  CodeStudioMessage,
  CodeStudioProject,
  createNewStudioProject,
  downloadStudioFile,
  findElementSourceLocation,
  getCodeStudioBlueprints,
  inferLanguageFromPath,
  InspectedElementInfo,
  LiveElementPatch,
  loadStudioProjects,
  mergeProjectFiles,
  parseStudioResponse,
  saveStudioProjects,
  serializeProjectContextForPrompt,
  tryApplyDirectTextPatch,
} from '../lib/codeStudio';
import {
  LongclawLogo,
  ReasoningIcon,
  VisionDepthIcon,
  DeepDepthIcon,
  FastDepthIcon,
} from './Icons';

interface LongClawCodeSpaceProps {
  user: User | null;
  lang: Language;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onBackToChat: () => void;
  onBackToLanding?: () => void;
}

interface ConsoleEntry {
  id: string;
  level: 'log' | 'info' | 'warn' | 'error' | 'command' | 'result';
  text: string;
  timestamp: number;
}

type ConsoleFilter = 'all' | 'log' | 'warn' | 'error';
type StudioRightView = 'preview' | 'code' | 'split';
type MobileStudioTab = 'chat' | 'preview' | 'code';
type ViewportSize = 'desktop' | 'tablet' | 'mobile';

function hashFiles(files: CodeStudioFile[]): string {
  const input = files.map((f) => `${f.path}\0${f.content}`).join('\x01');
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9çğıöşü\s-]/gi, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 32) || 'untitled'
  );
}

function deriveProjectTitle(prompt: string, lang: Language): string {
  const cleaned = prompt
    .replace(/\s+/g, ' ')
    .replace(/^(build|create|make|design|write)\s+(a|an|me\s+a|me\s+an)?\s*/i, '')
    .trim();
  if (!cleaned) return lang === 'tr' ? 'Yeni Proje' : 'Untitled Project';
  const words = cleaned.split(' ').slice(0, 5).join(' ');
  const capped = words.charAt(0).toUpperCase() + words.slice(1);
  return capped.length > 42 ? `${capped.slice(0, 41)}…` : capped;
}

export const LongClawCodeSpace: React.FC<LongClawCodeSpaceProps> = ({
  user,
  lang,
  theme,
  onToggleTheme,
  onBackToChat,
}) => {
  const isTr = lang === 'tr';
  const isGuest = !user;
  const prefersReducedMotion = useReducedMotion();

  // Persisted coding projects
  const [projects, setProjects] = useState<CodeStudioProject[]>(() => {
    const loaded = loadStudioProjects();
    if (loaded.length > 0) return loaded;
    return [createNewStudioProject(lang)];
  });
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    const loaded = loadStudioProjects();
    return loaded[0]?.id || '';
  });

  // Ensure activeProjectId always points to an existing project
  const activeProject = useMemo(() => {
    return projects.find((p) => p.id === activeProjectId) || projects[0];
  }, [projects, activeProjectId]);

  useEffect(() => {
    if (activeProject && activeProject.id !== activeProjectId) {
      setActiveProjectId(activeProject.id);
    }
  }, [activeProject, activeProjectId]);

  useEffect(() => {
    saveStudioProjects(projects);
  }, [projects]);

  const projectsRef = useRef(projects);
  projectsRef.current = projects;

  const updateProject = useCallback(
    (projectId: string, updater: (p: CodeStudioProject) => CodeStudioProject) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? updater(p) : p))
      );
    },
    []
  );

  // Studio UI state
  const [chatPanelOpen, setChatPanelOpen] = useState(true);
  const [rightView, setRightView] = useState<StudioRightView>('preview');
  const [mobileTab, setMobileTab] = useState<MobileStudioTab>('chat');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [selectedFilePath, setSelectedFilePath] = useState<string>('');
  const [projectsMenuOpen, setProjectsMenuOpen] = useState(false);
  const [studioToolsOpen, setStudioToolsOpen] = useState(false);
  const [historyExpandedInMenu, setHistoryExpandedInMenu] = useState(false);
  const [composerOptionsOpen, setComposerOptionsOpen] = useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [addingFile, setAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [copiedFile, setCopiedFile] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Model & Depth (dedicated to coding — defaults to UltraCode 1.1 + VisionDepth)
  const defaultCodeModel: ChatModelId = isGuest ? 'longclaw-ultracode-1' : 'longclaw-ultracode-1.1';
  const [codeModel, setCodeModel] = useState<ChatModelId>(defaultCodeModel);
  const [codeDepth, setCodeDepth] = useState<ChatDepth>('vision');

  useEffect(() => {
    if (isGuest) {
      setCodeModel(clampModelForGuest(codeModel));
    }
  }, [isGuest, codeModel]);

  useEffect(() => {
    if (!isUltraCodeModel(codeModel) && codeDepth === 'vision') {
      setCodeDepth('deep');
    }
  }, [codeModel, codeDepth]);

  // Composer & Streaming state
  const [studioAction, setStudioAction] = useState<'build' | 'plan'>('build');
  const [activeRunAction, setActiveRunAction] = useState<'build' | 'plan'>('build');
  const [promptInput, setPromptInput] = useState('');
  const [attachedImages, setAttachedImages] = useState<
    Array<{ id: string; name: string; dataUrl: string; mimeType: string }>
  >([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingSummary, setStreamingSummary] = useState('');
  const [streamingActiveFile, setStreamingActiveFile] = useState<string | null>(null);
  const [streamingFileCount, setStreamingFileCount] = useState(0);
  const [streamingThoughts, setStreamingThoughts] = useState('');
  const [liveThoughtsExpanded, setLiveThoughtsExpanded] = useState(true);
  const [thinkingElapsedSec, setThinkingElapsedSec] = useState(0);
  const [thinkingFinishedSec, setThinkingFinishedSec] = useState<number | null>(null);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});

  // Preview, Inspector & Console state
  const [previewFiles, setPreviewFiles] = useState<CodeStudioFile[]>(() => activeProject?.files || []);
  const [runCounter, setRunCounter] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleFilter, setConsoleFilter] = useState<ConsoleFilter>('all');
  const [consoleCmd, setConsoleCmd] = useState('');
  const [consoleHistory, setConsoleHistory] = useState<string[]>([]);
  const [consoleHistoryIdx, setConsoleHistoryIdx] = useState(-1);
  const [copiedConsole, setCopiedConsole] = useState(false);

  // Click-to-edit Visual Inspector state
  const [inspectMode, setInspectMode] = useState(false);
  const [selectedElement, setSelectedElement] = useState<InspectedElementInfo | null>(null);
  const [elementOriginalText, setElementOriginalText] = useState('');
  const [elementDraftPatch, setElementDraftPatch] = useState<LiveElementPatch>({});
  const [styleTweaksOpen, setStyleTweaksOpen] = useState(false);
  const [elementPrompt, setElementPrompt] = useState('');

  // Code Editor Find & Jump-to-line state
  const [editorFindOpen, setEditorFindOpen] = useState(false);
  const [editorFindQuery, setEditorFindQuery] = useState('');
  const [editorMatchIdx, setEditorMatchIdx] = useState(0);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });

  // Refs
  const abortRef = useRef<AbortController | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const liveThoughtScrollRef = useRef<HTMLDivElement | null>(null);
  const consoleScrollRef = useRef<HTMLDivElement | null>(null);
  const thinkingStartMsRef = useRef<number | null>(null);
  const liveUserToggledThoughtsRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const codeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const codeGutterRef = useRef<HTMLDivElement | null>(null);
  const editorFindInputRef = useRef<HTMLInputElement | null>(null);
  const inspectorInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const inspectModeRef = useRef(inspectMode);
  inspectModeRef.current = inspectMode;
  const runIdRef = useRef('');
  const projectsMenuRef = useRef<HTMLDivElement | null>(null);
  const studioToolsRef = useRef<HTMLDivElement | null>(null);
  const composerOptionsRef = useRef<HTMLDivElement | null>(null);
  const quickActionsRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      abortRef.current?.abort();
    };
  }, []);

  // Close popovers on outside click / Escape
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (projectsMenuOpen && projectsMenuRef.current && !projectsMenuRef.current.contains(target)) {
        setProjectsMenuOpen(false);
      }
      if (studioToolsOpen && studioToolsRef.current && !studioToolsRef.current.contains(target)) {
        setStudioToolsOpen(false);
      }
      if (composerOptionsOpen && composerOptionsRef.current && !composerOptionsRef.current.contains(target)) {
        setComposerOptionsOpen(false);
      }
      if (quickActionsOpen && quickActionsRef.current && !quickActionsRef.current.contains(target)) {
        setQuickActionsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        const isEditable = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable;
        if (e.key === '1') {
          e.preventDefault();
          setFullscreenPreview(false);
          setRightView('preview');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          setFullscreenPreview(false);
          setRightView('split');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          setFullscreenPreview(false);
          setRightView('code');
          return;
        }
        if (e.key.toLowerCase() === 'b' && !isEditable && !fullscreenPreview) {
          e.preventDefault();
          setChatPanelOpen((v) => !v);
          return;
        }
      }
      if (e.key === 'Escape') {
        if (fullscreenPreview) setFullscreenPreview(false);
        else if (projectsMenuOpen) setProjectsMenuOpen(false);
        else if (studioToolsOpen) setStudioToolsOpen(false);
        else if (composerOptionsOpen) setComposerOptionsOpen(false);
        else if (quickActionsOpen) setQuickActionsOpen(false);
        else if (addingFile) setAddingFile(false);
        else if (editorFindOpen) setEditorFindOpen(false);
        else if (selectedElement) {
          setSelectedElement(null);
          setElementDraftPatch({});
          setStyleTweaksOpen(false);
          setElementPrompt('');
          iframeRef.current?.contentWindow?.postMessage(
            { source: 'longclaw-studio', runId: runIdRef.current, type: 'clear-selection' },
            '*'
          );
        } else if (inspectMode) {
          setInspectMode(false);
        }
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [
    projectsMenuOpen,
    studioToolsOpen,
    composerOptionsOpen,
    quickActionsOpen,
    fullscreenPreview,
    addingFile,
    editorFindOpen,
    selectedElement,
    inspectMode,
  ]);

  // Keep selectedFilePath valid whenever active project files change
  useEffect(() => {
    const files = activeProject?.files || [];
    if (files.length === 0) {
      setSelectedFilePath('');
      return;
    }
    if (!files.some((f) => f.path === selectedFilePath)) {
      setSelectedFilePath(files[0].path);
    }
  }, [activeProject?.id, activeProject?.files, selectedFilePath]);

  // Sync live preview smoothly (debounced during manual code edits; immediate when generation finishes or project switches)
  useEffect(() => {
    if (isGenerating) return;
    const files = activeProject?.files || [];
    const timer = window.setTimeout(() => {
      setPreviewFiles(files);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [activeProject?.files, activeProject?.id, isGenerating]);

  // Auto-scroll chat pane when messages or streaming updates arrive
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeProject?.messages?.length, streamingSummary, streamingActiveFile, streamingThoughts]);

  // Auto-scroll live thought viewport as reasoning streams in
  useEffect(() => {
    const el = liveThoughtScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [streamingThoughts]);

  // Live thinking duration ticker (stops as soon as first answer/code token arrives)
  useEffect(() => {
    if (!isGenerating || thinkingFinishedSec !== null) return;
    const id = window.setInterval(() => {
      if (thinkingStartMsRef.current !== null) {
        setThinkingElapsedSec(
          Math.max(0.1, Number(((Date.now() - thinkingStartMsRef.current) / 1000).toFixed(1)))
        );
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [isGenerating, thinkingFinishedSec]);

  const filesHash = useMemo(() => hashFiles(previewFiles), [previewFiles]);
  const runId = useMemo(
    () => `lc-studio-${activeProject?.id || 'p'}-${runCounter}-${filesHash}`,
    [activeProject?.id, runCounter, filesHash]
  );
  runIdRef.current = runId;

  const previewBundle = useMemo(
    () => buildStudioPreviewDocument(previewFiles, runId, theme),
    [previewFiles, runId, theme]
  );

  const postToPreview = useCallback(
    (payload: Record<string, unknown>) => {
      try {
        iframeRef.current?.contentWindow?.postMessage(
          { source: 'longclaw-studio', runId, ...payload },
          '*'
        );
      } catch {
        // Ignore cross-frame timing errors before iframe mounts
      }
    },
    [runId]
  );

  // Sync inspect mode toggle into the live preview iframe
  useEffect(() => {
    postToPreview({
      type: 'set-inspect',
      enabled: inspectMode,
      clearSelection: !inspectMode && !selectedElement,
    });
  }, [inspectMode, postToPreview, selectedElement]);

  // Reset per-run console & selection when preview reloads
  useEffect(() => {
    setConsoleLogs([]);
    setSelectedElement(null);
    setElementDraftPatch({});
    setStyleTweaksOpen(false);
    setElementPrompt('');
  }, [runId]);

  // Auto-scroll open console when new entries arrive
  useEffect(() => {
    if (!consoleOpen) return;
    const el = consoleScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [consoleLogs.length, consoleOpen, consoleFilter]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!iframeRef.current?.contentWindow || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = event.data;
      if (!data || data.source !== 'longclaw-preview' || data.runId !== runId) return;

      if (data.type === 'ready') {
        if (inspectModeRef.current) {
          iframeRef.current?.contentWindow?.postMessage(
            { source: 'longclaw-studio', runId, type: 'set-inspect', enabled: true },
            '*'
          );
        }
        return;
      }

      if (data.type === 'console-clear') {
        setConsoleLogs([]);
        return;
      }

      if (data.type === 'element-selected' && data.element) {
        const elInfo = data.element as InspectedElementInfo;
        setSelectedElement(elInfo);
        setElementOriginalText(elInfo.text || '');
        setElementDraftPatch({});
        setStyleTweaksOpen(false);
        setElementPrompt('');
        return;
      }

      if (data.type === 'element-updated' && data.element) {
        setSelectedElement(data.element as InspectedElementInfo);
        return;
      }

      if (data.type === 'eval-result') {
        setConsoleLogs((prev) => [
          ...prev.slice(-149),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            level: 'result',
            text: String(data.text ?? 'undefined'),
            timestamp: Date.now(),
          },
        ]);
        return;
      }

      if (data.type === 'eval-error') {
        setConsoleLogs((prev) => [
          ...prev.slice(-149),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            level: 'error',
            text: String(data.text || 'Evaluation error'),
            timestamp: Date.now(),
          },
        ]);
        return;
      }

      const level: ConsoleEntry['level'] =
        data.level === 'warn' || data.level === 'error' || data.level === 'info'
          ? data.level
          : 'log';

      setConsoleLogs((prev) => [
        ...prev.slice(-149),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          level,
          text: String(data.text || ''),
          timestamp: Date.now(),
        },
      ]);

      if (level === 'error') {
        setConsoleOpen(true);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [runId]);

  const errorEntries = useMemo(() => consoleLogs.filter((l) => l.level === 'error'), [consoleLogs]);
  const warnEntries = useMemo(() => consoleLogs.filter((l) => l.level === 'warn'), [consoleLogs]);
  const filteredConsoleLogs = useMemo(() => {
    if (consoleFilter === 'all') return consoleLogs;
    if (consoleFilter === 'error') return consoleLogs.filter((l) => l.level === 'error');
    if (consoleFilter === 'warn') return consoleLogs.filter((l) => l.level === 'warn');
    return consoleLogs.filter(
      (l) => l.level === 'log' || l.level === 'info' || l.level === 'command' || l.level === 'result'
    );
  }, [consoleLogs, consoleFilter]);

  const selectedFile = useMemo(
    () => activeProject?.files.find((f) => f.path === selectedFilePath) || activeProject?.files[0] || null,
    [activeProject?.files, selectedFilePath]
  );

  const blueprints = useMemo(() => getCodeStudioBlueprints(lang), [lang]);

  // Image attachment handler
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []).slice(0, 3);
    e.target.value = '';
    fileList.forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        setAttachedImages((prev) => [
          ...prev.slice(-2),
          {
            id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            dataUrl,
            mimeType: file.type,
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleStopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  // Core AI Code Generation & Streaming Pipeline
  const handleGenerate = async (
    overridePrompt?: string,
    overrideAction?: 'build' | 'plan',
    displayContent?: string
  ) => {
    const rawInput = (overridePrompt !== undefined ? overridePrompt : promptInput).trim();
    if ((!rawInput && attachedImages.length === 0) || isGenerating || !activeProject) return;

    const action: 'build' | 'plan' = overrideAction ?? studioAction;
    const projectId = activeProject.id;
    const promptImages = overridePrompt !== undefined ? [] : [...attachedImages];

    // If the user submits from the main composer while a preview element is selected, target that element automatically
    const activeTargetEl = overridePrompt === undefined ? selectedElement : null;
    const activeTargetPatch =
      activeTargetEl && Object.keys(elementDraftPatch).length > 0
        ? { originalText: elementOriginalText, patch: elementDraftPatch }
        : undefined;

    const effectiveApiPrompt = activeTargetEl
      ? buildTargetedElementPrompt(activeTargetEl, rawInput, lang, activeTargetPatch)
      : rawInput;

    const visibleUserContent =
      displayContent ||
      (activeTargetEl
        ? `[${activeTargetEl.label}] ${rawInput}`
        : rawInput || (isTr ? 'Bu görsele göre arayüzü oluştur.' : 'Build the UI shown in this image.'));

    if (overridePrompt === undefined) {
      setPromptInput('');
      setAttachedImages([]);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      if (activeTargetEl) {
        setSelectedElement(null);
        setElementDraftPatch({});
        setStyleTweaksOpen(false);
        setElementPrompt('');
        postToPreview({ type: 'clear-selection' });
      }
    }

    const userMsg: CodeStudioMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: visibleUserContent,
      createdAt: Date.now(),
      images: promptImages.length > 0 ? promptImages : undefined,
    };

    const isDefaultTitle =
      activeProject.title === 'Untitled Project' || activeProject.title === 'Yeni Proje';
    const nextTitle =
      isDefaultTitle && activeProject.messages.length === 0 && rawInput
        ? deriveProjectTitle(rawInput, lang)
        : activeProject.title;

    updateProject(projectId, (p) => ({
      ...p,
      title: nextTitle,
      updatedAt: Date.now(),
      messages: [...p.messages, userMsg],
    }));

    thinkingStartMsRef.current = Date.now();
    liveUserToggledThoughtsRef.current = false;
    setActiveRunAction(action);
    setIsGenerating(true);
    setStreamingSummary('');
    setStreamingActiveFile(null);
    setStreamingFileCount(0);
    setStreamingThoughts('');
    setLiveThoughtsExpanded(true);
    setThinkingElapsedSec(0);
    setThinkingFinishedSec(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const currentProj = projectsRef.current.find((p) => p.id === projectId) || activeProject;
      const currentFiles = currentProj.files || [];
      const projectContextBlock = serializeProjectContextForPrompt(currentFiles);

      // Build concise multi-turn history + inject current project files into the latest user prompt
      const priorMsgs = currentProj.messages
        .filter((m) => m.id !== userMsg.id)
        .slice(-8)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      const latestUserContent = projectContextBlock
        ? `${projectContextBlock}\n\nUSER REQUEST:\n${effectiveApiPrompt || userMsg.content}`
        : effectiveApiPrompt || userMsg.content;

      const apiMessages = [
        ...priorMsgs,
        {
          role: 'user',
          content: latestUserContent,
          ...(promptImages.length > 0
            ? {
                images: promptImages.map((img) => ({
                  mimeType: img.mimeType,
                  dataUrl: img.dataUrl,
                })),
              }
            : {}),
        },
      ];

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user) {
        try {
          const token = await user.getIdToken();
          if (token) headers.Authorization = `Bearer ${token}`;
        } catch {}
      }

      const response = await fetch(apiUrl('/api/chat'), {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          messages: apiMessages,
          mode: 'code-studio',
          codeStudioAction: action,
          model: isGuest ? clampModelForGuest(codeModel) : codeModel,
          depth: codeDepth,
          uiLang: lang,
          isGuest,
          nowIso: new Date().toISOString(),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        }),
      });

      if (!response.ok || !response.body) {
        let errText = isTr
          ? 'Kod üretimi şu an başlatılamadı.'
          : 'Could not start code generation right now.';
        try {
          const errJson = await response.json();
          if (errJson?.error) errText = String(errJson.error);
        } catch {}
        throw new Error(errText);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedText = '';
      let accumulatedThought = '';
      let streamErrMsg = '';
      let lastLiveParseAt = 0;
      let capturedThinkingSec: number | null = null;

      const markThinkingComplete = () => {
        if (capturedThinkingSec !== null) return;
        const start = thinkingStartMsRef.current ?? Date.now();
        capturedThinkingSec = Math.max(0.1, Number(((Date.now() - start) / 1000).toFixed(1)));
        setThinkingFinishedSec(capturedThinkingSec);
      };

      const applyLiveParse = (force = false) => {
        const now = Date.now();
        if (!force && now - lastLiveParseAt < 120) return;
        lastLiveParseAt = now;
        if (action === 'plan') {
          setStreamingSummary(accumulatedText);
          return;
        }
        const parsed = parseStudioResponse(accumulatedText);
        setStreamingSummary(parsed.summaryText);
        setStreamingActiveFile(parsed.activeStreamingFile);
        setStreamingFileCount(parsed.files.length);
        if (parsed.activeStreamingFile && !liveUserToggledThoughtsRef.current) {
          setLiveThoughtsExpanded(false);
        }
        if (parsed.files.length > 0) {
          updateProject(projectId, (p) => ({
            ...p,
            files: mergeProjectFiles(p.files, parsed.files),
            updatedAt: Date.now(),
          }));
          if (parsed.activeStreamingFile) {
            setSelectedFilePath(parsed.activeStreamingFile);
          }
        }
      };

      const processNdjsonLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;
        const jsonPayload = line.startsWith('data:') ? line.slice(5).trim() : line;
        if (!jsonPayload || jsonPayload === '[DONE]') return;
        try {
          const evt = JSON.parse(jsonPayload);
          if (evt.t === 'hb' || evt.t === 'meta') return;
          if (evt.t === 'tx' && typeof evt.x === 'string') {
            markThinkingComplete();
            accumulatedText += evt.x;
            applyLiveParse(false);
          } else if (evt.t === 'th' && typeof evt.x === 'string') {
            accumulatedThought += evt.x;
            setStreamingThoughts(accumulatedThought);
          } else if (evt.t === 'err' && evt.x) {
            streamErrMsg = String(evt.x);
          } else if (evt.type === 'text' && typeof evt.content === 'string') {
            markThinkingComplete();
            accumulatedText += evt.content;
            applyLiveParse(false);
          } else if (evt.type === 'thought' && typeof evt.content === 'string') {
            accumulatedThought += evt.content;
            setStreamingThoughts(accumulatedThought);
          } else if (evt.type === 'error' && evt.message) {
            streamErrMsg = String(evt.message);
          }
        } catch {
          // Ignore malformed partial chunk
        }
      };

      while (true) {
        const { done, value } = await reader.read();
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

      if (!accumulatedText.trim() && streamErrMsg) {
        throw new Error(streamErrMsg);
      }

      const finalParsed =
        action === 'plan'
          ? { summaryText: accumulatedText.trim(), files: [], activeStreamingFile: null }
          : parseStudioResponse(accumulatedText);
      const changedPaths = finalParsed.files.map((f) => f.path);
      const trimmedThoughts = accumulatedThought.trim();
      const savedThinkingSec =
        trimmedThoughts && thinkingStartMsRef.current !== null
          ? capturedThinkingSec ??
            Math.max(0.1, Number(((Date.now() - thinkingStartMsRef.current) / 1000).toFixed(1)))
          : undefined;

      let finalMergedFiles: CodeStudioFile[] = [];
      updateProject(projectId, (p) => {
        finalMergedFiles =
          finalParsed.files.length > 0 ? mergeProjectFiles(p.files, finalParsed.files) : p.files;
        const nextSnapshots =
          finalParsed.files.length > 0
            ? [
                ...p.snapshots,
                {
                  id: `snap-${Date.now()}`,
                  label: `v${p.snapshots.length + 1} · ${userMsg.content.slice(0, 32)}`,
                  createdAt: Date.now(),
                  files: finalMergedFiles.map((f) => ({ ...f })),
                },
              ].slice(-15)
            : p.snapshots;

        const assistantMsg: CodeStudioMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content:
            finalParsed.summaryText ||
            (changedPaths.length > 0
              ? isTr
                ? `${changedPaths.length} dosya oluşturuldu ve canlı önizleme güncellendi.`
                : `Built ${changedPaths.length} file${changedPaths.length === 1 ? '' : 's'} and updated the live preview.`
              : accumulatedText.trim() ||
                (isTr ? 'Güncelleme tamamlandı.' : 'Update complete.')),
          createdAt: Date.now(),
          changedFiles: changedPaths.length > 0 ? changedPaths : undefined,
          thoughts: trimmedThoughts || undefined,
          thinkingDurationSec: savedThinkingSec,
          isPlan: action === 'plan' && changedPaths.length === 0,
        };

        return {
          ...p,
          updatedAt: Date.now(),
          files: finalMergedFiles,
          snapshots: nextSnapshots,
          messages: [...p.messages, assistantMsg],
        };
      });

      if (changedPaths.length > 0 && finalMergedFiles.length > 0) {
        setPreviewFiles(finalMergedFiles);
        setRunCounter((n) => n + 1);
        setConsoleOpen(false);
        setInspectMode(false);
        setSelectedFilePath(changedPaths[0]);
        // On mobile, smoothly jump to Preview so the user immediately sees what was built
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          setMobileTab('preview');
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        showToast(isTr ? 'Kod üretimi durduruldu.' : 'Generation stopped.');
      } else {
        const msg =
          err?.message ||
          (isTr ? 'Kod üretilirken bir sorun oluştu.' : 'Something went wrong while generating code.');
        updateProject(projectId, (p) => ({
          ...p,
          messages: [
            ...p.messages,
            {
              id: `err-${Date.now()}`,
              role: 'assistant',
              content: isTr ? `Hata: ${msg}` : `Error: ${msg}`,
              createdAt: Date.now(),
            },
          ],
        }));
      }
    } finally {
      abortRef.current = null;
      thinkingStartMsRef.current = null;
      setIsGenerating(false);
      setStreamingSummary('');
      setStreamingActiveFile(null);
      setStreamingFileCount(0);
      setStreamingThoughts('');
      setThinkingFinishedSec(null);
    }
  };

  // Manual code editing
  const handleFileContentChange = (nextContent: string) => {
    if (!activeProject || !selectedFile) return;
    const targetPath = selectedFile.path;
    updateProject(activeProject.id, (p) => ({
      ...p,
      updatedAt: Date.now(),
      files: p.files.map((f) => (f.path === targetPath ? { ...f, content: nextContent } : f)),
    }));
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setEditorFindOpen(true);
      window.setTimeout(() => editorFindInputRef.current?.focus(), 20);
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (activeProject) {
        setPreviewFiles(activeProject.files);
        setRunCounter((n) => n + 1);
        showToast(isTr ? 'Önizleme güncellendi.' : 'Preview refreshed.');
      }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = target.value.slice(0, start) + '  ' + target.value.slice(end);
      handleFileContentChange(next);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  const handleAddFile = (overrideName?: string) => {
    const raw = typeof overrideName === 'string' ? overrideName : newFileName;
    const clean = raw.trim().replace(/^\/+/, '').replace(/\.\.\//g, '');
    if (!clean || !activeProject) {
      setAddingFile(false);
      return;
    }
    if (activeProject.files.some((f) => f.path.toLowerCase() === clean.toLowerCase())) {
      setSelectedFilePath(
        activeProject.files.find((f) => f.path.toLowerCase() === clean.toLowerCase())!.path
      );
      setAddingFile(false);
      setNewFileName('');
      return;
    }
    const newFile: CodeStudioFile = {
      path: clean,
      language: inferLanguageFromPath(clean),
      content: '',
    };
    updateProject(activeProject.id, (p) => ({
      ...p,
      updatedAt: Date.now(),
      files: mergeProjectFiles(p.files, [newFile]),
    }));
    setSelectedFilePath(clean);
    setAddingFile(false);
    setNewFileName('');
  };

  const handleDownloadActiveFile = () => {
    if (!selectedFile) return;
    downloadStudioFile(selectedFile.path, selectedFile.content, 'text/plain');
    showToast(isTr ? `${selectedFile.path} indirildi.` : `Downloaded ${selectedFile.path}`);
  };

  const syncEditorCursor = (el: HTMLTextAreaElement) => {
    const pos = el.selectionStart ?? 0;
    const before = el.value.slice(0, pos);
    const lines = before.split('\n');
    setCursorPos({ line: lines.length, col: lines[lines.length - 1].length + 1 });
  };

  const handleDeleteFile = (path: string) => {
    if (!activeProject) return;
    updateProject(activeProject.id, (p) => ({
      ...p,
      updatedAt: Date.now(),
      files: p.files.filter((f) => f.path !== path),
    }));
  };

  const handleCreateNewProject = () => {
    const fresh = createNewStudioProject(lang);
    setProjects((prev) => [fresh, ...prev]);
    setActiveProjectId(fresh.id);
    setPreviewFiles([]);
    setSelectedFilePath('');
    setProjectsMenuOpen(false);
    setRightView('preview');
    setMobileTab('chat');
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      if (remaining.length === 0) {
        const fresh = createNewStudioProject(lang);
        setActiveProjectId(fresh.id);
        setPreviewFiles([]);
        return [fresh];
      }
      if (id === activeProject?.id) {
        setActiveProjectId(remaining[0].id);
        setPreviewFiles(remaining[0].files);
      }
      return remaining;
    });
  };

  const handleRestoreSnapshot = (snapId: string) => {
    if (!activeProject) return;
    const snap = activeProject.snapshots.find((s) => s.id === snapId);
    if (!snap) return;
    const restoredFiles = snap.files.map((f) => ({ ...f }));
    updateProject(activeProject.id, (p) => ({
      ...p,
      updatedAt: Date.now(),
      files: restoredFiles,
    }));
    setPreviewFiles(restoredFiles);
    setRunCounter((n) => n + 1);
    setStudioToolsOpen(false);
    setHistoryExpandedInMenu(false);
    showToast(isTr ? `Sürüm geri yüklendi: ${snap.label}` : `Restored ${snap.label}`);
  };

  const handleExportHtml = () => {
    if (!activeProject || activeProject.files.length === 0) return;
    const html = buildStandaloneExportHtml(activeProject, theme);
    downloadStudioFile(`${slugifyTitle(activeProject.title)}.html`, html, 'text/html');
    showToast(
      isTr ? 'Tek dosya HTML projesi indirildi.' : 'Standalone HTML site downloaded.'
    );
  };

  const handleCopyActiveFile = async () => {
    if (!selectedFile) return;
    const ok = await copyTextReliable(selectedFile.content);
    if (ok) {
      setCopiedFile(true);
      window.setTimeout(() => setCopiedFile(false), 1600);
    }
  };

  const handleFixPreviewError = () => {
    if (errorEntries.length === 0 || isGenerating) return;
    const uniqueErrors = Array.from(new Set(errorEntries.map((e) => e.text.trim()).filter(Boolean)))
      .slice(0, 5)
      .join('\n');
    const fixPrompt = isTr
      ? `Canlı önizlemede şu çalışma zamanı hatası oluştu:\n${uniqueErrors}\nLütfen hatayı kök nedeninden düzelt ve çalışan tam dosyaları üret.`
      : `The live preview threw this runtime error:\n${uniqueErrors}\nPlease fix the root cause and output the complete fixed file(s).`;
    void handleGenerate(
      fixPrompt,
      'build',
      isTr ? 'Önizleme hatalarını düzelt' : 'Fix preview runtime errors'
    );
  };

  const handleFixSingleError = (errorText: string) => {
    if (!errorText.trim() || isGenerating) return;
    const fixPrompt = isTr
      ? `Canlı önizleme konsolunda şu hata oluştu:\n${errorText}\nLütfen bu hatayı kök nedeninden düzelt ve ilgili tam dosyayı üret.`
      : `The live preview console threw this error:\n${errorText}\nPlease fix the root cause and output the complete fixed file(s).`;
    void handleGenerate(
      fixPrompt,
      'build',
      isTr ? `Hatayı düzelt: ${errorText.slice(0, 72)}` : `Fix error: ${errorText.slice(0, 72)}`
    );
  };

  // --- Click-to-Edit Inspector Actions ---
  const hasPendingElementTweaks = useMemo(() => {
    const p = elementDraftPatch;
    return (
      (typeof p.text === 'string' && p.text !== elementOriginalText) ||
      Boolean(p.color) ||
      Boolean(p.backgroundColor) ||
      typeof p.fontSize === 'number' ||
      typeof p.borderRadius === 'number' ||
      Boolean(p.hidden)
    );
  }, [elementDraftPatch, elementOriginalText]);

  const handleClearSelection = useCallback(() => {
    setSelectedElement(null);
    setElementDraftPatch({});
    setStyleTweaksOpen(false);
    setElementPrompt('');
    postToPreview({ type: 'clear-selection' });
  }, [postToPreview]);

  const handleLiveElementTweak = useCallback(
    (partial: LiveElementPatch) => {
      if (!selectedElement) return;
      setElementDraftPatch((prev) => ({ ...prev, ...partial }));
      postToPreview({
        type: 'apply-live-patch',
        selector: selectedElement.selector,
        patch: partial,
      });
    },
    [selectedElement, postToPreview]
  );

  const handleSaveElementTweaks = () => {
    if (!selectedElement || !activeProject || !hasPendingElementTweaks) return;
    const p = elementDraftPatch;
    const onlyTextChanged =
      typeof p.text === 'string' &&
      p.text !== elementOriginalText &&
      !p.color &&
      !p.backgroundColor &&
      typeof p.fontSize !== 'number' &&
      typeof p.borderRadius !== 'number' &&
      !p.hidden;

    if (onlyTextChanged && typeof p.text === 'string') {
      const direct = tryApplyDirectTextPatch(activeProject.files, elementOriginalText, p.text);
      if (direct) {
        updateProject(activeProject.id, (proj) => ({
          ...proj,
          updatedAt: Date.now(),
          files: direct.files,
        }));
        setPreviewFiles(direct.files);
        setElementOriginalText(p.text);
        setElementDraftPatch({});
        showToast(
          isTr
            ? `Metin anında kaydedildi (${direct.patchedPath})`
            : `Text saved directly to ${direct.patchedPath}`
        );
        return;
      }
    }

    const prompt = buildTargetedElementPrompt(selectedElement, elementPrompt, lang, {
      originalText: elementOriginalText,
      patch: elementDraftPatch,
    });
    const label = isTr
      ? `[${selectedElement.label}] Görsel değişiklikleri koda uygula`
      : `[${selectedElement.label}] Apply visual tweaks to code`;
    handleClearSelection();
    void handleGenerate(prompt, 'build', label);
  };

  const handleRunElementAiPrompt = () => {
    if (!selectedElement || isGenerating) return;
    const instr = elementPrompt.trim();
    if (!instr && !hasPendingElementTweaks) return;
    const prompt = buildTargetedElementPrompt(
      selectedElement,
      instr,
      lang,
      hasPendingElementTweaks
        ? { originalText: elementOriginalText, patch: elementDraftPatch }
        : undefined
    );
    const label = instr
      ? `[${selectedElement.label}] ${instr}`
      : isTr
        ? `[${selectedElement.label}] Görsel değişiklikleri uygula`
        : `[${selectedElement.label}] Apply visual tweaks`;
    handleClearSelection();
    void handleGenerate(prompt, 'build', label);
  };

  const handleJumpToElementCode = () => {
    if (!selectedElement || !activeProject) return;
    const match = findElementSourceLocation(activeProject.files, selectedElement);
    if (!match) {
      showToast(
        isTr
          ? 'Bu öğe kaynak dosyada otomatik eşleşmedi.'
          : 'Could not auto-locate this element in source files.'
      );
      return;
    }
    setSelectedFilePath(match.path);
    if (rightView === 'preview') setRightView('split');
    if (fullscreenPreview) setFullscreenPreview(false);
    setMobileTab('code');
    window.setTimeout(() => {
      const ta = codeTextareaRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(match.startIndex, match.endIndex);
      const lineHeight = 21.25;
      const targetScroll = Math.max(0, (match.lineNumber - 6) * lineHeight);
      ta.scrollTop = targetScroll;
      if (codeGutterRef.current) codeGutterRef.current.scrollTop = targetScroll;
    }, 60);
    showToast(`${match.path}:${match.lineNumber}`);
  };

  // --- Interactive Live Console REPL Actions ---
  const handleRunConsoleCommand = () => {
    const cmd = consoleCmd.trim();
    if (!cmd) return;
    setConsoleLogs((prev) => [
      ...prev.slice(-149),
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        level: 'command',
        text: cmd,
        timestamp: Date.now(),
      },
    ]);
    setConsoleHistory((prev) => [cmd, ...prev.filter((c) => c !== cmd)].slice(0, 30));
    setConsoleHistoryIdx(-1);
    setConsoleCmd('');
    if (consoleFilter !== 'all' && consoleFilter !== 'log') {
      setConsoleFilter('all');
    }
    postToPreview({ type: 'eval', code: cmd });
  };

  const handleCopyConsole = async () => {
    if (filteredConsoleLogs.length === 0) return;
    const text = filteredConsoleLogs
      .map((l) => `[${l.level.toUpperCase()}] ${l.text}`)
      .join('\n');
    const ok = await copyTextReliable(text);
    if (ok) {
      setCopiedConsole(true);
      window.setTimeout(() => setCopiedConsole(false), 1500);
    }
  };

  // --- Code Editor Find Matches ---
  const editorFindMatches = useMemo(() => {
    if (!editorFindOpen || !editorFindQuery.trim() || !selectedFile) return [] as number[];
    const q = editorFindQuery.toLowerCase();
    const hay = selectedFile.content.toLowerCase();
    const positions: number[] = [];
    let from = 0;
    while (positions.length < 300) {
      const idx = hay.indexOf(q, from);
      if (idx === -1) break;
      positions.push(idx);
      from = idx + Math.max(1, q.length);
    }
    return positions;
  }, [editorFindOpen, editorFindQuery, selectedFile]);

  const jumpToEditorMatch = useCallback(
    (matchPosIndex: number) => {
      if (!selectedFile || editorFindMatches.length === 0) return;
      const wrapped =
        ((matchPosIndex % editorFindMatches.length) + editorFindMatches.length) %
        editorFindMatches.length;
      setEditorMatchIdx(wrapped);
      const start = editorFindMatches[wrapped];
      const end = start + editorFindQuery.length;
      const ta = codeTextareaRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(start, end);
      const lineNum = selectedFile.content.slice(0, start).split('\n').length;
      const targetScroll = Math.max(0, (lineNum - 6) * 21.25);
      ta.scrollTop = targetScroll;
      if (codeGutterRef.current) codeGutterRef.current.scrollTop = targetScroll;
    },
    [selectedFile, editorFindMatches, editorFindQuery.length]
  );

  const quickIteratePrompts = isTr
    ? [
        { label: 'Koyu tema ekle', prompt: 'Projeye şık ve eksiksiz bir açık/koyu tema geçişi ekle.' },
        { label: 'Mobilde iyileştir', prompt: 'Mobil ve tablet görünümünü kusursuz responsive hale getir.' },
        { label: 'Tasarımı yükselt', prompt: 'Tipografi, boşluklar, mikro animasyonlar ve görsel kaliteyi bir üst seviyeye taşı.' },
        { label: 'Daha fazla etkileşim', prompt: 'Kullanıcının deneyebileceği daha zengin ve çalışan etkileşimli özellikler ekle.' },
      ]
    : [
        { label: 'Add dark mode', prompt: 'Add a polished, working light/dark theme toggle to the app.' },
        { label: 'Refine mobile layout', prompt: 'Make the mobile and tablet responsive layout crisp with zero overflow.' },
        { label: 'Elevate design', prompt: 'Elevate the visual craft: sharper typography, better spacing, and subtle micro-interactions.' },
        { label: 'More interactivity', prompt: 'Add richer working interactive features and state so the app feels truly alive.' },
      ];

  const hasFiles = (activeProject?.files?.length || 0) > 0;
  const lineCount = selectedFile ? selectedFile.content.split('\n').length : 0;

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[var(--bg)] text-[var(--tx)] overflow-hidden">
      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="surface-3d-elevated fixed top-16 left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-full text-xs font-medium text-[var(--tx)]"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Studio Top Bar — Pure Monochrome Single-Row */}
      <header className="relative z-30 h-13 px-2.5 sm:px-5 border-b border-[var(--bd)]/80 bg-[var(--bg)] flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        {/* Left: Back + Sidebar Collapse + Brand + Project Switcher */}
        <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-1 lg:flex-initial">
          <button
            type="button"
            onClick={onBackToChat}
            className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
            title={isTr ? 'Longclaw Sohbete Dön' : 'Back to Longclaw Chat'}
            aria-label={isTr ? 'Longclaw Sohbete Dön' : 'Back to Longclaw Chat'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {!fullscreenPreview && (
            <button
              type="button"
              onClick={() => setChatPanelOpen((v) => !v)}
              className={`hidden lg:inline-flex w-8 h-8 items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 ${
                chatPanelOpen
                  ? 'text-[var(--tx)] bg-[var(--surf)]/80 hover:bg-[var(--surf)]'
                  : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
              }`}
              title={chatPanelOpen ? (isTr ? 'Sohbet panelini gizle (⌘B)' : 'Hide chat panel (⌘B)') : (isTr ? 'Sohbet panelini göster (⌘B)' : 'Show chat panel (⌘B)')}
              aria-label={chatPanelOpen ? (isTr ? 'Sohbet panelini gizle' : 'Hide chat panel') : (isTr ? 'Sohbet panelini göster' : 'Show chat panel')}
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}

          <div className="hidden md:flex items-center gap-2 shrink-0 select-none pl-1">
            <LongclawLogo className="w-[18px] h-[18px] text-[var(--tx)]" />
            <span className="font-display font-medium text-[15px] tracking-[-0.025em] text-[var(--tx)] whitespace-nowrap">
              LongClaw <span className="text-[var(--mut)] font-normal">Code</span>
            </span>
          </div>

          <span className="hidden md:inline text-[var(--bd)] shrink-0 px-0.5">/</span>

          {/* Project Switcher Dropdown */}
          <div ref={projectsMenuRef} className="relative min-w-0 flex-1 md:flex-initial">
            <button
              type="button"
              onClick={() => {
                setStudioToolsOpen(false);
                setProjectsMenuOpen((prev) => !prev);
              }}
              className="h-8 max-w-full md:max-w-[230px] flex items-center gap-1.5 px-2 sm:px-3 rounded-full text-[12.5px] sm:text-[13px] font-medium text-[var(--tx)] md:text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
            >
              <LongclawLogo className="w-4 h-4 text-[var(--tx)] shrink-0 md:hidden" />
              <span className="truncate min-w-0">{activeProject?.title}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
            </button>

            <AnimatePresence>
              {projectsMenuOpen && (
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: 3 }}
                  transition={{ duration: 0.14 }}
                  className="surface-3d-elevated fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto top-14 sm:top-full sm:mt-2 sm:w-72 rounded-2xl p-2 z-50 space-y-2"
                >
                  <button
                    type="button"
                    onClick={handleCreateNewProject}
                    className="btn-3d-primary w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isTr ? 'Yeni Kod Projesi' : 'New Coding Project'}</span>
                  </button>

                  <div className="max-h-64 overflow-y-auto space-y-0.5">
                    {projects.map((p) => {
                      const isCurrent = p.id === activeProject?.id;
                      return (
                        <div
                          key={p.id}
                          onClick={() => {
                            setActiveProjectId(p.id);
                            setPreviewFiles(p.files);
                            setProjectsMenuOpen(false);
                          }}
                          className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                            isCurrent
                              ? 'bg-[var(--surf)] text-[var(--tx)] font-semibold'
                              : 'text-[var(--tx)]/85 hover:bg-[var(--surf)]/70'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs truncate">{p.title}</p>
                            <p className="text-[11px] text-[var(--mut)] tabular-nums mt-0.5">
                              {p.files.length} {isTr ? 'dosya' : p.files.length === 1 ? 'file' : 'files'}
                            </p>
                          </div>
                          {projects.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteProject(p.id);
                              }}
                              className="opacity-0 group-hover:opacity-100 p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--bg)] transition-all cursor-pointer"
                              aria-label={isTr ? 'Projeyi sil' : 'Delete project'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Center: Crisp Monochrome Pill View Switcher (Desktop) */}
        <nav className="hidden lg:inline-flex items-center p-0.5 rounded-full bg-[var(--surf)] border border-[var(--bd)]/75 shrink-0">
          {(
            [
              { id: 'preview' as const, label: isTr ? 'Önizleme' : 'Preview', shortcut: '⌘1' },
              { id: 'split' as const, label: isTr ? 'Bölünmüş' : 'Split', shortcut: '⌘2' },
              { id: 'code' as const, label: isTr ? 'Kod' : 'Code', shortcut: '⌘3' },
            ]
          ).map(({ id, label, shortcut }) => {
            const active = rightView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setRightView(id)}
                title={`${label} (${shortcut})`}
                className={`h-7 px-3.5 rounded-full inline-flex items-center text-[12.5px] transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--tx)] text-[var(--bg)] font-medium'
                    : 'text-[var(--mut)] hover:text-[var(--tx)] font-normal'
                }`}
              >
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Mobile Compact Monochrome Pill View Tabs (Always Visible) */}
        <nav
          aria-label={isTr ? 'Stüdyo görünümü' : 'Studio view'}
          className="inline-flex lg:hidden items-center p-0.5 rounded-full bg-[var(--surf)] border border-[var(--bd)]/75 shrink-0"
        >
          {(
            [
              { id: 'chat' as const, label: isTr ? 'Sohbet' : 'Chat', Icon: MessageSquare },
              { id: 'preview' as const, label: isTr ? 'Önizleme' : 'Preview', Icon: Eye },
              { id: 'code' as const, label: isTr ? 'Kod' : 'Code', Icon: Code2 },
            ]
          ).map(({ id, label, Icon }) => {
            const active = mobileTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMobileTab(id)}
                title={label}
                aria-label={label}
                className={`h-7 w-8 sm:w-auto sm:px-2.5 rounded-full inline-flex items-center justify-center gap-1.5 text-xs transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--tx)] text-[var(--bg)] font-medium'
                    : 'text-[var(--mut)] hover:text-[var(--tx)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Single Click-to-Open Studio Tools Popover */}
        <div ref={studioToolsRef} className="relative flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              setProjectsMenuOpen(false);
              setStudioToolsOpen((prev) => !prev);
            }}
            className={`h-8 w-8 sm:w-auto sm:px-3 inline-flex items-center justify-center gap-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              studioToolsOpen
                ? 'bg-[var(--surf)] text-[var(--tx)]'
                : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
            }`}
            title={isTr ? 'Stüdyo araçları' : 'Studio tools'}
            aria-label={isTr ? 'Stüdyo araçları' : 'Studio tools'}
          >
            <MoreHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">{isTr ? 'Araçlar' : 'Tools'}</span>
          </button>

          <AnimatePresence>
            {studioToolsOpen && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: 3 }}
                transition={{ duration: 0.14 }}
                className="surface-3d-elevated absolute right-0 top-full mt-2 w-64 rounded-2xl p-2.5 z-50 divide-y divide-[var(--bd)]"
              >
                {/* Viewport Switcher Section */}
                {rightView !== 'code' && hasFiles && (
                  <div className="pb-2.5">
                    <div className="px-2 py-1 text-[11px] font-medium text-[var(--mut)]">
                      {isTr ? 'Önizleme boyutu' : 'Viewport size'}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 pt-1.5">
                      {(
                        [
                          { id: 'desktop' as const, label: isTr ? 'Masaüstü' : 'Desktop', Icon: Monitor },
                          { id: 'tablet' as const, label: 'Tablet', Icon: Tablet },
                          { id: 'mobile' as const, label: isTr ? 'Mobil' : 'Mobile', Icon: Smartphone },
                        ]
                      ).map(({ id, label, Icon }) => {
                        const active = viewport === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              setViewport(id);
                              setStudioToolsOpen(false);
                            }}
                            className={`flex flex-col items-center gap-1.5 py-2.5 px-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--tx)] text-[var(--bg)]'
                                : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Actions Section */}
                <div className="py-1.5 space-y-0.5">
                  {activeProject && activeProject.snapshots.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setHistoryExpandedInMenu((v) => !v)}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <History className="w-3.5 h-3.5 text-[var(--mut)]" />
                          <span>{isTr ? 'Sürüm geçmişi' : 'Version history'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--mut)] tabular-nums">
                          <span>v{activeProject.snapshots.length}</span>
                          {historyExpandedInMenu ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </span>
                      </button>

                      {historyExpandedInMenu && (
                        <div className="max-h-44 overflow-y-auto pl-2 pr-1 py-1 space-y-0.5">
                          {[...activeProject.snapshots].reverse().map((snap) => (
                            <button
                              key={snap.id}
                              type="button"
                              onClick={() => handleRestoreSnapshot(snap.id)}
                              className="w-full text-left px-2 py-1.5 rounded-md hover:bg-[var(--surf)] transition-colors cursor-pointer"
                            >
                              <p className="text-[11.5px] font-medium text-[var(--tx)] truncate">
                                {snap.label}
                              </p>
                              <p className="text-[10.5px] text-[var(--mut)] tabular-nums">
                                {new Date(snap.createdAt).toLocaleTimeString(isTr ? 'tr-TR' : 'en-US', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}{' '}
                                · {snap.files.length} {isTr ? 'dosya' : 'files'}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {hasFiles && (
                    <button
                      type="button"
                      onClick={() => {
                        handleExportHtml();
                        setStudioToolsOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[var(--mut)]" />
                      <span>{isTr ? 'HTML olarak indir' : 'Export standalone HTML'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onToggleTheme();
                      setStudioToolsOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-3.5 h-3.5 text-[var(--mut)]" />
                    ) : (
                      <Moon className="w-3.5 h-3.5 text-[var(--mut)]" />
                    )}
                    <span>
                      {theme === 'dark'
                        ? isTr
                          ? 'Açık temaya geç'
                          : 'Switch to light theme'
                        : isTr
                          ? 'Koyu temaya geç'
                          : 'Switch to dark theme'}
                    </span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* Main Studio Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT PANE: Collapsible AI Coding Architect Chat */}
        <section
          className={`${
            fullscreenPreview
              ? 'hidden'
              : mobileTab === 'chat'
                ? chatPanelOpen
                  ? 'flex w-full lg:w-[376px] xl:w-[404px]'
                  : 'flex w-full lg:hidden'
                : chatPanelOpen
                  ? 'hidden lg:flex lg:w-[376px] xl:w-[404px]'
                  : 'hidden'
          } flex-col border-r border-[var(--bd)] bg-[var(--bg)] shrink-0 min-h-0`}
        >
          {/* Chat Thread */}
          <div
            ref={chatScrollRef}
            className="scroll-touch-smooth flex-1 overflow-y-auto px-5 py-6 space-y-6"
          >
            {activeProject?.messages.length === 0 && !isGenerating ? (
              <div className="py-4 space-y-6">
                <div className="space-y-2.5">
                  <h1 className="font-display font-normal text-[2rem] leading-[1.1] tracking-[-0.03em] text-[var(--tx)]">
                    {isTr ? 'Ne inşa edelim?' : 'What should we build?'}
                  </h1>
                  <p className="text-[13.5px] leading-relaxed text-[var(--mut)]">
                    {isTr
                      ? 'Web sitesi, uygulama, panel veya oyun tarif et — dosyaları yazıp anında canlı önizlesin.'
                      : 'Describe a site, web app, dashboard, or game — LongClaw Code writes the files and previews them live.'}
                  </p>
                </div>

                {/* Soft Monochrome Starter Cards on Mobile */}
                <div className="lg:hidden space-y-2">
                  {blueprints.slice(0, 4).map((bp) => (
                    <button
                      key={bp.id}
                      type="button"
                      onClick={() => void handleGenerate(bp.prompt)}
                      className="group w-full text-left p-3.5 rounded-2xl border border-[var(--bd)]/80 bg-[var(--surf)]/45 hover:bg-[var(--surf)] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-[var(--tx)] truncate">
                          {bp.title}
                        </p>
                        <p className="text-[11.5px] text-[var(--mut)] mt-0.5">{bp.category}</p>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--mut)] group-hover:text-[var(--tx)] shrink-0 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {activeProject?.messages.map((msg) => (
                  <div key={msg.id} className="space-y-2.5">
                    {msg.role === 'user' ? (
                      <div className="flex flex-col items-end gap-2">
                        {msg.images && msg.images.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {msg.images.map((img) => (
                              <img
                                key={img.id}
                                src={img.dataUrl}
                                alt={img.name}
                                className="w-16 h-16 object-cover rounded-xl border border-[var(--bd)]"
                              />
                            ))}
                          </div>
                        )}
                        <div className="bubble-3d-user max-w-[92%] px-4 py-2.5 rounded-[20px] text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                          {msg.content}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-xs text-[var(--mut)]">
                          <LongclawLogo className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                          <span className="font-semibold text-[var(--tx)]">LongClaw Code</span>
                          {msg.isPlan && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{isTr ? 'Mimari Plan' : 'Architecture Plan'}</span>
                            </>
                          )}
                        </div>

                        {/* Flat Click-to-Expand Thinking Trace */}
                        {msg.thoughts && (
                          <div className="text-xs">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedThoughts((prev) => ({
                                  ...prev,
                                  [msg.id]: !prev[msg.id],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 py-1 text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                            >
                              <ReasoningIcon className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                              <span className="font-medium tabular-nums">
                                {isTr
                                  ? msg.thinkingDurationSec
                                    ? `${msg.thinkingDurationSec} sn düşündü`
                                    : 'Düşünme süreci'
                                  : msg.thinkingDurationSec
                                    ? `Thought for ${msg.thinkingDurationSec}s`
                                    : 'Reasoning'}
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
                                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                                  className="overflow-hidden"
                                >
                                  <div className="mt-2 py-2.5 border-y border-[var(--bd)] text-[12.5px] text-[var(--mut)] whitespace-pre-line leading-relaxed max-h-60 overflow-y-auto">
                                    {msg.thoughts}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        )}

                        <div className="text-[13.5px] leading-relaxed text-[var(--tx)]/92 break-words space-y-2.5">
                          {renderMarkdown(msg.content, {
                            enablePreviewButtons: false,
                            lang,
                          })}
                        </div>

                        {msg.isPlan && !isGenerating && (
                          <div className="pt-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setStudioAction('build');
                                void handleGenerate(
                                  isTr
                                    ? 'Bu mimari planı eksiksiz dosyalar ve canlı etkileşimlerle inşa et.'
                                    : 'Build this architectural plan completely with all files and full interactivity.',
                                  'build'
                                );
                              }}
                              className="btn-3d-primary inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium cursor-pointer"
                            >
                              <Hammer className="w-3.5 h-3.5" />
                              <span>{isTr ? 'Bu planı inşa et' : 'Build this plan'}</span>
                            </button>
                          </div>
                        )}

                        {/* Monochrome Changed Files List */}
                        {msg.changedFiles && msg.changedFiles.length > 0 && (
                          <div className="border-t border-[var(--bd)] divide-y divide-[var(--bd)]/70">
                            {msg.changedFiles.map((filePath) => (
                              <button
                                key={filePath}
                                type="button"
                                onClick={() => {
                                  setSelectedFilePath(filePath);
                                  if (rightView === 'preview') setRightView('split');
                                  setMobileTab('code');
                                }}
                                className="w-full flex items-center justify-between gap-3 py-2.5 text-left text-xs hover:bg-[var(--surf)] px-2.5 -mx-2.5 rounded-xl transition-colors cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-2 min-w-0 font-mono text-[12px] text-[var(--tx)]">
                                  <FileCode2 className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                                  <span className="truncate">{filePath}</span>
                                </span>
                                <span className="text-[11px] text-[var(--mut)] shrink-0">
                                  {isTr ? 'Aç' : 'Open'}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {/* Live Streaming Thinking + Building Block (Pure Monochrome) */}
                {isGenerating && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs text-[var(--mut)]">
                      <LongclawLogo className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                      <span className="font-semibold text-[var(--tx)]">LongClaw Code</span>
                    </div>

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          liveUserToggledThoughtsRef.current = true;
                          setLiveThoughtsExpanded((v) => !v);
                        }}
                        className="inline-flex items-center gap-2 py-1 text-xs text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                      >
                        <ReasoningIcon className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                        <span
                          className={`font-medium tabular-nums ${
                            thinkingFinishedSec === null ? 'animate-shimmer text-[var(--tx)]' : ''
                          }`}
                        >
                          {thinkingFinishedSec !== null
                            ? isTr
                              ? `${thinkingFinishedSec} sn düşündü`
                              : `Thought for ${thinkingFinishedSec}s`
                            : activeRunAction === 'plan'
                              ? isTr
                                ? `Mimari planlanıyor · ${thinkingElapsedSec.toFixed(1)}s`
                                : `Planning architecture · ${thinkingElapsedSec.toFixed(1)}s`
                              : isTr
                                ? `Düşünüyor · ${thinkingElapsedSec.toFixed(1)}s`
                                : `Thinking · ${thinkingElapsedSec.toFixed(1)}s`}
                        </span>
                        {streamingThoughts &&
                          (liveThoughtsExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                          ))}
                      </button>

                      {thinkingFinishedSec === null && (
                        <div
                          className="w-28 h-[1.5px] bg-[var(--bd)] overflow-hidden relative rounded-full"
                          aria-hidden="true"
                        >
                          <motion.span
                            className="absolute inset-y-0 left-0 w-1/2 bg-[var(--tx)]"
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

                      {streamingThoughts && liveThoughtsExpanded && (
                        <div
                          ref={liveThoughtScrollRef}
                          className="py-2.5 border-y border-[var(--bd)] text-[12.5px] text-[var(--mut)] whitespace-pre-line leading-relaxed max-h-52 overflow-y-auto"
                        >
                          {streamingThoughts}
                        </div>
                      )}
                    </div>

                    {(thinkingFinishedSec !== null || streamingActiveFile || streamingSummary) && (
                      <div className="space-y-2 pt-0.5">
                        <div className="flex items-center gap-2 text-xs">
                          <Loader2 className="w-3.5 h-3.5 text-[var(--tx)] animate-spin shrink-0" />
                          <span className="font-medium text-[var(--tx)] animate-shimmer">
                            {streamingActiveFile
                              ? isTr
                                ? `Yazılıyor: ${streamingActiveFile}`
                                : `Writing ${streamingActiveFile}…`
                              : activeRunAction === 'plan'
                                ? isTr
                                  ? 'Plan hazırlanıyor…'
                                  : 'Writing plan…'
                                : isTr
                                  ? 'Dosyalar oluşturuluyor…'
                                  : 'Building files…'}
                          </span>
                          {streamingFileCount > 0 && (
                            <span className="text-[11px] text-[var(--mut)] tabular-nums ml-auto">
                              {streamingFileCount}{' '}
                              {isTr ? 'dosya' : streamingFileCount === 1 ? 'file' : 'files'}
                            </span>
                          )}
                        </div>
                        {streamingSummary && (
                          <div className="text-[13.5px] leading-relaxed text-[var(--tx)]/90 break-words space-y-2">
                            {renderMarkdown(streamingSummary, {
                              enablePreviewButtons: false,
                              isStreaming: true,
                              lang,
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Slim Pure Monochrome Studio Composer */}
          <div className="p-4 border-t border-[var(--bd)]/80 bg-[var(--bg)] shrink-0">
            <div className="composer-3d rounded-[22px] px-4 pt-3.5 pb-2.5 space-y-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageUpload}
                className="hidden"
              />

              {attachedImages.length > 0 && (
                <div className="flex flex-wrap gap-2 pb-2 border-b border-[var(--bd)]">
                  {attachedImages.map((img) => (
                    <div
                      key={img.id}
                      className="relative w-11 h-11 rounded-xl overflow-hidden border border-[var(--bd)]"
                    >
                      <img src={img.dataUrl} alt={img.name} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setAttachedImages((prev) => prev.filter((item) => item.id !== img.id))
                        }
                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {selectedElement && (
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--bd)] text-[11.5px]">
                  <span className="inline-flex items-center gap-1.5 min-w-0 text-[var(--tx)] font-mono">
                    <MousePointerClick className="w-3 h-3 shrink-0" />
                    <span className="truncate font-semibold">&lt;{selectedElement.label}&gt;</span>
                    {selectedElement.text && (
                      <span className="font-sans text-[var(--mut)] truncate">
                        “{selectedElement.text.slice(0, 32)}”
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="p-0.5 rounded-full text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                    title={isTr ? 'Seçimi kaldır' : 'Clear target element'}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              <textarea
                ref={textareaRef}
                rows={2}
                value={promptInput}
                onChange={(e) => {
                  setPromptInput(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 150)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleGenerate();
                  }
                }}
                placeholder={
                  selectedElement
                    ? isTr
                      ? `<${selectedElement.label}> öğesini nasıl değiştirelim?`
                      : `How should we change <${selectedElement.label}>?`
                    : studioAction === 'plan'
                      ? isTr
                        ? 'Kodlamadan önce mimari plan için fikrini tarif et…'
                        : 'Describe your idea to plan before building…'
                      : hasFiles
                        ? isTr
                          ? 'Değişiklik iste…'
                          : 'Ask for changes…'
                        : isTr
                          ? 'Bir web sitesi, uygulama veya oyun tarif et…'
                          : 'Describe a website, web app, dashboard, or game…'
                }
                className="w-full resize-none bg-transparent text-[13.5px] leading-relaxed text-[var(--tx)] placeholder:text-[var(--mut)] outline-none max-h-[150px]"
              />

              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                    title={isTr ? 'Görsel ekle' : 'Attach screenshot'}
                    aria-label={isTr ? 'Görsel ekle' : 'Attach image'}
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                  </button>

                  {/* Click-to-Open Mode & Depth Popover */}
                  <div ref={composerOptionsRef} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickActionsOpen(false);
                        setComposerOptionsOpen((v) => !v);
                      }}
                      className="h-8 px-3 inline-flex items-center gap-1.5 rounded-full text-[12px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {studioAction === 'plan' ? (isTr ? 'Planla' : 'Plan') : (isTr ? 'İnşa Et' : 'Build')}
                        {' · '}
                        {codeDepth === 'vision'
                          ? 'Vision'
                          : codeDepth === 'deep'
                            ? isTr
                              ? 'Derin'
                              : 'Deep'
                            : isTr
                              ? 'Hızlı'
                              : 'Fast'}
                      </span>
                      <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
                    </button>

                    <AnimatePresence>
                      {composerOptionsOpen && (
                        <motion.div
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, y: 3 }}
                          transition={{ duration: 0.14 }}
                          className="surface-3d-elevated absolute left-0 bottom-full mb-2 w-56 rounded-2xl p-2 z-50 divide-y divide-[var(--bd)]"
                        >
                          <div className="pb-2 space-y-0.5">
                            <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--mut)]">
                              {isTr ? 'Çalışma modu' : 'Mode'}
                            </div>
                            {(
                              [
                                { id: 'build' as const, label: isTr ? 'İnşa Et' : 'Build', Icon: Hammer },
                                { id: 'plan' as const, label: isTr ? 'Planla' : 'Plan', Icon: Lightbulb },
                              ]
                            ).map(({ id, label, Icon }) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setStudioAction(id)}
                                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-2.5">
                                  <Icon className="w-3.5 h-3.5 text-[var(--mut)]" />
                                  <span>{label}</span>
                                </span>
                                {studioAction === id && (
                                  <Check className="w-3.5 h-3.5 text-[var(--tx)]" />
                                )}
                              </button>
                            ))}
                          </div>

                          <div className="pt-2 space-y-0.5">
                            <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--mut)]">
                              {isTr ? 'Derinlik' : 'Depth'}
                            </div>
                            {(
                              [
                                ...(isUltraCodeModel(codeModel)
                                  ? [{ id: 'vision' as ChatDepth, label: 'Vision', Icon: VisionDepthIcon }]
                                  : []),
                                { id: 'deep' as ChatDepth, label: isTr ? 'Derin' : 'Deep', Icon: DeepDepthIcon },
                                { id: 'fast' as ChatDepth, label: isTr ? 'Hızlı' : 'Fast', Icon: FastDepthIcon },
                              ]
                            ).map(({ id, label, Icon }) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => {
                                  setCodeDepth(id);
                                  setComposerOptionsOpen(false);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-2.5">
                                  <Icon className="w-3.5 h-3.5 text-[var(--mut)]" />
                                  <span>{label}</span>
                                </span>
                                {codeDepth === id && (
                                  <Check className="w-3.5 h-3.5 text-[var(--tx)]" />
                                )}
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Click-to-Open Quick Iterate Actions (Only when project has files) */}
                  {hasFiles && !isGenerating && (
                    <div ref={quickActionsRef} className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setComposerOptionsOpen(false);
                          setQuickActionsOpen((v) => !v);
                        }}
                        className="h-8 px-3 inline-flex items-center gap-1.5 rounded-full text-[12px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer whitespace-nowrap"
                        title={isTr ? 'Hızlı iyileştirmeler' : 'Quick actions'}
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span className="hidden sm:inline">{isTr ? 'Öneriler' : 'Improve'}</span>
                      </button>

                      <AnimatePresence>
                        {quickActionsOpen && (
                          <motion.div
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 3 }}
                            transition={{ duration: 0.14 }}
                            className="surface-3d-elevated absolute left-0 bottom-full mb-2 w-56 rounded-2xl p-1.5 z-50 space-y-0.5"
                          >
                            {quickIteratePrompts.map((q) => (
                              <button
                                key={q.label}
                                type="button"
                                onClick={() => {
                                  setQuickActionsOpen(false);
                                  void handleGenerate(q.prompt, 'build');
                                }}
                                className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-left text-xs text-[var(--tx)] hover:bg-[var(--surf)] rounded-xl transition-colors cursor-pointer"
                              >
                                <span>{q.label}</span>
                                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                              </button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>

                {isGenerating ? (
                  <button
                    type="button"
                    onClick={handleStopGeneration}
                    className="btn-3d-primary w-8 h-8 inline-flex items-center justify-center rounded-full cursor-pointer shrink-0"
                    title={isTr ? 'Durdur' : 'Stop'}
                    aria-label={isTr ? 'Durdur' : 'Stop'}
                  >
                    <Square className="w-3 h-3 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!promptInput.trim() && attachedImages.length === 0}
                    onClick={() => void handleGenerate()}
                    className="btn-3d-primary w-8 h-8 inline-flex items-center justify-center rounded-full cursor-pointer shrink-0 disabled:opacity-30 disabled:cursor-not-allowed"
                    title={isTr ? 'Oluştur' : 'Build'}
                    aria-label={isTr ? 'Oluştur' : 'Build'}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT PANE: Live Preview + Multi-File Editor */}
        <section
          className={`${
            fullscreenPreview
              ? 'flex flex-1'
              : mobileTab === 'chat'
                ? 'hidden lg:flex lg:flex-1'
                : 'flex flex-1'
          } min-w-0 min-h-0 bg-[var(--bg)] overflow-hidden`}
        >
          {/* CODE EDITOR PANE */}
          {((rightView === 'code' || rightView === 'split') && !fullscreenPreview) ||
          mobileTab === 'code' ? (
            <div
              className={`${
                mobileTab === 'code'
                  ? 'flex w-full lg:w-auto'
                  : rightView === 'code'
                    ? 'hidden lg:flex lg:flex-1'
                    : rightView === 'split'
                      ? 'hidden lg:flex lg:w-[46%] lg:min-w-[340px] lg:border-r lg:border-[var(--bd)]'
                      : 'hidden'
              } min-h-0 flex-col bg-[var(--bg)]`}
            >
              {/* Flat Monochrome File Tab Strip */}
              <div className="h-11 px-4 border-b border-[var(--bd)]/80 bg-[var(--bg)] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-4 overflow-x-auto no-scrollbar min-w-0 flex-1 h-full">
                  {activeProject?.files.map((f) => {
                    const active = f.path === selectedFile?.path;
                    return (
                      <div
                        key={f.path}
                        className={`relative group inline-flex items-center gap-2 h-full px-0.5 text-xs font-mono transition-colors shrink-0 ${
                          active
                            ? 'text-[var(--tx)] font-semibold'
                            : 'text-[var(--mut)] hover:text-[var(--tx)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedFilePath(f.path)}
                          className="inline-flex items-center gap-1.5 cursor-pointer h-full"
                        >
                          <span>{f.path}</span>
                        </button>
                        {activeProject.files.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFile(f.path)}
                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded-full text-[var(--mut)] hover:text-[var(--tx)] transition-opacity cursor-pointer"
                            aria-label={`Delete ${f.path}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                        {active && (
                          <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[var(--tx)] rounded-full" />
                        )}
                      </div>
                    );
                  })}

                  {addingFile ? (
                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleAddFile();
                        }}
                        className="inline-flex items-center shrink-0"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={newFileName}
                          onChange={(e) => setNewFileName(e.target.value)}
                          onBlur={() => {
                            if (newFileName.trim()) handleAddFile();
                            else setAddingFile(false);
                          }}
                          placeholder="utils.js"
                          className="w-28 px-2.5 py-1 rounded-full bg-[var(--surf)] border border-[var(--bd)] text-xs font-mono text-[var(--tx)] outline-none"
                        />
                      </form>
                      {['style.css', 'app.js', 'data.json']
                        .filter((tpl) => !activeProject?.files.some((f) => f.path.toLowerCase() === tpl))
                        .slice(0, 2)
                        .map((tpl) => (
                          <button
                            key={tpl}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleAddFile(tpl);
                            }}
                            className="px-2 py-0.5 rounded-full border border-[var(--bd)] text-[10.5px] font-mono text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                          >
                            +{tpl}
                          </button>
                        ))}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingFile(true)}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                      title={isTr ? 'Yeni dosya ekle' : 'New file'}
                      aria-label={isTr ? 'Yeni dosya ekle' : 'New file'}
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {selectedFile && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditorFindOpen((open) => {
                          const next = !open;
                          if (next) window.setTimeout(() => editorFindInputRef.current?.focus(), 20);
                          return next;
                        });
                      }}
                      className={`w-7 h-7 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                        editorFindOpen
                          ? 'bg-[var(--tx)] text-[var(--bg)]'
                          : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                      }`}
                      title={isTr ? 'Dosyada ara (Ctrl+F)' : 'Find in file (Ctrl+F)'}
                      aria-label={isTr ? 'Dosyada ara' : 'Find in file'}
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyActiveFile()}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                      title={isTr ? 'Dosyayı kopyala' : 'Copy file'}
                    >
                      {copiedFile ? (
                        <Check className="w-3.5 h-3.5 text-[var(--tx)]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadActiveFile}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                      title={isTr ? 'Dosyayı indir' : 'Download file'}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Click-to-Open Inline Find Bar (Zero space when closed) */}
              {selectedFile && editorFindOpen && (
                <div className="h-10 px-4 border-b border-[var(--bd)] bg-[var(--bg)] flex items-center gap-3 shrink-0">
                  <Search className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                  <input
                    ref={editorFindInputRef}
                    type="text"
                    value={editorFindQuery}
                    onChange={(e) => {
                      setEditorFindQuery(e.target.value);
                      setEditorMatchIdx(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        jumpToEditorMatch(e.shiftKey ? editorMatchIdx - 1 : editorMatchIdx + 1);
                      } else if (e.key === 'Escape') {
                        setEditorFindOpen(false);
                      }
                    }}
                    placeholder={isTr ? 'Dosyada bul…' : 'Find in file…'}
                    className="flex-1 min-w-0 bg-transparent text-xs font-mono text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                  />
                  {editorFindQuery.trim() && (
                    <span className="text-[11px] font-mono tabular-nums text-[var(--mut)] shrink-0">
                      {editorFindMatches.length > 0
                        ? `${Math.min(editorMatchIdx + 1, editorFindMatches.length)}/${editorFindMatches.length}`
                        : '0/0'}
                    </span>
                  )}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={editorFindMatches.length === 0}
                      onClick={() => jumpToEditorMatch(editorMatchIdx - 1)}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] disabled:opacity-35 cursor-pointer"
                      aria-label={isTr ? 'Önceki eşleşme' : 'Previous match'}
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={editorFindMatches.length === 0}
                      onClick={() => jumpToEditorMatch(editorMatchIdx + 1)}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] disabled:opacity-35 cursor-pointer"
                      aria-label={isTr ? 'Sonraki eşleşme' : 'Next match'}
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorFindOpen(false)}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
                      aria-label={isTr ? 'Aramayı kapat' : 'Close find'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Editable Monospace Code Surface with Synced Line-Number Gutter + Studio Status Bar */}
              {selectedFile ? (
                <>
                  <div className="flex-1 min-h-0 flex overflow-hidden bg-[var(--bg)]">
                    <div
                      ref={codeGutterRef}
                      aria-hidden="true"
                      className="hidden sm:block w-11 py-5 pr-2.5 pl-2 border-r border-[var(--bd-subtle)] text-right font-mono text-[11.5px] leading-[1.7] text-[var(--mut)]/55 select-none overflow-hidden shrink-0 tabular-nums"
                    >
                      {Array.from({ length: Math.max(1, lineCount) }, (_, idx) => (
                        <div key={idx}>{idx + 1}</div>
                      ))}
                    </div>
                    <textarea
                      ref={codeTextareaRef}
                      value={selectedFile.content}
                      onChange={(e) => {
                        handleFileContentChange(e.target.value);
                        syncEditorCursor(e.currentTarget);
                      }}
                      onKeyDown={handleEditorKeyDown}
                      onKeyUp={(e) => syncEditorCursor(e.currentTarget)}
                      onClick={(e) => syncEditorCursor(e.currentTarget)}
                      onSelect={(e) => syncEditorCursor(e.currentTarget)}
                      onScroll={(e) => {
                        if (codeGutterRef.current) {
                          codeGutterRef.current.scrollTop = e.currentTarget.scrollTop;
                        }
                      }}
                      spellCheck={false}
                      autoCapitalize="off"
                      autoCorrect="off"
                      className="flex-1 w-full h-full resize-none bg-transparent py-5 px-4 font-mono text-[12.5px] leading-[1.7] text-[var(--tx)] outline-none overflow-auto whitespace-pre"
                    />
                  </div>
                  <div className="h-8 px-4 border-t border-[var(--bd)]/80 bg-[var(--bg)] flex items-center justify-between gap-3 text-[11px] font-mono text-[var(--mut)] shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0 truncate">
                      <span className="text-[var(--tx)] truncate">{selectedFile.path}</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{selectedFile.language}</span>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums shrink-0">
                      <span>Ln {cursorPos.line}, Col {cursorPos.col}</span>
                      <span>{lineCount} {isTr ? 'satır' : 'lines'}</span>
                      <span className="hidden sm:inline">{selectedFile.content.length.toLocaleString()} ch</span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2 text-[var(--mut)]">
                  <FolderOpen className="w-5 h-5 opacity-50" />
                  <p className="text-xs">
                    {isTr
                      ? 'Henüz dosya yok. Soldan bir fikir yaz veya bir şablon seç.'
                      : 'No files yet. Describe an idea on the left or pick a blueprint.'}
                  </p>
                </div>
              )}
            </div>
          ) : null}

          {/* LIVE PREVIEW PANE */}
          {((rightView === 'preview' || rightView === 'split' || fullscreenPreview) ||
            mobileTab === 'preview') && (
            <div
              className={`${
                fullscreenPreview
                  ? 'flex flex-1'
                  : mobileTab === 'preview'
                    ? 'flex flex-1'
                    : rightView === 'code'
                      ? 'hidden'
                      : 'hidden lg:flex lg:flex-1'
              } min-w-0 min-h-0 flex-col overflow-hidden bg-[var(--bg)]`}
            >
              {!hasFiles ? (
                /* Airy Monochrome Blueprint Launchpad */
                <div className="flex-1 overflow-y-auto px-6 py-10 sm:px-12 sm:py-14 flex items-center justify-center">
                  <div className="w-full max-w-2xl space-y-8">
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--mut)]">
                        {isTr ? 'LongClaw Code Stüdyo' : 'LongClaw Code Studio'}
                      </p>
                      <h2 className="font-display font-normal text-2xl sm:text-[2.15rem] leading-[1.1] tracking-[-0.03em] text-[var(--tx)]">
                        {isTr
                          ? 'Tek tıkla başla veya kendi fikrini yaz'
                          : 'Start from a blueprint or build anything'}
                      </h2>
                      <p className="text-[13.5px] text-[var(--mut)] leading-relaxed max-w-xl">
                        {isTr
                          ? 'Çoklu dosya düzenleyici, anlık canlı önizleme, sürüm geçmişi ve tek tıkla hata düzeltme.'
                          : 'Multi-file editing, live preview, responsive viewports, version snapshots, and instant error fixing.'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {blueprints.map((bp) => (
                        <button
                          key={bp.id}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => void handleGenerate(bp.prompt)}
                          className="group text-left p-5 rounded-2xl border border-[var(--bd)]/80 bg-[var(--surf)]/45 hover:bg-[var(--surf)] hover:border-[var(--tx)]/25 transition-all cursor-pointer disabled:opacity-45"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[var(--mut)]">
                              {bp.category}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[var(--mut)] group-hover:text-[var(--tx)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                          </div>
                          <h3 className="text-[14.5px] font-medium text-[var(--tx)] mt-2">
                            {bp.title}
                          </h3>
                          <p className="text-[12.5px] text-[var(--mut)] mt-1.5 leading-relaxed">
                            {bp.description}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Sharp Monochrome Preview Bar with Direct Viewport Switcher */}
                  <div className="h-11 px-3.5 sm:px-4 border-b border-[var(--bd)]/80 bg-[var(--bg)] flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewFiles(activeProject.files);
                          setRunCounter((n) => n + 1);
                        }}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                        title={isTr ? 'Önizlemeyi yeniden yükle' : 'Reload preview'}
                      >
                        <RotateCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                      </button>

                      <span className="inline-flex items-center gap-2 text-[12px] font-mono text-[var(--mut)] truncate">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            errorEntries.length > 0
                              ? 'bg-[var(--tx)] ring-2 ring-[var(--tx)]/25'
                              : isGenerating
                                ? 'bg-[var(--tx)]/60 animate-pulse'
                                : inspectMode
                                  ? 'bg-[var(--tx)] ring-2 ring-[var(--tx)]/20'
                                  : 'bg-[var(--tx)]/80'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {inspectMode && !selectedElement
                            ? isTr
                              ? 'Düzenlemek için bir öğeye tıkla · Esc'
                              : 'Click any element to edit · Esc'
                            : `longclaw.code/${slugifyTitle(activeProject?.title || 'app')}`}
                        </span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Direct 1-Click Viewport Switcher */}
                      <div className="hidden md:inline-flex items-center p-0.5 rounded-full bg-[var(--surf)] border border-[var(--bd)]/75 shrink-0">
                        {(
                          [
                            { id: 'desktop' as const, label: isTr ? 'Masaüstü' : 'Desktop', Icon: Monitor },
                            { id: 'tablet' as const, label: 'Tablet', Icon: Tablet },
                            { id: 'mobile' as const, label: isTr ? 'Mobil' : 'Mobile', Icon: Smartphone },
                          ]
                        ).map(({ id, label, Icon }) => {
                          const active = viewport === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setViewport(id)}
                              title={label}
                              aria-label={label}
                              className={`w-6.5 h-6.5 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[var(--tx)] text-[var(--bg)]'
                                  : 'text-[var(--mut)] hover:text-[var(--tx)]'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                            </button>
                          );
                        })}
                      </div>

                      {/* Minimal Inline Click-to-Edit Inspector Trigger */}
                      <button
                        type="button"
                        onClick={() => {
                          setInspectMode((prev) => {
                            const next = !prev;
                            if (!next) handleClearSelection();
                            return next;
                          });
                        }}
                        className={`h-7 px-3 inline-flex items-center gap-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          inspectMode
                            ? 'bg-[var(--tx)] text-[var(--bg)]'
                            : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                        }`}
                        title={
                          inspectMode
                            ? isTr
                              ? 'Seçim modunu kapat (Esc)'
                              : 'Exit click-to-edit mode (Esc)'
                            : isTr
                              ? 'Öğe seç ve düzenle'
                              : 'Click-to-edit inspector'
                        }
                      >
                        <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
                        <span className="hidden sm:inline">{isTr ? 'Seç' : 'Inspect'}</span>
                      </button>

                      {errorEntries.length > 0 && (
                        <button
                          type="button"
                          onClick={handleFixPreviewError}
                          disabled={isGenerating}
                          className="h-7 px-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--tx)] text-[var(--bg)] hover:opacity-85 text-xs font-medium transition-opacity cursor-pointer disabled:opacity-45"
                        >
                          <Wrench className="w-3 h-3" />
                          <span>{isTr ? 'Hatayı Düzelt' : 'Fix Error'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleExportHtml}
                        className="hidden sm:inline-flex w-7 h-7 items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                        title={isTr ? 'HTML olarak indir' : 'Export standalone HTML'}
                        aria-label={isTr ? 'HTML olarak indir' : 'Export standalone HTML'}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setFullscreenPreview((prev) => !prev)}
                        className="hidden lg:inline-flex w-7 h-7 items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                        title={
                          fullscreenPreview
                            ? isTr
                              ? 'Tam ekrandan çık'
                              : 'Exit fullscreen'
                            : isTr
                              ? 'Tam ekran önizleme'
                              : 'Fullscreen preview'
                        }
                      >
                        {fullscreenPreview ? (
                          <Minimize2 className="w-3.5 h-3.5" />
                        ) : (
                          <Maximize2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Click-to-Open Element Inspector Strip (Only mounted when an element is selected) */}
                  <AnimatePresence initial={false}>
                    {selectedElement && (
                      <motion.div
                        initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.16 }}
                        className="border-b border-[var(--bd)] bg-[var(--bg)] shrink-0 overflow-hidden"
                      >
                        <div className="px-4 py-2.5 space-y-2.5">
                          {/* Primary Inspector Row: Element Badge + Inline AI Edit + Minimal Triggers */}
                          <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-[11.5px] font-semibold text-[var(--tx)] bg-[var(--surf)] px-2 py-0.5 rounded-full truncate max-w-[170px]">
                                &lt;{selectedElement.label}&gt;
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-[var(--mut)] shrink-0">
                                {selectedElement.rect.width}×{selectedElement.rect.height}
                              </span>
                              {selectedElement.hasParent && (
                                <button
                                  type="button"
                                  onClick={() => postToPreview({ type: 'select-parent' })}
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                                  title={isTr ? 'Üst öğeyi seç' : 'Select parent element'}
                                  aria-label={isTr ? 'Üst öğeyi seç' : 'Select parent element'}
                                >
                                  <ArrowUpFromLine className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {/* Inline Quick-Edit AI Prompt */}
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                handleRunElementAiPrompt();
                              }}
                              className="flex-1 min-w-[180px] flex items-center gap-2 border-b border-[var(--bd)] focus-within:border-[var(--tx)] pb-0.5 transition-colors"
                            >
                              <input
                                ref={inspectorInputRef}
                                type="text"
                                value={elementPrompt}
                                onChange={(e) => setElementPrompt(e.target.value)}
                                disabled={isGenerating}
                                placeholder={
                                  isTr
                                    ? 'Bu öğeyi düzenle… (ör. daha büyük yap, rengi değiştir)'
                                    : 'Edit this element… (e.g. make larger, change layout)'
                                }
                                className="flex-1 min-w-0 bg-transparent text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none py-1"
                              />
                              <button
                                type="submit"
                                disabled={isGenerating || (!elementPrompt.trim() && !hasPendingElementTweaks)}
                                className="h-7 px-3 inline-flex items-center gap-1.5 rounded-full text-[11.5px] font-medium bg-[var(--tx)] text-[var(--bg)] hover:opacity-85 disabled:opacity-35 transition-opacity cursor-pointer shrink-0"
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>{isTr ? 'Uygula' : 'Apply'}</span>
                              </button>
                            </form>

                            {/* Minimal Inline Actions */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setStyleTweaksOpen((v) => !v)}
                                className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                                  styleTweaksOpen || hasPendingElementTweaks
                                    ? 'bg-[var(--surf)] text-[var(--tx)]'
                                    : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                                }`}
                                title={isTr ? 'Canlı stil ve metin düzenle' : 'Live text & style tweaks'}
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">{isTr ? 'Stil' : 'Style'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={handleJumpToElementCode}
                                className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-full text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                                title={isTr ? 'Kaynak koda git' : 'Jump to source code'}
                              >
                                <Code2 className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">{isTr ? 'Kod' : 'Code'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={handleClearSelection}
                                className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                                title={isTr ? 'Seçimi kapat' : 'Clear selection'}
                                aria-label={isTr ? 'Seçimi kapat' : 'Clear selection'}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Click-to-Open Live Text & Style Tweaks Row */}
                          {styleTweaksOpen && (
                            <div className="pt-2.5 border-t border-[var(--bd-subtle)] flex flex-wrap items-center gap-x-5 gap-y-2.5 text-[11.5px]">
                              {selectedElement.isLeafText && (
                                <label className="flex items-center gap-2 min-w-[180px] flex-1 max-w-xs">
                                  <span className="text-[var(--mut)] shrink-0">
                                    {isTr ? 'Metin' : 'Text'}
                                  </span>
                                  <input
                                    type="text"
                                    value={
                                      elementDraftPatch.text !== undefined
                                        ? elementDraftPatch.text
                                        : selectedElement.text
                                    }
                                    onChange={(e) => handleLiveElementTweak({ text: e.target.value })}
                                    className="flex-1 min-w-0 bg-transparent border-b border-[var(--bd)] focus:border-[var(--tx)] px-1 py-0.5 text-xs text-[var(--tx)] outline-none"
                                  />
                                </label>
                              )}

                              <label className="inline-flex items-center gap-2 cursor-pointer">
                                <span className="text-[var(--mut)]">{isTr ? 'Yazı' : 'Ink'}</span>
                                <input
                                  type="color"
                                  value={elementDraftPatch.color || selectedElement.computed.color || '#1C1B19'}
                                  onChange={(e) => handleLiveElementTweak({ color: e.target.value })}
                                  className="w-6 h-6 rounded border border-[var(--bd)] bg-transparent cursor-pointer p-0"
                                />
                              </label>

                              <label className="inline-flex items-center gap-2 cursor-pointer">
                                <span className="text-[var(--mut)]">{isTr ? 'Arka' : 'Bg'}</span>
                                <input
                                  type="color"
                                  value={
                                    elementDraftPatch.backgroundColor ||
                                    selectedElement.computed.backgroundColor ||
                                    '#ffffff'
                                  }
                                  onChange={(e) =>
                                    handleLiveElementTweak({ backgroundColor: e.target.value })
                                  }
                                  className="w-6 h-6 rounded border border-[var(--bd)] bg-transparent cursor-pointer p-0"
                                />
                              </label>

                              <div className="inline-flex items-center gap-1.5">
                                <span className="text-[var(--mut)] mr-0.5">
                                  {isTr ? 'Boyut' : 'Size'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleLiveElementTweak({
                                      fontSize: Math.max(
                                        10,
                                        (elementDraftPatch.fontSize ?? selectedElement.computed.fontSize) - 2
                                      ),
                                    })
                                  }
                                  className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer font-mono"
                                >
                                  -
                                </button>
                                <span className="font-mono tabular-nums text-[var(--tx)] w-9 text-center">
                                  {elementDraftPatch.fontSize ?? selectedElement.computed.fontSize}px
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleLiveElementTweak({
                                      fontSize: Math.min(
                                        96,
                                        (elementDraftPatch.fontSize ?? selectedElement.computed.fontSize) + 2
                                      ),
                                    })
                                  }
                                  className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer font-mono"
                                >
                                  +
                                </button>
                              </div>

                              <div className="inline-flex items-center gap-1.5">
                                <span className="text-[var(--mut)] mr-0.5">
                                  {isTr ? 'Köşe' : 'Radius'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleLiveElementTweak({
                                      borderRadius: Math.max(
                                        0,
                                        (elementDraftPatch.borderRadius ??
                                          selectedElement.computed.borderRadius) - 4
                                      ),
                                    })
                                  }
                                  className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer font-mono"
                                >
                                  -
                                </button>
                                <span className="font-mono tabular-nums text-[var(--tx)] w-8 text-center">
                                  {elementDraftPatch.borderRadius ?? selectedElement.computed.borderRadius}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleLiveElementTweak({
                                      borderRadius: Math.min(
                                        48,
                                        (elementDraftPatch.borderRadius ??
                                          selectedElement.computed.borderRadius) + 4
                                      ),
                                    })
                                  }
                                  className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-[var(--surf)] text-[var(--tx)] cursor-pointer font-mono"
                                >
                                  +
                                </button>
                              </div>

                              {hasPendingElementTweaks && (
                                <button
                                  type="button"
                                  disabled={isGenerating}
                                  onClick={handleSaveElementTweaks}
                                  className="btn-3d-primary ml-auto h-7 px-3.5 inline-flex items-center gap-1.5 rounded-full text-[11.5px] font-medium cursor-pointer disabled:opacity-45"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{isTr ? 'Koda kaydet' : 'Save to code'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Full-Bleed Sandboxed Preview Canvas */}
                  <div
                    className={`flex-1 min-h-0 flex items-center justify-center overflow-auto relative ${
                      viewport === 'desktop' ? 'p-0 bg-[var(--bg)]' : 'p-5 bg-[var(--surf)]/65'
                    }`}
                  >
                    <div
                      className={`h-full transition-all duration-200 bg-white overflow-hidden ${
                        viewport === 'mobile'
                          ? 'w-[390px] max-w-full rounded-[24px] border border-[var(--bd)] shadow-sm'
                          : viewport === 'tablet'
                            ? 'w-[768px] max-w-full rounded-[24px] border border-[var(--bd)] shadow-sm'
                            : 'w-full border-0'
                      }`}
                    >
                      <iframe
                        ref={iframeRef}
                        key={runId}
                        title={activeProject?.title || 'LongClaw Code Preview'}
                        srcDoc={previewBundle.srcDoc}
                        sandbox="allow-scripts allow-forms allow-modals"
                        referrerPolicy="no-referrer"
                        className="w-full h-full border-0 bg-white"
                      />
                    </div>

                    {/* Minimal Monochrome Generating Status */}
                    {isGenerating && (
                      <div className="surface-3d-elevated absolute bottom-5 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full flex items-center gap-2 text-xs font-medium text-[var(--tx)] pointer-events-none">
                        <Loader2 className="w-3.5 h-3.5 text-[var(--tx)] animate-spin" />
                        <span>
                          {streamingActiveFile
                            ? isTr
                              ? `${streamingActiveFile} güncelleniyor…`
                              : `Updating ${streamingActiveFile}…`
                            : isTr
                              ? 'Yeni sürüm hazırlanıyor…'
                              : 'Building update…'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Collapsed-by-Default Interactive Live Console Drawer */}
                  <div className="border-t border-[var(--bd)]/80 bg-[var(--bg)] shrink-0">
                    <div className="flex items-center justify-between gap-3 px-4 py-2 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => setConsoleOpen((o) => !o)}
                          className="h-7 px-2.5 -ml-2 inline-flex items-center gap-2 rounded-full font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                        >
                          <Terminal className="w-3.5 h-3.5" />
                          <span>{isTr ? 'Konsol' : 'Console'}</span>
                          {consoleLogs.length > 0 && (
                            <span
                              className={`tabular-nums text-[11px] ${
                                errorEntries.length > 0
                                  ? 'text-[var(--tx)] font-semibold'
                                  : 'text-[var(--mut)]'
                              }`}
                            >
                              · {consoleLogs.length}
                              {errorEntries.length > 0
                                ? ` (${errorEntries.length} ${isTr ? 'hata' : errorEntries.length === 1 ? 'error' : 'errors'})`
                                : ''}
                            </span>
                          )}
                          {consoleOpen ? (
                            <ChevronDown className="w-3 h-3 opacity-60" />
                          ) : (
                            <ChevronUp className="w-3 h-3 opacity-60" />
                          )}
                        </button>

                        {/* Flat Filter Tabs (Only visible when Console is open) */}
                        {consoleOpen && (
                          <div className="flex items-center gap-1.5 text-[11.5px] border-l border-[var(--bd)] pl-3">
                            {(
                              [
                                { id: 'all' as const, label: isTr ? 'Tümü' : 'All', count: consoleLogs.length },
                                {
                                  id: 'log' as const,
                                  label: isTr ? 'Log' : 'Logs',
                                  count: consoleLogs.length - warnEntries.length - errorEntries.length,
                                },
                                { id: 'warn' as const, label: isTr ? 'Uyarı' : 'Warn', count: warnEntries.length },
                                { id: 'error' as const, label: isTr ? 'Hata' : 'Errors', count: errorEntries.length },
                              ]
                            ).map(({ id, label, count }) => {
                              const active = consoleFilter === id;
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => setConsoleFilter(id)}
                                  className={`h-7 px-2 inline-flex items-center gap-1.5 rounded-md transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[var(--surf)] text-[var(--tx)] font-semibold'
                                      : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]/60'
                                  }`}
                                >
                                  <span>{label}</span>
                                  {count > 0 && (
                                    <span className="tabular-nums opacity-70">{count}</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {consoleOpen && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {errorEntries.length > 0 && (
                            <button
                              type="button"
                              onClick={handleFixPreviewError}
                              disabled={isGenerating}
                              className="h-7 px-3 inline-flex items-center gap-1.5 rounded-full text-[11.5px] font-medium bg-[var(--tx)] text-[var(--bg)] hover:opacity-85 transition-opacity cursor-pointer disabled:opacity-40"
                            >
                              <Wrench className="w-3 h-3" />
                              <span className="hidden sm:inline">{isTr ? 'Tümünü Düzelt' : 'Fix all'}</span>
                            </button>
                          )}
                          {filteredConsoleLogs.length > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleCopyConsole()}
                              className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                              title={isTr ? 'Konsolu kopyala' : 'Copy console output'}
                            >
                              {copiedConsole ? (
                                <Check className="w-3.5 h-3.5 text-[var(--tx)]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          {consoleLogs.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setConsoleLogs([])}
                              className="h-7 px-2.5 inline-flex items-center rounded-full text-[11.5px] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                            >
                              {isTr ? 'Temizle' : 'Clear'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {consoleOpen && (
                      <div className="border-t border-[var(--bd)] bg-[var(--bg)]">
                        <div
                          ref={consoleScrollRef}
                          className="max-h-40 overflow-y-auto px-3 sm:px-4 py-2 font-mono text-[11.5px] divide-y divide-[var(--bd-subtle)]"
                        >
                          {filteredConsoleLogs.length === 0 ? (
                            <p className="text-[var(--mut)] font-sans text-[11px] py-1">
                              {consoleLogs.length === 0
                                ? isTr
                                  ? 'Henüz çıktı yok. Aşağıdan canlı JS çalıştırabilirsin.'
                                  : 'No output yet. Run live JS expressions below.'
                                : isTr
                                  ? 'Bu filtrede kayıt yok.'
                                  : 'No entries match this filter.'}
                            </p>
                          ) : (
                            filteredConsoleLogs.map((entry) => (
                              <div
                                key={entry.id}
                                className={`group py-1.5 flex items-start justify-between gap-2 whitespace-pre-wrap break-words ${
                                  entry.level === 'error'
                                    ? 'text-[var(--tx)] font-semibold'
                                    : entry.level === 'warn'
                                      ? 'text-[var(--tx)]/80'
                                      : entry.level === 'command'
                                        ? 'text-[var(--tx)]'
                                        : entry.level === 'result'
                                          ? 'text-[var(--tx)]/90'
                                          : 'text-[var(--mut)]'
                                }`}
                              >
                                <div className="flex items-start gap-2 min-w-0 flex-1">
                                  {entry.level === 'error' ? (
                                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--tx)]" />
                                  ) : entry.level === 'command' ? (
                                    <ChevronRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--tx)]" />
                                  ) : entry.level === 'result' ? (
                                    <span className="shrink-0 opacity-65 select-none">←</span>
                                  ) : null}
                                  <span className="min-w-0 break-words">
                                    {entry.level === 'error'
                                      ? `[ERR] ${entry.text}`
                                      : entry.level === 'warn'
                                        ? `[WARN] ${entry.text}`
                                        : entry.text}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {entry.level === 'error' && (
                                    <button
                                      type="button"
                                      disabled={isGenerating}
                                      onClick={() => handleFixSingleError(entry.text)}
                                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1 text-[10.5px] font-sans font-medium text-[var(--tx)] hover:underline transition-opacity cursor-pointer disabled:opacity-40"
                                    >
                                      <Wrench className="w-2.5 h-2.5" />
                                      <span>{isTr ? 'Düzelt' : 'Fix'}</span>
                                    </button>
                                  )}
                                  <span className="text-[10px] text-[var(--mut)]/60 tabular-nums select-none">
                                    {new Date(entry.timestamp).toLocaleTimeString(
                                      isTr ? 'tr-TR' : 'en-US',
                                      { hour: '2-digit', minute: '2-digit', second: '2-digit' }
                                    )}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>

                        {/* Interactive JS REPL Input */}
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleRunConsoleCommand();
                          }}
                          className="flex items-center gap-2 px-3 sm:px-4 py-1.5 border-t border-[var(--bd-subtle)] bg-[var(--bg)]"
                        >
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                          <input
                            type="text"
                            value={consoleCmd}
                            onChange={(e) => setConsoleCmd(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'ArrowUp' && consoleHistory.length > 0) {
                                e.preventDefault();
                                const nextIdx = Math.min(consoleHistoryIdx + 1, consoleHistory.length - 1);
                                setConsoleHistoryIdx(nextIdx);
                                setConsoleCmd(consoleHistory[nextIdx]);
                              } else if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                if (consoleHistoryIdx <= 0) {
                                  setConsoleHistoryIdx(-1);
                                  setConsoleCmd('');
                                } else {
                                  const nextIdx = consoleHistoryIdx - 1;
                                  setConsoleHistoryIdx(nextIdx);
                                  setConsoleCmd(consoleHistory[nextIdx]);
                                }
                              }
                            }}
                            placeholder={
                              isTr
                                ? 'Önizlemede JS çalıştır… (ör. document.title)'
                                : 'Run JS in preview… (e.g. document.title)'
                            }
                            spellCheck={false}
                            autoCapitalize="off"
                            autoCorrect="off"
                            className="flex-1 min-w-0 bg-transparent font-mono text-[11.5px] text-[var(--tx)] placeholder:text-[var(--mut)]/75 outline-none"
                          />
                        </form>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
