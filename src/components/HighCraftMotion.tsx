import React, { useMemo, useRef, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export type EdgeGlowMode = 'idle' | 'chat' | 'search' | 'agent' | 'voice';

interface EdgeGlowPalette {
  c1: string;
  c2: string;
  c3: string;
  shadowLight: string;
  shadowDark: string;
}

const EDGE_GLOW_PALETTES: Record<Exclude<EdgeGlowMode, 'idle'>, EdgeGlowPalette> = {
  chat: {
    c1: '#71717A',
    c2: '#D4D4D8',
    c3: '#52525B',
    shadowLight: 'rgba(82, 82, 91, 0.34)',
    shadowDark: 'rgba(255, 255, 255, 0.44)',
  },
  search: {
    c1: '#2563EB',
    c2: '#38BDF8',
    c3: '#4F46E5',
    shadowLight: 'rgba(37, 99, 235, 0.36)',
    shadowDark: 'rgba(56, 189, 248, 0.56)',
  },
  agent: {
    c1: '#10B981',
    c2: '#34D399',
    c3: '#0D9488',
    shadowLight: 'rgba(16, 185, 129, 0.36)',
    shadowDark: 'rgba(52, 211, 153, 0.56)',
  },
  voice: {
    c1: '#3B82F6',
    c2: '#93C5FD',
    c3: '#6366F1',
    shadowLight: 'rgba(59, 130, 246, 0.34)',
    shadowDark: 'rgba(147, 197, 253, 0.52)',
  },
};

/**
 * 1. Screen Edge Glow — Siri / Apple-Intelligence-style animated luminous perimeter
 * framing the viewport when Longclaw is thinking, streaming, searching, running
 * Agent Mode, or speaking in Voice Mode.
 */
export const ScreenEdgeGlow: React.FC<{
  mode: EdgeGlowMode;
  contained?: boolean;
  zIndexClass?: string;
  intensity?: number;
}> = ({ mode, contained = false, zIndexClass = 'z-[95]', intensity }) => {
  const prefersReducedMotion = useReducedMotion();
  const active = mode !== 'idle';
  const palette = mode !== 'idle' ? EDGE_GLOW_PALETTES[mode] : EDGE_GLOW_PALETTES.chat;
  const isReactive = typeof intensity === 'number' && !prefersReducedMotion;
  const clampedIntensity =
    typeof intensity === 'number' ? Math.max(0, Math.min(1, intensity)) : 0;

  const cssVars = {
    '--eg-c1': palette.c1,
    '--eg-c2': palette.c2,
    '--eg-c3': palette.c3,
    '--eg-shadow-light': palette.shadowLight,
    '--eg-shadow-dark': palette.shadowDark,
    '--eg-intensity': clampedIntensity.toFixed(3),
  } as React.CSSProperties;

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="screen-edge-glow"
          aria-hidden="true"
          data-reactive={isReactive ? 'true' : undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.16 : 0.38, ease: [0.16, 1, 0.3, 1] }}
          style={cssVars}
          className={`${contained ? 'absolute' : 'fixed'} inset-0 ${zIndexClass} pointer-events-none overflow-hidden select-none lc-edge-glow-root`}
        >
          {/* Layer 1: Deep diffused breathing inner perimeter aura */}
          <div
            className={`absolute inset-0 lc-edge-glow-aura ${
              prefersReducedMotion ? 'lc-edge-glow-static' : ''
            }`}
          />

          {/* Layer 1b: Audio-reactive speech amplitude bloom */}
          {isReactive && <div className="absolute inset-0 lc-edge-glow-bloom" />}

          {/* Layer 2: Flowing animated luminous border ribbon (masked perimeter) */}
          <div
            className={`absolute inset-0 lc-edge-glow-ribbon ${
              prefersReducedMotion ? 'lc-edge-glow-static' : ''
            }`}
          />

          {/* Layer 3: Crisp luminous hairline rim hugging screen edge */}
          <div
            className={`absolute inset-0 lc-edge-glow-rim ${
              prefersReducedMotion ? 'lc-edge-glow-static' : ''
            }`}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * 2. Text Morph — Overlapping letters smoothly glide into their new positions
 * while added/removed letters softly blur-dissolve in and out.
 */
export const TextMorph: React.FC<{
  text: string;
  className?: string;
}> = ({ text, className = '' }) => {
  const prefersReducedMotion = useReducedMotion();

  const tokens = useMemo(() => {
    const counts: Record<string, number> = {};
    return Array.from(text).map((char) => {
      const lower = char.toLowerCase();
      const occ = counts[lower] || 0;
      counts[lower] = occ + 1;
      return {
        char,
        key: `${lower}-${occ}`,
      };
    });
  }, [text]);

  if (prefersReducedMotion) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={`inline-flex items-baseline whitespace-pre ${className}`} aria-label={text}>
      <AnimatePresence mode="popLayout" initial={false}>
        {tokens.map((tok) => (
          <motion.span
            key={tok.key}
            layout="position"
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.82, y: 2, filter: 'blur(3px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.82, y: -2, filter: 'blur(3px)' }}
            transition={{
              layout: { type: 'spring', stiffness: 500, damping: 34, mass: 0.65 },
              opacity: { duration: 0.18, ease: [0.16, 1, 0.3, 1] },
              scale: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
              filter: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
              y: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
            }}
            className="inline-block will-change-transform"
          >
            {tok.char === ' ' ? '\u00A0' : tok.char}
          </motion.span>
        ))}
      </AnimatePresence>
    </span>
  );
};

/**
 * 3. Icon Swap — Expressive blur-dissolve transition when an icon swaps state
 * (e.g., Menu ↔ Close, Copy ↔ Check, Send ↔ Stop, Sun ↔ Moon, Mic ↔ Stop).
 */
export const IconSwap: React.FC<{
  iconKey: string | number | boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ iconKey, children, className = '' }) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <span className={`inline-flex items-center justify-center ${className}`}>{children}</span>;
  }

  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={String(iconKey)}
          initial={{ opacity: 0, scale: 0.65, filter: 'blur(4.5px)', rotate: -10 }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', rotate: 0 }}
          exit={{ opacity: 0, scale: 0.65, filter: 'blur(4.5px)', rotate: 10 }}
          transition={{
            duration: 0.22,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="inline-flex items-center justify-center will-change-transform"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

/**
 * 4. Odometer — Vertical rolling digits with subtle vertical blur as numbers change,
 * preserving strict tabular-nums width alignment.
 */
const OdometerDigit: React.FC<{
  char: string;
  direction: 1 | -1;
  reduced: boolean;
}> = ({ char, direction, reduced }) => {
  if (reduced || !/\d/.test(char)) {
    return <span className="inline-block">{char}</span>;
  }

  return (
    <span className="relative inline-flex overflow-hidden align-baseline h-[1.22em] leading-[1.22em] w-[0.64em] justify-center">
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.span
          key={char}
          custom={direction}
          initial={{
            y: direction > 0 ? '85%' : '-85%',
            opacity: 0.15,
            filter: 'blur(2.5px)',
          }}
          animate={{
            y: '0%',
            opacity: 1,
            filter: 'blur(0px)',
          }}
          exit={{
            y: direction > 0 ? '-85%' : '85%',
            opacity: 0.15,
            filter: 'blur(2.5px)',
          }}
          transition={{
            type: 'spring',
            stiffness: 420,
            damping: 30,
            mass: 0.72,
          }}
          className="inline-block will-change-transform"
        >
          {char}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

export const OdometerNumber: React.FC<{
  value: number;
  className?: string;
  suffix?: string;
  prefix?: string;
}> = ({ value, className = '', suffix = '', prefix = '' }) => {
  const prefersReducedMotion = useReducedMotion();
  const prevRef = useRef<number>(value);
  const direction: 1 | -1 = value >= prevRef.current ? 1 : -1;

  useEffect(() => {
    prevRef.current = value;
  }, [value]);

  const safeVal = Number.isFinite(value) ? Math.round(value) : 0;
  const formatted = safeVal.toString();
  const chars = Array.from(formatted);

  return (
    <span
      className={`inline-flex items-baseline tabular-nums ${className}`}
      aria-label={`${prefix}${formatted}${suffix}`}
    >
      {prefix ? <span>{prefix}</span> : null}
      {chars.map((char, idx) => (
        <OdometerDigit
          key={`${chars.length - idx}`}
          char={char}
          direction={direction}
          reduced={Boolean(prefersReducedMotion)}
        />
      ))}
      {suffix ? <span>{suffix}</span> : null}
    </span>
  );
};
