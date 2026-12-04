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
  query,
  orderBy,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { MedalId, sanitizeMedalsList } from './medals';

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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thoughts?: string;
  searches?: string[];
  sources?: { url: string; title: string }[];
  botDiscussion?: BotDiscussionTurn[];
  botActions?: BotActionReceipt[];
  dur?: number;
  stopped?: boolean;
  modelId?: string;
  images?: AttachedImage[];
  generatedImage?: GeneratedImageData;
  createdAt?: number;
}

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  mode: 'chat' | 'sum' | 'write';
  depth: 'fast' | 'mid' | 'deep';
  pin?: boolean;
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
      const safeDepth: 'fast' | 'mid' | 'deep' =
        chat.depth === 'fast' || chat.depth === 'deep' ? chat.depth : 'mid';
      const baseFields = {
        title: (chat.title || 'Yeni sohbet').slice(0, 200),
        mode: safeMode,
        depth: safeDepth,
        pin: !!chat.pin,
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
  try {
    const cmdQuery = query(
      collection(db, 'users', userId, 'commands'),
      where('userId', '==', userId)
    );
    const cmdSnap = await getDocs(cmdQuery);
    await Promise.all(
      cmdSnap.docs.map((d) => deleteDoc(doc(db, 'users', userId, 'commands', d.id)).catch(() => {}))
    );
  } catch {
    // Best-effort cleanup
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
  terminated: boolean;
  terminatedReason?: string;
  terminatedAt?: any;
  adminNote?: string;
  activeChatId?: string;
  activeChatTitle?: string;
  lastActiveAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface PlatformConfig {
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
    terminated: !!raw.terminated,
    terminatedReason: typeof raw.terminatedReason === 'string' ? raw.terminatedReason : '',
    terminatedAt: raw.terminatedAt ?? null,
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
    await deleteDoc(doc(db, 'users', targetUserId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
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
