import { executeLiveWebSearch, WebSearchResult } from './webSearch.ts';

export type OSAppId = 'browser' | 'terminal' | 'notes' | 'files' | 'code';

export interface OSVirtualFile {
  path: string;
  content: string;
  updatedAt: number;
  kind: 'note' | 'code' | 'data';
}

export interface OSBrowserPage {
  url: string;
  domain: string;
  title: string;
  excerpt: string;
  paragraphs: string[];
  fetchedAt: number;
}

export type BotPersonaId = 'nova' | 'kael' | 'vex';

export interface BotDiscussionTurn {
  id: string;
  bot: BotPersonaId;
  text: string;
}

export interface OSAgentRunOptions {
  task: string;
  lang: 'en' | 'tr';
  existingFiles?: OSVirtualFile[];
  history?: Array<{ task: string; summary: string }>;
  streamText: (params: {
    systemInstruction: string;
    prompt: string;
    timeoutMs: number;
    onChunk: (textChunk: string) => void;
  }) => Promise<string>;
  emit: (event: Record<string, unknown>) => void;
  signal?: AbortSignal;
}

const HOME_ROOT = '/home/longclaw';
const DEFAULT_DIRS = [
  `${HOME_ROOT}/Desktop`,
  `${HOME_ROOT}/Documents`,
  `${HOME_ROOT}/Research`,
  `${HOME_ROOT}/Code`,
];

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function inferFileKind(filePath: string, preferredApp?: string): 'note' | 'code' | 'data' {
  if (preferredApp === 'code') return 'code';
  if (preferredApp === 'notes') return 'note';
  const lower = filePath.toLowerCase();
  if (
    lower.endsWith('.html') ||
    lower.endsWith('.css') ||
    lower.endsWith('.js') ||
    lower.endsWith('.ts') ||
    lower.endsWith('.tsx') ||
    lower.endsWith('.jsx') ||
    lower.endsWith('.py') ||
    lower.endsWith('.sh') ||
    lower.endsWith('.sql')
  ) {
    return 'code';
  }
  if (lower.endsWith('.json') || lower.endsWith('.csv')) return 'data';
  return 'note';
}

export function normalizeOSPath(rawPath: string, cwd = HOME_ROOT): string {
  const trimmed = String(rawPath || '').trim().replace(/\\/g, '/');
  if (!trimmed || trimmed === '~') return HOME_ROOT;

  let combined = trimmed;
  if (combined.startsWith('~/')) {
    combined = `${HOME_ROOT}/${combined.slice(2)}`;
  } else if (!combined.startsWith('/')) {
    combined = `${cwd.replace(/\/+$/, '')}/${combined}`;
  }

  const parts: string[] = [];
  for (const seg of combined.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      parts.pop();
    } else {
      const safeSeg = seg
        .replace(/[^a-zA-Z0-9._\-\u00C0-\u024F\u011E\u011F\u0130\u0131\u015E\u015F ]/g, '_')
        .trim();
      if (safeSeg && safeSeg !== '.' && safeSeg !== '..') {
        parts.push(safeSeg.slice(0, 80));
      }
    }
  }

  const normalized = '/' + parts.join('/');
  if (normalized === HOME_ROOT || normalized.startsWith(`${HOME_ROOT}/`)) {
    return normalized;
  }
  const leaf = parts[parts.length - 1] || 'note.md';
  return `${HOME_ROOT}/Documents/${leaf}`;
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  if (host.includes(':') && /^(fc|fd|fe8|fe9|fea|feb)/i.test(host)) {
    return true;
  }
  return false;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, n) => {
      const cp = Number(n);
      return Number.isFinite(cp) && cp > 0 && cp < 0x10ffff ? String.fromCodePoint(cp) : '';
    });
}

async function fetchReadableWebPage(rawUrl: string): Promise<OSBrowserPage> {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP/HTTPS URLs are supported.');
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('Blocked private or local address.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,tr;q=0.8',
      },
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const finalUrl = res.url || parsed.toString();
    const finalParsed = new URL(finalUrl);
    if (isPrivateOrBlockedHost(finalParsed.hostname)) {
      throw new Error('Redirect target blocked.');
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('text/plain') &&
      !contentType.includes('application/xhtml') &&
      !contentType.includes('application/json')
    ) {
      throw new Error(`Unsupported content type: ${contentType.split(';')[0]}`);
    }

    const reader = res.body?.getReader();
    let html = '';
    if (reader) {
      const decoder = new TextDecoder('utf-8');
      let total = 0;
      const MAX_BYTES = 220_000;
      while (total < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        html += decoder.decode(value, { stream: true });
      }
      reader.cancel().catch(() => {});
    } else {
      html = (await res.text()).slice(0, 220_000);
    }

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title =
      (titleMatch ? decodeEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : '') ||
      finalParsed.hostname.replace(/^www\./i, '');

    const metaDescMatch =
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i) ||
      html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["']/i);
    const metaDesc = metaDescMatch
      ? decodeEntities(metaDescMatch[1]).replace(/\s+/g, ' ').trim()
      : '';

    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, '\n')
      .replace(/<style[\s\S]*?<\/style>/gi, '\n')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, '\n')
      .replace(/<svg[\s\S]*?<\/svg>/gi, '\n')
      .replace(/<(header|footer|nav|aside)[\s\S]*?<\/\1>/gi, '\n')
      .replace(/<\/(p|div|li|h1|h2|h3|h4|section|article|tr|br)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');

    const lines = decodeEntities(cleaned)
      .split(/\n+/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l.length >= 28 && l.length <= 900);

    const uniqueParagraphs: string[] = [];
    const seen = new Set<string>();
    for (const line of lines) {
      const key = line.toLowerCase().slice(0, 70);
      if (seen.has(key)) continue;
      seen.add(key);
      uniqueParagraphs.push(line);
      if (uniqueParagraphs.length >= 14) break;
    }

    const excerpt = metaDesc || uniqueParagraphs[0]?.slice(0, 260) || 'Page loaded.';

    return {
      url: finalUrl,
      domain: finalParsed.hostname.replace(/^www\./i, ''),
      title: title.slice(0, 140),
      excerpt: excerpt.slice(0, 300),
      paragraphs: uniqueParagraphs,
      fetchedAt: Date.now(),
    };
  } finally {
    clearTimeout(timeout);
  }
}

function safeEvaluateMath(expr: string): number {
  const cleaned = expr.replace(/,/g, '').replace(/\s+/g, '');
  if (!cleaned || cleaned.length > 120 || !/^[0-9+\-*/().%^]+$/.test(cleaned)) {
    throw new Error('Unsupported math expression');
  }

  let pos = 0;
  const peek = () => cleaned[pos] || '';
  const consume = () => cleaned[pos++] || '';

  const parseExpression = (): number => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else {
        if (right === 0) throw new Error('Modulo by zero');
        left %= right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    let base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (peek() !== ')') throw new Error('Missing closing parenthesis');
      consume();
      return val;
    }
    let numStr = '';
    while (/[0-9.]/.test(peek())) {
      numStr += consume();
    }
    if (!numStr) throw new Error('Expected number');
    const num = Number(numStr);
    if (!Number.isFinite(num)) throw new Error('Invalid number');
    return num;
  };

  const result = parseExpression();
  if (pos !== cleaned.length || !Number.isFinite(result)) {
    throw new Error('Invalid expression');
  }
  return result;
}

class VirtualOSFilesystem {
  private files = new Map<string, OSVirtualFile>();
  private dirs = new Set<string>([HOME_ROOT, ...DEFAULT_DIRS]);
  private cwd = HOME_ROOT;

  constructor(existingFiles?: OSVirtualFile[]) {
    if (Array.isArray(existingFiles) && existingFiles.length > 0) {
      for (const f of existingFiles.slice(0, 40)) {
        if (typeof f?.path !== 'string' || typeof f?.content !== 'string') continue;
        const p = normalizeOSPath(f.path);
        this.ensureParentDirs(p);
        this.files.set(p, {
          path: p,
          content: f.content.slice(0, 30_000),
          updatedAt: Number(f.updatedAt) || Date.now(),
          kind: f.kind || inferFileKind(p),
        });
      }
    }
  }

  private ensureParentDirs(filePath: string) {
    const parts = filePath.split('/').filter(Boolean);
    let cur = '';
    for (let i = 0; i < parts.length - 1; i++) {
      cur += '/' + parts[i];
      if (cur.startsWith(HOME_ROOT)) this.dirs.add(cur);
    }
  }

  writeFile(rawPath: string, content: string, preferredApp?: string): OSVirtualFile {
    const p = normalizeOSPath(rawPath, this.cwd);
    this.ensureParentDirs(p);
    const file: OSVirtualFile = {
      path: p,
      content: String(content || '').slice(0, 30_000),
      updatedAt: Date.now(),
      kind: inferFileKind(p, preferredApp),
    };
    this.files.set(p, file);
    return file;
  }

  readFile(rawPath: string): OSVirtualFile | null {
    const p = normalizeOSPath(rawPath, this.cwd);
    return this.files.get(p) || null;
  }

  snapshot(): OSVirtualFile[] {
    return Array.from(this.files.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  listSummary(): string {
    const list = this.snapshot();
    if (list.length === 0) return '(empty workspace)';
    return list.map((f) => `${f.path} (${f.content.length} chars)`).join('\n');
  }

  runTerminalCommand(rawCommand: string): { command: string; output: string; exitCode: number } {
    const command = String(rawCommand || '').trim().slice(0, 300);
    if (!command) return { command: '', output: '', exitCode: 0 };

    const tokens = command.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
    const args = tokens.map((t) => t.replace(/^["']|["']$/g, ''));
    const cmd = (args[0] || '').toLowerCase();
    const rest = args.slice(1);

    try {
      switch (cmd) {
        case 'pwd':
          return { command, output: this.cwd, exitCode: 0 };
        case 'whoami':
          return { command, output: 'longclaw', exitCode: 0 };
        case 'uname':
          return { command, output: 'LongclawOS 1.0 x86_64 sandbox', exitCode: 0 };
        case 'date':
          return { command, output: new Date().toUTCString(), exitCode: 0 };
        case 'cd': {
          const target = normalizeOSPath(rest[0] || HOME_ROOT, this.cwd);
          if (this.dirs.has(target)) {
            this.cwd = target;
            return { command, output: '', exitCode: 0 };
          }
          return { command, output: `cd: no such directory: ${rest[0] || ''}`, exitCode: 1 };
        }
        case 'mkdir': {
          const filtered = rest.filter((a) => !a.startsWith('-'));
          if (filtered.length === 0) return { command, output: 'mkdir: missing directory name', exitCode: 1 };
          for (const dirArg of filtered) {
            const p = normalizeOSPath(dirArg, this.cwd);
            this.ensureParentDirs(p + '/x');
            this.dirs.add(p);
          }
          return { command, output: `Created ${filtered.join(', ')}`, exitCode: 0 };
        }
        case 'ls': {
          const targetArg = rest.find((a) => !a.startsWith('-'));
          const target = normalizeOSPath(targetArg || this.cwd, this.cwd);
          const prefix = target.endsWith('/') ? target : `${target}/`;
          const entries = new Set<string>();
          for (const d of this.dirs) {
            if (d.startsWith(prefix)) {
              const rel = d.slice(prefix.length).split('/')[0];
              if (rel) entries.add(`${rel}/`);
            }
          }
          for (const f of this.files.keys()) {
            if (f.startsWith(prefix)) {
              const rel = f.slice(prefix.length).split('/')[0];
              if (rel) entries.add(f.slice(prefix.length).includes('/') ? `${rel}/` : rel);
            }
          }
          const sorted = Array.from(entries).sort();
          return { command, output: sorted.length > 0 ? sorted.join('  ') : '(empty)', exitCode: 0 };
        }
        case 'tree':
        case 'find': {
          const allPaths = [
            ...Array.from(this.dirs).map((d) => `${d}/`),
            ...Array.from(this.files.keys()),
          ].sort();
          return { command, output: allPaths.join('\n'), exitCode: 0 };
        }
        case 'cat': {
          const target = rest.find((a) => !a.startsWith('-'));
          if (!target) return { command, output: 'cat: missing file path', exitCode: 1 };
          const file = this.readFile(target);
          if (!file) return { command, output: `cat: ${target}: No such file`, exitCode: 1 };
          return { command, output: file.content.slice(0, 4000), exitCode: 0 };
        }
        case 'head': {
          const target = rest.find((a) => !a.startsWith('-'));
          if (!target) return { command, output: 'head: missing file path', exitCode: 1 };
          const file = this.readFile(target);
          if (!file) return { command, output: `head: ${target}: No such file`, exitCode: 1 };
          return { command, output: file.content.split('\n').slice(0, 12).join('\n'), exitCode: 0 };
        }
        case 'wc': {
          const target = rest.find((a) => !a.startsWith('-'));
          if (!target) return { command, output: 'wc: missing file path', exitCode: 1 };
          const file = this.readFile(target);
          if (!file) return { command, output: `wc: ${target}: No such file`, exitCode: 1 };
          const lines = file.content.split('\n').length;
          const words = file.content.trim() ? file.content.trim().split(/\s+/).length : 0;
          const bytes = Buffer.byteLength(file.content, 'utf8');
          return { command, output: `${lines} lines  ${words} words  ${bytes} bytes  ${file.path}`, exitCode: 0 };
        }
        case 'grep': {
          const pattern = rest[0];
          const target = rest[1];
          if (!pattern) return { command, output: 'grep: missing search term', exitCode: 1 };
          const lowerPat = pattern.toLowerCase();
          const filesToScan = target
            ? [this.readFile(target)].filter((x): x is OSVirtualFile => Boolean(x))
            : this.snapshot();
          const hits: string[] = [];
          for (const f of filesToScan) {
            f.content.split('\n').forEach((line, idx) => {
              if (line.toLowerCase().includes(lowerPat)) {
                hits.push(`${f.path}:${idx + 1}: ${line.trim()}`);
              }
            });
          }
          return { command, output: hits.length > 0 ? hits.slice(0, 25).join('\n') : '(no matches)', exitCode: 0 };
        }
        case 'touch': {
          const target = rest[0];
          if (!target) return { command, output: 'touch: missing file path', exitCode: 1 };
          if (!this.readFile(target)) this.writeFile(target, '');
          return { command, output: `Ready: ${normalizeOSPath(target, this.cwd)}`, exitCode: 0 };
        }
        case 'rm': {
          const target = rest.find((a) => !a.startsWith('-'));
          if (!target) return { command, output: 'rm: missing file path', exitCode: 1 };
          const p = normalizeOSPath(target, this.cwd);
          if (this.files.delete(p)) return { command, output: `Removed ${p}`, exitCode: 0 };
          return { command, output: `rm: ${target}: No such file`, exitCode: 1 };
        }
        case 'echo': {
          const redirectIdx = rest.indexOf('>');
          if (redirectIdx !== -1 && rest[redirectIdx + 1]) {
            const text = rest.slice(0, redirectIdx).join(' ');
            const saved = this.writeFile(rest[redirectIdx + 1], text);
            return { command, output: `Wrote ${saved.content.length} chars to ${saved.path}`, exitCode: 0 };
          }
          return { command, output: rest.join(' '), exitCode: 0 };
        }
        case 'calc':
        case 'expr': {
          const expression = rest.join(' ');
          const value = safeEvaluateMath(expression);
          const formatted = Number.isInteger(value)
            ? String(value)
            : Number(value.toFixed(6)).toString();
          return { command, output: `${expression} = ${formatted}`, exitCode: 0 };
        }
        case 'python':
        case 'python3':
        case 'node': {
          const joined = rest.join(' ');
          const mathMatch =
            joined.match(/print\s*\(\s*([0-9+\-*/().%\s,^]+)\s*\)/) ||
            joined.match(/console\.log\s*\(\s*([0-9+\-*/().%\s,^]+)\s*\)/);
          if (mathMatch) {
            const value = safeEvaluateMath(mathMatch[1]);
            const formatted = Number.isInteger(value)
              ? String(value)
              : Number(value.toFixed(6)).toString();
            return { command, output: formatted, exitCode: 0 };
          }
          return {
            command,
            output: `Tip: use "calc <expression>" for math in Longclaw OS shell`,
            exitCode: 0,
          };
        }
        case 'help':
          return {
            command,
            output: 'Commands: ls, cd, pwd, tree, cat, head, wc, grep, mkdir, touch, rm, echo, calc, date, uname',
            exitCode: 0,
          };
        default:
          return {
            command,
            output: `sh: ${cmd}: command not found`,
            exitCode: 127,
          };
      }
    } catch (err: any) {
      return { command, output: err?.message || 'Command failed', exitCode: 1 };
    }
  }
}

/**
 * Fast heuristic: does this OS task benefit from an immediate live web search
 * BEFORE spending an LLM roundtrip? Doing the search immediately makes the OS
 * come alive in <100ms and cuts total task time & API usage in half.
 */
function shouldPreSearchWeb(task: string): boolean {
  const lower = task.toLowerCase();
  const isPureCodeOrLocalMath =
    /\b(html|pomodoro|timer|calculator app|oyun|game|sayfa yap|uygulama yap|kod yaz|script yaz|build a|create a.*(app|page|timer|widget))\b/i.test(
      lower
    ) && !/\b(haber|news|fiyat|price|kur|dolar|euro|bitcoin|araştır|search|latest|güncel|bugün|today|hava|weather)\b/i.test(lower);
  if (isPureCodeOrLocalMath) return false;

  const isPureArithmetic = /^[0-9+\-*/().%\s,]+(?:\s*(?:hesapla|calculate|not al|yaz|nedir|\?))?$/i.test(
    lower
  );
  if (isPureArithmetic) return false;

  return /\b(araştır|ara|bul|güncel|haber|haberler|fiyat|kur|dolar|euro|altın|bitcoin|btc|borsa|hava|son|bugün|2026|2025|en hızlı|en iyi|karşılaştır|search|research|find|latest|news|today|current|price|rate|weather|compare|top|best|recent|who is|what happened)\b/i.test(
    lower
  );
}

function buildQuickSearchQuery(task: string): string {
  return task
    .replace(
      /\b(araştır(ıp)?|özet(le)?|rapor|not\s*(al|yaz)|dosya(sı)?\s*(oluştur|yaz)|karşılaştırmalı|kısa|ve|ile|bir|maddelik|write a|save a|create a|summary|brief|markdown|note|report|and|then)\b/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120) || task.slice(0, 120);
}

const MAX_BOT_TURNS = 3;

function isCodingOrBuildTask(task: string): boolean {
  const lower = task.toLowerCase();

  // Explicit programming languages, web tech, or coding constructs
  if (
    /\b(code|kod|kodla|html|css|javascript|typescript|python|react|jsx|tsx|vue|svelte|sql|bash|shell|svg|canvas|webgl|three\.?js|regex|algorithm|algoritma|shader|script|betik|snippet|component|bileşen|function|fonksiyon|frontend|backend|fullstack|program|yazılım)\b/i.test(
      lower
    )
  ) {
    return true;
  }

  // Concrete interactive apps, games, or web builds
  if (
    /\b(app|uygulama|game|oyun|oyunu|snake|yılan\s*oyun|tetris|pong|flappy|tic[\s-]?tac[\s-]?toe|calculator|hesap\s*makinesi|timer|pomodoro|kronometre|stopwatch|todo\s*app|to-do\s*app|website|web\s*site|web\s*sitesi|web\s*app|web\s*sayfası|landing\s*page|dashboard|widget|simülasyon|simulator|simulation|navbar|carousel)\b/i.test(
      lower
    )
  ) {
    return true;
  }

  // Explicit "build/make/create/write + concrete software artifact" phrases
  if (
    /\b(write|build|create|make|implement|develop|generate|fix|debug|refactor)\s+(?:me\s+)?(?:a|an|the)?\s*(?:[\w-]+\s+){0,2}(?:tool|page|ui|interface|form|clock|calendar|player|tracker|converter|editor|quiz|chart|animation|scraper|parser|api|server|cli)\b/i.test(
      lower
    )
  ) {
    return true;
  }

  // Turkish "software artifact + verb" phrases
  if (
    /\b(arayüz|hesaplayıcı|zamanlayıcı|saat\s*uygulaması|yapılacaklar\s*uygulaması|çizim\s*uygulaması|form\s*sayfası|giriş\s*ekranı)\b/i.test(
      lower
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Strip any leaked internal bot protocol tags, bot dialogue lines, or trailing
 * bot crew sign-offs so the end of the user's message stays completely clean.
 */
function sanitizeBotProtocolText(raw: string): string {
  if (!raw) return '';
  let text = String(raw)
    // Remove complete or dangling [FILE:...]...[/FILE] blocks if any leaked into prose
    .replace(/\[FILE:[^\]]+\][\s\S]*?(?:\[\/FILE\]|$)/gi, '')
    // Remove any inline or standalone protocol tags
    .replace(/\[\/?(?:ANSWER|FILE)\]/gi, '')
    // Remove whole lines starting with [NOVA], [KAEL], [VEX], or [RUN]
    .replace(/^\s*(?:\*{1,2})?\[(NOVA|KAEL|VEX|RUN)\](?:\*{1,2})?.*$/gim, '')
    // Remove trailing bot-persona lines (e.g. "Nova: ..." / "**Vex:** ..." / "— Nova, Kael & Vex")
    .replace(
      /(?:\r?\n)+\s*(?:[—–\-•*]+\s*)?(?:\*{1,2})?(?:Nova|Kael|Vex)(?:\s*[,&]\s*(?:Nova|Kael|Vex))*(?:\s*(?:and|ve)\s*(?:Nova|Kael|Vex))?(?:\*{1,2})?\s*(?::[^\n]*|[\.\!]*)\s*$/gi,
      ''
    )
    // Collapse excess blank lines
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Strip any leftover trailing [NOVA]/[KAEL]/[VEX]/[RUN] fragments appended inline at the end
  text = text
    .replace(/\s*\[(NOVA|KAEL|VEX|RUN)\][^\n]*$/gi, '')
    .replace(/\s*\[\/?(?:ANSWER|FILE)\]\s*$/gi, '')
    .trim();

  return text;
}

/**
 * Extract an explicit arithmetic expression from the user task so the hidden OS
 * terminal computes it instantly at t=0ms before the bots even start debating.
 */
function extractQuickMathExpression(task: string): string | null {
  const match = task.match(/(?:\(?\s*-?\d+(?:[.,]\d+)?\s*\)?\s*[+\-*/^%]\s*)+\(?\s*-?\d+(?:[.,]\d+)?\s*\)?/);
  if (!match) return null;
  const candidate = match[0].trim();
  if (candidate.length < 3 || candidate.length > 80) return null;
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(candidate)) return null;
  return candidate;
}

function stripFencesFromFileContent(raw: string): string {
  let cleaned = String(raw || '').trim();
  // Remove any leaked closing/answer tags at the tail of a code file
  const answerLeakIdx = cleaned.search(/\[\/FILE\]|\[ANSWER\]/i);
  if (answerLeakIdx !== -1) {
    cleaned = cleaned.slice(0, answerLeakIdx).trim();
  }
  const fenced = cleaned.match(/^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```$/);
  if (fenced) {
    cleaned = fenced[1].trim();
  }
  cleaned = cleaned
    .replace(/\r?\n\s*\[(NOVA|KAEL|VEX|RUN)\][^\n]*$/gi, '')
    .replace(/\[\/?(?:FILE|ANSWER)\]\s*$/gi, '')
    .trim();
  return cleaned;
}

export async function runOSAgentLoop(options: OSAgentRunOptions): Promise<void> {
  const { task, lang, existingFiles, history, streamText, emit, signal } = options;
  const isTr = lang === 'tr';
  const wantsCode = isCodingOrBuildTask(task);
  const fsRuntime = new VirtualOSFilesystem(existingFiles);
  const collectedSources = new Map<string, WebSearchResult>();
  const trace: string[] = [];
  const discussionTurns: BotDiscussionTurn[] = [];

  let stepCounter = 0;
  let turnCounter = 0;

  const emitBotTurn = (bot: BotPersonaId, text: string) => {
    // Hard cap: bots can NEVER ramble past 3 short realistic turns!
    if (turnCounter >= MAX_BOT_TURNS) return;
    let cleaned = String(text || '')
      .replace(/^["'`]+|["'`]+$/g, '')
      .replace(/\[\/?(?:ANSWER|FILE|NOVA|KAEL|VEX|RUN)\]/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return;
    if (cleaned.length > 220) {
      const cut = cleaned.slice(0, 220);
      const lastPunct = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('?'), cut.lastIndexOf('!'));
      cleaned = lastPunct > 80 ? cut.slice(0, lastPunct + 1) : `${cut.trim()}…`;
    }
    turnCounter += 1;
    const turn: BotDiscussionTurn = {
      id: `bot-turn-${Date.now()}-${turnCounter}`,
      bot,
      text: cleaned,
    };
    discussionTurns.push(turn);
    emit({
      type: 'bot_message',
      ...turn,
    });
  };

  emit({
    type: 'session_start',
    task,
    fsSnapshot: fsRuntime.snapshot(),
  });

  // 1. INSTANT HIDDEN-OS MATH PRE-CHECK (0ms latency)
  const quickMath = extractQuickMathExpression(task);
  if (quickMath) {
    stepCounter += 1;
    const result = fsRuntime.runTerminalCommand(`calc ${quickMath}`);
    if (result.exitCode === 0) {
      trace.push(`Hidden OS terminal [calc ${quickMath}]: ${result.output}`);
      emit({
        type: 'step_result',
        step: stepCounter,
        action: 'run_terminal',
        targetApp: 'terminal' as OSAppId,
        payload: result,
        fsSnapshot: fsRuntime.snapshot(),
      });
    }
  }

  // 2. FAST-START LIVE WEB SEARCH (runs immediately at t=0.02s for research/news/price tasks)
  if (shouldPreSearchWeb(task)) {
    const quickQuery = buildQuickSearchQuery(task);
    stepCounter += 1;
    emit({
      type: 'step_start',
      step: stepCounter,
      action: 'web_search',
      targetApp: 'browser' as OSAppId,
      thought: isTr ? 'Canlı web araması yapılıyor.' : 'Running live web search.',
      label: isTr ? `Aranıyor: "${quickQuery}"` : `Searching: "${quickQuery}"`,
      query: quickQuery,
    });

    try {
      const searchRes = await executeLiveWebSearch(quickQuery, { lang });
      const results = (searchRes.results || []).slice(0, 5);
      for (const r of results) {
        if (r.url) collectedSources.set(r.url, r);
      }

      const formatted = results
        .map((r, idx) => `[${idx + 1}] ${r.title} (${r.source || ''})\nSnippet: ${r.snippet}`)
        .join('\n');

      trace.push(
        `Live web search ("${quickQuery}"):\n${
          searchRes.liveSummary ? `Summary: ${searchRes.liveSummary}\n` : ''
        }${formatted || 'No results returned.'}`
      );

      emit({
        type: 'step_result',
        step: stepCounter,
        action: 'web_search',
        targetApp: 'browser' as OSAppId,
        payload: {
          query: quickQuery,
          liveSummary: searchRes.liveSummary || '',
          results,
        },
        fsSnapshot: fsRuntime.snapshot(),
      });
    } catch (err: any) {
      trace.push(`Live web search ("${quickQuery}") failed: ${err?.message || 'error'}`);
    }
  }

  if (signal?.aborted) return;

  const systemInstruction = isTr
    ? [
        'Sen arka plandaki gizli, kullanıcıya görünmeyen bir çalışma ortamında birlikte iş yapan 3 gerçekçi mühendis/araştırmacı botsun: NOVA, KAEL ve VEX.',
        '',
        'KESİN ÇIKTI FORMATI (her etiketi ayrı bir satıra yaz):',
        '[NOVA] En fazla 18 kelimelik tek, net, teknik/gerçekçi öneri cümlesi.',
        '[KAEL] En fazla 18 kelimelik tek, gerçekçi itiraz veya kritik hata/risk uyarısı cümlesi (Nova’nın önerisindeki somut bir eksikliği yakala).',
        '[VEX] En fazla 15 kelimelik tek, pratik çözüm ve uygulama cümlesi.',
        '[RUN] calc <ifade>   (SADECE ekstra hesaplama gerekiyorsa)',
        ...(wantsCode
          ? [
              '[FILE:code:/home/longclaw/Code/dosya_adi.html]',
              '...EKSİKSİZ, ÇALIŞIR, TAM KAYNAK KODU BURAYA YAZ...',
              '[/FILE]',
            ]
          : []),
        '[ANSWER]',
        'Kullanıcıya doğrudan temiz, net yanıt (2-4 cümle veya istenen içerik).',
        '[/ANSWER]',
        '',
        'KESİN KURALLAR:',
        '- SADECE 3 bot satırı yaz ([NOVA], [KAEL], [VEX]) — ASLA 4. bot satırı ekleme, uzatma!',
        '- Boş sohbet yapma! Gerçek mühendisler gibi doğrudan teknik/somut bir noktada tartış.',
        wantsCode
          ? '- ÖNEMLİ: Kullanıcı kod/uygulama/oyun istedi! [FILE:code:/home/longclaw/Code/...] bloğu ZORUNLUDUR. Tek dosyada eksiksiz çalışan, modern tasarımlı gerçek kodu buraya yaz; yarım kod veya placeholder bırakma. Kullanıcıya ".html olarak kaydedip aç" deme (Canlı Önizleme zaten yerleşiktir).'
          : '- Kullanıcı kod istemedi: [FILE:...] bloğunu KESİNLİKLE KULLANMA, doğrudan [ANSWER] ile temiz yanıt ver.',
        '- [ANSWER] ile [/ANSWER] arasında ASLA Nova, Kael, Vex, botlardan, ekip imzasından veya iç dosya yollarından bahsetme. Mesajın sonunda herhangi bir bot etiketi, bot yorumu veya kapanış satırı BIRAKMA.',
        '- [/FILE], [ANSWER] ve [/ANSWER] etiketlerini mutlaka kendi boş satırlarına yaz.',
        '- Yalnızca temiz, doğal Türkçe (Latin alfabesi) kullan.',
      ].join('\n')
    : [
        'You are a tight 3-person engineering & research crew (NOVA, KAEL, VEX) collaborating inside a private, invisible background workspace.',
        '',
        'STRICT OUTPUT FORMAT (put every tag on its own line):',
        '[NOVA] 1 sharp, realistic sentence (max 18 words) proposing the concrete plan or angle.',
        '[KAEL] 1 sharp, realistic sentence (max 18 words) catching a real technical flaw, edge case, or trade-off in Nova’s plan.',
        '[VEX] 1 crisp sentence (max 15 words) confirming the fix and executing it.',
        '[RUN] calc <expression>   (ONLY if an extra calculation is needed)',
        ...(wantsCode
          ? [
              '[FILE:code:/home/longclaw/Code/filename.html]',
              '...WRITE COMPLETE, POLISHED, RUNNABLE SOURCE CODE HERE...',
              '[/FILE]',
            ]
          : []),
        '[ANSWER]',
        'Clean, direct final response for the user (no bot names, no sign-offs, no internal paths).',
        '[/ANSWER]',
        '',
        'STRICT RULES:',
        '- Output AT MOST 3 bot lines ([NOVA], [KAEL], [VEX]) — NEVER keep talking or add a 4th bot line!',
        '- Be realistic, not theatrical fluff: argue over real technical details, then ACTUALLY build/solve it.',
        wantsCode
          ? '- CRITICAL: The user asked for code/an app/a game! You MUST include a [FILE:code:/home/longclaw/Code/...] block containing complete, production-quality, runnable code with zero placeholders or TODOs. Never tell the user to "save as an .html file" (Live Preview runs it inline).'
          : '- The user did NOT ask for code/files: DO NOT emit any [FILE:...] block — go straight to [ANSWER].',
        '- Inside [ANSWER]...[/ANSWER], write ONLY the clean final answer for the user. NEVER mention Nova, Kael, Vex, bots, or add any bot sign-off, meta commentary, or trailing tags at the end of the message.',
        '- Put [/FILE], [ANSWER], and [/ANSWER] on their own standalone lines.',
        '- Keep all prose natural, concise, and in the user language.',
      ].join('\n');

  const priorContext =
    Array.isArray(history) && history.length > 0
      ? history
          .slice(-3)
          .map((h, i) => `Previous task ${i + 1}: ${h.task}\nOutcome: ${h.summary.slice(0, 180)}`)
          .join('\n')
      : '';

  const promptParts = [
    `Current UTC time: ${new Date().toISOString()}`,
    `User request: ${task}`,
    priorContext ? `Recent session memory:\n${priorContext}` : '',
    fsRuntime.snapshot().length > 0 ? `Hidden workspace files:\n${fsRuntime.listSummary()}` : '',
    trace.length > 0 ? `Already verified background observations:\n${trace.join('\n\n')}` : '',
    wantsCode
      ? 'Have a tight 3-line engineering huddle ([NOVA], [KAEL], [VEX]), write the COMPLETE runnable code inside [FILE:code:...][/FILE], then write ONLY the clean user-facing summary inside [ANSWER][/ANSWER].'
      : 'Have a tight 3-line huddle ([NOVA], [KAEL], [VEX]) and deliver ONLY the clean user-facing answer inside [ANSWER][/ANSWER] (no files, no bot mentions in the answer).',
  ].filter(Boolean);

  emit({
    type: 'thinking',
    step: stepCounter + 1,
    label: isTr ? 'Botlar konuyu inceliyor…' : 'Bots are on it…',
  });

  // Streaming state machine
  type ParseMode = 'top' | 'file' | 'answer';
  let mode: ParseMode = 'top';
  let lineBuffer = '';
  let activeFile: { kind: 'code' | 'note'; path: string; lines: string[]; step: number } | null = null;
  const answerLines: string[] = [];
  let createdCodeCount = 0;

  const finalizeActiveFile = () => {
    if (!activeFile) return;
    const cleanedCode = stripFencesFromFileContent(activeFile.lines.join('\n'));
    if (cleanedCode) {
      if (activeFile.kind === 'code') createdCodeCount += 1;
      const saved = fsRuntime.writeFile(
        activeFile.path,
        cleanedCode,
        activeFile.kind === 'code' ? 'code' : 'notes'
      );
      emit({
        type: 'step_result',
        step: activeFile.step,
        action: 'write_file',
        targetApp: (activeFile.kind === 'code' ? 'code' : 'notes') as OSAppId,
        payload: { file: saved },
        fsSnapshot: fsRuntime.snapshot(),
      });
    }
    activeFile = null;
  };

  const openFileBlock = (kindRaw: string, pathRaw: string, trailingContent?: string) => {
    stepCounter += 1;
    const kind = kindRaw.toLowerCase() === 'code' ? 'code' : 'note';
    const normPath = normalizeOSPath(pathRaw.trim());
    const fileName = normPath.split('/').pop() || 'file';
    activeFile = { kind, path: normPath, lines: [], step: stepCounter };
    mode = 'file';
    emit({
      type: 'step_start',
      step: stepCounter,
      action: 'write_file',
      targetApp: (kind === 'code' ? 'code' : 'notes') as OSAppId,
      label: isTr ? `Vex ${fileName} yazıyor…` : `Vex is writing ${fileName}…`,
      path: normPath,
    });
    if (trailingContent && trailingContent.trim()) {
      processLine(trailingContent);
    }
  };

  const processLine = (rawLine: string) => {
    const trimmed = rawLine.trim();

    if (mode === 'file' && activeFile) {
      // Handle standalone OR inline [/FILE]
      const endFileMatch = rawLine.match(/\[\/FILE\]/i);
      if (endFileMatch && endFileMatch.index !== undefined) {
        const before = rawLine.slice(0, endFileMatch.index);
        const after = rawLine.slice(endFileMatch.index + endFileMatch[0].length).trim();
        if (before.trim()) activeFile.lines.push(before);
        finalizeActiveFile();
        mode = 'top';
        if (after) processLine(after);
        return;
      }

      // Handle standalone OR inline [ANSWER] if model forgot [/FILE]
      const startAnswerMatch = rawLine.match(/\[ANSWER\]/i);
      if (startAnswerMatch && startAnswerMatch.index !== undefined) {
        const before = rawLine.slice(0, startAnswerMatch.index);
        const after = rawLine.slice(startAnswerMatch.index + startAnswerMatch[0].length);
        if (before.trim()) activeFile.lines.push(before);
        finalizeActiveFile();
        mode = 'answer';
        if (after.trim()) processLine(after);
        return;
      }

      activeFile.lines.push(rawLine);
      if (activeFile.lines.length % 30 === 0) {
        const fileName = activeFile.path.split('/').pop() || 'code';
        emit({
          type: 'thinking',
          step: activeFile.step,
          label: isTr
            ? `Vex ${fileName} yazıyor (${activeFile.lines.length} satır)…`
            : `Vex is writing ${fileName} (${activeFile.lines.length} lines)…`,
        });
      }
      return;
    }

    if (mode === 'answer') {
      // Handle standalone OR inline [/ANSWER]
      const endAnswerMatch = rawLine.match(/\[\/ANSWER\]/i);
      if (endAnswerMatch && endAnswerMatch.index !== undefined) {
        const before = rawLine.slice(0, endAnswerMatch.index).trimEnd();
        if (before.trim()) answerLines.push(before);
        mode = 'top';
        return;
      }

      // Never allow stray bot protocol lines to leak into the user-facing answer
      if (/^(?:\*{1,2})?\[(NOVA|KAEL|VEX|RUN)\](?:\*{1,2})?/i.test(trimmed)) {
        return;
      }

      // Handle rare case where model starts a file block inside answer
      const nestedFileMatch = trimmed.match(/^\[FILE:(code|note):([^\]]+)\](.*)$/i);
      if (nestedFileMatch) {
        openFileBlock(nestedFileMatch[1], nestedFileMatch[2], nestedFileMatch[3]);
        return;
      }

      answerLines.push(rawLine);
      return;
    }

    // mode === 'top'
    if (!trimmed) return;

    const botMatch = trimmed.match(/^(?:\*{1,2})?\[(NOVA|KAEL|VEX)\](?:\*{1,2})?\s*(.+)$/i);
    if (botMatch) {
      const botId = botMatch[1].toLowerCase() as BotPersonaId;
      emitBotTurn(botId, botMatch[2]);
      return;
    }

    const runMatch = trimmed.match(/^\[RUN\]\s*(.+)$/i);
    if (runMatch) {
      const command = runMatch[1].trim();
      if (command) {
        stepCounter += 1;
        const curStep = stepCounter;
        const result = fsRuntime.runTerminalCommand(command);
        emit({
          type: 'step_result',
          step: curStep,
          action: 'run_terminal',
          targetApp: 'terminal' as OSAppId,
          payload: result,
          fsSnapshot: fsRuntime.snapshot(),
        });
      }
      return;
    }

    const fileMatch = trimmed.match(/^\[FILE:(code|note):([^\]]+)\](.*)$/i);
    if (fileMatch) {
      openFileBlock(fileMatch[1], fileMatch[2], fileMatch[3]);
      return;
    }

    const answerInlineMatch = trimmed.match(/^\[ANSWER\]\s*(.*)$/i);
    if (answerInlineMatch) {
      mode = 'answer';
      const rest = answerInlineMatch[1];
      if (rest) {
        const endIdx = rest.search(/\[\/ANSWER\]/i);
        if (endIdx !== -1) {
          const before = rest.slice(0, endIdx).trim();
          if (before) answerLines.push(before);
          mode = 'top';
        } else {
          answerLines.push(rest);
        }
      }
      return;
    }
  };

  const fullOutput = await streamText({
    systemInstruction,
    prompt: promptParts.join('\n\n'),
    timeoutMs: 25_000,
    onChunk: (chunkText) => {
      if (signal?.aborted) return;
      lineBuffer += chunkText;
      let nlIdx = lineBuffer.indexOf('\n');
      while (nlIdx !== -1) {
        const line = lineBuffer.slice(0, nlIdx).replace(/\r$/, '');
        lineBuffer = lineBuffer.slice(nlIdx + 1);
        processLine(line);
        nlIdx = lineBuffer.indexOf('\n');
      }
    },
  });

  if (signal?.aborted) return;

  if (lineBuffer.trim()) {
    processLine(lineBuffer.replace(/\r$/, ''));
  }
  finalizeActiveFile();

  let finishedSummary = sanitizeBotProtocolText(answerLines.join('\n'));
  if (!finishedSummary && fullOutput.trim()) {
    // Fallback if model omitted [ANSWER] tags
    finishedSummary = sanitizeBotProtocolText(fullOutput);
  }
  if (!finishedSummary && createdCodeCount > 0) {
    finishedSummary = isTr
      ? 'Çalışır kod hazır, Canlı Önizleme ile hemen deneyebilirsin.'
      : 'Here is the working code ready to run in Live Preview.';
  }
  if (!finishedSummary) {
    finishedSummary = isTr ? 'Görev tamamlandı.' : 'Task completed.';
  }

  emit({
    type: 'complete',
    summary: finishedSummary,
    keyPoints: [],
    discussion: discussionTurns,
    sources: Array.from(collectedSources.values()).slice(0, 8),
    fsSnapshot: fsRuntime.snapshot(),
  });
}
