import type { CSSProperties } from 'react';
import {
  BACKDROP_STAR_COUNT,
  CAMERA_DISTANCE,
  ORBIT_ROLL,
  ORBIT_TILT,
  PLANETS,
  SUN_RADIUS,
  createStars,
  ringAppearance,
  type PlanetConfig,
} from './solar-system';

const STARS = createStars(BACKDROP_STAR_COUNT);

const cssVars = (vars: Record<`--${string}`, string | number>): CSSProperties => vars as CSSProperties;

function Ring({ planet, half }: { planet: PlanetConfig; half: 'back' | 'front' }) {
  if (!planet.ring) return null;
  const { flatten, angle } = ringAppearance(planet);
  return (
    <span
      className={`solar-planet__ring solar-planet__ring--${half}`}
      style={cssVars({
        '--ring': planet.ring.outer,
        '--ring-hole': `${((planet.ring.inner / planet.ring.outer) * 100).toFixed(1)}%`,
        '--ring-flatten': flatten.toFixed(3),
        '--ring-angle': `${angle.toFixed(1)}deg`,
      })}
    />
  );
}

/**
 * Lightweight solar system painted with the server HTML, before any JavaScript runs.
 *
 * Pure CSS 3D transforms with the same camera distance, orbits and periods as the Three.js
 * scene. It stays on screen when WebGL is unavailable. Styles live under "HERO SOLAR SYSTEM"
 * in globals.css.
 */
export function SolarBackdrop() {
  return (
    <div className="solar-backdrop" aria-hidden="true">
      <svg className="absolute inset-0 h-full w-full">
        {[0, 1, 2].map(group => (
          <g key={group} className="solar-stars" style={{ animationDelay: `${group * -1.7}s` }}>
            {STARS.filter((_, i) => i % 3 === group).map(star => (
              <circle
                key={star.phase}
                cx={`${(star.x * 100).toFixed(2)}%`}
                cy={`${(star.y * 100).toFixed(2)}%`}
                r={star.size.toFixed(2)}
                opacity={star.opacity}
              />
            ))}
          </g>
        ))}
      </svg>

      <div className="solar-stage" style={cssVars({ '--camera': CAMERA_DISTANCE, '--sun': SUN_RADIUS })}>
        <div className="solar-space">
          <span className="solar-sun" />
          {PLANETS.map(planet => (
            <div
              key={planet.id}
              className="solar-orbit"
              style={cssVars({
                '--orbit': planet.orbit,
                '--tilt': `${ORBIT_TILT + planet.inclination}deg`,
                '--roll': `${ORBIT_ROLL}deg`,
                '--phase': `${planet.phase}deg`,
                '--period': `${planet.period}s`,
                '--radius': planet.radius,
                '--dark': planet.colors[0],
                '--main': planet.colors[1],
                '--light': planet.colors[2],
              })}
            >
              <span className="solar-orbit__line" />
              <span className="solar-planet" data-planet={planet.id}>
                <Ring planet={planet} half="back" />
                <span className={`solar-planet__disc solar-planet__disc--${planet.kind}`}>
                  <span className="solar-planet__shade" />
                </span>
                <Ring planet={planet} half="front" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
