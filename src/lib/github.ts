import { apiUrl } from './api';

export interface GitHubUserProfile {
  id: number;
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
  publicRepos: number;
}

export interface GitHubRepoItem {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  description: string;
  private: boolean;
  language: string;
  stargazersCount: number;
  openIssuesCount: number;
  defaultBranch: string;
  updatedAt: string;
  htmlUrl: string;
}

export interface GitHubIssueItem {
  id: number;
  number: number;
  title: string;
  state: string;
  body: string;
  author: string;
  labels: string[];
  updatedAt: string;
  htmlUrl: string;
}

export interface GitHubPullItem {
  id: number;
  number: number;
  title: string;
  state: string;
  draft: boolean;
  body: string;
  author: string;
  headRef: string;
  baseRef: string;
  updatedAt: string;
  htmlUrl: string;
}

export interface CreateGitHubIssuePayload {
  owner: string;
  repo: string;
  title: string;
  body?: string;
}

// Strictly in-memory opaque session ID issued by our server (never stored in localStorage/sessionStorage)
let cachedGitHubSessionToken: string | null = null;
let cachedGitHubUser: GitHubUserProfile | null = null;

export function getGitHubSessionToken(): string | null {
  return cachedGitHubSessionToken;
}

export function getCachedGitHubUser(): GitHubUserProfile | null {
  return cachedGitHubUser;
}

export function isGitHubConnected(): boolean {
  return Boolean(cachedGitHubSessionToken && cachedGitHubUser);
}

export function setGitHubSession(sessionToken: string, user: GitHubUserProfile): void {
  cachedGitHubSessionToken = sessionToken;
  cachedGitHubUser = user;
}

export async function disconnectGitHub(): Promise<void> {
  const token = cachedGitHubSessionToken;
  cachedGitHubSessionToken = null;
  cachedGitHubUser = null;
  if (!token) return;
  try {
    await fetch(apiUrl('/api/github/disconnect'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Best-effort server session cleanup
  }
}

export async function getGitHubOAuthConfig(): Promise<{
  oauthConfigured: boolean;
  callbackUrl: string;
}> {
  const res = await fetch(apiUrl('/api/github/config'));
  const data = await res.json().catch(() => ({}));
  return {
    oauthConfigured: Boolean(data?.oauthConfigured),
    callbackUrl: String(data?.callbackUrl || `${window.location.origin}/api/github/callback`),
  };
}

export async function connectGitHubOAuth(): Promise<{
  sessionToken: string;
  user: GitHubUserProfile;
}> {
  const res = await fetch(apiUrl('/api/github/auth-url'));
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.url) {
    const err = new Error(data?.error || 'GitHub OAuth is not configured on this server.');
    (err as any).code = data?.code || 'GITHUB_OAUTH_UNAVAILABLE';
    throw err;
  }

  return new Promise((resolve, reject) => {
    const width = 600;
    const height = 720;
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));

    const popup = window.open(
      String(data.url),
      'longclaw_github_oauth',
      `width=${width},height=${height},left=${left},top=${top},noopener=no`
    );

    if (!popup) {
      reject(new Error('Popup was blocked by your browser. Please allow popups and try again.'));
      return;
    }

    let settled = false;
    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(pollTimer);
      window.clearTimeout(timeoutTimer);
    };

    const onMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      const allowedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost') ||
        origin.endsWith('.vercel.app');
      if (!allowedOrigin) return;

      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'GITHUB_OAUTH_SUCCESS' && msg.sessionToken && msg.user?.login) {
        settled = true;
        cleanup();
        setGitHubSession(String(msg.sessionToken), msg.user as GitHubUserProfile);
        resolve({ sessionToken: String(msg.sessionToken), user: msg.user as GitHubUserProfile });
      } else if (msg.type === 'GITHUB_OAUTH_ERROR') {
        settled = true;
        cleanup();
        reject(new Error(String(msg.error || 'GitHub authorization failed.')));
      }
    };

    window.addEventListener('message', onMessage);

    const pollTimer = window.setInterval(() => {
      if (!settled && popup.closed) {
        settled = true;
        cleanup();
        const err = new Error('GitHub sign-in window was closed.');
        (err as any).code = 'github/popup-closed-by-user';
        reject(err);
      }
    }, 450);

    const timeoutTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        try {
          popup.close();
        } catch {}
        reject(new Error('GitHub sign-in timed out. Please try again.'));
      }
    }, 180_000);
  });
}

export async function connectGitHubWithToken(
  token: string
): Promise<{ sessionToken: string; user: GitHubUserProfile }> {
  const res = await fetch(apiUrl('/api/github/connect-token'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: token.trim() }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.sessionToken || !data?.user?.login) {
    throw new Error(data?.error || 'Could not verify GitHub Personal Access Token.');
  }
  setGitHubSession(String(data.sessionToken), data.user as GitHubUserProfile);
  return { sessionToken: String(data.sessionToken), user: data.user as GitHubUserProfile };
}

async function githubProxyFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = cachedGitHubSessionToken;
  if (!token) {
    const err = new Error('GITHUB_AUTH_REQUIRED');
    (err as any).code = 'GITHUB_AUTH_REQUIRED';
    throw err;
  }

  const res = await fetch(apiUrl(path), {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    cachedGitHubSessionToken = null;
    cachedGitHubUser = null;
    const err = new Error(data?.error || 'GITHUB_TOKEN_EXPIRED');
    (err as any).code = 'GITHUB_TOKEN_EXPIRED';
    throw err;
  }
  if (!res.ok) {
    throw new Error(data?.error || `GitHub request failed (${res.status})`);
  }
  return data as T;
}

export async function listGitHubRepos(options?: {
  query?: string;
  perPage?: number;
}): Promise<GitHubRepoItem[]> {
  const params = new URLSearchParams();
  if (options?.query?.trim()) params.set('q', options.query.trim());
  if (options?.perPage) params.set('per_page', String(options.perPage));
  const qs = params.toString();
  const data = await githubProxyFetch<{ repos?: GitHubRepoItem[] }>(
    `/api/github/repos${qs ? `?${qs}` : ''}`
  );
  return Array.isArray(data.repos) ? data.repos : [];
}

export async function listGitHubIssues(owner: string, repo: string): Promise<GitHubIssueItem[]> {
  const data = await githubProxyFetch<{ issues?: GitHubIssueItem[] }>(
    `/api/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`
  );
  return Array.isArray(data.issues) ? data.issues : [];
}

export async function listGitHubPulls(owner: string, repo: string): Promise<GitHubPullItem[]> {
  const data = await githubProxyFetch<{ pulls?: GitHubPullItem[] }>(
    `/api/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`
  );
  return Array.isArray(data.pulls) ? data.pulls : [];
}

export async function getGitHubReadme(
  owner: string,
  repo: string
): Promise<{ name: string; content: string }> {
  const data = await githubProxyFetch<{ name?: string; content?: string }>(
    `/api/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`
  );
  return {
    name: String(data.name || 'README.md'),
    content: String(data.content || ''),
  };
}

export async function createGitHubIssue(
  payload: CreateGitHubIssuePayload
): Promise<GitHubIssueItem> {
  const data = await githubProxyFetch<{ issue: GitHubIssueItem }>(
    `/api/github/repos/${encodeURIComponent(payload.owner)}/${encodeURIComponent(payload.repo)}/issues`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: payload.title.trim(),
        body: payload.body?.trim() || undefined,
      }),
    }
  );
  return data.issue;
}

const GITHUB_INTENT =
  /\b(github|repo|repos|repository|repositories|pull\s*request|pr\b|prs\b|commit|commits|branch|branches|issue|issues|depom|depolarım|repom|repolarım)\b/i;

export function shouldFetchGitHubContext(prompt: string): boolean {
  return GITHUB_INTENT.test(prompt);
}
