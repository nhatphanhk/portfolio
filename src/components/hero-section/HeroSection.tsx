'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Download, ArrowRight, ChevronDown } from 'lucide-react';
import gsap from 'gsap';
import DynamicIcon from '@/components/ui/DynamicIcon';
import { useLanguage } from '@/lib/i18n/context';
import { SolarBackdrop } from './SolarBackdrop';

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
  const [sceneStatus, setSceneStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  const defaultTitle = isEn && profile.translations?.en?.title ? profile.translations.en.title : profile.title;
  const defaultTagline = (isEn && (profile as any).translations?.en?.tagline) || profile.tagline;

  const defaultFirst = profile.name ? profile.name.split(' ')[0] : 'Phan';
  const defaultRest = profile.name ? profile.name.split(' ').slice(1).join(' ') : '';

  const getC = (key: string, fallback: string) => {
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

  // ── GSAP Entrance Timeline (Optimized for LCP: keeps text visible without zero-opacity delay) ──
  useEffect(() => {
    if (!sectionRef.current || entrancePlayed) return;
    const ctx = gsap.matchMedia();
    ctx.add('(prefers-reduced-motion: no-preference)', () => {
      const tl = gsap.timeline({
        defaults: { ease: 'power2.out' },
        onComplete: () => {
          entrancePlayed = true;
        },
      });
      // Animate transforms only for hero headings so Chrome records LCP immediately on initial paint
      tl.from('[data-hero="badge"]', { opacity: 0, y: -10, duration: 0.5 }, 0)
        .from('[data-hero="name"]', { x: -30, duration: 0.7 }, 0.1)
        .from('[data-hero="title"]', { x: -20, duration: 0.6 }, '-=0.4')
        .from('[data-hero="tagline"]', { x: -16, duration: 0.5 }, '-=0.3')
        .fromTo('[data-hero="ctas"]', { opacity: 0, y: 15 }, { opacity: 1, y: 0, duration: 0.5 }, '-=0.2')
        .fromTo('[data-hero="social"]', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, stagger: 0.08 }, '-=0.2')
        .fromTo('[data-hero="scroll"]', { opacity: 0 }, { opacity: 1, duration: 0.4 }, '-=0.2');
    }, sectionRef);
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

  return (
    <section
      ref={sectionRef}
      data-scene={sceneStatus}
      className="hero-solar relative min-h-screen w-full flex items-center overflow-hidden"
    >
      {/* ── Solar system: CSS first, then the 3D scene in exactly the same place ── */}
      <div className="hero-bg" aria-hidden="true" />
      <SolarBackdrop />
      <div className="solar-probe" aria-hidden="true" />
      {sceneStatus !== 'failed' && <SolarSystemScene onStatus={setSceneStatus} />}
      <div className="hero-scrim" aria-hidden="true" />

      {/* ── Text: left on wide screens, below the planets on narrow ones ── */}
      <div className="hero-solar__content relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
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
              className="block text-lg sm:text-2xl font-semibold mb-2"
              style={{
                color: 'oklch(0.82 0.08 255)',
                letterSpacing: '0.04em',
              }}
            >
              {heroGreeting}
            </span>
            <span
              className="block text-4xl sm:text-6xl lg:text-7xl xl:text-8xl text-gold-shimmer font-black break-words"
              style={{ letterSpacing: '-0.02em' }}
            >
              {heroNameHighlight}
            </span>
            {heroNameRest && (
              <span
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
            <Link
              id="hero-view-projects"
              href={heroCtaProjectsUrl}
              className="group inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3 sm:py-3.5 rounded-xl font-bold text-xs sm:text-sm tracking-wide transition-all duration-300 hover:gap-3.5 hover:scale-[1.03] active:scale-[0.98] shadow-lg"
              style={{
                background: 'linear-gradient(135deg, #fde047 0%, #f59e0b 60%, #d97706 100%)',
                color: '#0f172a',
                boxShadow: '0 4px 25px rgba(245, 158, 11, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.6)',
              }}
            >
              {heroCtaProjects}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>

            {heroCtaResumeUrl && (
              <a
                href={heroCtaResumeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-6 sm:px-7 py-3 sm:py-3.5 rounded-xl font-bold text-xs sm:text-sm tracking-wide transition-all duration-300 hover:scale-[1.03] active:scale-[0.98] hover:bg-white/15 hover:border-amber-400/40"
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
            )}
          </div>

          {/* Social Icons */}
          <div className="flex flex-wrap items-center gap-2.5">
            {socialLinks.map(link => {
              return (
                // The wrapper gets the entrance, the link its hover: never two effects on one element
                <span data-hero="social" key={link.platform} className="inline-flex">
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
