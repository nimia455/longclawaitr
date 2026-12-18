export interface ExtractedCodeBlock {
  index: number;
  language: string;
  code: string;
}

const PREVIEWABLE_LANGUAGES = new Set([
  'html',
  'htm',
  'svg',
  'jsx',
  'tsx',
  'react',
  'javascript',
  'js',
  'typescript',
  'ts',
  'css',
  'json',
  'markdown',
  'md',
  'mermaid',
]);

export function normalizeCodeLanguage(rawLang: string, code: string): string {
  const clean = (rawLang || '').trim().toLowerCase();
  if (clean) {
    if (clean === 'htm') return 'html';
    if (clean === 'js') return 'javascript';
    if (clean === 'ts') return 'typescript';
    if (clean === 'md') return 'markdown';
    return clean;
  }

  const trimmed = code.trim();
  if (/^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) {
    return 'html';
  }
  if (/^<svg[\s>]/i.test(trimmed)) {
    return 'svg';
  }
  if (
    /^import\s+.*from\s+['"]react['"]/m.test(trimmed) ||
    /export\s+default\s+function\s+[A-Z]/.test(trimmed)
  ) {
    return 'jsx';
  }
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {}
  }
  return '';
}

export function isPreviewableCode(rawLang: string, code: string): boolean {
  if (!code || !code.trim()) return false;
  const lang = normalizeCodeLanguage(rawLang, code);
  return PREVIEWABLE_LANGUAGES.has(lang);
}

export function extractCodeBlocks(markdown: string): ExtractedCodeBlock[] {
  if (!markdown) return [];
  const blocks: ExtractedCodeBlock[] = [];
  const regex = /```([^\n`]*)\n?([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(markdown)) !== null) {
    const rawLang = (match[1] || '').trim();
    const code = match[2] || '';
    const language = normalizeCodeLanguage(rawLang, code);
    blocks.push({ index: idx++, language, code });
  }
  return blocks;
}

export function getSiblingWebAssets(
  markdown: string,
  targetBlockIndex: number
): { siblingCss: string; siblingJs: string } {
  const blocks = extractCodeBlocks(markdown);
  const cssParts: string[] = [];
  const jsParts: string[] = [];

  for (const b of blocks) {
    if (b.index === targetBlockIndex) continue;
    if (b.language === 'css') cssParts.push(b.code);
    if (b.language === 'javascript') jsParts.push(b.code);
  }

  return {
    siblingCss: cssParts.join('\n\n'),
    siblingJs: jsParts.join('\n\n'),
  };
}

function safeJsonEmbed(val: unknown): string {
  return JSON.stringify(val).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

const SANDBOX_CSP_META = `<meta http-equiv="Content-Security-Policy" content="form-action 'none'; base-uri 'none';" />`;

function buildBridgeScript(runId: string): string {
  return `<script>
(function() {
  var RUN_ID = ${safeJsonEmbed(runId)};
  try {
    window.parent.postMessage({ source: 'longclaw-preview', runId: RUN_ID, type: 'ready' }, '*');
  } catch (e) {}
  function serializeArg(arg) {
    if (arg === undefined) return 'undefined';
    if (arg === null) return 'null';
    if (typeof arg === 'string') return arg;
    if (typeof arg === 'number' || typeof arg === 'boolean') return String(arg);
    if (arg instanceof Error) return arg.stack || (arg.name + ': ' + arg.message);
    if (arg && typeof arg === 'object' && arg.nodeType === 1) {
      var t = (arg.tagName || 'el').toLowerCase();
      var idStr = arg.id ? '#' + arg.id : '';
      return '<' + t + idStr + '>';
    }
    try {
      return JSON.stringify(arg, null, 2);
    } catch (e) {
      return String(arg);
    }
  }
  function send(type, level, args) {
    try {
      window.parent.postMessage({
        source: 'longclaw-preview',
        runId: RUN_ID,
        type: type,
        level: level,
        text: Array.prototype.map.call(args, serializeArg).join(' ')
      }, '*');
    } catch (e) {}
  }
  ['log', 'info', 'warn', 'error'].forEach(function(level) {
    var orig = console[level];
    console[level] = function() {
      send('console', level, arguments);
      if (orig) orig.apply(console, arguments);
    };
  });
  var origClear = console.clear;
  console.clear = function() {
    try {
      window.parent.postMessage({ source: 'longclaw-preview', runId: RUN_ID, type: 'console-clear' }, '*');
    } catch (e) {}
    if (origClear) origClear.apply(console, arguments);
  };
  window.addEventListener('error', function(e) {
    var msg = e && (e.message || (e.error && e.error.message)) || 'Runtime error';
    if (e && e.lineno) msg += ' (line ' + e.lineno + ')';
    send('error', 'error', [msg]);
  });
  window.addEventListener('unhandledrejection', function(e) {
    var reason = e && e.reason ? (e.reason.message || String(e.reason)) : 'Unhandled promise rejection';
    send('error', 'error', [reason]);
  });

  // Prevent opaque-origin SecurityError in snippets that call history.pushState/replaceState
  try {
    var noopHistory = function() {};
    window.history.pushState = noopHistory;
    window.history.replaceState = noopHistory;
  } catch (e) {}

  // Never allow broken or unhandled <form> submissions to navigate the sandbox to the host app
  document.addEventListener('submit', function(e) {
    if (!e.defaultPrevented) {
      e.preventDefault();
      send('console', 'info', ['Form submission was handled inside the preview sandbox.']);
    }
  }, false);

  try {
    var origFormSubmit = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function() {
      var evt = new Event('submit', { bubbles: true, cancelable: true });
      this.dispatchEvent(evt);
    };
    void origFormSubmit;
  } catch (e) {}

  // --- LongClaw Studio Visual Click-to-Edit Inspector & Live Console REPL ---
  var inspectEnabled = false;
  var hoverEl = null;
  var selectedEl = null;
  var hoverBox = null;
  var hoverLabel = null;
  var selectBox = null;

  function isOverlayNode(el) {
    return !!(el && el.getAttribute && el.getAttribute('data-lc-inspector') === '1');
  }

  function ensureOverlays() {
    if (!document.body) return;
    if (!hoverBox) {
      hoverBox = document.createElement('div');
      hoverBox.setAttribute('data-lc-inspector', '1');
      hoverBox.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483645;border:1.5px solid #A86244;background:rgba(168,98,68,0.08);border-radius:4px;display:none;transition:all 60ms ease-out;box-sizing:border-box;';
      document.body.appendChild(hoverBox);
    }
    if (!hoverLabel) {
      hoverLabel = document.createElement('div');
      hoverLabel.setAttribute('data-lc-inspector', '1');
      hoverLabel.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;background:#1C1B19;color:#FAF9F5;font:600 10.5px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;padding:3px 6px;border-radius:4px;white-space:nowrap;display:none;box-shadow:0 4px 12px rgba(0,0,0,0.22);';
      document.body.appendChild(hoverLabel);
    }
    if (!selectBox) {
      selectBox = document.createElement('div');
      selectBox.setAttribute('data-lc-inspector', '1');
      selectBox.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #A86244;background:rgba(168,98,68,0.06);border-radius:4px;display:none;box-sizing:border-box;box-shadow:0 0 0 1px rgba(255,255,255,0.65);';
      document.body.appendChild(selectBox);
    }
  }

  function rgbToHex(rgb) {
    if (!rgb || rgb === 'transparent' || rgb === 'rgba(0, 0, 0, 0)') return '';
    var m = rgb.match(/^rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/i);
    if (!m) return '';
    if (m[4] !== undefined && parseFloat(m[4]) === 0) return '';
    var toHex = function(n) {
      var h = Math.max(0, Math.min(255, parseInt(n, 10))).toString(16);
      return h.length === 1 ? '0' + h : h;
    };
    return '#' + toHex(m[1]) + toHex(m[2]) + toHex(m[3]);
  }

  function shortTagLabel(el) {
    if (!el || el.nodeType !== 1) return '';
    var tag = el.tagName.toLowerCase();
    var id = el.id ? '#' + el.id : '';
    var cls = '';
    if (!id && typeof el.className === 'string' && el.className.trim()) {
      var parts = el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2);
      if (parts.length) cls = '.' + parts.join('.');
    }
    return tag + id + cls;
  }

  function buildSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + CSS.escape(el.id);
    var parts = [];
    var cur = el;
    var depth = 0;
    while (cur && cur.nodeType === 1 && cur !== document.documentElement && depth < 5) {
      var tag = cur.tagName.toLowerCase();
      if (cur.id) {
        parts.unshift('#' + CSS.escape(cur.id));
        break;
      }
      var seg = tag;
      if (cur.parentElement) {
        var siblings = Array.prototype.filter.call(cur.parentElement.children, function(c) {
          return c.tagName === cur.tagName;
        });
        if (siblings.length > 1) {
          var idx = siblings.indexOf(cur) + 1;
          seg += ':nth-of-type(' + idx + ')';
        }
      }
      parts.unshift(seg);
      cur = cur.parentElement;
      depth++;
    }
    return parts.join(' > ');
  }

  function isSimpleTextElement(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'img' || tag === 'svg' || tag === 'canvas' || tag === 'video') return false;
    if (el.children.length === 0) return true;
    // Allow if only inline formatting children or zero element children
    var onlySimple = true;
    for (var i = 0; i < el.children.length; i++) {
      var cTag = el.children[i].tagName.toLowerCase();
      if (['span', 'strong', 'em', 'b', 'i', 'small', 'br'].indexOf(cTag) === -1) {
        onlySimple = false;
        break;
      }
    }
    return onlySimple && (el.innerText || '').trim().length > 0 && (el.innerText || '').trim().length <= 200;
  }

  function serializeElement(el) {
    var rect = el.getBoundingClientRect();
    var cs = window.getComputedStyle(el);
    var classes = typeof el.className === 'string'
      ? el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 8)
      : [];
    var rawText = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
    var snippet = '';
    try {
      snippet = (el.outerHTML || '').replace(/\\s+/g, ' ').slice(0, 320);
    } catch (e) {}
    var ancestors = [];
    var p = el.parentElement;
    while (p && p !== document.documentElement && ancestors.length < 4) {
      ancestors.unshift(shortTagLabel(p));
      p = p.parentElement;
    }
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      classes: classes,
      label: shortTagLabel(el),
      selector: buildSelector(el),
      text: rawText.slice(0, 160),
      isLeafText: isSimpleTextElement(el),
      outerHtmlSnippet: snippet,
      rect: { width: Math.round(rect.width), height: Math.round(rect.height) },
      computed: {
        color: rgbToHex(cs.color) || '#1C1B19',
        backgroundColor: rgbToHex(cs.backgroundColor) || '',
        fontSize: Math.round(parseFloat(cs.fontSize) || 14),
        fontWeight: cs.fontWeight || '400',
        borderRadius: Math.round(parseFloat(cs.borderRadius) || 0),
        padding: cs.padding || ''
      },
      hasParent: !!(el.parentElement && el.parentElement !== document.body && el.parentElement !== document.documentElement),
      ancestors: ancestors
    };
  }

  function positionBox(box, el) {
    if (!box || !el || !document.contains(el)) {
      if (box) box.style.display = 'none';
      return null;
    }
    var r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      box.style.display = 'none';
      return null;
    }
    box.style.display = 'block';
    box.style.left = r.left + 'px';
    box.style.top = r.top + 'px';
    box.style.width = r.width + 'px';
    box.style.height = r.height + 'px';
    return r;
  }

  function positionHover(el) {
    ensureOverlays();
    if (!inspectEnabled || !el || isOverlayNode(el) || el === document.documentElement || el === document.body) {
      if (hoverBox) hoverBox.style.display = 'none';
      if (hoverLabel) hoverLabel.style.display = 'none';
      return;
    }
    var r = positionBox(hoverBox, el);
    if (!r || !hoverLabel) return;
    hoverLabel.textContent = shortTagLabel(el) + ' · ' + Math.round(r.width) + '×' + Math.round(r.height);
    hoverLabel.style.display = 'block';
    var topPos = r.top - 24;
    if (topPos < 4) topPos = Math.min(window.innerHeight - 26, r.bottom + 4);
    var leftPos = Math.max(4, Math.min(window.innerWidth - 180, r.left));
    hoverLabel.style.top = topPos + 'px';
    hoverLabel.style.left = leftPos + 'px';
  }

  function refreshSelectionBox() {
    if (selectedEl && document.contains(selectedEl)) {
      ensureOverlays();
      positionBox(selectBox, selectedEl);
    } else if (selectBox) {
      selectBox.style.display = 'none';
    }
  }

  function selectElement(el) {
    if (!el || isOverlayNode(el) || el === document.documentElement) return;
    selectedEl = el;
    refreshSelectionBox();
    try {
      window.parent.postMessage({
        source: 'longclaw-preview',
        runId: RUN_ID,
        type: 'element-selected',
        element: serializeElement(el)
      }, '*');
    } catch (e) {}
  }

  function setInspect(enabled) {
    inspectEnabled = !!enabled;
    if (document.documentElement) {
      document.documentElement.style.cursor = inspectEnabled ? 'crosshair' : '';
    }
    if (!inspectEnabled) {
      hoverEl = null;
      if (hoverBox) hoverBox.style.display = 'none';
      if (hoverLabel) hoverLabel.style.display = 'none';
    }
  }

  document.addEventListener('mousemove', function(e) {
    if (!inspectEnabled) return;
    var t = e.target;
    if (!t || t === hoverEl || isOverlayNode(t)) return;
    hoverEl = t;
    positionHover(t);
  }, true);

  document.addEventListener('mouseleave', function() {
    if (!inspectEnabled) return;
    hoverEl = null;
    if (hoverBox) hoverBox.style.display = 'none';
    if (hoverLabel) hoverLabel.style.display = 'none';
  }, true);

  window.addEventListener('scroll', function() {
    if (hoverEl && inspectEnabled) positionHover(hoverEl);
    if (selectedEl) refreshSelectionBox();
  }, true);

  window.addEventListener('resize', function() {
    if (hoverEl && inspectEnabled) positionHover(hoverEl);
    if (selectedEl) refreshSelectionBox();
  });

  // Intercept clicks in inspect mode BEFORE page handlers run
  document.addEventListener('click', function(e) {
    if (!inspectEnabled) return;
    var t = e.target;
    if (!t || isOverlayNode(t)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    selectElement(t);
  }, true);

  window.addEventListener('message', function(event) {
    var data = event && event.data;
    if (!data || data.source !== 'longclaw-studio' || data.runId !== RUN_ID) return;

    if (data.type === 'set-inspect') {
      setInspect(data.enabled);
      if (!data.enabled && data.clearSelection) {
        selectedEl = null;
        if (selectBox) selectBox.style.display = 'none';
      }
      return;
    }

    if (data.type === 'clear-selection') {
      selectedEl = null;
      if (selectBox) selectBox.style.display = 'none';
      return;
    }

    if (data.type === 'select-parent') {
      if (selectedEl && selectedEl.parentElement && selectedEl.parentElement !== document.documentElement) {
        selectElement(selectedEl.parentElement);
      }
      return;
    }

    if (data.type === 'apply-live-patch') {
      var target = selectedEl;
      if (!target && data.selector) {
        try { target = document.querySelector(data.selector); } catch (e) {}
      }
      if (!target) return;
      var p = data.patch || {};
      if (typeof p.text === 'string') {
        target.textContent = p.text;
      }
      if (typeof p.color === 'string' && p.color) {
        target.style.color = p.color;
      }
      if (typeof p.backgroundColor === 'string') {
        target.style.backgroundColor = p.backgroundColor;
      }
      if (typeof p.fontSize === 'number' && p.fontSize > 0) {
        target.style.fontSize = p.fontSize + 'px';
      }
      if (typeof p.borderRadius === 'number' && p.borderRadius >= 0) {
        target.style.borderRadius = p.borderRadius + 'px';
      }
      if (p.hidden === true) {
        target.style.display = 'none';
      }
      refreshSelectionBox();
      try {
        window.parent.postMessage({
          source: 'longclaw-preview',
          runId: RUN_ID,
          type: 'element-updated',
          element: serializeElement(target)
        }, '*');
      } catch (e) {}
      return;
    }

    if (data.type === 'eval' && typeof data.code === 'string') {
      try {
        var res = (0, eval)(data.code);
        send('eval-result', 'info', [res]);
      } catch (err) {
        send('eval-error', 'error', [err instanceof Error ? (err.name + ': ' + err.message) : String(err)]);
      }
    }
  });

  // Prevent relative/empty/external <a> clicks from navigating the preview iframe to Longclaw
  document.addEventListener('click', function(e) {
    if (inspectEnabled || e.defaultPrevented) return;
    var target = e.target;
    if (!target || typeof target.closest !== 'function') return;
    var anchor = target.closest('a[href]');
    if (!anchor) return;
    var rawHref = (anchor.getAttribute('href') || '').trim();
    if (!rawHref || rawHref === '#') {
      e.preventDefault();
      return;
    }
    if (rawHref.charAt(0) === '#') {
      e.preventDefault();
      var dest = document.getElementById(rawHref.slice(1));
      if (dest && typeof dest.scrollIntoView === 'function') {
        dest.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }
    if (/^mailto:|^tel:/i.test(rawHref)) {
      return;
    }
    // Block all page navigations inside the sandboxed preview iframe
    e.preventDefault();
    send('console', 'info', ['Navigation to "' + rawHref + '" was blocked inside the preview sandbox.']);
  }, false);
})();
</script>`;
}

function isExternalOrDataUrl(url: string): boolean {
  const clean = url.trim().toLowerCase();
  return (
    clean.startsWith('https://') ||
    clean.startsWith('http://') ||
    clean.startsWith('//') ||
    clean.startsWith('data:') ||
    clean.startsWith('blob:')
  );
}

/**
 * Neutralize tags in user HTML that would load the parent Longclaw SPA into the preview iframe
 * (e.g. relative <script src="/src/main.tsx">, <link href="styles.css">, <iframe src="/">, <meta http-equiv="refresh">).
 */
function sanitizeHtmlForSandbox(html: string): { sanitized: string; skippedAssets: string[] } {
  const skippedAssets: string[] = [];

  let sanitized = html
    // Strip meta refresh redirects & base tag overrides
    .replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, '')
    .replace(/<base\b[^>]*>/gi, '')
    // Strip relative local <script src="..."> tags (including self-closing; keep CDN/external scripts)
    .replace(
      /<script\b([^>]*?)\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*?)(?:\/>|>[\s\S]*?<\/script>)/gi,
      (full, _before, dq, sq, uq) => {
        const src = (dq ?? sq ?? uq ?? '').trim();
        if (src && isExternalOrDataUrl(src)) {
          return full;
        }
        if (src) skippedAssets.push(src);
        return '';
      }
    )
    // Strip relative local <link rel="stylesheet" href="..."> tags (keep CDN/external CSS)
    .replace(
      /<link\b([^>]*?)\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*)>/gi,
      (full, _before, dq, sq, uq) => {
        const href = (dq ?? sq ?? uq ?? '').trim();
        if (href && isExternalOrDataUrl(href)) {
          return full;
        }
        if (href && /rel\s*=\s*["']?(?:stylesheet|modulepreload|preload|manifest)["']?/i.test(full)) {
          skippedAssets.push(href);
          return '';
        }
        return full;
      }
    )
    // Prevent empty or relative <iframe src=""> / <iframe src="/"> from embedding Longclaw itself
    .replace(
      /<iframe\b([^>]*?)\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*)>/gi,
      (full, before, dq, sq, uq, after) => {
        const src = (dq ?? sq ?? uq ?? '').trim();
        if (src && (isExternalOrDataUrl(src) || src.toLowerCase() === 'about:blank')) {
          return full;
        }
        return `<iframe${before} src="about:blank"${after}>`;
      }
    )
    // Strip relative <object>/<embed> tags that could load the host SPA
    .replace(/<(?:object|embed)\b[^>]*>/gi, (full) => {
      if (/\b(?:data|src)\s*=\s*["']?(?:https?:|data:|blob:)/i.test(full)) {
        return full;
      }
      return '';
    });

  return { sanitized, skippedAssets };
}

function buildHtmlPreview(
  code: string,
  runId: string,
  theme: 'light' | 'dark',
  siblingCss?: string,
  siblingJs?: string
): string {
  const bridge = buildBridgeScript(runId);
  const { sanitized, skippedAssets } = sanitizeHtmlForSandbox(code);
  const trimmed = sanitized.trim();
  const hasFullDoc = /<!doctype|<html[\s>]/i.test(trimmed);
  const bg = theme === 'dark' ? '#161614' : '#F9F8F4';
  const tx = theme === 'dark' ? '#F2EFE9' : '#1C1B19';

  const hasExternalScriptRef = skippedAssets.some((a) => /\.(?:m?js|ts)$/i.test(a));
  const hasExternalCssRef = skippedAssets.some((a) => /\.css$/i.test(a));
  const extraCss =
    siblingCss && (hasExternalCssRef || !/<style[\s>]/i.test(trimmed))
      ? `<style>\n${siblingCss}\n</style>`
      : '';
  const extraJs =
    siblingJs && (hasExternalScriptRef || !/<script[\s>]/i.test(trimmed))
      ? `<script>\n${siblingJs}\n</script>`
      : '';
  const skippedNoticeScript =
    skippedAssets.length > 0 && !siblingCss && !siblingJs
      ? `<script>console.info(${safeJsonEmbed(
          `Skipped local asset reference (${skippedAssets.join(', ')}) in standalone preview.`
        )});</script>`
      : '';

  if (hasFullDoc) {
    let doc = trimmed;
    if (/<head[^>]*>/i.test(doc)) {
      doc = doc.replace(
        /<head[^>]*>/i,
        (m) => `${m}\n${SANDBOX_CSP_META}\n${bridge}\n${skippedNoticeScript}\n${extraCss}`
      );
    } else if (/<html[^>]*>/i.test(doc)) {
      doc = doc.replace(
        /<html[^>]*>/i,
        (m) => `${m}\n<head>${SANDBOX_CSP_META}${bridge}${skippedNoticeScript}${extraCss}</head>`
      );
    } else {
      doc = `${SANDBOX_CSP_META}\n${bridge}\n${skippedNoticeScript}\n${extraCss}\n${doc}`;
    }
    if (extraJs) {
      if (/<\/body>/i.test(doc)) {
        doc = doc.replace(/<\/body>/i, () => `${extraJs}\n</body>`);
      } else {
        doc += `\n${extraJs}`;
      }
    }
    return doc;
  }

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${SANDBOX_CSP_META}
  ${bridge}
  ${skippedNoticeScript}
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: ${bg};
      color: ${tx};
      line-height: 1.5;
    }
  </style>
  ${extraCss}
</head>
<body>
  ${sanitized}
  ${extraJs}
</body>
</html>`;
}

function buildSvgPreview(code: string, runId: string, theme: 'light' | 'dark'): string {
  const bridge = buildBridgeScript(runId);
  const bg = theme === 'dark' ? '#161614' : '#F9F8F4';
  const grid = theme === 'dark' ? '#2D2C28' : '#E4E0D6';

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  ${bridge}
  <style>
    html, body {
      margin: 0;
      height: 100%;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background-color: ${bg};
      background-image: radial-gradient(${grid} 1px, transparent 1px);
      background-size: 16px 16px;
    }
    svg {
      max-width: 100%;
      max-height: 100%;
      height: auto;
      display: block;
    }
  </style>
</head>
<body>
  ${code}
</body>
</html>`;
}

const REACT_INJECTED_APIS = [
  'useState',
  'useEffect',
  'useLayoutEffect',
  'useRef',
  'useMemo',
  'useCallback',
  'useReducer',
  'useContext',
  'useId',
  'useTransition',
  'useDeferredValue',
  'useSyncExternalStore',
  'createContext',
  'forwardRef',
  'memo',
  'Fragment',
  'Suspense',
  'StrictMode',
] as const;

const REACT_INJECTED_SET = new Set<string>(REACT_INJECTED_APIS);

export function preprocessReactPreviewSource(rawCode: string): {
  transformedSource: string;
  defaultName: string | null;
} {
  const buildReactAliases = (names: string) =>
    names
      .split(',')
      .map((entry) => {
        const trimmed = entry.replace(/^type\s+/, '').trim();
        if (!trimmed) return '';
        const aliasParts = trimmed.split(/\s+as\s+/);
        const orig = aliasParts[0].trim();
        const local = (aliasParts[1] || aliasParts[0]).trim();
        if (!orig || !local) return '';
        if (orig === local && REACT_INJECTED_SET.has(local)) return '';
        return `var ${local} = React.${orig};`;
      })
      .filter(Boolean)
      .join('\n');

  const LUCIDE_ICON_PATHS: Record<string, string[]> = {
    Check: ['M20 6 9 17l-5-5'],
    X: ['M18 6 6 18', 'm6 6 12 12'],
    Plus: ['M5 12h14', 'M12 5v14'],
    Minus: ['M5 12h14'],
    Search: ['M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'm21 21-4.3-4.3'],
    Play: ['M6 4l14 8-14 8V4z'],
    Pause: ['M6 4h4v16H6z', 'M14 4h4v16h-4z'],
    Square: ['M5 5h14v14H5z'],
    SkipBack: ['M19 20 9 12l10-8v16Z', 'M5 19V5'],
    SkipForward: ['M5 4l10 8-10 8V4Z', 'M19 5v14'],
    RotateCcw: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
    RotateCw: ['M21 12a9 9 0 1 1-3-6.7L21 8', 'M21 3v5h-5'],
    RefreshCw: ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16', 'M8 16H3v5'],
    ArrowRight: ['M5 12h14', 'm12 5 7 7-7 7'],
    ArrowLeft: ['M19 12H5', 'm12 19-7-7 7-7'],
    ArrowUp: ['M12 19V5', 'm5 12 7-7 7 7'],
    ArrowDown: ['M12 5v14', 'm19 12-7 7-7-7'],
    ChevronDown: ['m6 9 6 6 6-6'],
    ChevronUp: ['m18 15-6-6-6 6'],
    ChevronRight: ['m9 18 6-6-6-6'],
    ChevronLeft: ['m15 18-6-6 6-6'],
    Sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 2v2', 'M12 20v2', 'M4.93 4.93l1.41 1.41', 'M17.66 17.66l1.41 1.41', 'M2 12h2', 'M20 12h2', 'M6.34 17.66l-1.41 1.41', 'M19.07 4.93l-1.41 1.41'],
    Moon: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'],
    Trash2: ['M3 6h18', 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6', 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2', 'M10 11v6', 'M14 11v6'],
    Trash: ['M3 6h18', 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6', 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2'],
    Edit: ['M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7', 'M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z'],
    Pencil: ['M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'],
    Copy: ['M8 4h12v12H8z', 'M4 8v12h12'],
    Download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm7 10 5 5 5-5', 'M12 15V3'],
    Upload: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm17 8-5-5-5 5', 'M12 3v12'],
    Save: ['M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z', 'M17 21v-8H7v8', 'M7 3v5h8'],
    Heart: ['M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'],
    Star: ['m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'],
    Trophy: ['M6 9H4.5a2.5 2.5 0 0 1 0-5H6', 'M18 9h1.5a2.5 2.5 0 0 0 0-5H18', 'M4 22h16', 'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22', 'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22', 'M18 2H6v7a6 6 0 0 0 12 0V2Z'],
    Award: ['M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'M8.21 13.89 7 23l5-3 5 3-1.21-9.12'],
    Flame: ['M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z'],
    Zap: ['M13 2 3 14h9l-1 8 10-12h-9l1-8z'],
    Volume2: ['M11 5 6 9H2v6h4l5 4V5Z', 'M15.54 8.46a5 5 0 0 1 0 7.07', 'M19.07 4.93a10 10 0 0 1 0 14.14'],
    VolumeX: ['M11 5 6 9H2v6h4l5 4V5Z', 'm22 9-6 6', 'm16 9 6 6'],
    Filter: ['M22 3H2l8 9.46V19l4 2v-8.54L22 3z'],
    Home: ['m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M9 22V12h6v10'],
    User: ['M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2', 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
    Mail: ['M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z', 'm22 6-10 7L2 6'],
    Bell: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
    Lock: ['M5 11h14v10H5z', 'M7 11V7a5 5 0 0 1 10 0v4'],
    Unlock: ['M5 11h14v10H5z', 'M7 11V7a5 5 0 0 1 9.9-1'],
    Eye: ['M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
    EyeOff: ['M9.88 9.88a3 3 0 1 0 4.24 4.24', 'M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68', 'M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61', 'M2 2l20 20'],
    Code: ['m16 18 6-6-6-6', 'm8 6-6 6 6 6'],
    Terminal: ['m4 17 6-6-6-6', 'M12 19h8'],
    Cpu: ['M4 4h16v16H4z', 'M9 9h6v6H9z', 'M9 1v3', 'M15 1v3', 'M9 20v3', 'M15 20v3', 'M20 9h3', 'M20 14h3', 'M1 9h3', 'M1 14h3'],
    Layers: ['m12 2 10 5-10 5L2 7l10-5z', 'm2 17 10 5 10-5', 'm2 12 10 5 10-5'],
    Layout: ['M3 3h18v18H3z', 'M3 9h18', 'M9 21V9'],
    Grid: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M14 14h7v7h-7z', 'M3 14h7v7H3z'],
    List: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
    Bookmark: ['m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z'],
    Share2: ['M18 5a3 3 0 1 0 0 .01', 'M6 12a3 3 0 1 0 0 .01', 'M18 19a3 3 0 1 0 0 .01', 'm8.59 13.51 6.83 3.98', 'm15.41 6.51-6.82 3.98'],
    ExternalLink: ['M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', 'M15 3h6v6', 'M10 14 21 3'],
    HelpCircle: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3', 'M12 17h.01'],
    Info: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M12 16v-4', 'M12 8h.01'],
    CheckCircle: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'm9 11 3 3L22 4'],
    XCircle: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'm15 9-6 6', 'm9 9 6 6'],
    AlertTriangle: ['m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z', 'M12 9v4', 'M12 17h.01'],
    Compass: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'm16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z'],
    MapPin: ['M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z', 'M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
    Clock: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M12 6v6l4 2'],
    Calendar: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
    Settings: ['M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'],
    Menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
    Send: ['m22 2-7 20-4-9-9-4Z', 'M22 2 11 13'],
    Sparkles: ['m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z'],
    AlertCircle: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M12 8v4', 'M12 16h.01'],
  };

  const buildLucideStubs = (names: string) =>
    names
      .split(',')
      .map((entry) => {
        const trimmed = entry.replace(/^type\s+/, '').trim();
        if (!trimmed) return '';
        const aliasParts = trimmed.split(/\s+as\s+/);
        const orig = aliasParts[0].trim();
        const local = (aliasParts[1] || aliasParts[0]).trim();
        if (!local) return '';
        const paths = LUCIDE_ICON_PATHS[orig];
        if (paths && paths.length > 0) {
          const children = paths
            .map((d, idx) => `React.createElement("path", { key: ${idx}, d: ${JSON.stringify(d)} })`)
            .join(', ');
          return `var ${local} = (props) => React.createElement("svg", Object.assign({ width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, props), ${children});`;
        }
        return `var ${local} = (props) => React.createElement("svg", Object.assign({ width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, props), React.createElement("circle", { cx: 12, cy: 12, r: 9 }));`;
      })
      .filter(Boolean)
      .join('\n');

  const MOTION_SHIM_RUNTIME = `var __lcMotionProps = { initial:1, animate:1, exit:1, transition:1, whileHover:1, whileTap:1, whileFocus:1, whileInView:1, viewport:1, variants:1, layout:1, layoutId:1, drag:1, dragConstraints:1, dragElastic:1, dragMomentum:1, onAnimationComplete:1, onUpdate:1 };
var __lcMotionCache = {};
var __lcMotionProxy = new Proxy({}, { get: function(_, tag) { var key = String(tag); if (!__lcMotionCache[key]) { __lcMotionCache[key] = React.forwardRef(function(props, ref) { var clean = {}; if (props) { Object.keys(props).forEach(function(k) { if (!__lcMotionProps[k]) clean[k] = props[k]; }); } if (ref) clean.ref = ref; return React.createElement(key, clean); }); } return __lcMotionCache[key]; } });
var __lcMotionMod = { motion: __lcMotionProxy, m: __lcMotionProxy, AnimatePresence: function(p) { return React.createElement(React.Fragment, null, p && p.children); }, useReducedMotion: function() { return false; }, useAnimation: function() { return { start: function() { return Promise.resolve(); }, stop: function() {}, set: function() {} }; }, useInView: function() { return true; } };`;

  let motionShimInjected = false;
  const buildMotionStubs = (names: string) => {
    const header = motionShimInjected ? '' : `${MOTION_SHIM_RUNTIME}\n`;
    motionShimInjected = true;
    const bindings = names
      .split(',')
      .map((entry) => {
        const trimmed = entry.replace(/^type\s+/, '').trim();
        if (!trimmed) return '';
        const aliasParts = trimmed.split(/\s+as\s+/);
        const orig = aliasParts[0].trim();
        const local = (aliasParts[1] || aliasParts[0]).trim();
        if (!orig || !local) return '';
        return `var ${local} = __lcMotionMod.${orig} || function(p) { return React.createElement(React.Fragment, null, p && p.children); };`;
      })
      .filter(Boolean)
      .join('\n');
    return `${header}${bindings}`;
  };

  let clsxShimInjected = false;
  const CLSX_SHIM_RUNTIME = `var __lcClsx = function() { var out = []; function push(v) { if (!v) return; if (typeof v === 'string' || typeof v === 'number') { out.push(String(v)); } else if (Array.isArray(v)) { v.forEach(push); } else if (typeof v === 'object') { Object.keys(v).forEach(function(k) { if (v[k]) out.push(k); }); } } for (var i = 0; i < arguments.length; i++) push(arguments[i]); return out.join(' '); };`;
  const buildClsxStub = (localName: string) => {
    const header = clsxShimInjected ? '' : `${CLSX_SHIM_RUNTIME}\n`;
    clsxShimInjected = true;
    return `${header}var ${localName} = __lcClsx;`;
  };

  const transformedSource = rawCode
    // Remove side-effect CSS/asset imports
    .replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '')
    // Remove TypeScript-only imports (single or multiline)
    .replace(/^\s*import\s+type\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    // Replace React named/default imports (single or multiline) without shadowing pre-injected params
    .replace(
      /^\s*import\s+React\s*,\s*\{([\s\S]*?)\}\s+from\s+['"]react['"];?\s*$/gm,
      (_, names) => buildReactAliases(names)
    )
    .replace(
      /^\s*import\s+\{([\s\S]*?)\}\s+from\s+['"]react['"];?\s*$/gm,
      (_, names) => buildReactAliases(names)
    )
    .replace(/^\s*import\s+React\s+from\s+['"]react['"];?\s*$/gm, '')
    .replace(/^\s*import\s+\*\s+as\s+React\s+from\s+['"]react['"];?\s*$/gm, '')
    // Provide lightweight inline SVG stubs for lucide-react imports (single or multiline)
    .replace(
      /^\s*import\s+\{([\s\S]*?)\}\s+from\s+['"]lucide-react['"];?\s*$/gm,
      (_, names) => buildLucideStubs(names)
    )
    // Provide safe pass-through shims for framer-motion / motion/react imports
    .replace(
      /^\s*import\s+\{([\s\S]*?)\}\s+from\s+['"](?:framer-motion|motion\/react)['"];?\s*$/gm,
      (_, names) => buildMotionStubs(names)
    )
    // Provide lightweight class-joiner shims for clsx / tailwind-merge imports
    .replace(
      /^\s*import\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+from\s+['"]clsx['"];?\s*$/gm,
      (_, local) => buildClsxStub(local)
    )
    .replace(
      /^\s*import\s+\{([\s\S]*?)\}\s+from\s+['"](?:clsx|tailwind-merge)['"];?\s*$/gm,
      (_, names) =>
        names
          .split(',')
          .map((entry: string) => {
            const trimmed = entry.replace(/^type\s+/, '').trim();
            if (!trimmed) return '';
            const aliasParts = trimmed.split(/\s+as\s+/);
            const local = (aliasParts[1] || aliasParts[0]).trim();
            return local ? buildClsxStub(local) : '';
          })
          .filter(Boolean)
          .join('\n')
    )
    // Drop any remaining external import statements safely (single or multiline)
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    // Normalize exports
    .replace(/export\s+default\s+function\s+([A-Za-z0-9_]+)/g, 'function $1')
    .replace(/export\s+default\s+class\s+([A-Za-z0-9_]+)/g, 'class $1')
    .replace(/export\s+default\s+/g, 'const __DefaultExport__ = ')
    .replace(/^\s*export\s+(const|let|var|function|async\s+function|class|interface|type|enum)\s+/gm, '$1 ');

  // Detect root component: explicit default export -> App -> last capitalized component
  const defaultNamedMatch = rawCode.match(/export\s+default\s+(?:function|class)\s+([A-Za-z0-9_]+)/);
  let defaultName: string | null = defaultNamedMatch ? defaultNamedMatch[1] : null;
  if (!defaultName) {
    const defaultIdentMatch = rawCode.match(/export\s+default\s+([A-Z][A-Za-z0-9_]*)\s*;?/);
    if (defaultIdentMatch) defaultName = defaultIdentMatch[1];
  }
  if (!defaultName && /(?:function|const|let|var|class)\s+App\b/.test(rawCode)) {
    defaultName = 'App';
  }
  if (!defaultName) {
    const allCapMatches = Array.from(
      rawCode.matchAll(/(?:function|const|class)\s+([A-Z][A-Za-z0-9_]*)\b/g)
    );
    if (allCapMatches.length > 0) {
      defaultName = allCapMatches[allCapMatches.length - 1][1];
    }
  }

  return { transformedSource, defaultName };
}

export function preprocessScriptPreviewSource(rawCode: string): string {
  return rawCode
    .replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*import\s+type\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+default\s+/gm, '')
    .replace(/^\s*export\s+(const|let|var|function|async\s+function|class|interface|type|enum)\s+/gm, '$1 ');
}

function buildReactPreview(code: string, runId: string, theme: 'light' | 'dark'): string {
  const bridge = buildBridgeScript(runId);
  const bg = theme === 'dark' ? '#161614' : '#F9F8F4';
  const tx = theme === 'dark' ? '#F2EFE9' : '#1C1B19';
  const { transformedSource, defaultName } = preprocessReactPreviewSource(code);

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${SANDBOX_CSP_META}
  ${bridge}
  <script src="https://cdn.tailwindcss.com"></script>
  <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  <style>
    body {
      margin: 0;
      background: ${bg};
      color: ${tx};
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    #root { min-height: 100vh; }
    .lc-err {
      margin: 16px;
      padding: 14px 16px;
      border-radius: 10px;
      background: rgba(239, 68, 68, 0.1);
      border: 1px solid rgba(239, 68, 68, 0.35);
      color: ${theme === 'dark' ? '#FCA5A5' : '#B91C1C'};
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      white-space: pre-wrap;
    }
  </style>
</head>
<body>
  <div id="root"></div>
  <script>
    (function() {
      var transformedSource = ${safeJsonEmbed(transformedSource)};
      var defaultName = ${safeJsonEmbed(defaultName)};
      var rootEl = document.getElementById('root');

      function showErr(err) {
        var msg = (err && (err.stack || err.message)) ? (err.stack || err.message) : String(err);
        console.error(msg);
        rootEl.innerHTML = '<div class="lc-err">' + msg.replace(/</g, '&lt;') + '</div>';
      }

      if (!window.React || !window.ReactDOM || !window.Babel) {
        showErr('React runtime failed to load. Check internet connection.');
        return;
      }

      try {
        var compiled = window.Babel.transform(transformedSource, {
          presets: ['react', 'typescript'],
          filename: 'App.tsx'
        }).code;

        var fallbackIdent = defaultName || 'App';
        var runner = new Function(
          'React',
          'ReactDOM',
          ${REACT_INJECTED_APIS.map((k) => `'${k}'`).join(',\n          ')},
          compiled + '\\nreturn typeof __DefaultExport__ !== "undefined" ? __DefaultExport__ : (typeof ' + fallbackIdent + ' !== "undefined" ? ' + fallbackIdent + ' : null);'
        );

        var TargetComp = runner(
          window.React,
          window.ReactDOM,
          ${REACT_INJECTED_APIS.map((k) => `window.React.${k}`).join(',\n          ')}
        );

        if (!TargetComp) {
          showErr('No React component found to render. Make sure your code defines or default-exports a component.');
          return;
        }

        var ErrorBoundary = class extends window.React.Component {
          constructor(props) { super(props); this.state = { error: null }; }
          static getDerivedStateFromError(error) { return { error: error }; }
          componentDidCatch(err) { console.error(err); }
          render() {
            if (this.state.error) {
              return window.React.createElement('div', { className: 'lc-err' }, String(this.state.error));
            }
            return this.props.children;
          }
        };

        var element = typeof TargetComp === 'function' || (TargetComp && typeof TargetComp === 'object' && TargetComp.$$typeof)
          ? (typeof TargetComp === 'function' || TargetComp.$$typeof === Symbol.for('react.forward_ref') || TargetComp.$$typeof === Symbol.for('react.memo')
            ? window.React.createElement(TargetComp)
            : TargetComp)
          : TargetComp;

        window.ReactDOM.createRoot(rootEl).render(
          window.React.createElement(ErrorBoundary, null, element)
        );
      } catch (err) {
        showErr(err);
      }
    })();
  </script>
</body>
</html>`;
}

function buildScriptPreview(
  code: string,
  language: string,
  runId: string,
  theme: 'light' | 'dark'
): string {
  const bridge = buildBridgeScript(runId);
  const bg = theme === 'dark' ? '#161614' : '#F9F8F4';
  const tx = theme === 'dark' ? '#F2EFE9' : '#1C1B19';
  const isTs = language === 'typescript';

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  ${bridge}
  ${isTs ? '<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>' : ''}
  <style>
    body {
      margin: 0;
      padding: 20px;
      background: ${bg};
      color: ${tx};
      font-family: system-ui, -apple-system, sans-serif;
    }
    #app { width: 100%; }
  </style>
</head>
<body>
  <div id="app"></div>
  <script>
    (function() {
      var raw = ${safeJsonEmbed(preprocessScriptPreviewSource(code))};
      var isTs = ${safeJsonEmbed(isTs)};
      try {
        var executable = raw;
        if (isTs) {
          if (!window.Babel) throw new Error('TypeScript transpiler failed to load.');
          executable = window.Babel.transform(raw, {
            presets: ['typescript'],
            filename: 'script.ts'
          }).code;
        }
        var AsyncFunction = Object.getPrototypeOf(async function() {}).constructor;
        var fn = new AsyncFunction(executable);
        Promise.resolve(fn())
          .then(function(result) {
            if (result !== undefined) {
              console.log(result);
            }
          })
          .catch(function(err) {
            console.error(err);
          });
      } catch (err) {
        console.error(err);
      }
    })();
  </script>
</body>
</html>`;
}

function buildCssPreview(code: string, runId: string, theme: 'light' | 'dark'): string {
  const bridge = buildBridgeScript(runId);
  const bg = theme === 'dark' ? '#161614' : '#F9F8F4';
  const tx = theme === 'dark' ? '#F2EFE9' : '#1C1B19';
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  ${bridge}
  <style>
    body {
      margin: 0;
      padding: 24px;
      font-family: system-ui, -apple-system, sans-serif;
      background: ${bg};
      color: ${tx};
    }
  </style>
  <style>${code}</style>
</head>
<body>
  <div class="container card box wrapper">
    <h1>Heading Preview</h1>
    <p>Sample paragraph demonstrating typography, spacing, and surface styles from your CSS.</p>
    <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:16px;">
      <button class="btn primary button">Primary Button</button>
      <button class="btn secondary">Secondary</button>
    </div>
  </div>
</body>
</html>`;
}

function buildJsonPreview(code: string, runId: string, theme: 'light' | 'dark'): string {
  const bridge = buildBridgeScript(runId);
  const bg = theme === 'dark' ? '#161614' : '#F9F8F4';
  const tx = theme === 'dark' ? '#F2EFE9' : '#1C1B19';
  const mut = theme === 'dark' ? '#9B968D' : '#6E6A63';

  let formatted = code;
  let valid = true;
  let errMsg = '';
  try {
    formatted = JSON.stringify(JSON.parse(code), null, 2);
  } catch (e: any) {
    valid = false;
    errMsg = e?.message || 'Invalid JSON';
  }

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  ${bridge}
  <style>
    body {
      margin: 0;
      padding: 20px;
      background: ${bg};
      color: ${tx};
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      line-height: 1.6;
    }
    .status {
      font-family: system-ui, sans-serif;
      font-size: 12px;
      margin-bottom: 12px;
      color: ${valid ? (theme === 'dark' ? '#34D399' : '#059669') : (theme === 'dark' ? '#FCA5A5' : '#DC2626')};
      font-weight: 600;
    }
    pre {
      margin: 0;
      white-space: pre-wrap;
      word-break: break-word;
      color: ${valid ? tx : mut};
    }
  </style>
</head>
<body>
  <div class="status">${valid ? 'Valid JSON' : 'Invalid JSON: ' + errMsg.replace(/</g, '&lt;')}</div>
  <pre>${formatted.replace(/</g, '&lt;')}</pre>
</body>
</html>`;
}

function buildMermaidPreview(code: string, runId: string, theme: 'light' | 'dark'): string {
  const bridge = buildBridgeScript(runId);
  const bg = theme === 'dark' ? '#161614' : '#F9F8F4';
  const tx = theme === 'dark' ? '#F2EFE9' : '#1C1B19';

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  ${bridge}
  <script type="module">
    import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
    mermaid.initialize({ startOnLoad: true, theme: ${safeJsonEmbed(theme === 'dark' ? 'dark' : 'default')} });
  </script>
  <style>
    body {
      margin: 0;
      padding: 24px;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: ${bg};
      color: ${tx};
      font-family: system-ui, sans-serif;
    }
    .mermaid { width: 100%; display: flex; justify-content: center; }
  </style>
</head>
<body>
  <pre class="mermaid">${code.replace(/</g, '&lt;')}</pre>
</body>
</html>`;
}

function buildMarkdownPreview(code: string, runId: string, theme: 'light' | 'dark'): string {
  const bridge = buildBridgeScript(runId);
  const bg = theme === 'dark' ? '#161614' : '#F9F8F4';
  const tx = theme === 'dark' ? '#F2EFE9' : '#1C1B19';
  const mut = theme === 'dark' ? '#9B968D' : '#6E6A63';
  const surf = theme === 'dark' ? '#1F1F1C' : '#F1EFE9';
  const bd = theme === 'dark' ? '#2D2C28' : '#E4E0D6';

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  ${bridge}
  <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
  <style>
    body {
      margin: 0;
      padding: 28px;
      max-width: 760px;
      margin-inline: auto;
      background: ${bg};
      color: ${tx};
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 15px;
      line-height: 1.65;
    }
    pre, code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; }
    pre { background: ${surf}; border: 1px solid ${bd}; padding: 14px; border-radius: 10px; overflow-x: auto; }
    code { background: ${surf}; padding: 2px 6px; border-radius: 5px; }
    pre code { background: transparent; padding: 0; }
    blockquote { border-left: 2px solid ${bd}; margin: 12px 0; padding-left: 14px; color: ${mut}; }
    table { border-collapse: collapse; width: 100%; margin: 16px 0; }
    th, td { border: 1px solid ${bd}; padding: 8px 12px; text-align: left; }
  </style>
</head>
<body>
  <div id="md"></div>
  <script>
    (function () {
      var raw = ${safeJsonEmbed(code)};
      var target = document.getElementById('md');
      if (!target) return;
      if (!window.marked) {
        target.textContent = raw;
        return;
      }
      var parsed = window.marked.parse(raw);
      var template = document.createElement('template');
      template.innerHTML = parsed;
      var blockedTags = {
        SCRIPT: true,
        IFRAME: true,
        OBJECT: true,
        EMBED: true,
        SVG: true,
        STYLE: true,
        FORM: true,
        BASE: true,
        META: true,
        LINK: true,
      };
      var urlAttrs = { href: true, src: true, action: true, formaction: true };
      var walker = document.createTreeWalker(template.content, NodeFilter.SHOW_ELEMENT);
      var toRemove = [];
      var node;
      while ((node = walker.nextNode())) {
        if (blockedTags[node.tagName]) {
          toRemove.push(node);
          continue;
        }
        var attrs = Array.prototype.slice.call(node.attributes || []);
        for (var i = 0; i < attrs.length; i++) {
          var attrName = attrs[i].name.toLowerCase();
          var attrVal = (attrs[i].value || '').trim();
          if (attrName.indexOf('on') === 0 || attrName === 'srcdoc') {
            node.removeAttribute(attrs[i].name);
            continue;
          }
          if (urlAttrs[attrName]) {
            var normalized = attrVal.replace(/[\\u0000-\\u0020]+/g, '').toLowerCase();
            if (
              normalized &&
              normalized.indexOf('http://') !== 0 &&
              normalized.indexOf('https://') !== 0 &&
              normalized.indexOf('mailto:') !== 0 &&
              normalized.indexOf('#') !== 0
            ) {
              node.removeAttribute(attrs[i].name);
            }
          }
        }
      }
      for (var r = 0; r < toRemove.length; r++) {
        if (toRemove[r].parentNode) {
          toRemove[r].parentNode.removeChild(toRemove[r]);
        }
      }
      target.textContent = '';
      target.appendChild(template.content);
    })();
  </script>
</body>
</html>`;
}

export interface PreviewBuildResult {
  srcDoc: string;
  isConsoleFirst: boolean;
  fileName: string;
  mimeType: string;
  downloadContent: string;
}

export function buildPreviewDocument(opts: {
  code: string;
  language: string;
  runId: string;
  theme: 'light' | 'dark';
  siblingCss?: string;
  siblingJs?: string;
}): PreviewBuildResult {
  const lang = normalizeCodeLanguage(opts.language, opts.code);
  const { code, runId, theme, siblingCss, siblingJs } = opts;

  if (lang === 'html') {
    const srcDoc = buildHtmlPreview(code, runId, theme, siblingCss, siblingJs);
    return {
      srcDoc,
      isConsoleFirst: false,
      fileName: 'longclaw-result.html',
      mimeType: 'text/html',
      downloadContent: srcDoc,
    };
  }
  if (lang === 'svg') {
    return {
      srcDoc: buildSvgPreview(code, runId, theme),
      isConsoleFirst: false,
      fileName: 'longclaw-graphic.svg',
      mimeType: 'image/svg+xml',
      downloadContent: code,
    };
  }
  if (lang === 'jsx' || lang === 'tsx' || lang === 'react') {
    const srcDoc = buildReactPreview(code, runId, theme);
    return {
      srcDoc,
      isConsoleFirst: false,
      fileName: lang === 'tsx' ? 'App.tsx' : 'App.jsx',
      mimeType: 'text/plain',
      downloadContent: code,
    };
  }
  if (lang === 'javascript' || lang === 'typescript') {
    return {
      srcDoc: buildScriptPreview(code, lang, runId, theme),
      isConsoleFirst: true,
      fileName: lang === 'typescript' ? 'script.ts' : 'script.js',
      mimeType: 'text/plain',
      downloadContent: code,
    };
  }
  if (lang === 'css') {
    return {
      srcDoc: buildCssPreview(code, runId, theme),
      isConsoleFirst: false,
      fileName: 'styles.css',
      mimeType: 'text/css',
      downloadContent: code,
    };
  }
  if (lang === 'json') {
    return {
      srcDoc: buildJsonPreview(code, runId, theme),
      isConsoleFirst: false,
      fileName: 'data.json',
      mimeType: 'application/json',
      downloadContent: code,
    };
  }
  if (lang === 'mermaid') {
    return {
      srcDoc: buildMermaidPreview(code, runId, theme),
      isConsoleFirst: false,
      fileName: 'diagram.mmd',
      mimeType: 'text/plain',
      downloadContent: code,
    };
  }
  if (lang === 'markdown') {
    return {
      srcDoc: buildMarkdownPreview(code, runId, theme),
      isConsoleFirst: false,
      fileName: 'document.md',
      mimeType: 'text/markdown',
      downloadContent: code,
    };
  }

  return {
    srcDoc: buildHtmlPreview(code, runId, theme, siblingCss, siblingJs),
    isConsoleFirst: false,
    fileName: 'longclaw-result.html',
    mimeType: 'text/html',
    downloadContent: code,
  };
}
