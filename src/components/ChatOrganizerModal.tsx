import React, { useEffect, useState } from 'react';
import {
  X,
  Folder,
  FolderPlus,
  Hash,
  Plus,
  Check,
  BookOpen,
  ArrowRight,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChatFolder,
  ChatSession,
  FolderColor,
  sanitizeChatTags,
} from '../lib/firebase';
import { Language } from '../lib/i18n';
import { LIQUID_EASE } from '../lib/motion';

export const FOLDER_COLORS: FolderColor[] = [
  'stone',
  'clay',
  'amber',
  'emerald',
  'sky',
  'indigo',
  'rose',
];

export const FOLDER_COLOR_SWATCH: Record<
  FolderColor,
  { dot: string; icon: string; badgeBg: string }
> = {
  stone: {
    dot: 'bg-stone-500',
    icon: 'text-stone-500 dark:text-stone-400',
    badgeBg: 'bg-stone-500/12 text-stone-700 dark:text-stone-300',
  },
  clay: {
    dot: 'bg-zinc-900 dark:bg-zinc-100',
    icon: 'text-zinc-900 dark:text-zinc-100',
    badgeBg: 'bg-zinc-500/12 text-zinc-900 dark:text-zinc-100',
  },
  amber: {
    dot: 'bg-amber-500',
    icon: 'text-amber-600 dark:text-amber-400',
    badgeBg: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  },
  emerald: {
    dot: 'bg-emerald-500',
    icon: 'text-emerald-600 dark:text-emerald-400',
    badgeBg: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  sky: {
    dot: 'bg-sky-500',
    icon: 'text-sky-600 dark:text-sky-400',
    badgeBg: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
  indigo: {
    dot: 'bg-indigo-500',
    icon: 'text-indigo-600 dark:text-indigo-400',
    badgeBg: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
  },
  rose: {
    dot: 'bg-rose-500',
    icon: 'text-rose-600 dark:text-rose-400',
    badgeBg: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  },
};

interface ChatOrganizerModalProps {
  chat: ChatSession | null;
  chatTitle: string;
  folders: ChatFolder[];
  existingTags: string[];
  lang: Language;
  onClose: () => void;
  onUpdateChatMeta: (chatId: string, patch: { folderId?: string; tags?: string[] }) => void;
  onCreateFolder: (name: string, color: FolderColor) => Promise<ChatFolder | null>;
  onOpenProjectWorkspace?: (folder: ChatFolder) => void;
}

export const ChatOrganizerModal: React.FC<ChatOrganizerModalProps> = ({
  chat,
  chatTitle,
  folders,
  existingTags,
  lang,
  onClose,
  onUpdateChatMeta,
  onCreateFolder,
  onOpenProjectWorkspace,
}) => {
  const tr = lang === 'tr';
  const [tagInput, setTagInput] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<FolderColor>('clay');
  const [savingFolder, setSavingFolder] = useState(false);

  useEffect(() => {
    if (!chat) {
      setTagInput('');
      setCreatingFolder(false);
      setNewFolderName('');
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chat, onClose]);

  const currentTags = chat?.tags || [];
  const currentFolderId = chat?.folderId || '';

  const handleAddTagsFromInput = () => {
    if (!chat || !tagInput.trim()) return;
    const rawParts = tagInput.split(/[,\s]+/).filter(Boolean);
    const merged = sanitizeChatTags([...currentTags, ...rawParts], 8);
    onUpdateChatMeta(chat.id, { tags: merged });
    setTagInput('');
  };

  const handleToggleTag = (tag: string) => {
    if (!chat) return;
    const exists = currentTags.includes(tag);
    const next = exists
      ? currentTags.filter((t) => t !== tag)
      : sanitizeChatTags([...currentTags, tag], 8);
    onUpdateChatMeta(chat.id, { tags: next });
  };

  const handleCreateAndAssignFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chat || !newFolderName.trim() || savingFolder) return;
    setSavingFolder(true);
    try {
      const created = await onCreateFolder(newFolderName.trim(), newFolderColor);
      if (created) {
        onUpdateChatMeta(chat.id, { folderId: created.id });
        setNewFolderName('');
        setCreatingFolder(false);
      }
    } finally {
      setSavingFolder(false);
    }
  };

  const suggestedTags = existingTags.filter((t) => !currentTags.includes(t)).slice(0, 10);

  return (
    <AnimatePresence>
      {chat && (
        <motion.div
          key="chat-organizer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: LIQUID_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-[72] bg-black/45 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-4"
        >
          <motion.div
            key="chat-organizer-dialog"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.985 }}
            transition={{ duration: 0.18, ease: LIQUID_EASE }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={tr ? 'Sohbeti Düzenle' : 'Organize Chat'}
            className="surface-3d-elevated w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[var(--bg)] border border-[var(--bd)] overflow-hidden"
          >
            <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center">
              <span className="w-10 h-1 rounded-full bg-[var(--bd)]" aria-hidden="true" />
            </div>
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-[var(--bd)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-[14px] font-semibold text-[var(--tx)] truncate">
                  {tr ? 'Proje ve Etiketler' : 'Project & Tags'}
                </h3>
                <p className="text-[11.5px] text-[var(--mut)] truncate">{chatTitle}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                aria-label={tr ? 'Kapat' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Folder Picker */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-[var(--mut)]">
                    {tr ? 'Klasör' : 'Folder'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingFolder((v) => !v)}
                    className="text-[11.5px] font-medium text-[var(--tx)] hover:opacity-75 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>{tr ? 'Yeni klasör' : 'New folder'}</span>
                  </button>
                </div>

                {creatingFolder && (
                  <form
                    onSubmit={handleCreateAndAssignFolder}
                    className="p-3 rounded-xl bg-[var(--surf)] border border-[var(--bd)] space-y-2.5"
                  >
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      maxLength={48}
                      autoFocus
                      placeholder={tr ? 'Klasör adı...' : 'Folder name...'}
                      className="w-full h-8 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none focus:border-[var(--tx)]/40"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {FOLDER_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setNewFolderColor(c)}
                            className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                              FOLDER_COLOR_SWATCH[c].dot
                            } ${
                              newFolderColor === c
                                ? 'ring-2 ring-offset-2 ring-offset-[var(--surf)] ring-[var(--tx)] scale-110'
                                : 'opacity-75 hover:opacity-100'
                            }`}
                            aria-label={c}
                          />
                        ))}
                      </div>
                      <button
                        type="submit"
                        disabled={!newFolderName.trim() || savingFolder}
                        className="h-7 px-3 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[11.5px] font-medium disabled:opacity-45 cursor-pointer"
                      >
                        {tr ? 'Oluştur' : 'Create'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateChatMeta(chat.id, { folderId: '' })}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-colors cursor-pointer text-left ${
                      !currentFolderId
                        ? 'bg-[var(--card)] border-[var(--tx)]/35 text-[var(--tx)] font-medium'
                        : 'bg-[var(--card)]/50 border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Folder className="w-3.5 h-3.5 opacity-60 shrink-0" />
                      <span className="truncate">{tr ? 'Klasör yok' : 'No folder'}</span>
                    </span>
                    {!currentFolderId && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>

                  {folders.map((f) => {
                    const selected = currentFolderId === f.id;
                    const swatch = FOLDER_COLOR_SWATCH[f.color] || FOLDER_COLOR_SWATCH.stone;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onUpdateChatMeta(chat.id, { folderId: f.id })}
                        className={`min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-colors cursor-pointer text-left ${
                          selected
                            ? 'bg-[var(--card)] border-[var(--tx)]/35 text-[var(--tx)] font-medium'
                            : 'bg-[var(--card)]/50 border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${swatch.dot}`} />
                          <span className="truncate">{f.name}</span>
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {(() => {
                  const activeFolder = folders.find((f) => f.id === currentFolderId);
                  if (!activeFolder || !onOpenProjectWorkspace) return null;
                  const docsCount = activeFolder.docs?.length || 0;
                  const hasRules = Boolean(activeFolder.instructions?.trim());
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProjectWorkspace(activeFolder);
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--surf)] hover:bg-[var(--bd)]/55 border border-[var(--bd)] flex items-center justify-between gap-2 text-xs text-[var(--tx)] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <BookOpen className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
                        <span className="truncate font-medium">
                          {tr ? 'Proje kuralları ve belgeler' : 'Project rules & docs'}
                        </span>
                        {(hasRules || docsCount > 0) && (
                          <span className="text-[11px] text-[var(--mut)] shrink-0 tabular-nums">
                            · {hasRules ? (tr ? 'Kurallar' : 'Rules') : ''}
                            {hasRules && docsCount > 0 ? ', ' : ''}
                            {docsCount > 0 ? `${docsCount} ${tr ? 'belge' : docsCount === 1 ? 'doc' : 'docs'}` : ''}
                          </span>
                        )}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                    </button>
                  );
                })()}
              </div>

              {/* Tags Manager */}
              <div className="space-y-2.5 pt-3 border-t border-[var(--bd)]">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-[var(--mut)]">
                    {tr ? 'Etiketler' : 'Tags'}
                  </span>
                  <span className="text-[11px] text-[var(--mut)] tabular-nums">
                    {currentTags.length}/8
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Hash className="w-3.5 h-3.5 text-[var(--mut)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          handleAddTagsFromInput();
                        }
                      }}
                      disabled={currentTags.length >= 8}
                      placeholder={
                        currentTags.length >= 8
                          ? tr
                            ? 'En fazla 8 etiket'
                            : 'Maximum 8 tags'
                          : tr
                            ? 'Etiket ekle (örn. iş, fikir, kod)...'
                            : 'Add tag (e.g. work, ideas, code)...'
                      }
                      className="w-full h-9 pl-7.5 pr-3 rounded-xl bg-[var(--card)] border border-[var(--bd)] text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none focus:border-[var(--tx)]/40 disabled:opacity-50"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddTagsFromInput}
                    disabled={!tagInput.trim() || currentTags.length >= 8}
                    className="h-9 px-3 rounded-xl bg-[var(--tx)] text-[var(--bg)] text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr ? 'Ekle' : 'Add'}</span>
                  </button>
                </div>

                {currentTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {currentTags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-xs text-[var(--tx)] font-medium"
                      >
                        <span className="text-[var(--mut)]">#</span>
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleTag(tag)}
                          className="p-0.5 rounded hover:bg-[var(--card)] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                          aria-label={tr ? 'Etiketi kaldır' : 'Remove tag'}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {suggestedTags.length > 0 && currentTags.length < 8 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] text-[var(--mut)]">
                      {tr ? 'Mevcut etiketlerden hızlı ekle' : 'Quick-add from your tags'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestedTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleToggleTag(tag)}
                          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-[11.5px] text-[var(--mut)] hover:text-[var(--tx)] hover:border-[var(--tx)]/35 transition-colors cursor-pointer"
                        >
                          <span>+</span>
                          <span>#{tag}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[var(--bd)] bg-[var(--surf)]/40 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] sm:min-h-[32px] px-4 rounded-xl bg-[var(--tx)] text-[var(--bg)] text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                {tr ? 'Tamam' : 'Done'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
