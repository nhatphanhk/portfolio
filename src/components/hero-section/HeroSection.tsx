'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Download, ArrowRight, ChevronDown } from 'lucide-react';
import gsap from 'gsap';
import DynamicIcon from '@/components/ui/DynamicIcon';
import { useLanguage } from '@/lib/i18n/context';

const RealisticSun = dynamic(
  () => import('./RealisticSun').then(mod => mod.RealisticSun),
  { ssr: false }
);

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
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  // The sun column is `hidden xl:flex`; don't download/boot its WebGL scene where it can't be seen
  const [canShowSun, setCanShowSun] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 1280px)');
    const update = () => setCanShowSun(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);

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

  // ── Three.js Cosmic Starfield with Soft Circular Sprites ──────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia('(min-width: 1280px), (prefers-reduced-motion: reduce)').matches) return;

    let frameId: number;
    let disposed = false;

    const initThree = () => {
      import('three').then((THREE) => {
        if (disposed) return;

        const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 400);
        camera.position.z = 60;

        // Helper: Create soft circular radial gradient star texture (NO CHUNKY SQUARES)
        const createStarTexture = () => {
          const texCanvas = document.createElement('canvas');
          texCanvas.width = 64;
          texCanvas.height = 64;
          const ctx = texCanvas.getContext('2d')!;
          const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
          grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
          grad.addColorStop(0.2, 'rgba(255, 235, 170, 0.85)');
          grad.addColorStop(0.5, 'rgba(160, 200, 255, 0.35)');
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 64, 64);
          const texture = new THREE.CanvasTexture(texCanvas);
          texture.needsUpdate = true;
          return texture;
        };

        const starTexture = createStarTexture();

        const makeParticles = (
          count: number,
          color: number,
          size: number,
          opacity: number,
          spread: number
        ) => {
          const positions = new Float32Array(count * 3);
          for (let i = 0; i < count * 3; i++) {
            positions[i] = (Math.random() - 0.5) * spread;
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          const mat = new THREE.PointsMaterial({
            size,
            map: starTexture,
            transparent: true,
            opacity,
            color,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          return { points: new THREE.Points(geo, mat), geo, mat };
        };

        // Layer 1: Distant soft ambient stars
        const distantStars = makeParticles(650, 0xb0c4de, 0.65, 0.55, 300);
        scene.add(distantStars.points);

        // Layer 2: Warm gold / amber cosmic dust
        const goldStars = makeParticles(280, 0xffd180, 0.9, 0.75, 220);
        scene.add(goldStars.points);

        // Layer 3: Close sparkling prominent stars
        const brightStars = makeParticles(90, 0xffffff, 1.4, 0.9, 160);
        scene.add(brightStars.points);

        // Parallax mouse follow
        const mouse = { x: 0, y: 0 };
        const onMouseMove = (e: MouseEvent) => {
          mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
          mouse.y = -(e.clientY / window.innerHeight - 0.5) * 2;
        };
        window.addEventListener('mousemove', onMouseMove, { passive: true });

        // Pause rendering when scrolled away or the tab is hidden (same approach as RealisticSun).
        // Two independent flags so one signal can't override the other.
        const desktop = window.matchMedia('(min-width: 1280px)');
        let inView = true;
        let pageVisible = document.visibilityState === 'visible';
        const observer = new IntersectionObserver(
          entries => {
            entries.forEach(entry => {
              inView = entry.isIntersecting;
            });
          },
          { threshold: 0.01 }
        );
        observer.observe(canvas);
        const onVisibilityChange = () => {
          pageVisible = document.visibilityState === 'visible';
        };
        document.addEventListener('visibilitychange', onVisibilityChange);

        // Reduced motion: slow drift, no pointer parallax
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const timeScale = reducedMotion ? 0.25 : 1;

        const onResize = () => {
          camera.aspect = window.innerWidth / window.innerHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(window.innerWidth, window.innerHeight);
        };
        window.addEventListener('resize', onResize);

        const clock = new THREE.Clock();
        const animate = () => {
          frameId = requestAnimationFrame(animate);
          if (!inView || !pageVisible || desktop.matches) return;
          const t = clock.getElapsedTime() * timeScale;

          distantStars.points.rotation.y = t * 0.008;
          distantStars.points.rotation.x = t * 0.004;

          goldStars.points.rotation.y = -t * 0.012;
          goldStars.points.rotation.z = t * 0.005;

          brightStars.points.rotation.x = t * 0.015;
          brightStars.points.rotation.y = t * 0.006;

          if (!reducedMotion) {
            camera.position.x += (mouse.x * 1.5 - camera.position.x) * 0.02;
            camera.position.y += (mouse.y * 1.5 - camera.position.y) * 0.02;
          }
          renderer.render(scene, camera);
        };
        animate();

        // Store cleanup references on the canvas element
        (canvas as unknown as Record<string, () => void>).__threeCleanup = () => {
          cancelAnimationFrame(frameId);
          observer.disconnect();
          document.removeEventListener('visibilitychange', onVisibilityChange);
          window.removeEventListener('mousemove', onMouseMove);
          window.removeEventListener('resize', onResize);
          starTexture.dispose();
          [distantStars, goldStars, brightStars].forEach(p => {
            p.geo.dispose();
            p.mat.dispose();
          });
          renderer.dispose();
          renderer.forceContextLoss();
        };
      }).catch(error => console.warn('Starfield unavailable:', error));
    };

    // Defer WebGL particle computation to idle time to prioritize main-thread hydration
    const idleId =
      typeof window !== 'undefined' && 'requestIdleCallback' in window
        ? (window as any).requestIdleCallback(initThree, { timeout: 1500 })
        : setTimeout(initThree, 100);

    return () => {
      disposed = true;
      if (typeof window !== 'undefined' && 'cancelIdleCallback' in window && typeof idleId === 'number') {
        (window as any).cancelIdleCallback(idleId);
      } else {
        clearTimeout(idleId);
      }
      cancelAnimationFrame(frameId);
      const cleanup = (canvas as unknown as Record<string, () => void>)?.__threeCleanup;
      if (cleanup) cleanup();
    };
  }, []);

  // ── GSAP Entrance Timeline (Optimized for LCP: keeps text visible without zero-opacity delay) ──
  useEffect(() => {
    if (!sectionRef.current) return;
    const ctx = gsap.matchMedia();
    ctx.add('(prefers-reduced-motion: no-preference)', () => {
      const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
      // Animate transforms only for hero headings so Chrome records LCP immediately on initial paint
      tl.from('[data-hero="badge"]', { opacity: 0, y: -10, duration: 0.5 }, 0)
        .from('[data-hero="name"]', { x: -30, duration: 0.7 }, 0.1)
        .from('[data-hero="title"]', { x: -20, duration: 0.6 }, '-=0.4')
        .from('[data-hero="tagline"]', { x: -16, duration: 0.5 }, '-=0.3')
        .fromTo('[data-hero="ctas"]', { opacity: 0, y: 15 }, { opacity: 1, y: 0, duration: 0.5 }, '-=0.2')
        .fromTo('[data-hero="social"]', { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, stagger: 0.08 }, '-=0.2')
        .fromTo('[data-hero="sun-container"]', { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 1.0 }, 0)
        .fromTo('[data-hero="scroll"]', { opacity: 0 }, { opacity: 1, duration: 0.4 }, '-=0.2');
    }, sectionRef);
    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative min-h-screen w-full flex items-center overflow-hidden"
    >
      {/* ── Complete Cosmic Space Sky Background ── */}
      <div className="hero-bg" aria-hidden="true" />

      {/* ── Three.js Soft Starfield ── */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full max-w-full max-h-full pointer-events-none"
        style={{ zIndex: 2 }}
        aria-hidden="true"
      />

      {/* ── Soft Edge Vignette to Frame Cosmic Depth ── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 3,
          background: 'radial-gradient(ellipse 110% 110% at 50% 50%, transparent 40%, rgba(3, 7, 18, 0.6) 100%)',
        }}
        aria-hidden="true"
      />

      {/* ── Two-Column Layout (Content Left, Sun Right) ── */}
      <div
        className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-28 sm:pt-28 sm:pb-32 grid grid-cols-1 xl:grid-cols-2 gap-8 xl:gap-10 items-center"
        style={{ zIndex: 10 }}
      >
        {/* ══ LEFT — Text Content ══════════════════════════════════════════ */}
        <div className="flex flex-col items-start text-left w-full min-w-0">
          {/* Status Badge (Optional / Dynamic) */}
          {heroBadge && (
            <div
              data-hero="badge"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold mb-5 backdrop-blur-md transition-all duration-300"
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
                <a
                  data-hero="social"
                  key={link.platform}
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
              );
            })}
          </div>
        </div>

        {/* ══ RIGHT — Realistic Celestial Sun Visual ══════════════════════════ */}
        <div
          data-hero="sun-container"
          className="relative hidden xl:flex items-center justify-center min-h-[420px] xl:min-h-[540px]"
        >
          {/* Ambient Warm Atmosphere Glow */}
          <div
            className="absolute rounded-full pointer-events-none"
            style={{
              width: '130%',
              height: '130%',
              background: 'radial-gradient(circle, rgba(255, 179, 0, 0.14) 0%, rgba(245, 124, 0, 0.06) 35%, rgba(230, 81, 0, 0.02) 60%, transparent 75%)',
              filter: 'blur(50px)',
              animation: 'corona-pulse 7s ease-in-out infinite',
            }}
            aria-hidden="true"
          />

          {!webglFailed ? (
            canShowSun && <RealisticSun onFallback={() => setWebglFailed(true)} />
          ) : (
            /* Fallback CSS Sun Orb */
            <div className="realistic-sun-orb" aria-hidden="true">
              <div
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{
                  width: '140%',
                  height: '1.5px',
                  background: 'linear-gradient(90deg, transparent 0%, rgba(255, 245, 157, 0.45) 50%, transparent 100%)',
                  filter: 'blur(1px)',
                  boxShadow: '0 0 10px 1px rgba(255, 213, 79, 0.4)',
                }}
              />
              <div
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none"
                style={{
                  width: '32%',
                  height: '32%',
                  background: 'radial-gradient(circle, #fffde7 0%, rgba(255, 249, 196, 0.7) 40%, rgba(255, 236, 179, 0.3) 75%, transparent 100%)',
                  filter: 'blur(4px)',
                }}
              />
            </div>
          )}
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
