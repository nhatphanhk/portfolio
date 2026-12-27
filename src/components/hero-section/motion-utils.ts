import gsap from 'gsap';

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';
const MOTION_OK_QUERY = '(prefers-reduced-motion: no-preference)';

export function canUsePointerEffects(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(MOTION_OK_QUERY).matches && window.matchMedia(FINE_POINTER_QUERY).matches;
}

export function prefersMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(MOTION_OK_QUERY).matches;
}

const SPARK_COLORS = ['#fde047', '#fbbf24', '#f59e0b', '#93c5fd', '#ffffff'];

/**
 * Spawns a brief playful burst of golden/cosmic stardust at the clicked point.
 * Cleans up its own DOM nodes immediately when done.
 */
export function spawnStardustBurst(container: HTMLElement, clientX: number, clientY: number): void {
  if (!prefersMotion()) return;
  // Cap concurrent particles so rapid clicks never degrade performance
  if (container.childElementCount > 48) return;

  const rect = container.getBoundingClientRect();
  const originX = clientX - rect.left;
  const originY = clientY - rect.top;

  const group = document.createElement('div');
  group.style.position = 'absolute';
  group.style.left = `${originX}px`;
  group.style.top = `${originY}px`;
  group.style.width = '0px';
  group.style.height = '0px';
  group.style.pointerEvents = 'none';
  container.appendChild(group);

  const ring = document.createElement('span');
  ring.style.position = 'absolute';
  ring.style.left = '-10px';
  ring.style.top = '-10px';
  ring.style.width = '20px';
  ring.style.height = '20px';
  ring.style.borderRadius = '9999px';
  ring.style.border = '1.5px solid rgba(253, 224, 71, 0.85)';
  ring.style.boxShadow = '0 0 12px rgba(251, 191, 36, 0.45)';
  group.appendChild(ring);

  const tl = gsap.timeline({
    onComplete: () => {
      group.remove();
    },
  });

  tl.fromTo(
    ring,
    { scale: 0.35, opacity: 0.85 },
    { scale: 2.6, opacity: 0, duration: 0.55, ease: 'power2.out' },
    0
  );

  const count = 10;
  for (let i = 0; i < count; i++) {
    const spark = document.createElement('span');
    const isStar = i % 2 === 0;
    const size = isStar ? 6 + Math.random() * 4 : 3 + Math.random() * 3;
    const color = SPARK_COLORS[i % SPARK_COLORS.length];

    spark.style.position = 'absolute';
    spark.style.left = `${-size / 2}px`;
    spark.style.top = `${-size / 2}px`;
    spark.style.width = `${size}px`;
    spark.style.height = `${size}px`;
    spark.style.background = color;
    spark.style.borderRadius = isStar ? '2px' : '9999px';
    spark.style.boxShadow = `0 0 8px ${color}`;
    group.appendChild(spark);

    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const distance = 28 + Math.random() * 48;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance + 10;

    tl.fromTo(
      spark,
      { x: 0, y: 0, scale: 1, rotation: isStar ? 45 : 0, opacity: 1 },
      {
        x: dx,
        y: dy,
        scale: 0.15,
        rotation: isStar ? 225 : 90,
        opacity: 0,
        duration: 0.55 + Math.random() * 0.3,
        ease: 'power2.out',
      },
      0
    );
  }
}
