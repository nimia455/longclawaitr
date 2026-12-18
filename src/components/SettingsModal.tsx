import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  Pencil,
  Check,
  Sun,
  Moon,
  Globe,
  Terminal,
  Loader2,
  AlertCircle,
  Download,
  Keyboard,
  ShieldCheck,
} from 'lucide-react';
import { ConnectorsIcon } from './Icons';
import { AnimatePresence, motion } from 'motion/react';
import {
  LIQUID_EASE,
  MODAL_BACKDROP_ENTER,
  MODAL_BACKDROP_EXIT,
  MODAL_SHEET_ENTER,
  MODAL_SHEET_EXIT,
} from '../lib/motion';
import { User } from 'firebase/auth';
import { CustomSlashCommand, syncUserProfile, updateProfile } from '../lib/firebase';
import {
  getBuiltInCommands,
  getStarterCommandTemplates,
  normalizeCommandName,
} from '../lib/commands';
import { Language } from '../lib/i18n';
import { LegalDocType } from './LegalModal';
import { ApiUsageSection } from './ApiUsageSection';
import { CustomMedal, MedalId } from '../lib/medals';
import { MedalIconsRow } from './MedalIconsRow';
import { PWAInstallButton } from './PWAInstallButton';
import { downloadWindowsSetupExe } from '../lib/downloadWindowsSetup';

export type FontPreference =
  | 'auto'
  | 'tr-sans'
  | 'jakarta'
  | 'jakarta-playfair'
  | 'jakarta-fraunces'
  | 'jakarta-cormorant'
  | 'serif'
  | 'serif-lora'
  | 'serif-playfair'
  | 'serif-fraunces'
  | 'serif-baskerville'
  | 'serif-cormorant';

export const VALID_FONT_PREFERENCES: readonly FontPreference[] = [
  'auto',
  'tr-sans',
  'jakarta',
  'jakarta-playfair',
  'jakarta-fraunces',
  'jakarta-cormorant',
  'serif',
  'serif-lora',
  'serif-playfair',
  'serif-fraunces',
  'serif-baskerville',
  'serif-cormorant',
];

export type SettingsTab = 'profile' | 'commands' | 'usage' | 'general';

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: SettingsTab;
  user: User | null;
  lang: Language;
  theme: 'light' | 'dark';
  fontPref: FontPreference;
  customCommands: CustomSlashCommand[];
  workspaceConnected: boolean;
  workspaceEmail: string | null;
  onSaveCommand: (
    cmd: { id?: string; name: string; description: string; prompt: string }
  ) => Promise<void>;
  onDeleteCommand: (commandId: string) => Promise<void>;
  onToggleTheme: () => void;
  onChangeLang: (lang: Language) => void;
  onChangeFontPref: (pref: FontPreference) => void;
  onOpenConnectors: () => void;
  onProfileUpdated?: () => void;
  onExportAllChats?: () => void;
  chatCount?: number;
  userMedals?: MedalId[];
  userCustomMedals?: CustomMedal[];
  onOpenLegal?: (type: LegalDocType) => void;
  onClose: () => void;
}

export function SettingsModal({
  isOpen,
  initialTab = 'profile',
  user,
  lang,
  theme,
  fontPref,
  customCommands,
  workspaceConnected,
  workspaceEmail,
  onSaveCommand,
  onDeleteCommand,
  onToggleTheme,
  onChangeLang,
  onChangeFontPref,
  onOpenConnectors,
  onProfileUpdated,
  onExportAllChats,
  chatCount = 0,
  userMedals = [],
  userCustomMedals = [],
  onOpenLegal,
  onClose,
}: SettingsModalProps) {
  const isTr = lang === 'tr';

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [promptInput, setPromptInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Profile editor state
  const [profileName, setProfileName] = useState('');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
  const [avatarPreviewError, setAvatarPreviewError] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setFormError(null);
      setProfileError(null);
      setProfileSaved(null);

      let initialName = user?.displayName || '';
      let initialPhoto = user?.photoURL || '';
      if (!user) {
        try {
          initialName = localStorage.getItem('lc_guest_name') || '';
          initialPhoto = localStorage.getItem('lc_guest_photo') || '';
        } catch {}
      }
      setProfileName(initialName);
      setProfilePhotoUrl(initialPhoto);
      setAvatarPreviewError(false);
    }
  }, [isOpen, initialTab, user]);

  useEffect(() => {
    setAvatarPreviewError(false);
  }, [profilePhotoUrl]);

  const builtIns = getBuiltInCommands(lang);
  const starters = getStarterCommandTemplates(lang);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSaved(null);

    const trimmedName = profileName.trim();
    const trimmedPhoto = profilePhotoUrl.trim();

    if (!trimmedName) {
      setProfileError(
        isTr ? 'Lütfen bir görünen ad gir.' : 'Please enter a display name.'
      );
      return;
    }

    if (trimmedName.length > 100) {
      setProfileError(
        isTr
          ? 'Görünen ad en fazla 100 karakter olabilir.'
          : 'Display name can be at most 100 characters.'
      );
      return;
    }

    if (trimmedPhoto) {
      if (trimmedPhoto.length > 1000) {
        setProfileError(
          isTr
            ? 'Fotoğraf bağlantısı çok uzun.'
            : 'Photo URL is too long.'
        );
        return;
      }
      if (!/^https?:\/\/.+/i.test(trimmedPhoto)) {
        setProfileError(
          isTr
            ? 'Fotoğraf bağlantısı https:// ile başlamalı.'
            : 'Photo URL must start with https:// or http://.'
        );
        return;
      }
    }

    try {
      setSavingProfile(true);
      if (user) {
        await updateProfile(user, {
          displayName: trimmedName,
          photoURL: trimmedPhoto,
        });
        await syncUserProfile(user);
      } else {
        try {
          localStorage.setItem('lc_guest_name', trimmedName);
          if (trimmedPhoto) {
            localStorage.setItem('lc_guest_photo', trimmedPhoto);
          } else {
            localStorage.removeItem('lc_guest_photo');
          }
        } catch {}
      }
      onProfileUpdated?.();
      const label = isTr ? 'Profil güncellendi.' : 'Profile updated.';
      setProfileSaved(label);
      setTimeout(() => setProfileSaved((curr) => (curr === label ? null : curr)), 3000);
    } catch (err: any) {
      setProfileError(
        err?.message ||
          (isTr
            ? 'Profil güncellenemedi. Lütfen tekrar dene.'
            : 'Could not update profile. Please try again.')
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setNameInput('');
    setDescInput('');
    setPromptInput('');
    setFormError(null);
  };

  const handleStartEdit = (cmd: CustomSlashCommand) => {
    setEditingId(cmd.id);
    setNameInput(cmd.name);
    setDescInput(cmd.description || '');
    setPromptInput(cmd.prompt);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const normalized = normalizeCommandName(nameInput);
    const trimmedPrompt = promptInput.trim();
    const trimmedDesc = descInput.trim();

    if (!normalized) {
      setFormError(
        isTr
          ? 'Komut adı en az bir harf veya rakamla başlamalı (örn. email, ozet).'
          : 'Command name must start with a letter or number (e.g. email, standup).'
      );
      return;
    }

    if (!trimmedPrompt) {
      setFormError(
        isTr
          ? 'Bu komut çalıştığında ne yapılacağını yazmalısın.'
          : 'Add the instruction this command should run.'
      );
      return;
    }

    const duplicate = customCommands.find(
      (c) => c.name.toLowerCase() === normalized && c.id !== editingId
    );
    if (duplicate) {
      setFormError(
        isTr
          ? `/${normalized} adında bir komutun zaten var.`
          : `You already have a /${normalized} command.`
      );
      return;
    }

    try {
      setSaving(true);
      await onSaveCommand({
        id: editingId || undefined,
        name: normalized,
        description: trimmedDesc,
        prompt: trimmedPrompt,
      });
      const label = editingId
        ? isTr
          ? `/${normalized} güncellendi.`
          : `Updated /${normalized}.`
        : isTr
          ? `/${normalized} eklendi. Artık sohbette yazabilirsin.`
          : `Added /${normalized}. You can type it in chat now.`;
      resetForm();
      setSavedNotice(label);
      setTimeout(() => setSavedNotice((curr) => (curr === label ? null : curr)), 3000);
    } catch (err: any) {
      setFormError(
        err?.message ||
          (isTr ? 'Komut kaydedilemedi. Tekrar dene.' : 'Could not save command. Please try again.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAddStarter = async (tpl: {
    name: string;
    description: string;
    prompt: string;
  }) => {
    const exists = customCommands.some(
      (c) => c.name.toLowerCase() === tpl.name.toLowerCase()
    );
    if (exists) return;
    try {
      setSaving(true);
      await onSaveCommand(tpl);
      const label = isTr ? `/${tpl.name} eklendi.` : `Added /${tpl.name}.`;
      setSavedNotice(label);
      setTimeout(() => setSavedNotice((curr) => (curr === label ? null : curr)), 2600);
    } catch {
      // handled silently
    } finally {
      setSaving(false);
    }
  };

  const avatarInitial = (
    profileName.trim() ||
    user?.displayName ||
    user?.email ||
    'U'
  )[0].toUpperCase();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="settings-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: MODAL_BACKDROP_ENTER }}
          exit={{ opacity: 0, transition: MODAL_BACKDROP_EXIT }}
          className="fixed inset-0 z-[75] bg-black/52 dark:bg-black/68 flex items-center justify-center p-3 sm:p-6"
          onClick={onClose}
        >
          <motion.div
            key="settings-modal-sheet"
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: MODAL_SHEET_ENTER }}
            exit={{ opacity: 0, y: 8, scale: 0.985, transition: MODAL_SHEET_EXIT }}
            onClick={(e) => e.stopPropagation()}
            className="surface-3d-elevated w-full max-w-[740px] max-h-[86dvh] rounded-2xl flex flex-col overflow-hidden text-[var(--tx)]"
          >
            {/* Header */}
            <div className="px-5 sm:px-6 pt-5 pb-0 border-b border-[var(--bd)] shrink-0">
              <div className="flex items-center justify-between gap-3 pb-4">
                <div>
                  <h2 className="font-display text-2xl font-normal tracking-[-0.02em]">
                    {isTr ? 'Ayarlar' : 'Settings'}
                  </h2>
                  <p className="text-xs text-[var(--mut)] mt-0.5">
                    {isTr
                      ? 'Profilini, /komutlarını, API kullanımını ve çalışma alanını düzenle.'
                      : 'Customize your profile, /commands, API usage, and workspace.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={isTr ? 'Kapat' : 'Close'}
                  className="w-8.5 h-8.5 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Clean compositor-only active underline tabs */}
              <div className="flex items-center gap-5 sm:gap-6 text-xs font-medium overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'profile', label: isTr ? 'Profil' : 'Profile' },
                    { id: 'commands', label: isTr ? 'Komutlar (/)' : 'Commands (/)' },
                    { id: 'usage', label: isTr ? 'API Kullanımı' : 'API Usage' },
                    { id: 'general', label: isTr ? 'Genel' : 'General' },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative pb-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'text-[var(--tx)] font-semibold'
                          : 'text-[var(--mut)] hover:text-[var(--tx)]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--editorial-accent)] origin-center transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">
              <AnimatePresence mode="wait" initial={false}>
                {activeTab === 'profile' ? (
                  <motion.div
                    key="settings-profile-panel"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: LIQUID_EASE }}
                    className="space-y-6"
                  >
                    {/* User Profile Update Form */}
                    <form onSubmit={handleSaveProfile} className="space-y-4">
                      <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-xl bg-[var(--ac)] text-[var(--on)] flex items-center justify-center font-display font-bold text-base shrink-0 overflow-hidden ring-1 ring-[var(--bd)]">
                          {/^https?:\/\/.+/i.test(profilePhotoUrl.trim()) && !avatarPreviewError ? (
                            <img
                              src={profilePhotoUrl.trim()}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={() => setAvatarPreviewError(true)}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            avatarInitial
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-semibold truncate">
                              {profileName.trim() ||
                                user?.displayName ||
                                (isTr ? 'Profil bilgileri' : 'Your profile')}
                            </h3>
                            <MedalIconsRow
                              medals={userMedals}
                              customMedals={userCustomMedals}
                              lang={lang}
                              size="sm"
                            />
                          </div>
                          <p className="text-xs text-[var(--mut)] truncate mt-0.5">
                            {user?.email ||
                              (isTr
                                ? 'Misafir oturumu · Bu cihazda saklanır'
                                : 'Guest session · Saved on this device')}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[var(--mut)] mb-1">
                            {isTr ? 'Görünen ad' : 'Display name'}
                          </label>
                          <input
                            type="text"
                            value={profileName}
                            onChange={(e) => {
                              setProfileName(e.target.value);
                              if (profileError) setProfileError(null);
                            }}
                            placeholder={isTr ? 'Adın soyadın' : 'Your name'}
                            maxLength={100}
                            className="well-3d w-full rounded-lg px-3 h-9.5 outline-none text-sm text-[var(--tx)] placeholder:text-[var(--mut)]/65 focus:border-[var(--tx)]/45 transition-colors"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-[var(--mut)] mb-1">
                            {isTr
                              ? 'Profil fotoğrafı URL (isteğe bağlı)'
                              : 'Avatar photo URL (optional)'}
                          </label>
                          <input
                            type="url"
                            value={profilePhotoUrl}
                            onChange={(e) => {
                              setProfilePhotoUrl(e.target.value);
                              if (profileError) setProfileError(null);
                            }}
                            placeholder="https://..."
                            maxLength={1000}
                            className="well-3d w-full rounded-lg px-3 h-9.5 outline-none text-sm text-[var(--tx)] placeholder:text-[var(--mut)]/65 focus:border-[var(--tx)]/45 transition-colors"
                          />
                        </div>
                      </div>

                      {profileError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{profileError}</span>
                        </p>
                      )}

                      {profileSaved && (
                        <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>{profileSaved}</span>
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-3 pt-0.5">
                        <span className="text-[11px] text-[var(--mut)]">
                          {isTr
                            ? 'Kenar çubuğu ve karşılama mesajında görünür.'
                            : 'Shown in the sidebar and welcome greeting.'}
                        </span>
                        <button
                          type="submit"
                          disabled={savingProfile}
                          className="btn-3d-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45 shrink-0"
                        >
                          {savingProfile ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>{isTr ? 'Profili kaydet' : 'Save profile'}</span>
                        </button>
                      </div>
                    </form>
                  </motion.div>
                ) : activeTab === 'commands' ? (
                  <motion.div
                    key="settings-commands-panel"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: LIQUID_EASE }}
                    className="space-y-6"
                  >
                    {/* Add / Edit Command Form */}
                    <form onSubmit={handleSubmit} className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">
                          {editingId
                            ? isTr
                              ? 'Komutu düzenle'
                              : 'Edit command'
                            : isTr
                              ? 'Yeni komut ekle'
                              : 'Add a command'}
                        </h3>
                        {editingId && (
                          <button
                            type="button"
                            onClick={resetForm}
                            className="text-xs text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                          >
                            {isTr ? 'Vazgeç' : 'Cancel edit'}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[var(--mut)] mb-1">
                            {isTr ? 'Komut adı' : 'Command name'}
                          </label>
                          <div className="well-3d flex items-center rounded-lg px-3 h-9.5 focus-within:border-[var(--tx)]/45 transition-colors">
                            <span className="text-sm text-[var(--mut)] select-none mr-0.5">
                              /
                            </span>
                            <input
                              type="text"
                              value={nameInput}
                              onChange={(e) => {
                                setNameInput(e.target.value);
                                if (formError) setFormError(null);
                              }}
                              placeholder={isTr ? 'ornek-komut' : 'email'}
                              maxLength={32}
                              className="w-full bg-transparent border-0 outline-none text-sm text-[var(--tx)] placeholder:text-[var(--mut)]/65"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-[var(--mut)] mb-1">
                            {isTr ? 'Kısa açıklama (isteğe bağlı)' : 'Short description (optional)'}
                          </label>
                          <input
                            type="text"
                            value={descInput}
                            onChange={(e) => setDescInput(e.target.value)}
                            placeholder={
                              isTr
                                ? 'Örn. Kısa ve nazik bir e-posta yaz'
                                : 'e.g. Draft a concise reply'
                            }
                            maxLength={140}
                            className="well-3d w-full rounded-lg px-3 h-9.5 outline-none text-sm text-[var(--tx)] placeholder:text-[var(--mut)]/65 focus:border-[var(--tx)]/45 transition-colors"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-baseline justify-between gap-2 mb-1">
                          <label className="text-[11px] font-medium text-[var(--mut)]">
                            {isTr ? 'Komut yönergesi' : 'Prompt instruction'}
                          </label>
                          <span className="text-[11px] text-[var(--mut)]">
                            {isTr
                              ? 'Yazdığın metnin yerleşeceği yer için {input} kullanabilirsin'
                              : 'Use {input} where your message text should go'}
                          </span>
                        </div>
                        <textarea
                          rows={3}
                          value={promptInput}
                          onChange={(e) => {
                            setPromptInput(e.target.value);
                            if (formError) setFormError(null);
                          }}
                          placeholder={
                            isTr
                              ? 'Şu notlara göre kısa ve net bir e-posta taslağı hazırla:\n{input}'
                              : 'Write a clear, concise email based on these notes:\n{input}'
                          }
                          maxLength={2000}
                          className="well-3d w-full rounded-lg px-3 py-2.5 outline-none text-sm leading-relaxed text-[var(--tx)] placeholder:text-[var(--mut)]/65 resize-none focus:border-[var(--tx)]/45 transition-colors"
                        />
                      </div>

                      {formError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{formError}</p>
                      )}

                      {savedNotice && (
                        <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5" />
                          <span>{savedNotice}</span>
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-3 pt-0.5">
                        <span className="text-[11px] text-[var(--mut)]">
                          {nameInput.trim()
                            ? `${isTr ? 'Önizleme:' : 'Trigger:'} /${normalizeCommandName(nameInput) || '...'}`
                            : isTr
                              ? 'Sohbette / yazarak komut menüsünü açabilirsin.'
                              : 'Type / in the chat bar to use any command.'}
                        </span>
                        <button
                          type="submit"
                          disabled={saving}
                          className="btn-3d-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45"
                        >
                          {editingId ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>{isTr ? 'Değişiklikleri kaydet' : 'Save changes'}</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" />
                              <span>{isTr ? 'Komut ekle' : 'Add command'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </form>

                    {/* Custom Commands List */}
                    <div className="pt-5 border-t border-[var(--bd)] space-y-3">
                      <div className="flex items-baseline justify-between">
                        <h3 className="text-sm font-semibold">
                          {isTr ? 'Senin komutların' : 'Your commands'}
                        </h3>
                        <span className="text-[11px] tabular-nums text-[var(--mut)]">
                          {customCommands.length}
                        </span>
                      </div>

                      {customCommands.length === 0 ? (
                        <div className="space-y-3">
                          <p className="text-xs text-[var(--mut)] leading-relaxed">
                            {isTr
                              ? 'Henüz özel bir komutun yok. Yukarıdan kendi komutunu ekleyebilir veya şu örneklerden biriyle başlayabilirsin:'
                              : 'No custom commands yet. Create one above, or add a quick starter:'}
                          </p>
                          <div className="divide-y divide-[var(--bd)]/75 border-y border-[var(--bd)]/75">
                            {starters.map((tpl) => (
                              <div
                                key={tpl.name}
                                className="py-2.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <span className="text-xs font-semibold text-[var(--tx)]">
                                    /{tpl.name}
                                  </span>
                                  <p className="text-xs text-[var(--mut)] truncate mt-0.5">
                                    {tpl.description}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => void handleQuickAddStarter(tpl)}
                                  className="btn-3d-soft px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer"
                                >
                                  {isTr ? 'Ekle' : 'Add'}
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="divide-y divide-[var(--bd)]/80 border-y border-[var(--bd)]/80">
                          {customCommands.map((cmd) => (
                            <div
                              key={cmd.id}
                              className="py-3 flex items-start justify-between gap-3 group"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline gap-2 flex-wrap">
                                  <span className="text-xs font-semibold text-[var(--tx)]">
                                    /{cmd.name}
                                  </span>
                                  {cmd.description && (
                                    <span className="text-xs text-[var(--mut)]">
                                      {cmd.description}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[var(--mut)]/85 mt-1 line-clamp-2 leading-relaxed">
                                  {cmd.prompt}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(cmd)}
                                  title={isTr ? 'Düzenle' : 'Edit'}
                                  className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingId === cmd.id) resetForm();
                                    void onDeleteCommand(cmd.id);
                                  }}
                                  title={isTr ? 'Sil' : 'Delete'}
                                  className="p-1.5 rounded-lg text-[var(--mut)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-[var(--surf)] transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Built-in Commands Reference */}
                    <div className="pt-5 border-t border-[var(--bd)] space-y-2.5">
                      <div className="flex items-center gap-2">
                        <Terminal className="w-3.5 h-3.5 text-[var(--mut)]" />
                        <h3 className="text-xs font-semibold text-[var(--mut)]">
                          {isTr ? 'Hazır komutlar' : 'Built-in commands'}
                        </h3>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 pt-1">
                        {builtIns.map((cmd) => (
                          <div
                            key={cmd.id}
                            className="flex items-baseline justify-between gap-3 py-1.5 border-b border-[var(--bd)]/55 text-xs"
                          >
                            <span className="font-medium text-[var(--tx)] shrink-0">
                              /{cmd.name}
                            </span>
                            <span className="text-[var(--mut)] truncate text-right">
                              {cmd.description}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                ) : activeTab === 'usage' ? (
                  <motion.div
                    key="settings-usage-panel"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: LIQUID_EASE }}
                  >
                    <ApiUsageSection lang={lang} active={isOpen && activeTab === 'usage'} />
                  </motion.div>
                ) : (
                  <motion.div
                    key="settings-general-panel"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: LIQUID_EASE }}
                    className="divide-y divide-[var(--bd)]/80"
                  >
                    {/* Appearance */}
                    <div className="py-4 first:pt-0 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium">
                          {isTr ? 'Görünüm' : 'Appearance'}
                        </p>
                        <p className="text-xs text-[var(--mut)] mt-0.5">
                          {theme === 'dark'
                            ? isTr
                              ? 'Koyu tema etkin'
                              : 'Dark theme active'
                            : isTr
                              ? 'Açık tema etkin'
                              : 'Light theme active'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onToggleTheme}
                        className="btn-3d-soft inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        {theme === 'dark' ? (
                          <>
                            <Sun className="w-3.5 h-3.5" />
                            <span>{isTr ? 'Açık tema' : 'Switch to light'}</span>
                          </>
                        ) : (
                          <>
                            <Moon className="w-3.5 h-3.5" />
                            <span>{isTr ? 'Koyu tema' : 'Switch to dark'}</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Language */}
                    <div className="py-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium">
                          {isTr ? 'Dil' : 'Language'}
                        </p>
                        <p className="text-xs text-[var(--mut)] mt-0.5">
                          {isTr
                            ? 'Arayüz ve hazır komut açıklamaları'
                            : 'Interface and built-in command labels'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onChangeLang(lang === 'tr' ? 'en' : 'tr')}
                        className="btn-3d-soft inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>{lang === 'tr' ? 'Switch to English' : 'Türkçeye geç'}</span>
                      </button>
                    </div>

                    {/* Typography Selector — Curated Jakarta & Serif Library */}
                    <div className="py-4 space-y-3">
                      <div>
                        <p className="text-sm font-medium">
                          {isTr ? 'Yazı tipi ve eşleştirmeler' : 'Typography & font pairings'}
                        </p>
                        <p className="text-xs text-[var(--mut)] mt-0.5">
                          {isTr
                            ? 'Jakarta modern arayüz eşleştirmeleri ve editoryal Serif aileleri (Türkçe tam uyumlu)'
                            : 'Plus Jakarta Sans pairings and editorial Serif families with live specimen previews'}
                        </p>
                      </div>

                      {(() => {
                        const normalizedPref: FontPreference =
                          fontPref === 'tr-sans' ? 'jakarta' : fontPref;

                        const fontGroups: Array<{
                          title: string;
                          items: Array<{
                            id: FontPreference;
                            label: string;
                            meta: string;
                            displayFamily: string;
                            uiFamily: string;
                          }>;
                        }> = [
                          {
                            title: isTr ? 'Jakarta & Modern Eşleştirmeler' : 'Jakarta & Editorial Pairings',
                            items: [
                              {
                                id: 'auto',
                                label: isTr ? 'Jakarta + Source Serif' : 'Jakarta + Source Serif',
                                meta: isTr ? 'Varsayılan editoryal' : 'Default editorial',
                                displayFamily: "'Source Serif 4', Georgia, serif",
                                uiFamily: "'Plus Jakarta Sans', sans-serif",
                              },
                              {
                                id: 'jakarta',
                                label: 'Plus Jakarta Sans',
                                meta: isTr ? 'Saf geometrik sans' : 'Pure geometric sans',
                                displayFamily: "'Plus Jakarta Sans', sans-serif",
                                uiFamily: "'Plus Jakarta Sans', sans-serif",
                              },
                              {
                                id: 'jakarta-playfair',
                                label: 'Jakarta + Playfair',
                                meta: isTr ? 'Yüksek kontrastlı başlık' : 'High-contrast editorial',
                                displayFamily: "'Playfair Display', Georgia, serif",
                                uiFamily: "'Plus Jakarta Sans', sans-serif",
                              },
                              {
                                id: 'jakarta-fraunces',
                                label: 'Jakarta + Fraunces',
                                meta: isTr ? 'Sıcak yumuşak serif' : 'Warm soft display',
                                displayFamily: "'Fraunces', Georgia, serif",
                                uiFamily: "'Plus Jakarta Sans', sans-serif",
                              },
                              {
                                id: 'jakarta-cormorant',
                                label: 'Jakarta + Cormorant',
                                meta: isTr ? 'Klasik galeri başlık' : 'Classical gallery head',
                                displayFamily: "'Cormorant Garamond', Georgia, serif",
                                uiFamily: "'Plus Jakarta Sans', sans-serif",
                              },
                            ],
                          },
                          {
                            title: isTr ? 'Serif Koleksiyonu' : 'Serif Collection',
                            items: [
                              {
                                id: 'serif',
                                label: 'Source Serif 4',
                                meta: isTr ? 'Dengeli okuma serifi' : 'Balanced reading serif',
                                displayFamily: "'Source Serif 4', Georgia, serif",
                                uiFamily: "'Source Serif 4', Georgia, serif",
                              },
                              {
                                id: 'serif-lora',
                                label: 'Lora',
                                meta: isTr ? 'Çağdaş kitap serifi' : 'Contemporary book serif',
                                displayFamily: "'Lora', Georgia, serif",
                                uiFamily: "'Lora', Georgia, serif",
                              },
                              {
                                id: 'serif-playfair',
                                label: 'Playfair + Lora',
                                meta: isTr ? 'Dergi başlık & gövde' : 'Magazine head & prose',
                                displayFamily: "'Playfair Display', Georgia, serif",
                                uiFamily: "'Lora', Georgia, serif",
                              },
                              {
                                id: 'serif-fraunces',
                                label: 'Fraunces + Source',
                                meta: isTr ? 'Yumuşak editoryal' : 'Soft expressive editorial',
                                displayFamily: "'Fraunces', Georgia, serif",
                                uiFamily: "'Source Serif 4', Georgia, serif",
                              },
                              {
                                id: 'serif-baskerville',
                                label: 'Libre Baskerville',
                                meta: isTr ? 'Klasik edebi serif' : 'Classic literary serif',
                                displayFamily: "'Libre Baskerville', Georgia, serif",
                                uiFamily: "'Libre Baskerville', Georgia, serif",
                              },
                              {
                                id: 'serif-cormorant',
                                label: 'Cormorant + Lora',
                                meta: isTr ? 'İnce klasik serif' : 'Refined classical serif',
                                displayFamily: "'Cormorant Garamond', Georgia, serif",
                                uiFamily: "'Lora', Georgia, serif",
                              },
                            ],
                          },
                        ];

                        return (
                          <div className="space-y-3.5">
                            {fontGroups.map((group) => (
                              <div key={group.title} className="space-y-2">
                                <p className="text-[11px] font-medium text-[var(--mut)]">
                                  {group.title}
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {group.items.map((opt) => {
                                    const active = normalizedPref === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => onChangeFontPref(opt.id)}
                                        className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                          active
                                            ? 'border-[var(--editorial-accent)] bg-[var(--surf)] text-[var(--tx)]'
                                            : 'border-[var(--bd)] bg-[var(--card)] hover:bg-[var(--surf)]/65 text-[var(--tx)]'
                                        }`}
                                      >
                                        <div className="min-w-0">
                                          <div
                                            className="text-[13px] font-semibold leading-tight truncate"
                                            style={{ fontFamily: opt.uiFamily }}
                                          >
                                            {opt.label}
                                          </div>
                                          <div className="text-[11px] text-[var(--mut)] truncate mt-0.5">
                                            {opt.meta}
                                          </div>
                                        </div>
                                        <span
                                          className="text-lg font-semibold leading-none shrink-0 text-[var(--tx)]/85"
                                          style={{ fontFamily: opt.displayFamily }}
                                          aria-hidden="true"
                                        >
                                          Aa
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Connectors */}
                    <div className="py-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {isTr ? 'Google Workspace bağlayıcıları' : 'Google Workspace connectors'}
                        </p>
                        <p
                          className={`text-xs mt-0.5 truncate ${
                            workspaceConnected
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : 'text-[var(--mut)]'
                          }`}
                        >
                          {workspaceConnected
                            ? workspaceEmail || (isTr ? 'Bağlı' : 'Connected')
                            : isTr
                              ? 'Gmail, Takvim, Drive, Dokümanlar ve Görevler'
                              : 'Gmail, Calendar, Drive, Docs, and Tasks'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenConnectors();
                        }}
                        className="btn-3d-soft inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium shrink-0 cursor-pointer"
                      >
                        <ConnectorsIcon className="w-3.5 h-3.5" />
                        <span>{isTr ? 'Yönet' : 'Manage'}</span>
                      </button>
                    </div>

                    {/* PC & Android App Downloads */}
                    <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {isTr ? 'PC ve Android Uygulaması' : 'PC & Android App'}
                        </p>
                        <p className="text-xs text-[var(--mut)] mt-0.5">
                          {isTr
                            ? 'Longclaw’ı Windows/Mac/Linux bilgisayarına veya Android telefonuna kur.'
                            : 'Install Longclaw on Windows/macOS/Linux PC or your Android device.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            void downloadWindowsSetupExe();
                          }}
                          className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{isTr ? 'PC Kur (.exe)' : 'PC Setup (.exe)'}</span>
                        </button>
                        <PWAInstallButton
                          lang={lang}
                          variant="soft"
                          showInstalledLabel
                        />
                      </div>
                    </div>

                    {/* Account summary */}
                    {user && (
                      <div className="py-4 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">
                            {isTr ? 'Hesap' : 'Account'}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5 min-w-0 flex-wrap">
                            <p className="text-xs text-[var(--mut)] truncate">
                              {user.displayName ? `${user.displayName} · ` : ''}
                              {user.email || ''}
                            </p>
                            <MedalIconsRow
                              medals={userMedals}
                              customMedals={userCustomMedals}
                              lang={lang}
                              size="xs"
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('profile')}
                          className="btn-3d-soft px-3.5 py-1.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer"
                        >
                          {isTr ? 'Profili düzenle' : 'Edit profile'}
                        </button>
                      </div>
                    )}

                    {/* Export All Chats Backup */}
                    {onExportAllChats && (
                      <div className="py-4 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">
                            {isTr ? 'Veri yedeği' : 'Data backup'}
                          </p>
                          <p className="text-xs text-[var(--mut)] mt-0.5">
                            {isTr
                              ? `Tüm sohbetlerini (${chatCount}) JSON dosyası olarak indir.`
                              : `Download all saved chats (${chatCount}) as a portable JSON file.`}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={chatCount === 0}
                          onClick={onExportAllChats}
                          className="btn-3d-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{isTr ? 'Dışa aktar' : 'Export JSON'}</span>
                        </button>
                      </div>
                    )}

                    {/* Keyboard Shortcuts */}
                    <div className="py-4 space-y-2.5">
                      <div className="flex items-center gap-2">
                        <Keyboard className="w-3.5 h-3.5 text-[var(--mut)]" />
                        <p className="text-sm font-medium">
                          {isTr ? 'Klavye kısayolları' : 'Keyboard shortcuts'}
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                        {(
                          [
                            {
                              label: isTr ? 'Yeni sohbet' : 'New chat',
                              keys: '⌘ / Ctrl + K',
                            },
                            {
                              label: isTr ? 'Kenar çubuğunu aç/kapat' : 'Toggle sidebar',
                              keys: '⌘ / Ctrl + B',
                            },
                            {
                              label: isTr ? 'Komut menüsü' : 'Slash commands',
                              keys: '/',
                            },
                            {
                              label: isTr ? 'Pencereyi kapat' : 'Close dialog',
                              keys: 'Esc',
                            },
                          ] as const
                        ).map((item) => (
                          <div
                            key={item.keys}
                            className="flex items-center justify-between gap-3 py-1"
                          >
                            <span className="text-[var(--mut)]">{item.label}</span>
                            <kbd className="px-2 py-0.5 rounded-md border border-[var(--bd)] bg-[var(--surf)] font-sans tabular-nums font-medium text-[11px] text-[var(--tx)] shrink-0">
                              {item.keys}
                            </kbd>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Legal & Privacy */}
                    {onOpenLegal && (
                      <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-3.5 h-3.5 text-[var(--mut)]" />
                          <p className="text-sm font-medium">
                            {isTr ? 'Yasal ve gizlilik' : 'Legal & privacy'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenLegal('gizlilik');
                            }}
                            className="text-[var(--mut)] hover:text-[var(--tx)] underline underline-offset-4 cursor-pointer"
                          >
                            {isTr ? 'Gizlilik Politikası' : 'Privacy Policy'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenLegal('sartlar');
                            }}
                            className="text-[var(--mut)] hover:text-[var(--tx)] underline underline-offset-4 cursor-pointer"
                          >
                            {isTr ? 'Kullanım Şartları' : 'Terms of Use'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenLegal('kvkk');
                            }}
                            className="text-[var(--mut)] hover:text-[var(--tx)] underline underline-offset-4 cursor-pointer"
                          >
                            KVKK
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
