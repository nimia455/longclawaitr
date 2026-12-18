import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Search,
  RefreshCw,
  Send,
  FileText,
  Reply,
  MessageSquarePlus,
  Check,
  AlertCircle,
  ChevronDown,
  Loader2,
  LogOut,
  Plus,
  Calendar as CalendarIcon,
  MapPin,
  CheckCircle2,
  Circle,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Lock,
  Star,
  BookOpen,
  KeyRound,
  Copy,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  MODAL_BACKDROP_ENTER,
  MODAL_BACKDROP_EXIT,
  MODAL_SHEET_ENTER,
  MODAL_SHEET_EXIT,
} from '../lib/motion';
import {
  GitHubIcon,
  GmailIcon,
  GoogleCalendarIcon,
  GoogleContactsIcon,
  GoogleDocsIcon,
  GoogleDriveIcon,
  GoogleIcon,
  GoogleSheetsIcon,
  GoogleSlidesIcon,
  GoogleTasksIcon,
  LinearIcon,
  NotionIcon,
} from './Icons';
import {
  CreateGitHubIssuePayload,
  GitHubIssueItem,
  GitHubPullItem,
  GitHubRepoItem,
  GitHubUserProfile,
  connectGitHubOAuth,
  connectGitHubWithToken,
  createGitHubIssue,
  disconnectGitHub,
  getGitHubOAuthConfig,
  getGitHubReadme,
  listGitHubIssues,
  listGitHubPulls,
  listGitHubRepos,
} from '../lib/github';
import {
  NotionPageItem,
  NotionWorkspaceProfile,
  connectNotionWithToken,
  disconnectNotion,
  getNotionPageExcerpt,
  searchNotionPages,
} from '../lib/notion';
import {
  LinearIssueItem,
  LinearTeamItem,
  LinearViewerProfile,
  connectLinearWithKey,
  createLinearIssue,
  disconnectLinear,
  listLinearIssues,
  listLinearTeams,
} from '../lib/linear';
import { copyTextReliable } from '../lib/clipboard';
import {
  GmailDraftPayload,
  GmailMessageSummary,
  createGmailDraft,
  listGmailMessages,
  sendGmailMessage,
} from '../lib/gmail';
import {
  CalendarEventItem,
  ConnectorId,
  CreateCalendarEventPayload,
  CreateGoogleTaskPayload,
  DriveFileItem,
  GoogleContactItem,
  GoogleSheetPreview,
  GoogleSlideDeckOutline,
  GoogleTaskItem,
  WorkspaceConnectorToggles,
  connectWorkspace,
  createCalendarEvent,
  createGoogleTask,
  disconnectWorkspace,
  formatMimeTypeLabel,
  getGoogleDocText,
  getGoogleSheetPreview,
  getGoogleSlideOutline,
  listCalendarEvents,
  listDriveFiles,
  listGoogleContacts,
  listGoogleDocs,
  listGoogleSheets,
  listGoogleSlides,
  listGoogleTasks,
  readDriveFileTextPreview,
  updateGoogleTaskStatus,
} from '../lib/workspace';
import { Language, TRANSLATIONS } from '../lib/i18n';

export interface PendingGmailAction {
  mode: 'send' | 'draft';
  payload: GmailDraftPayload;
}

export type PendingWorkspaceMutation =
  | { type: 'gmail_send'; payload: GmailDraftPayload }
  | { type: 'gmail_draft'; payload: GmailDraftPayload }
  | { type: 'calendar_create'; payload: CreateCalendarEventPayload }
  | { type: 'task_create'; payload: CreateGoogleTaskPayload }
  | { type: 'task_toggle'; task: GoogleTaskItem; nextCompleted: boolean }
  | { type: 'github_issue_create'; payload: CreateGitHubIssuePayload }
  | {
      type: 'linear_issue_create';
      payload: { teamId: string; teamName: string; title: string; description?: string };
    };

interface GmailConfirmActionDialogProps {
  action: PendingGmailAction | null;
  lang: Language;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function GmailConfirmActionDialog({
  action,
  lang,
  submitting,
  onCancel,
  onConfirm,
}: GmailConfirmActionDialogProps) {
  const mutation: PendingWorkspaceMutation | null = action
    ? action.mode === 'send'
      ? { type: 'gmail_send', payload: action.payload }
      : { type: 'gmail_draft', payload: action.payload }
    : null;
  return (
    <WorkspaceConfirmMutationDialog
      action={mutation}
      lang={lang}
      submitting={submitting}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

interface WorkspaceConfirmMutationDialogProps {
  action: PendingWorkspaceMutation | null;
  lang: Language;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function WorkspaceConfirmMutationDialog({
  action,
  lang,
  submitting,
  onCancel,
  onConfirm,
}: WorkspaceConfirmMutationDialogProps) {
  const cText = TRANSLATIONS[lang].chat.connectors;
  const isTr = lang === 'tr';

  const getHeaderMeta = () => {
    if (!action) return null;
    switch (action.type) {
      case 'gmail_send':
        return {
          icon: <GmailIcon className="w-6 h-6 shrink-0 mt-0.5" />,
          title: cText.confirmSendTitle,
          desc: cText.confirmSendDesc,
          confirmLabel: cText.confirmSendButton,
          busyLabel: cText.sending,
        };
      case 'gmail_draft':
        return {
          icon: <GmailIcon className="w-6 h-6 shrink-0 mt-0.5" />,
          title: cText.confirmDraftTitle,
          desc: cText.confirmDraftDesc,
          confirmLabel: cText.confirmDraftButton,
          busyLabel: cText.savingDraft,
        };
      case 'calendar_create':
        return {
          icon: <GoogleCalendarIcon className="w-6 h-6 shrink-0 mt-0.5" />,
          title: isTr ? 'Bu etkinlik Google Takvim’e eklensin mi?' : 'Add this event to Google Calendar?',
          desc: isTr
            ? 'Onayladığında aşağıdaki etkinlik birincil Google Takvim hesabında oluşturulacaktır.'
            : 'Once confirmed, this event will be created on your primary Google Calendar.',
          confirmLabel: isTr ? 'Onayla ve Oluştur' : 'Confirm & Create',
          busyLabel: isTr ? 'Oluşturuluyor...' : 'Creating...',
        };
      case 'task_create':
        return {
          icon: <GoogleTasksIcon className="w-6 h-6 shrink-0 mt-0.5" />,
          title: isTr ? 'Bu görev Google Görevler’e eklensin mi?' : 'Add this task to Google Tasks?',
          desc: isTr
            ? 'Onayladığında aşağıdaki görev varsayılan Google Görevler listene eklenecektir.'
            : 'Once confirmed, this task will be added to your default Google Tasks list.',
          confirmLabel: isTr ? 'Onayla ve Ekle' : 'Confirm & Add',
          busyLabel: isTr ? 'Ekleniyor...' : 'Adding...',
        };
      case 'task_toggle':
        return {
          icon: <GoogleTasksIcon className="w-6 h-6 shrink-0 mt-0.5" />,
          title: action.nextCompleted
            ? isTr
              ? 'Görev tamamlandı olarak işaretlensin mi?'
              : 'Mark this Google Task as completed?'
            : isTr
              ? 'Görev tekrar açık duruma alınsın mı?'
              : 'Reopen this Google Task?',
          desc: isTr
            ? 'Onayladığında bu görevin durumu Google Görevler hesabında güncellenecektir.'
            : 'Once confirmed, this task status will be updated in your Google Tasks account.',
          confirmLabel: isTr ? 'Onayla ve Güncelle' : 'Confirm & Update',
          busyLabel: isTr ? 'Güncelleniyor...' : 'Updating...',
        };
      case 'github_issue_create':
        return {
          icon: <GitHubIcon className="w-6 h-6 shrink-0 mt-0.5 text-[var(--tx)]" />,
          title: isTr ? 'Bu GitHub issue kaydı oluşturulsun mu?' : 'Create this GitHub issue?',
          desc: isTr
            ? `Onayladığında ${action.payload.owner}/${action.payload.repo} deposunda yeni bir issue açılacaktır.`
            : `Once confirmed, a new issue will be opened in ${action.payload.owner}/${action.payload.repo}.`,
          confirmLabel: isTr ? 'Onayla ve Oluştur' : 'Confirm & Create',
          busyLabel: isTr ? 'Oluşturuluyor...' : 'Creating...',
        };
      case 'linear_issue_create':
        return {
          icon: <LinearIcon className="w-6 h-6 shrink-0 mt-0.5 text-[var(--tx)]" />,
          title: isTr ? 'Bu Linear kaydı oluşturulsun mu?' : 'Create this Linear issue?',
          desc: isTr
            ? `Onayladığında ${action.payload.teamName} ekibinde yeni bir Linear issue açılacaktır.`
            : `Once confirmed, a new issue will be created in ${action.payload.teamName}.`,
          confirmLabel: isTr ? 'Onayla ve Oluştur' : 'Confirm & Create',
          busyLabel: isTr ? 'Oluşturuluyor...' : 'Creating...',
        };
    }
  };

  const meta = getHeaderMeta();

  return (
    <AnimatePresence>
      {action && meta && (
        <motion.div
          key="workspace-confirm-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: MODAL_BACKDROP_ENTER }}
          exit={{ opacity: 0, transition: MODAL_BACKDROP_EXIT }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-black/58 dark:bg-black/72"
          onClick={() => {
            if (!submitting) onCancel();
          }}
        >
          <motion.div
            key="workspace-confirm-sheet"
            initial={{ opacity: 0, scale: 0.985, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: MODAL_SHEET_ENTER }}
            exit={{ opacity: 0, scale: 0.985, y: 8, transition: MODAL_SHEET_EXIT }}
            role="alertdialog"
            aria-modal="true"
            className="surface-3d-elevated w-full max-w-[460px] max-h-[88dvh] overflow-y-auto text-[var(--tx)] rounded-2xl p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              {meta.icon}
              <div className="flex-1 min-w-0">
                <h4 className="font-display text-lg font-normal leading-snug">
                  {meta.title}
                </h4>
                <p className="text-xs text-[var(--mut)] mt-1 leading-relaxed">{meta.desc}</p>
              </div>
            </div>

            <div className="border-y border-[var(--bd)]/75 py-3.5 space-y-2 text-xs">
              {(action.type === 'gmail_send' || action.type === 'gmail_draft') && (
                <>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[var(--mut)] shrink-0 w-14">{cText.toLabel}:</span>
                    <span className="font-medium text-[var(--tx)] break-all">
                      {action.payload.to || '—'}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[var(--mut)] shrink-0 w-14">{cText.subjectLabel}:</span>
                    <span className="font-medium text-[var(--tx)] break-words">
                      {action.payload.subject || '—'}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[var(--bd)]/50">
                    <p className="text-[var(--tx)]/90 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto text-[13px]">
                      {action.payload.body || '—'}
                    </p>
                  </div>
                </>
              )}

              {action.type === 'calendar_create' && (
                <>
                  <p className="text-[14px] font-semibold text-[var(--tx)]">
                    {action.payload.summary}
                  </p>
                  <p className="text-[var(--mut)]">
                    {new Date(action.payload.startIso).toLocaleString(isTr ? 'tr-TR' : 'en-US')} →{' '}
                    {new Date(action.payload.endIso).toLocaleTimeString(isTr ? 'tr-TR' : 'en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                  {action.payload.location && (
                    <p className="text-[var(--tx)]/85">{action.payload.location}</p>
                  )}
                  {action.payload.description && (
                    <p className="text-[var(--tx)]/85 whitespace-pre-wrap pt-1">
                      {action.payload.description}
                    </p>
                  )}
                </>
              )}

              {action.type === 'task_create' && (
                <>
                  <p className="text-[14px] font-semibold text-[var(--tx)]">
                    {action.payload.title}
                  </p>
                  {action.payload.dueDate && (
                    <p className="text-[var(--mut)]">
                      {isTr ? 'Son tarih' : 'Due'}: {action.payload.dueDate}
                    </p>
                  )}
                  {action.payload.notes && (
                    <p className="text-[var(--tx)]/85 whitespace-pre-wrap pt-1">
                      {action.payload.notes}
                    </p>
                  )}
                </>
              )}

              {action.type === 'task_toggle' && (
                <p className="text-[14px] font-semibold text-[var(--tx)]">{action.task.title}</p>
              )}

              {action.type === 'github_issue_create' && (
                <>
                  <p className="text-[11px] font-medium text-[var(--mut)]">
                    {action.payload.owner}/{action.payload.repo}
                  </p>
                  <p className="text-[14px] font-semibold text-[var(--tx)]">
                    {action.payload.title}
                  </p>
                  {action.payload.body && (
                    <p className="text-[var(--tx)]/85 whitespace-pre-wrap pt-1 max-h-40 overflow-y-auto">
                      {action.payload.body}
                    </p>
                  )}
                </>
              )}

              {action.type === 'linear_issue_create' && (
                <>
                  <p className="text-[11px] font-medium text-[var(--mut)]">
                    Linear · {action.payload.teamName}
                  </p>
                  <p className="text-[14px] font-semibold text-[var(--tx)]">
                    {action.payload.title}
                  </p>
                  {action.payload.description && (
                    <p className="text-[var(--tx)]/85 whitespace-pre-wrap pt-1 max-h-40 overflow-y-auto">
                      {action.payload.description}
                    </p>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={onCancel}
                className="px-4 py-2.5 rounded-full text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer disabled:opacity-40"
              >
                {cText.cancelButton}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={onConfirm}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium bg-[var(--ac)] text-[var(--on)] hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{meta.busyLabel}</span>
                  </>
                ) : (
                  <span>{meta.confirmLabel}</span>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ConnectorsModalProps {
  isOpen: boolean;
  initialConnector?: ConnectorId;
  lang: Language;
  workspaceConnected: boolean;
  workspaceEmail: string | null;
  githubConnected: boolean;
  githubUser: GitHubUserProfile | null;
  notionConnected: boolean;
  notionProfile: NotionWorkspaceProfile | null;
  linearConnected: boolean;
  linearViewer: LinearViewerProfile | null;
  connectorToggles: WorkspaceConnectorToggles;
  onToggleConnector: (id: ConnectorId, enabled: boolean) => void;
  onWorkspaceConnected: (email: string) => void;
  onWorkspaceDisconnected: () => void;
  onGitHubConnected: (user: GitHubUserProfile) => void;
  onGitHubDisconnected: () => void;
  onNotionConnected: (profile: NotionWorkspaceProfile) => void;
  onNotionDisconnected: () => void;
  onLinearConnected: (viewer: LinearViewerProfile) => void;
  onLinearDisconnected: () => void;
  onAttachContextToChat: (formattedSnippet: string) => void;
  onClose: () => void;
}

function formatShortDate(rawDate: string, lang: Language): string {
  if (!rawDate) return '';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate.slice(0, 16);
  try {
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
      month: 'short',
      day: 'numeric',
    }).format(parsed);
  } catch {
    return rawDate.slice(0, 16);
  }
}

function formatEventDateRange(start: string, end: string, lang: Language): string {
  if (!start) return '';
  const s = new Date(start);
  if (Number.isNaN(s.getTime())) return start;
  const locale = lang === 'tr' ? 'tr-TR' : 'en-US';
  if (!start.includes('T')) {
    return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', weekday: 'short' }).format(s);
  }
  const datePart = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(s);
  if (!end) return datePart;
  const e = new Date(end);
  if (Number.isNaN(e.getTime())) return datePart;
  const endTime = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(e);
  return `${datePart} – ${endTime}`;
}

function formatSenderName(rawFrom: string): string {
  if (!rawFrom) return 'Unknown';
  const match = rawFrom.match(/^"?([^"<]+)"?\s*</);
  if (match && match[1].trim()) return match[1].trim();
  return rawFrom.replace(/[<>]/g, '').trim();
}

function extractEmailAddress(rawFrom: string): string {
  const match = rawFrom.match(/<([^>]+)>/);
  if (match && match[1]) return match[1].trim();
  return rawFrom.trim();
}

export function ConnectorsModal({
  isOpen,
  initialConnector = 'gmail',
  lang,
  workspaceConnected,
  workspaceEmail,
  githubConnected,
  githubUser,
  notionConnected,
  notionProfile,
  linearConnected,
  linearViewer,
  connectorToggles,
  onToggleConnector,
  onWorkspaceConnected,
  onWorkspaceDisconnected,
  onGitHubConnected,
  onGitHubDisconnected,
  onNotionConnected,
  onNotionDisconnected,
  onLinearConnected,
  onLinearDisconnected,
  onAttachContextToChat,
  onClose,
}: ConnectorsModalProps) {
  const t = TRANSLATIONS[lang];
  const cText = t.chat.connectors;
  const isTr = lang === 'tr';

  const isDevConnector = (id: ConnectorId) => id === 'github' || id === 'notion' || id === 'linear';
  const [activeCategory, setActiveCategory] = useState<'google' | 'dev'>(() =>
    isDevConnector(initialConnector) ? 'dev' : 'google'
  );
  const [activeConnector, setActiveConnector] = useState<ConnectorId>(initialConnector);
  const [connecting, setConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Gmail state
  const [gmailSubTab, setGmailSubTab] = useState<'inbox' | 'compose'>('inbox');
  const [gmailQuery, setGmailQuery] = useState('');
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [loadingGmail, setLoadingGmail] = useState(false);
  const [expandedEmailId, setExpandedEmailId] = useState<string | null>(null);
  const [toField, setToField] = useState('');
  const [subjectField, setSubjectField] = useState('');
  const [bodyField, setBodyField] = useState('');

  // Calendar state
  const [calendarSubTab, setCalendarSubTab] = useState<'upcoming' | 'new'>('upcoming');
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [loadingCalendar, setLoadingCalendar] = useState(false);
  const [evSummary, setEvSummary] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evStartTime, setEvStartTime] = useState('10:00');
  const [evEndTime, setEvEndTime] = useState('11:00');
  const [evLocation, setEvLocation] = useState('');
  const [evNotes, setEvNotes] = useState('');

  // Drive state
  const [driveQuery, setDriveQuery] = useState('');
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [attachingDriveId, setAttachingDriveId] = useState<string | null>(null);

  // Docs state
  const [docsQuery, setDocsQuery] = useState('');
  const [docFiles, setDocFiles] = useState<DriveFileItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [docPreviews, setDocPreviews] = useState<Record<string, string>>({});
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);

  // Tasks state
  const [tasksList, setTasksList] = useState<GoogleTaskItem[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');

  // GitHub state
  const [githubOAuthConfig, setGitHubOAuthConfig] = useState<{
    oauthConfigured: boolean;
    callbackUrl: string;
  } | null>(null);
  const [githubConnecting, setGitHubConnecting] = useState(false);
  const [githubPatInput, setGitHubPatInput] = useState('');
  const [showGitHubPatForm, setShowGitHubPatForm] = useState(false);
  const [copiedCallbackUrl, setCopiedCallbackUrl] = useState(false);
  const [githubQuery, setGitHubQuery] = useState('');
  const [githubRepos, setGitHubRepos] = useState<GitHubRepoItem[]>([]);
  const [loadingGitHubRepos, setLoadingGitHubRepos] = useState(false);
  const [selectedRepoFullName, setSelectedRepoFullName] = useState<string | null>(null);
  const [repoSubTab, setRepoSubTab] = useState<'readme' | 'issues' | 'pulls'>('issues');
  const [repoIssues, setRepoIssues] = useState<Record<string, GitHubIssueItem[]>>({});
  const [repoPulls, setRepoPulls] = useState<Record<string, GitHubPullItem[]>>({});
  const [repoReadmes, setRepoReadmes] = useState<Record<string, string>>({});
  const [loadingRepoDetail, setLoadingRepoDetail] = useState(false);
  const [newIssueTitle, setNewIssueTitle] = useState('');
  const [newIssueBody, setNewIssueBody] = useState('');

  // Sheets state
  const [sheetsQuery, setSheetsQuery] = useState('');
  const [sheetFiles, setSheetFiles] = useState<DriveFileItem[]>([]);
  const [loadingSheets, setLoadingSheets] = useState(false);
  const [expandedSheetId, setExpandedSheetId] = useState<string | null>(null);
  const [sheetPreviews, setSheetPreviews] = useState<Record<string, GoogleSheetPreview>>({});
  const [loadingSheetId, setLoadingSheetId] = useState<string | null>(null);

  // Slides state
  const [slidesQuery, setSlidesQuery] = useState('');
  const [slideFiles, setSlideFiles] = useState<DriveFileItem[]>([]);
  const [loadingSlides, setLoadingSlides] = useState(false);
  const [expandedSlideId, setExpandedSlideId] = useState<string | null>(null);
  const [slideOutlines, setSlideOutlines] = useState<Record<string, GoogleSlideDeckOutline>>({});
  const [loadingSlideId, setLoadingSlideId] = useState<string | null>(null);

  // Contacts state
  const [contactsQuery, setContactsQuery] = useState('');
  const [contactsList, setContactsList] = useState<GoogleContactItem[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);

  // Notion state
  const [notionTokenInput, setNotionTokenInput] = useState('');
  const [notionConnecting, setNotionConnecting] = useState(false);
  const [notionQuery, setNotionQuery] = useState('');
  const [notionPages, setNotionPages] = useState<NotionPageItem[]>([]);
  const [loadingNotion, setLoadingNotion] = useState(false);
  const [expandedNotionId, setExpandedNotionId] = useState<string | null>(null);
  const [notionExcerpts, setNotionExcerpts] = useState<Record<string, string>>({});
  const [loadingNotionPageId, setLoadingNotionPageId] = useState<string | null>(null);

  // Linear state
  const [linearKeyInput, setLinearKeyInput] = useState('');
  const [linearConnecting, setLinearConnecting] = useState(false);
  const [linearQuery, setLinearQuery] = useState('');
  const [linearIssues, setLinearIssues] = useState<LinearIssueItem[]>([]);
  const [linearTeams, setLinearTeams] = useState<LinearTeamItem[]>([]);
  const [loadingLinear, setLoadingLinear] = useState(false);
  const [newLinearTeamId, setNewLinearTeamId] = useState('');
  const [newLinearTitle, setNewLinearTitle] = useState('');
  const [newLinearDesc, setNewLinearDesc] = useState('');

  // Mandatory explicit confirmation state for ALL mutating Workspace, GitHub & Linear API calls
  const [pendingMutation, setPendingMutation] = useState<PendingWorkspaceMutation | null>(null);
  const [executingMutation, setExecutingMutation] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveConnector(initialConnector);
      setActiveCategory(isDevConnector(initialConnector) ? 'dev' : 'google');
    }
  }, [isOpen, initialConnector]);

  const handleSessionError = useCallback(
    (err: any) => {
      if (
        err?.code === 'GMAIL_TOKEN_EXPIRED' ||
        err?.code === 'GMAIL_AUTH_REQUIRED' ||
        err?.code === 'WORKSPACE_TOKEN_EXPIRED' ||
        err?.code === 'WORKSPACE_AUTH_REQUIRED'
      ) {
        onWorkspaceDisconnected();
        setErrorMsg(
          isTr
            ? 'Google Workspace oturumunun süresi doldu. Lütfen tekrar bağlan.'
            : 'Your Google Workspace session expired. Please reconnect.'
        );
      } else {
        setErrorMsg(err?.message || cText.connectFailed);
      }
    },
    [onWorkspaceDisconnected, isTr, cText.connectFailed]
  );

  const loadGmail = useCallback(
    async (qOverride?: string) => {
      if (!workspaceConnected) return;
      setLoadingGmail(true);
      setErrorMsg(null);
      try {
        const q = qOverride !== undefined ? qOverride : gmailQuery;
        const list = await listGmailMessages({ query: q || 'in:inbox', maxResults: 10 });
        setGmailMessages(list);
      } catch (err) {
        handleSessionError(err);
      } finally {
        setLoadingGmail(false);
      }
    },
    [workspaceConnected, gmailQuery, handleSessionError]
  );

  const loadCalendar = useCallback(async () => {
    if (!workspaceConnected) return;
    setLoadingCalendar(true);
    setErrorMsg(null);
    try {
      const items = await listCalendarEvents(12);
      setCalendarEvents(items);
    } catch (err) {
      handleSessionError(err);
    } finally {
      setLoadingCalendar(false);
    }
  }, [workspaceConnected, handleSessionError]);

  const loadDrive = useCallback(
    async (qOverride?: string) => {
      if (!workspaceConnected) return;
      setLoadingDrive(true);
      setErrorMsg(null);
      try {
        const q = qOverride !== undefined ? qOverride : driveQuery;
        const files = await listDriveFiles({ query: q, maxResults: 12 });
        setDriveFiles(files);
      } catch (err) {
        handleSessionError(err);
      } finally {
        setLoadingDrive(false);
      }
    },
    [workspaceConnected, driveQuery, handleSessionError]
  );

  const loadDocs = useCallback(
    async (qOverride?: string) => {
      if (!workspaceConnected) return;
      setLoadingDocs(true);
      setErrorMsg(null);
      try {
        const q = qOverride !== undefined ? qOverride : docsQuery;
        const files = await listGoogleDocs({ query: q, maxResults: 10 });
        setDocFiles(files);
      } catch (err) {
        handleSessionError(err);
      } finally {
        setLoadingDocs(false);
      }
    },
    [workspaceConnected, docsQuery, handleSessionError]
  );

  const loadTasks = useCallback(async () => {
    if (!workspaceConnected) return;
    setLoadingTasks(true);
    setErrorMsg(null);
    try {
      const list = await listGoogleTasks(18);
      setTasksList(list);
    } catch (err) {
      handleSessionError(err);
    } finally {
      setLoadingTasks(false);
    }
  }, [workspaceConnected, handleSessionError]);

  const handleGitHubError = useCallback(
    (err: any) => {
      if (err?.code === 'GITHUB_TOKEN_EXPIRED' || err?.code === 'GITHUB_AUTH_REQUIRED') {
        onGitHubDisconnected();
        setErrorMsg(
          isTr
            ? 'GitHub oturumunun süresi doldu. Lütfen tekrar bağlan.'
            : 'Your GitHub session expired. Please reconnect.'
        );
      } else {
        setErrorMsg(err?.message || (isTr ? 'GitHub bağlantısı başarısız.' : 'GitHub request failed.'));
      }
    },
    [onGitHubDisconnected, isTr]
  );

  const loadGitHubRepos = useCallback(
    async (qOverride?: string) => {
      if (!githubConnected) return;
      setLoadingGitHubRepos(true);
      setErrorMsg(null);
      try {
        const q = qOverride !== undefined ? qOverride : githubQuery;
        const repos = await listGitHubRepos({ query: q, perPage: 30 });
        setGitHubRepos(repos);
      } catch (err) {
        handleGitHubError(err);
      } finally {
        setLoadingGitHubRepos(false);
      }
    },
    [githubConnected, githubQuery, handleGitHubError]
  );

  const loadRepoDetail = useCallback(
    async (repo: GitHubRepoItem, tab: 'readme' | 'issues' | 'pulls') => {
      if (!githubConnected) return;
      const key = repo.fullName;
      setLoadingRepoDetail(true);
      setErrorMsg(null);
      try {
        if (tab === 'issues') {
          const list = await listGitHubIssues(repo.owner, repo.name);
          setRepoIssues((prev) => ({ ...prev, [key]: list }));
        } else if (tab === 'pulls') {
          const list = await listGitHubPulls(repo.owner, repo.name);
          setRepoPulls((prev) => ({ ...prev, [key]: list }));
        } else {
          const rd = await getGitHubReadme(repo.owner, repo.name);
          setRepoReadmes((prev) => ({ ...prev, [key]: rd.content }));
        }
      } catch (err) {
        handleGitHubError(err);
      } finally {
        setLoadingRepoDetail(false);
      }
    },
    [githubConnected, handleGitHubError]
  );

  const loadSheets = useCallback(
    async (qOverride?: string) => {
      if (!workspaceConnected) return;
      setLoadingSheets(true);
      setErrorMsg(null);
      try {
        const q = qOverride !== undefined ? qOverride : sheetsQuery;
        const files = await listGoogleSheets({ query: q, maxResults: 12 });
        setSheetFiles(files);
      } catch (err) {
        handleSessionError(err);
      } finally {
        setLoadingSheets(false);
      }
    },
    [workspaceConnected, sheetsQuery, handleSessionError]
  );

  const loadSlides = useCallback(
    async (qOverride?: string) => {
      if (!workspaceConnected) return;
      setLoadingSlides(true);
      setErrorMsg(null);
      try {
        const q = qOverride !== undefined ? qOverride : slidesQuery;
        const files = await listGoogleSlides({ query: q, maxResults: 12 });
        setSlideFiles(files);
      } catch (err) {
        handleSessionError(err);
      } finally {
        setLoadingSlides(false);
      }
    },
    [workspaceConnected, slidesQuery, handleSessionError]
  );

  const loadContacts = useCallback(
    async (qOverride?: string) => {
      if (!workspaceConnected) return;
      setLoadingContacts(true);
      setErrorMsg(null);
      try {
        const q = qOverride !== undefined ? qOverride : contactsQuery;
        const items = await listGoogleContacts({ query: q, pageSize: 50 });
        setContactsList(items);
      } catch (err) {
        handleSessionError(err);
      } finally {
        setLoadingContacts(false);
      }
    },
    [workspaceConnected, contactsQuery, handleSessionError]
  );

  const loadNotionPages = useCallback(
    async (qOverride?: string) => {
      if (!notionConnected) return;
      setLoadingNotion(true);
      setErrorMsg(null);
      try {
        const q = qOverride !== undefined ? qOverride : notionQuery;
        const items = await searchNotionPages({ query: q, pageSize: 15 });
        setNotionPages(items);
      } catch (err: any) {
        setErrorMsg(err?.message || (isTr ? 'Notion sayfaları alınamadı.' : 'Failed to load Notion pages.'));
      } finally {
        setLoadingNotion(false);
      }
    },
    [notionConnected, notionQuery, isTr]
  );

  const loadLinearData = useCallback(
    async (qOverride?: string) => {
      if (!linearConnected) return;
      setLoadingLinear(true);
      setErrorMsg(null);
      try {
        const q = qOverride !== undefined ? qOverride : linearQuery;
        const [issues, teams] = await Promise.all([
          listLinearIssues({ query: q, first: 18 }),
          linearTeams.length > 0 ? Promise.resolve(linearTeams) : listLinearTeams(),
        ]);
        setLinearIssues(issues);
        setLinearTeams(teams);
        if (!newLinearTeamId && teams[0]?.id) {
          setNewLinearTeamId(teams[0].id);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || (isTr ? 'Linear verileri alınamadı.' : 'Failed to load Linear issues.'));
      } finally {
        setLoadingLinear(false);
      }
    },
    [linearConnected, linearQuery, linearTeams, newLinearTeamId, isTr]
  );

  useEffect(() => {
    if (!isOpen) return;
    if (activeConnector === 'github') {
      setStatusMsg(null);
      setErrorMsg(null);
      if (!githubConnected) {
        getGitHubOAuthConfig()
          .then((cfg) => {
            setGitHubOAuthConfig(cfg);
            if (!cfg.oauthConfigured) setShowGitHubPatForm(true);
          })
          .catch(() => {});
      } else {
        void loadGitHubRepos();
      }
      return;
    }
    if (activeConnector === 'notion') {
      setStatusMsg(null);
      setErrorMsg(null);
      if (notionConnected) void loadNotionPages();
      return;
    }
    if (activeConnector === 'linear') {
      setStatusMsg(null);
      setErrorMsg(null);
      if (linearConnected) void loadLinearData();
      return;
    }
    if (!workspaceConnected) return;
    setStatusMsg(null);
    setErrorMsg(null);
    if (activeConnector === 'gmail' && gmailSubTab === 'inbox') {
      void loadGmail();
    } else if (activeConnector === 'calendar' && calendarSubTab === 'upcoming') {
      void loadCalendar();
    } else if (activeConnector === 'drive') {
      void loadDrive();
    } else if (activeConnector === 'docs') {
      void loadDocs();
    } else if (activeConnector === 'sheets') {
      void loadSheets();
    } else if (activeConnector === 'slides') {
      void loadSlides();
    } else if (activeConnector === 'contacts') {
      void loadContacts();
    } else if (activeConnector === 'tasks') {
      void loadTasks();
    }
  }, [
    isOpen,
    workspaceConnected,
    githubConnected,
    notionConnected,
    linearConnected,
    activeConnector,
    gmailSubTab,
    calendarSubTab,
  ]);

  const handleConnect = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setConnecting(true);
    try {
      const { emailAddress } = await connectWorkspace();
      onWorkspaceConnected(emailAddress);
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setErrorMsg(err?.message || cText.connectFailed);
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    disconnectWorkspace();
    setGmailMessages([]);
    setCalendarEvents([]);
    setDriveFiles([]);
    setDocFiles([]);
    setSheetFiles([]);
    setSlideFiles([]);
    setContactsList([]);
    setTasksList([]);
    setDocPreviews({});
    setSheetPreviews({});
    setSlideOutlines({});
    setErrorMsg(null);
    setStatusMsg(null);
    onWorkspaceDisconnected();
  };

  const handleConnectNotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notionTokenInput.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setNotionConnecting(true);
    try {
      const profile = await connectNotionWithToken(notionTokenInput);
      setNotionTokenInput('');
      onNotionConnected(profile);
      setStatusMsg(
        isTr
          ? `Notion (${profile.workspaceName}) bağlandı.`
          : `Connected to Notion (${profile.workspaceName}).`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || (isTr ? 'Notion token doğrulanamadı.' : 'Could not verify Notion token.'));
    } finally {
      setNotionConnecting(false);
    }
  };

  const handleDisconnectNotion = () => {
    disconnectNotion();
    setNotionPages([]);
    setNotionExcerpts({});
    setExpandedNotionId(null);
    setErrorMsg(null);
    setStatusMsg(null);
    onNotionDisconnected();
  };

  const handleConnectLinear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linearKeyInput.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setLinearConnecting(true);
    try {
      const viewer = await connectLinearWithKey(linearKeyInput);
      setLinearKeyInput('');
      onLinearConnected(viewer);
      setStatusMsg(
        isTr
          ? `Linear (${viewer.organizationName}) bağlandı.`
          : `Connected to Linear (${viewer.organizationName}).`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || (isTr ? 'Linear API anahtarı doğrulanamadı.' : 'Could not verify Linear API key.'));
    } finally {
      setLinearConnecting(false);
    }
  };

  const handleDisconnectLinear = () => {
    disconnectLinear();
    setLinearIssues([]);
    setLinearTeams([]);
    setNewLinearTeamId('');
    setErrorMsg(null);
    setStatusMsg(null);
    onLinearDisconnected();
  };

  const handleConnectGitHubOAuth = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setGitHubConnecting(true);
    try {
      const { user } = await connectGitHubOAuth();
      onGitHubConnected(user);
      setStatusMsg(
        isTr ? `GitHub (@${user.login}) bağlandı.` : `Connected to GitHub as @${user.login}.`
      );
    } catch (err: any) {
      if (err?.code !== 'github/popup-closed-by-user') {
        setErrorMsg(err?.message || (isTr ? 'GitHub bağlantısı başarısız.' : 'GitHub sign-in failed.'));
        if (err?.code === 'GITHUB_OAUTH_NOT_CONFIGURED') {
          setShowGitHubPatForm(true);
        }
      }
    } finally {
      setGitHubConnecting(false);
    }
  };

  const handleConnectGitHubPat = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = githubPatInput.trim();
    if (!cleaned) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setGitHubConnecting(true);
    try {
      const { user } = await connectGitHubWithToken(cleaned);
      setGitHubPatInput('');
      onGitHubConnected(user);
      setStatusMsg(
        isTr ? `GitHub (@${user.login}) bağlandı.` : `Connected to GitHub as @${user.login}.`
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message || (isTr ? 'GitHub token doğrulanamadı.' : 'Could not verify GitHub token.')
      );
    } finally {
      setGitHubConnecting(false);
    }
  };

  const handleDisconnectGitHub = async () => {
    await disconnectGitHub();
    setGitHubRepos([]);
    setSelectedRepoFullName(null);
    setRepoIssues({});
    setRepoPulls({});
    setRepoReadmes({});
    setErrorMsg(null);
    setStatusMsg(null);
    onGitHubDisconnected();
  };

  const handleExpandDoc = async (docFile: DriveFileItem) => {
    if (expandedDocId === docFile.id) {
      setExpandedDocId(null);
      return;
    }
    setExpandedDocId(docFile.id);
    if (docPreviews[docFile.id] !== undefined) return;
    setLoadingDocId(docFile.id);
    try {
      const text = await getGoogleDocText(docFile.id);
      setDocPreviews((prev) => ({ ...prev, [docFile.id]: text }));
    } catch (err) {
      handleSessionError(err);
    } finally {
      setLoadingDocId(null);
    }
  };

  const handleAttachDriveFile = async (file: DriveFileItem) => {
    setAttachingDriveId(file.id);
    try {
      const preview = await readDriveFileTextPreview(file);
      const header = `[Google Drive · ${file.name}] (${formatMimeTypeLabel(file.mimeType, lang)})`;
      const snippet = preview
        ? `${header}\n\n${preview.slice(0, 4500)}\n\n`
        : `${header}${file.webViewLink ? `\nLink: ${file.webViewLink}` : ''}\n\n`;
      onAttachContextToChat(snippet);
      onClose();
    } finally {
      setAttachingDriveId(null);
    }
  };

  const handleConfirmMutation = async () => {
    if (!pendingMutation) return;
    setExecutingMutation(true);
    setErrorMsg(null);
    try {
      switch (pendingMutation.type) {
        case 'gmail_send':
          await sendGmailMessage(pendingMutation.payload);
          setToField('');
          setSubjectField('');
          setBodyField('');
          setStatusMsg(cText.sentSuccess);
          break;
        case 'gmail_draft':
          await createGmailDraft(pendingMutation.payload);
          setToField('');
          setSubjectField('');
          setBodyField('');
          setStatusMsg(cText.draftSavedSuccess);
          break;
        case 'calendar_create':
          await createCalendarEvent(pendingMutation.payload);
          setEvSummary('');
          setEvLocation('');
          setEvNotes('');
          setCalendarSubTab('upcoming');
          setStatusMsg(
            isTr ? 'Etkinlik Google Takvim’e eklendi.' : 'Event added to Google Calendar.'
          );
          void loadCalendar();
          break;
        case 'task_create':
          await createGoogleTask(pendingMutation.payload);
          setNewTaskTitle('');
          setNewTaskDue('');
          setNewTaskNotes('');
          setStatusMsg(isTr ? 'Görev Google Görevler’e eklendi.' : 'Task added to Google Tasks.');
          void loadTasks();
          break;
        case 'task_toggle': {
          const updated = await updateGoogleTaskStatus(
            pendingMutation.task,
            pendingMutation.nextCompleted
          );
          setTasksList((prev) => prev.map((tk) => (tk.id === updated.id ? updated : tk)));
          setStatusMsg(
            isTr ? 'Görev durumu güncellendi.' : 'Task status updated.'
          );
          break;
        }
        case 'github_issue_create': {
          const created = await createGitHubIssue(pendingMutation.payload);
          const repoKey = `${pendingMutation.payload.owner}/${pendingMutation.payload.repo}`;
          setRepoIssues((prev) => ({
            ...prev,
            [repoKey]: [created, ...(prev[repoKey] || [])],
          }));
          setNewIssueTitle('');
          setNewIssueBody('');
          setStatusMsg(
            isTr
              ? `GitHub issue #${created.number} oluşturuldu.`
              : `GitHub issue #${created.number} created.`
          );
          break;
        }
        case 'linear_issue_create': {
          const created = await createLinearIssue({
            teamId: pendingMutation.payload.teamId,
            title: pendingMutation.payload.title,
            description: pendingMutation.payload.description,
          });
          setLinearIssues((prev) => [created, ...prev]);
          setNewLinearTitle('');
          setNewLinearDesc('');
          setStatusMsg(
            isTr
              ? `Linear kaydı ${created.identifier} oluşturuldu.`
              : `Linear issue ${created.identifier} created.`
          );
          break;
        }
      }
      setPendingMutation(null);
    } catch (err: any) {
      if (pendingMutation.type === 'github_issue_create') {
        handleGitHubError(err);
      } else if (pendingMutation.type === 'linear_issue_create') {
        setErrorMsg(err?.message || (isTr ? 'Linear kaydı oluşturulamadı.' : 'Failed to create Linear issue.'));
      } else {
        handleSessionError(err);
      }
      setPendingMutation(null);
    } finally {
      setExecutingMutation(false);
    }
  };

  const connectorsMeta: Array<{
    id: ConnectorId;
    category: 'google' | 'dev';
    name: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'gmail',
      category: 'google',
      name: 'Gmail',
      desc: cText.gmailDesc,
      icon: <GmailIcon className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'calendar',
      category: 'google',
      name: isTr ? 'Takvim' : 'Calendar',
      desc: isTr
        ? 'Yaklaşan etkinliklerini görüntüle, sohbete ekle ve onayınla yeni toplantı oluştur.'
        : 'View upcoming events, bring schedules into chat, and create events with your confirmation.',
      icon: <GoogleCalendarIcon className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'drive',
      category: 'google',
      name: 'Drive',
      desc: isTr
        ? 'Google Drive dosyalarını ara, incele ve metin içeriklerini doğrudan sohbete aktar.'
        : 'Search your Google Drive files and attach file details or text previews directly into chat.',
      icon: <GoogleDriveIcon className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'docs',
      category: 'google',
      name: isTr ? 'Dokümanlar' : 'Docs',
      desc: isTr
        ? 'Google Dokümanlar belgelerini okuyup özetlemek veya düzenlemek için sohbete ekle.'
        : 'Browse and read your Google Docs text inline or pull full documents into chat.',
      icon: <GoogleDocsIcon className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'sheets',
      category: 'google',
      name: isTr ? 'E-Tablolar' : 'Sheets',
      desc: isTr
        ? 'Google E-Tablolar sayfalarını gerçek zamanlı oku, sekmeleri incele ve verileri sohbete ekle.'
        : 'Inspect live Google Sheets tabs and tabular ranges, then attach spreadsheet data to chat.',
      icon: <GoogleSheetsIcon className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'slides',
      category: 'google',
      name: isTr ? 'Slaytlar' : 'Slides',
      desc: isTr
        ? 'Google Slaytlar sunumlarının slayt bazlı metin taslaklarını oku ve sohbete aktar.'
        : 'Extract slide-by-slide outlines from your Google Slides decks and bring them into chat.',
      icon: <GoogleSlidesIcon className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'contacts',
      category: 'google',
      name: isTr ? 'Kişiler' : 'Contacts',
      desc: isTr
        ? 'Google Kişiler rehberini ara ve e-posta, telefon veya ekip bilgilerini sohbete ekle.'
        : 'Search your Google Contacts directory and attach contact details directly into chat.',
      icon: <GoogleContactsIcon className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'tasks',
      category: 'google',
      name: isTr ? 'Görevler' : 'Tasks',
      desc: isTr
        ? 'Yapılacaklar listeni takip et, onayınla yeni görev ekle veya tamamlandı olarak işaretle.'
        : 'Review your to-do lists, add new tasks, and mark items complete with your confirmation.',
      icon: <GoogleTasksIcon className="w-5 h-5 shrink-0" />,
    },
    {
      id: 'github',
      category: 'dev',
      name: 'GitHub',
      desc: isTr
        ? 'Depolarını, açık issue ve PR kayıtlarını ile README içeriklerini doğrudan sohbete bağla; onayınla yeni issue aç.'
        : 'Browse your repositories, open issues, pull requests, and READMEs, bring them into chat, or open issues with confirmation.',
      icon: <GitHubIcon className="w-5 h-5 shrink-0 text-[var(--tx)]" />,
    },
    {
      id: 'notion',
      category: 'dev',
      name: 'Notion',
      desc: isTr
        ? 'Notion çalışma alanındaki sayfaları ve veritabanlarını ara, içeriklerini okuyup sohbete bağla.'
        : 'Search your Notion workspace pages and databases, preview page text, and attach them to chat.',
      icon: <NotionIcon className="w-5 h-5 shrink-0 text-[var(--tx)]" />,
    },
    {
      id: 'linear',
      category: 'dev',
      name: 'Linear',
      desc: isTr
        ? 'Linear ekip görevlerini ve sprint durumunu görüntüle, onayınla yeni issue oluştur.'
        : 'Browse Linear issues across teams, attach sprint context to chat, and create issues with confirmation.',
      icon: <LinearIcon className="w-5 h-5 shrink-0 text-[var(--tx)]" />,
    },
  ];

  const isConnectorConnected = (id: ConnectorId): boolean => {
    if (id === 'github') return githubConnected;
    if (id === 'notion') return notionConnected;
    if (id === 'linear') return linearConnected;
    return workspaceConnected;
  };

  const activeMeta = connectorsMeta.find((c) => c.id === activeConnector) || connectorsMeta[0];
  const visibleConnectors = connectorsMeta.filter((c) => c.category === activeCategory);
  const activeIsConnected = isConnectorConnected(activeConnector);

  const handleExpandSheet = async (file: DriveFileItem, sheetTab?: string) => {
    if (!sheetTab && expandedSheetId === file.id) {
      setExpandedSheetId(null);
      return;
    }
    setExpandedSheetId(file.id);
    if (!sheetTab && sheetPreviews[file.id]) return;
    setLoadingSheetId(file.id);
    try {
      const preview = await getGoogleSheetPreview(file.id, sheetTab);
      setSheetPreviews((prev) => ({ ...prev, [file.id]: preview }));
    } catch (err) {
      handleSessionError(err);
    } finally {
      setLoadingSheetId(null);
    }
  };

  const handleExpandSlide = async (file: DriveFileItem) => {
    if (expandedSlideId === file.id) {
      setExpandedSlideId(null);
      return;
    }
    setExpandedSlideId(file.id);
    if (slideOutlines[file.id]) return;
    setLoadingSlideId(file.id);
    try {
      const outline = await getGoogleSlideOutline(file.id);
      setSlideOutlines((prev) => ({ ...prev, [file.id]: outline }));
    } catch (err) {
      handleSessionError(err);
    } finally {
      setLoadingSlideId(null);
    }
  };

  const handleExpandNotionPage = async (item: NotionPageItem) => {
    if (expandedNotionId === item.id) {
      setExpandedNotionId(null);
      return;
    }
    setExpandedNotionId(item.id);
    if (notionExcerpts[item.id] !== undefined) return;
    setLoadingNotionPageId(item.id);
    try {
      const excerpt = await getNotionPageExcerpt(item.id);
      setNotionExcerpts((prev) => ({ ...prev, [item.id]: excerpt }));
    } catch (err: any) {
      setErrorMsg(err?.message || (isTr ? 'Sayfa okunamadı.' : 'Could not read page content.'));
    } finally {
      setLoadingNotionPageId(null);
    }
  };

  const headerConnectionLabel =
    activeConnector === 'github'
      ? githubConnected && githubUser
        ? `· @${githubUser.login}`
        : '· GitHub'
      : activeConnector === 'notion'
        ? notionConnected && notionProfile
          ? `· ${notionProfile.workspaceName}`
          : '· Notion'
        : activeConnector === 'linear'
          ? linearConnected && linearViewer
            ? `· ${linearViewer.organizationName}`
            : '· Linear'
          : workspaceConnected && workspaceEmail
            ? `· ${workspaceEmail}`
            : `· 11 ${isTr ? 'bağlayıcı' : 'connectors'}`;

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="connectors-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: MODAL_BACKDROP_ENTER }}
            exit={{ opacity: 0, transition: MODAL_BACKDROP_EXIT }}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-black/52 dark:bg-black/68"
            onClick={onClose}
          >
            <motion.div
              key="connectors-modal-sheet"
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.985, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: MODAL_SHEET_ENTER }}
              exit={{ opacity: 0, scale: 0.985, y: 8, transition: MODAL_SHEET_EXIT }}
              className="surface-3d-elevated w-full max-w-[680px] max-h-[90dvh] flex flex-col text-[var(--tx)] rounded-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-5 pt-5 pb-4 sm:px-7 sm:pt-6 border-b border-[var(--bd)]/70 flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h3 className="font-display text-xl sm:text-2xl font-normal tracking-[-0.02em]">
                      {cText.title}
                    </h3>
                    <span
                      className={`text-xs ${
                        activeIsConnected
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : 'text-[var(--mut)]'
                      }`}
                    >
                      {headerConnectionLabel}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-[var(--mut)] mt-1 leading-relaxed">
                    {cText.subtitle}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {activeIsConnected && (
                    <button
                      type="button"
                      onClick={() => {
                        if (activeConnector === 'github') {
                          void handleDisconnectGitHub();
                        } else if (activeConnector === 'notion') {
                          handleDisconnectNotion();
                        } else if (activeConnector === 'linear') {
                          handleDisconnectLinear();
                        } else {
                          handleDisconnect();
                        }
                      }}
                      title={cText.disconnect}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{cText.disconnect}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-10 h-10 -mr-1.5 flex items-center justify-center rounded-full hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                    aria-label={t.common.close}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Categorized Connector Navigation */}
              <div className="px-5 sm:px-7 pt-2.5 border-b border-[var(--bd)]/70 shrink-0 space-y-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory('google');
                      if (isDevConnector(activeConnector)) setActiveConnector('gmail');
                      setErrorMsg(null);
                      setStatusMsg(null);
                    }}
                    className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                      activeCategory === 'google'
                        ? 'bg-[var(--surf)] text-[var(--tx)]'
                        : 'text-[var(--mut)] hover:text-[var(--tx)]'
                    }`}
                  >
                    {isTr ? 'Google Workspace (8)' : 'Google Workspace (8)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory('dev');
                      if (!isDevConnector(activeConnector)) setActiveConnector('github');
                      setErrorMsg(null);
                      setStatusMsg(null);
                    }}
                    className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                      activeCategory === 'dev'
                        ? 'bg-[var(--surf)] text-[var(--tx)]'
                        : 'text-[var(--mut)] hover:text-[var(--tx)]'
                    }`}
                  >
                    {isTr ? 'Geliştirici & Ekip (3)' : 'Developer & Team (3)'}
                  </button>
                </div>

                <div className="overflow-x-auto no-scrollbar">
                  <div className="flex items-center gap-5 w-max">
                    {visibleConnectors.map((conn) => {
                      const isSelected = activeConnector === conn.id;
                      const isOn = isConnectorConnected(conn.id) && connectorToggles[conn.id];
                      return (
                        <button
                          key={conn.id}
                          type="button"
                          onClick={() => {
                            setActiveConnector(conn.id);
                            setErrorMsg(null);
                            setStatusMsg(null);
                          }}
                          className={`inline-flex items-center gap-2 py-2.5 border-b-2 -mb-[1px] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[var(--editorial-accent)] text-[var(--tx)] font-semibold'
                              : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
                          }`}
                        >
                          <span className="shrink-0">{conn.icon}</span>
                          <span>{conn.name}</span>
                          {isOn && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6 space-y-5">
                {/* Active Connector Info + Connect CTA */}
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="mt-0.5">{activeMeta.icon}</div>
                      <div className="min-w-0">
                        <h4 className="text-[15px] font-semibold text-[var(--tx)]">
                          {activeMeta.name}
                        </h4>
                        <p className="text-xs text-[var(--mut)] mt-0.5 leading-relaxed">
                          {activeMeta.desc}
                        </p>
                      </div>
                    </div>

                    {activeIsConnected && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={connectorToggles[activeConnector]}
                        aria-label={cText.useInChatLabel}
                        onClick={() =>
                          onToggleConnector(activeConnector, !connectorToggles[activeConnector])
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer mt-0.5 ${
                          connectorToggles[activeConnector]
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : 'bg-[var(--bd)]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4.5 w-4.5 rounded-full transition-transform ${
                            connectorToggles[activeConnector]
                              ? 'translate-x-5.5 bg-white'
                              : 'translate-x-0.5 bg-[var(--bg)]'
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {/* Google Workspace Sign-In CTA (for all 8 Google connectors) */}
                  {!isDevConnector(activeConnector) && !workspaceConnected && (
                    <div className="pt-1 space-y-3">
                      <button
                        type="button"
                        disabled={connecting}
                        onClick={handleConnect}
                        className="inline-flex items-center justify-center gap-3 w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-full bg-[var(--bg)] text-[var(--tx)] border border-[var(--bd)] hover:bg-[var(--surf)] active:scale-[0.99] text-sm font-medium transition-all cursor-pointer disabled:opacity-60"
                      >
                        {connecting ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[var(--tx)]" />
                        ) : (
                          <GoogleIcon className="w-4.5 h-4.5 shrink-0" />
                        )}
                        <span>{connecting ? cText.connecting : cText.signInWithGoogle}</span>
                      </button>
                      <p className="text-[11px] text-[var(--mut)] leading-relaxed">
                        {isTr
                          ? 'Tek girişle Gmail, Takvim, Drive, Dokümanlar, E-Tablolar, Slaytlar, Kişiler ve Görevler bağlayıcılarını etkinleştirebilirsin.'
                          : 'One sign-in connects Gmail, Calendar, Drive, Docs, Sheets, Slides, Contacts, and Tasks—toggle any tool on or off anytime.'}
                      </p>
                    </div>
                  )}

                  {/* Notion Connect CTA */}
                  {activeConnector === 'notion' && !notionConnected && (
                    <form
                      onSubmit={handleConnectNotion}
                      className="rounded-2xl border border-[var(--bd)] bg-[var(--surf)]/55 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--tx)]">
                          {isTr ? 'Notion Integration Token' : 'Notion Internal Integration Secret'}
                        </span>
                        <a
                          href="https://www.notion.so/profile/integrations"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--mut)] hover:text-[var(--tx)] underline underline-offset-2"
                        >
                          <span>{isTr ? 'Token oluştur' : 'Create integration'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="password"
                          value={notionTokenInput}
                          onChange={(e) => setNotionTokenInput(e.target.value)}
                          placeholder="ntn_... / secret_..."
                          autoComplete="off"
                          className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                        />
                        <button
                          type="submit"
                          disabled={notionConnecting || !notionTokenInput.trim()}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {notionConnecting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>{isTr ? 'Bağlan' : 'Connect'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-[var(--mut)] leading-relaxed">
                        {isTr
                          ? 'Anahtar yalnızca bu oturum süresince bellekte tutulur; tarayıcı depolamasına kaydedilmez. Notion’da ilgili sayfaları entegrasyonunla paylaştığından emin ol.'
                          : 'Held strictly in session memory—never saved to browser storage. Make sure you share relevant Notion pages with your integration.'}
                      </p>
                    </form>
                  )}

                  {/* Linear Connect CTA */}
                  {activeConnector === 'linear' && !linearConnected && (
                    <form
                      onSubmit={handleConnectLinear}
                      className="rounded-2xl border border-[var(--bd)] bg-[var(--surf)]/55 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--tx)]">
                          {isTr ? 'Linear Personal API Key' : 'Linear Personal API Key'}
                        </span>
                        <a
                          href="https://linear.app/settings/api"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--mut)] hover:text-[var(--tx)] underline underline-offset-2"
                        >
                          <span>{isTr ? 'API anahtarı al' : 'Get API key'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="password"
                          value={linearKeyInput}
                          onChange={(e) => setLinearKeyInput(e.target.value)}
                          placeholder="lin_api_..."
                          autoComplete="off"
                          className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                        />
                        <button
                          type="submit"
                          disabled={linearConnecting || !linearKeyInput.trim()}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {linearConnecting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>{isTr ? 'Bağlan' : 'Connect'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-[var(--mut)] leading-relaxed">
                        {isTr
                          ? 'Anahtar yalnızca bu oturumda bellekte tutulur ve tarayıcıya kaydedilmez. Ekip issue’larını okuyabilir ve onayınla yeni kayıt oluşturabilirsin.'
                          : 'Held strictly in session memory—never persisted to browser storage. Browse issues across teams and create new ones with your confirmation.'}
                      </p>
                    </form>
                  )}

                  {/* GitHub Sign-In CTA (OAuth Popup + Personal Access Token) */}
                  {activeConnector === 'github' && !githubConnected && (
                    <div className="pt-1 space-y-3.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {githubOAuthConfig?.oauthConfigured && (
                          <button
                            type="button"
                            disabled={githubConnecting}
                            onClick={() => void handleConnectGitHubOAuth()}
                            className="inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-full bg-[var(--ac)] text-[var(--on)] hover:opacity-90 active:scale-[0.99] text-sm font-medium transition-all cursor-pointer disabled:opacity-60"
                          >
                            {githubConnecting ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <GitHubIcon className="w-4.5 h-4.5 shrink-0" />
                            )}
                            <span>
                              {githubConnecting
                                ? isTr
                                  ? 'GitHub’a bağlanılıyor...'
                                  : 'Connecting GitHub...'
                                : isTr
                                  ? 'GitHub ile Giriş Yap'
                                  : 'Sign in with GitHub'}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowGitHubPatForm((v) => !v)}
                          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-full text-xs font-medium transition-colors cursor-pointer ${
                            githubOAuthConfig?.oauthConfigured
                              ? 'bg-[var(--surf)] text-[var(--tx)] hover:bg-[var(--bd)]/60'
                              : 'bg-[var(--ac)] text-[var(--on)] hover:opacity-90'
                          }`}
                        >
                          <KeyRound className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {isTr ? 'Personal Access Token ile Bağlan' : 'Connect with Access Token'}
                          </span>
                        </button>
                      </div>

                      {showGitHubPatForm && (
                        <form
                          onSubmit={handleConnectGitHubPat}
                          className="rounded-2xl border border-[var(--bd)] bg-[var(--surf)]/55 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[var(--tx)]">
                              {isTr ? 'GitHub Personal Access Token' : 'GitHub Personal Access Token'}
                            </span>
                            <a
                              href="https://github.com/settings/tokens"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-[var(--mut)] hover:text-[var(--tx)] underline underline-offset-2"
                            >
                              <span>{isTr ? 'Token oluştur' : 'Create token'}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="password"
                              value={githubPatInput}
                              onChange={(e) => setGitHubPatInput(e.target.value)}
                              placeholder="ghp_... / github_pat_..."
                              autoComplete="off"
                              className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                            />
                            <button
                              type="submit"
                              disabled={githubConnecting || !githubPatInput.trim()}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-50 shrink-0"
                            >
                              {githubConnecting ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>{isTr ? 'Bağlan' : 'Connect'}</span>
                            </button>
                          </div>
                          <p className="text-[11px] text-[var(--mut)] leading-relaxed">
                            {isTr
                              ? 'Token yalnızca sunucu belleğinde bu oturum boyunca tutulur; tarayıcı depolamasına kaydedilmez. Depoları ve issue/PR kayıtlarını okumak için "repo" veya "public_repo" izni yeterlidir.'
                              : 'Your token is validated on the server and held strictly in session memory—never saved to browser storage. Grant "repo" (or "public_repo") scope.'}
                          </p>
                        </form>
                      )}

                      {githubOAuthConfig && !githubOAuthConfig.oauthConfigured && (
                        <div className="rounded-xl border border-[var(--bd)]/75 bg-[var(--surf)]/35 px-3.5 py-2.5 space-y-1.5">
                          <p className="text-[11px] font-medium text-[var(--tx)]">
                            {isTr
                              ? 'Tek tıkla OAuth girişi için callback adresi:'
                              : 'For one-click GitHub OAuth sign-in, set callback URL:'}
                          </p>
                          <div className="flex items-center gap-2">
                            <span className="flex-1 text-[11px] text-[var(--mut)] truncate select-all">
                              {githubOAuthConfig.callbackUrl}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await copyTextReliable(githubOAuthConfig.callbackUrl);
                                if (ok) {
                                  setCopiedCallbackUrl(true);
                                  window.setTimeout(() => setCopiedCallbackUrl(false), 1800);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer shrink-0"
                            >
                              {copiedCallbackUrl ? (
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedCallbackUrl ? (isTr ? 'Kopyalandı' : 'Copied') : (isTr ? 'Kopyala' : 'Copy')}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {errorMsg && (
                    <div className="flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400 font-medium border-y border-rose-500/30 py-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{errorMsg}</span>
                    </div>
                  )}

                  {statusMsg && (
                    <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 border-y border-emerald-500/30 py-2.5">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{statusMsg}</span>
                    </div>
                  )}
                </div>

                {/* Connected Google Workspace Connectors */}
                {!isDevConnector(activeConnector) && workspaceConnected && (
                  <div className="pt-4 border-t border-[var(--bd)]/70 space-y-4">
                    {/* 1. GMAIL */}
                    {activeConnector === 'gmail' && (
                      <>
                        <div className="flex items-center gap-5 border-b border-[var(--bd)]/70 text-xs font-medium">
                          <button
                            type="button"
                            onClick={() => setGmailSubTab('inbox')}
                            className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                              gmailSubTab === 'inbox'
                                ? 'border-[var(--editorial-accent)] text-[var(--tx)]'
                                : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
                            }`}
                          >
                            {cText.inboxTab}
                          </button>
                          <button
                            type="button"
                            onClick={() => setGmailSubTab('compose')}
                            className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                              gmailSubTab === 'compose'
                                ? 'border-[var(--editorial-accent)] text-[var(--tx)]'
                                : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
                            }`}
                          >
                            {cText.composeTab}
                          </button>
                        </div>

                        {gmailSubTab === 'inbox' ? (
                          <div className="space-y-3">
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void loadGmail(gmailQuery);
                              }}
                              className="flex items-center gap-2"
                            >
                              <div className="relative flex-1 min-w-0">
                                <Search className="w-4 h-4 text-[var(--mut)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="text"
                                  value={gmailQuery}
                                  onChange={(e) => setGmailQuery(e.target.value)}
                                  placeholder={cText.searchPlaceholder}
                                  className="w-full pl-9.5 pr-3 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none transition-colors"
                                />
                              </div>
                              <button
                                type="submit"
                                disabled={loadingGmail}
                                className="px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-50"
                              >
                                {cText.searchButton}
                              </button>
                              <button
                                type="button"
                                disabled={loadingGmail}
                                onClick={() => void loadGmail()}
                                title={cText.refreshTitle}
                                className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                              >
                                <RefreshCw className={`w-4 h-4 ${loadingGmail ? 'animate-spin' : ''}`} />
                              </button>
                            </form>

                            {loadingGmail && gmailMessages.length === 0 ? (
                              <div className="py-10 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>{cText.loadingInbox}</span>
                              </div>
                            ) : gmailMessages.length === 0 ? (
                              <div className="py-10 text-center text-xs text-[var(--mut)]">
                                {cText.emptyInbox}
                              </div>
                            ) : (
                              <div className="divide-y divide-[var(--bd)]/60">
                                {gmailMessages.map((msg) => {
                                  const isExpanded = expandedEmailId === msg.id;
                                  return (
                                    <div key={msg.id} className="py-3 first:pt-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedEmailId((prev) =>
                                            prev === msg.id ? null : msg.id
                                          )
                                        }
                                        className="w-full text-left cursor-pointer"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="flex items-center gap-2 min-w-0">
                                            {msg.unread && (
                                              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
                                            )}
                                            <span
                                              className={`text-xs truncate ${
                                                msg.unread
                                                  ? 'font-semibold text-[var(--tx)]'
                                                  : 'font-medium text-[var(--tx)]/90'
                                              }`}
                                            >
                                              {formatSenderName(msg.from)}
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-1.5 shrink-0">
                                            <span className="text-[11px] text-[var(--mut)]">
                                              {formatShortDate(msg.date, lang)}
                                            </span>
                                            <ChevronDown
                                              className={`w-3.5 h-3.5 text-[var(--mut)] transition-transform ${
                                                isExpanded ? 'rotate-180' : ''
                                              }`}
                                            />
                                          </div>
                                        </div>
                                        <p className="text-[13px] mt-0.5 truncate font-medium text-[var(--tx)]">
                                          {msg.subject}
                                        </p>
                                        {!isExpanded && (
                                          <p className="text-xs text-[var(--mut)] mt-0.5 line-clamp-1">
                                            {msg.snippet}
                                          </p>
                                        )}
                                      </button>

                                      {isExpanded && (
                                        <div className="mt-2.5 pt-2.5 border-t border-[var(--bd)]/45 space-y-3">
                                          <p className="text-xs text-[var(--tx)]/90 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                                            {msg.body}
                                          </p>
                                          <div className="flex flex-wrap items-center gap-2">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                onAttachContextToChat(
                                                  `[Gmail · ${msg.subject}]\nFrom: ${msg.from}\nDate: ${msg.date}\n\n${msg.body.slice(0, 4000)}\n\n`
                                                );
                                                onClose();
                                              }}
                                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer"
                                            >
                                              <MessageSquarePlus className="w-3.5 h-3.5" />
                                              <span>{cText.attachToChat}</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setToField(extractEmailAddress(msg.from));
                                                setSubjectField(
                                                  msg.subject.toLowerCase().startsWith('re:')
                                                    ? msg.subject
                                                    : `Re: ${msg.subject}`
                                                );
                                                setBodyField('');
                                                setGmailSubTab('compose');
                                              }}
                                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surf)] text-[var(--tx)] text-xs font-medium hover:bg-[var(--bd)]/60 cursor-pointer"
                                            >
                                              <Reply className="w-3.5 h-3.5" />
                                              <span>{cText.replyButton}</span>
                                            </button>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--mut)]">
                                {cText.toLabel}
                              </label>
                              <input
                                type="email"
                                value={toField}
                                onChange={(e) => setToField(e.target.value)}
                                placeholder={cText.toPlaceholder}
                                className="w-full px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--mut)]">
                                {cText.subjectLabel}
                              </label>
                              <input
                                type="text"
                                value={subjectField}
                                onChange={(e) => setSubjectField(e.target.value)}
                                placeholder={cText.subjectPlaceholder}
                                className="w-full px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--mut)]">
                                {cText.bodyLabel}
                              </label>
                              <textarea
                                rows={4}
                                value={bodyField}
                                onChange={(e) => setBodyField(e.target.value)}
                                placeholder={cText.bodyPlaceholder}
                                className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] outline-none resize-y leading-relaxed"
                              />
                            </div>
                            <div className="flex flex-wrap justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!toField.trim() || (!subjectField.trim() && !bodyField.trim())) {
                                    setErrorMsg(cText.missingFieldsError);
                                    return;
                                  }
                                  setPendingMutation({
                                    type: 'gmail_draft',
                                    payload: {
                                      to: toField.trim(),
                                      subject: subjectField.trim(),
                                      body: bodyField.trim(),
                                    },
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--surf)] text-[var(--tx)] text-xs font-medium hover:bg-[var(--bd)]/60 cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>{cText.saveDraftButton}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!toField.trim() || (!subjectField.trim() && !bodyField.trim())) {
                                    setErrorMsg(cText.missingFieldsError);
                                    return;
                                  }
                                  setPendingMutation({
                                    type: 'gmail_send',
                                    payload: {
                                      to: toField.trim(),
                                      subject: subjectField.trim(),
                                      body: bodyField.trim(),
                                    },
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{cText.sendEmailButton}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {/* 2. GOOGLE CALENDAR */}
                    {activeConnector === 'calendar' && (
                      <>
                        <div className="flex items-center justify-between border-b border-[var(--bd)]/70">
                          <div className="flex items-center gap-5 text-xs font-medium">
                            <button
                              type="button"
                              onClick={() => setCalendarSubTab('upcoming')}
                              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                                calendarSubTab === 'upcoming'
                                  ? 'border-[var(--editorial-accent)] text-[var(--tx)]'
                                  : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
                              }`}
                            >
                              {isTr ? 'Yaklaşan Etkinlikler' : 'Upcoming Events'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCalendarSubTab('new')}
                              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                                calendarSubTab === 'new'
                                  ? 'border-[var(--editorial-accent)] text-[var(--tx)]'
                                  : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
                              }`}
                            >
                              {isTr ? 'Yeni Etkinlik' : 'New Event'}
                            </button>
                          </div>
                          {calendarSubTab === 'upcoming' && (
                            <button
                              type="button"
                              disabled={loadingCalendar}
                              onClick={() => void loadCalendar()}
                              className="p-2 mb-1 rounded-xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                              title={cText.refreshTitle}
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 ${loadingCalendar ? 'animate-spin' : ''}`}
                              />
                            </button>
                          )}
                        </div>

                        {calendarSubTab === 'upcoming' ? (
                          loadingCalendar && calendarEvents.length === 0 ? (
                            <div className="py-10 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>{isTr ? 'Etkinlikler yükleniyor...' : 'Loading events...'}</span>
                            </div>
                          ) : calendarEvents.length === 0 ? (
                            <div className="py-10 text-center text-xs text-[var(--mut)]">
                              {isTr
                                ? 'Yaklaşan takvim etkinliği bulunamadı.'
                                : 'No upcoming calendar events found.'}
                            </div>
                          ) : (
                            <div className="divide-y divide-[var(--bd)]/60">
                              {calendarEvents.map((ev) => (
                                <div
                                  key={ev.id}
                                  className="py-3 first:pt-1 flex items-start justify-between gap-3"
                                >
                                  <div className="min-w-0 space-y-1">
                                    <p className="text-[13.5px] font-medium text-[var(--tx)] truncate">
                                      {ev.summary}
                                    </p>
                                    <p className="text-xs text-[var(--mut)] flex items-center gap-1.5">
                                      <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
                                      <span>{formatEventDateRange(ev.start, ev.end, lang)}</span>
                                    </p>
                                    {ev.location && (
                                      <p className="text-xs text-[var(--mut)] flex items-center gap-1.5 truncate">
                                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                                        <span className="truncate">{ev.location}</span>
                                      </p>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onAttachContextToChat(
                                        `[Google Calendar · ${ev.summary}]\nTime: ${ev.start}${ev.end ? ` - ${ev.end}` : ''}${ev.location ? `\nLocation: ${ev.location}` : ''}${ev.description ? `\nNotes: ${ev.description}` : ''}\n\n`
                                      );
                                      onClose();
                                    }}
                                    className="px-3 py-1.5 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[var(--tx)] text-xs font-medium shrink-0 cursor-pointer"
                                  >
                                    {cText.attachToChat}
                                  </button>
                                </div>
                              ))}
                            </div>
                          )
                        ) : (
                          <div className="space-y-3">
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--mut)]">
                                {isTr ? 'Etkinlik başlığı' : 'Event title'}
                              </label>
                              <input
                                type="text"
                                value={evSummary}
                                onChange={(e) => setEvSummary(e.target.value)}
                                placeholder={isTr ? 'Örn. Ürün planlama toplantısı' : 'e.g. Product planning sync'}
                                className="w-full px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] outline-none"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div className="space-y-1">
                                <label className="text-[11px] font-medium text-[var(--mut)]">
                                  {isTr ? 'Tarih' : 'Date'}
                                </label>
                                <input
                                  type="date"
                                  value={evDate}
                                  onChange={(e) => setEvDate(e.target.value)}
                                  className="w-full px-3 py-2 rounded-2xl bg-[var(--surf)]/80 text-base sm:text-xs text-[var(--tx)] outline-none"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[11px] font-medium text-[var(--mut)]">
                                  {isTr ? 'Başlangıç' : 'Start'}
                                </label>
                                <input
                                  type="time"
                                  value={evStartTime}
                                  onChange={(e) => setEvStartTime(e.target.value)}
                                  className="w-full px-3 py-2 rounded-2xl bg-[var(--surf)]/80 text-base sm:text-xs text-[var(--tx)] outline-none"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[11px] font-medium text-[var(--mut)]">
                                  {isTr ? 'Bitiş' : 'End'}
                                </label>
                                <input
                                  type="time"
                                  value={evEndTime}
                                  onChange={(e) => setEvEndTime(e.target.value)}
                                  className="w-full px-3 py-2 rounded-2xl bg-[var(--surf)]/80 text-base sm:text-xs text-[var(--tx)] outline-none"
                                />
                              </div>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--mut)]">
                                {isTr ? 'Konum (isteğe bağlı)' : 'Location (optional)'}
                              </label>
                              <input
                                type="text"
                                value={evLocation}
                                onChange={(e) => setEvLocation(e.target.value)}
                                placeholder={isTr ? 'Ofis veya toplantı bağlantısı' : 'Office or meeting link'}
                                className="w-full px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-medium text-[var(--mut)]">
                                {isTr ? 'Notlar (isteğe bağlı)' : 'Notes (optional)'}
                              </label>
                              <textarea
                                rows={2}
                                value={evNotes}
                                onChange={(e) => setEvNotes(e.target.value)}
                                className="w-full px-3.5 py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] outline-none resize-none"
                              />
                            </div>
                            <div className="flex justify-end pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!evSummary.trim() || !evDate) {
                                    setErrorMsg(
                                      isTr
                                        ? 'Lütfen etkinlik başlığı ve tarih gir.'
                                        : 'Please enter an event title and date.'
                                    );
                                    return;
                                  }
                                  const startIso = new Date(`${evDate}T${evStartTime || '09:00'}:00`).toISOString();
                                  const endIso = new Date(`${evDate}T${evEndTime || '10:00'}:00`).toISOString();
                                  setPendingMutation({
                                    type: 'calendar_create',
                                    payload: {
                                      summary: evSummary.trim(),
                                      startIso,
                                      endIso,
                                      location: evLocation.trim(),
                                      description: evNotes.trim(),
                                    },
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{isTr ? 'Etkinlik Oluştur' : 'Create Event'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {/* 3. GOOGLE DRIVE */}
                    {activeConnector === 'drive' && (
                      <div className="space-y-3">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void loadDrive(driveQuery);
                          }}
                          className="flex items-center gap-2"
                        >
                          <div className="relative flex-1 min-w-0">
                            <Search className="w-4 h-4 text-[var(--mut)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={driveQuery}
                              onChange={(e) => setDriveQuery(e.target.value)}
                              placeholder={
                                isTr ? 'Drive dosyalarında ara...' : 'Search Google Drive files...'
                              }
                              className="w-full pl-9.5 pr-3 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={loadingDrive}
                            className="px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {cText.searchButton}
                          </button>
                          <button
                            type="button"
                            disabled={loadingDrive}
                            onClick={() => void loadDrive()}
                            className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                          >
                            <RefreshCw className={`w-4 h-4 ${loadingDrive ? 'animate-spin' : ''}`} />
                          </button>
                        </form>

                        {loadingDrive && driveFiles.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{isTr ? 'Dosyalar yükleniyor...' : 'Loading Drive files...'}</span>
                          </div>
                        ) : driveFiles.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[var(--mut)]">
                            {isTr ? 'Eşleşen Drive dosyası bulunamadı.' : 'No Drive files found.'}
                          </div>
                        ) : (
                          <div className="divide-y divide-[var(--bd)]/60">
                            {driveFiles.map((file) => (
                              <div
                                key={file.id}
                                className="py-3 first:pt-1 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="text-[13.5px] font-medium text-[var(--tx)] truncate">
                                    {file.name}
                                  </p>
                                  <p className="text-[11px] text-[var(--mut)] mt-0.5">
                                    {formatMimeTypeLabel(file.mimeType, lang)} ·{' '}
                                    {formatShortDate(file.modifiedTime, lang)}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {file.webViewLink && /^https?:\/\//i.test(file.webViewLink.trim()) && (
                                    <a
                                      href={file.webViewLink.trim()}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-2 rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors"
                                      title={isTr ? 'Drive’da aç' : 'Open in Drive'}
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    disabled={attachingDriveId === file.id}
                                    onClick={() => void handleAttachDriveFile(file)}
                                    className="px-3 py-1.5 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[var(--tx)] text-xs font-medium cursor-pointer disabled:opacity-50"
                                  >
                                    {attachingDriveId === file.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      cText.attachToChat
                                    )}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 4. GOOGLE DOCS */}
                    {activeConnector === 'docs' && (
                      <div className="space-y-3">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void loadDocs(docsQuery);
                          }}
                          className="flex items-center gap-2"
                        >
                          <div className="relative flex-1 min-w-0">
                            <Search className="w-4 h-4 text-[var(--mut)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={docsQuery}
                              onChange={(e) => setDocsQuery(e.target.value)}
                              placeholder={
                                isTr ? 'Google Dokümanlarda ara...' : 'Search Google Docs...'
                              }
                              className="w-full pl-9.5 pr-3 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={loadingDocs}
                            className="px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {cText.searchButton}
                          </button>
                          <button
                            type="button"
                            disabled={loadingDocs}
                            onClick={() => void loadDocs()}
                            className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                          >
                            <RefreshCw className={`w-4 h-4 ${loadingDocs ? 'animate-spin' : ''}`} />
                          </button>
                        </form>

                        {loadingDocs && docFiles.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>
                              {isTr ? 'Dokümanlar yükleniyor...' : 'Loading Google Docs...'}
                            </span>
                          </div>
                        ) : docFiles.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[var(--mut)]">
                            {isTr ? 'Google Doküman bulunamadı.' : 'No Google Docs found.'}
                          </div>
                        ) : (
                          <div className="divide-y divide-[var(--bd)]/60">
                            {docFiles.map((docItem) => {
                              const isExpanded = expandedDocId === docItem.id;
                              const content = docPreviews[docItem.id];
                              const isLoadingThis = loadingDocId === docItem.id;
                              return (
                                <div key={docItem.id} className="py-3 first:pt-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleExpandDoc(docItem)}
                                    className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-[13.5px] font-medium text-[var(--tx)] truncate">
                                        {docItem.name}
                                      </p>
                                      <p className="text-[11px] text-[var(--mut)] mt-0.5">
                                        {formatShortDate(docItem.modifiedTime, lang)}
                                      </p>
                                    </div>
                                    <ChevronDown
                                      className={`w-4 h-4 text-[var(--mut)] shrink-0 transition-transform ${
                                        isExpanded ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </button>

                                  {isExpanded && (
                                    <div className="mt-2.5 pt-2.5 border-t border-[var(--bd)]/45 space-y-3">
                                      {isLoadingThis ? (
                                        <div className="flex items-center gap-2 text-xs text-[var(--mut)] py-2">
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          <span>
                                            {isTr ? 'Belge okunuyor...' : 'Reading document...'}
                                          </span>
                                        </div>
                                      ) : (
                                        <p className="text-xs text-[var(--tx)]/90 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                                          {content ||
                                            (isTr ? '(Belge boş)' : '(Document is empty)')}
                                        </p>
                                      )}
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          disabled={isLoadingThis}
                                          onClick={() => {
                                            onAttachContextToChat(
                                              `[Google Docs · ${docItem.name}]\n\n${(content || '').slice(0, 5000)}\n\n`
                                            );
                                            onClose();
                                          }}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
                                        >
                                          <MessageSquarePlus className="w-3.5 h-3.5" />
                                          <span>{cText.attachToChat}</span>
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 5. GOOGLE TASKS */}
                    {activeConnector === 'tasks' && (
                      <div className="space-y-4">
                        {/* New Task Inline Form */}
                        <div className="space-y-2 pb-3 border-b border-[var(--bd)]/65">
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={newTaskTitle}
                              onChange={(e) => setNewTaskTitle(e.target.value)}
                              placeholder={
                                isTr ? 'Yeni görev ekle...' : 'Add a new Google Task...'
                              }
                              className="flex-1 px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                            />
                            <input
                              type="date"
                              value={newTaskDue}
                              onChange={(e) => setNewTaskDue(e.target.value)}
                              className="px-3 py-2 rounded-2xl bg-[var(--surf)]/80 text-base sm:text-xs text-[var(--tx)] outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!newTaskTitle.trim()) return;
                                setPendingMutation({
                                  type: 'task_create',
                                  payload: {
                                    title: newTaskTitle.trim(),
                                    dueDate: newTaskDue || undefined,
                                    notes: newTaskNotes.trim() || undefined,
                                  },
                                });
                              }}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-2xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{isTr ? 'Ekle' : 'Add'}</span>
                            </button>
                          </div>
                          <input
                            type="text"
                            value={newTaskNotes}
                            onChange={(e) => setNewTaskNotes(e.target.value)}
                            placeholder={isTr ? 'Not (isteğe bağlı)' : 'Notes (optional)'}
                            className="w-full px-3.5 py-2 rounded-2xl bg-[var(--surf)]/60 text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                          />
                        </div>

                        {loadingTasks && tasksList.length === 0 ? (
                          <div className="py-8 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{isTr ? 'Görevler yükleniyor...' : 'Loading tasks...'}</span>
                          </div>
                        ) : tasksList.length === 0 ? (
                          <div className="py-8 text-center text-xs text-[var(--mut)]">
                            {isTr ? 'Henüz görev bulunmuyor.' : 'No tasks found.'}
                          </div>
                        ) : (
                          <div className="divide-y divide-[var(--bd)]/60">
                            {tasksList.map((tk) => {
                              const isDone = tk.status === 'completed';
                              return (
                                <div
                                  key={tk.id}
                                  className="py-3 first:pt-1 flex items-start justify-between gap-3"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingMutation({
                                        type: 'task_toggle',
                                        task: tk,
                                        nextCompleted: !isDone,
                                      })
                                    }
                                    className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                                  >
                                    {isDone ? (
                                      <CheckCircle2 className="w-4.5 h-4.5 text-[var(--tx)] shrink-0 mt-0.5" />
                                    ) : (
                                      <Circle className="w-4.5 h-4.5 text-[var(--mut)] group-hover:text-[var(--tx)] shrink-0 mt-0.5" />
                                    )}
                                    <div className="min-w-0">
                                      <p
                                        className={`text-[13.5px] font-medium ${
                                          isDone
                                            ? 'line-through text-[var(--mut)]'
                                            : 'text-[var(--tx)]'
                                        }`}
                                      >
                                        {tk.title}
                                      </p>
                                      {(tk.due || tk.notes) && (
                                        <p className="text-xs text-[var(--mut)] mt-0.5 line-clamp-1">
                                          {tk.due ? formatShortDate(tk.due, lang) : ''}
                                          {tk.due && tk.notes ? ' · ' : ''}
                                          {tk.notes}
                                        </p>
                                      )}
                                    </div>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      onAttachContextToChat(
                                        `[Google Tasks · ${tk.title}]\nStatus: ${tk.status}${tk.due ? `\nDue: ${tk.due}` : ''}${tk.notes ? `\nNotes: ${tk.notes}` : ''}\n\n`
                                      );
                                      onClose();
                                    }}
                                    className="px-3 py-1.5 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[var(--tx)] text-xs font-medium shrink-0 cursor-pointer"
                                  >
                                    {cText.attachToChat}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 5b. GOOGLE SHEETS */}
                    {activeConnector === 'sheets' && (
                      <div className="space-y-3">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void loadSheets(sheetsQuery);
                          }}
                          className="flex items-center gap-2"
                        >
                          <div className="relative flex-1 min-w-0">
                            <Search className="w-4 h-4 text-[var(--mut)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={sheetsQuery}
                              onChange={(e) => setSheetsQuery(e.target.value)}
                              placeholder={
                                isTr ? 'Google E-Tablolarında ara...' : 'Search Google Sheets...'
                              }
                              className="w-full pl-9.5 pr-3 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none transition-colors"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={loadingSheets}
                            className="px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {cText.searchButton}
                          </button>
                          <button
                            type="button"
                            disabled={loadingSheets}
                            onClick={() => void loadSheets()}
                            title={cText.refreshTitle}
                            className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                          >
                            <RefreshCw className={`w-4 h-4 ${loadingSheets ? 'animate-spin' : ''}`} />
                          </button>
                        </form>

                        {loadingSheets && sheetFiles.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{isTr ? 'E-Tablolar yükleniyor...' : 'Loading spreadsheets...'}</span>
                          </div>
                        ) : sheetFiles.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[var(--mut)]">
                            {isTr ? 'Google E-Tablo bulunamadı.' : 'No Google Sheets found.'}
                          </div>
                        ) : (
                          <div className="divide-y divide-[var(--bd)]/60">
                            {sheetFiles.map((file) => {
                              const isExpanded = expandedSheetId === file.id;
                              const preview = sheetPreviews[file.id];
                              const isBusy = loadingSheetId === file.id;
                              return (
                                <div key={file.id} className="py-3 first:pt-1">
                                  <div className="flex items-start justify-between gap-3">
                                    <button
                                      type="button"
                                      onClick={() => void handleExpandSheet(file)}
                                      className="min-w-0 flex-1 text-left cursor-pointer"
                                    >
                                      <p className="text-[13.5px] font-medium text-[var(--tx)] truncate">
                                        {file.name}
                                      </p>
                                      <p className="text-xs text-[var(--mut)] mt-0.5">
                                        {formatShortDate(file.modifiedTime, lang)}
                                      </p>
                                    </button>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const data = preview || (await getGoogleSheetPreview(file.id));
                                          onAttachContextToChat(
                                            `[Google Sheets · ${data.title}${data.sheetName ? ` · ${data.sheetName}` : ''}]\n\n${data.preview || '(Empty sheet)'}\n\n`
                                          );
                                          onClose();
                                        }}
                                        className="px-3 py-1.5 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[var(--tx)] text-xs font-medium cursor-pointer"
                                      >
                                        {cText.attachToChat}
                                      </button>
                                      {file.webViewLink && (
                                        <a
                                          href={file.webViewLink}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)]"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                      )}
                                    </div>
                                  </div>

                                  {isExpanded && (
                                    <div className="mt-3 pt-3 border-t border-[var(--bd)]/50 space-y-2.5">
                                      {isBusy ? (
                                        <div className="py-4 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          <span>{isTr ? 'Tablo okunuyor...' : 'Reading spreadsheet...'}</span>
                                        </div>
                                      ) : preview ? (
                                        <>
                                          {preview.sheetNames.length > 1 && (
                                            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                                              {preview.sheetNames.map((tabName) => (
                                                <button
                                                  key={tabName}
                                                  type="button"
                                                  onClick={() => void handleExpandSheet(file, tabName)}
                                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                                                    preview.sheetName === tabName
                                                      ? 'bg-[var(--ac)] text-[var(--on)]'
                                                      : 'bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)]'
                                                  }`}
                                                >
                                                  {tabName}
                                                </button>
                                              ))}
                                            </div>
                                          )}
                                          {preview.rows.length === 0 ? (
                                            <p className="text-xs text-[var(--mut)]">
                                              {isTr ? 'Bu sekme boş.' : 'This sheet tab is empty.'}
                                            </p>
                                          ) : (
                                            <div className="overflow-x-auto rounded-xl border border-[var(--bd)]/70 max-h-56">
                                              <table className="w-full text-left border-collapse text-[11.5px] tabular-nums">
                                                <tbody>
                                                  {preview.rows.slice(0, 12).map((row, rIdx) => (
                                                    <tr
                                                      key={rIdx}
                                                      className={
                                                        rIdx === 0
                                                          ? 'bg-[var(--surf)]/80 font-semibold text-[var(--tx)] border-b border-[var(--bd)]/70'
                                                          : 'border-b border-[var(--bd)]/40 last:border-b-0'
                                                      }
                                                    >
                                                      {row.slice(0, 6).map((cell, cIdx) => (
                                                        <td
                                                          key={cIdx}
                                                          className="px-2.5 py-1.5 whitespace-nowrap max-w-[160px] truncate"
                                                        >
                                                          {cell || '—'}
                                                        </td>
                                                      ))}
                                                    </tr>
                                                  ))}
                                                </tbody>
                                              </table>
                                            </div>
                                          )}
                                        </>
                                      ) : null}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 5c. GOOGLE SLIDES */}
                    {activeConnector === 'slides' && (
                      <div className="space-y-3">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void loadSlides(slidesQuery);
                          }}
                          className="flex items-center gap-2"
                        >
                          <div className="relative flex-1 min-w-0">
                            <Search className="w-4 h-4 text-[var(--mut)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={slidesQuery}
                              onChange={(e) => setSlidesQuery(e.target.value)}
                              placeholder={
                                isTr ? 'Google Slaytlarında ara...' : 'Search Google Slides...'
                              }
                              className="w-full pl-9.5 pr-3 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none transition-colors"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={loadingSlides}
                            className="px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {cText.searchButton}
                          </button>
                          <button
                            type="button"
                            disabled={loadingSlides}
                            onClick={() => void loadSlides()}
                            title={cText.refreshTitle}
                            className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                          >
                            <RefreshCw className={`w-4 h-4 ${loadingSlides ? 'animate-spin' : ''}`} />
                          </button>
                        </form>

                        {loadingSlides && slideFiles.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{isTr ? 'Sunumlar yükleniyor...' : 'Loading presentations...'}</span>
                          </div>
                        ) : slideFiles.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[var(--mut)]">
                            {isTr ? 'Google Slides sunumu bulunamadı.' : 'No Google Slides found.'}
                          </div>
                        ) : (
                          <div className="divide-y divide-[var(--bd)]/60">
                            {slideFiles.map((file) => {
                              const isExpanded = expandedSlideId === file.id;
                              const deck = slideOutlines[file.id];
                              const isBusy = loadingSlideId === file.id;
                              return (
                                <div key={file.id} className="py-3 first:pt-1">
                                  <div className="flex items-start justify-between gap-3">
                                    <button
                                      type="button"
                                      onClick={() => void handleExpandSlide(file)}
                                      className="min-w-0 flex-1 text-left cursor-pointer"
                                    >
                                      <p className="text-[13.5px] font-medium text-[var(--tx)] truncate">
                                        {file.name}
                                      </p>
                                      <p className="text-xs text-[var(--mut)] mt-0.5">
                                        {formatShortDate(file.modifiedTime, lang)}
                                        {deck ? ` · ${deck.slideCount} ${isTr ? 'slayt' : 'slides'}` : ''}
                                      </p>
                                    </button>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const data = deck || (await getGoogleSlideOutline(file.id));
                                          onAttachContextToChat(
                                            `[Google Slides · ${data.title} (${data.slideCount} slides)]\n\n${data.outline}\n\n`
                                          );
                                          onClose();
                                        }}
                                        className="px-3 py-1.5 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[var(--tx)] text-xs font-medium cursor-pointer"
                                      >
                                        {cText.attachToChat}
                                      </button>
                                      {file.webViewLink && (
                                        <a
                                          href={file.webViewLink}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)]"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                      )}
                                    </div>
                                  </div>

                                  {isExpanded && (
                                    <div className="mt-3 pt-3 border-t border-[var(--bd)]/50 space-y-2">
                                      {isBusy ? (
                                        <div className="py-4 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          <span>{isTr ? 'Slaytlar okunuyor...' : 'Reading deck...'}</span>
                                        </div>
                                      ) : deck ? (
                                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                          {deck.slides.map((sl) => (
                                            <div
                                              key={sl.objectId}
                                              className="rounded-xl bg-[var(--surf)]/55 px-3 py-2 text-xs"
                                            >
                                              <p className="text-[11px] font-semibold text-[var(--mut)] tabular-nums">
                                                {isTr ? `Slayt ${sl.slideNumber}` : `Slide ${sl.slideNumber}`}
                                              </p>
                                              <p className="text-[var(--tx)]/90 mt-0.5 whitespace-pre-wrap leading-relaxed">
                                                {sl.text || (isTr ? '(Görsel slayt)' : '(Visual slide)')}
                                              </p>
                                            </div>
                                          ))}
                                        </div>
                                      ) : null}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 5d. GOOGLE CONTACTS */}
                    {activeConnector === 'contacts' && (
                      <div className="space-y-3">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void loadContacts(contactsQuery);
                          }}
                          className="flex items-center gap-2"
                        >
                          <div className="relative flex-1 min-w-0">
                            <Search className="w-4 h-4 text-[var(--mut)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={contactsQuery}
                              onChange={(e) => setContactsQuery(e.target.value)}
                              placeholder={
                                isTr ? 'İsim, e-posta veya şirket ara...' : 'Search name, email, or org...'
                              }
                              className="w-full pl-9.5 pr-3 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none transition-colors"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={loadingContacts}
                            className="px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {cText.searchButton}
                          </button>
                          <button
                            type="button"
                            disabled={loadingContacts}
                            onClick={() => void loadContacts()}
                            title={cText.refreshTitle}
                            className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                          >
                            <RefreshCw className={`w-4 h-4 ${loadingContacts ? 'animate-spin' : ''}`} />
                          </button>
                        </form>

                        {loadingContacts && contactsList.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{isTr ? 'Kişiler yükleniyor...' : 'Loading contacts...'}</span>
                          </div>
                        ) : contactsList.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[var(--mut)]">
                            {isTr ? 'Eşleşen kişi bulunamadı.' : 'No matching contacts found.'}
                          </div>
                        ) : (
                          <div className="divide-y divide-[var(--bd)]/60">
                            {contactsList.slice(0, 30).map((person) => (
                              <div
                                key={person.resourceName || person.name}
                                className="py-3 first:pt-1 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-[13.5px] font-medium text-[var(--tx)] truncate">
                                    {person.name}
                                  </p>
                                  <p className="text-xs text-[var(--mut)] mt-0.5 truncate">
                                    {[person.email, person.phone, person.organization]
                                      .filter(Boolean)
                                      .join(' · ') || '—'}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onAttachContextToChat(
                                      `[Google Contact · ${person.name}]${person.email ? `\nEmail: ${person.email}` : ''}${person.phone ? `\nPhone: ${person.phone}` : ''}${person.organization ? `\nOrganization: ${person.organization}` : ''}\n\n`
                                    );
                                    onClose();
                                  }}
                                  className="px-3 py-1.5 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[var(--tx)] text-xs font-medium shrink-0 cursor-pointer"
                                >
                                  {cText.attachToChat}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 6. GITHUB CONNECTED WORKSPACE */}
                {activeConnector === 'github' && githubConnected && (
                  <div className="pt-4 border-t border-[var(--bd)]/70 space-y-4">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void loadGitHubRepos(githubQuery);
                      }}
                      className="flex items-center gap-2"
                    >
                      <div className="relative flex-1 min-w-0">
                        <Search className="w-4 h-4 text-[var(--mut)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={githubQuery}
                          onChange={(e) => setGitHubQuery(e.target.value)}
                          placeholder={
                            isTr ? 'Depolarında ara...' : 'Filter repositories...'
                          }
                          className="w-full pl-9.5 pr-3 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none transition-colors"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={loadingGitHubRepos}
                        className="px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {cText.searchButton}
                      </button>
                      <button
                        type="button"
                        disabled={loadingGitHubRepos}
                        onClick={() => void loadGitHubRepos()}
                        title={cText.refreshTitle}
                        className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                      >
                        <RefreshCw
                          className={`w-4 h-4 ${loadingGitHubRepos ? 'animate-spin' : ''}`}
                        />
                      </button>
                    </form>

                    {loadingGitHubRepos && githubRepos.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>
                          {isTr ? 'GitHub depoları yükleniyor...' : 'Loading GitHub repositories...'}
                        </span>
                      </div>
                    ) : githubRepos.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[var(--mut)]">
                        {isTr ? 'Eşleşen depo bulunamadı.' : 'No matching repositories found.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--bd)]/60">
                        {githubRepos.map((repo) => {
                          const isExpanded = selectedRepoFullName === repo.fullName;
                          const issues = repoIssues[repo.fullName];
                          const pulls = repoPulls[repo.fullName];
                          const readme = repoReadmes[repo.fullName];
                          return (
                            <div key={repo.id} className="py-3 first:pt-1">
                              <div className="flex items-start justify-between gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isExpanded) {
                                      setSelectedRepoFullName(null);
                                    } else {
                                      setSelectedRepoFullName(repo.fullName);
                                      void loadRepoDetail(repo, repoSubTab);
                                    }
                                  }}
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {repo.private && (
                                      <Lock className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                                    )}
                                    <span className="text-[13.5px] font-medium text-[var(--tx)] truncate">
                                      {repo.fullName}
                                    </span>
                                  </div>
                                  {repo.description && (
                                    <p className="text-xs text-[var(--mut)] mt-0.5 line-clamp-1">
                                      {repo.description}
                                    </p>
                                  )}
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--mut)] mt-1">
                                    {repo.language && <span>{repo.language}</span>}
                                    <span className="inline-flex items-center gap-1">
                                      <Star className="w-3 h-3" />
                                      {repo.stargazersCount}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                      <GitBranch className="w-3 h-3" />
                                      {repo.defaultBranch}
                                    </span>
                                    <span>{formatShortDate(repo.updatedAt, lang)}</span>
                                  </div>
                                </button>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onAttachContextToChat(
                                        `[GitHub · ${repo.fullName}]\nVisibility: ${repo.private ? 'Private' : 'Public'} · Branch: ${repo.defaultBranch}${repo.language ? ` · Language: ${repo.language}` : ''} · Stars: ${repo.stargazersCount}\nURL: ${repo.htmlUrl}${repo.description ? `\nDescription: ${repo.description}` : ''}\n\n`
                                      );
                                      onClose();
                                    }}
                                    className="px-3 py-1.5 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[var(--tx)] text-xs font-medium cursor-pointer"
                                  >
                                    {cText.attachToChat}
                                  </button>
                                  <a
                                    href={repo.htmlUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={isTr ? 'GitHub’da aç' : 'Open on GitHub'}
                                    className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)]"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </div>
                              </div>

                              {isExpanded && (
                                <div className="mt-3 pt-3 border-t border-[var(--bd)]/50 space-y-3">
                                  <div className="flex items-center gap-4 border-b border-[var(--bd)]/60 text-xs font-medium">
                                    {(
                                      [
                                        { id: 'issues', label: isTr ? 'Issue’lar' : 'Issues' },
                                        { id: 'pulls', label: isTr ? 'Pull Request’ler' : 'Pull Requests' },
                                        { id: 'readme', label: 'README' },
                                      ] as const
                                    ).map((tab) => (
                                      <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => {
                                          setRepoSubTab(tab.id);
                                          void loadRepoDetail(repo, tab.id);
                                        }}
                                        className={`pb-2 border-b-2 transition-colors cursor-pointer ${
                                          repoSubTab === tab.id
                                            ? 'border-[var(--editorial-accent)] text-[var(--tx)]'
                                            : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
                                        }`}
                                      >
                                        {tab.label}
                                      </button>
                                    ))}
                                  </div>

                                  {loadingRepoDetail ? (
                                    <div className="py-5 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      <span>{isTr ? 'Yükleniyor...' : 'Loading...'}</span>
                                    </div>
                                  ) : repoSubTab === 'issues' ? (
                                    <div className="space-y-3">
                                      {/* Inline Create Issue Form (uses confirmation dialog) */}
                                      <div className="space-y-2 pb-2.5 border-b border-[var(--bd)]/50">
                                        <div className="flex flex-col sm:flex-row gap-2">
                                          <input
                                            type="text"
                                            value={newIssueTitle}
                                            onChange={(e) => setNewIssueTitle(e.target.value)}
                                            placeholder={
                                              isTr ? 'Yeni issue başlığı...' : 'New issue title...'
                                            }
                                            className="flex-1 px-3 py-2 rounded-xl bg-[var(--surf)]/80 text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (!newIssueTitle.trim()) return;
                                              setPendingMutation({
                                                type: 'github_issue_create',
                                                payload: {
                                                  owner: repo.owner,
                                                  repo: repo.name,
                                                  title: newIssueTitle.trim(),
                                                  body: newIssueBody.trim() || undefined,
                                                },
                                              });
                                            }}
                                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0"
                                          >
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>{isTr ? 'Issue Aç' : 'New Issue'}</span>
                                          </button>
                                        </div>
                                        <input
                                          type="text"
                                          value={newIssueBody}
                                          onChange={(e) => setNewIssueBody(e.target.value)}
                                          placeholder={
                                            isTr ? 'Açıklama (isteğe bağlı)' : 'Description (optional)'
                                          }
                                          className="w-full px-3 py-1.5 rounded-xl bg-[var(--surf)]/55 text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                                        />
                                      </div>

                                      {!issues || issues.length === 0 ? (
                                        <p className="text-xs text-[var(--mut)] py-2">
                                          {isTr ? 'Açık issue yok.' : 'No open issues.'}
                                        </p>
                                      ) : (
                                        <div className="space-y-2 max-h-52 overflow-y-auto">
                                          {issues.map((iss) => (
                                            <div
                                              key={iss.id}
                                              className="flex items-start justify-between gap-2 text-xs py-1.5"
                                            >
                                              <div className="min-w-0 flex-1">
                                                <p className="font-medium text-[var(--tx)] truncate">
                                                  #{iss.number} {iss.title}
                                                </p>
                                                <p className="text-[11px] text-[var(--mut)]">
                                                  @{iss.author} · {formatShortDate(iss.updatedAt, lang)}
                                                </p>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  onAttachContextToChat(
                                                    `[GitHub Issue · ${repo.fullName}#${iss.number}]\nTitle: ${iss.title}\nAuthor: @${iss.author}\nURL: ${iss.htmlUrl}\n\n${iss.body || '(No description)'}\n\n`
                                                  );
                                                  onClose();
                                                }}
                                                className="px-2.5 py-1 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[11px] font-medium text-[var(--tx)] cursor-pointer shrink-0"
                                              >
                                                {cText.attachToChat}
                                              </button>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  ) : repoSubTab === 'pulls' ? (
                                    !pulls || pulls.length === 0 ? (
                                      <p className="text-xs text-[var(--mut)] py-2">
                                        {isTr ? 'Açık pull request yok.' : 'No open pull requests.'}
                                      </p>
                                    ) : (
                                      <div className="space-y-2 max-h-52 overflow-y-auto">
                                        {pulls.map((pr) => (
                                          <div
                                            key={pr.id}
                                            className="flex items-start justify-between gap-2 text-xs py-1.5"
                                          >
                                            <div className="min-w-0 flex-1">
                                              <p className="font-medium text-[var(--tx)] truncate inline-flex items-center gap-1.5 max-w-full">
                                                <GitPullRequest className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                                                <span className="truncate">
                                                  #{pr.number} {pr.title}
                                                </span>
                                              </p>
                                              <p className="text-[11px] text-[var(--mut)]">
                                                {pr.headRef} → {pr.baseRef} · @{pr.author}
                                              </p>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                onAttachContextToChat(
                                                  `[GitHub PR · ${repo.fullName}#${pr.number}]\nTitle: ${pr.title}\nBranch: ${pr.headRef} -> ${pr.baseRef}\nAuthor: @${pr.author}\nURL: ${pr.htmlUrl}\n\n${pr.body || '(No description)'}\n\n`
                                                );
                                                onClose();
                                              }}
                                              className="px-2.5 py-1 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[11px] font-medium text-[var(--tx)] cursor-pointer shrink-0"
                                            >
                                              {cText.attachToChat}
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    )
                                  ) : (
                                    <div className="space-y-2.5">
                                      {readme ? (
                                        <>
                                          <div className="text-xs leading-relaxed text-[var(--tx)]/90 whitespace-pre-wrap bg-[var(--surf)]/60 rounded-xl p-3 max-h-48 overflow-y-auto">
                                            {readme.slice(0, 2400)}
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              onAttachContextToChat(
                                                `[GitHub README · ${repo.fullName}]\n\n${readme.slice(0, 5000)}\n\n`
                                              );
                                              onClose();
                                            }}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer"
                                          >
                                            <BookOpen className="w-3.5 h-3.5" />
                                            <span>{cText.attachToChat}</span>
                                          </button>
                                        </>
                                      ) : (
                                        <p className="text-xs text-[var(--mut)] py-2">
                                          {isTr ? 'README bulunamadı.' : 'No README found.'}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* 7. NOTION CONNECTED WORKSPACE */}
                {activeConnector === 'notion' && notionConnected && (
                  <div className="pt-4 border-t border-[var(--bd)]/70 space-y-4">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void loadNotionPages(notionQuery);
                      }}
                      className="flex items-center gap-2"
                    >
                      <div className="relative flex-1 min-w-0">
                        <Search className="w-4 h-4 text-[var(--mut)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={notionQuery}
                          onChange={(e) => setNotionQuery(e.target.value)}
                          placeholder={
                            isTr ? 'Notion sayfalarında ara...' : 'Search Notion pages & databases...'
                          }
                          className="w-full pl-9.5 pr-3 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none transition-colors"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={loadingNotion}
                        className="px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {cText.searchButton}
                      </button>
                      <button
                        type="button"
                        disabled={loadingNotion}
                        onClick={() => void loadNotionPages()}
                        title={cText.refreshTitle}
                        className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                      >
                        <RefreshCw className={`w-4 h-4 ${loadingNotion ? 'animate-spin' : ''}`} />
                      </button>
                    </form>

                    {loadingNotion && notionPages.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{isTr ? 'Notion sayfaları yükleniyor...' : 'Loading Notion workspace...'}</span>
                      </div>
                    ) : notionPages.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[var(--mut)]">
                        {isTr
                          ? 'Paylaşılan Notion sayfası bulunamadı. Sayfaları entegrasyonunla paylaştığından emin ol.'
                          : 'No shared Notion pages found. Make sure pages are shared with your integration.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--bd)]/60">
                        {notionPages.map((page) => {
                          const isExpanded = expandedNotionId === page.id;
                          const excerpt = notionExcerpts[page.id];
                          const isBusy = loadingNotionPageId === page.id;
                          return (
                            <div key={page.id} className="py-3 first:pt-1">
                              <div className="flex items-start justify-between gap-3">
                                <button
                                  type="button"
                                  onClick={() => void handleExpandNotionPage(page)}
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <p className="text-[13.5px] font-medium text-[var(--tx)] truncate">
                                    {page.title}
                                  </p>
                                  <p className="text-xs text-[var(--mut)] mt-0.5">
                                    {page.object === 'database' ? 'Database' : 'Page'} ·{' '}
                                    {formatShortDate(page.lastEditedTime, lang)}
                                  </p>
                                </button>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const text =
                                        excerpt !== undefined
                                          ? excerpt
                                          : await getNotionPageExcerpt(page.id).catch(() => '');
                                      onAttachContextToChat(
                                        `[Notion · ${page.title}]${page.url ? `\nURL: ${page.url}` : ''}\n\n${text || '(No text blocks found)'}\n\n`
                                      );
                                      onClose();
                                    }}
                                    className="px-3 py-1.5 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[var(--tx)] text-xs font-medium cursor-pointer"
                                  >
                                    {cText.attachToChat}
                                  </button>
                                  {page.url && (
                                    <a
                                      href={page.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)]"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                </div>
                              </div>

                              {isExpanded && (
                                <div className="mt-2.5 pt-2.5 border-t border-[var(--bd)]/50">
                                  {isBusy ? (
                                    <div className="py-3 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      <span>{isTr ? 'Sayfa okunuyor...' : 'Reading page...'}</span>
                                    </div>
                                  ) : (
                                    <p className="text-xs leading-relaxed text-[var(--tx)]/90 whitespace-pre-wrap bg-[var(--surf)]/55 rounded-xl p-3 max-h-48 overflow-y-auto">
                                      {excerpt || (isTr ? 'Metin bloğu bulunamadı.' : 'No text content found.')}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* 8. LINEAR CONNECTED WORKSPACE */}
                {activeConnector === 'linear' && linearConnected && (
                  <div className="pt-4 border-t border-[var(--bd)]/70 space-y-4">
                    {/* Create Linear Issue Form (uses mandatory confirmation dialog) */}
                    {linearTeams.length > 0 && (
                      <div className="space-y-2 pb-3 border-b border-[var(--bd)]/60">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            value={newLinearTeamId}
                            onChange={(e) => setNewLinearTeamId(e.target.value)}
                            className="px-3 py-2 rounded-xl bg-[var(--surf)]/80 text-xs text-[var(--tx)] outline-none shrink-0"
                          >
                            {linearTeams.map((tm) => (
                              <option key={tm.id} value={tm.id}>
                                {tm.key} · {tm.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={newLinearTitle}
                            onChange={(e) => setNewLinearTitle(e.target.value)}
                            placeholder={
                              isTr ? 'Yeni Linear issue başlığı...' : 'New Linear issue title...'
                            }
                            className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--surf)]/80 text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newLinearTitle.trim() || !newLinearTeamId) return;
                              const team = linearTeams.find((tm) => tm.id === newLinearTeamId);
                              setPendingMutation({
                                type: 'linear_issue_create',
                                payload: {
                                  teamId: newLinearTeamId,
                                  teamName: team ? `${team.key} (${team.name})` : 'Linear',
                                  title: newLinearTitle.trim(),
                                  description: newLinearDesc.trim() || undefined,
                                },
                              });
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{isTr ? 'Issue Aç' : 'New Issue'}</span>
                          </button>
                        </div>
                        <input
                          type="text"
                          value={newLinearDesc}
                          onChange={(e) => setNewLinearDesc(e.target.value)}
                          placeholder={isTr ? 'Açıklama (isteğe bağlı)' : 'Description (optional)'}
                          className="w-full px-3.5 py-1.5 rounded-xl bg-[var(--surf)]/55 text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                        />
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void loadLinearData(linearQuery);
                      }}
                      className="flex items-center gap-2"
                    >
                      <div className="relative flex-1 min-w-0">
                        <Search className="w-4 h-4 text-[var(--mut)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={linearQuery}
                          onChange={(e) => setLinearQuery(e.target.value)}
                          placeholder={isTr ? 'Linear görevlerinde ara...' : 'Search Linear issues...'}
                          className="w-full pl-9.5 pr-3 py-2.5 sm:py-2 rounded-2xl bg-[var(--surf)]/80 border border-transparent focus:border-[var(--bd)] focus:bg-[var(--bg)] text-base sm:text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none transition-colors"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={loadingLinear}
                        className="px-3.5 py-2.5 sm:py-2 rounded-2xl bg-[var(--ac)] text-[var(--on)] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {cText.searchButton}
                      </button>
                      <button
                        type="button"
                        disabled={loadingLinear}
                        onClick={() => void loadLinearData()}
                        title={cText.refreshTitle}
                        className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-2xl hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                      >
                        <RefreshCw className={`w-4 h-4 ${loadingLinear ? 'animate-spin' : ''}`} />
                      </button>
                    </form>

                    {loadingLinear && linearIssues.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[var(--mut)] flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{isTr ? 'Linear kayıtları yükleniyor...' : 'Loading Linear issues...'}</span>
                      </div>
                    ) : linearIssues.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[var(--mut)]">
                        {isTr ? 'Eşleşen Linear kaydı bulunamadı.' : 'No matching Linear issues found.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--bd)]/60">
                        {linearIssues.map((iss) => (
                          <div
                            key={iss.id}
                            className="py-3 first:pt-1 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-[13.5px] font-medium text-[var(--tx)] truncate">
                                <span className="font-mono text-xs text-[var(--mut)] mr-1.5">
                                  {iss.identifier}
                                </span>
                                {iss.title}
                              </p>
                              <p className="text-xs text-[var(--mut)] mt-0.5 truncate">
                                {[iss.stateName, iss.teamKey, iss.assigneeName]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onAttachContextToChat(
                                    `[Linear · ${iss.identifier}: ${iss.title}]\nState: ${iss.stateName} · Team: ${iss.teamKey}${iss.assigneeName ? ` · Assignee: ${iss.assigneeName}` : ''}\nURL: ${iss.url}${iss.description ? `\n\n${iss.description}` : ''}\n\n`
                                  );
                                  onClose();
                                }}
                                className="px-3 py-1.5 rounded-full bg-[var(--surf)] hover:bg-[var(--bd)]/70 text-[var(--tx)] text-xs font-medium cursor-pointer"
                              >
                                {cText.attachToChat}
                              </button>
                              {iss.url && (
                                <a
                                  href={iss.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)]"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mandatory Explicit Confirmation Dialog for ALL Workspace Mutations */}
      <WorkspaceConfirmMutationDialog
        action={pendingMutation}
        lang={lang}
        submitting={executingMutation}
        onCancel={() => setPendingMutation(null)}
        onConfirm={handleConfirmMutation}
      />
    </>
  );
}
