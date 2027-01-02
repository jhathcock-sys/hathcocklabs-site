/**
 * Progressive-enhancement motion choreography for Hathcock Labs.
 *
 * 1. Reveal engine:
 *    - Elements with `[data-reveal]` default to `opacity: 1` in CSS so content
 *      is never trapped invisible without JS, on crawlers, or under reduced motion.
 *    - When JS runs and reduced motion is not requested, elements below the fold
 *      are marked `pending` and revealed via `IntersectionObserver`.
 *    - A 900ms failsafe sweep guarantees no element can ever remain hidden.
 *
 * 2. Spotlight edge engine:
 *    - Throttled via `requestAnimationFrame` with passive pointer listeners.
 *    - Updates `--mouse-x` / `--mouse-y` on `.spotlight-card` elements.
 *    - Disabled on coarse pointers (touch) and under `prefers-reduced-motion`.
 *
 * 3. Astro View Transitions lifecycle:
 *    - Full cleanup on `astro:before-swap` and clean re-init on `astro:page-load`.
 */

const REVEAL_ROOT_MARGIN = '0px 0px -30px 0px';
const REVEAL_FAILSAFE_MS = 900;

let revealObserver: IntersectionObserver | null = null;
let failsafeTimer: number | null = null;
let reduceMotionQuery: MediaQueryList | null = null;
let reduceMotionListener: ((event: MediaQueryListEvent) => void) | null = null;
let spotlightCleanup: (() => void) | null = null;

function revealAllNow(): void {
  const nodes = document.querySelectorAll<HTMLElement>('[data-reveal]');
  nodes.forEach((node) => {
    node.setAttribute('data-reveal', 'visible');
  });
}

function isInOrAboveViewport(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || document.documentElement.clientHeight || 0;
  return rect.top < vh + 20;
}

function cleanupMotion(): void {
  if (revealObserver) {
    revealObserver.disconnect();
    revealObserver = null;
  }

  if (failsafeTimer !== null) {
    window.clearTimeout(failsafeTimer);
    failsafeTimer = null;
  }

  if (reduceMotionQuery && reduceMotionListener) {
    if (typeof reduceMotionQuery.removeEventListener === 'function') {
      reduceMotionQuery.removeEventListener('change', reduceMotionListener);
    }
    reduceMotionListener = null;
  }

  if (spotlightCleanup) {
    spotlightCleanup();
    spotlightCleanup = null;
  }
}

function initReveals(): void {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  const html = document.documentElement;

  if (!nodes.length) return;

  if (reduceMotionQuery?.matches || typeof IntersectionObserver === 'undefined') {
    html.classList.remove('motion-ready');
    revealAllNow();
    return;
  }

  revealObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const target = entry.target as HTMLElement;
        target.setAttribute('data-reveal', 'visible');
        observer.unobserve(target);
      });
    },
    {
      rootMargin: REVEAL_ROOT_MARGIN,
      threshold: 0.01,
    }
  );

  // Mark elements already inside or above the viewport visible immediately.
  nodes.forEach((node) => {
    if (isInOrAboveViewport(node)) {
      node.setAttribute('data-reveal', 'visible');
    } else {
      node.setAttribute('data-reveal', 'pending');
      revealObserver?.observe(node);
    }
  });

  // Enable CSS transitions only after observer and states are initialized.
  html.classList.add('motion-ready');

  // Hard failsafe so no section can ever stay stuck invisible.
  failsafeTimer = window.setTimeout(() => {
    revealAllNow();
    revealObserver?.disconnect();
    revealObserver = null;
    failsafeTimer = null;
  }, REVEAL_FAILSAFE_MS);
}

function initSpotlights(): void {
  if (reduceMotionQuery?.matches) return;
  if (typeof window.matchMedia === 'function') {
    const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!isFinePointer) return;
  }

  let rafId: number | null = null;
  let lastEvent: PointerEvent | null = null;

  const updateCard = () => {
    rafId = null;
    if (!lastEvent) return;
    const target = lastEvent.target as HTMLElement | null;
    const card = target?.closest<HTMLElement>('.spotlight-card');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = lastEvent.clientX - rect.left;
    const y = lastEvent.clientY - rect.top;
    card.style.setProperty('--mouse-x', `${x.toFixed(1)}px`);
    card.style.setProperty('--mouse-y', `${y.toFixed(1)}px`);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    lastEvent = event;
    if (rafId === null) {
      rafId = window.requestAnimationFrame(updateCard);
    }
  };

  document.addEventListener('pointermove', onPointerMove, { passive: true });

  spotlightCleanup = () => {
    document.removeEventListener('pointermove', onPointerMove);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastEvent = null;
  };
}

function initMotion(): void {
  cleanupMotion();

  if (typeof window.matchMedia === 'function') {
    reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduceMotionListener = (event: MediaQueryListEvent) => {
      if (event.matches) {
        document.documentElement.classList.remove('motion-ready');
        revealAllNow();
        if (spotlightCleanup) {
          spotlightCleanup();
          spotlightCleanup = null;
        }
      } else {
        initSpotlights();
      }
    };
    if (typeof reduceMotionQuery.addEventListener === 'function') {
      reduceMotionQuery.addEventListener('change', reduceMotionListener);
    }
  }

  initReveals();
  initSpotlights();
}

initMotion();
document.addEventListener('astro:before-swap', cleanupMotion);
document.addEventListener('astro:page-load', initMotion);
