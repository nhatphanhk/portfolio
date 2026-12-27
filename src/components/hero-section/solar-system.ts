/**
 * Single source of truth for the hero solar system.
 *
 * Both renderers read it: the server-rendered CSS backdrop (`SolarBackdrop.tsx`) and the
 * Three.js scene (`solar-engine.ts`). They share orbit sizes, start angles, periods and the
 * camera distance, so swapping one for the other moves nothing on screen.
 *
 * Lengths are in "solar units"; one unit is `--solar-u` CSS pixels wide (see globals.css).
 * No Three.js import here: this file is part of the first-load bundle and of the unit tests.
 */

export type PlanetId =
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune';

export type PlanetKind = 'rocky' | 'earth' | 'gas' | 'ice';

export interface PlanetConfig {
  id: PlanetId;
  kind: PlanetKind;
  /** Orbit radius, in units */
  orbit: number;
  /** Body radius, in units. Exaggerated: real proportions would make most planets invisible */
  radius: number;
  /** Seconds per orbit */
  period: number;
  /** Start angle in degrees: 0 = right of the Sun, 90 = nearest to the viewer */
  phase: number;
  /** Orbit inclination added to ORBIT_TILT, in degrees */
  inclination: number;
  /** Tilt of the spin axis away from the orbit normal, in degrees */
  axialTilt: number;
  /** Seconds per self-rotation */
  spin: number;
  /** Dark, main and light surface colours */
  colors: [string, string, string];
  atmosphere?: string;
  /** Ring radii as multiples of the body radius */
  ring?: { inner: number; outer: number };
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Camera distance; also the CSS `perspective` of the backdrop */
export const CAMERA_DISTANCE = 24;
export const SUN_RADIUS = 1.45;
/** Orbits lean back by this much (90 would be edge-on) and roll sideways a little */
export const ORBIT_TILT = 70;
export const ORBIT_ROLL = -9;

export const PLANETS: readonly PlanetConfig[] = [
  { id: 'mercury', kind: 'rocky', orbit: 2.2, radius: 0.16, period: 26, phase: 325, inclination: 3, axialTilt: 2, spin: 40, colors: ['#5b534d', '#a3978b', '#d8cdbf'] },
  { id: 'venus', kind: 'ice', orbit: 2.95, radius: 0.26, period: 42, phase: 165, inclination: -2, axialTilt: 4, spin: 60, colors: ['#b97a35', '#e6b566', '#fbe6b3'], atmosphere: '#ffd58a' },
  { id: 'earth', kind: 'earth', orbit: 3.75, radius: 0.29, period: 58, phase: 20, inclination: 0, axialTilt: 23, spin: 24, colors: ['#0d3b7a', '#2f7d4f', '#c8a468'], atmosphere: '#6fb4ff' },
  { id: 'mars', kind: 'rocky', orbit: 4.6, radius: 0.22, period: 78, phase: 222, inclination: 2, axialTilt: 25, spin: 26, colors: ['#6d2d18', '#c1532b', '#eba06e'], atmosphere: '#e08a5c' },
  { id: 'jupiter', kind: 'gas', orbit: 5.9, radius: 0.66, period: 120, phase: 126, inclination: -1, axialTilt: 4, spin: 18, colors: ['#8a5a3a', '#d3a679', '#f5e6cf'] },
  { id: 'saturn', kind: 'gas', orbit: 7.4, radius: 0.54, period: 170, phase: 312, inclination: 2, axialTilt: 24, spin: 20, colors: ['#a8834f', '#dcc08a', '#f6e8c4'], ring: { inner: 1.3, outer: 2.15 } },
  { id: 'uranus', kind: 'ice', orbit: 8.7, radius: 0.38, period: 230, phase: 84, inclination: -2, axialTilt: 60, spin: 30, colors: ['#4aa3b5', '#8fd6de', '#d3f3f4'], atmosphere: '#a8f0f5' },
  { id: 'neptune', kind: 'ice', orbit: 9.7, radius: 0.37, period: 300, phase: 252, inclination: 1, axialTilt: 28, spin: 28, colors: ['#1c3fa8', '#3f74e0', '#9cc3ff'], atmosphere: '#6c9dff' },
];

const RAD = Math.PI / 180;

/**
 * Turns a vector of the orbit plane into scene space (y up, z towards the viewer).
 * Mirrors the CSS chain `rotateZ(roll) rotateX(tilt)`, whose y axis points down.
 */
function orbitToScene(planet: PlanetConfig, v: Vec3): Vec3 {
  const tilt = (ORBIT_TILT + planet.inclination) * RAD;
  const roll = ORBIT_ROLL * RAD;
  const y = v.y * Math.cos(tilt) - v.z * Math.sin(tilt);
  const z = v.y * Math.sin(tilt) + v.z * Math.cos(tilt);
  return {
    x: v.x * Math.cos(roll) - y * Math.sin(roll),
    y: -(v.x * Math.sin(roll) + y * Math.cos(roll)),
    z,
  };
}

/** Point of the orbit at `angle` degrees */
export function orbitPoint(planet: PlanetConfig, angle: number): Vec3 {
  return orbitToScene(planet, {
    x: planet.orbit * Math.cos(angle * RAD),
    y: planet.orbit * Math.sin(angle * RAD),
    z: 0,
  });
}

/** Planet centre after `time` seconds */
export function planetPosition(planet: PlanetConfig, time: number): Vec3 {
  return orbitPoint(planet, planet.phase - (360 * time) / planet.period);
}

/** Unit spin axis (north pole) of a planet */
export function planetAxis(planet: PlanetConfig): Vec3 {
  const tilt = planet.axialTilt * RAD;
  return orbitToScene(planet, { x: Math.sin(tilt), y: 0, z: Math.cos(tilt) });
}

/** Screen projection, in units relative to the Sun with y pointing down as on screen */
export function projectOverview(p: Vec3): { x: number; y: number; scale: number } {
  const scale = CAMERA_DISTANCE / (CAMERA_DISTANCE - p.z);
  return { x: p.x * scale, y: -p.y * scale, scale };
}

/** How a flat ring looks to the viewer: minor/major axis ratio and rotation in degrees */
export function ringAppearance(planet: PlanetConfig): { flatten: number; angle: number } {
  const axis = planetAxis(planet);
  return {
    flatten: Math.abs(axis.z),
    angle: Math.atan2(axis.x, axis.y) / RAD,
  };
}

export interface Star {
  /** Position as a fraction of the hero */
  x: number;
  y: number;
  /** Radius in CSS pixels */
  size: number;
  /** 0 = far, 1 = middle, 2 = near; nearer layers drift faster */
  layer: 0 | 1 | 2;
  /** Twinkle offset, 0..1 */
  phase: number;
  opacity: number;
}

/** Stars drawn by the backdrop; the 3D scene starts with the same ones and adds more */
export const BACKDROP_STAR_COUNT = 84;

/**
 * Deterministic star field: the server, the browser and the 3D scene must agree on it.
 * The first N stars are identical for every `count >= N`.
 */
export function createStars(count: number): Star[] {
  let seed = 0x5eed1e55;
  const random = () => {
    // mulberry32
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => {
    // The backdrop gets a visible mix; the extra stars are mostly small and far away
    const pick = random();
    const layer = i < BACKDROP_STAR_COUNT ? (pick < 0.5 ? 0 : pick < 0.85 ? 1 : 2) : pick < 0.72 ? 0 : pick < 0.95 ? 1 : 2;
    return {
      x: random(),
      y: random(),
      size: [0.55, 0.9, 1.35][layer] * (0.75 + random() * 0.5),
      layer,
      phase: random(),
      opacity: [0.5, 0.75, 0.95][layer],
    };
  });
}
