import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Plus,
  Search,
  Star,
  BookMarked,
  Pencil,
  Trash2,
  Send,
  CornerDownLeft,
  Sparkles,
  Check,
  Copy,
  ArrowLeft,
  Download,
  Hash,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Language } from '../lib/i18n';
import {
  PromptCategory,
  SavedPrompt,
  sanitizeChatTags,
} from '../lib/firebase';
import { LIQUID_EASE } from '../lib/motion';

export function extractPromptVariables(content: string): string[] {
  const matches = content.matchAll(/\{\{\s*([^{}\n]+?)\s*\}\}/g);
  const seen = new Set<string>();
  const vars: string[] = [];
  for (const m of matches) {
    const key = m[1].trim();
    if (key && !seen.has(key)) {
      seen.add(key);
      vars.push(key);
    }
  }
  return vars;
}

export function applyPromptVariables(
  content: string,
  values: Record<string, string>
): string {
  return content.replace(/\{\{\s*([^{}\n]+?)\s*\}\}/g, (match, rawKey: string) => {
    const key = rawKey.trim();
    const val = values[key];
    return val !== undefined && val.trim() !== '' ? val.trim() : match;
  });
}

interface StarterTemplate {
  id: string;
  category: PromptCategory;
  title: { en: string; tr: string };
  content: { en: string; tr: string };
  tags: string[];
}

const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'tpl-code-review',
    category: 'coding',
    title: {
      en: 'Senior Code Review',
      tr: 'Kıdemli Kod İncelemesi',
    },
    content: {
      en: 'Review the following {{language}} code with focus on {{focus}} (correctness, edge cases, performance, readability). List concrete issues ranked by severity and provide a clean refactored snippet:\n\n{{code}}',
      tr: 'Aşağıdaki {{language}} kodunu {{focus}} (doğruluk, uç durumlar, performans, okunabilirlik) odağında incele. Somut sorunları öncelik sırasına göre listele ve temiz bir düzenlenmiş sürüm öner:\n\n{{code}}',
    },
    tags: ['code', 'review'],
  },
  {
    id: 'tpl-root-cause',
    category: 'coding',
    title: {
      en: 'Root-Cause Bug Debugger',
      tr: 'Kök Neden Hata Ayıklayıcı',
    },
    content: {
      en: 'Help me diagnose this bug. Give the top 3 likely root causes, how to verify each in under 2 minutes, and the minimal safe fix.\n\nError / symptom: {{error}}\nContext: {{context}}',
      tr: 'Bu hatanın kök nedenini bulmama yardım et. En olası 3 sebebi, her birini 2 dakikada nasıl doğrulayacağımı ve en temiz güvenli çözümü yaz.\n\nHata / belirti: {{error}}\nBağlam: {{context}}',
    },
    tags: ['debug', 'fix'],
  },
  {
    id: 'tpl-exec-brief',
    category: 'writing',
    title: {
      en: 'Executive One-Pager',
      tr: 'Yönetici Özeti',
    },
    content: {
      en: 'Turn the notes below into a crisp one-page brief for {{audience}}. Structure it as: Bottom Line Up Front, Key Facts, Risks & Trade-offs, and Recommended Next Steps.\n\nNotes: {{notes}}',
      tr: 'Aşağıdaki notları {{audience}} için tek sayfalık net bir özete dönüştür. Şu başlıklarla düzenle: Ana Sonuç, Temel Bulgular, Riskler ve Önerilen Sonraki Adımlar.\n\nNotlar: {{notes}}',
    },
    tags: ['brief', 'summary'],
  },
  {
    id: 'tpl-email-polish',
    category: 'writing',
    title: {
      en: 'Clear Message Polisher',
      tr: 'Net Mesaj Düzenleyici',
    },
    content: {
      en: 'Rewrite this message so it sounds {{tone}}, concise, and effortless to reply to. Keep my core intent and give 2 variations (short and balanced):\n\n{{draft}}',
      tr: 'Bu mesajı {{tone}}, özlü ve yanıtlaması kolay olacak şekilde yeniden yaz. Asıl niyetimi koru ve 2 farklı sürüm (kısa ve dengeli) sun:\n\n{{draft}}',
    },
    tags: ['email', 'rewrite'],
  },
  {
    id: 'tpl-decision-matrix',
    category: 'analysis',
    title: {
      en: 'First-Principles Decision Matrix',
      tr: 'İlk İlkeler Karar Matrisi',
    },
    content: {
      en: 'Analyze this decision from first principles: {{decision}}.\nKey constraints: {{constraints}}.\nCompare the strongest options in a concise table, expose hidden assumptions, and highlight what would reverse the recommendation.',
      tr: 'Bu kararı ilk ilkelerden başlayarak analiz et: {{decision}}.\nTemel kısıtlar: {{constraints}}.\nEn güçlü seçenekleri kısa bir tabloda karşılaştır, gizli varsayımları ortaya çıkar ve hangi koşulda kararın değişeceğini belirt.',
    },
    tags: ['decision', 'strategy'],
  },
  {
    id: 'tpl-study-roadmap',
    category: 'research',
    title: {
      en: 'Focused Learning Roadmap',
      tr: 'Odaklı Öğrenme Yol Haritası',
    },
    content: {
      en: 'Build a practical {{timeframe}} learning plan for {{topic}} at a {{level}} level. Focus on the 20% of concepts that deliver 80% of real-world capability, with daily exercises and self-check milestones.',
      tr: '{{topic}} için {{level}} seviyesinde pratik bir {{timeframe}} öğrenme planı oluştur. Gerçek hayatta en yüksek etkiyi veren temel kavramlara odaklan; günlük alıştırmalar ve kontrol noktaları ekle.',
    },
    tags: ['learning', 'plan'],
  },
  {
    id: 'tpl-action-plan',
    category: 'productivity',
    title: {
      en: 'Notes to Action Plan',
      tr: 'Notlardan Eylem Planına',
    },
    content: {
      en: 'Extract every concrete action item, owner (if mentioned), open question, and deadline from these raw notes. Group by priority (Now, Next, Later):\n\n{{notes}}',
      tr: 'Bu ham notlardaki tüm somut aksiyon maddelerini, sorumluları (varsa), açık soruları ve tarihleri çıkar. Önceliğe göre (Şimdi, Sonra, İleri) grupla:\n\n{{notes}}',
    },
    tags: ['tasks', 'meetings'],
  },
];

const CATEGORIES: PromptCategory[] = [
  'writing',
  'coding',
  'analysis',
  'research',
  'productivity',
  'custom',
];

function getCategoryLabel(cat: PromptCategory, lang: Language): string {
  const tr = lang === 'tr';
  switch (cat) {
    case 'writing':
      return tr ? 'Yazma' : 'Writing';
    case 'coding':
      return tr ? 'Kodlama' : 'Coding';
    case 'analysis':
      return tr ? 'Analiz' : 'Analysis';
    case 'research':
      return tr ? 'Araştırma' : 'Research';
    case 'productivity':
      return tr ? 'Üretkenlik' : 'Productivity';
    case 'custom':
    default:
      return tr ? 'Özel' : 'Custom';
  }
}

interface PromptLibraryModalProps {
  isOpen: boolean;
  lang: Language;
  prompts: SavedPrompt[];
  initialDraftContent?: string | null;
  initialDraftTitle?: string | null;
  onClose: () => void;
  onSavePrompt: (
    prompt: {
      id: string;
      title: string;
      content: string;
      category: PromptCategory;
      tags: string[];
      favorite: boolean;
      usageCount: number;
    },
    isNew: boolean
  ) => Promise<void> | void;
  onDeletePrompt: (id: string) => Promise<void> | void;
  onUsePrompt: (text: string, promptId?: string, autoSend?: boolean) => void;
}

export const PromptLibraryModal: React.FC<PromptLibraryModalProps> = ({
  isOpen,
  lang,
  prompts,
  initialDraftContent,
  initialDraftTitle,
  onClose,
  onSavePrompt,
  onDeletePrompt,
  onUsePrompt,
}) => {
  const tr = lang === 'tr';
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<
    'all' | 'favorites' | 'templates' | PromptCategory
  >('all');

  // Editor state
  const [editorMode, setEditorMode] = useState<'none' | 'create' | 'edit'>('none');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingUsageCount, setEditingUsageCount] = useState(0);
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formCategory, setFormCategory] = useState<PromptCategory>('custom');
  const [formTagsText, setFormTagsText] = useState('');
  const [formFavorite, setFormFavorite] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Variable fill-in state
  const [fillTarget, setFillTarget] = useState<{
    id?: string;
    title: string;
    content: string;
    variables: string[];
  } | null>(null);
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});

  // Confirm delete & copy feedback
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedTemplateId, setSavedTemplateId] = useState<string | null>(null);

  // Open directly in create mode if launched from a chat message ("Save as prompt")
  useEffect(() => {
    if (!isOpen) {
      setEditorMode('none');
      setFillTarget(null);
      setConfirmDeleteId(null);
      setFormError(null);
      return;
    }
    if (initialDraftContent && initialDraftContent.trim()) {
      const cleanContent = initialDraftContent.trim().slice(0, 4000);
      const inferredTitle =
        (initialDraftTitle && initialDraftTitle.trim()) ||
        cleanContent
          .split('\n')[0]
          .replace(/^#+\s*/, '')
          .slice(0, 56)
          .trim();
      setEditorMode('create');
      setEditingId(null);
      setEditingUsageCount(0);
      setFormTitle(inferredTitle);
      setFormContent(cleanContent);
      setFormCategory('custom');
      setFormTagsText('');
      setFormFavorite(false);
      setFormError(null);
    }
  }, [isOpen, initialDraftContent, initialDraftTitle]);

  // Escape closes subview first, then modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (fillTarget) {
        e.stopPropagation();
        setFillTarget(null);
      } else if (editorMode !== 'none') {
        e.stopPropagation();
        setEditorMode('none');
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, fillTarget, editorMode, onClose]);

  const favoriteCount = useMemo(
    () => prompts.filter((p) => p.favorite).length,
    [prompts]
  );

  const filteredPrompts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prompts.filter((p) => {
      if (activeFilter === 'favorites' && !p.favorite) return false;
      if (
        activeFilter !== 'all' &&
        activeFilter !== 'favorites' &&
        activeFilter !== 'templates' &&
        p.category !== activeFilter
      ) {
        return false;
      }
      if (!q) return true;
      const inTitle = p.title.toLowerCase().includes(q);
      const inContent = p.content.toLowerCase().includes(q);
      const inTags = (p.tags || []).some((tag) => tag.toLowerCase().includes(q.replace(/^#/, '')));
      return inTitle || inContent || inTags;
    });
  }, [prompts, search, activeFilter]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return STARTER_TEMPLATES.filter((tpl) => {
      if (!q) return true;
      const title = tpl.title[lang].toLowerCase();
      const content = tpl.content[lang].toLowerCase();
      const inTags = tpl.tags.some((t) => t.toLowerCase().includes(q.replace(/^#/, '')));
      return title.includes(q) || content.includes(q) || inTags;
    });
  }, [search, lang]);

  const openCreateForm = () => {
    setFillTarget(null);
    setEditorMode('create');
    setEditingId(null);
    setEditingUsageCount(0);
    setFormTitle('');
    setFormContent('');
    setFormCategory(
      activeFilter !== 'all' &&
        activeFilter !== 'favorites' &&
        activeFilter !== 'templates'
        ? activeFilter
        : 'custom'
    );
    setFormTagsText('');
    setFormFavorite(false);
    setFormError(null);
  };

  const openEditForm = (prompt: SavedPrompt) => {
    setFillTarget(null);
    setEditorMode('edit');
    setEditingId(prompt.id);
    setEditingUsageCount(prompt.usageCount || 0);
    setFormTitle(prompt.title);
    setFormContent(prompt.content);
    setFormCategory(prompt.category);
    setFormTagsText((prompt.tags || []).join(', '));
    setFormFavorite(!!prompt.favorite);
    setFormError(null);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim().slice(0, 80);
    const cleanContent = formContent.trim().slice(0, 4000);
    if (!cleanTitle || !cleanContent) {
      setFormError(
        tr
          ? 'Başlık ve istem metni gereklidir.'
          : 'Title and prompt content are required.'
      );
      return;
    }

    const parsedTags = sanitizeChatTags(
      formTagsText.split(/[,\s]+/).filter(Boolean),
      6
    );
    const isNew = editorMode === 'create';
    const id =
      !isNew && editingId
        ? editingId
        : `prompt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    setSaving(true);
    setFormError(null);
    try {
      await onSavePrompt(
        {
          id,
          title: cleanTitle,
          content: cleanContent,
          category: formCategory,
          tags: parsedTags,
          favorite: formFavorite,
          usageCount: isNew ? 0 : editingUsageCount,
        },
        isNew
      );
      setEditorMode('none');
      if (activeFilter === 'templates') {
        setActiveFilter('all');
      }
    } catch {
      setFormError(
        tr
          ? 'İstem kaydedilemedi. Lütfen tekrar dene.'
          : 'Could not save prompt. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFavorite = async (prompt: SavedPrompt) => {
    try {
      await onSavePrompt(
        {
          id: prompt.id,
          title: prompt.title,
          content: prompt.content,
          category: prompt.category,
          tags: prompt.tags || [],
          favorite: !prompt.favorite,
          usageCount: prompt.usageCount || 0,
        },
        false
      );
    } catch {
      // Ignore transient toggle error
    }
  };

  const handleSaveTemplateToLibrary = async (tpl: StarterTemplate) => {
    const id = `prompt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await onSavePrompt(
        {
          id,
          title: tpl.title[lang],
          content: tpl.content[lang],
          category: tpl.category,
          tags: tpl.tags,
          favorite: false,
          usageCount: 0,
        },
        true
      );
      setSavedTemplateId(tpl.id);
      window.setTimeout(() => {
        setSavedTemplateId((prev) => (prev === tpl.id ? null : prev));
      }, 1800);
    } catch {
      // Ignore error
    }
  };

  const handleTriggerUse = (
    title: string,
    content: string,
    promptId?: string,
    autoSend = false
  ) => {
    const vars = extractPromptVariables(content);
    if (vars.length > 0) {
      const initVals: Record<string, string> = {};
      vars.forEach((v) => {
        initVals[v] = '';
      });
      setVariableValues(initVals);
      setFillTarget({ id: promptId, title, content, variables: vars });
      return;
    }
    onUsePrompt(content, promptId, autoSend);
    onClose();
  };

  const handleCopyPrompt = (id: string, content: string) => {
    navigator.clipboard?.writeText(content).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1500);
  };

  const detectedFormVars = useMemo(
    () => extractPromptVariables(formContent),
    [formContent]
  );

  const filledPreview = useMemo(() => {
    if (!fillTarget) return '';
    return applyPromptVariables(fillTarget.content, variableValues);
  }, [fillTarget, variableValues]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="prompt-library-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: LIQUID_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-5"
        >
          <motion.div
            key="prompt-library-panel"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.985 }}
            transition={{ duration: 0.22, ease: LIQUID_EASE }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={tr ? 'İstem Kütüphanesi' : 'Prompt Library'}
            className="surface-3d-elevated w-full max-w-3xl max-h-[86vh] rounded-2xl flex flex-col overflow-hidden bg-[var(--bg)] border border-[var(--bd)]"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {(editorMode !== 'none' || fillTarget) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFillTarget(null);
                      setEditorMode('none');
                    }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)] transition-colors cursor-pointer shrink-0"
                    title={tr ? 'Geri' : 'Back'}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <div className="w-8 h-8 rounded-lg bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center text-[var(--tx)] shrink-0">
                  <BookMarked className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-[var(--tx)] tracking-tight truncate">
                    {fillTarget
                      ? fillTarget.title
                      : editorMode === 'create'
                        ? tr
                          ? 'Yeni İstem Kaydet'
                          : 'Save New Prompt'
                        : editorMode === 'edit'
                          ? tr
                            ? 'İstemi Düzenle'
                            : 'Edit Prompt'
                          : tr
                            ? 'İstem Kütüphanesi'
                            : 'Prompt Library'}
                  </h2>
                  <p className="text-[11.5px] text-[var(--mut)] truncate">
                    {fillTarget
                      ? tr
                        ? 'Değişkenleri doldur, ardından sohbete ekle veya hemen gönder'
                        : 'Fill in the placeholders, then insert into composer or send now'
                      : editorMode !== 'none'
                        ? tr
                          ? 'Tekrar kullanacağın alanlar için {{konu}} gibi yer tutucular ekle'
                          : 'Use {{placeholder}} tokens for reusable fields filled on click'
                        : tr
                          ? `${prompts.length} kayıtlı istem · Tek tıkla ekle veya {{değişken}} doldur`
                          : `${prompts.length} saved prompts · Insert in 1 click or fill {{variables}}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {editorMode === 'none' && !fillTarget && (
                  <button
                    type="button"
                    onClick={openCreateForm}
                    className="h-8 px-3 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[12px] font-medium inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr ? 'Yeni istem' : 'New prompt'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)] transition-colors cursor-pointer"
                  aria-label={tr ? 'Kapat' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            {fillTarget ? (
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {fillTarget.variables.map((varName, idx) => (
                    <div key={varName} className="space-y-1">
                      <label className="block text-[11.5px] font-medium text-[var(--mut)]">
                        {varName}
                      </label>
                      <input
                        type="text"
                        autoFocus={idx === 0}
                        value={variableValues[varName] || ''}
                        onChange={(e) =>
                          setVariableValues((prev) => ({
                            ...prev,
                            [varName]: e.target.value,
                          }))
                        }
                        placeholder={
                          tr ? `${varName} değerini gir...` : `Enter ${varName}...`
                        }
                        className="w-full h-9 px-3 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-[13px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--mut)] transition-colors"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-[var(--mut)] uppercase tracking-wider">
                    {tr ? 'Canlı Önizleme' : 'Live Preview'}
                  </div>
                  <div className="p-3.5 rounded-xl bg-[var(--surf)] border border-[var(--bd)] text-[13px] text-[var(--tx)] whitespace-pre-wrap leading-relaxed max-h-52 overflow-y-auto">
                    {filledPreview}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--bd)]">
                  <button
                    type="button"
                    onClick={() => {
                      onUsePrompt(fillTarget.content, fillTarget.id, false);
                      onClose();
                    }}
                    className="h-9 px-3 rounded-lg text-[12px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)] transition-colors cursor-pointer"
                  >
                    {tr ? 'Ham halini ekle' : 'Insert raw template'}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onUsePrompt(filledPreview, fillTarget.id, false);
                        onClose();
                      }}
                      className="h-9 px-3.5 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-[12.5px] font-medium text-[var(--tx)] hover:bg-[var(--surf-hover)] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CornerDownLeft className="w-3.5 h-3.5" />
                      <span>{tr ? 'Kutuya ekle' : 'Insert into composer'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUsePrompt(filledPreview, fillTarget.id, true);
                        onClose();
                      }}
                      className="h-9 px-4 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[12.5px] font-medium hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{tr ? 'Hemen gönder' : 'Send now'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : editorMode !== 'none' ? (
              <form
                onSubmit={handleSubmitForm}
                className="flex-1 overflow-y-auto p-5 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-[11.5px] font-medium text-[var(--mut)]">
                      {tr ? 'İstem Başlığı' : 'Prompt Title'}
                    </label>
                    <input
                      type="text"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      maxLength={80}
                      autoFocus
                      placeholder={
                        tr
                          ? 'Örn: Haftalık Ürün Özeti'
                          : 'e.g., Weekly Product Digest'
                      }
                      className="w-full h-9 px-3 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-[13px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--mut)] transition-colors"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11.5px] font-medium text-[var(--mut)]">
                      {tr ? 'Kategori' : 'Category'}
                    </label>
                    <select
                      value={formCategory}
                      onChange={(e) =>
                        setFormCategory(e.target.value as PromptCategory)
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-[13px] text-[var(--tx)] focus:outline-none focus:border-[var(--mut)] transition-colors cursor-pointer"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {getCategoryLabel(cat, lang)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11.5px] font-medium text-[var(--mut)]">
                      {tr ? 'İstem Metni' : 'Prompt Content'}
                    </label>
                    <span className="text-[11px] text-[var(--mut)]">
                      {formContent.length} / 4000
                    </span>
                  </div>
                  <textarea
                    value={formContent}
                    onChange={(e) => setFormContent(e.target.value)}
                    rows={7}
                    maxLength={4000}
                    placeholder={
                      tr
                        ? 'İstem metnini yaz... Dinamik alanlar için {{konu}} veya {{hedef_kitle}} kullanabilirsin.'
                        : 'Write your reusable prompt... Use {{topic}} or {{audience}} for dynamic fill-in fields.'
                    }
                    className="w-full p-3 rounded-xl bg-[var(--card)] border border-[var(--bd)] text-[13px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--mut)] transition-colors resize-y leading-relaxed"
                  />
                  {detectedFormVars.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-[var(--mut)]">
                      <span className="text-[var(--mut)]">
                        {tr ? 'Algılanan değişkenler:' : 'Detected variables:'}
                      </span>
                      {detectedFormVars.map((v) => (
                        <span
                          key={v}
                          className="px-2 py-0.5 rounded-md bg-[var(--surf)] border border-[var(--bd)] font-mono text-[10.5px]"
                        >
                          {`{{${v}}}`}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div className="space-y-1">
                    <label className="block text-[11.5px] font-medium text-[var(--mut)]">
                      {tr
                        ? 'Etiketler (virgül veya boşlukla ayır)'
                        : 'Tags (comma or space separated)'}
                    </label>
                    <input
                      type="text"
                      value={formTagsText}
                      onChange={(e) => setFormTagsText(e.target.value)}
                      placeholder={tr ? 'kod, özet, ekip' : 'code, summary, team'}
                      className="w-full h-9 px-3 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-[13px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--mut)] transition-colors"
                    />
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 h-9">
                    <button
                      type="button"
                      onClick={() => setFormFavorite((f) => !f)}
                      className={`h-9 px-3 rounded-lg border text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        formFavorite
                          ? 'bg-amber-500/12 border-amber-500/40 text-amber-700 dark:text-amber-300'
                          : 'bg-[var(--card)] border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)]'
                      }`}
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${formFavorite ? 'fill-current' : ''}`}
                      />
                      <span>{tr ? 'Favori' : 'Favorite'}</span>
                    </button>
                  </div>
                </div>

                {formError && (
                  <p className="text-[12px] text-rose-600 dark:text-rose-400">
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--bd)]">
                  <button
                    type="button"
                    onClick={() => setEditorMode('none')}
                    className="h-9 px-3.5 rounded-lg text-[12.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)] transition-colors cursor-pointer"
                  >
                    {tr ? 'İptal' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-9 px-4 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[12.5px] font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                  >
                    {saving
                      ? tr
                        ? 'Kaydediliyor...'
                        : 'Saving...'
                      : editorMode === 'create'
                        ? tr
                          ? 'Kütüphaneye kaydet'
                          : 'Save to library'
                        : tr
                          ? 'Değişiklikleri kaydet'
                          : 'Save changes'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                {/* Search & Category Tabs */}
                <div className="px-5 pt-3.5 pb-3 border-b border-[var(--bd)] space-y-3 shrink-0 bg-[var(--surf)]/45">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        tr
                          ? 'İstemlerde, içerikte veya #etiketlerde ara...'
                          : 'Search prompts, content, or #tags...'
                      }
                      className="w-full h-9 pl-8.5 pr-8 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-[12.5px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--mut)] transition-colors"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                    <button
                      type="button"
                      onClick={() => setActiveFilter('all')}
                      className={`shrink-0 h-7 px-2.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                        activeFilter === 'all'
                          ? 'bg-[var(--tx)] text-[var(--bg)]'
                          : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)]'
                      }`}
                    >
                      {tr ? 'Tümü' : 'All'} ({prompts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFilter('favorites')}
                      className={`shrink-0 h-7 px-2.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                        activeFilter === 'favorites'
                          ? 'bg-[var(--tx)] text-[var(--bg)]'
                          : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)]'
                      }`}
                    >
                      <Star className="w-3 h-3" />
                      <span>{tr ? 'Favoriler' : 'Favorites'}</span>
                      {favoriteCount > 0 && <span>({favoriteCount})</span>}
                    </button>
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveFilter(cat)}
                        className={`shrink-0 h-7 px-2.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                          activeFilter === cat
                            ? 'bg-[var(--tx)] text-[var(--bg)]'
                            : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)]'
                        }`}
                      >
                        {getCategoryLabel(cat, lang)}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setActiveFilter('templates')}
                      className={`shrink-0 h-7 px-2.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                        activeFilter === 'templates'
                          ? 'bg-[var(--tx)] text-[var(--bg)]'
                          : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)]'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{tr ? 'Hazır Şablonlar' : 'Templates'}</span>
                    </button>
                  </div>
                </div>

                {/* Prompt List / Starter Templates */}
                <div className="flex-1 overflow-y-auto p-5 space-y-3">
                  {activeFilter === 'templates' ? (
                    <div className="space-y-3">
                      <p className="text-[12px] text-[var(--mut)]">
                        {tr
                          ? 'Hazır şablonları doğrudan kullanabilir veya kişisel kütüphanene kaydedip düzenleyebilirsin.'
                          : 'Use any curated template immediately, or save a copy to your library to customize it.'}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {filteredTemplates.map((tpl) => {
                          const vars = extractPromptVariables(tpl.content[lang]);
                          const justSaved = savedTemplateId === tpl.id;
                          return (
                            <div
                              key={tpl.id}
                              className="p-3.5 rounded-xl bg-[var(--card)] border border-[var(--bd)] hover:border-[var(--mut)]/50 transition-colors flex flex-col justify-between gap-3"
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-start justify-between gap-2">
                                  <h3 className="text-[13px] font-semibold text-[var(--tx)] leading-snug">
                                    {tpl.title[lang]}
                                  </h3>
                                  <span className="shrink-0 text-[10.5px] font-medium text-[var(--mut)] bg-[var(--surf)] px-1.5 py-0.5 rounded">
                                    {getCategoryLabel(tpl.category, lang)}
                                  </span>
                                </div>
                                <p className="text-[12px] text-[var(--mut)] line-clamp-3 leading-relaxed">
                                  {tpl.content[lang]}
                                </p>
                                {vars.length > 0 && (
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {vars.map((v) => (
                                      <span
                                        key={v}
                                        className="text-[10px] font-mono text-[var(--mut)] bg-[var(--surf)] px-1.5 py-0.5 rounded"
                                      >
                                        {`{{${v}}}`}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--bd)]">
                                <button
                                  type="button"
                                  onClick={() => handleSaveTemplateToLibrary(tpl)}
                                  className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)] inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  {justSaved ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                      <span>{tr ? 'Kaydedildi' : 'Saved'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Download className="w-3 h-3" />
                                      <span>{tr ? 'Kütüphaneye ekle' : 'Save copy'}</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTriggerUse(
                                      tpl.title[lang],
                                      tpl.content[lang],
                                      undefined,
                                      false
                                    )
                                  }
                                  className="h-7 px-3 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[11.5px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
                                >
                                  {tr ? 'Kullan' : 'Use'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : filteredPrompts.length === 0 ? (
                    <div className="py-10 text-center space-y-3">
                      <div className="w-11 h-11 rounded-2xl bg-[var(--surf)] border border-[var(--bd)] mx-auto flex items-center justify-center text-[var(--mut)]">
                        <BookMarked className="w-5 h-5" />
                      </div>
                      <div className="space-y-1 max-w-sm mx-auto">
                        <p className="text-[13.5px] font-medium text-[var(--tx)]">
                          {prompts.length === 0
                            ? tr
                              ? 'Henüz kayıtlı istemin yok'
                              : 'Your prompt library is empty'
                            : tr
                              ? 'Eşleşen istem bulunamadı'
                              : 'No matching prompts found'}
                        </p>
                        <p className="text-[12px] text-[var(--mut)] leading-relaxed">
                          {prompts.length === 0
                            ? tr
                              ? 'Sık kullandığın istemleri kaydet, sohbet mesajlarını tek tıkla kütüphaneye ekle veya hazır şablonlarla başla.'
                              : 'Save your favorite workflows, capture any chat message in 1 click, or browse curated starter templates.'
                            : tr
                              ? 'Arama metnini veya kategori filtresini temizlemeyi dene.'
                              : 'Try clearing your search query or switching category filters.'}
                        </p>
                      </div>
                      <div className="flex items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={openCreateForm}
                          className="h-8 px-3.5 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[12px] font-medium inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{tr ? 'İlk istemini oluştur' : 'Create your first prompt'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveFilter('templates')}
                          className="h-8 px-3.5 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-[12px] font-medium text-[var(--tx)] hover:bg-[var(--surf-hover)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{tr ? 'Hazır şablonlara göz at' : 'Browse templates'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {filteredPrompts.map((prompt) => {
                        const vars = extractPromptVariables(prompt.content);
                        const isConfirmingDelete = confirmDeleteId === prompt.id;
                        return (
                          <div
                            key={prompt.id}
                            className="p-3.5 rounded-xl bg-[var(--card)] border border-[var(--bd)] hover:border-[var(--mut)]/50 transition-colors flex flex-col justify-between gap-2.5"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTriggerUse(
                                      prompt.title,
                                      prompt.content,
                                      prompt.id,
                                      false
                                    )
                                  }
                                  className="text-left text-[13px] font-semibold text-[var(--tx)] hover:underline leading-snug cursor-pointer"
                                >
                                  {prompt.title}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleFavorite(prompt)}
                                  className={`shrink-0 p-1 rounded-md transition-colors cursor-pointer ${
                                    prompt.favorite
                                      ? 'text-amber-500'
                                      : 'text-[var(--mut)] hover:text-[var(--tx)]'
                                  }`}
                                  title={
                                    prompt.favorite
                                      ? tr
                                        ? 'Favorilerden çıkar'
                                        : 'Remove favorite'
                                      : tr
                                        ? 'Favorilere ekle'
                                        : 'Favorite'
                                  }
                                >
                                  <Star
                                    className={`w-3.5 h-3.5 ${prompt.favorite ? 'fill-current' : ''}`}
                                  />
                                </button>
                              </div>

                              <p className="text-[12px] text-[var(--mut)] line-clamp-3 leading-relaxed">
                                {prompt.content}
                              </p>

                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10.5px] text-[var(--mut)]">
                                <span className="px-1.5 py-0.5 rounded bg-[var(--surf)] font-medium">
                                  {getCategoryLabel(prompt.category, lang)}
                                </span>
                                {prompt.usageCount > 0 && (
                                  <span>
                                    {tr
                                      ? `${prompt.usageCount}× kullanıldı`
                                      : `Used ${prompt.usageCount}×`}
                                  </span>
                                )}
                                {vars.length > 0 && (
                                  <span className="font-mono text-[10px]">
                                    {vars.length}{' '}
                                    {tr ? 'değişken' : vars.length === 1 ? 'var' : 'vars'}
                                  </span>
                                )}
                                {(prompt.tags || []).map((tag) => (
                                  <span
                                    key={tag}
                                    className="inline-flex items-center gap-0.5 text-[var(--mut)]"
                                  >
                                    <Hash className="w-2.5 h-2.5 opacity-60" />
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--bd)]">
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleCopyPrompt(prompt.id, prompt.content)}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)] transition-colors cursor-pointer"
                                  title={tr ? 'Kopyala' : 'Copy'}
                                >
                                  {copiedId === prompt.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditForm(prompt)}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf-hover)] transition-colors cursor-pointer"
                                  title={tr ? 'Düzenle' : 'Edit'}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {isConfirmingDelete ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteId(null);
                                      void onDeletePrompt(prompt.id);
                                    }}
                                    className="h-7 px-2 rounded-lg text-[11px] font-medium bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25 transition-colors cursor-pointer"
                                  >
                                    {tr ? 'Sil?' : 'Delete?'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(prompt.id)}
                                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-rose-500 hover:bg-[var(--surf-hover)] transition-colors cursor-pointer"
                                    title={tr ? 'Sil' : 'Delete'}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTriggerUse(
                                      prompt.title,
                                      prompt.content,
                                      prompt.id,
                                      false
                                    )
                                  }
                                  className="h-7 px-2.5 rounded-lg bg-[var(--surf)] hover:bg-[var(--surf-hover)] border border-[var(--bd)] text-[11.5px] font-medium text-[var(--tx)] transition-colors cursor-pointer"
                                >
                                  {vars.length > 0
                                    ? tr
                                      ? 'Doldur'
                                      : 'Fill'
                                    : tr
                                      ? 'Ekle'
                                      : 'Insert'}
                                </button>
                                {vars.length === 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleTriggerUse(
                                        prompt.title,
                                        prompt.content,
                                        prompt.id,
                                        true
                                      )
                                    }
                                    className="h-7 w-7 rounded-lg bg-[var(--tx)] text-[var(--bg)] flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer"
                                    title={tr ? 'Hemen gönder' : 'Send now'}
                                  >
                                    <Send className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
