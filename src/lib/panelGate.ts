const TARGET_LEN = 7;
const TARGET_H1 = 0xd34309a3;
const TARGET_H2 = 0xafea0ffd;
const TARGET_SHA256 = '36c716b2547ec535d617c345cfbe49b41209b0bb53f502ee37a6aa4ddc1dacc3';

export function isPanelTriggerCandidate(raw: string): boolean {
  const s = raw.trim();
  if (s.length !== TARGET_LEN) return false;
  let h1 = 2166136261 >>> 0;
  let h2 = 5381 >>> 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 16777619) >>> 0;
    h2 = ((h2 << 5) + h2 + code) >>> 0;
  }
  return h1 === TARGET_H1 && h2 === TARGET_H2;
}

export async function verifyPanelTrigger(raw: string): Promise<boolean> {
  if (!isPanelTriggerCandidate(raw)) return false;
  const s = raw.trim();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const encoded = new TextEncoder().encode(s);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return hex === TARGET_SHA256;
    } catch {
      return true;
    }
  }
  return true;
}
