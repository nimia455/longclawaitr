import { useEffect, useState } from 'react';

/**
 * Natural human-crafted editorial motion physics.
 * Quiet, critically-damped deceleration and subtle tactile weight —
 * zero rubbery overshoot bounce and zero blur effects.
 */

export const LIQUID_EASE = [0.22, 1, 0.36, 1] as const;
export const EDITORIAL_EASE = [0.16, 1, 0.3, 1] as const;
export const EXIT_EASE = [0.4, 0, 1, 1] as const;

export const MODAL_BACKDROP_ENTER = {
  duration: 0.22,
  ease: LIQUID_EASE,
} as const;

export const MODAL_BACKDROP_EXIT = {
  duration: 0.16,
  ease: EXIT_EASE,
} as const;

export const MODAL_SHEET_ENTER = {
  duration: 0.26,
  ease: LIQUID_EASE,
} as const;

export const MODAL_SHEET_EXIT = {
  duration: 0.16,
  ease: EXIT_EASE,
} as const;

export const LIQUID_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 38,
  mass: 0.9,
};

export const LIQUID_MORPH = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 40,
  mass: 0.85,
};

export const LIQUID_SHEET = {
  duration: 0.26,
  ease: LIQUID_EASE,
} as const;

export const LIQUID_TAP = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 35,
  mass: 0.7,
};

/**
 * Subtle, critically-damped spring entries for new chat messages & inline tool cards.
 * Uses strictly compositor-only properties (opacity, transform) with zero rubbery bounce.
 */
export const MESSAGE_ENTRY_SPRING = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 34,
  mass: 0.72,
};

export const TOOL_CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 390,
  damping: 31,
  mass: 0.78,
};

export const MESSAGE_ENTRY_INITIAL = {
  opacity: 0,
  y: 10,
  scale: 0.985,
} as const;

export const TOOL_CARD_INITIAL = {
  opacity: 0,
  y: 12,
  scale: 0.975,
} as const;

export const SPRING_ENTRY_ANIMATE = {
  opacity: 1,
  y: 0,
  scale: 1,
} as const;

export const LIQUID_BAR = {
  duration: 0.55,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const LIQUID_SCROLL_SPRING = {
  stiffness: 120,
  damping: 32,
  mass: 0.6,
};

export const PROGRESS_SCROLL_SPRING = {
  stiffness: 180,
  damping: 34,
  mass: 0.35,
};

export const LIQUID_VIEWPORT = {
  once: true,
  amount: 0.16,
} as const;

export const EDITORIAL_VIEWPORT = {
  once: true,
  amount: 0.2,
} as const;

/**
 * Detects touch / mobile viewports so scroll-linked parallax and mouse-only
 * pointer effects stay off on mobile for locked 60/120fps scrolling.
 */
export function useIsCoarsePointer(): boolean {
  const [isCoarse, setIsCoarse] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(pointer: coarse), (max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: coarse), (max-width: 767px)');
    const update = () => setIsCoarse(mq.matches);
    update();
    if (mq.addEventListener) {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  return isCoarse;
}
