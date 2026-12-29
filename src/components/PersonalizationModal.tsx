import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Compass,
  Copy,
  Eye,
  Flame,
  GraduationCap,
  Loader2,
  PenLine,
  Pencil,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Language } from '../lib/i18n';
import {
  CustomPersona,
  MAX_CUSTOM_PERSONAS,
  MAX_USER_MEMORIES,
  PersonaIcon,
  PersonaTone,
  UserMemory,
  UserMemoryCategory,
} from '../lib/firebase';
import {
  BUILTIN_PERSONAS,
  DEFAULT_PERSONA_ID,
  MEMORY_SUGGESTIONS,
  getActiveMemoryTexts,
  resolveActivePersona,
} from '../lib/personas';
import { LIQUID_EASE } from '../lib/motion';

export function PersonaIconGlyph({
  icon,
  className = 'w-4 h-4',
}: {
  icon: PersonaIcon;
  className?: string;
}) {
  switch (icon) {
    case 'code':
      return <Code2 className={className} />;
    case 'pen':
      return <PenLine className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'graduation':
      return <GraduationCap className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'brain':
      return <Brain className={className} />;
    case 'sparkles':
    default:
      return <Sparkles className={className} />;
  }
}

const MEMORY_CATEGORIES: Array<{
  id: 'all' | UserMemoryCategory;
  en: string;
  tr: string;
}> = [
  { id: 'all', en: 'All', tr: 'Tümü' },
  { id: 'profile', en: 'Profile', tr: 'Profil' },
  { id: 'preference', en: 'Preferences', tr: 'Tercihler' },
  { id: 'work', en: 'Work', tr: 'İş & Projeler' },
  { id: 'style', en: 'Style', tr: 'Üslup' },
  { id: 'goal', en: 'Goals', tr: 'Hedefler' },
];

const PERSONA_TONES: Array<{ id: PersonaTone; en: string; tr: string }> = [
  { id: 'balanced', en: 'Balanced', tr: 'Dengeli' },
  { id: 'concise', en: 'Concise', tr: 'Özlü' },
  { id: 'direct', en: 'Direct', tr: 'Doğrudan' },
  { id: 'warm', en: 'Warm', tr: 'Sıcak' },
  { id: 'analytical', en: 'Analytical', tr: 'Analitik' },
  { id: 'creative', en: 'Creative', tr: 'Yaratıcı' },
];

const PERSONA_ICONS: PersonaIcon[] = [
  'sparkles',
  'code',
  'pen',
  'compass',
  'graduation',
  'briefcase',
  'flame',
  'brain',
];

function getMemoryCategoryLabel(category: UserMemoryCategory, lang: Language): string {
  const found = MEMORY_CATEGORIES.find((c) => c.id === category);
  if (!found) return lang === 'tr' ? 'Tercihler' : 'Preferences';
  return lang === 'tr' ? found.tr : found.en;
}

export function getToneLabel(tone: PersonaTone, lang: Language): string {
  const found = PERSONA_TONES.find((t) => t.id === tone);
  if (!found) return lang === 'tr' ? 'Dengeli' : 'Balanced';
  return lang === 'tr' ? found.tr : found.en;
}

export interface PersonalizationModalProps {
  isOpen: boolean;
  initialTab?: 'memory' | 'personas';
  initialMemoryDraft?: string | null;
  lang: Language;
  isSignedIn: boolean;
  memories: UserMemory[];
  personalMemoryEnabled: boolean;
  onTogglePersonalMemoryEnabled: (enabled: boolean) => void;
  onSaveMemory: (
    memory: {
      id: string;
      text: string;
      category: UserMemoryCategory;
      pinned: boolean;
      enabled: boolean;
    },
    isNew: boolean
  ) => Promise<void>;
  onDeleteMemory: (memoryId: string) => Promise<void>;
  customPersonas: CustomPersona[];
  activePersonaId: string;
  onSelectPersona: (personaId: string) => void;
  onSavePersona: (
    persona: {
      id: string;
      name: string;
      tagline: string;
      instructions: string;
      tone: PersonaTone;
      icon: PersonaIcon;
    },
    isNew: boolean
  ) => Promise<void>;
  onDeletePersona: (personaId: string) => Promise<void>;
  onClose: () => void;
}

export const PersonalizationModal: React.FC<PersonalizationModalProps> = ({
  isOpen,
  initialTab = 'memory',
  initialMemoryDraft = null,
  lang,
  isSignedIn,
  memories,
  personalMemoryEnabled,
  onTogglePersonalMemoryEnabled,
  onSaveMemory,
  onDeleteMemory,
  customPersonas,
  activePersonaId,
  onSelectPersona,
  onSavePersona,
  onDeletePersona,
  onClose,
}) => {
  const tr = lang === 'tr';
  const [activeTab, setActiveTab] = useState<'memory' | 'personas'>(initialTab);

  // Memory tab state
  const [memoryDraft, setMemoryDraft] = useState('');
  const [memoryCategory, setMemoryCategory] = useState<UserMemoryCategory>('preference');
  const [memoryPinned, setMemoryPinned] = useState(false);
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [memorySearch, setMemorySearch] = useState('');
  const [memoryFilterCat, setMemoryFilterCat] = useState<'all' | UserMemoryCategory>('all');
  const [savingMemory, setSavingMemory] = useState(false);
  const [confirmDeleteMemoryId, setConfirmDeleteMemoryId] = useState<string | null>(null);
  const [memoryError, setMemoryError] = useState<string | null>(null);
  const [showContextPreview, setShowContextPreview] = useState(false);

  // Persona tab state
  const [personaEditorOpen, setPersonaEditorOpen] = useState(false);
  const [editingPersonaId, setEditingPersonaId] = useState<string | null>(null);
  const [personaName, setPersonaName] = useState('');
  const [personaTagline, setPersonaTagline] = useState('');
  const [personaInstructions, setPersonaInstructions] = useState('');
  const [personaTone, setPersonaTone] = useState<PersonaTone>('balanced');
  const [personaIcon, setPersonaIcon] = useState<PersonaIcon>('sparkles');
  const [activateOnSave, setActivateOnSave] = useState(true);
  const [savingPersona, setSavingPersona] = useState(false);
  const [confirmDeletePersonaId, setConfirmDeletePersonaId] = useState<string | null>(null);
  const [personaError, setPersonaError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setPersonaEditorOpen(false);
    setEditingMemoryId(null);
    setConfirmDeleteMemoryId(null);
    setConfirmDeletePersonaId(null);
    setMemoryError(null);
    setPersonaError(null);
    if (initialMemoryDraft && initialMemoryDraft.trim()) {
      setActiveTab('memory');
      setMemoryDraft(initialMemoryDraft.trim().slice(0, 300));
    } else {
      setMemoryDraft('');
    }
  }, [isOpen, initialTab, initialMemoryDraft]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (personaEditorOpen) {
          setPersonaEditorOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, personaEditorOpen, onClose]);

  const activeMemoryCount = useMemo(
    () => memories.filter((m) => m.enabled).length,
    [memories]
  );

  const filteredMemories = useMemo(() => {
    const q = memorySearch.trim().toLowerCase();
    return memories.filter((m) => {
      if (memoryFilterCat !== 'all' && m.category !== memoryFilterCat) return false;
      if (!q) return true;
      return m.text.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
    });
  }, [memories, memoryFilterCat, memorySearch]);

  const activePersona = useMemo(
    () => resolveActivePersona(activePersonaId, customPersonas, lang),
    [activePersonaId, customPersonas, lang]
  );

  const activeMemoryTexts = useMemo(
    () => getActiveMemoryTexts(memories, personalMemoryEnabled),
    [memories, personalMemoryEnabled]
  );

  const handleMemorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemoryError(null);
    const cleaned = memoryDraft.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      setMemoryError(
        tr ? 'Lütfen hatırlanacak bir bilgi yazın.' : 'Please enter something to remember.'
      );
      return;
    }
    if (!editingMemoryId && memories.length >= MAX_USER_MEMORIES) {
      setMemoryError(
        tr
          ? `En fazla ${MAX_USER_MEMORIES} kişisel hafıza kaydı tutabilirsin.`
          : `You can keep up to ${MAX_USER_MEMORIES} personal memories.`
      );
      return;
    }

    const existing = editingMemoryId ? memories.find((m) => m.id === editingMemoryId) : null;
    const isNew = !existing;
    const id = existing
      ? existing.id
      : `umem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    setSavingMemory(true);
    try {
      await onSaveMemory(
        {
          id,
          text: cleaned.slice(0, 300),
          category: memoryCategory,
          pinned: memoryPinned,
          enabled: existing ? existing.enabled : true,
        },
        isNew
      );
      setMemoryDraft('');
      setMemoryPinned(false);
      setEditingMemoryId(null);
    } catch (err: any) {
      setMemoryError(
        err?.message ||
          (tr ? 'Hafıza kaydedilemedi.' : 'Could not save memory.')
      );
    } finally {
      setSavingMemory(false);
    }
  };

  const handleToggleMemoryItem = async (mem: UserMemory) => {
    try {
      await onSaveMemory(
        {
          id: mem.id,
          text: mem.text,
          category: mem.category,
          pinned: mem.pinned,
          enabled: !mem.enabled,
        },
        false
      );
    } catch {
      // Handled upstream
    }
  };

  const handleTogglePinMemory = async (mem: UserMemory) => {
    try {
      await onSaveMemory(
        {
          id: mem.id,
          text: mem.text,
          category: mem.category,
          pinned: !mem.pinned,
          enabled: mem.enabled,
        },
        false
      );
    } catch {
      // Handled upstream
    }
  };

  const handleStartEditMemory = (mem: UserMemory) => {
    setEditingMemoryId(mem.id);
    setMemoryDraft(mem.text);
    setMemoryCategory(mem.category);
    setMemoryPinned(mem.pinned);
    setMemoryError(null);
  };

  const openCreatePersona = (prefill?: {
    name?: string;
    tagline?: string;
    instructions?: string;
    tone?: PersonaTone;
    icon?: PersonaIcon;
  }) => {
    setEditingPersonaId(null);
    setPersonaName(prefill?.name || '');
    setPersonaTagline(prefill?.tagline || '');
    setPersonaInstructions(prefill?.instructions || '');
    setPersonaTone(prefill?.tone || 'balanced');
    setPersonaIcon(prefill?.icon || 'sparkles');
    setActivateOnSave(true);
    setPersonaError(null);
    setPersonaEditorOpen(true);
  };

  const openEditPersona = (persona: CustomPersona) => {
    setEditingPersonaId(persona.id);
    setPersonaName(persona.name);
    setPersonaTagline(persona.tagline || '');
    setPersonaInstructions(persona.instructions);
    setPersonaTone(persona.tone);
    setPersonaIcon(persona.icon);
    setActivateOnSave(activePersonaId === persona.id);
    setPersonaError(null);
    setPersonaEditorOpen(true);
  };

  const handlePersonaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPersonaError(null);
    const cleanName = personaName.trim();
    const cleanInstructions = personaInstructions.trim();
    if (!cleanName) {
      setPersonaError(tr ? 'Kişilik adı gerekli.' : 'Please enter a persona name.');
      return;
    }
    if (!cleanInstructions) {
      setPersonaError(
        tr ? 'Lütfen bu kişilik için talimatları yazın.' : 'Please add instructions for this persona.'
      );
      return;
    }
    if (!editingPersonaId && customPersonas.length >= MAX_CUSTOM_PERSONAS) {
      setPersonaError(
        tr
          ? `En fazla ${MAX_CUSTOM_PERSONAS} özel kişilik oluşturabilirsin.`
          : `You can create up to ${MAX_CUSTOM_PERSONAS} custom personas.`
      );
      return;
    }

    const isNew = !editingPersonaId;
    const id =
      editingPersonaId ||
      `per_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    setSavingPersona(true);
    try {
      await onSavePersona(
        {
          id,
          name: cleanName.slice(0, 60),
          tagline: personaTagline.trim().slice(0, 120),
          instructions: cleanInstructions.slice(0, 2000),
          tone: personaTone,
          icon: personaIcon,
        },
        isNew
      );
      if (activateOnSave) {
        onSelectPersona(id);
      }
      setPersonaEditorOpen(false);
    } catch (err: any) {
      setPersonaError(
        err?.message ||
          (tr ? 'Kişilik kaydedilemedi.' : 'Could not save persona.')
      );
    } finally {
      setSavingPersona(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: LIQUID_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={tr ? 'Kişisel Hafıza ve Kişilikler' : 'Personal Memory & Personas'}
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 6 }}
            transition={{ duration: 0.18, ease: LIQUID_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="surface-3d-elevated w-full max-w-2xl max-h-[88vh] rounded-2xl bg-[var(--card)] border border-[var(--bd)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center text-[var(--editorial-accent)] shrink-0">
                  <Brain className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-editorial text-[19px] leading-tight text-[var(--tx)] truncate">
                    {tr ? 'Hafıza ve Kişilikler' : 'Memory & Personas'}
                  </h2>
                  <p className="text-[12px] text-[var(--mut)] truncate">
                    {tr
                      ? 'Longclaw’ın seni nasıl tanıdığını ve nasıl yanıt verdiğini şekillendir'
                      : 'Shape what Longclaw remembers about you and how it responds'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={tr ? 'Kapat' : 'Close'}
                className="p-2 rounded-xl text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tab Bar */}
            <div className="px-5 pt-3 pb-2.5 border-b border-[var(--bd)] flex items-center justify-between gap-3 shrink-0 bg-[var(--bg)]/45">
              <div className="flex items-center gap-1" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'memory'}
                  onClick={() => {
                    setActiveTab('memory');
                    setPersonaEditorOpen(false);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                    activeTab === 'memory'
                      ? 'bg-[var(--tx)] text-[var(--bg)]'
                      : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                  }`}
                >
                  <Brain className="w-3.5 h-3.5" />
                  <span>{tr ? 'Kişisel Hafıza' : 'Personal Memory'}</span>
                  <span className="text-[11px] opacity-75 tabular-nums">
                    {activeMemoryCount}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'personas'}
                  onClick={() => setActiveTab('personas')}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                    activeTab === 'personas'
                      ? 'bg-[var(--tx)] text-[var(--bg)]'
                      : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{tr ? 'Kişilikler' : 'Personas'}</span>
                  <span className="text-[11px] opacity-75 tabular-nums">
                    {BUILTIN_PERSONAS.length + customPersonas.length}
                  </span>
                </button>
              </div>

              {!isSignedIn && (
                <span className="hidden sm:inline text-[11.5px] text-[var(--mut)]">
                  {tr ? 'Bu cihazda yerel kayıtlı' : 'Saved locally on this device'}
                </span>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {activeTab === 'memory' ? (
                <>
                  {/* Master Toggle Bar */}
                  <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[var(--surf)]/80 border border-[var(--bd)]">
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium text-[var(--tx)]">
                        {tr ? 'Yanıtlarda kişisel hafızayı kullan' : 'Use personal memory in replies'}
                      </div>
                      <p className="text-[12px] text-[var(--mut)] mt-0.5">
                        {personalMemoryEnabled
                          ? tr
                            ? `Aktif · ${activeMemoryCount}/${memories.length} kayıt şu anda yanıtlarına rehberlik ediyor. Sohbette /hatırla ile de ekleyebilirsin.`
                            : `Active · ${activeMemoryCount}/${memories.length} memories currently guide replies. Tip: type /remember in chat anytime.`
                          : tr
                          ? 'Duraklatıldı · Kayıtların saklanır ama yeni yanıtlara eklenmez.'
                          : 'Paused · Your memories are safely stored but won’t be sent until re-enabled.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={personalMemoryEnabled}
                      onClick={() => onTogglePersonalMemoryEnabled(!personalMemoryEnabled)}
                      className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                        personalMemoryEnabled ? 'bg-[var(--editorial-accent)]' : 'bg-[var(--bd)]'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-[var(--on)] shadow-xs transition-transform duration-150 ${
                          personalMemoryEnabled ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Add / Edit Memory Form */}
                  <form onSubmit={handleMemorySubmit} className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[12px] font-medium text-[var(--tx)]">
                        {editingMemoryId
                          ? tr
                            ? 'Hafıza kaydını düzenle'
                            : 'Edit memory'
                          : tr
                          ? 'Longclaw’ın senin hakkında hatırlamasını istediğin bir şey ekle'
                          : 'Add something for Longclaw to remember'}
                      </label>
                      {editingMemoryId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMemoryId(null);
                            setMemoryDraft('');
                            setMemoryPinned(false);
                          }}
                          className="text-[11.5px] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                        >
                          {tr ? 'Düzenlemeyi iptal et' : 'Cancel edit'}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        maxLength={300}
                        value={memoryDraft}
                        onChange={(e) => setMemoryDraft(e.target.value)}
                        placeholder={
                          tr
                            ? 'Örn. TypeScript ve React geliştiriyorum; kısa ve doğrudan cevapları severim.'
                            : 'e.g. I build with TypeScript & React; prefer concise answers with real examples.'
                        }
                        className="flex-1 h-10 px-3 rounded-xl bg-[var(--surf)] border border-[var(--bd)] text-[13px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/35 transition-colors"
                      />
                      <button
                        type="submit"
                        disabled={savingMemory || !memoryDraft.trim()}
                        className="h-10 px-4 rounded-xl bg-[var(--tx)] text-[var(--bg)] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-45 transition-opacity cursor-pointer shrink-0"
                      >
                        {savingMemory ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {editingMemoryId
                            ? tr
                              ? 'Güncelle'
                              : 'Update'
                            : tr
                            ? 'Hatırla'
                            : 'Remember'}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {MEMORY_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => {
                          const selected = memoryCategory === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setMemoryCategory(cat.id as UserMemoryCategory)}
                              className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-[var(--surf)] text-[var(--tx)] border border-[var(--tx)]/25'
                                  : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]/60 border border-transparent'
                              }`}
                            >
                              {tr ? cat.tr : cat.en}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => setMemoryPinned((p) => !p)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                          memoryPinned
                            ? 'text-[var(--editorial-accent)] bg-[var(--editorial-accent-soft)]'
                            : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                        }`}
                      >
                        <Pin className="w-3 h-3" />
                        <span>{tr ? 'Öncelikli sabitle' : 'Pin priority'}</span>
                      </button>
                    </div>

                    {memoryError && (
                      <p className="text-[12px] text-red-600 dark:text-red-400">{memoryError}</p>
                    )}
                  </form>

                  {/* Starter Suggestions when user has few memories */}
                  {memories.length < 3 && (
                    <div className="space-y-2">
                      <div className="text-[11.5px] font-medium text-[var(--mut)]">
                        {tr ? 'Hızlı başlangıç fikirleri' : 'Quick ideas to start'}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {MEMORY_SUGGESTIONS.map((s, idx) => {
                          const label = tr ? s.tr : s.en;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setMemoryDraft(label);
                                setMemoryCategory(s.category);
                              }}
                              className="text-left px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] hover:bg-[var(--surf)] text-[12px] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                            >
                              + {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Search & Filter when user has memories */}
                  {memories.length > 0 && (
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                          {MEMORY_CATEGORIES.map((cat) => {
                            const active = memoryFilterCat === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => setMemoryFilterCat(cat.id)}
                                className={`px-2.5 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[var(--surf)] text-[var(--tx)]'
                                    : 'text-[var(--mut)] hover:text-[var(--tx)]'
                                }`}
                              >
                                {tr ? cat.tr : cat.en}
                              </button>
                            );
                          })}
                        </div>
                        {memories.length > 4 && (
                          <div className="relative w-full sm:w-48 shrink-0">
                            <Search className="w-3.5 h-3.5 text-[var(--mut)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={memorySearch}
                              onChange={(e) => setMemorySearch(e.target.value)}
                              placeholder={tr ? 'Hafızada ara...' : 'Filter memories...'}
                              className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-[12px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none"
                            />
                          </div>
                        )}
                      </div>

                      {/* Memory Items List */}
                      <div className="divide-y divide-[var(--bd)] rounded-xl border border-[var(--bd)] bg-[var(--bg)]/50 overflow-hidden">
                        {filteredMemories.length === 0 ? (
                          <div className="py-8 text-center text-[13px] text-[var(--mut)]">
                            {tr ? 'Eşleşen hafıza kaydı yok.' : 'No memories match this filter.'}
                          </div>
                        ) : (
                          filteredMemories.map((mem) => (
                            <div
                              key={mem.id}
                              className={`px-3.5 py-3 flex items-start justify-between gap-3 transition-opacity ${
                                mem.enabled ? '' : 'opacity-55'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-[13.5px] leading-snug text-[var(--tx)] break-words">
                                  {mem.text}
                                </p>
                                <div className="mt-1 flex items-center gap-2 text-[11.5px] text-[var(--mut)]">
                                  <span>{getMemoryCategoryLabel(mem.category, lang)}</span>
                                  {mem.pinned && (
                                    <span className="text-[var(--editorial-accent)] font-medium">
                                      · {tr ? 'Sabitli' : 'Pinned'}
                                    </span>
                                  )}
                                  {!mem.enabled && (
                                    <span>· {tr ? 'Kapalı' : 'Paused'}</span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => void handleTogglePinMemory(mem)}
                                  title={
                                    mem.pinned
                                      ? tr
                                        ? 'Sabitlemeyi kaldır'
                                        : 'Unpin'
                                      : tr
                                      ? 'Sabitle'
                                      : 'Pin'
                                  }
                                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                    mem.pinned
                                      ? 'text-[var(--editorial-accent)] bg-[var(--editorial-accent-soft)]'
                                      : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                                  }`}
                                >
                                  <Pin className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditMemory(mem)}
                                  title={tr ? 'Düzenle' : 'Edit'}
                                  className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={mem.enabled}
                                  onClick={() => void handleToggleMemoryItem(mem)}
                                  title={
                                    mem.enabled
                                      ? tr
                                        ? 'Geçici duraklat'
                                        : 'Pause this memory'
                                      : tr
                                      ? 'Etkinleştir'
                                      : 'Enable this memory'
                                  }
                                  className={`w-7 h-4 rounded-full transition-colors cursor-pointer mx-0.5 ${
                                    mem.enabled ? 'bg-[var(--tx)]' : 'bg-[var(--bd)]'
                                  }`}
                                >
                                  <span
                                    className={`block w-3 h-3 rounded-full bg-[var(--bg)] transition-transform duration-150 ${
                                      mem.enabled ? 'translate-x-3.5' : 'translate-x-0.5'
                                    }`}
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirmDeleteMemoryId === mem.id) {
                                      setConfirmDeleteMemoryId(null);
                                      void onDeleteMemory(mem.id);
                                    } else {
                                      setConfirmDeleteMemoryId(mem.id);
                                    }
                                  }}
                                  title={
                                    confirmDeleteMemoryId === mem.id
                                      ? tr
                                        ? 'Silmek için tekrar tıkla'
                                        : 'Click again to delete'
                                      : tr
                                      ? 'Sil'
                                      : 'Delete'
                                  }
                                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                    confirmDeleteMemoryId === mem.id
                                      ? 'bg-red-600 text-white'
                                      : 'text-[var(--mut)] hover:text-red-600 hover:bg-[var(--surf)]'
                                  }`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* Transparent Active Context Inspector */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowContextPreview((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>
                        {tr
                          ? 'Bir sonraki yanıta gönderilecek kişisel bağlamı gör'
                          : 'Inspect personal context sent on your next message'}
                      </span>
                      {showContextPreview ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {showContextPreview && (
                      <div className="mt-2.5 p-3.5 rounded-xl bg-[var(--surf)] border border-[var(--bd)] text-[12px] leading-relaxed text-[var(--mut)] space-y-2">
                        <div>
                          <span className="font-semibold text-[var(--tx)]">
                            {tr ? 'Aktif Kişilik: ' : 'Active Persona: '}
                          </span>
                          <span>
                            {activePersona
                              ? `${activePersona.name} (${getToneLabel(activePersona.tone, lang)})`
                              : tr
                              ? 'Longclaw Klasik (Varsayılan)'
                              : 'Longclaw Classic (Default)'}
                          </span>
                        </div>
                        {activePersona && (
                          <p className="text-[11.5px] opacity-90 whitespace-pre-wrap">
                            {activePersona.instructions}
                          </p>
                        )}
                        <div>
                          <span className="font-semibold text-[var(--tx)]">
                            {tr ? 'Kişisel Hafıza: ' : 'Personal Memory: '}
                          </span>
                          {!personalMemoryEnabled ? (
                            <span>{tr ? 'Duraklatıldı' : 'Paused'}</span>
                          ) : activeMemoryTexts.length === 0 ? (
                            <span>{tr ? 'Aktif kayıt yok' : 'No active memories yet'}</span>
                          ) : (
                            <ul className="mt-1 list-disc pl-4 space-y-0.5">
                              {activeMemoryTexts.map((txt, i) => (
                                <li key={i}>{txt}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : personaEditorOpen ? (
                /* Create / Edit Custom Persona Form */
                <form onSubmit={handlePersonaSubmit} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setPersonaEditorOpen(false)}
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{tr ? 'Kişiliklere dön' : 'Back to personas'}</span>
                    </button>
                    <span className="text-[12px] text-[var(--mut)]">
                      {editingPersonaId
                        ? tr
                          ? 'Kişiliği düzenle'
                          : 'Edit persona'
                        : tr
                        ? 'Yeni özel kişilik'
                        : 'New custom persona'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12px] font-medium text-[var(--tx)] mb-1.5">
                        {tr ? 'Kişilik adı *' : 'Persona name *'}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        value={personaName}
                        onChange={(e) => setPersonaName(e.target.value)}
                        placeholder={tr ? 'Örn. Kod İnceleyici' : 'e.g. Code Reviewer'}
                        className="w-full h-10 px-3 rounded-xl bg-[var(--surf)] border border-[var(--bd)] text-[13px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/35"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] font-medium text-[var(--tx)] mb-1.5">
                        {tr ? 'Ton' : 'Tone'}
                      </label>
                      <select
                        value={personaTone}
                        onChange={(e) => setPersonaTone(e.target.value as PersonaTone)}
                        className="w-full h-10 px-3 rounded-xl bg-[var(--surf)] border border-[var(--bd)] text-[13px] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]/35"
                      >
                        {PERSONA_TONES.map((toneOpt) => (
                          <option key={toneOpt.id} value={toneOpt.id}>
                            {tr ? toneOpt.tr : toneOpt.en}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[var(--tx)] mb-1.5">
                      {tr ? 'Kısa açıklama (isteğe bağlı)' : 'Short tagline (optional)'}
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={personaTagline}
                      onChange={(e) => setPersonaTagline(e.target.value)}
                      placeholder={
                        tr
                          ? 'Örn. Hataları öncelik sırasına göre listeler ve temiz düzeltme verir'
                          : 'e.g. Flags bugs by severity and suggests minimal clean fixes'
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[var(--surf)] border border-[var(--bd)] text-[13px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/35"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[var(--tx)] mb-1.5">
                      {tr ? 'Simge' : 'Icon'}
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PERSONA_ICONS.map((ic) => {
                        const selected = personaIcon === ic;
                        return (
                          <button
                            key={ic}
                            type="button"
                            onClick={() => setPersonaIcon(ic)}
                            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[var(--tx)] text-[var(--bg)] border-[var(--tx)]'
                                : 'bg-[var(--surf)] text-[var(--mut)] border-[var(--bd)] hover:text-[var(--tx)]'
                            }`}
                          >
                            <PersonaIconGlyph icon={ic} className="w-4 h-4" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[12px] font-medium text-[var(--tx)]">
                        {tr ? 'Özel talimatlar *' : 'Custom instructions *'}
                      </label>
                      <span className="text-[11px] text-[var(--mut)] tabular-nums">
                        {personaInstructions.length}/2000
                      </span>
                    </div>
                    <textarea
                      required
                      rows={5}
                      maxLength={2000}
                      value={personaInstructions}
                      onChange={(e) => setPersonaInstructions(e.target.value)}
                      placeholder={
                        tr
                          ? 'Longclaw bu kişilikteyken nasıl düşünmeli, hangi biçimde yanıt vermeli ve nelerden kaçınmalı?'
                          : 'Describe how Longclaw should think, structure replies, and communicate when this persona is active...'
                      }
                      className="w-full p-3 rounded-xl bg-[var(--surf)] border border-[var(--bd)] text-[13px] leading-relaxed text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/35 resize-none"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-[12.5px] text-[var(--tx)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={activateOnSave}
                      onChange={(e) => setActivateOnSave(e.target.checked)}
                      className="w-4 h-4 rounded accent-[var(--editorial-accent)]"
                    />
                    <span>
                      {tr
                        ? 'Kaydedince bu kişiliği hemen etkinleştir'
                        : 'Activate this persona right after saving'}
                    </span>
                  </label>

                  {personaError && (
                    <p className="text-[12px] text-red-600 dark:text-red-400">{personaError}</p>
                  )}

                  <div className="pt-2 border-t border-[var(--bd)] flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingPersona}
                      onClick={() => setPersonaEditorOpen(false)}
                      className="px-3.5 py-2 rounded-xl border border-[var(--bd)] text-[12.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
                    >
                      {tr ? 'İptal' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={savingPersona}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--tx)] text-[var(--bg)] text-[12.5px] font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {savingPersona && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {editingPersonaId
                          ? tr
                            ? 'Değişiklikleri Kaydet'
                            : 'Save Changes'
                          : tr
                          ? 'Kişiliği Oluştur'
                          : 'Create Persona'}
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                /* Personas Gallery Tab */
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[12.5px] text-[var(--mut)]">
                      {tr
                        ? 'Tek tıkla bir kişilik seç veya kendi talimatlarınla özel kişilikler oluştur.'
                        : 'Switch how Longclaw thinks and writes in one click, or craft your own custom personas.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => openCreatePersona()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--tx)] text-[var(--bg)] text-[12.5px] font-medium hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{tr ? 'Yeni Kişilik' : 'New Persona'}</span>
                    </button>
                  </div>

                  {/* Custom Personas Section */}
                  {customPersonas.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--mut)]">
                        {tr ? 'Özel Kişiliklerin' : 'Your Custom Personas'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {customPersonas.map((p) => {
                          const isActive = activePersonaId === p.id;
                          return (
                            <div
                              key={p.id}
                              onClick={() => onSelectPersona(p.id)}
                              className={`p-3.5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                                isActive
                                  ? 'border-[var(--editorial-accent)] bg-[var(--editorial-accent-soft)]/55'
                                  : 'border-[var(--bd)] bg-[var(--bg)]/60 hover:bg-[var(--surf)]/80'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                      isActive
                                        ? 'bg-[var(--editorial-accent)] text-[var(--on)]'
                                        : 'bg-[var(--surf)] text-[var(--tx)] border border-[var(--bd)]'
                                    }`}
                                  >
                                    <PersonaIconGlyph icon={p.icon} className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-[13.5px] font-semibold text-[var(--tx)] truncate">
                                      {p.name}
                                    </div>
                                    <div className="text-[11.5px] text-[var(--mut)]">
                                      {getToneLabel(p.tone, lang)}
                                    </div>
                                  </div>
                                </div>
                                {isActive && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--editorial-accent)] shrink-0">
                                    <Check className="w-3.5 h-3.5" />
                                    {tr ? 'Aktif' : 'Active'}
                                  </span>
                                )}
                              </div>

                              <p className="text-[12px] leading-snug text-[var(--mut)] line-clamp-2">
                                {p.tagline || p.instructions}
                              </p>

                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="flex items-center justify-between pt-2 border-t border-[var(--bd)]/70"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSelectPersona(isActive ? DEFAULT_PERSONA_ID : p.id)
                                  }
                                  className="text-[12px] font-medium text-[var(--tx)] hover:underline cursor-pointer"
                                >
                                  {isActive
                                    ? tr
                                      ? 'Varsayılana dön'
                                      : 'Reset to default'
                                    : tr
                                    ? 'Etkinleştir'
                                    : 'Use persona'}
                                </button>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditPersona(p)}
                                    title={tr ? 'Düzenle' : 'Edit'}
                                    className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (confirmDeletePersonaId === p.id) {
                                        setConfirmDeletePersonaId(null);
                                        if (activePersonaId === p.id) {
                                          onSelectPersona(DEFAULT_PERSONA_ID);
                                        }
                                        void onDeletePersona(p.id);
                                      } else {
                                        setConfirmDeletePersonaId(p.id);
                                      }
                                    }}
                                    title={
                                      confirmDeletePersonaId === p.id
                                        ? tr
                                          ? 'Silmek için tekrar tıkla'
                                          : 'Click again to delete'
                                        : tr
                                        ? 'Sil'
                                        : 'Delete'
                                    }
                                    className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                      confirmDeletePersonaId === p.id
                                        ? 'bg-red-600 text-white'
                                        : 'text-[var(--mut)] hover:text-red-600 hover:bg-[var(--surf)]'
                                    }`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Built-In Personas Section */}
                  <div className="space-y-2">
                    <div className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--mut)]">
                      {tr ? 'Hazır Kişilikler' : 'Built-in Personas'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Classic Default Card */}
                      <div
                        onClick={() => onSelectPersona(DEFAULT_PERSONA_ID)}
                        className={`p-3.5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                          activePersonaId === DEFAULT_PERSONA_ID
                            ? 'border-[var(--editorial-accent)] bg-[var(--editorial-accent-soft)]/55'
                            : 'border-[var(--bd)] bg-[var(--bg)]/60 hover:bg-[var(--surf)]/80'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                activePersonaId === DEFAULT_PERSONA_ID
                                  ? 'bg-[var(--editorial-accent)] text-[var(--on)]'
                                  : 'bg-[var(--surf)] text-[var(--tx)] border border-[var(--bd)]'
                              }`}
                            >
                              <Sparkles className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[13.5px] font-semibold text-[var(--tx)] truncate">
                                {tr ? 'Longclaw Klasik' : 'Longclaw Classic'}
                              </div>
                              <div className="text-[11.5px] text-[var(--mut)]">
                                {tr ? 'Varsayılan' : 'Default'}
                              </div>
                            </div>
                          </div>
                          {activePersonaId === DEFAULT_PERSONA_ID && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--editorial-accent)] shrink-0">
                              <Check className="w-3.5 h-3.5" />
                              {tr ? 'Aktif' : 'Active'}
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] leading-snug text-[var(--mut)]">
                          {tr
                            ? 'Longclaw’ın doğal, sakin ve dengeli varsayılan çalışma arkadaşı.'
                            : 'Longclaw’s calm, balanced default thinking and coding partner.'}
                        </p>
                      </div>

                      {BUILTIN_PERSONAS.map((p) => {
                        const isActive = activePersonaId === p.id;
                        return (
                          <div
                            key={p.id}
                            onClick={() => onSelectPersona(p.id)}
                            className={`p-3.5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                              isActive
                                ? 'border-[var(--editorial-accent)] bg-[var(--editorial-accent-soft)]/55'
                                : 'border-[var(--bd)] bg-[var(--bg)]/60 hover:bg-[var(--surf)]/80'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                    isActive
                                      ? 'bg-[var(--editorial-accent)] text-[var(--on)]'
                                      : 'bg-[var(--surf)] text-[var(--tx)] border border-[var(--bd)]'
                                  }`}
                                >
                                  <PersonaIconGlyph icon={p.icon} className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-[13.5px] font-semibold text-[var(--tx)] truncate">
                                    {p.name[lang]}
                                  </div>
                                  <div className="text-[11.5px] text-[var(--mut)]">
                                    {getToneLabel(p.tone, lang)}
                                  </div>
                                </div>
                              </div>
                              {isActive && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--editorial-accent)] shrink-0">
                                  <Check className="w-3.5 h-3.5" />
                                  {tr ? 'Aktif' : 'Active'}
                                </span>
                              )}
                            </div>

                            <p className="text-[12px] leading-snug text-[var(--mut)]">
                              {p.tagline[lang]}
                            </p>

                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center justify-between pt-2 border-t border-[var(--bd)]/70"
                            >
                              <span className="text-[11.5px] text-[var(--mut)]">
                                {isActive
                                  ? tr
                                    ? 'Şu anda aktif'
                                    : 'Currently active'
                                  : tr
                                  ? 'Seçmek için tıkla'
                                  : 'Click to activate'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  openCreatePersona({
                                    name: `${p.name[lang]} (${tr ? 'Özel' : 'Custom'})`.slice(0, 60),
                                    tagline: p.tagline[lang],
                                    instructions: p.instructions[lang],
                                    tone: p.tone,
                                    icon: p.icon,
                                  })
                                }
                                title={tr ? 'Kopyala ve özelleştir' : 'Duplicate & customize'}
                                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                                <span>{tr ? 'Özelleştir' : 'Customize'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
