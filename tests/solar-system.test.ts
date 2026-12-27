import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import {
  BACKDROP_STAR_COUNT,
  CAMERA_DISTANCE,
  PLANETS,
  SUN_RADIUS,
  createStars,
  planetPosition,
  projectOverview,
} from '../src/components/hero-section/solar-system.ts';

test('Solar system: the eight planets start spread out', async t => {
  const start = PLANETS.map(planet => ({ planet, at: projectOverview(planetPosition(planet, 0)) }));

  await t.test('there are eight, on separate orbits outside the Sun', () => {
    assert.equal(PLANETS.length, 8);
    PLANETS.reduce((previousEdge, planet) => {
      assert.ok(planet.orbit - planet.radius > previousEdge, `${planet.id} overlaps its inner neighbour`);
      return planet.orbit + planet.radius;
    }, SUN_RADIUS);
  });

  await t.test('no two planets overlap on the first frame', () => {
    for (const a of start) {
      for (const b of start) {
        if (a === b) continue;
        const gap = Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y);
        const size = a.planet.radius * a.at.scale + b.planet.radius * b.at.scale;
        assert.ok(gap > size, `${a.planet.id} covers ${b.planet.id}`);
      }
    }
  });

  await t.test('they are not bunched up in one quadrant', () => {
    const quadrants = new Map<string, number>();
    for (const { at } of start) {
      const key = `${at.x > 0}${at.y > 0}`;
      quadrants.set(key, (quadrants.get(key) ?? 0) + 1);
    }
    assert.ok(quadrants.size >= 3);
    assert.ok(Math.max(...quadrants.values()) <= 3);
  });

  await t.test('all of them are inside a 1440x900 hero', () => {
    const unit = Math.min(1440 * 0.043, 900 * 0.076);
    for (const { planet, at } of start) {
      const x = 1440 * 0.71 + at.x * unit;
      const y = 900 * 0.47 + at.y * unit;
      assert.ok(x > 0 && x < 1440 && y > 64 && y < 900, `${planet.id} starts at ${x.toFixed()}, ${y.toFixed()}`);
    }
  });
});

test('Solar system: the CSS projection matches the Three.js camera', () => {
  // Same set-up as solar-engine.ts: lens shift instead of a turned camera
  const view = { width: 1280, height: 720, x: 900, y: 330, unit: 52 };
  const camera = new PerspectiveCamera();
  camera.position.set(0, 0, CAMERA_DISTANCE);
  camera.fov = (2 * 180 * Math.atan(view.height / 2 / (CAMERA_DISTANCE * view.unit))) / Math.PI;
  camera.setViewOffset(view.width, view.height, view.width / 2 - view.x, view.height / 2 - view.y, view.width, view.height);
  camera.updateMatrixWorld();

  for (const planet of PLANETS) {
    for (const time of [0, 7, 61]) {
      const position = planetPosition(planet, time);
      const css = projectOverview(position);
      const ndc = new Vector3(position.x, position.y, position.z).project(camera);
      assert.ok(Math.abs(((ndc.x + 1) / 2) * view.width - (view.x + css.x * view.unit)) < 0.01);
      assert.ok(Math.abs(((1 - ndc.y) / 2) * view.height - (view.y + css.y * view.unit)) < 0.01);
    }
  }
});

test('Solar system: orbits repeat after one period', () => {
  for (const planet of PLANETS) {
    const a = planetPosition(planet, 0);
    const b = planetPosition(planet, planet.period);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9);
  }
});

test('Solar system: stars are deterministic and shared by both renderers', () => {
  const backdrop = createStars(BACKDROP_STAR_COUNT);
  assert.deepEqual(createStars(1100).slice(0, BACKDROP_STAR_COUNT), backdrop);
  assert.ok(backdrop.every(star => star.x >= 0 && star.x < 1 && star.y >= 0 && star.y < 1));
  assert.deepEqual([...new Set(backdrop.map(star => star.layer))].sort(), [0, 1, 2]);
});
