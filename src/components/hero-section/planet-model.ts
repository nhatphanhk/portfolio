import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { orbitPoint, planetAxis, planetPosition, type PlanetConfig, type PlanetKind } from './solar-system';
import { NOISE_GLSL } from './sun-model';

/** Hex to raw sRGB: the shaders write display values directly, like the Sun's */
function rgb(hex: string): Vector3 {
  const n = parseInt(hex.slice(1), 16);
  return new Vector3((n >> 16) & 255, (n >> 8) & 255, n & 255).divideScalar(255);
}

const planetVertexShader = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main() {
    vPos = position;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** Each surface sets `col` and `gloss` from the unit position `p` on the sphere */
const SURFACES: Record<PlanetKind, string> = {
  rocky: /* glsl */ `
    float n = fbm3(p * 2.1 + uSeed) * 0.5 + 0.5;
    float fine = fbm3(p * 9.0 + uSeed) * 0.5 + 0.5;
    col = mix(uDark, uMain, smoothstep(0.25, 0.6, n));
    col = mix(col, uLight, smoothstep(0.55, 0.95, n * 0.7 + fine * 0.35));
    col *= 0.78 + 0.4 * fine;
  `,
  earth: /* glsl */ `
    float land = fbm3(p * 1.5 + uSeed) + 0.25 * snoise(p * 6.0 + uSeed);
    float coast = smoothstep(0.02, 0.09, land);
    vec3 ground = mix(uMain, uLight, smoothstep(0.1, 0.6, snoise(p * 3.0 + 7.0) * 0.5 + 0.5 - abs(p.y) * 0.4));
    col = mix(uDark * (0.85 + 0.5 * smoothstep(-0.5, 0.0, land)), ground, coast);
    col = mix(col, vec3(0.94, 0.97, 1.0), smoothstep(0.8, 0.9, abs(p.y) + land * 0.08));
    float cloud = fbm3(p * vec3(2.2, 4.0, 2.2) + vec3(uTime * 0.01, 3.0, 0.0));
    col = mix(col, vec3(1.0), smoothstep(0.12, 0.6, cloud) * 0.85);
    gloss = (1.0 - coast) * 0.5;
  `,
  gas: /* glsl */ `
    float swirl = fbm3(vec3(p.x * 2.5, p.y * 9.0, p.z * 2.5) + uSeed);
    float lat = p.y + swirl * 0.03;
    float bands = 0.5 + 0.5 * sin(lat * 17.0 + 1.2 * sin(lat * 7.0 + uSeed));
    float detail = snoise(vec3(p.x * 3.0, lat * 30.0, p.z * 3.0)) * 0.5 + 0.5;
    col = mix(uMain, uLight, smoothstep(0.25, 0.8, bands));
    col = mix(col, uDark, smoothstep(0.72, 1.0, 1.0 - bands) * uContrast);
    col *= 0.9 + 0.16 * detail;
    col *= 1.0 - 0.25 * smoothstep(0.7, 1.0, abs(p.y));
    // Great storm
    vec2 storm = vec2((atan(p.z, p.x) - 0.9) * 1.6, (p.y + 0.36) * 4.2);
    col = mix(col, vec3(0.74, 0.32, 0.2), smoothstep(0.55, 0.3, length(storm)) * 0.85 * uContrast);
  `,
  ice: /* glsl */ `
    float haze = fbm3(vec3(p.x * 1.4, p.y * 4.5, p.z * 1.4) + uSeed + uTime * 0.005) * 0.5 + 0.5;
    col = mix(uMain, uLight, smoothstep(0.35, 0.95, haze) * 0.7);
    col = mix(col, uDark, smoothstep(0.55, 0.05, haze) * 0.6);
  `,
};

const planetFragmentShader = (kind: PlanetKind) => /* glsl */ `
  uniform vec3 uDark, uMain, uLight;
  uniform float uTime, uSeed, uAmbient, uContrast;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vWorld;
  ${NOISE_GLSL}
  void main() {
    vec3 p = normalize(vPos);
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 L = normalize(-vWorld); // the Sun sits at the origin
    vec3 col;
    float gloss = 0.0;
    ${SURFACES[kind]}
    float day = smoothstep(-0.12, 0.85, dot(N, L));
    col *= uAmbient + (1.12 - uAmbient) * day;
    col += vec3(1.0, 0.92, 0.75) * gloss * day * pow(max(dot(reflect(-L, N), V), 0.0), 28.0);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const atmosphereFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAmbient;
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorld);
    // Back faces only: strongest where the shell passes behind the limb, zero at its outer edge
    float glow = pow(clamp(-dot(N, V) * 2.1, 0.0, 1.0), 2.5);
    float day = smoothstep(-0.35, 0.6, dot(N, normalize(-vWorld)));
    float a = glow * (0.15 * uAmbient + 0.75 * day);
    gl_FragColor = vec4(uColor * a, a);
  }
`;

const ringFragmentShader = /* glsl */ `
  uniform vec3 uMain, uLight, uCenter;
  uniform float uInner, uOuter, uRadius, uAmbient;
  varying vec3 vPos;
  varying vec3 vWorld;
  ${NOISE_GLSL}
  void main() {
    float r = (length(vPos.xy) - uInner) / (uOuter - uInner);
    float grain = snoise(vec3(r * 26.0, 0.0, 1.0)) * 0.5 + 0.5;
    // Thin ringlets shimmer when the ring is only a few pixels wide: average them out
    grain = mix(grain, 0.5, clamp(fwidth(r) * 20.0, 0.0, 1.0));
    float alpha = smoothstep(0.0, 0.06, r) * smoothstep(1.0, 0.94, r) * (0.5 + 0.45 * grain);
    alpha *= mix(0.45, 1.0, smoothstep(0.05, 0.35, r));
    alpha *= 1.0 - 0.9 * smoothstep(0.03, 0.0, abs(r - 0.72)); // Cassini gap
    // Shadow cast by the planet
    vec3 L = normalize(-uCenter);
    vec3 d = vWorld - uCenter;
    float along = dot(d, L);
    float lit = along > 0.0 ? 1.0 : smoothstep(uRadius * 0.94, uRadius * 1.06, length(d - L * along));
    vec3 col = mix(uMain, uLight, grain) * mix(0.35 + uAmbient * 0.5, 1.05, lit);
    gl_FragColor = vec4(col, alpha);
  }
`;

const SPHERE_POLE = new Vector3(0, 1, 0);
const RING_NORMAL = new Vector3(0, 0, 1);

export interface PlanetSystem {
  group: Group;
  update(time: number): void;
  dispose(): void;
}

const ORBIT_OPACITY = 0.2;
const ATMOSPHERE_SCALE = 1.09;
/** Light on the night side; the scene is always seen from the front, so it stays fairly bright */
const AMBIENT = 0.6;

export function createPlanets(configs: readonly PlanetConfig[]): PlanetSystem {
  const group = new Group();
  const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };

  const sphere = own(new SphereGeometry(1, 64, 48));
  const orbitMat = own(new LineBasicMaterial({ transparent: true, opacity: ORBIT_OPACITY, depthWrite: false }));
  // 148,178,235 written as display values, matching .solar-orbit__line
  orbitMat.color.setRGB(148 / 255, 178 / 255, 235 / 255, 'srgb');

  const updates = configs.map((config, index) => {
    const points = Array.from({ length: 180 }, (_, i) => orbitPoint(config, i * 2));
    const orbitGeo = own(new BufferGeometry());
    orbitGeo.setAttribute('position', new Float32BufferAttribute(points.flatMap(p => [p.x, p.y, p.z]), 3));
    const orbit = new LineLoop(orbitGeo, orbitMat);
    // Drawn before the Sun and its glow
    orbit.renderOrder = -1;
    group.add(orbit);

    const axis = new Vector3().copy(planetAxis(config) as Vector3);
    const center = new Vector3();
    const [dark, main, light] = config.colors.map(rgb);
    const uniforms = {
      uDark: { value: dark },
      uMain: { value: main },
      uLight: { value: light },
      uTime: { value: 0 },
      uSeed: { value: index * 3.7 + 1.3 },
      uAmbient: { value: AMBIENT },
      uContrast: { value: config.id === 'jupiter' ? 1 : 0.25 },
    };
    const body = new Mesh(
      sphere,
      own(new ShaderMaterial({ uniforms, vertexShader: planetVertexShader, fragmentShader: planetFragmentShader(config.kind) }))
    );
    body.scale.setScalar(config.radius);
    group.add(body);

    const attached: Mesh[] = [];
    if (config.atmosphere) {
      const shell = new Mesh(
        sphere,
        own(new ShaderMaterial({
          uniforms: { uColor: { value: rgb(config.atmosphere) }, uAmbient: uniforms.uAmbient },
          vertexShader: planetVertexShader,
          fragmentShader: atmosphereFragmentShader,
          side: BackSide,
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          premultipliedAlpha: true,
        }))
      );
      shell.scale.setScalar(config.radius * ATMOSPHERE_SCALE);
      attached.push(shell);
    }
    if (config.ring) {
      const inner = config.radius * config.ring.inner;
      const outer = config.radius * config.ring.outer;
      const ring = new Mesh(
        own(new RingGeometry(inner, outer, 160, 1)),
        own(new ShaderMaterial({
          uniforms: {
            uMain: uniforms.uMain,
            uLight: uniforms.uLight,
            uAmbient: uniforms.uAmbient,
            uCenter: { value: center },
            uInner: { value: inner },
            uOuter: { value: outer },
            uRadius: { value: config.radius },
          },
          vertexShader: planetVertexShader,
          fragmentShader: ringFragmentShader,
          side: DoubleSide,
          transparent: true,
          depthWrite: false,
        }))
      );
      ring.quaternion.setFromUnitVectors(RING_NORMAL, axis);
      attached.push(ring);
    }
    if (attached.length > 0) group.add(...attached);

    const upright = new Quaternion().setFromUnitVectors(SPHERE_POLE, axis);
    const turn = new Quaternion();
    return (time: number) => {
      center.copy(planetPosition(config, time) as Vector3);
      body.position.copy(center);
      attached.forEach(mesh => mesh.position.copy(center));
      turn.setFromAxisAngle(SPHERE_POLE, (time / config.spin) * Math.PI * 2);
      body.quaternion.copy(upright).multiply(turn);
      uniforms.uTime.value = time;
    };
  });

  return {
    group,
    update(time) {
      updates.forEach(update => update(time));
    },
    dispose() {
      disposables.forEach(resource => resource.dispose());
    },
  };
}
