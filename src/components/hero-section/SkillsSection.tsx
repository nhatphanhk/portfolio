'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { revealLine, revealOnce } from './reveal-once';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

interface SkillItem {
  id: string;
  name: string;
  slug: string | null;
}

interface SkillsSectionProps {
  skills: SkillItem[];
  locale: string;
}

export function SkillsSection({ skills, locale }: SkillsSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || skills.length === 0) return;

    const ctx = gsap.matchMedia();
    ctx.add('(prefers-reduced-motion: no-preference)', () => {
      if (orbRef.current) {
        gsap.to(orbRef.current, {
          x: 60,
          y: -40,
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 1.4,
          },
        });
      }

      const heading = section.querySelector('[data-skills="heading"]');
      const line = section.querySelector('[data-skills="line"]');
      const pills = gsap.utils.toArray<HTMLElement>('[data-skills="pill"]', section);
      const grid = section.querySelector('[data-skills="grid"]');

      if (heading) revealOnce('skills-heading', [heading], { y: 16, start: 'top 90%' });
      if (line) revealLine('skills-line', [line], heading ?? line, 'top 90%');
      revealOnce('skills-pills', pills, {
        trigger: grid,
        y: 18,
        scale: 0.86,
        rotate: -2,
        duration: 0.55,
        stagger: { each: 0.045, from: 'start' },
        ease: 'back.out(1.7)',
        start: 'top 90%',
      });
    }, section);

    return () => ctx.revert();
  }, [skills.length]);

  if (skills.length === 0) return null;

  const isVi = locale === 'vi';

  return (
    <section
      ref={sectionRef}
      className="relative mx-auto w-full max-w-7xl overflow-hidden px-4 py-12 sm:px-6 lg:px-8"
    >
      {/* Subtle ambient parallax glow matching About & Highlights */}
      <div
        ref={orbRef}
        className="pointer-events-none absolute -top-10 -left-16 h-48 w-48 rounded-full opacity-25 blur-3xl"
        style={{
          background: 'radial-gradient(circle, oklch(0.42 0.22 255 / 30%) 0%, oklch(0.72 0.18 78 / 12%) 60%, transparent 80%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10">
        <div data-skills="heading" className="mb-5">
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-primary-ink">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVi ? 'Công nghệ cốt lõi' : 'Core Stack'}</span>
          </div>
          <h2 className="text-xl font-bold sm:text-2xl">
            {isVi ? 'Kỹ năng mũi nhọn' : 'Featured skills'}
          </h2>
          <div
            data-skills="line"
            className="mt-2.5 h-1 w-16 rounded-full bg-gradient-to-r from-primary to-accent"
          />
        </div>

        <div data-skills="grid" className="flex flex-wrap gap-2.5">
          {skills.map(skill => (
            <div key={skill.id} data-skills="pill" className="inline-flex">
              <Link
                href={'/skills/' + skill.slug}
                className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm font-semibold shadow-xs transition-[border-color,color,box-shadow,translate,rotate] duration-200 hover:border-primary/50 hover:text-primary-ink hover:shadow-md hover:shadow-primary/10 motion-safe:hover:-translate-y-0.5 motion-safe:hover:rotate-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {skill.name}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
