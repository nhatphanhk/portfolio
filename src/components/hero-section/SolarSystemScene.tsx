'use client';

import { useEffect, useRef } from 'react';
import { createSolarEngine, type SolarEngine } from './solar-engine';

interface SolarSystemSceneProps {
  /** Must be stable: a new function would restart the scene */
  onStatus: (status: 'ready' | 'failed') => void;
}

/** Orbit time already played by the CSS backdrop, in seconds */
function readBackdropTime(root: HTMLElement | null): number {
  const animation = root?.querySelector('.solar-planet')?.getAnimations()[0];
  const current = animation?.currentTime;
  return typeof current === 'number' ? current / 1000 : 0;
}

/** Runs `callback` at an idle moment after the first paint, so 3D never delays the page itself */
function afterFirstPaint(callback: () => void): () => void {
  let cancelIdle = () => {};
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    observer.disconnect();
    window.clearTimeout(fallback);
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(callback, { timeout: 1000 });
      cancelIdle = () => window.cancelIdleCallback(id);
    } else {
      const id = setTimeout(callback, 50);
      cancelIdle = () => clearTimeout(id);
    }
  };
  const observer = new PerformanceObserver(list => {
    if (list.getEntriesByName('first-contentful-paint').length > 0) start();
  });
  const fallback = window.setTimeout(start, 4000);
  observer.observe({ type: 'paint', buffered: true });
  return () => {
    started = true;
    observer.disconnect();
    window.clearTimeout(fallback);
    cancelIdle();
  };
}

/** React shell around the Three.js engine. Loaded on demand, in the browser only. */
export function SolarSystemScene({ onStatus }: SolarSystemSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const hero = container?.closest<HTMLElement>('.hero-solar');
    const probe = hero?.querySelector<HTMLElement>('.solar-probe');
    if (!container || !hero || !probe) return;

    let engine: SolarEngine | null = null;
    const cancelStart = afterFirstPaint(() => {
      try {
        engine = createSolarEngine({
          container,
          probe,
          getStartTime: () => readBackdropTime(hero),
          onReady: () => onStatus('ready'),
          onContextLost: () => onStatus('failed'),
        });
      } catch (error) {
        console.warn('WebGL unavailable, keeping the CSS solar system:', error);
        onStatus('failed');
      }
    });

    return () => {
      cancelStart();
      engine?.dispose();
    };
  }, [onStatus]);

  return <div ref={containerRef} className="solar-canvas" aria-hidden="true" />;
}
