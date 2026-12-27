import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

/**
 * Groups already revealed in this tab. Module level on purpose: the home page remounts when
 * the visitor comes back from a detail page, and content they have seen must not animate again.
 */
const revealed = new Set<string>();

interface RevealOptions {
  /** Element whose position starts the reveal; defaults to the first target */
  trigger?: Element | null;
  y?: number;
  x?: number;
  scale?: number;
  rotate?: number;
  ease?: string;
  duration?: number;
  stagger?: number | gsap.StaggerVars;
  start?: string;
}

export const wasRevealed = (key: string): boolean => revealed.has(key);
export const markRevealed = (key: string): void => {
  revealed.add(key);
};

/**
 * Fades and slides a group into its final place once, when it enters the screen.
 * Call it inside a `gsap.matchMedia()` / `gsap.context()` so unmounting reverts it.
 * Targets must not have a CSS transition on `transform` or `opacity`; Tailwind hover lifts are
 * fine, they use the separate `translate` property.
 */
export function revealOnce(key: string, targets: Element[], options: RevealOptions = {}): void {
  if (targets.length === 0 || revealed.has(key)) return;
  const {
    trigger = targets[0],
    y = 0,
    x = 0,
    scale = 1,
    rotate = 0,
    ease = 'power2.out',
    duration = 0.5,
    stagger = 0.08,
    start = 'top 88%',
  } = options;
  gsap.fromTo(
    targets,
    { opacity: 0, x, y, scale, rotation: rotate },
    {
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      duration,
      stagger,
      ease,
      // Leave no inline transform behind: hover styles take over from here
      clearProps: 'opacity,transform',
      scrollTrigger: { trigger, start, once: true, onEnter: () => markRevealed(key) },
    }
  );
}

/**
 * Draws a horizontal divider or accent bar from left to right once when scrolled into view.
 */
export function revealLine(key: string, targets: Element[], trigger?: Element | null, start = 'top 90%'): void {
  if (targets.length === 0 || revealed.has(key)) return;
  gsap.fromTo(
    targets,
    { scaleX: 0, transformOrigin: 'left center' },
    {
      scaleX: 1,
      duration: 0.7,
      ease: 'power3.out',
      clearProps: 'transform,transformOrigin',
      scrollTrigger: { trigger: trigger ?? targets[0], start, once: true, onEnter: () => markRevealed(key) },
    }
  );
}
