import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Palette,
  Pencil,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CommunityArtAspect,
  CommunityArtCategory,
  CommunityArtItem,
  deleteCommunityArt,
  saveCommunityArt,
  subscribeToCommunityArt,
} from '../lib/firebase';
import { Language as Lang } from '../lib/i18n';

interface CommunityArtPageProps {
  lang: Lang;
  user: User | null;
  isAdminUser: boolean;
  openComposerSignal?: number;
  onBack: () => void;
  onOpenAuth: (mode?: 'in' | 'up') => void;
  onStartChat: () => void;
}

const CATEGORIES: { id: 'all' | CommunityArtCategory; en: string; tr: string }[] = [
  { id: 'all', en: 'All works', tr: 'Tüm eserler' },
  { id: 'fanart', en: 'Fan Art', tr: 'Hayran Sanatı' },
  { id: 'illustration', en: 'Illustration', tr: 'İllüstrasyon' },
  { id: 'concept', en: 'Concept', tr: 'Konsept' },
  { id: 'pixel', en: 'Pixel Art', tr: 'Piksel Sanat' },
  { id: '3d', en: '3D', tr: '3D' },
  { id: 'poster', en: 'Poster', tr: 'Poster' },
  { id: 'other', en: 'Other', tr: 'Diğer' },
];

const ASPECT_OPTIONS: { id: CommunityArtAspect; en: string; tr: string }[] = [
  { id: 'portrait', en: 'Portrait', tr: 'Dikey' },
  { id: 'landscape', en: 'Landscape', tr: 'Yatay' },
  { id: 'square', en: 'Square', tr: 'Kare' },
  { id: 'wide', en: 'Wide', tr: 'Geniş' },
];

const MAX_DATA_URL_CHARS = 440_000;

function detectAspect(width: number, height: number): CommunityArtAspect {
  if (!width || !height) return 'landscape';
  const ratio = width / height;
  if (ratio < 0.85) return 'portrait';
  if (ratio > 1.62) return 'wide';
  if (ratio > 1.15) return 'landscape';
  return 'square';
}

function getCategoryLabel(category: CommunityArtCategory, lang: Lang): string {
  const found = CATEGORIES.find((c) => c.id === category);
  if (!found) return lang === 'tr' ? 'Hayran Sanatı' : 'Fan Art';
  return lang === 'tr' ? found.tr : found.en;
}

function formatArtDate(ts: any, lang: Lang): string {
  let ms = 0;
  if (typeof ts === 'number') ms = ts;
  else if (typeof ts?.toMillis === 'function') ms = ts.toMillis();
  else if (typeof ts?.seconds === 'number') ms = ts.seconds * 1000;
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
      month: 'short',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

async function compressImageFile(
  file: File
): Promise<{ dataUrl: string; aspectRatio: CommunityArtAspect; kb: number }> {
  const isGif = file.type === 'image/gif';

  // Preserve small animated GIFs directly if they already fit comfortably
  if (isGif) {
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
    if (rawDataUrl.length <= MAX_DATA_URL_CHARS) {
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve({ w: 1200, h: 900 });
        img.src = rawDataUrl;
      });
      return {
        dataUrl: rawDataUrl,
        aspectRatio: detectAspect(dims.w, dims.h),
        kb: Math.max(1, Math.round((rawDataUrl.length * 0.75) / 1024)),
      };
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    const aspectRatio = detectAspect(img.naturalWidth, img.naturalHeight);
    const maxEdges = [1400, 1200, 980, 760];
    const qualities = [0.84, 0.76, 0.68, 0.58, 0.48];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');

    let bestDataUrl = '';
    for (const maxEdge of maxEdges) {
      const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
      const targetH = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const q of qualities) {
        const webpCandidate = canvas.toDataURL('image/webp', q);
        const candidate = webpCandidate.startsWith('data:image/webp;base64,')
          ? webpCandidate
          : canvas.toDataURL('image/jpeg', q);
        bestDataUrl = candidate;
        if (candidate.length <= MAX_DATA_URL_CHARS) {
          return {
            dataUrl: candidate,
            aspectRatio,
            kb: Math.max(1, Math.round((candidate.length * 0.75) / 1024)),
          };
        }
      }
    }

    if (bestDataUrl.length <= 580_000) {
      return {
        dataUrl: bestDataUrl,
        aspectRatio,
        kb: Math.max(1, Math.round((bestDataUrl.length * 0.75) / 1024)),
      };
    }

    throw new Error('Image is still too large after compression. Try a smaller file or an https:// image URL.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface ArtImageFrameProps {
  src: string;
  alt: string;
  aspectRatio: CommunityArtAspect;
  className?: string;
  imgClassName?: string;
  fallbackLabel: string;
}

const ArtImageFrame: React.FC<ArtImageFrameProps> = ({
  src,
  alt,
  aspectRatio,
  className = '',
  imgClassName = '',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const fallbackAspectClass =
    aspectRatio === 'portrait'
      ? 'aspect-[3/4]'
      : aspectRatio === 'square'
      ? 'aspect-square'
      : aspectRatio === 'wide'
      ? 'aspect-[16/9]'
      : 'aspect-[4/3]';

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-[var(--surf)] text-[var(--mut)] ${fallbackAspectClass} ${className}`}
      >
        <ImageIcon className="w-6 h-6 opacity-50" />
        <span className="text-[12px] font-medium px-4 text-center">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={imgClassName}
    />
  );
};

export const CommunityArtPage: React.FC<CommunityArtPageProps> = ({
  lang,
  user,
  isAdminUser,
  openComposerSignal = 0,
  onBack,
  onOpenAuth,
  onStartChat,
}) => {
  const tr = lang === 'tr';
  const [artworks, setArtworks] = useState<CommunityArtItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeCategory, setActiveCategory] = useState<'all' | CommunityArtCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add / Edit Composer Modal State (triggered by Ctrl+G+R or Admin Edit)
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingArtId, setEditingArtId] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<'upload' | 'url'>('upload');
  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState('');
  const [artistHandle, setArtistHandle] = useState('');
  const [artistLink, setArtistLink] = useState('');
  const [category, setCategory] = useState<CommunityArtCategory>('fanart');
  const [aspectRatio, setAspectRatio] = useState<CommunityArtAspect>('landscape');
  const [caption, setCaption] = useState('');
  const [featured, setFeatured] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageKb, setImageKb] = useState<number | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastHandledSignalRef = useRef<number>(0);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeToCommunityArt(
      (items) => {
        setArtworks(items);
        setLoading(false);
      },
      () => {
        setLoadError(
          tr
            ? 'Topluluk galerisi şu anda yüklenemedi.'
            : 'Could not load the community gallery right now.'
        );
        setLoading(false);
      }
    );
    return () => unsub();
  }, [tr]);

  const resetComposer = () => {
    setEditingArtId(null);
    setInputMode('upload');
    setTitle('');
    setArtistName('');
    setArtistHandle('');
    setArtistLink('');
    setCategory('fanart');
    setAspectRatio('landscape');
    setCaption('');
    setFeatured(false);
    setImageUrl('');
    setImageKb(null);
    setFormError(null);
    setProcessingImage(false);
    setDraggingOver(false);
  };

  const openNewComposer = () => {
    resetComposer();
    setComposerOpen(true);
  };

  const openEditComposer = (art: CommunityArtItem) => {
    setEditingArtId(art.id);
    setInputMode(art.imageUrl.startsWith('data:image/') ? 'upload' : 'url');
    setTitle(art.title);
    setArtistName(art.artistName);
    setArtistHandle(art.artistHandle || '');
    setArtistLink(art.artistLink || '');
    setCategory(art.category);
    setAspectRatio(art.aspectRatio);
    setCaption(art.caption || '');
    setFeatured(!!art.featured);
    setImageUrl(art.imageUrl);
    setImageKb(
      art.imageUrl.startsWith('data:image/')
        ? Math.max(1, Math.round((art.imageUrl.length * 0.75) / 1024))
        : null
    );
    setFormError(null);
    setComposerOpen(true);
  };

  // Open the composer when Ctrl + G + R signal fires from App
  useEffect(() => {
    if (openComposerSignal > 0 && openComposerSignal !== lastHandledSignalRef.current) {
      lastHandledSignalRef.current = openComposerSignal;
      openNewComposer();
    }
  }, [openComposerSignal]);

  // Auto-hide toast
  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const filteredArtworks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return artworks.filter((art) => {
      if (activeCategory !== 'all' && art.category !== activeCategory) return false;
      if (!q) return true;
      const haystack = `${art.title} ${art.artistName} ${art.artistHandle || ''} ${art.caption || ''} ${art.category}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [artworks, activeCategory, searchQuery]);

  const uniqueArtistCount = useMemo(() => {
    const names = new Set(
      artworks.map((a) => a.artistName.trim().toLowerCase()).filter(Boolean)
    );
    return names.size;
  }, [artworks]);

  const featuredSpotlight = useMemo(() => {
    if (activeCategory !== 'all' || searchQuery.trim()) return null;
    return filteredArtworks.find((a) => a.featured) || null;
  }, [filteredArtworks, activeCategory, searchQuery]);

  const galleryGridItems = useMemo(() => {
    if (!featuredSpotlight) return filteredArtworks;
    return filteredArtworks.filter((a) => a.id !== featuredSpotlight.id);
  }, [filteredArtworks, featuredSpotlight]);

  const lightboxIndex = useMemo(() => {
    if (!lightboxId) return -1;
    return filteredArtworks.findIndex((a) => a.id === lightboxId);
  }, [filteredArtworks, lightboxId]);

  const activeLightboxArt = lightboxIndex >= 0 ? filteredArtworks[lightboxIndex] : null;

  // Lightbox & modal Escape / arrow navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (composerOpen) {
        if (e.key === 'Escape' && !saving) {
          setComposerOpen(false);
        }
        return;
      }
      if (!activeLightboxArt) return;
      if (e.key === 'Escape') {
        setLightboxId(null);
      } else if (e.key === 'ArrowRight' && filteredArtworks.length > 1) {
        const nextIdx = (lightboxIndex + 1) % filteredArtworks.length;
        setLightboxId(filteredArtworks[nextIdx].id);
      } else if (e.key === 'ArrowLeft' && filteredArtworks.length > 1) {
        const prevIdx = (lightboxIndex - 1 + filteredArtworks.length) % filteredArtworks.length;
        setLightboxId(filteredArtworks[prevIdx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [composerOpen, saving, activeLightboxArt, filteredArtworks, lightboxIndex]);

  const handleImageFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError(
        tr ? 'Lütfen bir görsel dosyası seçin (PNG, JPG, WebP veya GIF).' : 'Please choose an image file (PNG, JPG, WebP, or GIF).'
      );
      return;
    }
    setFormError(null);
    setProcessingImage(true);
    try {
      const result = await compressImageFile(file);
      setImageUrl(result.dataUrl);
      setAspectRatio(result.aspectRatio);
      setImageKb(result.kb);
      setInputMode('upload');
    } catch (err: any) {
      setFormError(
        err?.message ||
          (tr ? 'Görsel işlenemedi. Farklı bir dosya deneyin.' : 'Could not process image. Try a smaller file.')
      );
    } finally {
      setProcessingImage(false);
    }
  };

  const handleModalPaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void handleImageFile(file);
          return;
        }
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminUser || !user) return;
    setFormError(null);

    const trimmedTitle = title.trim();
    const trimmedArtist = artistName.trim();
    const trimmedImage = imageUrl.trim();

    if (!trimmedTitle) {
      setFormError(tr ? 'Lütfen eser için bir başlık girin.' : 'Please enter a title for the artwork.');
      return;
    }
    if (!trimmedArtist) {
      setFormError(tr ? 'Lütfen eseri kimin yaptığını yazın.' : 'Please enter who made this artwork.');
      return;
    }
    if (!trimmedImage) {
      setFormError(
        tr ? 'Lütfen bir görsel yükleyin veya https:// görsel bağlantısı ekleyin.' : 'Please upload an artwork image or paste an https:// image URL.'
      );
      return;
    }
    if (
      !/^(https:\/\/|data:image\/(jpeg|jpg|png|webp|gif);base64,)/i.test(trimmedImage)
    ) {
      setFormError(
        tr
          ? 'Görsel bağlantısı https:// ile başlamalı veya yüklenen bir görsel olmalıdır.'
          : 'Image must be a valid https:// URL or an uploaded image.'
      );
      return;
    }

    setSaving(true);
    try {
      const isNew = !editingArtId;
      const artId =
        editingArtId || `art_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      await saveCommunityArt(
        {
          id: artId,
          title: trimmedTitle,
          artistName: trimmedArtist,
          artistHandle: artistHandle.trim(),
          artistLink: artistLink.trim(),
          category,
          caption: caption.trim(),
          imageUrl: trimmedImage,
          aspectRatio,
          featured,
        },
        isNew,
        user.uid
      );
      setComposerOpen(false);
      resetComposer();
      setToastMessage(
        isNew
          ? tr
            ? `"${trimmedTitle}" (${trimmedArtist}) galeriye eklendi.`
            : `Published "${trimmedTitle}" by ${trimmedArtist}.`
          : tr
          ? `"${trimmedTitle}" güncellendi.`
          : `Updated "${trimmedTitle}".`
      );
    } catch (err: any) {
      let msg = err?.message || '';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {
        // Plain error message
      }
      setFormError(
        msg ||
          (tr
            ? 'Eser kaydedilemedi. Lütfen bilgileri kontrol edip tekrar deneyin.'
            : 'Could not save artwork. Please check the fields and try again.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (art: CommunityArtItem) => {
    if (!isAdminUser) return;
    if (confirmDeleteId !== art.id) {
      setConfirmDeleteId(art.id);
      return;
    }
    setDeletingId(art.id);
    try {
      await deleteCommunityArt(art.id);
      if (lightboxId === art.id) setLightboxId(null);
      setConfirmDeleteId(null);
      setToastMessage(
        tr ? `"${art.title}" galeriden kaldırıldı.` : `Removed "${art.title}" from the gallery.`
      );
    } catch {
      setToastMessage(
        tr ? 'Eser silinemedi.' : 'Could not delete artwork.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleDownloadArt = (art: CommunityArtItem) => {
    const a = document.createElement('a');
    a.href = art.imageUrl;
    const safeSlug = `${art.title}-${art.artistName}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    a.download = `${safeSlug || 'longclaw-community-art'}.webp`;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const renderArtistCredit = (art: CommunityArtItem, size: 'sm' | 'lg' = 'sm') => {
    const textSize = size === 'lg' ? 'text-[15px]' : 'text-[13.5px]';
    const handleSize = size === 'lg' ? 'text-[13px]' : 'text-[12px]';
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className={`${textSize} text-[var(--mut)]`}>
          {tr ? (
            <>
              <span className="font-semibold text-[var(--tx)]">{art.artistName}</span>{' '}
              tarafından yapıldı
            </>
          ) : (
            <>
              Made by <span className="font-semibold text-[var(--tx)]">{art.artistName}</span>
            </>
          )}
        </span>
        {art.artistHandle && (
          <span className={`${handleSize} text-[var(--mut)] opacity-80`}>{art.artistHandle}</span>
        )}
        {art.artistLink && (
          <a
            href={art.artistLink}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--editorial-accent)] hover:underline underline-offset-4"
          >
            {tr ? 'Sanatçı' : 'Artist'}
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    );
  };

  return (
    <div className="w-full max-w-[1160px] mx-auto px-5 sm:px-8 pt-6 sm:pt-10 pb-24">
      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[var(--tx)] text-[var(--bg)] text-[13px] font-medium shadow-lg"
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Back Navigation */}
      <div className="flex items-center justify-between gap-4 mb-10">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-[13.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{tr ? 'Longclaw Ana Sayfa' : 'Back to Longclaw'}</span>
        </button>

        {!loading && artworks.length > 0 && (
          <div className="text-[13px] text-[var(--mut)] tabular-nums">
            {tr
              ? `${artworks.length} eser · ${uniqueArtistCount} sanatçı`
              : `${artworks.length} ${artworks.length === 1 ? 'artwork' : 'artworks'} · ${uniqueArtistCount} ${uniqueArtistCount === 1 ? 'artist' : 'artists'}`}
          </div>
        )}
      </div>

      {/* Editorial Hero Header */}
      <header className="max-w-3xl mb-10 sm:mb-12">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[var(--editorial-accent)] mb-3">
          {tr ? 'Longclaw Topluluk Sergisi' : 'Longclaw Community Exhibition'}
        </p>
        <h1
          className="font-editorial text-[36px] sm:text-[48px] md:text-[54px] font-normal tracking-[-0.025em] leading-[1.06] text-[var(--tx)] mb-4"
          style={{ textWrap: 'balance' }}
        >
          {tr ? 'Topluluk Sanatı' : 'Community Art'}
        </h1>
        <p className="text-[16px] sm:text-[17.5px] leading-[1.6] text-[var(--mut)] max-w-2xl">
          {tr
            ? 'Longclaw hayranları ve üreticileri tarafından çizilen illüstrasyonlar, konseptler, posterler ve hayran sanatı. Her eserde kimin yaptığı özenle sergilenir.'
            : 'Fan art, illustrations, posters, and visual worlds created by the Longclaw community—each piece showcased with credit to the fan who made it.'}
        </p>
      </header>

      {/* Filter & Search Bar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 mb-10 border-b border-[var(--bd)]">
        <div
          className="flex items-center gap-1 overflow-x-auto no-scrollbar -mx-1 px-1"
          role="tablist"
          aria-label={tr ? 'Sanat kategorileri' : 'Artwork categories'}
        >
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--tx)] text-[var(--bg)]'
                    : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)]'
                }`}
              >
                {tr ? cat.tr : cat.en}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr ? 'Eser veya sanatçı ara...' : 'Search artwork or artist...'}
            aria-label={tr ? 'Eser veya sanatçı ara' : 'Search artwork or artist'}
            className="w-full h-9 pl-8.5 pr-8 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-[13px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/35 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={tr ? 'Aramayı temizle' : 'Clear search'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>

      {/* Loading State */}
      {loading && (
        <div className="py-24 flex flex-col items-center justify-center gap-3 text-[var(--mut)]">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span className="text-[13.5px]">
            {tr ? 'Galeri yükleniyor...' : 'Loading gallery...'}
          </span>
        </div>
      )}

      {/* Error State */}
      {!loading && loadError && (
        <div className="py-16 px-6 rounded-2xl border border-[var(--bd)] bg-[var(--card)] text-center">
          <p className="text-[14px] text-[var(--tx)] font-medium mb-1">{loadError}</p>
          <p className="text-[13px] text-[var(--mut)]">
            {tr ? 'Lütfen sayfayı yenileyip tekrar deneyin.' : 'Please refresh the page and try again.'}
          </p>
        </div>
      )}

      {/* Empty Gallery State */}
      {!loading && !loadError && artworks.length === 0 && (
        <div className="py-20 px-6 sm:px-10 rounded-2xl border border-[var(--bd)] bg-[var(--card)] text-center max-w-2xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center mx-auto mb-5 text-[var(--editorial-accent)]">
            <Palette className="w-5 h-5" />
          </div>
          <h2 className="font-editorial text-[26px] sm:text-[30px] text-[var(--tx)] mb-2.5">
            {tr ? 'Sergi duvarı ilk eserini bekliyor' : 'The gallery wall is ready for its first piece'}
          </h2>
          <p className="text-[14.5px] leading-[1.6] text-[var(--mut)] max-w-md mx-auto mb-6">
            {tr
              ? 'Topluluğumuzun çizimleri ve hayran sanatı eklendikçe burada sanatçı adlarıyla birlikte sergilenecek.'
              : 'Fan illustrations, posters, and concept art created by Longclaw supporters will appear here with full artist credit.'}
          </p>
          {isAdminUser ? (
            <p className="text-[12.5px] text-[var(--mut)]">
              {tr ? (
                <>
                  Küratör ipucu: İlk eseri eklemek için{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-[var(--surf)] border border-[var(--bd)] text-[var(--tx)] font-mono text-[11px]">
                    Ctrl + G + R
                  </kbd>{' '}
                  tuşlarına basın.
                </>
              ) : (
                <>
                  Curator tip: press{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-[var(--surf)] border border-[var(--bd)] text-[var(--tx)] font-mono text-[11px]">
                    Ctrl + G + R
                  </kbd>{' '}
                  anytime to publish the first artwork.
                </>
              )}
            </p>
          ) : (
            <button
              type="button"
              onClick={onStartChat}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[13.5px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              {tr ? 'Longclaw ile sohbete dön' : 'Explore Longclaw'}
            </button>
          )}
        </div>
      )}

      {/* No Search / Filter Matches */}
      {!loading && !loadError && artworks.length > 0 && filteredArtworks.length === 0 && (
        <div className="py-16 px-6 rounded-2xl border border-[var(--bd)] bg-[var(--card)] text-center">
          <p className="text-[15px] font-medium text-[var(--tx)] mb-1.5">
            {tr ? 'Bu filtreyle eşleşen eser bulunamadı' : 'No artworks match this filter'}
          </p>
          <p className="text-[13.5px] text-[var(--mut)] mb-4">
            {tr
              ? 'Farklı bir sanatçı adı veya kategori seçmeyi deneyin.'
              : 'Try a different artist name or switch back to all works.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveCategory('all');
              setSearchQuery('');
            }}
            className="px-3.5 py-1.5 rounded-lg border border-[var(--bd)] text-[13px] font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
          >
            {tr ? 'Filtreleri sıfırla' : 'Reset filters'}
          </button>
        </div>
      )}

      {/* Featured Exhibition Spotlight */}
      {!loading && !loadError && featuredSpotlight && (
        <article
          onClick={() => setLightboxId(featuredSpotlight.id)}
          className="group mb-12 grid grid-cols-1 lg:grid-cols-12 items-stretch rounded-2xl overflow-hidden border border-[var(--bd)] bg-[var(--card)] cursor-pointer transition-colors hover:border-[var(--tx)]/25"
        >
          <div className="lg:col-span-7 relative bg-[var(--surf)] overflow-hidden min-h-[280px] sm:min-h-[380px] flex items-center justify-center">
            <ArtImageFrame
              src={featuredSpotlight.imageUrl}
              alt={`${featuredSpotlight.title} — ${featuredSpotlight.artistName}`}
              aspectRatio={featuredSpotlight.aspectRatio}
              fallbackLabel={tr ? 'Görsel yüklenemedi' : 'Image unavailable'}
              className="w-full h-full"
              imgClassName="w-full h-full max-h-[520px] object-cover transition-transform duration-200 ease-out group-hover:scale-[1.015]"
            />
          </div>

          <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[var(--editorial-accent)]">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {tr ? 'Öne Çıkan Eser' : 'Featured Piece'}
                </span>
                {isAdminUser && (
                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openEditComposer(featuredSpotlight)}
                      title={tr ? 'Düzenle' : 'Edit'}
                      className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(featuredSpotlight)}
                      disabled={deletingId === featuredSpotlight.id}
                      title={
                        confirmDeleteId === featuredSpotlight.id
                          ? tr
                            ? 'Silmek için tekrar tıklayın'
                            : 'Click again to delete'
                          : tr
                          ? 'Sil'
                          : 'Delete'
                      }
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        confirmDeleteId === featuredSpotlight.id
                          ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                          : 'text-[var(--mut)] hover:text-red-600 hover:bg-[var(--surf)]'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <h2
                className="font-editorial text-[28px] sm:text-[34px] leading-[1.12] tracking-[-0.02em] text-[var(--tx)] mb-3"
                style={{ textWrap: 'balance' }}
              >
                {featuredSpotlight.title}
              </h2>

              <div className="mb-4">{renderArtistCredit(featuredSpotlight, 'lg')}</div>

              <div className="text-[12.5px] text-[var(--mut)] mb-5">
                {getCategoryLabel(featuredSpotlight.category, lang)}
                {formatArtDate(featuredSpotlight.createdAt, lang)
                  ? ` · ${formatArtDate(featuredSpotlight.createdAt, lang)}`
                  : ''}
              </div>

              {featuredSpotlight.caption && (
                <p className="text-[14.5px] leading-[1.65] text-[var(--mut)]">
                  {featuredSpotlight.caption}
                </p>
              )}
            </div>

            <div className="pt-4 border-t border-[var(--bd)] flex items-center justify-between text-[13px] font-medium text-[var(--tx)]">
              <span>{tr ? 'Tam boyutta incele' : 'Inspect full artwork'}</span>
              <ChevronRight className="w-4 h-4 text-[var(--mut)] group-hover:translate-x-0.5 transition-transform duration-200" />
            </div>
          </div>
        </article>
      )}

      {/* Media-First Masonry Exhibition Grid */}
      {!loading && !loadError && galleryGridItems.length > 0 && (
        <div className="columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6">
          {galleryGridItems.map((art) => {
            const dateLabel = formatArtDate(art.createdAt, lang);
            return (
              <article
                key={art.id}
                onClick={() => setLightboxId(art.id)}
                className="break-inside-avoid group rounded-2xl overflow-hidden border border-[var(--bd)] bg-[var(--card)] cursor-pointer transition-colors hover:border-[var(--tx)]/25"
              >
                <div className="relative overflow-hidden bg-[var(--surf)]">
                  <ArtImageFrame
                    src={art.imageUrl}
                    alt={`${art.title} — ${art.artistName}`}
                    aspectRatio={art.aspectRatio}
                    fallbackLabel={tr ? 'Görsel yüklenemedi' : 'Image unavailable'}
                    className="w-full"
                    imgClassName="w-full h-auto block object-cover transition-transform duration-200 ease-out group-hover:scale-[1.015]"
                  />

                  {isAdminUser && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150"
                    >
                      <button
                        type="button"
                        onClick={() => openEditComposer(art)}
                        title={tr ? 'Düzenle' : 'Edit'}
                        className="p-2 rounded-lg bg-[var(--bg)]/90 backdrop-blur-sm border border-[var(--bd)] text-[var(--tx)] hover:bg-[var(--card)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(art)}
                        disabled={deletingId === art.id}
                        title={
                          confirmDeleteId === art.id
                            ? tr
                              ? 'Silmek için tekrar tıklayın'
                              : 'Click again to delete'
                            : tr
                            ? 'Sil'
                            : 'Delete'
                        }
                        className={`p-2 rounded-lg backdrop-blur-sm border cursor-pointer transition-colors ${
                          confirmDeleteId === art.id
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-[var(--bg)]/90 border-[var(--bd)] text-[var(--tx)] hover:text-red-600'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Exhibition Placard */}
                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3 mb-1.5">
                    <h3 className="font-editorial text-[19px] leading-[1.22] text-[var(--tx)]">
                      {art.title}
                    </h3>
                    {art.featured && (
                      <Star className="w-3.5 h-3.5 shrink-0 mt-1 text-[var(--editorial-accent)] fill-current" />
                    )}
                  </div>

                  <div className="mb-2.5">{renderArtistCredit(art, 'sm')}</div>

                  {art.caption && (
                    <p className="text-[13px] leading-[1.55] text-[var(--mut)] line-clamp-2 mb-3">
                      {art.caption}
                    </p>
                  )}

                  <div className="text-[11.5px] text-[var(--mut)] opacity-85">
                    {getCategoryLabel(art.category, lang)}
                    {dateLabel ? ` · ${dateLabel}` : ''}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Exhibition Lightbox */}
      {activeLightboxArt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeLightboxArt.title}
          onClick={() => setLightboxId(null)}
          className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl max-h-[92vh] rounded-2xl overflow-hidden bg-[var(--card)] border border-[var(--bd)] grid grid-cols-1 lg:grid-cols-12 shadow-2xl"
          >
            {/* Close & Nav Controls */}
            <button
              type="button"
              onClick={() => setLightboxId(null)}
              aria-label={tr ? 'Kapat' : 'Close'}
              className="absolute top-3.5 right-3.5 z-20 p-2 rounded-full bg-[var(--bg)]/90 border border-[var(--bd)] text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Artwork Canvas */}
            <div className="lg:col-span-8 relative bg-[var(--surf)] flex items-center justify-center min-h-[260px] max-h-[62vh] lg:max-h-[88vh] p-4 sm:p-6">
              {filteredArtworks.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const prevIdx =
                        (lightboxIndex - 1 + filteredArtworks.length) % filteredArtworks.length;
                      setLightboxId(filteredArtworks[prevIdx].id);
                    }}
                    aria-label={tr ? 'Önceki eser' : 'Previous artwork'}
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-[var(--bg)]/85 border border-[var(--bd)] text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = (lightboxIndex + 1) % filteredArtworks.length;
                      setLightboxId(filteredArtworks[nextIdx].id);
                    }}
                    aria-label={tr ? 'Sonraki eser' : 'Next artwork'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-[var(--bg)]/85 border border-[var(--bd)] text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              <ArtImageFrame
                src={activeLightboxArt.imageUrl}
                alt={`${activeLightboxArt.title} — ${activeLightboxArt.artistName}`}
                aspectRatio={activeLightboxArt.aspectRatio}
                fallbackLabel={tr ? 'Görsel yüklenemedi' : 'Image unavailable'}
                className="w-full max-w-lg rounded-xl"
                imgClassName="max-w-full max-h-[56vh] lg:max-h-[80vh] w-auto h-auto object-contain rounded-lg"
              />
            </div>

            {/* Exhibition Details Sidebar */}
            <div className="lg:col-span-4 p-6 sm:p-7 flex flex-col justify-between gap-6 overflow-y-auto max-h-[34vh] lg:max-h-[88vh] border-t lg:border-t-0 lg:border-l border-[var(--bd)]">
              <div>
                <div className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[var(--editorial-accent)] mb-2">
                  {getCategoryLabel(activeLightboxArt.category, lang)}
                  {formatArtDate(activeLightboxArt.createdAt, lang)
                    ? ` · ${formatArtDate(activeLightboxArt.createdAt, lang)}`
                    : ''}
                </div>

                <h2 className="font-editorial text-[26px] leading-[1.16] text-[var(--tx)] mb-3">
                  {activeLightboxArt.title}
                </h2>

                <div className="py-3.5 px-4 rounded-xl bg-[var(--surf)] border border-[var(--bd)] mb-5">
                  <div className="text-[11px] uppercase tracking-[0.08em] text-[var(--mut)] mb-1">
                    {tr ? 'Sanatçı' : 'Created by'}
                  </div>
                  <div className="text-[15px] font-semibold text-[var(--tx)]">
                    {activeLightboxArt.artistName}
                  </div>
                  {activeLightboxArt.artistHandle && (
                    <div className="text-[12.5px] text-[var(--mut)] mt-0.5">
                      {activeLightboxArt.artistHandle}
                    </div>
                  )}
                  {activeLightboxArt.artistLink && (
                    <a
                      href={activeLightboxArt.artistLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--editorial-accent)] hover:underline underline-offset-4"
                    >
                      <span>{tr ? 'Sanatçı profilini aç' : 'Visit artist profile'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                {activeLightboxArt.caption && (
                  <p className="text-[14px] leading-[1.65] text-[var(--mut)] whitespace-pre-wrap">
                    {activeLightboxArt.caption}
                  </p>
                )}
              </div>

              <div className="pt-4 border-t border-[var(--bd)] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadArt(activeLightboxArt)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--bd)] text-[12.5px] font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{tr ? 'İndir' : 'Download'}</span>
                </button>

                {isAdminUser && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeLightboxArt;
                        setLightboxId(null);
                        openEditComposer(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--bd)] text-[12.5px] font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{tr ? 'Düzenle' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(activeLightboxArt)}
                      disabled={deletingId === activeLightboxArt.id}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer ${
                        confirmDeleteId === activeLightboxArt.id
                          ? 'bg-red-600 text-white'
                          : 'border border-[var(--bd)] text-red-600 hover:bg-red-500/10'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {confirmDeleteId === activeLightboxArt.id
                          ? tr
                            ? 'Emin misin?'
                            : 'Confirm'
                          : tr
                          ? 'Sil'
                          : 'Delete'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Ctrl + G + R Community Art Studio Modal */}
      {composerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tr ? 'Topluluk Sanatı Ekle' : 'Add Community Art'}
          onPaste={handleModalPaste}
          onClick={() => {
            if (!saving) setComposerOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-2xl bg-[var(--card)] border border-[var(--bd)] shadow-2xl overflow-hidden my-auto"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[var(--bd)] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center text-[var(--editorial-accent)] shrink-0">
                  <Palette className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-editorial text-[20px] leading-tight text-[var(--tx)] truncate">
                    {editingArtId
                      ? tr
                        ? 'Topluluk Eserini Düzenle'
                        : 'Edit Community Artwork'
                      : tr
                      ? 'Topluluk Sanatı Ekle'
                      : 'Add Community Art'}
                  </h2>
                  <p className="text-[12px] text-[var(--mut)]">
                    {tr
                      ? 'Hayran sanatını ve eseri yapan kişiyi galeriye ekleyin · Ctrl + G + R'
                      : 'Publish fan art with prominent artist credit · Ctrl + G + R'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setComposerOpen(false)}
                aria-label={tr ? 'Kapat' : 'Close'}
                className="p-2 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Auth / Admin Guard */}
            {!user ? (
              <div className="p-8 text-center">
                <div className="w-11 h-11 rounded-xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center mx-auto mb-4 text-[var(--mut)]">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="font-editorial text-[22px] text-[var(--tx)] mb-2">
                  {tr ? 'Küratör girişi gerekli' : 'Curator sign-in required'}
                </h3>
                <p className="text-[14px] text-[var(--mut)] max-w-md mx-auto mb-6">
                  {tr
                    ? 'Topluluk galerisine yeni hayran sanatı eklemek için yönetici hesabınızla giriş yapın.'
                    : 'Sign in with your Longclaw curator account to publish new fan artworks to the live gallery.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setComposerOpen(false);
                    onOpenAuth('in');
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[13.5px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {tr ? 'Giriş Yap' : 'Sign In'}
                </button>
              </div>
            ) : !isAdminUser ? (
              <div className="p-8 text-center">
                <div className="w-11 h-11 rounded-xl bg-[var(--surf)] border border-[var(--bd)] flex items-center justify-center mx-auto mb-4 text-[var(--mut)]">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="font-editorial text-[22px] text-[var(--tx)] mb-2">
                  {tr ? 'Yalnızca küratörler yayınlayabilir' : 'Curator access only'}
                </h3>
                <p className="text-[14px] text-[var(--mut)] max-w-md mx-auto mb-5">
                  {tr
                    ? 'Şu anda standart bir hesapla giriş yaptınız. Galeriye doğrudan eser ekleme yetkisi yalnızca Longclaw küratörlerine açıktır.'
                    : 'You are currently signed in with a member account. Publishing directly to the Community Art wall is restricted to Longclaw curators.'}
                </p>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[var(--bd)] text-[13.5px] font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                >
                  {tr ? 'Galeriye Dön' : 'Back to Gallery'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 max-h-[82vh] overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                  {/* Left: Image Upload / URL + Live Preview */}
                  <div className="md:col-span-5 flex flex-col gap-3">
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--surf)] border border-[var(--bd)]">
                      <button
                        type="button"
                        onClick={() => setInputMode('upload')}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[12.5px] font-medium transition-colors cursor-pointer ${
                          inputMode === 'upload'
                            ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                            : 'text-[var(--mut)] hover:text-[var(--tx)]'
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{tr ? 'Yükle / Yapıştır' : 'Upload / Paste'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInputMode('url')}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[12.5px] font-medium transition-colors cursor-pointer ${
                          inputMode === 'url'
                            ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                            : 'text-[var(--mut)] hover:text-[var(--tx)]'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>{tr ? 'Görsel URL' : 'Image URL'}</span>
                      </button>
                    </div>

                    {inputMode === 'upload' ? (
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDraggingOver(true);
                        }}
                        onDragLeave={() => setDraggingOver(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDraggingOver(false);
                          const dropped = e.dataTransfer.files?.[0];
                          void handleImageFile(dropped);
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        className={`relative rounded-xl border border-dashed transition-colors cursor-pointer overflow-hidden min-h-[220px] flex flex-col items-center justify-center p-4 text-center ${
                          draggingOver
                            ? 'border-[var(--editorial-accent)] bg-[var(--editorial-accent-soft)]'
                            : 'border-[var(--bd)] bg-[var(--surf)] hover:border-[var(--tx)]/35'
                        }`}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleImageFile(f);
                          }}
                        />

                        {processingImage ? (
                          <div className="flex flex-col items-center gap-2 text-[var(--mut)]">
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span className="text-[12.5px]">
                              {tr ? 'Görsel optimize ediliyor...' : 'Optimizing artwork...'}
                            </span>
                          </div>
                        ) : imageUrl ? (
                          <div className="w-full space-y-2">
                            <img
                              src={imageUrl}
                              alt={title || 'Preview'}
                              referrerPolicy="no-referrer"
                              className="w-full max-h-[240px] object-contain rounded-lg mx-auto"
                            />
                            <div className="text-[11.5px] text-[var(--mut)]">
                              {imageKb ? `${imageKb} KB · ` : ''}
                              {tr ? 'Değiştirmek için tıklayın veya bırakın' : 'Click or drop to replace'}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2 py-4">
                            <Upload className="w-6 h-6 mx-auto text-[var(--mut)]" />
                            <p className="text-[13px] font-medium text-[var(--tx)]">
                              {tr ? 'Görsel seçin, sürükleyin veya Ctrl+V ile yapıştırın' : 'Drop an artwork, click to upload, or paste (Ctrl+V)'}
                            </p>
                            <p className="text-[11.5px] text-[var(--mut)]">
                              {tr ? 'PNG, JPG, WebP, GIF · Otomatik sıkıştırılır' : 'PNG, JPG, WebP, GIF · Automatically optimized'}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <input
                          type="url"
                          value={imageUrl.startsWith('data:') ? '' : imageUrl}
                          onChange={(e) => {
                            setImageUrl(e.target.value);
                            setImageKb(null);
                          }}
                          placeholder="https://example.com/fanart.png"
                          className="w-full h-10 px-3 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-[13px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/40"
                        />
                        <div className="rounded-xl border border-[var(--bd)] bg-[var(--surf)] min-h-[180px] flex items-center justify-center overflow-hidden p-3">
                          {imageUrl && imageUrl.startsWith('https://') ? (
                            <ArtImageFrame
                              src={imageUrl}
                              alt={title || 'Preview'}
                              aspectRatio={aspectRatio}
                              fallbackLabel={tr ? 'Önizleme yüklenemedi' : 'Preview unavailable'}
                              className="w-full rounded-lg"
                              imgClassName="max-h-[220px] w-auto object-contain rounded-lg"
                            />
                          ) : (
                            <span className="text-[12.5px] text-[var(--mut)]">
                              {tr ? 'Görsel önizlemesi burada görünecek' : 'Artwork preview will appear here'}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Mini Live Placard Preview */}
                    <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3.5">
                      <div className="text-[10.5px] uppercase tracking-[0.1em] text-[var(--mut)] mb-1">
                        {tr ? 'Galeri etiketi önizlemesi' : 'Gallery placard preview'}
                      </div>
                      <div className="font-editorial text-[16px] text-[var(--tx)] truncate">
                        {title.trim() || (tr ? 'Eser Başlığı' : 'Artwork Title')}
                      </div>
                      <div className="text-[12.5px] text-[var(--mut)] truncate">
                        {tr ? (
                          <>
                            <span className="font-semibold text-[var(--tx)]">
                              {artistName.trim() || 'Sanatçı Adı'}
                            </span>{' '}
                            tarafından yapıldı
                            {artistHandle.trim()
                              ? ` · ${artistHandle.trim().startsWith('@') ? artistHandle.trim() : `@${artistHandle.trim()}`}`
                              : ''}
                          </>
                        ) : (
                          <>
                            Made by{' '}
                            <span className="font-semibold text-[var(--tx)]">
                              {artistName.trim() || 'Artist Name'}
                            </span>
                            {artistHandle.trim()
                              ? ` · ${artistHandle.trim().startsWith('@') ? artistHandle.trim() : `@${artistHandle.trim()}`}`
                              : ''}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Metadata & Artist Credit Form */}
                  <div className="md:col-span-7 space-y-4">
                    <div>
                      <label className="block text-[12px] font-medium text-[var(--tx)] mb-1.5">
                        {tr ? 'Eser başlığı *' : 'Artwork title *'}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder={tr ? 'Örn. Gece Yarısı Longclaw' : 'e.g. Midnight Longclaw'}
                        className="w-full h-10 px-3 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-[13.5px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/40"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--tx)] mb-1.5">
                          <UserIcon className="w-3.5 h-3.5 text-[var(--editorial-accent)]" />
                          <span>{tr ? 'Kim yaptı? (Sanatçı adı) *' : 'Who made it? (Artist name) *'}</span>
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={artistName}
                          onChange={(e) => setArtistName(e.target.value)}
                          placeholder={tr ? 'Örn. Deniz Yılmaz' : 'e.g. Alex Rivera'}
                          className="w-full h-10 px-3 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-[13.5px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/40"
                        />
                      </div>

                      <div>
                        <label className="block text-[12px] font-medium text-[var(--tx)] mb-1.5">
                          {tr ? 'Sanatçı kullanıcı adı (isteğe bağlı)' : 'Artist handle (optional)'}
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={artistHandle}
                          onChange={(e) => setArtistHandle(e.target.value)}
                          placeholder="@artist"
                          className="w-full h-10 px-3 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-[13.5px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/40"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[12px] font-medium text-[var(--tx)] mb-1.5">
                        {tr ? 'Sanatçı bağlantısı (isteğe bağlı)' : 'Artist website or profile link (optional)'}
                      </label>
                      <input
                        type="text"
                        maxLength={300}
                        value={artistLink}
                        onChange={(e) => setArtistLink(e.target.value)}
                        placeholder="https://instagram.com/..."
                        className="w-full h-10 px-3 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-[13.5px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/40"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[12px] font-medium text-[var(--tx)] mb-1.5">
                          {tr ? 'Kategori' : 'Category'}
                        </label>
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value as CommunityArtCategory)}
                          className="w-full h-10 px-3 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-[13.5px] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]/40"
                        >
                          {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                            <option key={c.id} value={c.id}>
                              {tr ? c.tr : c.en}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[12px] font-medium text-[var(--tx)] mb-1.5">
                          {tr ? 'En-boy oranı' : 'Frame aspect'}
                        </label>
                        <select
                          value={aspectRatio}
                          onChange={(e) => setAspectRatio(e.target.value as CommunityArtAspect)}
                          className="w-full h-10 px-3 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-[13.5px] text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]/40"
                        >
                          {ASPECT_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {tr ? opt.tr : opt.en}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[12px] font-medium text-[var(--tx)] mb-1.5">
                        {tr ? 'Hikâye veya not (isteğe bağlı)' : 'Caption or artist note (optional)'}
                      </label>
                      <textarea
                        rows={3}
                        maxLength={600}
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        placeholder={
                          tr
                            ? 'Eserin hikâyesi veya sanatçının mesajı...'
                            : 'A short note about the piece or the fan who created it...'
                        }
                        className="w-full p-3 rounded-lg bg-[var(--surf)] border border-[var(--bd)] text-[13.5px] text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]/40 resize-none"
                      />
                    </div>

                    <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={featured}
                        onChange={(e) => setFeatured(e.target.checked)}
                        className="w-4 h-4 rounded accent-[var(--editorial-accent)]"
                      />
                      <span className="text-[13px] text-[var(--tx)]">
                        {tr
                          ? 'Öne çıkan eser olarak üst vitrinde sergile'
                          : 'Highlight in the Featured Piece spotlight'}
                      </span>
                    </label>

                    {formError && (
                      <div className="px-3.5 py-2.5 rounded-lg bg-red-500/10 border border-red-500/25 text-[12.5px] text-red-600 dark:text-red-400">
                        {formError}
                      </div>
                    )}

                    <div className="pt-3 border-t border-[var(--bd)] flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setComposerOpen(false)}
                        className="px-4 py-2 rounded-lg border border-[var(--bd)] text-[13px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                      >
                        {tr ? 'İptal' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={saving || processingImage}
                        className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[13px] font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                      >
                        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>
                          {editingArtId
                            ? tr
                              ? 'Değişiklikleri Kaydet'
                              : 'Save Changes'
                            : tr
                            ? 'Galeriye Yayınla'
                            : 'Publish Artwork'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
