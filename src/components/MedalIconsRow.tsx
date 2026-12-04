import React from 'react';
import {
  Award,
  Crown,
  Eye,
  FileCode2,
  Flame,
  Hammer,
  Mic,
  Palette,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { MedalId, getMedalById, sanitizeMedalsList } from '../lib/medals';
import { Language } from '../lib/i18n';

export function MedalGlyph({ id, className }: { id: MedalId; className?: string }) {
  const cls = className || 'w-3.5 h-3.5';
  switch (id) {
    case 'founding_member':
      return <Crown className={cls} />;
    case 'pioneer':
      return <Flame className={cls} />;
    case 'deep_thinker':
      return <Eye className={cls} />;
    case 'code_architect':
      return <FileCode2 className={cls} />;
    case 'visual_artisan':
      return <Palette className={cls} />;
    case 'bug_hunter':
      return <Hammer className={cls} />;
    case 'top_contributor':
      return <Award className={cls} />;
    case 'voice_voyager':
      return <Mic className={cls} />;
    case 'verified_insider':
      return <ShieldCheck className={cls} />;
    case 'claw_elite':
      return <Sparkles className={cls} />;
  }
}

interface MedalIconsRowProps {
  medals?: MedalId[] | null;
  lang: Language;
  maxVisible?: number;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function MedalIconsRow({
  medals,
  lang,
  maxVisible,
  size = 'sm',
  className = '',
}: MedalIconsRowProps) {
  const safe = sanitizeMedalsList(medals);
  if (safe.length === 0) return null;

  const limit = maxVisible && maxVisible > 0 ? maxVisible : safe.length;
  const visible = safe.slice(0, limit);
  const overflow = safe.length - visible.length;

  const iconCls =
    size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const overflowCls =
    size === 'xs' ? 'text-[10px]' : size === 'md' ? 'text-xs' : 'text-[11px]';

  return (
    <span
      className={`inline-flex items-center gap-1 shrink-0 align-middle ${className}`}
      aria-label={
        lang === 'tr' ? `${safe.length} madalya` : `${safe.length} medals`
      }
    >
      {visible.map((id) => {
        const def = getMedalById(id);
        if (!def) return null;
        return (
          <span
            key={id}
            title={`${def.name[lang]} — ${def.description[lang]}`}
            className={`inline-flex items-center justify-center shrink-0 ${def.accentClass}`}
          >
            <MedalGlyph id={id} className={iconCls} />
          </span>
        );
      })}
      {overflow > 0 && (
        <span
          title={safe
            .slice(limit)
            .map((id) => getMedalById(id)?.name[lang])
            .filter(Boolean)
            .join(', ')}
          className={`${overflowCls} font-medium tabular-nums text-[var(--mut)] leading-none`}
        >
          +{overflow}
        </span>
      )}
    </span>
  );
}
