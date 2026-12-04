function stripWrappingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeApiBase(rawValue: string): string {
  const cleaned = stripWrappingQuotes(rawValue).replace(/\/+$/, '');
  if (!cleaned || cleaned === '/' || cleaned === '/api') {
    return '';
  }

  let candidate = cleaned;
  if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  } else if (!/^https?:\/\//i.test(candidate)) {
    // Reject relative paths like "/subpath" that are not a host; prepend protocol for bare domains
    if (candidate.startsWith('/')) {
      return '';
    }
    const isLocalHost = /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(candidate);
    candidate = `${isLocalHost ? 'http' : 'https'}://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    const trimmedPath = parsed.pathname.replace(/\/+$/, '').replace(/\/api$/i, '');
    return `${parsed.origin}${trimmedPath}`;
  } catch {
    return '';
  }
}

const NORMALIZED_API_BASE = normalizeApiBase(String(import.meta.env.VITE_API_BASE_URL || ''));
const IS_STATIC_HOST_BUILD = String(import.meta.env.VITE_STATIC_HOST || '').toLowerCase() === 'true';

function isFullStackRuntimeHost(): boolean {
  if (IS_STATIC_HOST_BUILD) return false;
  if (import.meta.env.DEV) return true;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.run.app') ||
    host.endsWith('.vercel.app')
  );
}

function getEffectiveApiBase(): string {
  if (!NORMALIZED_API_BASE) return '';
  if (isFullStackRuntimeHost()) return '';
  if (typeof window !== 'undefined') {
    try {
      const parsed = new URL(NORMALIZED_API_BASE);
      if (parsed.origin === window.location.origin && (!parsed.pathname || parsed.pathname === '/')) {
        return '';
      }
    } catch {
      return '';
    }
  }
  return NORMALIZED_API_BASE;
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getEffectiveApiBase();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function isStaticHostWithoutBackend(): boolean {
  if (isFullStackRuntimeHost()) return false;
  if (getEffectiveApiBase()) return false;
  if (IS_STATIC_HOST_BUILD) return true;
  if (typeof window === 'undefined') return false;
  return /\.github\.io$/i.test(window.location.hostname);
}

/**
 * GitHub Pages (both *.github.io and custom domains) returns 404 or 405 Method Not Allowed
 * (or an HTML 404.html fallback) when POSTing to /api/* without a connected backend.
 */
export function isStaticHostErrorResponse(res: Response): boolean {
  if (isFullStackRuntimeHost()) return false;
  if (getEffectiveApiBase()) return false;
  if (res.status === 404 || res.status === 405) return true;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  return !res.ok && contentType.includes('text/html');
}

export function getStaticHostNotice(lang: 'en' | 'tr'): string {
  return lang === 'tr'
    ? 'Bu site statik olarak (GitHub Pages) barındırılıyor. Canlı Longclaw yanıtları için bir sunucu adresi (VITE_API_BASE_URL) bağlayın veya uygulamayı tam sürüm sunucusunda açın.'
    : 'This site is running as a static GitHub Pages host. To enable live Longclaw replies, connect a backend URL (VITE_API_BASE_URL) or open the full-stack server.';
}
