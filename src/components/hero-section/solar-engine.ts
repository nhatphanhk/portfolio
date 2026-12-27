import { MathUtils, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { createPlanets } from './planet-model';
import { BACKDROP_STAR_COUNT, CAMERA_DISTANCE, PLANETS, SUN_RADIUS } from './solar-system';
import { createStarField } from './star-field';
import { createSun } from './sun-model';

export interface SolarEngineOptions {
  /** Element the canvas fills */
  container: HTMLElement;
  /** `.solar-probe`: marks the Sun's centre and the size of one unit */
  probe: HTMLElement;
  /** Orbit time of the CSS backdrop, read right before the first frame */
  getStartTime(): number;
  onReady(): void;
  onContextLost(): void;
}

export interface SolarEngine {
  dispose(): void;
}

const PIXEL_RATIO_MIN = 0.75;
/** Hero widths per second of the nearest star layer; the farther ones drift slower */
const STAR_DRIFT = 0.0015;

/**
 * One canvas, one scene, one render loop. The scene only plays by itself: it takes no input.
 * Throws when WebGL is unavailable.
 */
export function createSolarEngine(options: SolarEngineOptions): SolarEngine {
  const { container, probe } = options;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Phones, tablets and narrow windows get a lighter scene */
  const isLight = !window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 768px)').matches;

  const canvas = document.createElement('canvas');
  canvas.className = 'block h-full w-full';
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  container.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera();
  camera.position.set(0, 0, CAMERA_DISTANCE);
  camera.near = 1;
  camera.far = 80;
  let starCount = isLight ? 380 : 1100;
  const stars = createStarField(starCount);
  const sun = createSun(SUN_RADIUS, CAMERA_DISTANCE, isLight ? 40 : 90);
  const planets = createPlanets(PLANETS);
  scene.add(stars.points, sun.group, planets.group);

  // ── Layout: measured from CSS, so both renderers always agree ─────────────
  let pixelRatio = Math.min(window.devicePixelRatio, isLight ? 1.75 : 1.5);
  const applyPixelRatio = () => {
    renderer.setPixelRatio(pixelRatio);
    stars.setPixelRatio(pixelRatio);
    sun.setPixelRatio(pixelRatio);
  };
  const measure = () => {
    const { left, top, width, height } = container.getBoundingClientRect();
    const mark = probe.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = 2 * MathUtils.RAD2DEG * Math.atan(height / 2 / (CAMERA_DISTANCE * mark.width));
    // Lens shift: the Sun lands on its spot in the layout, not on the canvas centre
    camera.setViewOffset(width, height, width / 2 - (mark.left - left), height / 2 - (mark.top - top), width, height);
    camera.updateMatrixWorld();
  };

  let time = 0;
  let startTime = 0;
  const render = (dt: number) => {
    if (!motion.matches) time += dt;
    planets.update(time);
    sun.update(time, camera);
    stars.update(time, (time - startTime) * STAR_DRIFT, motion.matches ? 0 : 1);
    renderer.render(scene, camera);
  };

  // ── Loop: stops completely while the hero is off-screen or the tab is hidden ──
  let frame = 0;
  let last = 0;
  let ready = false;
  let disposed = false;
  let inView = true;
  const budget = { frames: 0, total: 0, warmup: 20 };

  /** Drop resolution, then stars, when the device cannot keep up */
  const adaptQuality = (dt: number) => {
    if (dt > 0.25) return;
    if (budget.warmup-- > 0) return;
    budget.total += dt;
    if (++budget.frames < 45) return;
    const average = budget.total / budget.frames;
    budget.frames = budget.total = 0;
    if (average < (isLight ? 0.036 : 0.021)) return;
    if (pixelRatio > PIXEL_RATIO_MIN) {
      pixelRatio = Math.max(PIXEL_RATIO_MIN, pixelRatio * 0.8);
      applyPixelRatio();
      measure();
      budget.warmup = 10;
    } else if (starCount > BACKDROP_STAR_COUNT) {
      starCount = Math.max(BACKDROP_STAR_COUNT, Math.floor(starCount / 2));
      stars.setCount(starCount);
    }
  };

  const canRun = () => ready && !disposed && inView && document.visibilityState === 'visible';
  const tick = (now: number) => {
    frame = 0;
    if (!canRun()) return;
    const elapsed = (now - last) / 1000;
    last = now;
    adaptQuality(elapsed);
    // Clamped, so a paused scene resumes from where it stopped
    render(Math.min(Math.max(elapsed, 0), 0.05));
    if (!motion.matches) frame = requestAnimationFrame(tick);
  };
  /** (Re)starts the loop; with reduced motion this draws a single still frame */
  const wake = () => {
    if (frame || !canRun()) return;
    last = performance.now();
    budget.warmup = 20;
    frame = requestAnimationFrame(tick);
  };

  const resizeObserver = new ResizeObserver(() => {
    measure();
    if (!canRun()) return;
    // Resizing clears the canvas: redraw in the same frame to avoid a blank flash
    render(0);
    wake();
  });
  const viewObserver = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    wake();
  });
  const onContextLost = (event: Event) => {
    event.preventDefault();
    if (!disposed) options.onContextLost();
  };

  applyPixelRatio();
  measure();
  canvas.addEventListener('webglcontextlost', onContextLost);
  document.addEventListener('visibilitychange', wake);
  motion.addEventListener('change', wake);
  resizeObserver.observe(container);
  resizeObserver.observe(probe);
  viewObserver.observe(container);

  // Compile in the background first, so the hand-over does not block the page
  void renderer.compileAsync(scene, camera).then(() => {
    if (disposed) return;
    time = startTime = options.getStartTime();
    measure();
    render(0);
    ready = true;
    options.onReady();
    wake();
  });

  return {
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      viewObserver.disconnect();
      document.removeEventListener('visibilitychange', wake);
      motion.removeEventListener('change', wake);
      stars.dispose();
      sun.dispose();
      planets.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
