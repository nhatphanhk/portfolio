import { BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import { createStars } from './solar-system';

/**
 * Stars live in screen space: fractions of the hero, wrapped at the edges. That keeps them on
 * the exact spots of the SVG backdrop, covers any aspect ratio, and lets them drift forever.
 */
const vertexShader = /* glsl */ `
  uniform float uShift;
  uniform float uTime, uTwinkle, uPixelRatio;
  attribute vec4 aStar; // size, depth, phase, opacity
  varying float vAlpha;
  varying float vTint;
  void main() {
    float depth = aStar.y;
    vec2 uv = position.xy + vec2(uShift * (0.25 + depth * 0.75), 0.0);
    // Wrap inside a slightly larger box, so stars never pop at the visible edge
    uv = fract((uv + 0.04) / 1.08) * 1.08 - 0.04;
    gl_Position = vec4(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.99999, 1.0); // farther than any planet
    float wave = 0.5 + 0.5 * sin(uTime * (0.7 + aStar.z * 1.5) + aStar.z * 40.0);
    vAlpha = aStar.w * (1.0 - uTwinkle * 0.6 * wave);
    vTint = aStar.z;
    gl_PointSize = max(aStar.x * 5.0, 2.0) * uPixelRatio;
  }
`;

const fragmentShader = /* glsl */ `
  varying float vAlpha;
  varying float vTint;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (smoothstep(0.55, 0.15, d) + 0.35 * pow(max(1.0 - d, 0.0), 2.0)) * vAlpha;
    vec3 col = mix(vec3(0.86, 0.91, 1.0), vec3(1.0, 0.88, 0.68), step(0.78, vTint));
    a = min(a, 1.0);
    gl_FragColor = vec4(col * a, a);
  }
`;

export interface StarField {
  points: Points;
  /** `shift` in hero widths, for the nearest layer; `twinkle` 0..1 */
  update(time: number, shift: number, twinkle: number): void;
  setPixelRatio(ratio: number): void;
  setCount(count: number): void;
  dispose(): void;
}

export function createStarField(count: number): StarField {
  const stars = createStars(count);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(stars.flatMap(s => [s.x, s.y, 0])), 3));
  geometry.setAttribute(
    'aStar',
    new BufferAttribute(Float32Array.from(stars.flatMap(s => [s.size, s.layer / 2, s.phase, s.opacity])), 4)
  );
  const uniforms = {
    uShift: { value: 0 },
    uTime: { value: 0 },
    uTwinkle: { value: 1 },
    uPixelRatio: { value: 1 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  // Before the other transparent layers; the depth above keeps them behind the planets
  points.renderOrder = -2;

  return {
    points,
    update(time, shift, twinkle) {
      uniforms.uTime.value = time;
      uniforms.uShift.value = shift;
      uniforms.uTwinkle.value = twinkle;
    },
    setPixelRatio(ratio) {
      uniforms.uPixelRatio.value = ratio;
    },
    setCount(visible) {
      geometry.setDrawRange(0, visible);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
