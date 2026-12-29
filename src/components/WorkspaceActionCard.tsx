import React, { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckSquare,
  ExternalLink,
  GitBranch,
  Loader2,
  Pencil,
  Plug,
  RotateCcw,
} from 'lucide-react';
import { createCalendarEvent, createGoogleTask } from '../lib/workspace';
import { createGitHubIssue } from '../lib/github';
import type { Language } from '../lib/i18n';

export type WorkspaceActionType = 'calendar-event' | 'google-task' | 'github-issue';

export interface CalendarEventActionProposal {
  kind: 'calendar-event';
  summary: string;
  startIso: string;
  endIso: string;
  location?: string;
  description?: string;
}

export interface GoogleTaskActionProposal {
  kind: 'google-task';
  title: string;
  dueDate?: string;
  notes?: string;
}

export interface GitHubIssueActionProposal {
  kind: 'github-issue';
  owner: string;
  repo: string;
  title: string;
  body?: string;
}

export type WorkspaceActionProposal =
  | CalendarEventActionProposal
  | GoogleTaskActionProposal
  | GitHubIssueActionProposal;

const ACTION_BLOCK_REGEX =
  /```(calendar-event|google-task|github-issue)\s*\n([\s\S]*?)```/gi;
const INCOMPLETE_ACTION_TAIL_REGEX =
  /```(calendar-event|google-task|github-issue)\b[\s\S]*$/i;

function safeParseJson(raw: string): Record<string, any> | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeIsoDate(raw: unknown, fallbackOffsetMinutes = 0): string {
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = new Date(raw.trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  const d = new Date(Date.now() + fallbackOffsetMinutes * 60_000);
  d.setSeconds(0, 0);
  return d.toISOString();
}

export function extractWorkspaceActionBlocks(text: string): WorkspaceActionProposal[] {
  if (!text) return [];
  const proposals: WorkspaceActionProposal[] = [];
  ACTION_BLOCK_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = ACTION_BLOCK_REGEX.exec(text)) !== null) {
    const kind = match[1].toLowerCase() as WorkspaceActionType;
    const data = safeParseJson(match[2]);
    if (!data) continue;

    if (kind === 'calendar-event') {
      const summary = String(data.summary || data.title || '').trim();
      if (!summary) continue;
      const startIso = normalizeIsoDate(data.startIso || data.start, 60);
      const startDate = new Date(startIso);
      const defaultEnd = new Date(startDate.getTime() + 45 * 60_000).toISOString();
      const rawEnd = data.endIso || data.end;
      const endIso =
        typeof rawEnd === 'string' && !Number.isNaN(new Date(rawEnd).getTime())
          ? new Date(rawEnd).toISOString()
          : defaultEnd;
      proposals.push({
        kind: 'calendar-event',
        summary,
        startIso,
        endIso,
        location: typeof data.location === 'string' ? data.location.trim() : undefined,
        description: typeof data.description === 'string' ? data.description.trim() : undefined,
      });
    } else if (kind === 'google-task') {
      const title = String(data.title || data.summary || '').trim();
      if (!title) continue;
      const dueDate =
        typeof data.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(data.dueDate.trim())
          ? data.dueDate.trim().slice(0, 10)
          : undefined;
      proposals.push({
        kind: 'google-task',
        title,
        dueDate,
        notes: typeof data.notes === 'string' ? data.notes.trim() : undefined,
      });
    } else if (kind === 'github-issue') {
      let owner = String(data.owner || '').trim();
      let repo = String(data.repo || '').trim();
      if (!owner && repo.includes('/')) {
        const parts = repo.split('/');
        owner = parts[0]?.trim() || '';
        repo = parts[1]?.trim() || '';
      }
      const title = String(data.title || '').trim();
      if (!owner || !repo || !title) continue;
      proposals.push({
        kind: 'github-issue',
        owner,
        repo,
        title,
        body: typeof data.body === 'string' ? data.body.trim() : undefined,
      });
    }
  }

  return proposals;
}

export function stripWorkspaceActionBlocks(text: string, hideIncompleteTail = false): string {
  if (!text) return '';
  let cleaned = text.replace(ACTION_BLOCK_REGEX, '');
  if (hideIncompleteTail) {
    cleaned = cleaned.replace(INCOMPLETE_ACTION_TAIL_REGEX, '');
  }
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

export function hasIncompleteWorkspaceActionBlock(text: string): WorkspaceActionType | null {
  if (!text) return null;
  const withoutComplete = text.replace(ACTION_BLOCK_REGEX, '');
  const match = withoutComplete.match(INCOMPLETE_ACTION_TAIL_REGEX);
  if (!match) return null;
  return match[1].toLowerCase() as WorkspaceActionType;
}

function formatReadableDateRange(startIso: string, endIso: string, lang: Language): string {
  try {
    const start = new Date(startIso);
    const end = new Date(endIso);
    const locale = lang === 'tr' ? 'tr-TR' : 'en-US';
    const dayStr = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(start);
    const startTime = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(start);
    const endTime = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(end);
    return `${dayStr} · ${startTime} – ${endTime}`;
  } catch {
    return `${startIso} – ${endIso}`;
  }
}

function toDatetimeLocalValue(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

interface SingleActionCardProps {
  proposal: WorkspaceActionProposal;
  lang: Language;
  workspaceConnected: boolean;
  githubConnected: boolean;
  onConnectWorkspace: () => void;
  onConnectGitHub: () => void;
}

function SingleWorkspaceActionCard({
  proposal,
  lang,
  workspaceConnected,
  githubConnected,
  onConnectWorkspace,
  onConnectGitHub,
}: SingleActionCardProps) {
  const isTr = lang === 'tr';
  const [status, setStatus] = useState<'idle' | 'executing' | 'done' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [resultLink, setResultLink] = useState<string | undefined>(undefined);
  const [resultNote, setResultNote] = useState('');
  const [editing, setEditing] = useState(false);

  // Editable draft fields so user can verify/tweak before 1-tap approval
  const [calSummary, setCalSummary] = useState(
    proposal.kind === 'calendar-event' ? proposal.summary : ''
  );
  const [calStartLocal, setCalStartLocal] = useState(
    proposal.kind === 'calendar-event' ? toDatetimeLocalValue(proposal.startIso) : ''
  );
  const [calEndLocal, setCalEndLocal] = useState(
    proposal.kind === 'calendar-event' ? toDatetimeLocalValue(proposal.endIso) : ''
  );
  const [calLocation, setCalLocation] = useState(
    proposal.kind === 'calendar-event' ? proposal.location || '' : ''
  );
  const [calDesc, setCalDesc] = useState(
    proposal.kind === 'calendar-event' ? proposal.description || '' : ''
  );

  const [taskTitle, setTaskTitle] = useState(
    proposal.kind === 'google-task' ? proposal.title : ''
  );
  const [taskDue, setTaskDue] = useState(
    proposal.kind === 'google-task' ? proposal.dueDate || '' : ''
  );
  const [taskNotes, setTaskNotes] = useState(
    proposal.kind === 'google-task' ? proposal.notes || '' : ''
  );

  const [ghOwner, setGhOwner] = useState(
    proposal.kind === 'github-issue' ? proposal.owner : ''
  );
  const [ghRepo, setGhRepo] = useState(
    proposal.kind === 'github-issue' ? proposal.repo : ''
  );
  const [ghTitle, setGhTitle] = useState(
    proposal.kind === 'github-issue' ? proposal.title : ''
  );
  const [ghBody, setGhBody] = useState(
    proposal.kind === 'github-issue' ? proposal.body || '' : ''
  );

  const needsWorkspace =
    proposal.kind === 'calendar-event' || proposal.kind === 'google-task';
  const isConnected = needsWorkspace ? workspaceConnected : githubConnected;

  const handleApprove = async () => {
    if (status === 'executing' || status === 'done') return;
    setStatus('executing');
    setErrorMsg('');

    try {
      if (proposal.kind === 'calendar-event') {
        const startIso = calStartLocal
          ? new Date(calStartLocal).toISOString()
          : proposal.startIso;
        const endIso = calEndLocal
          ? new Date(calEndLocal).toISOString()
          : proposal.endIso;
        const created = await createCalendarEvent({
          summary: calSummary.trim() || proposal.summary,
          startIso,
          endIso,
          location: calLocation.trim() || undefined,
          description: calDesc.trim() || undefined,
        });
        setResultLink(created.htmlLink);
        setResultNote(isTr ? 'Google Takvim’e eklendi' : 'Added to Google Calendar');
        setStatus('done');
        setEditing(false);
      } else if (proposal.kind === 'google-task') {
        await createGoogleTask({
          title: taskTitle.trim() || proposal.title,
          dueDate: taskDue.trim() || undefined,
          notes: taskNotes.trim() || undefined,
        });
        setResultNote(isTr ? 'Google Görevler’e eklendi' : 'Added to Google Tasks');
        setStatus('done');
        setEditing(false);
      } else if (proposal.kind === 'github-issue') {
        const created = await createGitHubIssue({
          owner: ghOwner.trim() || proposal.owner,
          repo: ghRepo.trim() || proposal.repo,
          title: ghTitle.trim() || proposal.title,
          body: ghBody.trim() || undefined,
        });
        setResultLink(created.htmlUrl);
        setResultNote(
          isTr
            ? `GitHub Issue #${created.number} açıldı`
            : `Opened GitHub Issue #${created.number}`
        );
        setStatus('done');
        setEditing(false);
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isTr ? 'İşlem tamamlanamadı. Lütfen tekrar dene.' : 'Action failed. Please retry.')
      );
      setStatus('error');
    }
  };

  const Icon =
    proposal.kind === 'calendar-event'
      ? Calendar
      : proposal.kind === 'google-task'
        ? CheckSquare
        : GitBranch;

  const badgeLabel =
    proposal.kind === 'calendar-event'
      ? 'Google Calendar'
      : proposal.kind === 'google-task'
        ? 'Google Tasks'
        : `GitHub · ${ghOwner}/${ghRepo}`;

  const approveCta =
    proposal.kind === 'calendar-event'
      ? isTr
        ? 'Onayla ve Takvime Ekle'
        : 'Approve & Add to Calendar'
      : proposal.kind === 'google-task'
        ? isTr
          ? 'Onayla ve Görev Oluştur'
          : 'Approve & Create Task'
        : isTr
          ? 'Onayla ve Issue Aç'
          : 'Approve & Open Issue';

  return (
    <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] overflow-hidden">
      {/* Header Row */}
      <div className="px-4 py-3 border-b border-[var(--bd)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg border border-[var(--bd)] bg-[var(--surf)] flex items-center justify-center shrink-0">
            <Icon className="w-3.5 h-3.5 text-[var(--tx)]" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--mut)] truncate">
              {badgeLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {status !== 'done' && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--bd)] text-[11px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>{editing ? (isTr ? 'Önizle' : 'Preview') : isTr ? 'Düzenle' : 'Edit'}</span>
            </button>
          )}
          <span className="text-[11px] font-mono text-[var(--mut)]">
            {status === 'done'
              ? isTr
                ? 'Onaylandı'
                : 'Done'
              : isTr
                ? 'Onay Bekliyor'
                : 'Pending'}
          </span>
        </div>
      </div>

      {/* Body Preview or Inline Edit */}
      <div className="p-4 space-y-3">
        {!editing ? (
          <>
            {proposal.kind === 'calendar-event' && (
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-[var(--tx)] leading-snug">
                  {calSummary || proposal.summary}
                </p>
                <p className="text-xs font-mono text-[var(--mut)] tabular-nums">
                  {formatReadableDateRange(
                    calStartLocal ? new Date(calStartLocal).toISOString() : proposal.startIso,
                    calEndLocal ? new Date(calEndLocal).toISOString() : proposal.endIso,
                    lang
                  )}
                </p>
                {calLocation && (
                  <p className="text-xs text-[var(--mut)]">
                    {isTr ? 'Konum: ' : 'Location: '}
                    <span className="text-[var(--tx)]">{calLocation}</span>
                  </p>
                )}
                {calDesc && (
                  <p className="text-xs text-[var(--mut)] leading-relaxed whitespace-pre-line">
                    {calDesc}
                  </p>
                )}
              </div>
            )}

            {proposal.kind === 'google-task' && (
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-[var(--tx)] leading-snug">
                  {taskTitle || proposal.title}
                </p>
                {taskDue && (
                  <p className="text-xs font-mono text-[var(--mut)] tabular-nums">
                    {isTr ? 'Teslim: ' : 'Due: '}
                    {taskDue}
                  </p>
                )}
                {taskNotes && (
                  <p className="text-xs text-[var(--mut)] leading-relaxed whitespace-pre-line">
                    {taskNotes}
                  </p>
                )}
              </div>
            )}

            {proposal.kind === 'github-issue' && (
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-[var(--tx)] leading-snug">
                  {ghTitle || proposal.title}
                </p>
                {ghBody && (
                  <p className="text-xs text-[var(--mut)] leading-relaxed whitespace-pre-line line-clamp-4">
                    {ghBody}
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-2.5 text-xs">
            {proposal.kind === 'calendar-event' && (
              <>
                <input
                  type="text"
                  value={calSummary}
                  onChange={(e) => setCalSummary(e.target.value)}
                  placeholder={isTr ? 'Etkinlik başlığı' : 'Event title'}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="datetime-local"
                    value={calStartLocal}
                    onChange={(e) => setCalStartLocal(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
                  />
                  <input
                    type="datetime-local"
                    value={calEndLocal}
                    onChange={(e) => setCalEndLocal(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
                  />
                </div>
                <input
                  type="text"
                  value={calLocation}
                  onChange={(e) => setCalLocation(e.target.value)}
                  placeholder={isTr ? 'Konum (isteğe bağlı)' : 'Location (optional)'}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
                />
                <textarea
                  rows={2}
                  value={calDesc}
                  onChange={(e) => setCalDesc(e.target.value)}
                  placeholder={isTr ? 'Açıklama (isteğe bağlı)' : 'Description (optional)'}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)] resize-none"
                />
              </>
            )}

            {proposal.kind === 'google-task' && (
              <>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder={isTr ? 'Görev başlığı' : 'Task title'}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
                />
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
                />
                <textarea
                  rows={2}
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  placeholder={isTr ? 'Notlar (isteğe bağlı)' : 'Notes (optional)'}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)] resize-none"
                />
              </>
            )}

            {proposal.kind === 'github-issue' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={ghOwner}
                    onChange={(e) => setGhOwner(e.target.value)}
                    placeholder="owner"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
                  />
                  <input
                    type="text"
                    value={ghRepo}
                    onChange={(e) => setGhRepo(e.target.value)}
                    placeholder="repo"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
                  />
                </div>
                <input
                  type="text"
                  value={ghTitle}
                  onChange={(e) => setGhTitle(e.target.value)}
                  placeholder={isTr ? 'Issue başlığı' : 'Issue title'}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
                />
                <textarea
                  rows={3}
                  value={ghBody}
                  onChange={(e) => setGhBody(e.target.value)}
                  placeholder={isTr ? 'Issue açıklaması' : 'Issue body'}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)] resize-none"
                />
              </>
            )}
          </div>
        )}

        {/* Error Row */}
        {status === 'error' && errorMsg && (
          <div className="flex items-start gap-2 p-2.5 rounded-lg border border-[var(--bd)] bg-[var(--surf)] text-xs text-[var(--tx)]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1">{errorMsg}</span>
          </div>
        )}

        {/* Action Footer */}
        <div className="pt-2.5 border-t border-[var(--bd)]/75 flex flex-wrap items-center justify-between gap-2.5">
          {status === 'done' ? (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--tx)]">
                <Check className="w-4 h-4" />
                <span>{resultNote}</span>
              </span>
              {resultLink && (
                <a
                  href={resultLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] underline underline-offset-4"
                >
                  <span>{isTr ? 'Görüntüle' : 'Open'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          ) : !isConnected ? (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[var(--mut)]">
                {needsWorkspace
                  ? isTr
                    ? 'Onaylamak için Google Workspace bağla'
                    : 'Connect Google Workspace to execute'
                  : isTr
                    ? 'Onaylamak için GitHub bağla'
                    : 'Connect GitHub to open issue'}
              </span>
              <button
                type="button"
                onClick={needsWorkspace ? onConnectWorkspace : onConnectGitHub}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-xs font-semibold hover:opacity-88 transition-opacity cursor-pointer"
              >
                <Plug className="w-3.5 h-3.5" />
                <span>
                  {needsWorkspace
                    ? isTr
                      ? 'Workspace Bağla'
                      : 'Connect Workspace'
                    : isTr
                      ? 'GitHub Bağla'
                      : 'Connect GitHub'}
                </span>
              </button>
            </div>
          ) : (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] text-[var(--mut)]">
                {isTr ? 'Sen onaylayana kadar işlem yapılmaz' : 'No change until you tap Approve'}
              </span>
              <button
                type="button"
                disabled={status === 'executing'}
                onClick={handleApprove}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-xs font-semibold hover:opacity-88 disabled:opacity-60 transition-opacity cursor-pointer"
              >
                {status === 'executing' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isTr ? 'Uygulanıyor…' : 'Applying…'}</span>
                  </>
                ) : status === 'error' ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isTr ? 'Tekrar Dene' : 'Retry'}</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{approveCta}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function WorkspaceActionsSection({
  actions,
  lang,
  workspaceConnected,
  githubConnected,
  onConnectWorkspace,
  onConnectGitHub,
}: {
  actions: WorkspaceActionProposal[];
  lang: Language;
  workspaceConnected: boolean;
  githubConnected: boolean;
  onConnectWorkspace: () => void;
  onConnectGitHub: () => void;
}) {
  if (!actions || actions.length === 0) return null;

  return (
    <div className="mt-3 space-y-2.5">
      {actions.map((proposal, idx) => (
        <SingleWorkspaceActionCard
          key={`${proposal.kind}-${idx}-${
            proposal.kind === 'calendar-event'
              ? proposal.summary
              : proposal.kind === 'google-task'
                ? proposal.title
                : proposal.title
          }`}
          proposal={proposal}
          lang={lang}
          workspaceConnected={workspaceConnected}
          githubConnected={githubConnected}
          onConnectWorkspace={onConnectWorkspace}
          onConnectGitHub={onConnectGitHub}
        />
      ))}
    </div>
  );
}

export function StreamingActionPlaceholder({
  type,
  lang,
}: {
  type: WorkspaceActionType;
  lang: Language;
}) {
  const isTr = lang === 'tr';
  const label =
    type === 'calendar-event'
      ? isTr
        ? 'Takvim onay kartı hazırlanıyor…'
        : 'Preparing Calendar approval card…'
      : type === 'google-task'
        ? isTr
          ? 'Google Görev onay kartı hazırlanıyor…'
          : 'Preparing Google Task approval card…'
        : isTr
          ? 'GitHub Issue onay kartı hazırlanıyor…'
          : 'Preparing GitHub Issue approval card…';

  return (
    <div className="mt-3 px-4 py-3 rounded-xl border border-[var(--bd)] bg-[var(--surf)]/70 flex items-center gap-2.5 text-xs text-[var(--mut)]">
      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--tx)] shrink-0" />
      <span className="font-medium text-[var(--tx)]">{label}</span>
    </div>
  );
}
