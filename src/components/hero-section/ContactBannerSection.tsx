'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { revealOnce } from './reveal-once';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

interface ContactBannerSectionProps {
  locale: string;
}

export function ContactBannerSection({ locale }: ContactBannerSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.matchMedia();
    ctx.add('(prefers-reduced-motion: no-preference)', () => {
      const card = section.querySelector('[data-contact="card"]');
      const title = section.querySelector('[data-contact="title"]');
      const cta = section.querySelector('[data-contact="cta"]');

      if (card) {
        revealOnce('contact-card', [card], {
          trigger: section,
          y: 24,
          scale: 0.96,
          duration: 0.6,
          ease: 'power3.out',
          start: 'top 90%',
        });
      }
      if (title) {
        revealOnce('contact-title', [title], {
          trigger: section,
          y: 14,
          duration: 0.5,
          start: 'top 88%',
        });
      }
      if (cta) {
        revealOnce('contact-cta', [cta], {
          trigger: section,
          scale: 0.85,
          y: 12,
          duration: 0.55,
          ease: 'back.out(1.8)',
          start: 'top 88%',
        });
      }

      if (orbRef.current) {
        gsap.to(orbRef.current, {
          x: 90,
          y: -30,
          scale: 1.15,
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 1.2,
          },
        });
      }
    }, section);

    return () => {
      ctx.revert();
    };
  }, []);

  const isVi = locale === 'vi';

  return (
    <section ref={sectionRef} className="mx-auto my-12 w-full max-w-7xl px-4 sm:px-6 lg:px-8">
      <div
        data-contact="card"
        className="relative flex flex-wrap items-center justify-between gap-5 overflow-hidden rounded-2xl border border-border bg-card px-6 py-8 shadow-sm sm:px-10"
      >
        {/* Ambient drifting orb inside the banner */}
        <div
          ref={orbRef}
          className="pointer-events-none absolute -left-16 -bottom-16 h-60 w-60 rounded-full opacity-35 blur-3xl"
          style={{
            background: 'radial-gradient(circle, oklch(0.72 0.18 78 / 38%) 0%, oklch(0.42 0.22 255 / 16%) 60%, transparent 80%)',
          }}
          aria-hidden="true"
        />

        <h2 data-contact="title" className="relative z-10 text-2xl font-bold">
          {isVi ? 'Cùng trao đổi về dự án của bạn' : 'Let’s talk about your project'}
        </h2>

        <span data-contact="cta" className="relative z-10 inline-flex">
          <Link
            href="/contact"
            className="group inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground shadow-sm transition-[box-shadow,scale] duration-200 hover:scale-[1.03] hover:shadow-md hover:shadow-primary/25 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span>{isVi ? 'Liên hệ' : 'Get in touch'}</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </span>
      </div>
    </section>
  );
}
