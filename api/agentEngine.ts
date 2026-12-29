import { GoogleGenAI } from '@google/genai';
import {
  extractPublicUrls,
  fetchUrlContextEnrichment,
  rankProjectDocChunksSemantically,
  runNativeGoogleSearchGrounding,
} from './aiIntelligence.ts';
import { executeLiveWebSearch } from './webSearch.ts';
import { usageTracker } from './usageTracker.ts';

export type AgentToolKind = 'research' | 'read_url' | 'code' | 'workspace_rag' | 'synthesize';
export type AgentStepStatus = 'pending' | 'running' | 'retrying' | 'done' | 'failed' | 'skipped';

export interface AgentPlanStepInput {
  id: string;
  title: string;
  tool: AgentToolKind;
  rationale?: string;
  inputHint?: string;
}

export interface AgentPlan {
  objective: string;
  steps: AgentPlanStepInput[];
}

export interface AgentStepRecord extends AgentPlanStepInput {
  status: AgentStepStatus;
  attempt: number;
  durationMs?: number;
  summary?: string;
  queries?: string[];
  sources?: Array<{ url: string; title: string }>;
  code?: string;
  stdout?: string;
  errorNote?: string;
}

export interface AgentRunSummary {
  objective: string;
  status: 'completed' | 'stopped' | 'error';
  autoMode: boolean;
  totalDurationMs: number;
  steps: AgentStepRecord[];
}

export interface AgentProjectContext {
  folderName?: string;
  instructions?: string;
  docs?: Array<{ name: string; content: string }>;
}

export type AgentStreamEvent =
  | { t: 'agent_plan'; objective: string; steps: AgentStepRecord[] }
  | {
      t: 'agent_step_start';
      stepId: string;
      index: number;
      title: string;
      tool: AgentToolKind;
      attempt: number;
    }
  | { t: 'agent_step_retry'; stepId: string; attempt: number; reason: string }
  | { t: 'agent_step_done'; step: AgentStepRecord }
  | { t: 'agent_sources'; sources: Array<{ url: string; title: string }> }
  | { t: 'tx'; x: string }
  | { t: 'agent_complete'; run: AgentRunSummary }
  | { t: 'err'; msg: string };

const PLANNER_MODEL = 'gemini-4-hydrogen';
const WORKER_MODEL = 'gemini-helium';
const VALID_TOOLS = new Set<AgentToolKind>([
  'research',
  'read_url',
  'code',
  'workspace_rag',
  'synthesize',
]);

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function extractCodeResultText(result: unknown): string {
  if (typeof result === 'string') return result.trim();
  if (Array.isArray(result)) {
    const parts: string[] = [];
    for (const item of result) {
      if (typeof item === 'string') {
        parts.push(item);
      } else if (
        item &&
        typeof item === 'object' &&
        'text' in item &&
        typeof (item as { text?: unknown }).text === 'string'
      ) {
        parts.push((item as { text: string }).text);
      }
    }
    return parts.join('\n').trim();
  }
  return '';
}

function sanitizePlanSteps(
  rawSteps: unknown,
  hasProjectDocs: boolean,
  lang: 'en' | 'tr'
): AgentPlanStepInput[] {
  const list = Array.isArray(rawSteps) ? rawSteps : [];
  const cleaned: AgentPlanStepInput[] = [];

  for (let i = 0; i < list.length && cleaned.length < 5; i++) {
    const item = list[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const rawTitle = typeof item.title === 'string' ? item.title.trim().slice(0, 140) : '';
    if (!rawTitle) continue;
    let tool: AgentToolKind = VALID_TOOLS.has(item.tool as AgentToolKind)
      ? (item.tool as AgentToolKind)
      : 'research';
    if (tool === 'workspace_rag' && !hasProjectDocs) {
      tool = 'research';
    }
    if (tool === 'synthesize') {
      continue; // Always append a single final synthesis step cleanly at the end
    }
    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().slice(0, 40)
        : `step-${cleaned.length + 1}`;
    cleaned.push({
      id,
      title: rawTitle,
      tool,
      rationale:
        typeof item.rationale === 'string' ? item.rationale.trim().slice(0, 220) : undefined,
      inputHint:
        typeof item.inputHint === 'string' ? item.inputHint.trim().slice(0, 320) : undefined,
    });
  }

  if (cleaned.length === 0) {
    cleaned.push(
      {
        id: 'step-1',
        title:
          lang === 'tr'
            ? 'Güncel kaynakları ve temel verileri araştır'
            : 'Research live sources and core technical facts',
        tool: 'research',
      },
      {
        id: 'step-2',
        title:
          lang === 'tr'
            ? 'Sayısal veya teknik detayları Python ile doğrula'
            : 'Verify calculations and logic in Python sandbox',
        tool: 'code',
      }
    );
  }

  cleaned.push({
    id: `step-${cleaned.length + 1}`,
    title:
      lang === 'tr'
        ? 'Doğrulanmış bulguları ve nihai çıktıyı sentezle'
        : 'Synthesize verified findings into the final deliverable',
    tool: 'synthesize',
  });

  return cleaned.slice(0, 6);
}

/**
 * Decomposes a user's goal into a crisp 3-6 step autonomous mission plan with explicit tool assignments.
 */
export async function planAgentMission(options: {
  client: GoogleGenAI;
  goal: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  lang: 'en' | 'tr';
  nowIso: string;
  projectContext?: AgentProjectContext | null;
}): Promise<AgentPlan> {
  const { client, goal, history, lang, nowIso, projectContext } = options;
  const cleanGoal = goal.trim().slice(0, 4000);
  const docs = Array.isArray(projectContext?.docs) ? projectContext.docs : [];
  const hasProjectDocs = docs.length > 0;
  const pastedUrls = extractPublicUrls(cleanGoal, 4);

  const historySnippet = history
    .slice(-6)
    .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content.slice(0, 280)}`)
    .join('\n');

  const projectInfo = hasProjectDocs
    ? `\nActive Project Workspace: "${projectContext?.folderName || 'Project'}" with ${docs.length} documents (${docs
        .map((d) => d.name)
        .slice(0, 6)
        .join(', ')}).`
    : '';

  const urlInfo =
    pastedUrls.length > 0 ? `\nURLs explicitly provided by the user: ${pastedUrls.join(', ')}` : '';

  const systemInstruction =
    lang === 'tr'
      ? `Sen Longclaw Otonom Araştırma ve Kodlama Ajanının Görev Planlayıcısısın.
Kullanıcının hedefini 2 ile 5 arasında net, somut yürütme adımına böl (sentez adımı otomatik eklenecektir, sen yalnızca araştırma/okuma/kodlama/proje adımlarını üret).
Kullanılabilir araçlar (tool):
- "research": Google Arama + canlı web araştırması ile güncel verileri, belgeleri, kıyaslamaları bulur.
- "read_url": Kullanıcının verdiği URL'leri veya önceki araştırma adımında bulunan en kritik sayfaları derinlemesine okur.
- "code": Gerçek Python sandbox çalıştırır; hesaplama, veri analizi, algoritma testi, karşılaştırma, doğrulama veya kod prototipi testi için idealdir.${
          hasProjectDocs
            ? '\n- "workspace_rag": Aktif proje belgelerinde semantik arama yaparak projeye özel kısıtları ve ayrıntıları çıkarır.'
            : ''
        }
Kurallar:
- Her adımın kısa ve net bir Türkçe başlığı (title, en fazla 75 karakter), kısa gerekçesi (rationale) ve net bir araç ipucu (inputHint: örn. aranacak sorgu, okunacak URL, veya Python ile doğrulanacak hesap/test) olsun.
- Gereksiz dolgu adımları ekleme; her adım bir sonrakini beslesin.
- Bugünün tarihi (UTC): ${nowIso}.`
      : `You are the Mission Planner for Longclaw's Autonomous Research & Coding Agent.
Decompose the user's goal into 2 to 5 concrete, high-leverage execution steps (a final synthesis step is appended automatically, so output only the working steps).
Available tools:
- "research": Runs live Google Search grounding + web extraction to verify current facts, docs, releases, benchmarks, or news.
- "read_url": Deep-reads specific user-supplied URLs or top authoritative pages uncovered by an earlier research step.
- "code": Executes real sandboxed Python code to verify math, run benchmarks/simulations, validate algorithms, parse data, or test code logic.${
          hasProjectDocs
            ? '\n- "workspace_rag": Runs semantic retrieval over the active Project Workspace documents to extract project-specific facts and constraints.'
            : ''
        }
Rules:
- Give each step a concise title (max 75 chars), a 1-sentence rationale, and a specific inputHint (e.g., exact search query, URL focus, or Python verification task).
- Order steps logically so each step's verified outputs feed the next.
- Current UTC date/time: ${nowIso}.`;

  const inputPrompt = [
    historySnippet ? `Recent chat context:\n${historySnippet}` : '',
    projectInfo,
    urlInfo,
    `User Goal:\n${cleanGoal}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const startedAt = Date.now();
  try {
    const interaction = await withTimeout(
      client.interactions.create({
        model: PLANNER_MODEL,
        system_instruction: systemInstruction,
        input: inputPrompt,
        generation_config: { thinking_level: 'medium' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              objective: { type: 'string' },
              steps: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    title: { type: 'string' },
                    tool: {
                      type: 'string',
                      enum: hasProjectDocs
                        ? ['research', 'read_url', 'code', 'workspace_rag']
                        : ['research', 'read_url', 'code'],
                    },
                    rationale: { type: 'string' },
                    inputHint: { type: 'string' },
                  },
                  required: ['id', 'title', 'tool'],
                },
              },
            },
            required: ['objective', 'steps'],
          },
        },
      }),
      22_000,
      'Agent mission planning'
    );

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: PLANNER_MODEL,
      latencyMs: Date.now() - startedAt,
      ok: true,
      statusCode: 200,
      note: 'agent-plan',
    });

    const rawText = (interaction.output_text || '').trim();
    const parsed = JSON.parse(rawText) as { objective?: string; steps?: unknown };
    const objective =
      typeof parsed?.objective === 'string' && parsed.objective.trim()
        ? parsed.objective.trim().slice(0, 220)
        : cleanGoal.slice(0, 180);

    return {
      objective,
      steps: sanitizePlanSteps(parsed?.steps, hasProjectDocs, lang),
    };
  } catch {
    return {
      objective: cleanGoal.slice(0, 180),
      steps: sanitizePlanSteps([], hasProjectDocs, lang),
    };
  }
}

async function executeCodeStepWithSelfRepair(options: {
  client: GoogleGenAI;
  goal: string;
  step: AgentPlanStepInput;
  priorFindings: string;
  lang: 'en' | 'tr';
  signal: AbortSignal;
  onRetry: (attempt: number, reason: string) => void;
}): Promise<{
  ok: boolean;
  attempt: number;
  code: string;
  stdout: string;
  summary: string;
  errorNote?: string;
}> {
  const { client, goal, step, priorFindings, lang, signal, onRetry } = options;
  const maxAttempts = 3;
  let lastCode = '';
  let lastError = '';
  let lastStdout = '';
  let lastSummary = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal.aborted) {
      throw new Error('ABORTED');
    }

    const repairBlock =
      attempt > 1
        ? `\n\nPREVIOUS ATTEMPT FAILED (Attempt ${attempt - 1}):\nError/Issue: ${lastError}\nPrevious Python Code:\n\`\`\`python\n${lastCode.slice(
            0,
            2400
          )}\n\`\`\`\nFix the root cause completely and run corrected Python code that prints clear, verified output.`
        : '';

    const prompt =
      lang === 'tr'
        ? `Ana Hedef: ${goal.slice(0, 1200)}
Mevcut Adım: ${step.title}
Odak / İpucu: ${step.inputHint || step.rationale || step.title}
${priorFindings ? `\nÖnceki Adımlardan Doğrulanmış Bulgular:\n${priorFindings.slice(0, 2600)}` : ''}${repairBlock}

Görev: Bu adımı tamamlamak ve sonuçları kesin olarak doğrulamak için Python kodu yaz ve çalıştır. Net, etiketli çıktıları stdout'a yazdır, ardından elde edilen bulguları kısa ve somut biçimde özetle (en fazla 160 kelime).`
        : `Overall Goal: ${goal.slice(0, 1200)}
Current Step: ${step.title}
Focus / Hint: ${step.inputHint || step.rationale || step.title}
${priorFindings ? `\nVerified Findings From Earlier Steps:\n${priorFindings.slice(0, 2600)}` : ''}${repairBlock}

Task: Write and execute clean Python code to complete and verify this step. Print clearly labeled results to stdout, then summarize the verified findings concisely (max 160 words).`;

    const startedAt = Date.now();
    try {
      const interaction = await withTimeout(
        client.interactions.create({
          model: WORKER_MODEL,
          input: prompt,
          tools: [{ type: 'code_execution' }],
          generation_config: { thinking_level: attempt > 1 ? 'medium' : 'low' },
          store: false,
        }),
        24_000,
        `Agent code execution attempt ${attempt}`
      );

      usageTracker.recordGeminiUsage({
        endpoint: 'chat',
        modelId: WORKER_MODEL,
        latencyMs: Date.now() - startedAt,
        ok: true,
        statusCode: 200,
        note: `agent-code-a${attempt}`,
      });

      const codeBlocks: string[] = [];
      const stdoutBlocks: string[] = [];
      const errorBlocks: string[] = [];

      for (const s of interaction.steps ?? []) {
        const sType = (s as { type?: string }).type;
        if (sType === 'code_execution_call') {
          const codeArg = (s as { arguments?: { code?: unknown } }).arguments?.code;
          if (typeof codeArg === 'string' && codeArg.trim()) {
            codeBlocks.push(codeArg.trim());
          }
        } else if (sType === 'code_execution_result') {
          const text = extractCodeResultText((s as { result?: unknown }).result);
          const isErr = Boolean((s as { is_error?: boolean }).is_error);
          if (isErr) {
            errorBlocks.push(text || 'Runtime error in Python sandbox');
          } else if (text) {
            stdoutBlocks.push(text);
          }
        }
      }

      const combinedCode = codeBlocks.join('\n\n# ---\n').slice(0, 4200);
      const combinedStdout = stdoutBlocks.join('\n').slice(0, 2600);
      const summary = (interaction.output_text || '').trim().slice(0, 1400);

      lastCode = combinedCode || lastCode;
      lastStdout = combinedStdout || lastStdout;
      lastSummary = summary || lastSummary;

      const failedExecution =
        errorBlocks.length > 0 && stdoutBlocks.length === 0;
      const missingCode = !combinedCode && !summary;

      if (!failedExecution && !missingCode) {
        return {
          ok: true,
          attempt,
          code: combinedCode,
          stdout: combinedStdout || (summary ? summary.slice(0, 500) : ''),
          summary: summary || combinedStdout,
          errorNote:
            attempt > 1
              ? lang === 'tr'
                ? `${attempt}. denemede otomatik onarıldı`
                : `Self-repaired on attempt ${attempt}`
              : undefined,
        };
      }

      lastError =
        errorBlocks[errorBlocks.length - 1]?.slice(0, 420) ||
        (lang === 'tr'
          ? 'Python kodu geçerli çıktı üretmedi.'
          : 'Python script did not produce valid output.');

      if (attempt < maxAttempts && !signal.aborted) {
        onRetry(attempt + 1, lastError.slice(0, 160));
      }
    } catch (err) {
      if (signal.aborted) throw new Error('ABORTED');
      lastError = err instanceof Error ? err.message : 'Code execution failed';
      if (attempt < maxAttempts) {
        onRetry(attempt + 1, lastError.slice(0, 160));
      }
    }
  }

  return {
    ok: false,
    attempt: maxAttempts,
    code: lastCode,
    stdout: lastStdout,
    summary:
      lastSummary ||
      (lang === 'tr'
        ? `Kod doğrulaması tamamlanamadı: ${lastError}`
        : `Code verification could not complete: ${lastError}`),
    errorNote: lastError.slice(0, 260),
  };
}

/**
 * Executes the full Autonomous Multi-Step Research & Coding Agent pipeline and streams live SSE proof-of-work events.
 */
export async function runAgentMissionStream(options: {
  client: GoogleGenAI;
  goal: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  lang: 'en' | 'tr';
  nowIso: string;
  autoMode: boolean;
  approvedPlan?: AgentPlan | null;
  projectContext?: AgentProjectContext | null;
  personalMemories?: string[];
  modelMemories?: string[];
  activePersonaInstruction?: string;
  signal: AbortSignal;
  emit: (ev: AgentStreamEvent) => void;
}): Promise<void> {
  const {
    client,
    goal,
    history,
    lang,
    nowIso,
    autoMode,
    approvedPlan,
    projectContext,
    personalMemories = [],
    modelMemories = [],
    activePersonaInstruction = '',
    signal,
    emit,
  } = options;

  const missionStartedAt = Date.now();
  const docs = Array.isArray(projectContext?.docs) ? projectContext.docs : [];
  const hasProjectDocs = docs.length > 0;

  // 1. Plan or adopt user-approved Mission Plan
  const plan: AgentPlan =
    approvedPlan && Array.isArray(approvedPlan.steps) && approvedPlan.steps.length > 0
      ? {
          objective: (approvedPlan.objective || goal).trim().slice(0, 220),
          steps: sanitizePlanSteps(approvedPlan.steps, hasProjectDocs, lang),
        }
      : await planAgentMission({
          client,
          goal,
          history,
          lang,
          nowIso,
          projectContext,
        });

  if (signal.aborted) return;

  const stepRecords: AgentStepRecord[] = plan.steps.map((s) => ({
    ...s,
    status: 'pending',
    attempt: 0,
  }));

  emit({
    t: 'agent_plan',
    objective: plan.objective,
    steps: stepRecords,
  });

  const allSourcesMap = new Map<string, { url: string; title: string }>();
  const mergeSources = (incoming: Array<{ url: string; title: string }>) => {
    let added = false;
    for (const s of incoming) {
      if (!s?.url || allSourcesMap.has(s.url)) continue;
      allSourcesMap.set(s.url, {
        url: s.url,
        title: (s.title || s.url).slice(0, 140),
      });
      added = true;
    }
    if (added) {
      emit({ t: 'agent_sources', sources: Array.from(allSourcesMap.values()).slice(0, 24) });
    }
  };

  const buildPriorFindingsText = () =>
    stepRecords
      .filter((s) => s.status === 'done' && s.tool !== 'synthesize')
      .map((s, idx) => {
        const blocks = [`[Step ${idx + 1}: ${s.title} (${s.tool})]`];
        if (s.summary) blocks.push(s.summary);
        if (s.stdout) blocks.push(`Verified Python stdout:\n${s.stdout.slice(0, 900)}`);
        return blocks.join('\n');
      })
      .join('\n\n')
      .slice(0, 8000);

  // 2. Execute working steps sequentially
  for (let i = 0; i < stepRecords.length; i++) {
    const step = stepRecords[i];
    if (step.tool === 'synthesize') continue;

    if (signal.aborted) {
      for (let j = i; j < stepRecords.length; j++) {
        if (stepRecords[j].status === 'pending' || stepRecords[j].status === 'running') {
          stepRecords[j].status = 'skipped';
        }
      }
      return;
    }

    const stepStartedAt = Date.now();
    step.status = 'running';
    step.attempt = 1;
    emit({
      t: 'agent_step_start',
      stepId: step.id,
      index: i,
      title: step.title,
      tool: step.tool,
      attempt: 1,
    });

    try {
      if (step.tool === 'research') {
        const searchQuery = (step.inputHint || step.title || goal).trim().slice(0, 320);
        const [groundingRes, liveSearchRes] = await Promise.all([
          runNativeGoogleSearchGrounding({
            client,
            query: `${searchQuery} (context: ${plan.objective.slice(0, 140)})`,
            recentContext: buildPriorFindingsText().slice(0, 400),
            lang,
            nowIso,
            timeoutMs: 11_000,
          }).catch(() => null),
          executeLiveWebSearch(searchQuery, { lang }).catch(() => null),
        ]);

        const stepSources: Array<{ url: string; title: string }> = [];
        const seenLocal = new Set<string>();
        const pushSrc = (url: string, title: string) => {
          if (!url || seenLocal.has(url)) return;
          seenLocal.add(url);
          stepSources.push({ url, title: (title || url).slice(0, 130) });
        };

        for (const s of groundingRes?.sources || []) pushSrc(s.url, s.title);
        for (const r of liveSearchRes?.results || []) pushSrc(r.url, r.title);
        mergeSources(stepSources);

        const queries = Array.from(
          new Set([
            searchQuery,
            ...(groundingRes?.queries || []),
          ])
        ).slice(0, 4);

        const snippetLines = (liveSearchRes?.results || [])
          .slice(0, 4)
          .map((r) => `- ${r.title}: ${(r.snippet || '').slice(0, 220)}`)
          .join('\n');

        const summary = [
          groundingRes?.summary?.trim() || '',
          !groundingRes?.summary && snippetLines ? snippetLines : '',
        ]
          .filter(Boolean)
          .join('\n\n')
          .slice(0, 2000);

        step.status = summary || stepSources.length > 0 ? 'done' : 'failed';
        step.durationMs = Math.max(100, Date.now() - stepStartedAt);
        step.queries = queries;
        step.sources = stepSources.slice(0, 8);
        step.summary =
          summary ||
          (lang === 'tr'
            ? 'Bu sorgu için yeterli canlı kaynak bulunamadı.'
            : 'No verified web findings returned for this query.');
        if (step.status === 'failed') {
          step.errorNote =
            lang === 'tr' ? 'Web araması boş döndü.' : 'Web search returned no findings.';
        }
      } else if (step.tool === 'read_url') {
        const hintUrls = extractPublicUrls(`${step.inputHint || ''} ${goal}`, 3);
        const fallbackUrls = Array.from(allSourcesMap.keys()).slice(0, 3);
        const targetUrls = hintUrls.length > 0 ? hintUrls : fallbackUrls;

        if (targetUrls.length === 0) {
          // Fallback to focused Google Search grounding if no URLs are available yet
          const fallbackGrounding = await runNativeGoogleSearchGrounding({
            client,
            query: step.inputHint || step.title,
            lang,
            nowIso,
            timeoutMs: 10_000,
          }).catch(() => null);
          if (fallbackGrounding?.sources?.length) {
            mergeSources(fallbackGrounding.sources);
          }
          step.status = fallbackGrounding?.summary ? 'done' : 'failed';
          step.durationMs = Math.max(100, Date.now() - stepStartedAt);
          step.sources = fallbackGrounding?.sources?.slice(0, 6);
          step.summary =
            fallbackGrounding?.summary ||
            (lang === 'tr'
              ? 'Okunacak açık URL bulunamadı.'
              : 'No public URLs were available to inspect.');
        } else {
          const enriched = await fetchUrlContextEnrichment({
            client,
            urls: targetUrls,
            userQuestion: `${step.title}. ${step.inputHint || plan.objective}`,
            lang,
            timeoutMs: 13_000,
          }).catch(() => null);

          if (enriched?.sources?.length) {
            mergeSources(enriched.sources);
          }

          step.status = enriched?.summary ? 'done' : 'failed';
          step.durationMs = Math.max(100, Date.now() - stepStartedAt);
          step.sources = (enriched?.sources || targetUrls.map((u) => ({ url: u, title: u }))).slice(
            0,
            6
          );
          step.summary =
            enriched?.summary ||
            (lang === 'tr'
              ? 'Hedef sayfa içeriği okunamadı.'
              : 'Could not extract readable content from the target URLs.');
          if (step.status === 'failed') {
            step.errorNote =
              lang === 'tr' ? 'Sayfa erişilemedi.' : 'Target URL could not be read.';
          }
        }
      } else if (step.tool === 'workspace_rag') {
        const rag = await rankProjectDocChunksSemantically({
          client,
          queryText: `${step.title} ${step.inputHint || ''} ${goal.slice(0, 400)}`,
          docs,
          maxPassages: 8,
          timeoutMs: 4_000,
        }).catch(() => null);

        const excerpts = rag?.passages?.length
          ? rag.passages
              .map((p) => `[${p.docName}] ${p.excerpt.slice(0, 380)}`)
              .join('\n\n')
          : docs
              .slice(0, 3)
              .map((d) => `[${d.name}] ${d.content.slice(0, 600)}`)
              .join('\n\n');

        step.status = excerpts.trim() ? 'done' : 'failed';
        step.durationMs = Math.max(100, Date.now() - stepStartedAt);
        step.summary = excerpts.slice(0, 2200) || (lang === 'tr' ? 'Proje belgesi bulunamadı.' : 'No project documents matched.');
      } else if (step.tool === 'code') {
        const codeOutcome = await executeCodeStepWithSelfRepair({
          client,
          goal,
          step,
          priorFindings: buildPriorFindingsText(),
          lang,
          signal,
          onRetry: (nextAttempt, reason) => {
            step.status = 'retrying';
            step.attempt = nextAttempt;
            emit({
              t: 'agent_step_retry',
              stepId: step.id,
              attempt: nextAttempt,
              reason,
            });
          },
        });

        step.attempt = codeOutcome.attempt;
        step.status = codeOutcome.ok ? 'done' : 'failed';
        step.durationMs = Math.max(100, Date.now() - stepStartedAt);
        if (codeOutcome.code) step.code = codeOutcome.code;
        if (codeOutcome.stdout) step.stdout = codeOutcome.stdout;
        step.summary = codeOutcome.summary;
        if (codeOutcome.errorNote) step.errorNote = codeOutcome.errorNote;
      }
    } catch (err) {
      if (signal.aborted || (err instanceof Error && err.message === 'ABORTED')) {
        step.status = 'skipped';
        return;
      }
      step.status = 'failed';
      step.durationMs = Math.max(100, Date.now() - stepStartedAt);
      step.errorNote = err instanceof Error ? err.message.slice(0, 240) : 'Step failed';
      step.summary =
        lang === 'tr'
          ? `Adım tamamlanamadı: ${step.errorNote}`
          : `Step could not complete: ${step.errorNote}`;
    }

    emit({ t: 'agent_step_done', step: { ...step } });
  }

  if (signal.aborted) return;

  // 3. Final Synthesis Step (streaming Markdown deliverable)
  const synthIndex = stepRecords.findIndex((s) => s.tool === 'synthesize');
  const synthStep = synthIndex >= 0 ? stepRecords[synthIndex] : null;
  const synthStartedAt = Date.now();

  if (synthStep) {
    synthStep.status = 'running';
    synthStep.attempt = 1;
    emit({
      t: 'agent_step_start',
      stepId: synthStep.id,
      index: synthIndex,
      title: synthStep.title,
      tool: 'synthesize',
      attempt: 1,
    });
  }

  const allSources = Array.from(allSourcesMap.values()).slice(0, 20);
  const numberedSourcesBlock =
    allSources.length > 0
      ? allSources.map((s, idx) => `[${idx + 1}] ${s.title} — ${s.url}`).join('\n')
      : '';

  const memoryLines = [
    ...personalMemories.slice(0, 8),
    ...modelMemories.slice(0, 6),
  ]
    .filter(Boolean)
    .map((m) => `- ${m.slice(0, 180)}`)
    .join('\n');

  const dossier = stepRecords
    .filter((s) => s.tool !== 'synthesize')
    .map((s, idx) => {
      const parts = [
        `### Step ${idx + 1}: ${s.title} (${s.tool}, status=${s.status}, attempt=${s.attempt})`,
      ];
      if (s.summary) parts.push(`Findings:\n${s.summary}`);
      if (s.code) parts.push(`Executed Python:\n\`\`\`python\n${s.code.slice(0, 1800)}\n\`\`\``);
      if (s.stdout) parts.push(`Verified Stdout:\n\`\`\`\n${s.stdout.slice(0, 1400)}\n\`\`\``);
      if (s.errorNote) parts.push(`Note: ${s.errorNote}`);
      return parts.join('\n');
    })
    .join('\n\n');

  const synthSystem = [
    lang === 'tr'
      ? `Sen Longclaw Otonom Araştırma ve Kodlama Ajanısın.
Aşağıda birden fazla adım boyunca gerçek web kaynakları ve canlı Python sandbox çalıştırmalarıyla doğrulanmış görev dosyası (Mission Dossier) yer alıyor.
Kurallar:
- Doğrudan yüksek kaliteli, net, yapılandırılmış ve eksiksiz bir Türkçe nihai yanıt / kod çıktısı yaz.
- Yalnızca doğrulanmış bulguları ve Python çıktılarını kullan; uydurma istatistik veya kaynak ekleme.
- Kaynak listesi varsa ilgili iddiaları [1], [2] şeklinde numaralı atıflarla destekle.
- Kullanıcı kod veya uygulama istediyse temiz, eksiksiz, çalıştırılabilir kod blokları ver (HTML/React önizlenebilir kodlarda tek blokta tam çalışan yapı kur).
- Bugünün tarihi (UTC): ${nowIso}.`
      : `You are Longclaw's Autonomous Research & Coding Agent.
Below is the verified Mission Dossier collected across multi-step live web research and sandboxed Python execution.
Rules:
- Deliver a polished, complete, high-signal final answer or production-ready code artifact directly addressing the user's goal.
- Rely strictly on verified findings and executed Python outputs; never fabricate numbers, benchmarks, or citations.
- When sources are listed, cite relevant claims inline using [1], [2], etc.
- If the user asked for code, scripts, or an interactive prototype, include complete, clean, runnable code blocks.
- Current UTC date/time: ${nowIso}.`,
    activePersonaInstruction ? `\nPersona style guidance:\n${activePersonaInstruction.slice(0, 800)}` : '',
    memoryLines ? `\nRelevant user context:\n${memoryLines}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const synthInput = [
    `User Goal:\n${goal.slice(0, 3500)}`,
    `Mission Objective:\n${plan.objective}`,
    `Verified Mission Dossier:\n${dossier.slice(0, 14_000)}`,
    numberedSourcesBlock ? `Verified Sources:\n${numberedSourcesBlock}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const synthCallStart = Date.now();
  try {
    const stream = await client.interactions.create({
      model: PLANNER_MODEL,
      system_instruction: synthSystem,
      input: synthInput,
      generation_config: { thinking_level: 'high' },
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (signal.aborted) break;
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        emit({ t: 'tx', x: event.delta.text });
      }
    }

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: PLANNER_MODEL,
      latencyMs: Date.now() - synthCallStart,
      ok: true,
      statusCode: 200,
      note: 'agent-synthesize',
    });

    if (synthStep) {
      synthStep.status = signal.aborted ? 'skipped' : 'done';
      synthStep.durationMs = Math.max(100, Date.now() - synthStartedAt);
      synthStep.summary =
        lang === 'tr'
          ? `${allSources.length} kaynak ve ${stepRecords.filter((s) => s.tool !== 'synthesize' && s.status === 'done').length} doğrulanmış adım birleştirildi.`
          : `Synthesized ${stepRecords.filter((s) => s.tool !== 'synthesize' && s.status === 'done').length} verified steps and ${allSources.length} sources.`;
      emit({ t: 'agent_step_done', step: { ...synthStep } });
    }

    const finalRun: AgentRunSummary = {
      objective: plan.objective,
      status: signal.aborted ? 'stopped' : 'completed',
      autoMode,
      totalDurationMs: Math.max(500, Date.now() - missionStartedAt),
      steps: stepRecords.map((s) => ({
        ...s,
        summary: s.summary?.slice(0, 1200),
        code: s.code?.slice(0, 3200),
        stdout: s.stdout?.slice(0, 1800),
      })),
    };

    emit({ t: 'agent_complete', run: finalRun });
  } catch (err) {
    if (signal.aborted) return;
    const msg =
      err instanceof Error
        ? err.message
        : lang === 'tr'
          ? 'Nihai yanıt sentezlenemedi.'
          : 'Failed to synthesize final deliverable.';
    if (synthStep) {
      synthStep.status = 'failed';
      synthStep.durationMs = Math.max(100, Date.now() - synthStartedAt);
      synthStep.errorNote = msg.slice(0, 220);
      emit({ t: 'agent_step_done', step: { ...synthStep } });
    }
    emit({ t: 'err', msg });
  }
}
