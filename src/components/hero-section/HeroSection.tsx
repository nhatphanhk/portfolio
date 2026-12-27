'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Download, ArrowRight, ChevronDown } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import DynamicIcon from '@/components/ui/DynamicIcon';
import { useLanguage } from '@/lib/i18n/context';
import { SolarBackdrop } from './SolarBackdrop';
import { canUsePointerEffects, prefersMotion, spawnStardustBurst } from './motion-utils';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

const SolarSystemScene = dynamic(
  () => import('./SolarSystemScene').then(mod => mod.SolarSystemScene),
  { ssr: false }
);

/** The text entrance belongs to the first visit, not to every return to the home page */
let entrancePlayed = false;

interface HeroSectionProps {
  profile: {
    name: string;
    title: string;
    tagline?: string;
    resumeUrl?: string;
    avatarUrl?: string;
    translations?: {
      en?: {
        title?: string;
        bio?: string;
      };
    };
  };
  socialLinks: Array<{ platform: string; url: string; iconName?: string | null }>;
  content?: Record<string, string>;
}

export function HeroSection({ profile, socialLinks, content }: HeroSectionProps) {
  const { isEn, t } = useLanguage();
  const sectionRef = useRef<HTMLElement>(null);
  const textParallaxRef = useRef<HTMLDivElement>(null);
  const burstLayerRef = useRef<HTMLDivElement>(null);
  const [sceneStatus, setSceneStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  const handleSceneStatus = useCallback((status: 'ready' | 'failed') => {
    setSceneStatus(status);
  }, []);

  const defaultTitle = isEn && profile.translations?.en?.title ? profile.translations.en.title : profile.title;
  const defaultTagline = (isEn && (profile as any).translations?.en?.tagline) || profile.tagline;

  const defaultFirst = profile.name ? profile.name.split(' ')[0] : 'Phan';
  const defaultRest = profile.name ? profile.name.split(' ').slice(1).join(' ') : '';

  const getC = (key: string, fallback: string): string => {
    if (isEn) {
      return (content as any)?.en?.[key] || content?.[key] || fallback;
    }
    return (content as any)?.vi?.[key] || fallback;
  };

  const heroBadge = getC('hero_badge', '');
  const heroGreeting = getC('hero_greeting', t.landing.heroGreeting);
  const heroNameHighlight = getC('hero_name_highlight', defaultFirst);
  const heroNameRest = getC('hero_name_rest', defaultRest);
  const heroTitle = getC('hero_title', defaultTitle || 'Full-Stack Software Engineer');
  const heroTagline = getC('hero_tagline', defaultTagline || '');

  const heroCtaProjects = getC('hero_cta_projects', t.landing.heroCtaProjects);
  const heroCtaProjectsUrl = (content as any)?.hero_cta_projects_url || (content as any)?.en?.hero_cta_projects_url || '/project';

  const heroCtaResume = getC('hero_cta_resume', t.landing.heroCtaResume);
  const heroCtaResumeUrl = (content as any)?.hero_cta_resume_url || (content as any)?.en?.hero_cta_resume_url || profile.resumeUrl;

  const heroScrollText = getC('hero_scroll_text', t.landing.heroScroll);

  // ── Playful Cosmic GSAP Entrance (LCP-safe: headings stay opacity: 1 from frame 0) ──
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const ctx = gsap.matchMedia();
    ctx.add('(prefers-reduced-motion: no-preference)', () => {
      if (!entrancePlayed) {
        const chars = gsap.utils.toArray<HTMLElement>('[data-hero-char]', section);
        const tl = gsap.timeline({
          defaults: { ease: 'power3.out' },
          onComplete: () => {
            entrancePlayed = true;
          },
        });

        tl.from('[data-hero="badge"]', { opacity: 0, y: -12, scale: 0.78, duration: 0.55, ease: 'back.out(2)' }, 0)
          .from('[data-hero="greeting"]', { x: -16, rotation: -6, transformOrigin: 'left center', duration: 0.55, ease: 'back.out(1.6)', clearProps: 'transform,transformOrigin' }, 0.04)
          .from(
            chars.length ? chars : '[data-hero="name"]',
            chars.length
              ? {
                  y: -28,
                  rotation: (i: number) => (i % 2 === 0 ? -13 : 13),
                  scale: 0.86,
                  duration: 0.85,
                  stagger: 0.045,
                  ease: 'elastic.out(1, 0.5)',
                  clearProps: 'transform',
                }
              : { x: -30, duration: 0.7, clearProps: 'transform' },
            0.08
          )
          .from('[data-hero="name-rest"]', { x: -22, duration: 0.6, clearProps: 'transform' }, 0.24)
          .from('[data-hero="title"]', { x: -20, duration: 0.55, clearProps: 'transform' }, 0.3)
          .from('[data-hero="divider"]', { scaleX: 0, transformOrigin: 'left center', duration: 0.65, ease: 'back.out(1.8)', clearProps: 'transform,transformOrigin' }, 0.36)
          .from('[data-hero="tagline"]', { x: -14, duration: 0.5, clearProps: 'transform' }, 0.4)
          .fromTo('[data-hero="ctas"]', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, clearProps: 'opacity,transform' }, 0.44)
          .fromTo(
            '[data-hero="social"]',
            { opacity: 0, scale: 0.65, rotation: -10 },
            { opacity: 1, scale: 1, rotation: 0, duration: 0.45, stagger: 0.06, ease: 'back.out(1.9)', clearProps: 'opacity,transform' },
            0.52
          )
          .fromTo('[data-hero="scroll"]', { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: 0.45, clearProps: 'opacity,transform' }, 0.65);
      }

      // ── Subtle scroll-out parallax so text drifts up cleanly as user enters About ──
      if (textParallaxRef.current) {
        gsap.to(textParallaxRef.current, {
          y: -64,
          opacity: 0.25,
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.8,
          },
        });
      }
    }, section);

    return () => ctx.revert();
  }, []);

  // The CSS backdrop has no loop of its own to stop, so pause it while the hero is off-screen
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => {
      section.dataset.paused = String(!entry.isIntersecting);
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const handleHeroClick = (e: ReactMouseEvent<HTMLElement>) => {
    if (!burstLayerRef.current) return;
    if ((e.target as HTMLElement).closest('a, button, input, textarea, select, [role="button"]')) return;
    spawnStardustBurst(burstLayerRef.current, e.clientX, e.clientY);
  };

  const handleCharHover = (e: ReactPointerEvent<HTMLSpanElement>, index: number) => {
    if (!prefersMotion()) return;
    const el = e.currentTarget;
    const tilt = (index % 2 === 0 ? 1 : -1) * (8 + Math.random() * 6);
    gsap.killTweensOf(el);
    gsap
      .timeline()
      .to(el, {
        y: -14,
        scale: 1.18,
        rotation: tilt,
        filter: 'drop-shadow(0 0 14px rgba(253, 224, 71, 0.75))',
        duration: 0.16,
        ease: 'power2.out',
      })
      .to(el, {
        y: 0,
        scale: 1,
        rotation: 0,
        filter: 'drop-shadow(0 0 0px rgba(253, 224, 71, 0))',
        duration: 0.75,
        ease: 'elastic.out(1, 0.35)',
        clearProps: 'transform,filter',
      });
  };

  const handleSocialHover = (e: ReactPointerEvent<HTMLSpanElement>, index: number, enter: boolean) => {
    if (!canUsePointerEffects()) return;
    gsap.to(e.currentTarget, {
      rotation: enter ? (index % 2 === 0 ? -9 : 9) : 0,
      y: enter ? -3 : 0,
      duration: enter ? 0.22 : 0.5,
      ease: enter ? 'back.out(2.2)' : 'elastic.out(1, 0.45)',
      overwrite: 'auto',
    });
  };

  const nameChars = Array.from(String(heroNameHighlight ?? ''));

  return (
    <section
      ref={sectionRef}
      data-scene={sceneStatus}
      onClick={handleHeroClick}
      className="hero-solar relative min-h-screen w-full flex items-center overflow-hidden"
    >
      {/* ── Solar system: CSS first, then the 3D scene in exactly the same place ── */}
      <div className="hero-bg" aria-hidden="true" />
      <SolarBackdrop />
      <div className="solar-probe" aria-hidden="true" />
      {sceneStatus !== 'failed' && <SolarSystemScene onStatus={handleSceneStatus} />}
      <div className="hero-scrim" aria-hidden="true" />
      {/* ── Stardust click burst overlay ── */}
      <div ref={burstLayerRef} className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden="true" />

      {/* ── Text: left on wide screens, below the planets on narrow ones ── */}
      <div ref={textParallaxRef} className="hero-solar__content relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="hero-solar__text flex flex-col items-start text-left w-full min-w-0">
          {/* Status Badge (Optional / Dynamic) */}
          {heroBadge && (
            <div
              data-hero="badge"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold mb-5 backdrop-blur-md"
              style={{
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(52, 211, 153, 0.3)',
                color: '#34d399',
                boxShadow: '0 0 20px rgba(16, 185, 129, 0.2)',
              }}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{heroBadge}</span>
            </div>
          )}

          {/* Greeting & Name */}
          <h1
            data-hero="name"
            className="font-extrabold tracking-tight leading-[1.1] sm:leading-[1.05] mb-5 w-full min-w-0"
          >
            <span
              data-hero="greeting"
              className="inline-block text-lg sm:text-2xl font-semibold mb-2"
              style={{
                color: 'oklch(0.82 0.08 255)',
                letterSpacing: '0.04em',
              }}
            >
              {heroGreeting}
            </span>
            <span
              aria-label={heroNameHighlight}
              className="block text-4xl sm:text-6xl lg:text-7xl xl:text-8xl font-black break-words select-none"
              style={{ letterSpacing: '-0.02em' }}
            >
              {nameChars.map((char, idx) =>
                char === ' ' ? (
                  <span key={`space-${idx}`} aria-hidden="true">
                    {'\u00A0'}
                  </span>
                ) : (
                  <span
                    key={`char-${idx}-${char}`}
                    data-hero-char
                    aria-hidden="true"
                    onPointerEnter={e => handleCharHover(e, idx)}
                    className="inline-block text-gold-shimmer cursor-default will-change-transform"
                  >
                    {char}
                  </span>
                )
              )}
            </span>
            {heroNameRest && (
              <span
                data-hero="name-rest"
                className="block text-2xl sm:text-3xl lg:text-4xl xl:text-5xl font-bold mt-2 sm:mt-3 break-words"
                style={{
                  color: 'oklch(0.97 0.02 85)',
                  letterSpacing: '-0.01em',
                  textShadow: '0 2px 24px rgba(0, 0, 0, 0.8)',
                }}
              >
                {heroNameRest}
              </span>
            )}
          </h1>

          {/* Title */}
          <p
            data-hero="title"
            className="text-base sm:text-xl lg:text-2xl xl:text-3xl font-bold mb-4 sm:mb-5 tracking-tight break-words w-full"
            style={{
              color: 'oklch(0.72 0.18 255)',
              textShadow: '0 2px 20px rgba(0, 0, 0, 0.7)',
            }}
          >
            {heroTitle}
          </p>

          {/* Divider accent line */}
          <div
            data-hero="divider"
            className="h-1 w-20 rounded-full mb-5 sm:mb-6"
            style={{
              background: 'linear-gradient(90deg, #f59e0b 0%, #3b82f6 100%)',
              boxShadow: '0 0 12px rgba(245, 158, 11, 0.5)',
            }}
          />

          {/* Tagline */}
          {heroTagline && (
            <p
              data-hero="tagline"
              className="text-xs sm:text-base lg:text-lg xl:text-xl max-w-lg mb-8 sm:mb-10 leading-relaxed font-normal break-words"
              style={{
                color: 'oklch(0.84 0.05 255)',
                textShadow: '0 1px 12px rgba(0, 0, 0, 0.7)',
              }}
            >
              {heroTagline}
            </p>
          )}

          {/* CTA Buttons */}
          <div
            data-hero="ctas"
            className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 sm:gap-4 mb-8 sm:mb-10 w-full sm:w-auto"
          >
            <span className="inline-flex w-full sm:w-auto">
              <Link
                id="hero-view-projects"
                href={heroCtaProjectsUrl}
                className="group w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3 sm:py-3.5 rounded-xl font-bold text-xs sm:text-sm tracking-wide transition-all duration-300 hover:gap-3.5 hover:scale-[1.03] active:scale-[0.98] shadow-lg"
                style={{
                  background: 'linear-gradient(135deg, #fde047 0%, #f59e0b 60%, #d97706 100%)',
                  color: '#0f172a',
                  boxShadow: '0 4px 25px rgba(245, 158, 11, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.6)',
                }}
              >
                {heroCtaProjects}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </span>

            {heroCtaResumeUrl && (
              <span className="inline-flex w-full sm:w-auto">
                <a
                  href={heroCtaResumeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 sm:px-7 py-3 sm:py-3.5 rounded-xl font-bold text-xs sm:text-sm tracking-wide transition-all duration-300 hover:scale-[1.03] active:scale-[0.98] hover:bg-white/15 hover:border-amber-400/40"
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    color: '#ffffff',
                    border: '1.5px solid rgba(255, 255, 255, 0.25)',
                    backdropFilter: 'blur(16px)',
                    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)',
                  }}
                >
                  <Download className="h-4 w-4" />
                  {heroCtaResume}
                </a>
              </span>
            )}
          </div>

          {/* Social Icons */}
          <div className="flex flex-wrap items-center gap-2.5">
            {socialLinks.map((link, index) => {
              return (
                // The wrapper gets the entrance & playful tilt, the link its hover: never two effects on one element
                <span
                  data-hero="social"
                  key={link.platform}
                  className="inline-flex"
                  onPointerEnter={e => handleSocialHover(e, index, true)}
                  onPointerLeave={e => handleSocialHover(e, index, false)}
                >
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={link.platform}
                  title={link.platform}
                  className="p-3 rounded-xl transition-all duration-200 hover:scale-110"
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(251, 191, 36, 0.3)',
                    color: '#fbbf24',
                    backdropFilter: 'blur(16px)',
                  }}
                  onMouseEnter={e => {
                    const el = e.currentTarget as HTMLElement;
                    el.style.background = '#f59e0b';
                    el.style.borderColor = '#f59e0b';
                    el.style.color = '#0f172a';
                    el.style.boxShadow = '0 0 24px rgba(245, 158, 11, 0.6)';
                  }}
                  onMouseLeave={e => {
                    const el = e.currentTarget as HTMLElement;
                    el.style.background = 'rgba(255, 255, 255, 0.08)';
                    el.style.borderColor = 'rgba(251, 191, 36, 0.3)';
                    el.style.color = '#fbbf24';
                    el.style.boxShadow = '';
                  }}
                >
                  <DynamicIcon name={link.iconName} className="h-4 w-4" />
                </a>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Scroll Down Indicator ── */}
      <div
        data-hero="scroll"
        className="absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 hidden sm:flex flex-col items-center gap-1.5 pointer-events-none transition-opacity duration-300"
        style={{ zIndex: 10 }}
      >
        <span
          className="text-[10px] font-bold tracking-widest uppercase"
          style={{ color: 'oklch(0.65 0.10 255)' }}
        >
          {heroScrollText}
        </span>
        <ChevronDown
          className="h-4 w-4 animate-bounce"
          style={{ color: '#f59e0b' }}
        />
      </div>
    </section>
  );
}
