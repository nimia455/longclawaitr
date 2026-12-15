const WINDOWS_SETUP_FILENAME = 'Longclaw-Setup-1.3.0.exe';
const MIN_VALID_EXE_BYTES = 100_000;

function isValidWindowsPeBuffer(buf: ArrayBuffer): boolean {
  if (buf.byteLength < MIN_VALID_EXE_BYTES) return false;
  const bytes = new Uint8Array(buf, 0, 2);
  // Every valid Windows .exe starts with DOS MZ magic bytes (0x4D, 0x5A)
  return bytes[0] === 0x4d && bytes[1] === 0x5a;
}

async function fetchVerifiedExe(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
      return null;
    }
    const buf = await res.arrayBuffer();
    return isValidWindowsPeBuffer(buf) ? buf : null;
  } catch {
    return null;
  }
}

/**
 * Downloads Longclaw-Setup-1.3.0.exe safely by fetching the static CDN binary first
 * (with /api/desktop/download-exe fallback) and strictly verifying the Windows MZ PE
 * header + minimum byte length before triggering the browser file save.
 * Prevents saving corrupted HTML/JSON error pages as broken .exe files.
 */
export async function downloadWindowsSetupExe(): Promise<{ ok: boolean; bytes?: number }> {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://longclaw.vercel.app';

  const candidates = [
    '/downloads/Longclaw-Setup-1.3.0.exe?v=1.3.0',
    `/api/desktop/download-exe?url=${encodeURIComponent(origin)}&v=1.3.0`,
  ];

  let verifiedBuffer: ArrayBuffer | null = null;
  for (const url of candidates) {
    verifiedBuffer = await fetchVerifiedExe(url);
    if (verifiedBuffer) break;
  }

  if (!verifiedBuffer) {
    return { ok: false };
  }

  const blob = new Blob([verifiedBuffer], { type: 'application/octet-stream' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = WINDOWS_SETUP_FILENAME;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

  return { ok: true, bytes: verifiedBuffer.byteLength };
}
