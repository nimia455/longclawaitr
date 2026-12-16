import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FilePlus2,
  FolderOpen,
  History,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Monitor,
  Moon,
  Paperclip,
  Plus,
  RotateCw,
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
import {
  ChatDepth,
  ChatModelId,
  clampModelForGuest,
  isUltraCodeModel,
} from '../lib/models';
import {
  buildStandaloneExportHtml,
  buildStudioPreviewDocument,
  CodeStudioFile,
  CodeStudioMessage,
  CodeStudioProject,
  createNewStudioProject,
  downloadStudioFile,
  getCodeStudioBlueprints,
  inferLanguageFromPath,
  loadStudioProjects,
  mergeProjectFiles,
  parseStudioResponse,
  saveStudioProjects,
  serializeProjectContextForPrompt,
} from '../lib/codeStudio';
import { LongclawLogo, VisionDepthIcon, DeepDepthIcon, FastDepthIcon } from './Icons';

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
  level: 'log' | 'info' | 'warn' | 'error';
  text: string;
}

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
  const [rightView, setRightView] = useState<StudioRightView>('preview');
  const [mobileTab, setMobileTab] = useState<MobileStudioTab>('chat');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [selectedFilePath, setSelectedFilePath] = useState<string>('');
  const [projectsMenuOpen, setProjectsMenuOpen] = useState(false);
  const [historyMenuOpen, setHistoryMenuOpen] = useState(false);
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
  const [promptInput, setPromptInput] = useState('');
  const [attachedImages, setAttachedImages] = useState<
    Array<{ id: string; name: string; dataUrl: string; mimeType: string }>
  >([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingSummary, setStreamingSummary] = useState('');
  const [streamingActiveFile, setStreamingActiveFile] = useState<string | null>(null);
  const [streamingFileCount, setStreamingFileCount] = useState(0);
  const [streamingThoughts, setStreamingThoughts] = useState('');

  // Preview & Console state
  const [previewFiles, setPreviewFiles] = useState<CodeStudioFile[]>(() => activeProject?.files || []);
  const [runCounter, setRunCounter] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(false);

  // Refs
  const abortRef = useRef<AbortController | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const projectsMenuRef = useRef<HTMLDivElement | null>(null);
  const historyMenuRef = useRef<HTMLDivElement | null>(null);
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
      if (projectsMenuOpen && projectsMenuRef.current && !projectsMenuRef.current.contains(e.target as Node)) {
        setProjectsMenuOpen(false);
      }
      if (historyMenuOpen && historyMenuRef.current && !historyMenuRef.current.contains(e.target as Node)) {
        setHistoryMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullscreenPreview) setFullscreenPreview(false);
        else if (projectsMenuOpen) setProjectsMenuOpen(false);
        else if (historyMenuOpen) setHistoryMenuOpen(false);
        else if (addingFile) setAddingFile(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [projectsMenuOpen, historyMenuOpen, fullscreenPreview, addingFile]);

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
  }, [activeProject?.messages?.length, streamingSummary, streamingActiveFile]);

  const filesHash = useMemo(() => hashFiles(previewFiles), [previewFiles]);
  const runId = useMemo(
    () => `lc-studio-${activeProject?.id || 'p'}-${runCounter}-${filesHash}`,
    [activeProject?.id, runCounter, filesHash]
  );

  const previewBundle = useMemo(
    () => buildStudioPreviewDocument(previewFiles, runId, theme),
    [previewFiles, runId, theme]
  );

  // Listen to sandboxed preview console & runtime errors
  useEffect(() => {
    setConsoleLogs([]);
  }, [runId]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!iframeRef.current?.contentWindow || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = event.data;
      if (!data || data.source !== 'longclaw-preview' || data.runId !== runId) return;
      if (data.type === 'ready') return;

      const level: ConsoleEntry['level'] =
        data.level === 'warn' || data.level === 'error' || data.level === 'info'
          ? data.level
          : 'log';

      setConsoleLogs((prev) => [
        ...prev.slice(-99),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          level,
          text: String(data.text || ''),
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
  const handleGenerate = async (overridePrompt?: string) => {
    const rawPrompt = (overridePrompt !== undefined ? overridePrompt : promptInput).trim();
    if ((!rawPrompt && attachedImages.length === 0) || isGenerating || !activeProject) return;

    const projectId = activeProject.id;
    const promptImages = overridePrompt !== undefined ? [] : [...attachedImages];

    if (overridePrompt === undefined) {
      setPromptInput('');
      setAttachedImages([]);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }

    const userMsg: CodeStudioMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: rawPrompt || (isTr ? 'Bu görsele göre arayüzü oluştur.' : 'Build the UI shown in this image.'),
      createdAt: Date.now(),
      images: promptImages.length > 0 ? promptImages : undefined,
    };

    const isDefaultTitle =
      activeProject.title === 'Untitled Project' || activeProject.title === 'Yeni Proje';
    const nextTitle =
      isDefaultTitle && activeProject.messages.length === 0 && rawPrompt
        ? deriveProjectTitle(rawPrompt, lang)
        : activeProject.title;

    updateProject(projectId, (p) => ({
      ...p,
      title: nextTitle,
      updatedAt: Date.now(),
      messages: [...p.messages, userMsg],
    }));

    setIsGenerating(true);
    setStreamingSummary('');
    setStreamingActiveFile(null);
    setStreamingFileCount(0);
    setStreamingThoughts('');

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
        ? `${projectContextBlock}\n\nUSER REQUEST:\n${userMsg.content}`
        : userMsg.content;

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

      const applyLiveParse = (force = false) => {
        const now = Date.now();
        if (!force && now - lastLiveParseAt < 120) return;
        lastLiveParseAt = now;
        const parsed = parseStudioResponse(accumulatedText);
        setStreamingSummary(parsed.summaryText);
        setStreamingActiveFile(parsed.activeStreamingFile);
        setStreamingFileCount(parsed.files.length);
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
            accumulatedText += evt.x;
            applyLiveParse(false);
          } else if (evt.t === 'th' && typeof evt.x === 'string') {
            accumulatedThought += evt.x;
            setStreamingThoughts(accumulatedThought);
          } else if (evt.t === 'err' && evt.x) {
            streamErrMsg = String(evt.x);
          } else if (evt.type === 'text' && typeof evt.content === 'string') {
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

      const finalParsed = parseStudioResponse(accumulatedText);
      const changedPaths = finalParsed.files.map((f) => f.path);

      let finalMergedFiles: CodeStudioFile[] = [];
      updateProject(projectId, (p) => {
        finalMergedFiles = mergeProjectFiles(p.files, finalParsed.files);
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
        };

        return {
          ...p,
          updatedAt: Date.now(),
          files: finalMergedFiles,
          snapshots: nextSnapshots,
          messages: [...p.messages, assistantMsg],
        };
      });

      if (finalMergedFiles.length > 0) {
        setPreviewFiles(finalMergedFiles);
        setRunCounter((n) => n + 1);
        setConsoleOpen(false);
        if (changedPaths.length > 0) {
          setSelectedFilePath(changedPaths[0]);
        }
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
      setIsGenerating(false);
      setStreamingSummary('');
      setStreamingActiveFile(null);
      setStreamingFileCount(0);
      setStreamingThoughts('');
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

  const handleAddFile = () => {
    const clean = newFileName.trim().replace(/^\/+/, '').replace(/\.\.\//g, '');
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
    setHistoryMenuOpen(false);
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
    void handleGenerate(fixPrompt);
  };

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

      {/* Studio Top Bar */}
      <header className="relative z-30 h-[54px] px-3 sm:px-4 border-b border-[var(--bd)] bg-[var(--bg)] flex items-center justify-between gap-2 shrink-0">
        {/* Left: Back + LongClaw Code Brand + Project Switcher */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackToChat}
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
            title={isTr ? 'Longclaw Sohbete Dön' : 'Back to Longclaw Chat'}
            aria-label={isTr ? 'Longclaw Sohbete Dön' : 'Back to Longclaw Chat'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 shrink-0 select-none">
            <LongclawLogo className="w-[20px] h-[20px] text-[var(--tx)]" />
            <span className="font-space font-semibold text-[14.5px] tracking-[-0.02em] text-[var(--tx)]">
              LongClaw <span className="text-[var(--editorial-accent)]">Code</span>
            </span>
          </div>

          <span className="hidden sm:inline text-[var(--bd)] shrink-0">/</span>

          {/* Project Switcher Dropdown */}
          <div ref={projectsMenuRef} className="relative min-w-0">
            <button
              type="button"
              onClick={() => setProjectsMenuOpen((prev) => !prev)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[13px] font-medium text-[var(--tx)]/90 hover:bg-[var(--surf)] transition-colors cursor-pointer max-w-[160px] sm:max-w-[230px]"
            >
              <span className="truncate">{activeProject?.title}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
            </button>

            <AnimatePresence>
              {projectsMenuOpen && (
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: 3, scale: 0.98 }}
                  transition={{ duration: 0.14 }}
                  className="surface-3d-elevated absolute left-0 top-full mt-1.5 w-72 rounded-2xl p-2 z-50 space-y-1.5"
                >
                  <button
                    type="button"
                    onClick={handleCreateNewProject}
                    className="btn-3d-primary w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isTr ? 'Yeni Kod Projesi' : 'New Coding Project'}</span>
                  </button>

                  <div className="max-h-64 overflow-y-auto divide-y divide-[var(--bd)]/50 pt-1">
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
                          className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                            isCurrent
                              ? 'bg-[var(--surf)] text-[var(--tx)] font-semibold'
                              : 'text-[var(--tx)]/85 hover:bg-[var(--surf)]/65'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs truncate">{p.title}</p>
                            <p className="text-[11px] text-[var(--mut)] tabular-nums">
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
                              className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-[var(--mut)] hover:text-red-500 hover:bg-[var(--card)] transition-all cursor-pointer"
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

        {/* Center: View Switcher (Desktop: Preview / Split / Code; Mobile: Chat / Preview / Code) */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <div className="segmented-track-3d h-8 flex items-center gap-0.5 p-0.5 rounded-xl text-xs">
            {(
              [
                { id: 'preview' as const, label: isTr ? 'Önizleme' : 'Preview', Icon: Eye },
                { id: 'split' as const, label: isTr ? 'Bölünmüş' : 'Split', Icon: Columns2 },
                { id: 'code' as const, label: isTr ? 'Kod' : 'Code', Icon: Code2 },
              ]
            ).map(({ id, label, Icon }) => {
              const active = rightView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRightView(id)}
                  className={`h-full flex items-center gap-1.5 px-2.5 rounded-[9px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'segmented-thumb-3d text-[var(--tx)] font-semibold'
                      : 'text-[var(--mut)] hover:text-[var(--tx)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {rightView !== 'code' && hasFiles && (
            <div className="segmented-track-3d h-8 flex items-center gap-0.5 p-0.5 rounded-xl">
              {(
                [
                  { id: 'desktop' as const, title: isTr ? 'Masaüstü' : 'Desktop', Icon: Monitor },
                  { id: 'tablet' as const, title: 'Tablet (768px)', Icon: Tablet },
                  { id: 'mobile' as const, title: isTr ? 'Mobil (390px)' : 'Mobile (390px)', Icon: Smartphone },
                ]
              ).map(({ id, title, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewport(id)}
                  title={title}
                  aria-label={title}
                  className={`h-full w-7 flex items-center justify-center rounded-[9px] transition-colors cursor-pointer ${
                    viewport === id
                      ? 'segmented-thumb-3d text-[var(--tx)]'
                      : 'text-[var(--mut)] hover:text-[var(--tx)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Mobile Tab Switcher */}
        <div className="flex lg:hidden segmented-track-3d h-8 items-center gap-0.5 p-0.5 rounded-xl text-xs shrink-0">
          {(
            [
              { id: 'chat' as const, label: isTr ? 'Sohbet' : 'Chat', Icon: MessageSquare },
              { id: 'preview' as const, label: isTr ? 'Önizleme' : 'Preview', Icon: Eye },
              { id: 'code' as const, label: isTr ? 'Kod' : 'Code', Icon: Code2 },
            ]
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setMobileTab(id)}
              className={`h-full flex items-center gap-1 px-2 rounded-[9px] font-medium transition-colors cursor-pointer ${
                mobileTab === id
                  ? 'segmented-thumb-3d text-[var(--tx)] font-semibold'
                  : 'text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Right: Version History + Export HTML + Theme Toggle */}
        <div className="flex items-center gap-1 shrink-0">
          {activeProject && activeProject.snapshots.length > 0 && (
            <div ref={historyMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setHistoryMenuOpen((prev) => !prev)}
                className="h-8 px-2 inline-flex items-center gap-1.5 rounded-xl text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                title={isTr ? 'Sürüm Geçmişi' : 'Version History'}
              >
                <History className="w-3.5 h-3.5" />
                <span className="hidden sm:inline tabular-nums">
                  v{activeProject.snapshots.length}
                </span>
              </button>

              <AnimatePresence>
                {historyMenuOpen && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: 3, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="surface-3d-elevated absolute right-0 top-full mt-1.5 w-64 rounded-2xl p-2 z-50"
                  >
                    <div className="px-2 py-1 text-[11px] font-medium text-[var(--mut)]">
                      {isTr ? 'Sürüm Geçmişi' : 'Version Snapshots'}
                    </div>
                    <div className="max-h-60 overflow-y-auto divide-y divide-[var(--bd)]/55">
                      {[...activeProject.snapshots].reverse().map((snap) => (
                        <button
                          key={snap.id}
                          type="button"
                          onClick={() => handleRestoreSnapshot(snap.id)}
                          className="w-full text-left px-2 py-2 rounded-lg hover:bg-[var(--surf)] transition-colors cursor-pointer"
                        >
                          <p className="text-xs font-medium text-[var(--tx)] truncate">
                            {snap.label}
                          </p>
                          <p className="text-[11px] text-[var(--mut)] tabular-nums">
                            {new Date(snap.createdAt).toLocaleTimeString(isTr ? 'tr-TR' : 'en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            · {snap.files.length} {isTr ? 'dosya' : 'files'}
                          </p>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {hasFiles && (
            <button
              type="button"
              onClick={handleExportHtml}
              className="btn-3d-soft h-8 px-2.5 inline-flex items-center gap-1.5 rounded-xl text-xs font-medium text-[var(--tx)] cursor-pointer"
              title={isTr ? 'Tek dosya HTML olarak indir' : 'Download standalone HTML'}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{isTr ? 'İndir' : 'Export'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
            title={theme === 'dark' ? (isTr ? 'Açık tema' : 'Light theme') : (isTr ? 'Koyu tema' : 'Dark theme')}
            aria-label={theme === 'dark' ? (isTr ? 'Açık tema' : 'Light theme') : (isTr ? 'Koyu tema' : 'Dark theme')}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Studio Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT PANE: AI Coding Architect Chat */}
        <section
          className={`${
            fullscreenPreview
              ? 'hidden'
              : mobileTab === 'chat'
                ? 'flex w-full lg:w-[390px] xl:w-[420px]'
                : 'hidden lg:flex lg:w-[390px] xl:w-[420px]'
          } flex-col border-r border-[var(--bd)] bg-[var(--bg)] shrink-0 min-h-0`}
        >
          {/* Chat Thread */}
          <div
            ref={chatScrollRef}
            className="scroll-touch-smooth flex-1 overflow-y-auto px-4 py-4 space-y-5"
          >
            {activeProject?.messages.length === 0 && !isGenerating ? (
              <div className="py-6 space-y-5">
                <div className="space-y-2">
                  <h1 className="font-display text-[1.85rem] leading-[1.12] tracking-[-0.028em] text-[var(--tx)]">
                    {isTr ? 'Ne inşa edelim?' : 'What should we build?'}
                  </h1>
                  <p className="text-[13px] leading-relaxed text-[var(--mut)]">
                    {isTr
                      ? 'Web sitesi, etkileşimli uygulama, analitik paneli, oyun veya özel bileşen tarif et — LongClaw Code dosyaları yazıp anında canlı önizlesin.'
                      : 'Describe a website, web app, dashboard, arcade game, or component — LongClaw Code writes the full multi-file code and previews it live.'}
                  </p>
                </div>

                {/* Compact Starter List on Mobile (Desktop also shows rich grid in right canvas) */}
                <div className="space-y-2 lg:hidden">
                  <div className="text-[11px] font-medium text-[var(--mut)]">
                    {isTr ? 'Hızlı şablonlar' : 'Quick blueprints'}
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {blueprints.slice(0, 4).map((bp) => (
                      <button
                        key={bp.id}
                        type="button"
                        onClick={() => void handleGenerate(bp.prompt)}
                        className="group text-left rounded-xl bg-[var(--card)] border border-[var(--bd)] hover:border-[var(--tx)]/25 px-3.5 py-2.5 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[var(--mut)] group-hover:text-[var(--editorial-accent)]">
                            {bp.category}
                          </span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[var(--mut)]/60 group-hover:text-[var(--tx)]" />
                        </div>
                        <p className="text-[13px] font-medium text-[var(--tx)] mt-0.5">{bp.title}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {activeProject?.messages.map((msg) => (
                  <div key={msg.id} className="space-y-2">
                    {msg.role === 'user' ? (
                      <div className="flex flex-col items-end gap-1.5">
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
                        <div className="bubble-3d-user max-w-[92%] px-3.5 py-2.5 rounded-[18px] rounded-br-[6px] text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                          {msg.content}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 text-xs text-[var(--mut)]">
                          <LongclawLogo className="w-4 h-4 text-[var(--tx)] shrink-0" />
                          <span className="font-semibold text-[var(--tx)]">LongClaw Code</span>
                        </div>
                        <p className="text-[13.5px] leading-relaxed text-[var(--tx)]/92 whitespace-pre-wrap break-words">
                          {msg.content}
                        </p>
                        {msg.changedFiles && msg.changedFiles.length > 0 && (
                          <div className="rounded-xl border border-[var(--bd)]/80 bg-[var(--surf)]/55 divide-y divide-[var(--bd)]/60 overflow-hidden">
                            {msg.changedFiles.map((filePath) => (
                              <button
                                key={filePath}
                                type="button"
                                onClick={() => {
                                  setSelectedFilePath(filePath);
                                  if (rightView === 'preview') setRightView('split');
                                  setMobileTab('code');
                                }}
                                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[var(--card)] transition-colors cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-2 min-w-0 font-mono text-[12px] text-[var(--tx)]">
                                  <FileCode2 className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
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

                {/* Live Streaming Progress Card */}
                {isGenerating && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs">
                      <Loader2 className="w-3.5 h-3.5 text-[var(--editorial-accent)] animate-spin shrink-0" />
                      <span className="font-semibold text-[var(--tx)] animate-shimmer">
                        {streamingActiveFile
                          ? isTr
                            ? `Yazılıyor: ${streamingActiveFile}`
                            : `Writing ${streamingActiveFile}…`
                          : streamingThoughts
                            ? isTr
                              ? 'Mimari planlanıyor…'
                              : 'Architecting code…'
                            : isTr
                              ? 'LongClaw Code geliştiriyor…'
                              : 'LongClaw Code is building…'}
                      </span>
                      {streamingFileCount > 0 && (
                        <span className="text-[11px] text-[var(--mut)] tabular-nums ml-auto">
                          {streamingFileCount} {isTr ? 'dosya' : streamingFileCount === 1 ? 'file' : 'files'}
                        </span>
                      )}
                    </div>
                    {streamingSummary && (
                      <p className="text-[13.5px] leading-relaxed text-[var(--tx)]/90 whitespace-pre-wrap">
                        {streamingSummary}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Quick Iterate Hairline Actions (when project has files) */}
          {hasFiles && !isGenerating && (
            <div className="px-4 pt-2 pb-1 border-t border-[var(--bd)]/60 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]">
              {quickIteratePrompts.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => void handleGenerate(q.prompt)}
                  className="inline-flex items-center gap-1 text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                >
                  <span>{q.label}</span>
                  <ArrowUpRight className="w-3 h-3 opacity-60" />
                </button>
              ))}
            </div>
          )}

          {/* Studio Composer */}
          <div className="p-3 sm:p-3.5 border-t border-[var(--bd)]/80 bg-[var(--bg)] shrink-0">
            <div className="composer-3d rounded-[20px] px-3 pt-2.5 pb-2 space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageUpload}
                className="hidden"
              />

              {attachedImages.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-1.5 border-b border-[var(--bd)]/60">
                  {attachedImages.map((img) => (
                    <div
                      key={img.id}
                      className="relative w-12 h-12 rounded-lg overflow-hidden border border-[var(--bd)]"
                    >
                      <img src={img.dataUrl} alt={img.name} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setAttachedImages((prev) => prev.filter((item) => item.id !== img.id))
                        }
                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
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
                  hasFiles
                    ? isTr
                      ? 'Değişiklik iste… (örn. "Hero bölümünü büyüt ve fiyat kartı ekle")'
                      : 'Ask for changes… (e.g. "Add a pricing section with toggle")'
                    : isTr
                      ? 'Bir web sitesi, uygulama veya oyun tarif et…'
                      : 'Describe a website, web app, dashboard, or game…'
                }
                className="w-full resize-none bg-transparent text-[13.5px] leading-relaxed text-[var(--tx)] placeholder:text-[var(--mut)] outline-none max-h-[150px]"
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                    title={isTr ? 'Referans tasarım görseli ekle' : 'Attach design screenshot'}
                    aria-label={isTr ? 'Görsel ekle' : 'Attach image'}
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                  </button>

                  {/* Coding Depth Selector */}
                  <div className="inline-flex items-center gap-0.5 bg-[var(--surf)]/80 rounded-lg p-0.5 text-[11px]">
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
                        onClick={() => setCodeDepth(id)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                          codeDepth === id
                            ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                            : 'text-[var(--mut)] hover:text-[var(--tx)]'
                        }`}
                      >
                        <Icon
                          className={`w-3 h-3 ${codeDepth === id ? 'text-[var(--editorial-accent)]' : ''}`}
                        />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {isGenerating ? (
                  <button
                    type="button"
                    onClick={handleStopGeneration}
                    className="btn-3d-primary w-8 h-8 inline-flex items-center justify-center rounded-xl cursor-pointer shrink-0"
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
                    className="btn-3d-primary w-8 h-8 inline-flex items-center justify-center rounded-xl cursor-pointer shrink-0 disabled:opacity-35 disabled:cursor-not-allowed"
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
          } min-w-0 min-h-0 bg-[var(--surf)]/40 overflow-hidden`}
        >
          {/* CODE EDITOR PANE (visible in 'code' or 'split' on desktop, or mobileTab === 'code') */}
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
              } min-h-0 flex-col bg-[var(--card)]`}
            >
              {/* File Tabs / Explorer Strip */}
              <div className="h-10 px-2.5 border-b border-[var(--bd)] bg-[var(--surf)]/55 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1">
                  {activeProject?.files.map((f) => {
                    const active = f.path === selectedFile?.path;
                    return (
                      <div
                        key={f.path}
                        className={`group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-colors shrink-0 ${
                          active
                            ? 'bg-[var(--card)] text-[var(--tx)] font-medium border border-[var(--bd)]'
                            : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]/60'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedFilePath(f.path)}
                          className="inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileCode2 className="w-3 h-3 text-[var(--editorial-accent)] shrink-0" />
                          <span>{f.path}</span>
                        </button>
                        {activeProject.files.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFile(f.path)}
                            className="opacity-0 group-hover:opacity-100 text-[var(--mut)] hover:text-red-500 transition-opacity cursor-pointer"
                            aria-label={`Delete ${f.path}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {addingFile ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleAddFile();
                      }}
                      className="inline-flex items-center gap-1 shrink-0"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={newFileName}
                        onChange={(e) => setNewFileName(e.target.value)}
                        onBlur={handleAddFile}
                        placeholder="utils.js"
                        className="w-28 px-2 py-0.5 rounded-md bg-[var(--bg)] border border-[var(--bd)] text-xs font-mono text-[var(--tx)] outline-none"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingFile(true)}
                      className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer shrink-0"
                      title={isTr ? 'Yeni dosya ekle' : 'New file'}
                      aria-label={isTr ? 'Yeni dosya ekle' : 'New file'}
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {selectedFile && (
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-[var(--mut)]">
                      {lineCount}L
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyActiveFile()}
                      className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                      title={isTr ? 'Dosyayı kopyala' : 'Copy file'}
                    >
                      {copiedFile ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Editable Monospace Code Surface */}
              {selectedFile ? (
                <div className="flex-1 min-h-0 flex overflow-hidden bg-[var(--card)]">
                  <textarea
                    value={selectedFile.content}
                    onChange={(e) => handleFileContentChange(e.target.value)}
                    onKeyDown={handleEditorKeyDown}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    className="flex-1 w-full h-full resize-none bg-transparent p-4 font-mono text-[12.5px] leading-[1.65] text-[var(--tx)] outline-none overflow-auto whitespace-pre"
                  />
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2 text-[var(--mut)]">
                  <FolderOpen className="w-6 h-6 opacity-50" />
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
              } min-w-0 min-h-0 flex-col overflow-hidden`}
            >
              {!hasFiles ? (
                /* Curated Blueprint Launchpad when project has no files yet */
                <div className="flex-1 overflow-y-auto p-6 sm:p-10 flex items-center justify-center">
                  <div className="w-full max-w-2xl space-y-6">
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--editorial-accent)]">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {isTr ? 'LongClaw Code Stüdyo' : 'LongClaw Code Studio'}
                        </span>
                      </div>
                      <h2 className="font-display text-2xl sm:text-[1.85rem] tracking-[-0.025em] text-[var(--tx)]">
                        {isTr
                          ? 'Tek tıkla başla veya kendi fikrini yaz'
                          : 'Launch a blueprint or build anything from scratch'}
                      </h2>
                      <p className="text-[13px] text-[var(--mut)]">
                        {isTr
                          ? 'Çoklu dosya düzenleyici, anlık canlı önizleme, mobil/masaüstü görünüm ve otomatik hata düzeltme hazır.'
                          : 'Multi-file editor, instant sandboxed preview, responsive viewports, version snapshots, and 1-click AI error fixing.'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {blueprints.map((bp) => (
                        <button
                          key={bp.id}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => void handleGenerate(bp.prompt)}
                          className="group text-left rounded-2xl bg-[var(--card)] border border-[var(--bd)] hover:border-[var(--tx)]/25 p-4 transition-all duration-150 hover:-translate-y-[1px] shadow-[var(--sh-card)] cursor-pointer disabled:opacity-50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-[var(--mut)] group-hover:text-[var(--editorial-accent)] transition-colors">
                              {bp.category}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[var(--mut)]/50 group-hover:text-[var(--tx)] group-hover:translate-x-[1px] group-hover:-translate-y-[1px] transition-all" />
                          </div>
                          <h3 className="text-[14px] font-semibold text-[var(--tx)] mt-1.5">
                            {bp.title}
                          </h3>
                          <p className="text-[12px] text-[var(--mut)] mt-1 leading-relaxed">
                            {bp.description}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Preview Browser Bar */}
                  <div className="h-10 px-3 border-b border-[var(--bd)] bg-[var(--card)] flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewFiles(activeProject.files);
                          setRunCounter((n) => n + 1);
                        }}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                        title={isTr ? 'Önizlemeyi yeniden yükle' : 'Reload preview'}
                      >
                        <RotateCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                      </button>

                      <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-[var(--surf)]/80 border border-[var(--bd)]/70 text-[11.5px] font-mono text-[var(--mut)] truncate max-w-md flex-1">
                        <span className="truncate">
                          longclaw.code/{slugifyTitle(activeProject?.title || 'app')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {errorEntries.length > 0 && (
                        <button
                          type="button"
                          onClick={handleFixPreviewError}
                          disabled={isGenerating}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/25 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Wrench className="w-3 h-3" />
                          <span>{isTr ? 'Hatayı Düzelt' : 'Fix Error'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setFullscreenPreview((prev) => !prev)}
                        className="hidden lg:inline-flex w-7 h-7 items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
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

                  {/* Sandboxed Live Preview Canvas */}
                  <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto p-0 sm:p-3 relative">
                    <div
                      className={`h-full transition-all duration-200 bg-[var(--card)] overflow-hidden ${
                        viewport === 'mobile'
                          ? 'w-[390px] max-w-full rounded-2xl border border-[var(--bd)] shadow-[var(--sh)]'
                          : viewport === 'tablet'
                            ? 'w-[768px] max-w-full rounded-2xl border border-[var(--bd)] shadow-[var(--sh)]'
                            : 'w-full sm:rounded-xl border-0 sm:border border-[var(--bd)] shadow-[var(--sh-card)]'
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

                    {/* Subtle Generating Overlay Pill on Top of Preview */}
                    {isGenerating && (
                      <div className="surface-3d-elevated absolute bottom-5 left-1/2 -translate-x-1/2 px-3.5 py-2 rounded-full flex items-center gap-2 text-xs font-medium text-[var(--tx)] pointer-events-none">
                        <Loader2 className="w-3.5 h-3.5 text-[var(--editorial-accent)] animate-spin" />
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

                  {/* Preview Console Drawer */}
                  <div className="border-t border-[var(--bd)] bg-[var(--card)] shrink-0">
                    <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setConsoleOpen((o) => !o)}
                        className="flex items-center gap-2 font-medium text-[var(--tx)] hover:opacity-80 cursor-pointer"
                      >
                        <Terminal className="w-3.5 h-3.5 text-[var(--mut)]" />
                        <span>{isTr ? 'Konsol' : 'Console'}</span>
                        {consoleLogs.length > 0 && (
                          <span
                            className={`tabular-nums text-[11px] ${
                              errorEntries.length > 0 ? 'text-red-500 font-semibold' : 'text-[var(--mut)]'
                            }`}
                          >
                            · {consoleLogs.length}
                          </span>
                        )}
                      </button>

                      {consoleOpen && consoleLogs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setConsoleLogs([])}
                          className="text-[11px] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                        >
                          {isTr ? 'Temizle' : 'Clear'}
                        </button>
                      )}
                    </div>

                    {consoleOpen && (
                      <div className="max-h-36 overflow-y-auto border-t border-[var(--bd)] bg-[var(--bg)] px-3 py-2 font-mono text-[11.5px] space-y-1">
                        {consoleLogs.length === 0 ? (
                          <p className="text-[var(--mut)] font-sans text-[11px]">
                            {isTr ? 'Henüz konsol çıktısı yok.' : 'No console output yet.'}
                          </p>
                        ) : (
                          consoleLogs.map((entry) => (
                            <div
                              key={entry.id}
                              className={`whitespace-pre-wrap break-words ${
                                entry.level === 'error'
                                  ? 'text-red-500'
                                  : entry.level === 'warn'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-[var(--tx)]'
                              }`}
                            >
                              {entry.text}
                            </div>
                          ))
                        )}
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
