import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';
import { apiUrl } from './api';

export interface LinearViewerProfile {
  id: string;
  name: string;
  email: string;
  organizationName: string;
  organizationUrlKey: string;
}

export interface LinearTeamItem {
  id: string;
  name: string;
  key: string;
}

export interface LinearIssueItem {
  id: string;
  identifier: string;
  title: string;
  description?: string;
  priority?: number;
  url: string;
  updatedAt?: string;
  stateName: string;
  stateType?: string;
  teamId?: string;
  teamKey: string;
  teamName?: string;
  assigneeName?: string;
}

// Strictly in-memory Linear Personal API Key (never stored in localStorage/sessionStorage)
let cachedLinearKey: string | null = null;
let cachedLinearViewer: LinearViewerProfile | null = null;

export function isLinearConnected(): boolean {
  return Boolean(cachedLinearKey && cachedLinearViewer);
}

export function getCachedLinearViewer(): LinearViewerProfile | null {
  return cachedLinearViewer;
}

export function disconnectLinear(): void {
  cachedLinearKey = null;
  cachedLinearViewer = null;
}

export function initLinearSessionCleanup(onCleared: () => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user && cachedLinearKey) {
      cachedLinearKey = null;
      cachedLinearViewer = null;
      onCleared();
    }
  });
}

async function linearProxyFetch<T>(
  path: string,
  apiKey: string,
  body?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Connector-Token': apiKey,
    },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    cachedLinearKey = null;
    cachedLinearViewer = null;
    throw new Error(data?.error || 'Linear API key is invalid or revoked.');
  }
  if (!res.ok) {
    throw new Error(data?.error || `Linear request failed (${res.status})`);
  }
  return data as T;
}

export async function connectLinearWithKey(rawKey: string): Promise<LinearViewerProfile> {
  const apiKey = rawKey.trim();
  if (!apiKey) {
    throw new Error('Please paste your Linear Personal API Key.');
  }
  const viewer = await linearProxyFetch<LinearViewerProfile>('/api/linear/verify', apiKey);
  cachedLinearKey = apiKey;
  cachedLinearViewer = viewer;
  return viewer;
}

export async function listLinearTeams(): Promise<LinearTeamItem[]> {
  if (!cachedLinearKey) {
    throw new Error('Linear is not connected.');
  }
  const data = await linearProxyFetch<{ teams?: LinearTeamItem[] }>(
    '/api/linear/teams',
    cachedLinearKey
  );
  return Array.isArray(data.teams) ? data.teams : [];
}

export async function listLinearIssues(options?: {
  query?: string;
  first?: number;
}): Promise<LinearIssueItem[]> {
  if (!cachedLinearKey) {
    throw new Error('Linear is not connected.');
  }
  const data = await linearProxyFetch<{ issues?: LinearIssueItem[] }>(
    '/api/linear/issues',
    cachedLinearKey,
    {
      query: options?.query || '',
      first: options?.first || 15,
    }
  );
  return Array.isArray(data.issues) ? data.issues : [];
}

export async function createLinearIssue(payload: {
  teamId: string;
  title: string;
  description?: string;
  priority?: number;
}): Promise<LinearIssueItem> {
  if (!cachedLinearKey) {
    throw new Error('Linear is not connected.');
  }
  const data = await linearProxyFetch<{ issue: LinearIssueItem }>(
    '/api/linear/create-issue',
    cachedLinearKey,
    payload
  );
  return data.issue;
}

const LINEAR_INTENT =
  /\b(linear|sprint|roadmap|backlog|ticket|tickets|issue\s+tracker|linear['’]?(?:da|daki|a)?)\b/i;

export function shouldFetchLinearContext(prompt: string): boolean {
  return LINEAR_INTENT.test(prompt);
}
