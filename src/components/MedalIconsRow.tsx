import React from 'react';
import {
  Anchor,
  Award,
  BookOpen,
  Code2,
  Coffee,
  Compass,
  Cpu,
  Crown,
  Eye,
  Feather,
  FileCode2,
  Flame,
  Gem,
  Ghost,
  Globe,
  Hammer,
  Heart,
  Medal,
  Mic,
  Moon,
  Music,
  Palette,
  Rocket,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  CustomMedal,
  CustomMedalIconId,
  MedalId,
  getCustomMedalAccentClass,
  getMedalById,
  sanitizeCustomMedalsList,
  sanitizeMedalsList,
} from '../lib/medals';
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

export function CustomMedalGlyph({
  icon,
  className,
}: {
  icon: CustomMedalIconId;
  className?: string;
}) {
  const cls = className || 'w-3.5 h-3.5';
  switch (icon) {
    case 'star':
      return <Star className={cls} />;
    case 'trophy':
      return <Trophy className={cls} />;
    case 'medal':
      return <Medal className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    case 'gem':
      return <Gem className={cls} />;
    case 'rocket':
      return <Rocket className={cls} />;
    case 'zap':
      return <Zap className={cls} />;
    case 'heart':
      return <Heart className={cls} />;
    case 'shield':
      return <Shield className={cls} />;
    case 'flame':
      return <Flame className={cls} />;
    case 'sparkles':
      return <Sparkles className={cls} />;
    case 'code':
      return <Code2 className={cls} />;
    case 'cpu':
      return <Cpu className={cls} />;
    case 'compass':
      return <Compass className={cls} />;
    case 'globe':
      return <Globe className={cls} />;
    case 'music':
      return <Music className={cls} />;
    case 'palette':
      return <Palette className={cls} />;
    case 'feather':
      return <Feather className={cls} />;
    case 'book':
      return <BookOpen className={cls} />;
    case 'coffee':
      return <Coffee className={cls} />;
    case 'ghost':
      return <Ghost className={cls} />;
    case 'anchor':
      return <Anchor className={cls} />;
    case 'sun':
      return <Sun className={cls} />;
    case 'moon':
      return <Moon className={cls} />;
    default:
      return <Star className={cls} />;
  }
}

interface MedalIconsRowProps {
  medals?: MedalId[] | null;
  customMedals?: CustomMedal[] | null;
  lang: Language;
  maxVisible?: number;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

type CombinedBadge =
  | { kind: 'standard'; key: string; id: MedalId; title: string; label: string; accentClass: string }
  | {
      kind: 'custom';
      key: string;
      icon: CustomMedalIconId;
      title: string;
      label: string;
      accentClass: string;
    };

export function MedalIconsRow({
  medals,
  customMedals,
  lang,
  maxVisible,
  size = 'sm',
  className = '',
}: MedalIconsRowProps) {
  const safeStandard = sanitizeMedalsList(medals);
  const safeCustom = sanitizeCustomMedalsList(customMedals);

  const combined: CombinedBadge[] = [
    ...safeStandard
      .map((id) => {
        const def = getMedalById(id);
        if (!def) return null;
        return {
          kind: 'standard' as const,
          key: `std:${id}`,
          id,
          label: def.name[lang],
          title: `${def.name[lang]} — ${def.description[lang]}`,
          accentClass: def.accentClass,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null),
    ...safeCustom.map((cm) => ({
      kind: 'custom' as const,
      key: `cm:${cm.id}`,
      icon: cm.icon,
      label: cm.name,
      title: cm.description ? `${cm.name} — ${cm.description}` : cm.name,
      accentClass: getCustomMedalAccentClass(cm.color),
    })),
  ];

  if (combined.length === 0) return null;

  const limit = maxVisible && maxVisible > 0 ? maxVisible : combined.length;
  const visible = combined.slice(0, limit);
  const overflow = combined.length - visible.length;

  const iconCls =
    size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const overflowCls =
    size === 'xs' ? 'text-[10px]' : size === 'md' ? 'text-xs' : 'text-[11px]';

  return (
    <span
      className={`inline-flex items-center gap-1 shrink-0 align-middle ${className}`}
      aria-label={
        lang === 'tr' ? `${combined.length} madalya` : `${combined.length} medals`
      }
    >
      {visible.map((badge) => (
        <span
          key={badge.key}
          title={badge.title}
          className={`inline-flex items-center justify-center shrink-0 ${badge.accentClass}`}
        >
          {badge.kind === 'standard' ? (
            <MedalGlyph id={badge.id} className={iconCls} />
          ) : (
            <CustomMedalGlyph icon={badge.icon} className={iconCls} />
          )}
        </span>
      ))}
      {overflow > 0 && (
        <span
          title={combined
            .slice(limit)
            .map((b) => b.label)
            .join(', ')}
          className={`${overflowCls} font-medium tabular-nums text-[var(--mut)] leading-none`}
        >
          +{overflow}
        </span>
      )}
    </span>
  );
}
