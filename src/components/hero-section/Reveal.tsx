'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import { revealOnce } from './reveal-once';

interface RevealProps {
  /** Unique per group; each group plays once per tab */
  name: string;
  /** Animate the direct children one after another instead of the whole block */
  stagger?: boolean;
  className?: string;
  children: ReactNode;
}

/** Scroll reveal for blocks that the home page renders on the server */
export function Reveal({ name, stagger = false, className, children }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      revealOnce(name, stagger ? Array.from(element.children) : [element], { trigger: element, y: 18, stagger: 0.06 });
    });
    return () => media.revert();
  }, [name, stagger]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
