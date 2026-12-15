import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';
import { apiUrl } from './api';

export interface NotionWorkspaceProfile {
  id: string;
  name: string;
  workspaceName: string;
  avatarUrl?: string;
}

export interface NotionPageItem {
  id: string;
  object: 'page' | 'database';
  title: string;
  url: string;
  lastEditedTime: string;
  excerpt?: string;
}

// Strictly in-memory Notion Integration Token (never stored in localStorage/sessionStorage)
let cachedNotionToken: string | null = null;
let cachedNotionProfile: NotionWorkspaceProfile | null = null;

export function isNotionConnected(): boolean {
  return Boolean(cachedNotionToken && cachedNotionProfile);
}

export function getCachedNotionProfile(): NotionWorkspaceProfile | null {
  return cachedNotionProfile;
}

export function disconnectNotion(): void {
  cachedNotionToken = null;
  cachedNotionProfile = null;
}

export function initNotionSessionCleanup(onCleared: () => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user && cachedNotionToken) {
      cachedNotionToken = null;
      cachedNotionProfile = null;
      onCleared();
    }
  });
}

async function notionProxyFetch<T>(
  path: string,
  token: string,
  body?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Connector-Token': token,
    },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    cachedNotionToken = null;
    cachedNotionProfile = null;
    throw new Error(data?.error || 'Notion token expired or invalid.');
  }
  if (!res.ok) {
    throw new Error(data?.error || `Notion request failed (${res.status})`);
  }
  return data as T;
}

export async function connectNotionWithToken(rawToken: string): Promise<NotionWorkspaceProfile> {
  const token = rawToken.trim();
  if (!token) {
    throw new Error('Please paste your Notion Internal Integration Secret.');
  }
  const profile = await notionProxyFetch<NotionWorkspaceProfile>('/api/notion/verify', token);
  cachedNotionToken = token;
  cachedNotionProfile = profile;
  return profile;
}

export async function searchNotionPages(options?: {
  query?: string;
  pageSize?: number;
}): Promise<NotionPageItem[]> {
  if (!cachedNotionToken) {
    throw new Error('Notion is not connected.');
  }
  const data = await notionProxyFetch<{ items?: NotionPageItem[] }>(
    '/api/notion/search',
    cachedNotionToken,
    {
      query: options?.query || '',
      pageSize: options?.pageSize || 12,
    }
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function getNotionPageExcerpt(pageId: string): Promise<string> {
  if (!cachedNotionToken) {
    throw new Error('Notion is not connected.');
  }
  const data = await notionProxyFetch<{ excerpt?: string }>(
    '/api/notion/page',
    cachedNotionToken,
    { pageId }
  );
  return String(data.excerpt || '');
}

const NOTION_INTENT =
  /\b(notion|wiki|workspace\s+page|knowledge\s+base|notion['’]?(?:da|daki|um|a)?)\b/i;

export function shouldFetchNotionContext(prompt: string): boolean {
  return NOTION_INTENT.test(prompt);
}
