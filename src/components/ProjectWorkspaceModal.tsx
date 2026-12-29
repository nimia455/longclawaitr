import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChatFolder,
  FolderColor,
  ProjectDoc,
} from '../lib/firebase';
import { Language } from '../lib/i18n';
import { LIQUID_EASE } from '../lib/motion';
import { FOLDER_COLORS, FOLDER_COLOR_SWATCH } from './ChatOrganizerModal';

interface ProjectWorkspaceModalProps {
  folder: ChatFolder | null;
  chatCount: number;
  lang: Language;
  onClose: () => void;
  onSaveProject: (
    folderId: string,
    patch: {
      name: string;
      color: FolderColor;
      instructions: string;
      docs: ProjectDoc[];
    }
  ) => Promise<void>;
}

export const ProjectWorkspaceModal: React.FC<ProjectWorkspaceModalProps> = ({
  folder,
  chatCount,
  lang,
  onClose,
  onSaveProject,
}) => {
  const tr = lang === 'tr';
  const [name, setName] = useState('');
  const [color, setColor] = useState<FolderColor>('clay');
  const [instructions, setInstructions] = useState('');
  const [docs, setDocs] = useState<ProjectDoc[]>([]);
  const [saving, setSaving] = useState(false);

  // Add / edit note state
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [addingNote, setAddingNote] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!folder) {
      setAddingNote(false);
      setEditingDocId(null);
      setFileError(null);
      return;
    }
    setName(folder.name);
    setColor(folder.color || 'clay');
    setInstructions(folder.instructions || '');
    setDocs(Array.isArray(folder.docs) ? folder.docs : []);
    setAddingNote(false);
    setEditingDocId(null);
    setNoteTitle('');
    setNoteContent('');
    setFileError(null);
  }, [folder]);

  useEffect(() => {
    if (!folder) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [folder, onClose]);

  const handleOpenAddNote = () => {
    setEditingDocId(null);
    setNoteTitle('');
    setNoteContent('');
    setAddingNote(true);
    setFileError(null);
  };

  const handleOpenEditNote = (doc: ProjectDoc) => {
    setEditingDocId(doc.id);
    setNoteTitle(doc.name);
    setNoteContent(doc.content);
    setAddingNote(true);
    setFileError(null);
  };

  const handleCommitNote = () => {
    const cleanTitle = noteTitle.trim().slice(0, 80);
    const cleanContent = noteContent.trim().slice(0, 8000);
    if (!cleanTitle || !cleanContent) return;

    if (editingDocId) {
      setDocs((prev) =>
        prev.map((d) =>
          d.id === editingDocId
            ? { ...d, name: cleanTitle, content: cleanContent, updatedAt: Date.now() }
            : d
        )
      );
    } else {
      if (docs.length >= 8) return;
      const newDoc: ProjectDoc = {
        id: `pdoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanTitle,
        content: cleanContent,
        updatedAt: Date.now(),
      };
      setDocs((prev) => [...prev, newDoc].slice(0, 8));
    }

    setAddingNote(false);
    setEditingDocId(null);
    setNoteTitle('');
    setNoteContent('');
  };

  const handleRemoveDoc = (id: string) => {
    setDocs((prev) => prev.filter((d) => d.id !== id));
    if (editingDocId === id) {
      setAddingNote(false);
      setEditingDocId(null);
    }
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFileError(null);
    const remaining = Math.max(0, 8 - docs.length);
    if (remaining === 0) {
      setFileError(
        tr ? 'Bir projeye en fazla 8 belge ekleyebilirsin.' : 'You can store up to 8 docs per project.'
      );
      return;
    }

    const list = Array.from(files).slice(0, remaining);
    const added: ProjectDoc[] = [];
    for (const file of list) {
      if (file.size > 250_000) {
        setFileError(
          tr
            ? `"${file.name}" 250 KB sınırını aşıyor.`
            : `"${file.name}" exceeds the 250 KB text doc limit.`
        );
        continue;
      }
      try {
        const text = await file.text();
        const trimmed = text.trim().slice(0, 8000);
        if (!trimmed) continue;
        added.push({
          id: `pdoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: (file.name || 'document.txt').trim().slice(0, 80),
          content: trimmed,
          updatedAt: Date.now(),
        });
      } catch {
        setFileError(
          tr ? `"${file.name}" okunamadı.` : `Could not read "${file.name}".`
        );
      }
    }

    if (added.length > 0) {
      setDocs((prev) => [...prev, ...added].slice(0, 8));
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folder || !name.trim() || saving) return;
    setSaving(true);
    try {
      await onSaveProject(folder.id, {
        name: name.trim().slice(0, 48),
        color,
        instructions: instructions.trim().slice(0, 2000),
        docs,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const swatch = FOLDER_COLOR_SWATCH[color] || FOLDER_COLOR_SWATCH.stone;

  return (
    <AnimatePresence>
      {folder && (
        <motion.div
          key="project-workspace-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: LIQUID_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-[74] bg-black/50 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-4"
        >
          <motion.div
            key="project-workspace-dialog"
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.18, ease: LIQUID_EASE }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={tr ? 'Proje Çalışma Alanı' : 'Project Workspace'}
            className="surface-3d-elevated w-full sm:max-w-xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[var(--bg)] border border-[var(--bd)] overflow-hidden"
          >
            {/* Mobile Sheet Handle */}
            <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center shrink-0">
              <span className="w-10 h-1 rounded-full bg-[var(--bd)]" aria-hidden="true" />
            </div>

            {/* Header */}
            <div className="px-5 py-3.5 border-b border-[var(--bd)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${swatch.dot}`} />
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold text-[var(--tx)] truncate">
                    {tr ? 'Proje Çalışma Alanı' : 'Project Workspace'}
                  </h3>
                  <p className="text-[11.5px] text-[var(--mut)] truncate">
                    {tr
                      ? `${chatCount} sohbet bu proje kurallarını ve belgelerini paylaşır`
                      : `${chatCount} ${chatCount === 1 ? 'chat shares' : 'chats share'} these rules and docs`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={tr ? 'Kapat' : 'Close'}
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
                {/* Project Name & Color */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-7 space-y-1.5">
                    <label
                      htmlFor="project-name-input"
                      className="block text-[11.5px] font-medium text-[var(--mut)]"
                    >
                      {tr ? 'Proje adı' : 'Project name'}
                    </label>
                    <input
                      id="project-name-input"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={48}
                      required
                      placeholder={tr ? 'Örn. Mobil Uygulama Lansmanı' : 'e.g. Mobile App Launch'}
                      className="w-full h-10 px-3 rounded-xl bg-[var(--card)] border border-[var(--bd)] text-sm text-[var(--tx)] placeholder:text-[var(--mut)] outline-none focus:border-[var(--tx)]/40"
                    />
                  </div>
                  <div className="sm:col-span-5 space-y-1.5">
                    <span className="block text-[11.5px] font-medium text-[var(--mut)]">
                      {tr ? 'Renk' : 'Color'}
                    </span>
                    <div className="h-10 flex items-center gap-2">
                      {FOLDER_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setColor(c)}
                          aria-label={c}
                          className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                            FOLDER_COLOR_SWATCH[c].dot
                          } ${
                            color === c
                              ? 'ring-2 ring-offset-2 ring-offset-[var(--bg)] ring-[var(--tx)] scale-110'
                              : 'opacity-70 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Custom Project Rules / Instructions */}
                <div className="space-y-1.5 pt-1 border-t border-[var(--bd)]/75">
                  <div className="flex items-center justify-between pt-3">
                    <label
                      htmlFor="project-rules-input"
                      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--tx)]"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[var(--editorial-accent)]" />
                      <span>{tr ? 'Proje kuralları ve bağlam' : 'Project rules & context'}</span>
                    </label>
                    <span className="text-[11px] text-[var(--mut)] tabular-nums">
                      {instructions.length}/2000
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[var(--mut)] leading-relaxed">
                    {tr
                      ? 'Bu klasördeki her sohbette otomatik geçerli olur — her seferinde tekrar anlatmana gerek kalmaz.'
                      : 'Applied automatically to every chat in this folder so you never repeat project context.'}
                  </p>
                  <textarea
                    id="project-rules-input"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    maxLength={2000}
                    rows={4}
                    placeholder={
                      tr
                        ? 'Örn. Bu proje React + Tailwind ile yazılıyor. Kısa, doğrudan kod önerileri ver ve marka dilimizi sade tut...'
                        : 'e.g. This project uses React + TypeScript. Keep answers concise, cite our API spec, and follow our warm editorial tone...'
                    }
                    className="w-full p-3 rounded-xl bg-[var(--card)] border border-[var(--bd)] text-xs sm:text-[13px] leading-relaxed text-[var(--tx)] placeholder:text-[var(--mut)] outline-none focus:border-[var(--tx)]/40 resize-y min-h-[96px]"
                  />
                </div>

                {/* Persistent Reference Docs & Notes */}
                <div className="space-y-2.5 pt-3 border-t border-[var(--bd)]/75">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-medium text-[var(--tx)]">
                        {tr ? 'Kalıcı belgeler ve notlar' : 'Persistent docs & notes'}
                      </span>
                      <span className="text-[11px] text-[var(--mut)] tabular-nums">
                        {docs.length}/8
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".txt,.md,.json,.csv,.py,.js,.ts,.tsx,.jsx,.html,.css,.sql,.yml,.yaml"
                        multiple
                        onChange={(e) => void handleUploadFiles(e.target.files)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={docs.length >= 8}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-[var(--bd)] bg-[var(--card)] hover:bg-[var(--surf)] text-xs font-medium text-[var(--tx)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{tr ? 'Dosya yükle' : 'Upload file'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenAddNote}
                        disabled={docs.length >= 8 && !editingDocId}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[var(--surf)] hover:bg-[var(--bd)]/60 text-xs font-medium text-[var(--tx)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{tr ? 'Not ekle' : 'Add note'}</span>
                      </button>
                    </div>
                  </div>

                  {fileError && (
                    <p className="text-[11.5px] text-rose-600 dark:text-rose-400">{fileError}</p>
                  )}

                  {addingNote && (
                    <div className="p-3.5 rounded-xl bg-[var(--surf)] border border-[var(--bd)] space-y-2.5">
                      <input
                        type="text"
                        value={noteTitle}
                        onChange={(e) => setNoteTitle(e.target.value)}
                        maxLength={80}
                        placeholder={tr ? 'Belge veya not başlığı (örn. API Şeması)' : 'Doc or note title (e.g. API Schema)'}
                        className="w-full h-9 px-3 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none focus:border-[var(--tx)]/40"
                      />
                      <textarea
                        value={noteContent}
                        onChange={(e) => setNoteContent(e.target.value)}
                        maxLength={8000}
                        rows={4}
                        placeholder={
                          tr
                            ? 'Proje notunu, kısa spesifikasyonu veya sık kullandığın metni buraya yapıştır...'
                            : 'Paste your project brief, spec, style guide, or reference text here...'
                        }
                        className="w-full p-2.5 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-xs leading-relaxed text-[var(--tx)] placeholder:text-[var(--mut)] outline-none focus:border-[var(--tx)]/40 resize-y"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] text-[var(--mut)] tabular-nums">
                          {noteContent.length}/8000
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAddingNote(false);
                              setEditingDocId(null);
                            }}
                            className="h-8 px-3 rounded-lg text-xs text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                          >
                            {tr ? 'Vazgeç' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            onClick={handleCommitNote}
                            disabled={!noteTitle.trim() || !noteContent.trim()}
                            className="h-8 px-3 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-xs font-medium disabled:opacity-40 cursor-pointer"
                          >
                            {editingDocId ? (tr ? 'Güncelle' : 'Update') : tr ? 'Ekle' : 'Add'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {docs.length === 0 && !addingNote ? (
                    <div className="py-5 px-4 rounded-xl border border-dashed border-[var(--bd)] text-center text-xs text-[var(--mut)]">
                      {tr
                        ? 'Henüz belge yok. Proje notu ekle veya .md / .txt / kod dosyası yükle; bu klasördeki tüm sohbetler otomatik okuyacaktır.'
                        : 'No reference docs yet. Add a note or upload .md, .txt, or code files so every chat in this project can reference them.'}
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--bd)]/75 border border-[var(--bd)] rounded-xl overflow-hidden bg-[var(--card)]">
                      {docs.map((doc) => (
                        <div
                          key={doc.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-4 h-4 text-[var(--editorial-accent)] shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[var(--tx)] truncate">
                                {doc.name}
                              </div>
                              <div className="text-[11px] text-[var(--mut)] truncate">
                                {doc.content.length.toLocaleString(tr ? 'tr-TR' : 'en-US')}{' '}
                                {tr ? 'karakter' : 'chars'} · {doc.content.slice(0, 60)}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenEditNote(doc)}
                              aria-label={tr ? 'Düzenle' : 'Edit'}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveDoc(doc.id)}
                              aria-label={tr ? 'Sil' : 'Remove'}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-rose-500 hover:bg-[var(--surf)] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[var(--bd)] bg-[var(--surf)]/45 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] sm:min-h-[34px] px-4 rounded-xl text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                >
                  {tr ? 'Vazgeç' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={!name.trim() || saving}
                  className="btn-3d-primary min-h-[40px] sm:min-h-[34px] px-4 rounded-xl text-xs font-medium disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  {saving ? (tr ? 'Kaydediliyor...' : 'Saving...') : tr ? 'Projeyi kaydet' : 'Save project'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
