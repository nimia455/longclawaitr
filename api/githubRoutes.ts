import crypto from 'crypto';
import type { Express, Request, Response } from 'express';

interface GitHubUserSummary {
  id: number;
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
  publicRepos: number;
}

interface GitHubSessionRecord {
  accessToken: string;
  user: GitHubUserSummary;
  expiresAt: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_SESSIONS = 500;
const GITHUB_SLUG_RE = /^[a-zA-Z0-9._-]{1,100}$/;

const githubSessions = new Map<string, GitHubSessionRecord>();
const pendingOAuthStates = new Map<string, number>();

function pruneExpired() {
  const now = Date.now();
  for (const [k, exp] of pendingOAuthStates.entries()) {
    if (exp <= now) pendingOAuthStates.delete(k);
  }
  for (const [k, rec] of githubSessions.entries()) {
    if (rec.expiresAt <= now) githubSessions.delete(k);
  }
}

function resolveAppBaseUrl(req: Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function getCallbackUrl(req: Request): string {
  return `${resolveAppBaseUrl(req)}/api/github/callback`;
}

function extractBearerSessionId(req: Request): string | null {
  const raw = String(req.headers.authorization || '').trim();
  if (!raw.toLowerCase().startsWith('bearer ')) return null;
  const token = raw.slice(7).trim();
  if (!/^[a-f0-9]{64}$/i.test(token)) return null;
  return token;
}

function getSessionFromRequest(req: Request): GitHubSessionRecord | null {
  pruneExpired();
  const id = extractBearerSessionId(req);
  if (!id) return null;
  const record = githubSessions.get(id);
  if (!record || record.expiresAt <= Date.now()) {
    githubSessions.delete(id);
    return null;
  }
  return record;
}

function storeSession(accessToken: string, user: GitHubUserSummary): string {
  pruneExpired();
  if (githubSessions.size >= MAX_SESSIONS) {
    const oldestKey = githubSessions.keys().next().value;
    if (oldestKey) githubSessions.delete(oldestKey);
  }
  const sessionId = crypto.randomBytes(32).toString('hex');
  githubSessions.set(sessionId, {
    accessToken,
    user,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return sessionId;
}

async function fetchGitHubApi<T>(
  accessToken: string,
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | any }> {
  const url = `https://api.github.com${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${accessToken}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Longclaw-Workspace/1.3',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function normalizeGitHubUser(raw: any): GitHubUserSummary {
  return {
    id: Number(raw?.id || 0),
    login: String(raw?.login || ''),
    name: String(raw?.name || raw?.login || ''),
    avatarUrl: String(raw?.avatar_url || ''),
    htmlUrl: String(raw?.html_url || ''),
    publicRepos: Number(raw?.public_repos || 0),
  };
}

function escapeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function renderPopupResultHtml(payload: Record<string, unknown>, fallbackText: string): string {
  const safePayload = escapeInlineJson(payload);
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>GitHub · Longclaw</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #FAF9F6; color: #211B17; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
      p { font-size: 14px; opacity: 0.85; max-width: 360px; line-height: 1.5; }
    </style>
  </head>
  <body>
    <p>${fallbackText}</p>
    <script>
      (function() {
        try {
          if (window.opener) {
            window.opener.postMessage(${safePayload}, '*');
            window.close();
          }
        } catch (e) {}
      })();
    </script>
  </body>
</html>`;
}

export function registerGitHubRoutes(
  app: Express,
  rateLimitMiddleware: (req: Request, res: Response, next: () => void) => void
): void {
  // 1. Check whether GitHub OAuth env vars are configured + return exact callback URL
  app.get('/api/github/config', (req: Request, res: Response) => {
    const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
    res.json({
      oauthConfigured: Boolean(clientId && clientSecret),
      callbackUrl: getCallbackUrl(req),
    });
  });

  // 2. Construct GitHub OAuth authorization URL (popup opens GitHub directly)
  app.get('/api/github/auth-url', rateLimitMiddleware, (req: Request, res: Response) => {
    const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) {
      return res.status(503).json({
        code: 'GITHUB_OAUTH_NOT_CONFIGURED',
        error: 'GitHub OAuth credentials are not configured on the server.',
        callbackUrl: getCallbackUrl(req),
      });
    }

    pruneExpired();
    const state = crypto.randomBytes(24).toString('hex');
    pendingOAuthStates.set(state, Date.now() + STATE_TTL_MS);

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getCallbackUrl(req),
      scope: 'repo read:user',
      state,
      allow_signup: 'true',
    });

    res.json({
      url: `https://github.com/login/oauth/authorize?${params.toString()}`,
    });
  });

  // 3. GitHub OAuth callback (handles both with and without trailing slash)
  const handleOAuthCallback = async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const oauthErr = typeof req.query.error === 'string' ? req.query.error.trim() : '';

    if (oauthErr) {
      return res.send(
        renderPopupResultHtml(
          { type: 'GITHUB_OAUTH_ERROR', error: oauthErr },
          'GitHub sign-in was cancelled. You can close this window.'
        )
      );
    }

    pruneExpired();
    if (!code || !state || !pendingOAuthStates.has(state)) {
      return res.status(400).send(
        renderPopupResultHtml(
          { type: 'GITHUB_OAUTH_ERROR', error: 'Invalid or expired OAuth state.' },
          'Session expired. Please close this window and try connecting again.'
        )
      );
    }
    pendingOAuthStates.delete(state);

    const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) {
      return res.status(503).send(
        renderPopupResultHtml(
          { type: 'GITHUB_OAUTH_ERROR', error: 'GitHub OAuth is not configured.' },
          'GitHub OAuth is not configured on this server.'
        )
      );
    }

    try {
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: getCallbackUrl(req),
        }),
      });
      const tokenData: any = await tokenRes.json().catch(() => ({}));
      const accessToken = typeof tokenData?.access_token === 'string' ? tokenData.access_token : '';
      if (!tokenRes.ok || !accessToken) {
        return res.status(401).send(
          renderPopupResultHtml(
            {
              type: 'GITHUB_OAUTH_ERROR',
              error: tokenData?.error_description || 'Could not exchange GitHub OAuth code.',
            },
            'GitHub authorization failed. You can close this window.'
          )
        );
      }

      const meRes = await fetchGitHubApi<any>(accessToken, '/user');
      if (!meRes.ok || !meRes.data?.login) {
        return res.status(401).send(
          renderPopupResultHtml(
            { type: 'GITHUB_OAUTH_ERROR', error: 'Could not read GitHub profile.' },
            'Could not verify your GitHub profile. Please close this window and retry.'
          )
        );
      }

      const user = normalizeGitHubUser(meRes.data);
      const sessionToken = storeSession(accessToken, user);

      return res.send(
        renderPopupResultHtml(
          { type: 'GITHUB_OAUTH_SUCCESS', sessionToken, user },
          'GitHub connected! This window will close automatically.'
        )
      );
    } catch {
      return res.status(500).send(
        renderPopupResultHtml(
          { type: 'GITHUB_OAUTH_ERROR', error: 'Network error communicating with GitHub.' },
          'Could not reach GitHub. Please close this window and try again.'
        )
      );
    }
  };

  app.get(['/api/github/callback', '/api/github/callback/'], handleOAuthCallback);

  // 4. Direct Personal Access Token connection (validates token on server & returns opaque session ID)
  app.post('/api/github/connect-token', rateLimitMiddleware, async (req: Request, res: Response) => {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!rawToken || rawToken.length < 10 || rawToken.length > 300 || /\s/.test(rawToken)) {
      return res.status(400).json({ error: 'Please enter a valid GitHub Personal Access Token.' });
    }

    try {
      const meRes = await fetchGitHubApi<any>(rawToken, '/user');
      if (!meRes.ok || !meRes.data?.login) {
        return res.status(401).json({
          error:
            meRes.status === 401
              ? 'GitHub rejected this token. Check that it is valid and not expired.'
              : 'Could not verify GitHub token.',
        });
      }
      const user = normalizeGitHubUser(meRes.data);
      const sessionToken = storeSession(rawToken, user);
      return res.json({ sessionToken, user });
    } catch {
      return res.status(502).json({ error: 'Could not reach GitHub right now.' });
    }
  });

  // 5. Disconnect session
  app.post('/api/github/disconnect', (req: Request, res: Response) => {
    const id = extractBearerSessionId(req);
    if (id) githubSessions.delete(id);
    return res.json({ ok: true });
  });

  // 6. Current GitHub user
  app.get('/api/github/me', (req: Request, res: Response) => {
    const session = getSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({ code: 'GITHUB_AUTH_REQUIRED', error: 'GitHub not connected.' });
    }
    return res.json({ user: session.user });
  });

  // 7. List repositories
  app.get('/api/github/repos', rateLimitMiddleware, async (req: Request, res: Response) => {
    const session = getSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({ code: 'GITHUB_AUTH_REQUIRED', error: 'GitHub not connected.' });
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const perPage = Math.min(Math.max(Number(req.query.per_page) || 30, 1), 50);

    try {
      const gh = await fetchGitHubApi<any[]>(
        session.accessToken,
        `/user/repos?sort=updated&direction=desc&per_page=${perPage}&affiliation=owner,collaborator,organization_member`
      );
      if (gh.status === 401) {
        const id = extractBearerSessionId(req);
        if (id) githubSessions.delete(id);
        return res.status(401).json({ code: 'GITHUB_TOKEN_EXPIRED', error: 'GitHub session expired.' });
      }
      if (!gh.ok || !Array.isArray(gh.data)) {
        return res.status(gh.status || 502).json({
          error: gh.data?.message || 'Failed to load GitHub repositories.',
        });
      }

      const repos = gh.data
        .map((r: any) => ({
          id: Number(r.id || 0),
          name: String(r.name || ''),
          fullName: String(r.full_name || ''),
          owner: String(r.owner?.login || ''),
          description: String(r.description || ''),
          private: Boolean(r.private),
          language: String(r.language || ''),
          stargazersCount: Number(r.stargazers_count || 0),
          openIssuesCount: Number(r.open_issues_count || 0),
          defaultBranch: String(r.default_branch || 'main'),
          updatedAt: String(r.updated_at || ''),
          htmlUrl: String(r.html_url || ''),
        }))
        .filter((r) => {
          if (!q) return true;
          return (
            r.fullName.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            r.language.toLowerCase().includes(q)
          );
        });

      return res.json({ repos });
    } catch {
      return res.status(502).json({ error: 'Failed to reach GitHub.' });
    }
  });

  // 8. List issues for a repo
  app.get(
    '/api/github/repos/:owner/:repo/issues',
    rateLimitMiddleware,
    async (req: Request, res: Response) => {
      const session = getSessionFromRequest(req);
      if (!session) {
        return res.status(401).json({ code: 'GITHUB_AUTH_REQUIRED', error: 'GitHub not connected.' });
      }
      const owner = String(req.params.owner || '').trim();
      const repo = String(req.params.repo || '').trim();
      if (!GITHUB_SLUG_RE.test(owner) || !GITHUB_SLUG_RE.test(repo)) {
        return res.status(400).json({ error: 'Invalid repository identifier.' });
      }

      try {
        const gh = await fetchGitHubApi<any[]>(
          session.accessToken,
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?state=open&per_page=15`
        );
        if (gh.status === 401) {
          return res.status(401).json({ code: 'GITHUB_TOKEN_EXPIRED', error: 'GitHub session expired.' });
        }
        if (!gh.ok || !Array.isArray(gh.data)) {
          return res.status(gh.status || 502).json({ error: gh.data?.message || 'Failed to load issues.' });
        }

        const issues = gh.data
          .filter((item: any) => !item.pull_request)
          .map((item: any) => ({
            id: Number(item.id || 0),
            number: Number(item.number || 0),
            title: String(item.title || ''),
            state: String(item.state || 'open'),
            body: String(item.body || '').slice(0, 2000),
            author: String(item.user?.login || ''),
            labels: Array.isArray(item.labels)
              ? item.labels.map((l: any) => String(l?.name || '')).filter(Boolean).slice(0, 6)
              : [],
            updatedAt: String(item.updated_at || ''),
            htmlUrl: String(item.html_url || ''),
          }));

        return res.json({ issues });
      } catch {
        return res.status(502).json({ error: 'Failed to reach GitHub.' });
      }
    }
  );

  // 9. List pull requests for a repo
  app.get(
    '/api/github/repos/:owner/:repo/pulls',
    rateLimitMiddleware,
    async (req: Request, res: Response) => {
      const session = getSessionFromRequest(req);
      if (!session) {
        return res.status(401).json({ code: 'GITHUB_AUTH_REQUIRED', error: 'GitHub not connected.' });
      }
      const owner = String(req.params.owner || '').trim();
      const repo = String(req.params.repo || '').trim();
      if (!GITHUB_SLUG_RE.test(owner) || !GITHUB_SLUG_RE.test(repo)) {
        return res.status(400).json({ error: 'Invalid repository identifier.' });
      }

      try {
        const gh = await fetchGitHubApi<any[]>(
          session.accessToken,
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=open&per_page=15`
        );
        if (gh.status === 401) {
          return res.status(401).json({ code: 'GITHUB_TOKEN_EXPIRED', error: 'GitHub session expired.' });
        }
        if (!gh.ok || !Array.isArray(gh.data)) {
          return res.status(gh.status || 502).json({ error: gh.data?.message || 'Failed to load pull requests.' });
        }

        const pulls = gh.data.map((pr: any) => ({
          id: Number(pr.id || 0),
          number: Number(pr.number || 0),
          title: String(pr.title || ''),
          state: String(pr.state || 'open'),
          draft: Boolean(pr.draft),
          body: String(pr.body || '').slice(0, 2000),
          author: String(pr.user?.login || ''),
          headRef: String(pr.head?.ref || ''),
          baseRef: String(pr.base?.ref || ''),
          updatedAt: String(pr.updated_at || ''),
          htmlUrl: String(pr.html_url || ''),
        }));

        return res.json({ pulls });
      } catch {
        return res.status(502).json({ error: 'Failed to reach GitHub.' });
      }
    }
  );

  // 10. Read repository README
  app.get(
    '/api/github/repos/:owner/:repo/readme',
    rateLimitMiddleware,
    async (req: Request, res: Response) => {
      const session = getSessionFromRequest(req);
      if (!session) {
        return res.status(401).json({ code: 'GITHUB_AUTH_REQUIRED', error: 'GitHub not connected.' });
      }
      const owner = String(req.params.owner || '').trim();
      const repo = String(req.params.repo || '').trim();
      if (!GITHUB_SLUG_RE.test(owner) || !GITHUB_SLUG_RE.test(repo)) {
        return res.status(400).json({ error: 'Invalid repository identifier.' });
      }

      try {
        const gh = await fetchGitHubApi<any>(
          session.accessToken,
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`
        );
        if (gh.status === 404) {
          return res.json({ content: '', name: '' });
        }
        if (gh.status === 401) {
          return res.status(401).json({ code: 'GITHUB_TOKEN_EXPIRED', error: 'GitHub session expired.' });
        }
        if (!gh.ok) {
          return res.status(gh.status || 502).json({ error: gh.data?.message || 'Failed to load README.' });
        }
        const rawB64 = typeof gh.data?.content === 'string' ? gh.data.content.replace(/\n/g, '') : '';
        const decoded = rawB64 ? Buffer.from(rawB64, 'base64').toString('utf8').slice(0, 8000) : '';
        return res.json({
          name: String(gh.data?.name || 'README.md'),
          content: decoded,
        });
      } catch {
        return res.status(502).json({ error: 'Failed to reach GitHub.' });
      }
    }
  );

  // 11. Create a GitHub issue (called only after explicit user confirmation dialog)
  app.post(
    '/api/github/repos/:owner/:repo/issues',
    rateLimitMiddleware,
    async (req: Request, res: Response) => {
      const session = getSessionFromRequest(req);
      if (!session) {
        return res.status(401).json({ code: 'GITHUB_AUTH_REQUIRED', error: 'GitHub not connected.' });
      }
      const owner = String(req.params.owner || '').trim();
      const repo = String(req.params.repo || '').trim();
      if (!GITHUB_SLUG_RE.test(owner) || !GITHUB_SLUG_RE.test(repo)) {
        return res.status(400).json({ error: 'Invalid repository identifier.' });
      }
      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 250) : '';
      const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 8000) : '';
      if (!title) {
        return res.status(400).json({ error: 'Issue title is required.' });
      }

      try {
        const gh = await fetchGitHubApi<any>(
          session.accessToken,
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`,
          {
            method: 'POST',
            body: JSON.stringify({ title, body: body || undefined }),
          }
        );
        if (gh.status === 401) {
          return res.status(401).json({ code: 'GITHUB_TOKEN_EXPIRED', error: 'GitHub session expired.' });
        }
        if (!gh.ok) {
          return res.status(gh.status || 502).json({
            error: gh.data?.message || 'Failed to create GitHub issue.',
          });
        }
        return res.json({
          issue: {
            id: Number(gh.data?.id || 0),
            number: Number(gh.data?.number || 0),
            title: String(gh.data?.title || title),
            state: String(gh.data?.state || 'open'),
            body: String(gh.data?.body || body),
            author: String(gh.data?.user?.login || session.user.login),
            labels: [],
            updatedAt: String(gh.data?.updated_at || new Date().toISOString()),
            htmlUrl: String(gh.data?.html_url || ''),
          },
        });
      } catch {
        return res.status(502).json({ error: 'Failed to reach GitHub.' });
      }
    }
  );
}
