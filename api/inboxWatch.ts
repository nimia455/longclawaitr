import { GoogleGenAI } from '@google/genai';

export interface InboxWatchEmailInput {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  date?: string;
  unread?: boolean;
}

export interface InboxWatchCalendarInput {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
}

export interface InboxWatchTaskInput {
  id: string;
  title: string;
  due?: string;
  status: 'needsAction' | 'completed';
  notes?: string;
}

export interface InboxWatchGitHubRepoInput {
  fullName: string;
  openIssuesCount: number;
  updatedAt?: string;
  language?: string;
  description?: string;
}

export type InboxAlertSeverity = 'ok' | 'info' | 'warning' | 'critical';
export type InboxFlaggedSource = 'gmail' | 'calendar' | 'tasks' | 'github';

export interface InboxFlaggedEmail {
  id: string;
  source?: InboxFlaggedSource;
  from: string;
  subject: string;
  severity: 'info' | 'warning' | 'critical';
  reason: string;
  suggestedAction: string;
}

export interface InboxWatchAnalysis {
  hasProblem: boolean;
  severity: InboxAlertSeverity;
  shouldTextFirst: boolean;
  proactiveMessage: string;
  notificationTitle: string;
  notificationBody: string;
  flaggedEmails: InboxFlaggedEmail[];
}

const HELIUM_MODEL = 'gemini-helium';

const CRITICAL_PROBLEM_REGEX =
  /\b(unauthorized|suspicious\s*sign-?in|security\s*alert|account\s*suspended|account\s*locked|payment\s*failed|card\s*declined|billing\s*failed|overdue|past\s*due|delivery\s*failed|undeliverable|mail\s*delivery\s*subsystem|server\s*down|outage|incident|build\s*failed|deployment\s*failed|action\s*required|verify\s*immediately|password\s*changed|fraud|breach|kritik|yetkisiz|şüpheli\s*giriş|ödeme\s*başarısız|hesap\s*askıya|güvenlik\s*uyarısı|acil)\b/i;

const WARNING_PROBLEM_REGEX =
  /\b(urgent|asap|deadline|expiring|expires\s*today|expires\s*soon|error|warning|failed|declined|canceled|cancelled|refund|dispute|chargeback|invoice\s*due|flight\s*delayed|flight\s*canceled|missing|problem|issue|hata|uyarı|iptal|gecikme|son\s*gün|fatura)\b/i;

function extractInteractionText(interaction: any): string {
  const outputs = Array.isArray(interaction?.outputs) ? interaction.outputs : [];
  for (let i = outputs.length - 1; i >= 0; i -= 1) {
    const out = outputs[i];
    if (out?.type === 'text' && typeof out.text === 'string' && out.text.trim()) {
      return out.text.trim();
    }
  }
  return '';
}

function buildHeuristicFallback(params: {
  emails: InboxWatchEmailInput[];
  calendarEvents: InboxWatchCalendarInput[];
  tasks: InboxWatchTaskInput[];
  githubRepos: InboxWatchGitHubRepoInput[];
  lang: 'en' | 'tr';
  nowIso: string;
  watchKeywords: string[];
  isManualCheck: boolean;
}): InboxWatchAnalysis {
  const { emails, calendarEvents, tasks, githubRepos, lang, nowIso, watchKeywords, isManualCheck } =
    params;
  const nowMs = Date.parse(nowIso) || Date.now();
  const loweredKeywords = watchKeywords
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length >= 2);

  const flagged: InboxFlaggedEmail[] = [];

  // 1. Scan Gmail
  for (const email of emails) {
    const combined = `${email.subject} ${email.snippet} ${email.from}`;
    const combinedLower = combined.toLowerCase();
    const matchedKeyword = loweredKeywords.find((kw) => combinedLower.includes(kw));

    if (CRITICAL_PROBLEM_REGEX.test(combined)) {
      flagged.push({
        id: email.id,
        source: 'gmail',
        from: email.from,
        subject: email.subject,
        severity: 'critical',
        reason:
          lang === 'tr'
            ? 'Acil güvenlik, ödeme veya hata bildirimi algılandı.'
            : 'Urgent security, billing, or failure alert detected.',
        suggestedAction:
          lang === 'tr'
            ? 'E-postayı hemen incele ve gerekirse yanıt taslağı oluştur.'
            : 'Review immediately and verify or draft a response.',
      });
    } else if (WARNING_PROBLEM_REGEX.test(combined) || matchedKeyword) {
      flagged.push({
        id: email.id,
        source: 'gmail',
        from: email.from,
        subject: email.subject,
        severity: 'warning',
        reason: matchedKeyword
          ? lang === 'tr'
            ? `İzlenen anahtar kelime eşleşti: "${matchedKeyword}".`
            : `Matched watched keyword: "${matchedKeyword}".`
          : lang === 'tr'
            ? 'Dikkat veya hızlı aksiyon gerektiren bir konu tespit edildi.'
            : 'Requires timely attention or follow-up.',
        suggestedAction:
          lang === 'tr'
            ? 'Ayrıntıları kontrol et veya yanıt taslağı hazırla.'
            : 'Check details or ask Longclaw to draft a reply.',
      });
    } else if (email.unread && flagged.length < 3) {
      flagged.push({
        id: email.id,
        source: 'gmail',
        from: email.from,
        subject: email.subject,
        severity: 'info',
        reason: lang === 'tr' ? 'Yeni okunmamış e-posta.' : 'New unread inbox message.',
        suggestedAction: lang === 'tr' ? 'Özetle veya yanıtla.' : 'Summarize or reply if needed.',
      });
    }
  }

  // 2. Scan Calendar (starting within 60 min or overlapping events)
  const parsedEvents = calendarEvents
    .map((ev) => ({
      ...ev,
      startMs: Date.parse(ev.start),
      endMs: Date.parse(ev.end),
    }))
    .filter((ev) => Number.isFinite(ev.startMs));

  for (let i = 0; i < parsedEvents.length; i += 1) {
    const ev = parsedEvents[i];
    const minsUntil = Math.round((ev.startMs - nowMs) / 60_000);
    const nextEv = parsedEvents[i + 1];
    const hasOverlap =
      nextEv && Number.isFinite(ev.endMs) && nextEv.startMs < ev.endMs && nextEv.startMs >= ev.startMs;

    if (hasOverlap) {
      flagged.push({
        id: `cal:${ev.id}`,
        source: 'calendar',
        from: 'Google Calendar',
        subject: `${ev.summary} ↔ ${nextEv.summary}`,
        severity: 'warning',
        reason:
          lang === 'tr'
            ? 'Takviminde çakışan iki etkinlik tespit edildi.'
            : 'Two upcoming calendar events overlap.',
        suggestedAction:
          lang === 'tr'
            ? 'Toplantılardan birinin saatini yeniden planla.'
            : 'Reschedule one of the conflicting meetings.',
      });
    } else if (minsUntil >= 0 && minsUntil <= 60) {
      flagged.push({
        id: `cal:${ev.id}`,
        source: 'calendar',
        from: 'Google Calendar',
        subject: ev.summary,
        severity: minsUntil <= 15 ? 'warning' : 'info',
        reason:
          lang === 'tr'
            ? `${minsUntil} dakika içinde başlıyor${ev.location ? ` (${ev.location})` : ''}.`
            : `Starts in ${minsUntil} min${ev.location ? ` (${ev.location})` : ''}.`,
        suggestedAction:
          lang === 'tr' ? 'Toplantı notlarını gözden geçir.' : 'Prepare notes or join link.',
      });
    }
  }

  // 3. Scan Google Tasks (overdue or due within 24h)
  for (const task of tasks) {
    if (task.status === 'completed') continue;
    const dueMs = task.due ? Date.parse(task.due) : NaN;
    if (Number.isFinite(dueMs)) {
      const hoursLeft = (dueMs - nowMs) / 3_600_000;
      if (hoursLeft < 0) {
        flagged.push({
          id: `task:${task.id}`,
          source: 'tasks',
          from: 'Google Tasks',
          subject: task.title,
          severity: 'warning',
          reason:
            lang === 'tr'
              ? 'Gecikmiş (süresi geçmiş) tamamlanmamış görev.'
              : 'Overdue incomplete task.',
          suggestedAction:
            lang === 'tr'
              ? 'Görevi tamamla veya yeni tarih belirle.'
              : 'Complete the task or reschedule its due date.',
        });
      } else if (hoursLeft <= 24) {
        flagged.push({
          id: `task:${task.id}`,
          source: 'tasks',
          from: 'Google Tasks',
          subject: task.title,
          severity: 'info',
          reason:
            lang === 'tr' ? 'Bugün teslim edilmesi gereken görev.' : 'Task due within 24 hours.',
          suggestedAction:
            lang === 'tr' ? 'Bugünkü planına önceliklendir.' : 'Prioritize in today’s focus block.',
        });
      }
    }
  }

  // 4. Scan GitHub repos (open issues)
  for (const repo of githubRepos.slice(0, 6)) {
    if (repo.openIssuesCount >= 5) {
      flagged.push({
        id: `gh:${repo.fullName}`,
        source: 'github',
        from: 'GitHub',
        subject: `${repo.fullName} (${repo.openIssuesCount} open issues)`,
        severity: repo.openIssuesCount >= 15 ? 'warning' : 'info',
        reason:
          lang === 'tr'
            ? `${repo.openIssuesCount} açık issue takip bekliyor.`
            : `${repo.openIssuesCount} open issues awaiting triage.`,
        suggestedAction:
          lang === 'tr'
            ? 'Açık issue listesini Longclaw ile önceliklendir.'
            : 'Ask Longclaw to triage open issues in this repo.',
      });
    }
  }

  const totalItems =
    emails.length + calendarEvents.length + tasks.length + githubRepos.length;

  const hasCritical = flagged.some((f) => f.severity === 'critical');
  const hasWarning = flagged.some((f) => f.severity === 'warning');
  const hasProblem = hasCritical || hasWarning;
  const severity: InboxAlertSeverity = hasCritical
    ? 'critical'
    : hasWarning
      ? 'warning'
      : flagged.length > 0
        ? 'info'
        : 'ok';

  const shouldTextFirst = hasProblem || flagged.length > 0 || isManualCheck;

  if (totalItems === 0) {
    return {
      hasProblem: false,
      severity: 'ok',
      shouldTextFirst: false,
      proactiveMessage:
        lang === 'tr'
          ? 'Bağlı kaynaklarını kontrol ettim — şu an yeni veya acil bir durum yok. Her şey yolunda görünüyor.'
          : 'I checked your connected sources — nothing urgent or new right now. Everything looks all clear.',
      notificationTitle: '',
      notificationBody: '',
      flaggedEmails: [],
    };
  }

  const sourceBadges: Record<InboxFlaggedSource, string> = {
    gmail: 'Gmail',
    calendar: lang === 'tr' ? 'Takvim' : 'Calendar',
    tasks: lang === 'tr' ? 'Görevler' : 'Tasks',
    github: 'GitHub',
  };

  const topItems = flagged.slice(0, 6);
  const lines = topItems.map((item) => {
    const srcLabel = item.source ? `[${sourceBadges[item.source]}] ` : '';
    const tag =
      item.severity === 'critical'
        ? lang === 'tr'
          ? '**[Acil]** '
          : '**[Urgent]** '
        : item.severity === 'warning'
          ? lang === 'tr'
            ? '**[Dikkat]** '
            : '**[Attention]** '
          : '';
    return `- ${tag}${srcLabel}**${item.subject}** — ${item.reason}`;
  });

  const scannedParts: string[] = [];
  if (emails.length > 0) scannedParts.push(`${emails.length} Gmail`);
  if (calendarEvents.length > 0)
    scannedParts.push(`${calendarEvents.length} ${lang === 'tr' ? 'Takvim' : 'Calendar'}`);
  if (tasks.length > 0)
    scannedParts.push(`${tasks.length} ${lang === 'tr' ? 'Görev' : 'Tasks'}`);
  if (githubRepos.length > 0) scannedParts.push(`${githubRepos.length} GitHub`);

  const intro = hasProblem
    ? lang === 'tr'
      ? `Merhaba! Bağlı kaynaklarını taradım (${scannedParts.join(' · ')}) ve dikkatini gerektiren ${flagged.filter((f) => f.severity !== 'info').length} önemli durum buldum:`
      : `Hey! I just checked your connected sources (${scannedParts.join(' · ')}) and spotted ${flagged.filter((f) => f.severity !== 'info').length} item(s) that need attention:`
    : topItems.length > 0
      ? lang === 'tr'
        ? `Merhaba! Çalışma alanını taradım (${scannedParts.join(' · ')}). Öne çıkanlar:`
        : `Hey! I checked your workspace (${scannedParts.join(' · ')}). Here is what stands out:`
      : lang === 'tr'
        ? `Çalışma alanını taradım (${scannedParts.join(' · ')}) — acil bir sorun veya gecikme görünmüyor.`
        : `Checked your workspace (${scannedParts.join(' · ')}) — everything looks healthy with no urgent issues.`;

  const outro =
    topItems.length > 0
      ? lang === 'tr'
        ? '\n\nBunlardan herhangi biri için yanıt taslağı hazırlamamı, takvimi düzenlememi veya detayları açmamı ister misin?'
        : '\n\nWant me to draft a reply, triage an issue, or help reschedule anything here?'
      : '';

  const topProblem =
    flagged.find((f) => f.severity === 'critical') ||
    flagged.find((f) => f.severity === 'warning');

  return {
    hasProblem,
    severity,
    shouldTextFirst,
    proactiveMessage: lines.length > 0 ? `${intro}\n\n${lines.join('\n')}${outro}` : intro,
    notificationTitle: topProblem
      ? lang === 'tr'
        ? `Longclaw Uyarı: ${topProblem.subject.slice(0, 60)}`
        : `Longclaw Alert: ${topProblem.subject.slice(0, 60)}`
      : '',
    notificationBody: topProblem
      ? `${topProblem.from.replace(/<[^>]+>/g, '').trim()} — ${topProblem.reason}`.slice(0, 140)
      : '',
    flaggedEmails: flagged.slice(0, 8),
  };
}

export async function analyzeInboxForProactiveAgent(params: {
  client: GoogleGenAI;
  emails: InboxWatchEmailInput[];
  calendarEvents?: InboxWatchCalendarInput[];
  tasks?: InboxWatchTaskInput[];
  githubRepos?: InboxWatchGitHubRepoInput[];
  lang: 'en' | 'tr';
  nowIso: string;
  userName?: string;
  watchKeywords?: string[];
  personalMemories?: string[];
  isManualCheck?: boolean;
}): Promise<InboxWatchAnalysis> {
  const {
    client,
    emails,
    calendarEvents = [],
    tasks = [],
    githubRepos = [],
    lang,
    nowIso,
    userName,
    watchKeywords = [],
    personalMemories = [],
    isManualCheck = false,
  } = params;

  const compactEmails = emails.slice(0, 12).map((e) => ({
    id: String(e.id || '').slice(0, 80),
    from: String(e.from || '').slice(0, 120),
    subject: String(e.subject || '(No subject)').slice(0, 180),
    snippet: String(e.snippet || '').slice(0, 300),
    date: String(e.date || '').slice(0, 60),
    unread: Boolean(e.unread),
  }));

  const compactEvents = calendarEvents.slice(0, 10).map((ev) => ({
    id: String(ev.id || '').slice(0, 80),
    summary: String(ev.summary || '(Untitled event)').slice(0, 140),
    start: String(ev.start || '').slice(0, 60),
    end: String(ev.end || '').slice(0, 60),
    location: String(ev.location || '').slice(0, 100),
  }));

  const compactTasks = tasks.slice(0, 12).map((t) => ({
    id: String(t.id || '').slice(0, 80),
    title: String(t.title || '').slice(0, 140),
    due: String(t.due || '').slice(0, 60),
    status: t.status === 'completed' ? ('completed' as const) : ('needsAction' as const),
    notes: String(t.notes || '').slice(0, 160),
  }));

  const compactRepos = githubRepos.slice(0, 8).map((r) => ({
    fullName: String(r.fullName || '').slice(0, 120),
    openIssuesCount: Number.isFinite(Number(r.openIssuesCount)) ? Number(r.openIssuesCount) : 0,
    updatedAt: String(r.updatedAt || '').slice(0, 60),
    language: String(r.language || '').slice(0, 40),
    description: String(r.description || '').slice(0, 140),
  }));

  if (
    compactEmails.length === 0 &&
    compactEvents.length === 0 &&
    compactTasks.length === 0 &&
    compactRepos.length === 0
  ) {
    return buildHeuristicFallback({
      emails: [],
      calendarEvents: [],
      tasks: [],
      githubRepos: [],
      lang,
      nowIso,
      watchKeywords,
      isManualCheck,
    });
  }

  const responseSchema = {
    type: 'object',
    properties: {
      hasProblem: { type: 'boolean' },
      severity: { type: 'string', enum: ['ok', 'info', 'warning', 'critical'] },
      shouldTextFirst: { type: 'boolean' },
      proactiveMessage: { type: 'string' },
      notificationTitle: { type: 'string' },
      notificationBody: { type: 'string' },
      flaggedEmails: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            source: { type: 'string', enum: ['gmail', 'calendar', 'tasks', 'github'] },
            from: { type: 'string' },
            subject: { type: 'string' },
            severity: { type: 'string', enum: ['info', 'warning', 'critical'] },
            reason: { type: 'string' },
            suggestedAction: { type: 'string' },
          },
          required: ['id', 'source', 'from', 'subject', 'severity', 'reason', 'suggestedAction'],
        },
      },
    },
    required: [
      'hasProblem',
      'severity',
      'shouldTextFirst',
      'proactiveMessage',
      'notificationTitle',
      'notificationBody',
      'flaggedEmails',
    ],
  };

  const systemInstruction =
    lang === 'tr'
      ? `Sen Longclaw'ın Proaktif Çalışma Alanı Ajanısın. Kullanıcının bağlı gerçek Gmail, Google Takvim, Google Görevler ve GitHub verilerini birlikte incelersin:
1. Sorunları ve acil durumları tespit et (hasProblem=true, severity='warning' veya 'critical'):
   - Gmail: güvenlik uyarıları, şüpheli giriş, başarısız ödeme/fatura, kesinti, derleme/CI hatası, acil teslim tarihi veya izlenen anahtar kelimeler.
   - Takvim: çakışan toplantılar veya 30 dakika içinde başlayacak önemli toplantılar.
   - Görevler: tarihi geçmiş (gecikmiş) tamamlanmamış görevler veya bugün acil teslimler.
   - GitHub: yüksek açık issue birikimi veya acil dikkat gerektiren aktif repo durumu.
2. Kullanıcıya İLK MESAJI ATAN (proactiveMessage) kısa, doğal, samimi ve net bir brifing yaz. Kaynaklara göre ([Gmail], [Takvim], [Görevler], [GitHub]) önemli maddeleri özetle ve somut bir sonraki adım öner.
3. Sıradan reklam/promosyon maillerini abartma; gerçekten ters giden bir şey yoksa hasProblem=false döndür. Sadece geçerli JSON döndür.`
      : `You are Longclaw's Proactive Workspace Agent. You inspect the user's real connected Gmail, Google Calendar, Google Tasks, and GitHub data together:
1. Detect anything going wrong or needing timely action (hasProblem=true, severity='warning' or 'critical'):
   - Gmail: security alerts, suspicious logins, failed payments/invoices, outages, build/CI failures, urgent deadlines, or watch keywords.
   - Calendar: overlapping/conflicting meetings, or an important meeting starting within 30 minutes.
   - Tasks: overdue incomplete tasks or urgent deadlines due today.
   - GitHub: repositories with significant open issue backlogs or active triage needs.
2. Write a natural, crisp first-person message (proactiveMessage) where Longclaw texts the user first with a clean briefing grouped across their active sources ([Gmail], [Calendar], [Tasks], [GitHub]), plus 1 concise offer to help (draft a reply, triage issues, or adjust schedule).
3. Ignore promotional noise; do not cry wolf if nothing is wrong (set hasProblem=false, severity='ok' or 'info'). Set shouldTextFirst=true if there is a problem, important actionable update, or isManualCheck=true. Return valid JSON only.`;

  const promptPayload = {
    nowIso,
    userName: userName || undefined,
    isManualCheck,
    watchKeywords: watchKeywords.slice(0, 12),
    userContextMemories: personalMemories.slice(0, 6),
    emails: compactEmails,
    calendarEvents: compactEvents,
    tasks: compactTasks,
    githubRepos: compactRepos,
  };

  try {
    const interaction = await client.interactions.create({
      model: HELIUM_MODEL,
      system_instruction: systemInstruction,
      input: JSON.stringify(promptPayload),
      response_format: responseSchema as any,
      generation_config: {
        temperature: 0.25,
        max_output_tokens: 1400,
      },
    });

    const rawText = extractInteractionText(interaction);
    if (!rawText) {
      return buildHeuristicFallback({
        emails: compactEmails,
        calendarEvents: compactEvents,
        tasks: compactTasks,
        githubRepos: compactRepos,
        lang,
        nowIso,
        watchKeywords,
        isManualCheck,
      });
    }

    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned);

    const validEmailMap = new Map(compactEmails.map((e) => [e.id, e]));
    const flaggedEmails: InboxFlaggedEmail[] = Array.isArray(parsed?.flaggedEmails)
      ? parsed.flaggedEmails
          .slice(0, 8)
          .filter((item: any) => item && typeof item.subject === 'string')
          .map((item: any) => {
            const matched = typeof item.id === 'string' ? validEmailMap.get(item.id) : undefined;
            const sev =
              item.severity === 'critical' || item.severity === 'warning' || item.severity === 'info'
                ? item.severity
                : 'info';
            const src: InboxFlaggedSource =
              item.source === 'calendar' ||
              item.source === 'tasks' ||
              item.source === 'github' ||
              item.source === 'gmail'
                ? item.source
                : matched
                  ? 'gmail'
                  : 'gmail';
            return {
              id: matched?.id || String(item.id || `${src}-${Math.random().toString(36).slice(2, 7)}`),
              source: src,
              from: matched?.from || String(item.from || src),
              subject: matched?.subject || String(item.subject || '(No title)'),
              severity: sev,
              reason: String(item.reason || '').slice(0, 200),
              suggestedAction: String(item.suggestedAction || '').slice(0, 160),
            };
          })
      : [];

    const severity: InboxAlertSeverity =
      parsed?.severity === 'critical' ||
      parsed?.severity === 'warning' ||
      parsed?.severity === 'info' ||
      parsed?.severity === 'ok'
        ? parsed.severity
        : flaggedEmails.some((f) => f.severity === 'critical')
          ? 'critical'
          : flaggedEmails.some((f) => f.severity === 'warning')
            ? 'warning'
            : flaggedEmails.length > 0
              ? 'info'
              : 'ok';

    const hasProblem =
      Boolean(parsed?.hasProblem) || severity === 'warning' || severity === 'critical';
    const shouldTextFirst = Boolean(parsed?.shouldTextFirst) || hasProblem || isManualCheck;
    const proactiveMessage =
      typeof parsed?.proactiveMessage === 'string' && parsed.proactiveMessage.trim()
        ? parsed.proactiveMessage.trim().slice(0, 2600)
        : buildHeuristicFallback({
            emails: compactEmails,
            calendarEvents: compactEvents,
            tasks: compactTasks,
            githubRepos: compactRepos,
            lang,
            nowIso,
            watchKeywords,
            isManualCheck,
          }).proactiveMessage;

    const notificationTitle =
      typeof parsed?.notificationTitle === 'string'
        ? parsed.notificationTitle.trim().slice(0, 90)
        : '';
    const notificationBody =
      typeof parsed?.notificationBody === 'string'
        ? parsed.notificationBody.trim().slice(0, 180)
        : '';

    return {
      hasProblem,
      severity,
      shouldTextFirst,
      proactiveMessage,
      notificationTitle:
        notificationTitle ||
        (hasProblem
          ? lang === 'tr'
            ? 'Longclaw Ajan Uyarısı'
            : 'Longclaw Agent Alert'
          : ''),
      notificationBody:
        notificationBody ||
        (hasProblem && flaggedEmails[0]
          ? `${flaggedEmails[0].subject} — ${flaggedEmails[0].reason}`.slice(0, 160)
          : ''),
      flaggedEmails,
    };
  } catch {
    return buildHeuristicFallback({
      emails: compactEmails,
      calendarEvents: compactEvents,
      tasks: compactTasks,
      githubRepos: compactRepos,
      lang,
      nowIso,
      watchKeywords,
      isManualCheck,
    });
  }
}
