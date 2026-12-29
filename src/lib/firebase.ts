import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
  sendPasswordResetEmail,
  sendEmailVerification,
  verifyPasswordResetCode,
  confirmPasswordReset,
  applyActionCode,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  Firestore,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  collection,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
  query,
  orderBy,
  where,
  limit,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { CustomMedal, MedalId, sanitizeCustomMedalsList, sanitizeMedalsList } from './medals';

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

const firestoreDatabaseId = (firebaseConfig as { firestoreDatabaseId?: string })
  .firestoreDatabaseId;

function createFirestoreInstance(): Firestore {
  const tryInit = (withPersistentCache: boolean): Firestore => {
    const settings = {
      experimentalAutoDetectLongPolling: true,
      ...(withPersistentCache
        ? {
            localCache: persistentLocalCache({
              tabManager: persistentMultipleTabManager(),
            }),
          }
        : {}),
    };
    return firestoreDatabaseId
      ? initializeFirestore(app, settings, firestoreDatabaseId)
      : initializeFirestore(app, settings);
  };

  try {
    return tryInit(true);
  } catch {
    try {
      return tryInit(false);
    } catch {
      // Already initialized (e.g., module hot reload) — reuse existing instance
      return firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
    }
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

// Authentication Providers
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');

// Standard Error Handling Protocol from Firebase Integration Skill
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function isTransientOfflineError(error: unknown): boolean {
  const code = String((error as any)?.code || '').toLowerCase();
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('network-request-failed') ||
    msg.includes('could not reach cloud firestore backend')
  );
}

// Connection health check on boot (tolerates brief initial transport negotiation / offline browsers)
export async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isTransientOfflineError(error)) {
      // Retry once after long-polling negotiation settles
      await new Promise((r) => setTimeout(r, 1800));
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch {
        console.warn('Firestore connection check skipped while offline or negotiating transport.');
      }
    }
  }
}
void testConnection();

// Types for Chat & Messages
export interface GeneratedImageData {
  url?: string;
  dataUrl?: string;
  svg?: string;
  title: string;
  prompt: string;
  enhancedPrompt?: string;
  aspectRatio: '1:1' | '16:9' | '4:3' | '9:16';
}

export interface AttachedImage {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface BotDiscussionTurn {
  id: string;
  bot: 'nova' | 'kael' | 'vex';
  text: string;
}

export interface BotActionReceipt {
  id: string;
  kind: 'search' | 'terminal' | 'code' | 'note';
  label: string;
  detail?: string;
}

export type DeepResearchStage = 'planning' | 'searching' | 'reading' | 'writing';

export interface DeepResearchSummary {
  objective: string;
  angles: string[];
  queries: string[];
  followUpQueries?: string[];
  pagesRead: number;
  sourceCount: number;
}

export interface ChatIntelligenceReceipt {
  python?: {
    code: string;
    output: string;
  };
  googleGrounded?: boolean;
  googleSourceCount?: number;
  urlsRead?: number;
  projectRagDocs?: number;
  projectRagPassages?: number;
  compressedTurns?: number;
}

export type AgentToolKind = 'research' | 'read_url' | 'code' | 'workspace_rag' | 'synthesize';

export type AgentStepStatus = 'pending' | 'running' | 'retrying' | 'done' | 'failed' | 'skipped';

export interface AgentStepRecord {
  id: string;
  title: string;
  tool: AgentToolKind;
  rationale?: string;
  inputHint?: string;
  status: AgentStepStatus;
  attempt: number;
  durationMs?: number;
  summary?: string;
  queries?: string[];
  sources?: { url: string; title: string }[];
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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thoughts?: string;
  searches?: string[];
  sources?: { url: string; title: string }[];
  intel?: ChatIntelligenceReceipt;
  botDiscussion?: BotDiscussionTurn[];
  botActions?: BotActionReceipt[];
  deepResearch?: DeepResearchSummary;
  agentRun?: AgentRunSummary;
  dur?: number;
  stopped?: boolean;
  modelId?: string;
  images?: AttachedImage[];
  generatedImage?: GeneratedImageData;
  createdAt?: number;
}

export type FolderColor = 'stone' | 'clay' | 'amber' | 'emerald' | 'sky' | 'indigo' | 'rose';

export interface ProjectDoc {
  id: string;
  name: string;
  content: string;
  updatedAt: number;
}

export interface ChatFolder {
  id: string;
  userId: string;
  name: string;
  color: FolderColor;
  instructions?: string;
  docs?: ProjectDoc[];
  createdAt?: any;
  updatedAt?: any;
}

export type PromptCategory =
  | 'writing'
  | 'coding'
  | 'analysis'
  | 'research'
  | 'productivity'
  | 'custom';

export interface SavedPrompt {
  id: string;
  userId: string;
  title: string;
  content: string;
  category: PromptCategory;
  tags: string[];
  favorite: boolean;
  usageCount: number;
  createdAt?: any;
  updatedAt?: any;
}

export type UserMemoryCategory = 'profile' | 'preference' | 'work' | 'style' | 'goal';

export interface UserMemory {
  id: string;
  userId: string;
  text: string;
  category: UserMemoryCategory;
  pinned: boolean;
  enabled: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export type PersonaTone =
  | 'balanced'
  | 'concise'
  | 'warm'
  | 'analytical'
  | 'creative'
  | 'direct';

export type PersonaIcon =
  | 'sparkles'
  | 'code'
  | 'pen'
  | 'compass'
  | 'graduation'
  | 'briefcase'
  | 'flame'
  | 'brain';

export interface CustomPersona {
  id: string;
  userId: string;
  name: string;
  tagline: string;
  instructions: string;
  tone: PersonaTone;
  icon: PersonaIcon;
  createdAt?: any;
  updatedAt?: any;
}

export function sanitizeChatTags(tags?: string[], maxCount = 8): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    if (typeof raw !== 'string') continue;
    const cleaned = raw
      .trim()
      .replace(/^#+/, '')
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^\p{L}\p{N}_-]/gu, '')
      .slice(0, 24);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
    if (out.length >= maxCount) break;
  }
  return out;
}

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  mode: 'chat' | 'sum' | 'write';
  depth: 'fast' | 'mid' | 'deep' | 'vision';
  pin?: boolean;
  folderId?: string;
  tags?: string[];
  messages: ChatMessage[];
  createdAt?: any;
  updatedAt?: any;
}

export interface CustomSlashCommand {
  id: string;
  userId: string;
  name: string;
  description: string;
  prompt: string;
  createdAt?: any;
  updatedAt?: any;
}

export type ScheduledTaskFrequency = 'once' | 'hourly' | 'daily' | 'weekdays' | 'weekly';
export type ScheduledTaskStatus = 'active' | 'paused' | 'completed';

export interface ScheduledTask {
  id: string;
  userId: string;
  title: string;
  prompt: string;
  scheduleType: ScheduledTaskFrequency;
  model: string;
  depth: 'fast' | 'mid' | 'deep' | 'vision';
  status: ScheduledTaskStatus;
  nextRunAt: number;
  lastRunAt?: number | null;
  lastChatId?: string;
  runCount: number;
  createdAt?: any;
  updatedAt?: any;
}

export function computeNextScheduledRunMs(
  scheduleType: ScheduledTaskFrequency,
  fromMs = Date.now()
): number {
  const base = new Date(fromMs);
  if (scheduleType === 'hourly') {
    return fromMs + 60 * 60 * 1000;
  }
  if (scheduleType === 'daily') {
    base.setDate(base.getDate() + 1);
    return base.getTime();
  }
  if (scheduleType === 'weekdays') {
    do {
      base.setDate(base.getDate() + 1);
    } while (base.getDay() === 0 || base.getDay() === 6);
    return base.getTime();
  }
  if (scheduleType === 'weekly') {
    base.setDate(base.getDate() + 7);
    return base.getTime();
  }
  return fromMs;
}

// Tracks chats confirmed to exist in Firestore and serializes per-chat writes so
// rapid create -> stream finish -> auto-rename calls never race or overwrite each other.
const persistedChatKeys = new Set<string>();
const chatMutationQueues = new Map<string, Promise<void>>();

function chatQueueKey(userId: string, chatId: string): string {
  return `${userId}::${chatId}`;
}

function enqueueChatMutation(key: string, task: () => Promise<void>): Promise<void> {
  const prev = chatMutationQueues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  const tracked = next.finally(() => {
    if (chatMutationQueues.get(key) === tracked) {
      chatMutationQueues.delete(key);
    }
  });
  chatMutationQueues.set(key, tracked);
  return next;
}

function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return str.length * 2;
}

// Firestore Real-time Chat Operations
export function subscribeToUserChats(
  userId: string,
  onUpdate: (chats: ChatSession[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${userId}/chats`;
  try {
    const q = query(collection(db, 'users', userId, 'chats'), orderBy('updatedAt', 'desc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: ChatSession[] = [];
        snapshot.forEach((docSnap) => {
          persistedChatKeys.add(chatQueueKey(userId, docSnap.id));
          list.push({ id: docSnap.id, ...(docSnap.data() as any) });
        });
        onUpdate(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function prepareMessagesForLimit(rawMessages: ChatMessage[], maxBytes: number): ChatMessage[] {
  const sliced = (rawMessages || []).slice(-1000).map((m) => stripUndefinedDeep(m));

  let byteSize = 0;
  try {
    byteSize = utf8ByteLength(JSON.stringify(sliced));
  } catch {
    return sliced;
  }
  if (byteSize <= maxBytes) return sliced;

  // Progressively trim oldest bulky inline image blobs so storage limits are never breached
  const cloned = sliced.map((m) => ({
    ...m,
    ...(m.images ? { images: m.images.map((img) => ({ ...img })) } : {}),
    ...(m.generatedImage ? { generatedImage: { ...m.generatedImage } } : {}),
  }));

  for (let i = 0; i < cloned.length && byteSize > maxBytes; i++) {
    const msg = cloned[i];
    if (msg.generatedImage?.dataUrl && msg.generatedImage?.url) {
      delete msg.generatedImage.dataUrl;
      byteSize = utf8ByteLength(JSON.stringify(cloned));
    }
    if (byteSize > maxBytes && msg.images && msg.images.length > 0 && i < cloned.length - 1) {
      delete msg.images;
      byteSize = utf8ByteLength(JSON.stringify(cloned));
    }
  }

  // Secondary trim: drop oldest inline generatedImage dataUrls while keeping newest intact
  for (let i = 0; i < cloned.length - 1 && byteSize > maxBytes; i++) {
    const msg = cloned[i];
    if (msg.generatedImage?.dataUrl) {
      delete msg.generatedImage.dataUrl;
      byteSize = utf8ByteLength(JSON.stringify(cloned));
    }
  }

  // Final guard: if even the newest message's inline dataUrl exceeds the limit, drop it
  if (byteSize > maxBytes && cloned.length > 0) {
    const last = cloned[cloned.length - 1];
    if (last.generatedImage?.dataUrl) {
      delete last.generatedImage.dataUrl;
      byteSize = utf8ByteLength(JSON.stringify(cloned));
    }
    if (byteSize > maxBytes && last.images) {
      delete last.images;
    }
  }

  return cloned;
}

function prepareMessagesForFirestore(rawMessages: ChatMessage[]): ChatMessage[] {
  return prepareMessagesForLimit(rawMessages, 650_000);
}

/**
 * Safely writes a chat list to localStorage without ever failing on QuotaExceededError
 * caused by large inline image data URLs.
 */
export function saveChatsToLocalCache(storageKey: string, chats: ChatSession[]) {
  if (typeof window === 'undefined') return;
  const serializedChats = (chats || []).slice(0, 60).map((c) => ({
    id: c.id,
    userId: c.userId,
    title: c.title,
    mode: c.mode || 'chat',
    depth: c.depth || 'mid',
    pin: !!c.pin,
    folderId: typeof c.folderId === 'string' ? c.folderId : '',
    tags: sanitizeChatTags(c.tags, 8),
    messages: prepareMessagesForLimit(c.messages || [], 250_000),
    updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : Date.now(),
  }));

  try {
    localStorage.setItem(storageKey, JSON.stringify(serializedChats));
    return;
  } catch {
    // Strip heavy inline dataUrls and retry so text conversations are ALWAYS preserved
  }

  try {
    const compact = serializedChats.map((c) => ({
      ...c,
      messages: c.messages.map((m) => {
        const next: ChatMessage = { ...m };
        if (next.images) delete next.images;
        if (next.generatedImage?.dataUrl) {
          next.generatedImage = { ...next.generatedImage };
          delete next.generatedImage.dataUrl;
        }
        return next;
      }),
    }));
    localStorage.setItem(storageKey, JSON.stringify(compact));
  } catch {
    // Ignore if storage is disabled entirely
  }
}

export function loadChatsFromLocalCache(storageKey: string): ChatSession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveChatSession(userId: string, chat: ChatSession, isNew = false) {
  const safeChatId = String(chat.id || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  if (!safeChatId) {
    throw new Error('Invalid chat id.');
  }

  const key = chatQueueKey(userId, safeChatId);
  const path = `users/${userId}/chats/${safeChatId}`;

  return enqueueChatMutation(key, async () => {
    try {
      const docRef = doc(db, 'users', userId, 'chats', safeChatId);
      const safeMessages = prepareMessagesForFirestore(chat.messages || []);
      const safeMode: 'chat' | 'sum' | 'write' =
        chat.mode === 'sum' || chat.mode === 'write' ? chat.mode : 'chat';
      const safeDepth: 'fast' | 'mid' | 'deep' | 'vision' =
        chat.depth === 'fast' || chat.depth === 'deep' || chat.depth === 'vision'
          ? chat.depth
          : 'mid';
      const safeFolderId =
        chat.folderId && /^[a-zA-Z0-9_-]{1,128}$/.test(chat.folderId) ? chat.folderId : '';
      const baseFields = {
        title: (chat.title || 'Yeni sohbet').slice(0, 200),
        mode: safeMode,
        depth: safeDepth,
        pin: !!chat.pin,
        folderId: safeFolderId,
        tags: sanitizeChatTags(chat.tags, 8),
        messages: safeMessages,
        updatedAt: serverTimestamp(),
      };

      const shouldCreate = isNew && !persistedChatKeys.has(key);

      if (shouldCreate) {
        try {
          await setDoc(docRef, {
            id: safeChatId,
            userId,
            ...baseFields,
            createdAt: serverTimestamp(),
          });
          persistedChatKeys.add(key);
          return;
        } catch (createErr: any) {
          // If the doc already existed (e.g. another tab or earlier retry created it), fall back to updateDoc
          if (createErr?.code === 'permission-denied') {
            await updateDoc(docRef, baseFields);
            persistedChatKeys.add(key);
            return;
          }
          throw createErr;
        }
      }

      try {
        await updateDoc(docRef, baseFields);
        persistedChatKeys.add(key);
      } catch (updateErr: any) {
        if (updateErr?.code === 'not-found' || updateErr?.code === 'permission-denied') {
          const snap = await getDoc(docRef).catch(() => null);
          if (!snap || !snap.exists()) {
            await setDoc(docRef, {
              id: safeChatId,
              userId,
              ...baseFields,
              createdAt: serverTimestamp(),
            });
            persistedChatKeys.add(key);
            return;
          }
        }
        throw updateErr;
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  });
}

export async function deleteChatSession(userId: string, chatId: string) {
  const key = chatQueueKey(userId, chatId);
  const path = `users/${userId}/chats/${chatId}`;
  return enqueueChatMutation(key, async () => {
    try {
      const docRef = doc(db, 'users', userId, 'chats', chatId);
      await deleteDoc(docRef);
      persistedChatKeys.delete(key);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  });
}

// Firestore Real-time Custom Slash Command Operations
export function subscribeToUserCommands(
  userId: string,
  onUpdate: (commands: CustomSlashCommand[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${userId}/commands`;
  try {
    const q = query(
      collection(db, 'users', userId, 'commands'),
      where('userId', '==', userId)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const list: CustomSlashCommand[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...(docSnap.data() as any) });
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        onUpdate(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

export async function saveUserCommand(
  userId: string,
  cmd: { id: string; name: string; description: string; prompt: string },
  isNew = false
) {
  const safeId = cmd.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `cmd-${Date.now()}`;
  const safeName = cmd.name
    .trim()
    .replace(/^\/+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/^[^a-z0-9]+/, '')
    .slice(0, 32);
  const safeDescription = (cmd.description || '').trim().slice(0, 140);
  const safePrompt = (cmd.prompt || '').trim().slice(0, 2000);

  if (!safeName || !safePrompt) {
    throw new Error('Command name and instruction are required.');
  }

  const path = `users/${userId}/commands/${safeId}`;
  try {
    const docRef = doc(db, 'users', userId, 'commands', safeId);
    const mutableFields = {
      name: safeName,
      description: safeDescription,
      prompt: safePrompt,
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      await setDoc(docRef, {
        id: safeId,
        userId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
      return;
    }

    try {
      await updateDoc(docRef, mutableFields);
    } catch (updateErr: any) {
      if (updateErr?.code === 'not-found' || updateErr?.code === 'permission-denied') {
        const snap = await getDoc(docRef).catch(() => null);
        if (!snap || !snap.exists()) {
          await setDoc(docRef, {
            id: safeId,
            userId,
            ...mutableFields,
            createdAt: serverTimestamp(),
          });
          return;
        }
      }
      throw updateErr;
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteUserCommand(userId: string, commandId: string) {
  const path = `users/${userId}/commands/${commandId}`;
  try {
    const docRef = doc(db, 'users', userId, 'commands', commandId);
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const pendingProfileSyncs = new Map<string, Promise<void>>();
const lastSyncedProfileFingerprints = new Map<string, string>();

export async function syncUserProfile(user: User) {
  const path = `users/${user.uid}`;
  const displayName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Kullanıcı'
  ).slice(0, 100);
  const email = (user.email || '').slice(0, 256);
  const photoURL = (user.photoURL || '').slice(0, 1000);
  const emailVerified = !!user.emailVerified;

  const fingerprint = `${user.uid}|${displayName}|${email}|${photoURL}|${emailVerified ? 1 : 0}`;
  if (lastSyncedProfileFingerprints.get(user.uid) === fingerprint) {
    return;
  }

  const inFlight = pendingProfileSyncs.get(user.uid);
  if (inFlight) {
    return inFlight;
  }

  const run = (async () => {
    try {
      const userRef = doc(db, 'users', user.uid);
      const mutableFields = {
        email,
        displayName,
        photoURL,
        emailVerified,
        updatedAt: serverTimestamp(),
      };

      // Check existence first: calling updateDoc on a non-existent doc triggers
      // PERMISSION_DENIED (not 'not-found') under strict Firestore security rules.
      const existingSnap = await getDoc(userRef);
      const existingData = existingSnap.exists() ? existingSnap.data() : null;

      if (!existingSnap.exists() || !existingData?.createdAt || existingData?.id !== user.uid) {
        try {
          await setDoc(userRef, {
            id: user.uid,
            ...mutableFields,
            createdAt: serverTimestamp(),
          });
        } catch (setErr: any) {
          // If another tab created the profile concurrently, fall back to updateDoc
          if (setErr?.code === 'permission-denied') {
            await updateDoc(userRef, mutableFields);
          } else {
            throw setErr;
          }
        }
      } else {
        await updateDoc(userRef, mutableFields);
      }

      lastSyncedProfileFingerprints.set(user.uid, fingerprint);
    } catch (error) {
      if (isTransientOfflineError(error)) {
        console.warn('Skipped user profile sync while Firestore is offline.');
        return;
      }
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      pendingProfileSyncs.delete(user.uid);
    }
  })();

  pendingProfileSyncs.set(user.uid, run);
  return run;
}

export async function deleteUserProfileAndCommands(userId: string) {
  const subcollections = ['commands', 'folders', 'prompts', 'memories', 'personas', 'scheduledTasks'];
  for (const sub of subcollections) {
    try {
      const subQuery = query(
        collection(db, 'users', userId, sub),
        where('userId', '==', userId)
      );
      const subSnap = await getDocs(subQuery);
      await Promise.all(
        subSnap.docs.map((d) => deleteDoc(doc(db, 'users', userId, sub, d.id)).catch(() => {}))
      );
    } catch {
      // Best-effort cleanup
    }
  }
  try {
    await deleteDoc(doc(db, 'users', userId));
  } catch {
    // Best-effort cleanup
  }
}

export const PRIMARY_ADMIN_EMAIL = 'hasanbasritatar10@gmail.com';

export interface UserAccountRecord {
  id: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  phoneNumber?: string;
  emailVerified?: boolean;
  medals: MedalId[];
  customMedals: CustomMedal[];
  terminated: boolean;
  terminatedReason?: string;
  terminatedAt?: any;
  bannedUntil?: any;
  banReason?: string;
  bannedAt?: any;
  adminNote?: string;
  activeChatId?: string;
  activeChatTitle?: string;
  lastActiveAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface PlatformConfig {
  endOfEraEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcementEnabled: boolean;
  announcementText: string;
  allowGuestAccess: boolean;
  imageGenEnabled: boolean;
  imageCooldownSeconds: number;
  defaultDepth: 'fast' | 'mid' | 'deep';
  maxMessageChars: number;
  updatedBy?: string;
  updatedAt?: any;
}

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  endOfEraEnabled: false,
  maintenanceMode: false,
  maintenanceMessage: '',
  announcementEnabled: false,
  announcementText: '',
  allowGuestAccess: true,
  imageGenEnabled: true,
  imageCooldownSeconds: 30,
  defaultDepth: 'mid',
  maxMessageChars: 16000,
};

export interface AdminRecord {
  uid: string;
  email: string;
  updatedAt?: any;
}

function normalizeUserAccountRecord(id: string, raw: Record<string, any>): UserAccountRecord {
  return {
    id,
    email: typeof raw.email === 'string' ? raw.email : '',
    displayName: typeof raw.displayName === 'string' ? raw.displayName : undefined,
    photoURL: typeof raw.photoURL === 'string' ? raw.photoURL : undefined,
    phoneNumber: typeof raw.phoneNumber === 'string' ? raw.phoneNumber : undefined,
    emailVerified: !!raw.emailVerified,
    medals: sanitizeMedalsList(raw.medals),
    customMedals: sanitizeCustomMedalsList(raw.customMedals),
    terminated: !!raw.terminated,
    terminatedReason: typeof raw.terminatedReason === 'string' ? raw.terminatedReason : '',
    terminatedAt: raw.terminatedAt ?? null,
    bannedUntil: raw.bannedUntil ?? null,
    banReason: typeof raw.banReason === 'string' ? raw.banReason : '',
    bannedAt: raw.bannedAt ?? null,
    adminNote: typeof raw.adminNote === 'string' ? raw.adminNote : '',
    activeChatId: typeof raw.activeChatId === 'string' ? raw.activeChatId : '',
    activeChatTitle: typeof raw.activeChatTitle === 'string' ? raw.activeChatTitle : '',
    lastActiveAt: raw.lastActiveAt ?? null,
    createdAt: raw.createdAt ?? null,
    updatedAt: raw.updatedAt ?? null,
  };
}

function normalizePlatformConfig(raw: Record<string, any> | undefined): PlatformConfig {
  if (!raw) return { ...DEFAULT_PLATFORM_CONFIG };
  const depth = raw.defaultDepth === 'fast' || raw.defaultDepth === 'deep' ? raw.defaultDepth : 'mid';
  const cooldown = Number(raw.imageCooldownSeconds);
  const maxChars = Number(raw.maxMessageChars);
  return {
    endOfEraEnabled: !!raw.endOfEraEnabled,
    maintenanceMode: !!raw.maintenanceMode,
    maintenanceMessage: typeof raw.maintenanceMessage === 'string' ? raw.maintenanceMessage.slice(0, 300) : '',
    announcementEnabled: !!raw.announcementEnabled,
    announcementText: typeof raw.announcementText === 'string' ? raw.announcementText.slice(0, 300) : '',
    allowGuestAccess: raw.allowGuestAccess !== false,
    imageGenEnabled: raw.imageGenEnabled !== false,
    imageCooldownSeconds: Number.isFinite(cooldown) ? Math.min(300, Math.max(10, Math.round(cooldown))) : 30,
    defaultDepth: depth,
    maxMessageChars: Number.isFinite(maxChars) ? Math.min(32000, Math.max(500, Math.round(maxChars))) : 16000,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
    updatedAt: raw.updatedAt ?? null,
  };
}

export async function checkIsCurrentUserAdmin(
  user: User | null
): Promise<{ isAdmin: boolean; isPrimaryAdmin: boolean }> {
  if (!user) return { isAdmin: false, isPrimaryAdmin: false };
  if (user.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL && user.emailVerified) {
    return { isAdmin: true, isPrimaryAdmin: true };
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return { isAdmin: snap.exists(), isPrimaryAdmin: false };
  } catch {
    return { isAdmin: false, isPrimaryAdmin: false };
  }
}

export function subscribeToOwnUserProfile(
  userId: string,
  onUpdate: (profile: UserAccountRecord | null) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${userId}`;
  try {
    return onSnapshot(
      doc(db, 'users', userId),
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        onUpdate(normalizeUserAccountRecord(snap.id, snap.data() as Record<string, any>));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return () => {};
  }
}

export function subscribeToPlatformConfig(
  onUpdate: (config: PlatformConfig) => void,
  onError?: (err: Error) => void
) {
  const path = 'platform/config';
  try {
    return onSnapshot(
      doc(db, 'platform', 'config'),
      (snap) => {
        onUpdate(normalizePlatformConfig(snap.exists() ? (snap.data() as Record<string, any>) : undefined));
      },
      (error) => {
        onUpdate({ ...DEFAULT_PLATFORM_CONFIG });
        if (onError && error instanceof Error) onError(error);
      }
    );
  } catch {
    onUpdate({ ...DEFAULT_PLATFORM_CONFIG });
    return () => {};
  }
}

export async function savePlatformConfig(config: PlatformConfig, updatedBy: string) {
  const path = 'platform/config';
  try {
    const safeDepth: 'fast' | 'mid' | 'deep' =
      config.defaultDepth === 'fast' || config.defaultDepth === 'deep' ? config.defaultDepth : 'mid';
    const payload = {
      endOfEraEnabled: !!config.endOfEraEnabled,
      maintenanceMode: !!config.maintenanceMode,
      maintenanceMessage: (config.maintenanceMessage || '').trim().slice(0, 300),
      announcementEnabled: !!config.announcementEnabled,
      announcementText: (config.announcementText || '').trim().slice(0, 300),
      allowGuestAccess: !!config.allowGuestAccess,
      imageGenEnabled: !!config.imageGenEnabled,
      imageCooldownSeconds: Math.min(300, Math.max(10, Math.round(Number(config.imageCooldownSeconds) || 30))),
      defaultDepth: safeDepth,
      maxMessageChars: Math.min(32000, Math.max(500, Math.round(Number(config.maxMessageChars) || 16000))),
      updatedBy: (updatedBy || '').slice(0, 256),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'platform', 'config'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type ModelMemoryCategory = 'identity' | 'knowledge' | 'behavior' | 'rule';

export interface ModelMemoryItem {
  id: string;
  text: string;
  category: ModelMemoryCategory;
  createdAt: number;
  createdBy: string;
}

export const MAX_MODEL_MEMORIES = 50;

const VALID_MODEL_MEMORY_CATEGORIES = new Set<ModelMemoryCategory>([
  'identity',
  'knowledge',
  'behavior',
  'rule',
]);

export function sanitizeModelMemories(raw: unknown): ModelMemoryItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ModelMemoryItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawId = typeof rec.id === 'string' ? rec.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
    const text = typeof rec.text === 'string' ? rec.text.trim().replace(/\s+/g, ' ').slice(0, 300) : '';
    if (!rawId || !text || seen.has(rawId)) continue;
    seen.add(rawId);
    const category: ModelMemoryCategory =
      typeof rec.category === 'string' && VALID_MODEL_MEMORY_CATEGORIES.has(rec.category as ModelMemoryCategory)
        ? (rec.category as ModelMemoryCategory)
        : 'knowledge';
    const createdAt =
      typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt) && rec.createdAt >= 0
        ? Math.floor(rec.createdAt)
        : Date.now();
    const createdBy =
      typeof rec.createdBy === 'string' ? rec.createdBy.trim().slice(0, 128) : '';
    out.push({
      id: rawId,
      text,
      category,
      createdAt,
      createdBy,
    });
    if (out.length >= MAX_MODEL_MEMORIES) break;
  }
  return out;
}

export function createModelMemoryItem(input: {
  text: string;
  category?: ModelMemoryCategory;
  createdBy?: string;
}): ModelMemoryItem {
  const rand = Math.random().toString(36).slice(2, 8);
  const id = `mem_${Date.now().toString(36)}_${rand}`;
  const category: ModelMemoryCategory =
    input.category && VALID_MODEL_MEMORY_CATEGORIES.has(input.category)
      ? input.category
      : 'knowledge';
  return {
    id,
    text: (input.text || '').trim().replace(/\s+/g, ' ').slice(0, 300),
    category,
    createdAt: Date.now(),
    createdBy: (input.createdBy || '').trim().slice(0, 128),
  };
}

export function subscribeToModelMemories(
  onUpdate: (memories: ModelMemoryItem[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'platform/model_memory';
  try {
    return onSnapshot(
      doc(db, 'platform', 'model_memory'),
      (snap) => {
        if (!snap.exists()) {
          onUpdate([]);
          return;
        }
        const data = snap.data() as Record<string, unknown>;
        onUpdate(sanitizeModelMemories(data?.memories));
      },
      (error) => {
        onUpdate([]);
        if (onError && error instanceof Error) onError(error);
      }
    );
  } catch {
    onUpdate([]);
    return () => {};
  }
}

export async function saveModelMemories(memories: ModelMemoryItem[], updatedBy: string) {
  const path = 'platform/model_memory';
  try {
    const clean = sanitizeModelMemories(memories);
    await setDoc(doc(db, 'platform', 'model_memory'), {
      memories: clean,
      updatedBy: (updatedBy || '').trim().slice(0, 256),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToAllUserAccounts(
  onUpdate: (accounts: UserAccountRecord[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'users';
  try {
    return onSnapshot(
      collection(db, 'users'),
      (snapshot) => {
        const list: UserAccountRecord[] = [];
        snapshot.forEach((docSnap) => {
          list.push(normalizeUserAccountRecord(docSnap.id, docSnap.data() as Record<string, any>));
        });
        list.sort((a, b) => {
          const aMs = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
          const bMs = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
          return bMs - aMs;
        });
        onUpdate(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

export async function updateUserActiveChatPresence(
  userId: string,
  activeChatId: string | null,
  activeChatTitle = ''
) {
  if (!userId) return;
  const rawId = typeof activeChatId === 'string' ? activeChatId.trim() : '';
  const safeId = /^[a-zA-Z0-9_-]{1,128}$/.test(rawId) ? rawId : '';
  const safeTitle = safeId ? (activeChatTitle || '').trim().slice(0, 200) : '';

  try {
    const pendingSync = pendingProfileSyncs.get(userId);
    if (pendingSync) {
      await pendingSync.catch(() => {});
    }
    await updateDoc(doc(db, 'users', userId), {
      activeChatId: safeId,
      activeChatTitle: safeTitle,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical presence heartbeat: never interrupt user chatting when offline or signing out
  }
}

export async function fetchUserChatsAsAdmin(targetUserId: string): Promise<ChatSession[]> {
  const path = `users/${targetUserId}/chats`;
  try {
    const q = query(collection(db, 'users', targetUserId, 'chats'), orderBy('updatedAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export function subscribeToUserChatsAsAdmin(
  targetUserId: string,
  onUpdate: (chats: ChatSession[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${targetUserId}/chats`;
  try {
    const q = query(collection(db, 'users', targetUserId, 'chats'), orderBy('updatedAt', 'desc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: ChatSession[] = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
        onUpdate(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

export function subscribeToSingleUserChatAsAdmin(
  targetUserId: string,
  chatId: string,
  onUpdate: (chat: ChatSession | null) => void,
  onError?: (err: Error) => void
) {
  const safeChatId = typeof chatId === 'string' ? chatId.trim() : '';
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(safeChatId)) {
    onUpdate(null);
    return () => {};
  }
  const path = `users/${targetUserId}/chats/${safeChatId}`;
  try {
    return onSnapshot(
      doc(db, 'users', targetUserId, 'chats', safeChatId),
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        onUpdate({ id: snap.id, ...(snap.data() as any) });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return () => {};
  }
}

export async function deleteUserChatAsAdmin(targetUserId: string, chatId: string) {
  const path = `users/${targetUserId}/chats/${chatId}`;
  try {
    await deleteDoc(doc(db, 'users', targetUserId, 'chats', chatId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateAccountMedals(targetUserId: string, medals: MedalId[]) {
  const path = `users/${targetUserId}`;
  try {
    const safeMedals = sanitizeMedalsList(medals);
    await updateDoc(doc(db, 'users', targetUserId), {
      medals: safeMedals,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAccountCustomMedals(
  targetUserId: string,
  customMedals: CustomMedal[]
) {
  const path = `users/${targetUserId}`;
  try {
    const safeCustomMedals = sanitizeCustomMedalsList(customMedals);
    await updateDoc(doc(db, 'users', targetUserId), {
      customMedals: safeCustomMedals,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setAccountTermination(
  targetUserId: string,
  terminated: boolean,
  reason = '',
  wipeChats = false
) {
  const path = `users/${targetUserId}`;
  try {
    await updateDoc(doc(db, 'users', targetUserId), {
      terminated: !!terminated,
      terminatedReason: terminated ? reason.trim().slice(0, 300) : '',
      terminatedAt: terminated ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });

    if (terminated && wipeChats) {
      const chatsSnap = await getDocs(collection(db, 'users', targetUserId, 'chats'));
      await Promise.all(
        chatsSnap.docs.map((d) => deleteDoc(doc(db, 'users', targetUserId, 'chats', d.id)).catch(() => {}))
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function getAccountBanStatus(
  profile: Pick<UserAccountRecord, 'bannedUntil'> | null | undefined,
  nowMs = Date.now()
): { isBanned: boolean; expiresAtMs: number; remainingMs: number } {
  const ts = profile?.bannedUntil;
  let expiresAtMs = 0;
  if (typeof ts === 'number') expiresAtMs = ts;
  else if (typeof ts?.toMillis === 'function') expiresAtMs = ts.toMillis();
  else if (typeof ts?.seconds === 'number') expiresAtMs = ts.seconds * 1000;

  if (!expiresAtMs || expiresAtMs <= nowMs) {
    return { isBanned: false, expiresAtMs: 0, remainingMs: 0 };
  }
  return {
    isBanned: true,
    expiresAtMs,
    remainingMs: expiresAtMs - nowMs,
  };
}

export async function setAccountTimedBan(
  targetUserId: string,
  durationMinutes: number | null,
  reason = ''
) {
  const path = `users/${targetUserId}`;
  try {
    if (durationMinutes !== null && Number.isFinite(durationMinutes) && durationMinutes > 0) {
      const clampedMinutes = Math.min(365 * 24 * 60, Math.max(1, Math.round(durationMinutes)));
      const expiresAt = Timestamp.fromMillis(Date.now() + clampedMinutes * 60_000);
      await updateDoc(doc(db, 'users', targetUserId), {
        bannedUntil: expiresAt,
        banReason: (reason || '').trim().slice(0, 300),
        bannedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', targetUserId), {
        bannedUntil: null,
        banReason: '',
        bannedAt: null,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAccountAdminNote(targetUserId: string, note: string) {
  const path = `users/${targetUserId}`;
  try {
    await updateDoc(doc(db, 'users', targetUserId), {
      adminNote: (note || '').trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function purgeAccountDataAsAdmin(targetUserId: string) {
  const path = `users/${targetUserId}`;
  try {
    const chatsSnap = await getDocs(collection(db, 'users', targetUserId, 'chats'));
    await Promise.all(
      chatsSnap.docs.map((d) => deleteDoc(doc(db, 'users', targetUserId, 'chats', d.id)).catch(() => {}))
    );
    const cmdsSnap = await getDocs(collection(db, 'users', targetUserId, 'commands'));
    await Promise.all(
      cmdsSnap.docs.map((d) => deleteDoc(doc(db, 'users', targetUserId, 'commands', d.id)).catch(() => {}))
    );
    const schedSnap = await getDocs(collection(db, 'users', targetUserId, 'scheduledTasks'));
    await Promise.all(
      schedSnap.docs.map((d) =>
        deleteDoc(doc(db, 'users', targetUserId, 'scheduledTasks', d.id)).catch(() => {})
      )
    );
    const foldersSnap = await getDocs(collection(db, 'users', targetUserId, 'folders'));
    await Promise.all(
      foldersSnap.docs.map((d) =>
        deleteDoc(doc(db, 'users', targetUserId, 'folders', d.id)).catch(() => {})
      )
    );
    const promptsSnap = await getDocs(collection(db, 'users', targetUserId, 'prompts'));
    await Promise.all(
      promptsSnap.docs.map((d) =>
        deleteDoc(doc(db, 'users', targetUserId, 'prompts', d.id)).catch(() => {})
      )
    );
    await deleteDoc(doc(db, 'users', targetUserId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_SCHED_FREQ = new Set<ScheduledTaskFrequency>([
  'once',
  'hourly',
  'daily',
  'weekdays',
  'weekly',
]);
const VALID_SCHED_DEPTH = new Set<'fast' | 'mid' | 'deep' | 'vision'>([
  'fast',
  'mid',
  'deep',
  'vision',
]);
const VALID_SCHED_STATUS = new Set<ScheduledTaskStatus>(['active', 'paused', 'completed']);

function normalizeScheduledTask(docId: string, raw: Record<string, any>, fallbackUid: string): ScheduledTask {
  const freq = VALID_SCHED_FREQ.has(raw.scheduleType) ? raw.scheduleType : 'daily';
  const depth = VALID_SCHED_DEPTH.has(raw.depth) ? raw.depth : 'mid';
  const status = VALID_SCHED_STATUS.has(raw.status) ? raw.status : 'active';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : docId,
    userId: typeof raw.userId === 'string' && raw.userId ? raw.userId : fallbackUid,
    title: typeof raw.title === 'string' ? raw.title.slice(0, 120) : 'Scheduled chat',
    prompt: typeof raw.prompt === 'string' ? raw.prompt.slice(0, 2000) : '',
    scheduleType: freq,
    model: typeof raw.model === 'string' && raw.model ? raw.model.slice(0, 64) : 'longclaw-auto',
    depth,
    status,
    nextRunAt: typeof raw.nextRunAt === 'number' && Number.isFinite(raw.nextRunAt) ? raw.nextRunAt : Date.now(),
    lastRunAt: typeof raw.lastRunAt === 'number' && Number.isFinite(raw.lastRunAt) ? raw.lastRunAt : null,
    lastChatId: typeof raw.lastChatId === 'string' ? raw.lastChatId : '',
    runCount: typeof raw.runCount === 'number' && Number.isFinite(raw.runCount) ? Math.max(0, Math.floor(raw.runCount)) : 0,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function subscribeToUserScheduledTasks(
  userId: string,
  onUpdate: (tasks: ScheduledTask[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${userId}/scheduledTasks`;
  try {
    const q = query(
      collection(db, 'users', userId, 'scheduledTasks'),
      where('userId', '==', userId)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => normalizeScheduledTask(d.id, d.data() as Record<string, any>, userId))
          .sort((a, b) => a.nextRunAt - b.nextRunAt);
        onUpdate(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

export async function saveScheduledTask(
  userId: string,
  task: Omit<ScheduledTask, 'userId' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const safeId = task.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) throw new Error('Invalid scheduled task ID');
  const path = `users/${userId}/scheduledTasks/${safeId}`;
  const safeFreq: ScheduledTaskFrequency = VALID_SCHED_FREQ.has(task.scheduleType)
    ? task.scheduleType
    : 'daily';
  const safeDepth: 'fast' | 'mid' | 'deep' | 'vision' = VALID_SCHED_DEPTH.has(task.depth)
    ? task.depth
    : 'mid';
  const safeStatus: ScheduledTaskStatus = VALID_SCHED_STATUS.has(task.status)
    ? task.status
    : 'active';
  const safeLastChatId =
    task.lastChatId && /^[a-zA-Z0-9_-]{1,128}$/.test(task.lastChatId) ? task.lastChatId : '';

  try {
    const ref = doc(db, 'users', userId, 'scheduledTasks', safeId);
    const common = {
      title: (task.title || 'Scheduled chat').trim().slice(0, 120) || 'Scheduled chat',
      prompt: (task.prompt || '').trim().slice(0, 2000),
      scheduleType: safeFreq,
      model: (task.model || 'longclaw-auto').trim().slice(0, 64) || 'longclaw-auto',
      depth: safeDepth,
      status: safeStatus,
      nextRunAt: Math.max(0, Math.round(Number(task.nextRunAt) || Date.now())),
      lastRunAt:
        typeof task.lastRunAt === 'number' && Number.isFinite(task.lastRunAt)
          ? Math.max(0, Math.round(task.lastRunAt))
          : null,
      lastChatId: safeLastChatId,
      runCount: Math.min(100000, Math.max(0, Math.floor(Number(task.runCount) || 0))),
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      await setDoc(ref, {
        id: safeId,
        userId,
        ...common,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, common);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteScheduledTask(userId: string, taskId: string): Promise<void> {
  const safeId = taskId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;
  const path = `users/${userId}/scheduledTasks/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'scheduledTasks', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToUserScheduledTasksAsAdmin(
  targetUserId: string,
  onUpdate: (tasks: ScheduledTask[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${targetUserId}/scheduledTasks`;
  try {
    return onSnapshot(
      collection(db, 'users', targetUserId, 'scheduledTasks'),
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => normalizeScheduledTask(d.id, d.data() as Record<string, any>, targetUserId))
          .sort((a, b) => a.nextRunAt - b.nextRunAt);
        onUpdate(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

export async function updateScheduledTaskStatusAsAdmin(
  targetUserId: string,
  taskId: string,
  status: ScheduledTaskStatus,
  nextRunAt?: number
): Promise<void> {
  const safeId = taskId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;
  const path = `users/${targetUserId}/scheduledTasks/${safeId}`;
  try {
    const payload: Record<string, any> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (typeof nextRunAt === 'number' && Number.isFinite(nextRunAt)) {
      payload.nextRunAt = Math.max(0, Math.round(nextRunAt));
    }
    await updateDoc(doc(db, 'users', targetUserId, 'scheduledTasks', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteScheduledTaskAsAdmin(
  targetUserId: string,
  taskId: string
): Promise<void> {
  const safeId = taskId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;
  const path = `users/${targetUserId}/scheduledTasks/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', targetUserId, 'scheduledTasks', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const GUEST_SCHEDULED_TASKS_KEY = 'lc_guest_scheduled_tasks_v1';

export function loadGuestScheduledTasks(): ScheduledTask[] {
  try {
    const raw = localStorage.getItem(GUEST_SCHEDULED_TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.prompt === 'string')
      .map((item) => normalizeScheduledTask(item.id, item, 'guest'))
      .sort((a, b) => a.nextRunAt - b.nextRunAt);
  } catch {
    return [];
  }
}

export function saveGuestScheduledTasks(tasks: ScheduledTask[]): void {
  try {
    localStorage.setItem(GUEST_SCHEDULED_TASKS_KEY, JSON.stringify(tasks.slice(0, 60)));
  } catch {
    // Ignore storage quota errors
  }
}

// ─── Chat Folders & Saved Prompt Library Operations ───

const VALID_FOLDER_COLORS = new Set<FolderColor>([
  'stone',
  'clay',
  'amber',
  'emerald',
  'sky',
  'indigo',
  'rose',
]);

const VALID_PROMPT_CATEGORIES = new Set<PromptCategory>([
  'writing',
  'coding',
  'analysis',
  'research',
  'productivity',
  'custom',
]);

export function sanitizeProjectDocs(raw: unknown): ProjectDoc[] {
  if (!Array.isArray(raw)) return [];
  const out: ProjectDoc[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rawId = typeof (item as any).id === 'string' ? (item as any).id : '';
    const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `pdoc-${Date.now()}-${out.length}`;
    if (seen.has(id)) continue;
    const name = typeof (item as any).name === 'string' ? (item as any).name.trim().slice(0, 80) : '';
    const content =
      typeof (item as any).content === 'string' ? (item as any).content.trim().slice(0, 8000) : '';
    if (!name || !content) continue;
    const updatedAt =
      typeof (item as any).updatedAt === 'number' && Number.isFinite((item as any).updatedAt) && (item as any).updatedAt >= 0
        ? Math.floor((item as any).updatedAt)
        : Date.now();
    seen.add(id);
    out.push({ id, name, content, updatedAt });
    if (out.length >= 8) break;
  }
  return out;
}

function normalizeChatFolder(docId: string, raw: Record<string, any>, fallbackUid: string): ChatFolder {
  const color = VALID_FOLDER_COLORS.has(raw.color) ? (raw.color as FolderColor) : 'stone';
  const instructions =
    typeof raw.instructions === 'string' ? raw.instructions.trim().slice(0, 2000) : '';
  const docs = sanitizeProjectDocs(raw.docs);
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : docId,
    userId: typeof raw.userId === 'string' && raw.userId ? raw.userId : fallbackUid,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 48) : 'Folder',
    color,
    ...(instructions ? { instructions } : {}),
    ...(docs.length > 0 ? { docs } : {}),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function normalizeSavedPrompt(docId: string, raw: Record<string, any>, fallbackUid: string): SavedPrompt {
  const category = VALID_PROMPT_CATEGORIES.has(raw.category)
    ? (raw.category as PromptCategory)
    : 'custom';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : docId,
    userId: typeof raw.userId === 'string' && raw.userId ? raw.userId : fallbackUid,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 80) : 'Untitled prompt',
    content: typeof raw.content === 'string' ? raw.content.slice(0, 4000) : '',
    category,
    tags: sanitizeChatTags(raw.tags, 6),
    favorite: !!raw.favorite,
    usageCount:
      typeof raw.usageCount === 'number' && Number.isFinite(raw.usageCount)
        ? Math.min(100000, Math.max(0, Math.floor(raw.usageCount)))
        : 0,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function subscribeToUserFolders(
  userId: string,
  onUpdate: (folders: ChatFolder[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${userId}/folders`;
  try {
    const q = query(
      collection(db, 'users', userId, 'folders'),
      where('userId', '==', userId),
      limit(50)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => normalizeChatFolder(d.id, d.data() as Record<string, any>, userId))
          .sort((a, b) => a.name.localeCompare(b.name));
        onUpdate(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

export async function saveChatFolder(
  userId: string,
  folder: {
    id: string;
    name: string;
    color: FolderColor;
    instructions?: string;
    docs?: ProjectDoc[];
  },
  isNew: boolean
): Promise<void> {
  const safeId = folder.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `folder-${Date.now()}`;
  const safeName = (folder.name || '').trim().slice(0, 48);
  const safeColor: FolderColor = VALID_FOLDER_COLORS.has(folder.color) ? folder.color : 'stone';
  if (!safeName) throw new Error('Folder name is required.');

  const path = `users/${userId}/folders/${safeId}`;
  try {
    const ref = doc(db, 'users', userId, 'folders', safeId);
    const mutable: Record<string, any> = {
      name: safeName,
      color: safeColor,
      updatedAt: serverTimestamp(),
    };
    if (folder.instructions !== undefined) {
      mutable.instructions = folder.instructions.trim().slice(0, 2000);
    }
    if (folder.docs !== undefined) {
      mutable.docs = sanitizeProjectDocs(folder.docs);
    }
    if (isNew) {
      await setDoc(ref, {
        id: safeId,
        userId,
        ...mutable,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteChatFolder(userId: string, folderId: string): Promise<void> {
  const safeId = folderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;
  const path = `users/${userId}/folders/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'folders', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const GUEST_FOLDERS_KEY = 'lc_guest_folders_v1';

export function loadGuestFolders(): ChatFolder[] {
  try {
    const raw = localStorage.getItem(GUEST_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string')
      .map((item) => normalizeChatFolder(item.id, item, 'guest'))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export function saveGuestFolders(folders: ChatFolder[]): void {
  try {
    localStorage.setItem(GUEST_FOLDERS_KEY, JSON.stringify(folders.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeToUserPrompts(
  userId: string,
  onUpdate: (prompts: SavedPrompt[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${userId}/prompts`;
  try {
    const q = query(
      collection(db, 'users', userId, 'prompts'),
      where('userId', '==', userId),
      limit(100)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) =>
          normalizeSavedPrompt(d.id, d.data() as Record<string, any>, userId)
        );
        list.sort((a, b) => {
          if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
          if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
          return a.title.localeCompare(b.title);
        });
        onUpdate(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

export async function saveUserPrompt(
  userId: string,
  prompt: {
    id: string;
    title: string;
    content: string;
    category: PromptCategory;
    tags?: string[];
    favorite?: boolean;
    usageCount?: number;
  },
  isNew: boolean
): Promise<void> {
  const safeId = prompt.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `prompt-${Date.now()}`;
  const safeTitle = (prompt.title || '').trim().slice(0, 80);
  const safeContent = (prompt.content || '').trim().slice(0, 4000);
  const safeCategory: PromptCategory = VALID_PROMPT_CATEGORIES.has(prompt.category)
    ? prompt.category
    : 'custom';
  if (!safeTitle || !safeContent) {
    throw new Error('Prompt title and content are required.');
  }

  const path = `users/${userId}/prompts/${safeId}`;
  try {
    const ref = doc(db, 'users', userId, 'prompts', safeId);
    const mutable = {
      title: safeTitle,
      content: safeContent,
      category: safeCategory,
      tags: sanitizeChatTags(prompt.tags, 6),
      favorite: !!prompt.favorite,
      usageCount: Math.min(100000, Math.max(0, Math.floor(Number(prompt.usageCount) || 0))),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(ref, {
        id: safeId,
        userId,
        ...mutable,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteUserPrompt(userId: string, promptId: string): Promise<void> {
  const safeId = promptId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;
  const path = `users/${userId}/prompts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'prompts', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const GUEST_PROMPTS_KEY = 'lc_guest_prompts_v1';

export function loadGuestPrompts(): SavedPrompt[] {
  try {
    const raw = localStorage.getItem(GUEST_PROMPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.content === 'string')
      .map((item) => normalizeSavedPrompt(item.id, item, 'guest'))
      .sort((a, b) => {
        if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
        if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
        return a.title.localeCompare(b.title);
      });
  } catch {
    return [];
  }
}

export function saveGuestPrompts(prompts: SavedPrompt[]): void {
  try {
    localStorage.setItem(GUEST_PROMPTS_KEY, JSON.stringify(prompts.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchCoAdmins(): Promise<AdminRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(collection(db, 'admins'));
    return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as any) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function grantCoAdmin(uid: string, email: string) {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeUid) throw new Error('Invalid UID');
  const path = `admins/${safeUid}`;
  try {
    await setDoc(doc(db, 'admins', safeUid), {
      uid: safeUid,
      email: email.slice(0, 256),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeCoAdmin(uid: string) {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeUid) throw new Error('Invalid UID');
  const path = `admins/${safeUid}`;
  try {
    await deleteDoc(doc(db, 'admins', safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const MAX_USER_MEMORIES = 60;
export const MAX_CUSTOM_PERSONAS = 30;

const VALID_USER_MEMORY_CATEGORIES = new Set<UserMemoryCategory>([
  'profile',
  'preference',
  'work',
  'style',
  'goal',
]);

const VALID_PERSONA_TONES = new Set<PersonaTone>([
  'balanced',
  'concise',
  'warm',
  'analytical',
  'creative',
  'direct',
]);

const VALID_PERSONA_ICONS = new Set<PersonaIcon>([
  'sparkles',
  'code',
  'pen',
  'compass',
  'graduation',
  'briefcase',
  'flame',
  'brain',
]);

function normalizeUserMemory(
  docId: string,
  raw: Record<string, any>,
  fallbackUid: string
): UserMemory {
  const category: UserMemoryCategory = VALID_USER_MEMORY_CATEGORIES.has(raw.category)
    ? raw.category
    : 'preference';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : docId,
    userId: typeof raw.userId === 'string' && raw.userId ? raw.userId : fallbackUid,
    text: typeof raw.text === 'string' ? raw.text.trim().slice(0, 300) : '',
    category,
    pinned: !!raw.pinned,
    enabled: raw.enabled !== false,
    createdAt: raw.createdAt ?? null,
    updatedAt: raw.updatedAt ?? null,
  };
}

function normalizeCustomPersona(
  docId: string,
  raw: Record<string, any>,
  fallbackUid: string
): CustomPersona {
  const tone: PersonaTone = VALID_PERSONA_TONES.has(raw.tone) ? raw.tone : 'balanced';
  const icon: PersonaIcon = VALID_PERSONA_ICONS.has(raw.icon) ? raw.icon : 'sparkles';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : docId,
    userId: typeof raw.userId === 'string' && raw.userId ? raw.userId : fallbackUid,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'Custom Persona',
    tagline: typeof raw.tagline === 'string' ? raw.tagline.trim().slice(0, 120) : '',
    instructions: typeof raw.instructions === 'string' ? raw.instructions.trim().slice(0, 2000) : '',
    tone,
    icon,
    createdAt: raw.createdAt ?? null,
    updatedAt: raw.updatedAt ?? null,
  };
}

export function subscribeToUserMemories(
  userId: string,
  onUpdate: (memories: UserMemory[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${userId}/memories`;
  try {
    const q = query(
      collection(db, 'users', userId, 'memories'),
      where('userId', '==', userId),
      limit(MAX_USER_MEMORIES)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => normalizeUserMemory(d.id, d.data() as Record<string, any>, userId))
          .filter((m) => !!m.text)
          .sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            const aMs = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
            const bMs = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
            return bMs - aMs;
          });
        onUpdate(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

export async function saveUserMemory(
  userId: string,
  memory: {
    id: string;
    text: string;
    category: UserMemoryCategory;
    pinned?: boolean;
    enabled?: boolean;
  },
  isNew = false
) {
  const safeId =
    String(memory.id || '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 128) || `umem_${Date.now()}`;
  const text = (memory.text || '').trim().replace(/\s+/g, ' ').slice(0, 300);
  if (!text) {
    throw new Error('Memory text is required.');
  }
  const category: UserMemoryCategory = VALID_USER_MEMORY_CATEGORIES.has(memory.category)
    ? memory.category
    : 'preference';
  const mutableFields = {
    text,
    category,
    pinned: !!memory.pinned,
    enabled: memory.enabled !== false,
    updatedAt: serverTimestamp(),
  };

  const path = `users/${userId}/memories/${safeId}`;
  const docRef = doc(db, 'users', userId, 'memories', safeId);

  try {
    if (isNew) {
      await setDoc(docRef, {
        id: safeId,
        userId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
      return safeId;
    }

    try {
      await updateDoc(docRef, mutableFields);
    } catch (updateErr: any) {
      if (updateErr?.code === 'not-found' || updateErr?.code === 'permission-denied') {
        const snap = await getDoc(docRef).catch(() => null);
        if (!snap || !snap.exists()) {
          await setDoc(docRef, {
            id: safeId,
            userId,
            ...mutableFields,
            createdAt: serverTimestamp(),
          });
          return safeId;
        }
      }
      throw updateErr;
    }
    return safeId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    return safeId;
  }
}

export async function deleteUserMemory(userId: string, memoryId: string) {
  const safeId = String(memoryId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  if (!safeId) return;
  const path = `users/${userId}/memories/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'memories', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToUserPersonas(
  userId: string,
  onUpdate: (personas: CustomPersona[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${userId}/personas`;
  try {
    const q = query(
      collection(db, 'users', userId, 'personas'),
      where('userId', '==', userId),
      limit(MAX_CUSTOM_PERSONAS)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => normalizeCustomPersona(d.id, d.data() as Record<string, any>, userId))
          .filter((p) => !!p.name && !!p.instructions)
          .sort((a, b) => a.name.localeCompare(b.name));
        onUpdate(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return () => {};
  }
}

export async function saveUserPersona(
  userId: string,
  persona: {
    id: string;
    name: string;
    tagline?: string;
    instructions: string;
    tone: PersonaTone;
    icon: PersonaIcon;
  },
  isNew = false
) {
  const safeId =
    String(persona.id || '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 128) || `per_${Date.now()}`;
  const name = (persona.name || '').trim().slice(0, 60);
  const tagline = (persona.tagline || '').trim().slice(0, 120);
  const instructions = (persona.instructions || '').trim().slice(0, 2000);
  if (!name || !instructions) {
    throw new Error('Persona name and instructions are required.');
  }
  const tone: PersonaTone = VALID_PERSONA_TONES.has(persona.tone) ? persona.tone : 'balanced';
  const icon: PersonaIcon = VALID_PERSONA_ICONS.has(persona.icon) ? persona.icon : 'sparkles';

  const mutableFields = {
    name,
    tagline,
    instructions,
    tone,
    icon,
    updatedAt: serverTimestamp(),
  };

  const path = `users/${userId}/personas/${safeId}`;
  const docRef = doc(db, 'users', userId, 'personas', safeId);

  try {
    if (isNew) {
      await setDoc(docRef, {
        id: safeId,
        userId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
      return safeId;
    }

    try {
      await updateDoc(docRef, mutableFields);
    } catch (updateErr: any) {
      if (updateErr?.code === 'not-found' || updateErr?.code === 'permission-denied') {
        const snap = await getDoc(docRef).catch(() => null);
        if (!snap || !snap.exists()) {
          await setDoc(docRef, {
            id: safeId,
            userId,
            ...mutableFields,
            createdAt: serverTimestamp(),
          });
          return safeId;
        }
      }
      throw updateErr;
    }
    return safeId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    return safeId;
  }
}

export async function deleteUserPersona(userId: string, personaId: string) {
  const safeId = String(personaId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  if (!safeId) return;
  const path = `users/${userId}/personas/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'personas', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const GUEST_MEMORIES_KEY = 'lc_guest_memories_v1';
const GUEST_PERSONAS_KEY = 'lc_guest_personas_v1';

export function loadGuestMemories(): UserMemory[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GUEST_MEMORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.text === 'string')
      .map((item) => normalizeUserMemory(item.id, item, 'guest'))
      .filter((m) => !!m.text)
      .slice(0, MAX_USER_MEMORIES);
  } catch {
    return [];
  }
}

export function saveGuestMemories(memories: UserMemory[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(GUEST_MEMORIES_KEY, JSON.stringify(memories.slice(0, MAX_USER_MEMORIES)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGuestPersonas(): CustomPersona[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GUEST_PERSONAS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.instructions === 'string'
      )
      .map((item) => normalizeCustomPersona(item.id, item, 'guest'))
      .filter((p) => !!p.name && !!p.instructions)
      .slice(0, MAX_CUSTOM_PERSONAS);
  } catch {
    return [];
  }
}

export function saveGuestPersonas(personas: CustomPersona[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(GUEST_PERSONAS_KEY, JSON.stringify(personas.slice(0, MAX_CUSTOM_PERSONAS)));
  } catch {
    // Ignore storage quota errors
  }
}

export {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
  sendPasswordResetEmail,
  sendEmailVerification,
  verifyPasswordResetCode,
  confirmPasswordReset,
  applyActionCode,
  onAuthStateChanged,
};
