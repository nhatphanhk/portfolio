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
  duration?: number;
  stagger?: number;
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
  const { trigger = targets[0], y = 0, x = 0, duration = 0.5, stagger = 0.08, start = 'top 88%' } = options;
  gsap.fromTo(
    targets,
    { opacity: 0, x, y },
    {
      opacity: 1,
      x: 0,
      y: 0,
      duration,
      stagger,
      ease: 'power2.out',
      // Leave no inline transform behind: hover styles take over from here
      clearProps: 'opacity,transform',
      scrollTrigger: { trigger, start, once: true, onEnter: () => markRevealed(key) },
    }
  );
}
