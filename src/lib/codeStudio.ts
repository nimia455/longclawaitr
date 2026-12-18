import { buildPreviewDocument, normalizeCodeLanguage } from './codeRunner';
import { Language } from './i18n';

export interface CodeStudioFile {
  path: string;
  language: string;
  content: string;
}

export interface CodeStudioSnapshot {
  id: string;
  label: string;
  createdAt: number;
  files: CodeStudioFile[];
}

export interface CodeStudioMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  changedFiles?: string[];
  thoughts?: string;
  thinkingDurationSec?: number;
  isPlan?: boolean;
  images?: Array<{ id: string; name: string; dataUrl: string; mimeType: string }>;
}

export interface CodeStudioProject {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  files: CodeStudioFile[];
  messages: CodeStudioMessage[];
  snapshots: CodeStudioSnapshot[];
}

export interface ParsedStudioResponse {
  summaryText: string;
  files: CodeStudioFile[];
  activeStreamingFile: string | null;
}

export interface InspectedElementInfo {
  tag: string;
  id: string;
  classes: string[];
  label: string;
  selector: string;
  text: string;
  isLeafText: boolean;
  outerHtmlSnippet: string;
  rect: { width: number; height: number };
  computed: {
    color: string;
    backgroundColor: string;
    fontSize: number;
    fontWeight: string;
    borderRadius: number;
    padding: string;
  };
  hasParent: boolean;
  ancestors: string[];
}

export interface LiveElementPatch {
  text?: string;
  color?: string;
  backgroundColor?: string;
  fontSize?: number;
  borderRadius?: number;
  hidden?: boolean;
}

const STUDIO_STORAGE_KEY = 'lc_code_studio_projects_v1';
const MAX_PROJECTS = 18;
const MAX_SNAPSHOTS = 15;

export function inferLanguageFromPath(path: string, fallback = ''): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.ts')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.svg')) return 'svg';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md')) return 'markdown';
  return fallback || 'text';
}

function sanitizeFilePath(raw: string): string {
  return raw
    .trim()
    .replace(/^['"`]|['"`]$/g, '')
    .replace(/^\/+/, '')
    .replace(/\.\.\//g, '')
    .replace(/\\/g, '/');
}

function defaultPathForLanguage(lang: string, existingPaths: Set<string>): string {
  const baseMap: Record<string, string> = {
    html: 'index.html',
    css: 'styles.css',
    javascript: 'app.js',
    typescript: 'utils.ts',
    tsx: 'App.tsx',
    jsx: 'App.jsx',
    react: 'App.tsx',
    svg: 'graphic.svg',
    json: 'data.json',
    markdown: 'README.md',
  };
  const candidate = baseMap[lang] || `file.${lang || 'txt'}`;
  if (!existingPaths.has(candidate)) return candidate;
  const dot = candidate.lastIndexOf('.');
  const stem = dot > 0 ? candidate.slice(0, dot) : candidate;
  const ext = dot > 0 ? candidate.slice(dot) : '';
  let n = 2;
  while (existingPaths.has(`${stem}${n}${ext}`)) n++;
  return `${stem}${n}${ext}`;
}

/**
 * Parses fenced code blocks with file="path" attributes from a LongClaw Code response
 * (supports both completed and in-progress streaming responses).
 */
export function parseStudioResponse(rawText: string): ParsedStudioResponse {
  if (!rawText) {
    return { summaryText: '', files: [], activeStreamingFile: null };
  }

  const files: CodeStudioFile[] = [];
  const fileIndexByPath = new Map<string, number>();
  const usedPaths = new Set<string>();
  const summaryParts: string[] = [];

  const fenceRegex = /```([^\n`]*)\n([\s\S]*?)```/g;
  let lastEnd = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(rawText)) !== null) {
    const before = rawText.slice(lastEnd, match.index).trim();
    if (before) summaryParts.push(before);

    const header = (match[1] || '').trim();
    const body = match[2] || '';

    // Parse language & optional file="..." / filename="..." / title="..."
    const fileAttrMatch =
      header.match(/(?:file|filename|path|title)\s*=\s*["']([^"']+)["']/i) ||
      header.match(/(?:file|filename|path|title)\s*=\s*([^\s]+)/i) ||
      header.match(/^[a-zA-Z0-9_-]+\s+([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)$/);

    // Also inspect first comment line for `// file: ...` or `<!-- file: ... -->`
    let detectedPath = fileAttrMatch ? sanitizeFilePath(fileAttrMatch[1]) : '';
    if (!detectedPath) {
      const firstLine = body.split('\n', 1)[0] || '';
      const commentPath = firstLine.match(
        /^\s*(?:\/\/|\/\*|<!--)\s*(?:file|path)\s*:\s*([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)/i
      );
      if (commentPath) detectedPath = sanitizeFilePath(commentPath[1]);
    }

    const rawLangToken = (header.split(/\s+/)[0] || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const normalizedLang = normalizeCodeLanguage(rawLangToken, body) || rawLangToken.toLowerCase();

    if (!detectedPath) {
      detectedPath = defaultPathForLanguage(normalizedLang, usedPaths);
    }

    const finalLang = inferLanguageFromPath(detectedPath, normalizedLang);
    usedPaths.add(detectedPath);

    const fileObj: CodeStudioFile = {
      path: detectedPath,
      language: finalLang,
      content: body.replace(/\n$/, ''),
    };

    if (fileIndexByPath.has(detectedPath)) {
      files[fileIndexByPath.get(detectedPath)!] = fileObj;
    } else {
      fileIndexByPath.set(detectedPath, files.length);
      files.push(fileObj);
    }

    lastEnd = match.index + match[0].length;
  }

  // Check for an unclosed streaming fence at the tail
  let activeStreamingFile: string | null = null;
  const tail = rawText.slice(lastEnd);
  const openFenceMatch = tail.match(/```([^\n`]*)\n([\s\S]*)$/);
  if (openFenceMatch) {
    const beforeOpen = tail.slice(0, openFenceMatch.index).trim();
    if (beforeOpen) summaryParts.push(beforeOpen);

    const openHeader = (openFenceMatch[1] || '').trim();
    const openBody = openFenceMatch[2] || '';
    const fileAttrMatch =
      openHeader.match(/(?:file|filename|path|title)\s*=\s*["']([^"']+)["']/i) ||
      openHeader.match(/(?:file|filename|path|title)\s*=\s*([^\s]+)/i) ||
      openHeader.match(/^[a-zA-Z0-9_-]+\s+([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)$/);

    const rawLangToken = (openHeader.split(/\s+/)[0] || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const normalizedLang = normalizeCodeLanguage(rawLangToken, openBody) || rawLangToken.toLowerCase();
    const streamPath = fileAttrMatch
      ? sanitizeFilePath(fileAttrMatch[1])
      : defaultPathForLanguage(normalizedLang, usedPaths);
    activeStreamingFile = streamPath;

    if (openBody.trim().length > 0) {
      const fileObj: CodeStudioFile = {
        path: streamPath,
        language: inferLanguageFromPath(streamPath, normalizedLang),
        content: openBody,
      };
      if (fileIndexByPath.has(streamPath)) {
        files[fileIndexByPath.get(streamPath)!] = fileObj;
      } else {
        fileIndexByPath.set(streamPath, files.length);
        files.push(fileObj);
      }
    }
  } else {
    const cleanTail = tail.trim();
    if (cleanTail) summaryParts.push(cleanTail);
  }

  return {
    summaryText: summaryParts.join('\n\n').trim(),
    files,
    activeStreamingFile,
  };
}

export function mergeProjectFiles(
  existing: CodeStudioFile[],
  incoming: CodeStudioFile[]
): CodeStudioFile[] {
  if (incoming.length === 0) return existing;
  const map = new Map<string, CodeStudioFile>();
  for (const f of existing) {
    map.set(f.path, f);
  }
  for (const f of incoming) {
    map.set(f.path, f);
  }
  return Array.from(map.values()).sort((a, b) => {
    const rank = (p: string) => {
      const l = p.toLowerCase();
      if (l === 'index.html') return 0;
      if (l === 'app.tsx' || l === 'app.jsx') return 1;
      if (l === 'styles.css' || l === 'style.css') return 2;
      if (l === 'app.js' || l === 'main.js' || l === 'script.js') return 3;
      return 10;
    };
    const rDiff = rank(a.path) - rank(b.path);
    return rDiff !== 0 ? rDiff : a.path.localeCompare(b.path);
  });
}

/**
 * Compiles a multi-file LongClaw Code project (HTML/CSS/JS, multi-file React/TSX, or SVG)
 * into a live sandboxed iframe srcDoc.
 */
export function buildStudioPreviewDocument(
  files: CodeStudioFile[],
  runId: string,
  theme: 'light' | 'dark'
): { srcDoc: string; isConsoleFirst: boolean; entryType: 'html' | 'react' | 'svg' | 'script' } {
  if (files.length === 0) {
    return { srcDoc: '', isConsoleFirst: false, entryType: 'html' };
  }

  const htmlFile =
    files.find((f) => f.path.toLowerCase() === 'index.html') ||
    files.find((f) => f.language === 'html' || f.path.toLowerCase().endsWith('.html'));

  const reactFiles = files.filter((f) =>
    ['tsx', 'jsx', 'react'].includes(f.language) || /\.(tsx|jsx)$/i.test(f.path)
  );
  const tsHelperFiles = files.filter(
    (f) =>
      (f.language === 'typescript' || f.path.toLowerCase().endsWith('.ts')) &&
      !/\.d\.ts$/i.test(f.path)
  );
  const cssFiles = files.filter(
    (f) => f.language === 'css' || f.path.toLowerCase().endsWith('.css')
  );
  const jsFiles = files.filter(
    (f) => f.language === 'javascript' || /\.(js|mjs)$/i.test(f.path)
  );
  const svgFile = files.find(
    (f) => f.language === 'svg' || f.path.toLowerCase().endsWith('.svg')
  );

  const combinedCss = cssFiles.map((f) => `/* ${f.path} */\n${f.content}`).join('\n\n');
  const combinedJs = jsFiles.map((f) => `/* ${f.path} */\n${f.content}`).join('\n\n');

  // 1. React / TSX multi-file project
  if (reactFiles.length > 0 && !htmlFile) {
    const appEntry =
      reactFiles.find((f) => /(?:^|\/)app\.(tsx|jsx)$/i.test(f.path)) ||
      reactFiles[reactFiles.length - 1];

    const helpers = [...tsHelperFiles, ...reactFiles.filter((f) => f.path !== appEntry.path)];
    const stripRelativeImportsAndDefaultExports = (src: string) =>
      src
        .replace(/^\s*import\s+[\s\S]*?from\s+['"]\.[^'"]+['"];?\s*$/gm, '')
        .replace(/^\s*import\s+['"]\.[^'"]+['"];?\s*$/gm, '')
        .replace(/export\s+default\s+function\s+([A-Za-z0-9_]+)/g, 'function $1')
        .replace(/export\s+default\s+class\s+([A-Za-z0-9_]+)/g, 'class $1')
        .replace(/^\s*export\s+default\s+[A-Za-z0-9_]+;?\s*$/gm, '')
        .replace(/^\s*export\s+(const|let|var|function|async\s+function|class|interface|type|enum)\s+/gm, '$1 ');

    const cleanedEntry = appEntry.content
      .replace(/^\s*import\s+[\s\S]*?from\s+['"]\.[^'"]+['"];?\s*$/gm, '')
      .replace(/^\s*import\s+['"]\.[^'"]+['"];?\s*$/gm, '');

    const bundledTsx = [
      ...helpers.map((h) => `// === ${h.path} ===\n${stripRelativeImportsAndDefaultExports(h.content)}`),
      `// === ${appEntry.path} ===\n${cleanedEntry}`,
    ].join('\n\n');

    const built = buildPreviewDocument({
      code: bundledTsx,
      language: 'tsx',
      runId,
      theme,
    });

    // Inject project CSS if any
    let srcDoc = built.srcDoc;
    if (combinedCss.trim()) {
      srcDoc = srcDoc.replace(
        /<\/head>/i,
        `<style>\n${combinedCss}\n</style>\n</head>`
      );
    }

    return { srcDoc, isConsoleFirst: false, entryType: 'react' };
  }

  // 2. HTML + CSS + JS project (most websites, games, dashboards, tools)
  if (htmlFile) {
    const built = buildPreviewDocument({
      code: htmlFile.content,
      language: 'html',
      runId,
      theme,
      siblingCss: combinedCss || undefined,
      siblingJs: combinedJs || undefined,
    });
    return { srcDoc: built.srcDoc, isConsoleFirst: false, entryType: 'html' };
  }

  // 3. SVG artwork
  if (svgFile) {
    const built = buildPreviewDocument({
      code: svgFile.content,
      language: 'svg',
      runId,
      theme,
    });
    return { srcDoc: built.srcDoc, isConsoleFirst: false, entryType: 'svg' };
  }

  // 4. Standalone JS/TS/CSS/JSON fallback
  const first = files[0];
  const built = buildPreviewDocument({
    code: first.content,
    language: first.language,
    runId,
    theme,
    siblingCss: combinedCss || undefined,
    siblingJs: combinedJs || undefined,
  });
  return {
    srcDoc: built.srcDoc,
    isConsoleFirst: built.isConsoleFirst,
    entryType: 'script',
  };
}

/**
 * Builds a clean standalone HTML file for downloading the user's finished web app/site.
 */
export function buildStandaloneExportHtml(project: CodeStudioProject, theme: 'light' | 'dark'): string {
  const { srcDoc } = buildStudioPreviewDocument(project.files, 'export', theme);
  return srcDoc;
}

export function downloadStudioFile(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function serializeProjectContextForPrompt(files: CodeStudioFile[]): string {
  if (files.length === 0) return '';
  const blocks = files.map((f) => {
    const trimmed = f.content.slice(0, 14_000);
    return `\`\`\`${f.language} file="${f.path}"\n${trimmed}\n\`\`\``;
  });
  return `CURRENT PROJECT FILES:\n${blocks.join('\n\n')}`;
}

export function createNewStudioProject(lang: Language, title?: string): CodeStudioProject {
  const now = Date.now();
  return {
    id: `studio-${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: title || (lang === 'tr' ? 'Yeni Proje' : 'Untitled Project'),
    createdAt: now,
    updatedAt: now,
    files: [],
    messages: [],
    snapshots: [],
  };
}

export function loadStudioProjects(): CodeStudioProject[] {
  try {
    const raw = localStorage.getItem(STUDIO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p) => p && typeof p.id === 'string' && Array.isArray(p.files) && Array.isArray(p.messages)
    );
  } catch {
    return [];
  }
}

export function saveStudioProjects(projects: CodeStudioProject[]): void {
  try {
    const trimmed = projects
      .slice(0, MAX_PROJECTS)
      .map((p) => ({
        ...p,
        snapshots: (p.snapshots || []).slice(-MAX_SNAPSHOTS),
        messages: (p.messages || []).slice(-40).map((m) => ({
          ...m,
          // Keep storage light by omitting large base64 images from persisted history
          images: undefined,
        })),
      }));
    localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export interface CodeStudioBlueprint {
  id: string;
  category: string;
  title: string;
  description: string;
  prompt: string;
}

export function getCodeStudioBlueprints(lang: Language): CodeStudioBlueprint[] {
  if (lang === 'tr') {
    return [
      {
        id: 'saas-site',
        category: 'Web Sitesi',
        title: 'Modern SaaS Ürün Sitesi',
        description: 'Etkileşimli fiyatlandırma, canlı özellik sekmeleri ve temiz tipografi.',
        prompt:
          'Modern bir tasarım ekibi işbirliği aracı ("Kora") için etkileyici, responsive bir web sitesi yap. Üst menü, güçlü bir hero bölümü, etkileşimli özellik sekmeleri, aylık/yıllık geçişli fiyatlandırma kartları, müşteri yorumları ve çalışan bir erken erişim kayıt formu olsun.',
      },
      {
        id: 'arcade-game',
        category: 'Oyun',
        title: 'Neon Uzay & Refleks Oyunu',
        description: '60 FPS HTML5 Canvas, parçacık efektleri, kombo sistemi ve yüksek skor.',
        prompt:
          'HTML5 Canvas ile 60 FPS çalışan, parçacık efektli, klavye ve dokunmatik kontrollü, aşamalı zorluk ve yerel yüksek skor kaydına sahip şık bir neon meteor savunma / uzay arcade oyunu yap.',
      },
      {
        id: 'analytics-dash',
        category: 'Dashboard',
        title: 'Finans & Analitik Paneli',
        description: 'Filtrelenebilir metrikler, etkileşimli SVG grafikler ve işlem tablosu.',
        prompt:
          'Bir girişim için temiz, yüksek kontrastlı bir finans ve gelir analitik paneli yap. Zaman aralığı seçici (7G/30G/1Y), etkileşimli gelir grafiği, kategori dağılımı, aranabilir son işlemler tablosu ve açık/koyu tema geçişi içersin.',
      },
      {
        id: 'kanban-app',
        category: 'Web Uygulaması',
        title: 'Kanban & Odak Stüdyosu',
        description: 'Görev ekleme, sütunlar arası taşıma, öncelik filtresi ve yerel kayıt.',
        prompt:
          'localStorage destekli, sürükle-bırak ve butonla sütunlar arası görev taşıma, öncelik etiketleri, hızlı arama ve dahili Pomodoro zamanlayıcısına sahip modern bir Kanban görev panosu uygulaması yap.',
      },
      {
        id: 'storefront',
        category: 'E-Ticaret',
        title: 'Minimalist Kahve & Tasarım Mağazası',
        description: 'Kategori filtreleri, ürün detay modalı ve canlı çalışan sepet çekmecesi.',
        prompt:
          'Butik bir üçüncü nesil kahve ve seramik markası ("Sora Roasters") için editoryal bir e-ticaret sitesi yap. Kategori filtreleri, öğütme/boyut seçimi, canlı toplam hesaplayan yan sepet çekmecesi ve simüle edilmiş sipariş onayı olsun.',
      },
      {
        id: 'portfolio',
        category: 'Portfolyo',
        title: 'Yaratıcı Stüdyo Portfolyosu',
        description: 'Editoryal ızgara, vaka analizi modalı ve pürüzsüz mikro etkileşimler.',
        prompt:
          'Bir ürün tasarımcısı ve yaratıcı geliştirici için ödül kalitesinde, editoryal tipografili kişisel portfolyo sitesi yap. Filtrelenebilir seçili işler galerisi, tıklanınca açılan proje detay modalı, yetenek bölümü ve çalışan iletişim formu içersin.',
      },
    ];
  }

  return [
    {
      id: 'saas-site',
      category: 'Website',
      title: 'Modern SaaS Landing Page',
      description: 'Interactive feature tabs, billing toggle, and crisp editorial typography.',
      prompt:
        'Build a stunning, responsive product website for a modern design-ops platform called "Kora". Include a clean navbar, memorable editorial hero with an interactive product preview card, tabbed feature explorer, monthly/annual pricing toggle, testimonials, and a working waitlist signup form.',
    },
    {
      id: 'arcade-game',
      category: 'Game',
      title: '60 FPS Canvas Arcade Game',
      description: 'Smooth physics, particle explosions, combo multiplier, and high score.',
      prompt:
        'Build a polished 60 FPS HTML5 Canvas arcade game (Orbital Defender) with crisp geometric neon visuals, particle explosions, power-ups, keyboard + mouse/touch controls, pause/restart, and localStorage high-score persistence.',
    },
    {
      id: 'analytics-dash',
      category: 'Dashboard',
      title: 'Revenue & Analytics Studio',
      description: 'Time-range switcher, interactive SVG charts, and searchable ledger.',
      prompt:
        'Build a refined SaaS revenue and analytics dashboard with interactive 7D/30D/1Y timeframe switching, animated SVG revenue area chart with hover tooltips, breakdown bars, searchable & filterable transactions table, and a light/dark theme switch.',
    },
    {
      id: 'kanban-app',
      category: 'Web App',
      title: 'Kanban & Focus Workspace',
      description: 'Drag-and-drop columns, task creation, priority filters, and local save.',
      prompt:
        'Build a complete Kanban task board web app with drag-and-drop between Backlog, In Progress, Review, and Done columns, create/edit/delete tasks, priority filtering, live search, a built-in Pomodoro focus timer, and automatic localStorage persistence.',
    },
    {
      id: 'storefront',
      category: 'Storefront',
      title: 'Editorial Coffee & Ceramics Shop',
      description: 'Category filtering, variant selector, and live slide-out shopping cart.',
      prompt:
        'Build an editorial e-commerce storefront for a specialty coffee and ceramic ware brand ("Sora Roasters"). Include category filters, quick-view product modal with grind/size variants, a live slide-over shopping cart with quantity controls & subtotal calculation, and a working checkout confirmation flow.',
    },
    {
      id: 'portfolio',
      category: 'Portfolio',
      title: 'Creative Developer Portfolio',
      description: 'Editorial grid, interactive case-study modals, and working contact form.',
      prompt:
        'Build an award-caliber personal portfolio website for a creative product engineer. Include refined serif + sans typography, filterable selected works grid, clickable case-study detail modal, interactive skills/timeline section, and a working contact form with instant confirmation.',
    },
  ];
}

export interface ElementSourceMatch {
  path: string;
  startIndex: number;
  endIndex: number;
  lineNumber: number;
}

/**
 * Best-effort locator that maps a clicked preview DOM element back to its source file and line.
 */
export function findElementSourceLocation(
  files: CodeStudioFile[],
  el: InspectedElementInfo
): ElementSourceMatch | null {
  if (!files.length) return null;

  // Prioritize markup/component files over stylesheets
  const ordered = [...files].sort((a, b) => {
    const score = (f: CodeStudioFile) => {
      if (['html', 'tsx', 'jsx', 'svg'].includes(f.language)) return 0;
      if (['javascript', 'typescript'].includes(f.language)) return 1;
      return 2;
    };
    return score(a) - score(b);
  });

  const makeMatch = (file: CodeStudioFile, idx: number, length: number): ElementSourceMatch => {
    const lineNumber = file.content.slice(0, idx).split('\n').length;
    return { path: file.path, startIndex: idx, endIndex: idx + length, lineNumber };
  };

  // 1. Exact id match
  if (el.id) {
    const idPatterns = [`id="${el.id}"`, `id='${el.id}'`, `#${el.id}`];
    for (const file of ordered) {
      for (const pat of idPatterns) {
        const idx = file.content.indexOf(pat);
        if (idx >= 0) return makeMatch(file, idx, pat.length);
      }
    }
  }

  // 2. Meaningful text snippet match
  const cleanText = (el.text || '').trim();
  if (cleanText.length >= 3) {
    const snippet = cleanText.slice(0, 64);
    for (const file of ordered) {
      const idx = file.content.indexOf(snippet);
      if (idx >= 0) return makeMatch(file, idx, snippet.length);
    }
  }

  // 3. Distinctive class match
  const distinctiveClasses = el.classes.filter((c) => c.length >= 4 && !/^(flex|grid|block|hidden|relative|absolute|w-|h-|p-|m-|px-|py-|mx-|my-|text-|bg-|border)/.test(c));
  const candidateClasses = distinctiveClasses.length > 0 ? distinctiveClasses : el.classes;
  for (const cls of candidateClasses) {
    for (const file of ordered) {
      const idx = file.content.indexOf(cls);
      if (idx >= 0) return makeMatch(file, idx, cls.length);
    }
  }

  // 4. Fallback: first matching opening tag
  const tagToken = `<${el.tag}`;
  for (const file of ordered) {
    const idx = file.content.toLowerCase().indexOf(tagToken);
    if (idx >= 0) return makeMatch(file, idx, tagToken.length);
  }

  return null;
}

/**
 * Attempts a safe, instant source-code replacement when the user only edited plain text
 * and the exact original text appears uniquely inside a markup/component file.
 */
export function tryApplyDirectTextPatch(
  files: CodeStudioFile[],
  originalText: string,
  nextText: string
): { files: CodeStudioFile[]; patchedPath: string } | null {
  const from = originalText.trim();
  const to = nextText.trim();
  if (!from || from === to || from.length < 2) return null;

  const matches: Array<{ file: CodeStudioFile; index: number }> = [];
  for (const f of files) {
    if (!['html', 'tsx', 'jsx', 'svg', 'javascript', 'typescript'].includes(f.language)) continue;
    let searchFrom = 0;
    while (true) {
      const idx = f.content.indexOf(from, searchFrom);
      if (idx === -1) break;
      matches.push({ file: f, index: idx });
      searchFrom = idx + from.length;
    }
  }

  if (matches.length !== 1) return null;
  const hit = matches[0];
  const updatedFiles = files.map((f) =>
    f.path === hit.file.path
      ? {
          ...f,
          content:
            f.content.slice(0, hit.index) + to + f.content.slice(hit.index + from.length),
        }
      : f
  );
  return { files: updatedFiles, patchedPath: hit.file.path };
}

/**
 * Builds a surgical AI prompt targeting a specific inspected DOM element.
 */
export function buildTargetedElementPrompt(
  el: InspectedElementInfo,
  instruction: string,
  lang: Language,
  pendingPatch?: { originalText: string; patch: LiveElementPatch }
): string {
  const targetLines = [
    `Element: <${el.tag}> (${el.label})`,
    `CSS Selector: ${el.selector}`,
    el.text ? `Current text: "${el.text.slice(0, 120)}"` : '',
    el.outerHtmlSnippet ? `HTML snippet: ${el.outerHtmlSnippet}` : '',
  ].filter(Boolean);

  const patchNotes: string[] = [];
  if (pendingPatch) {
    const { originalText, patch } = pendingPatch;
    if (typeof patch.text === 'string' && patch.text !== originalText) {
      patchNotes.push(`- Change text content to: "${patch.text}"`);
    }
    if (patch.color) patchNotes.push(`- Set text color to: ${patch.color}`);
    if (patch.backgroundColor) patchNotes.push(`- Set background color to: ${patch.backgroundColor}`);
    if (typeof patch.fontSize === 'number') patchNotes.push(`- Set font size to: ${patch.fontSize}px`);
    if (typeof patch.borderRadius === 'number') patchNotes.push(`- Set border radius to: ${patch.borderRadius}px`);
    if (patch.hidden) patchNotes.push(`- Remove or hide this element`);
  }

  if (lang === 'tr') {
    return [
      'HEDEF ÖĞE (Canlı Önizlemeden Seçildi):',
      ...targetLines,
      ...(patchNotes.length > 0 ? ['', 'İSTENEN GÖRSEL DEĞİŞİKLİKLER:', ...patchNotes] : []),
      ...(instruction.trim() ? ['', `KULLANICI İSTEĞİ:\n${instruction.trim()}`] : []),
      '',
      'Yalnızca bu hedef öğeyi ve ilgili stil/bileşen kısmını temiz biçimde güncelle; sayfanın geri kalanını ve mevcut etkileşimleri koru.',
    ].join('\n');
  }

  return [
    'TARGET ELEMENT (Selected from Live Preview):',
    ...targetLines,
    ...(patchNotes.length > 0 ? ['', 'REQUESTED VISUAL TWEAKS:', ...patchNotes] : []),
    ...(instruction.trim() ? ['', `USER INSTRUCTION:\n${instruction.trim()}`] : []),
    '',
    'Update only this targeted element and its relevant styles/markup cleanly while preserving the rest of the project and existing interactivity.',
  ].join('\n');
}
