import test from 'node:test';
import assert from 'node:assert/strict';
import { placeTrees, slopeDegrees } from '../src/explore/trees.js';

function bowl(x, z) {
  return 1000 + 0.002 * x * x + 0.001 * z * z;
}

function cliff(x) {
  return x > 0 ? 1400 : 1000;
}

test('tree placement is deterministic for a given seed', () => {
  const opts = {
    seed: 42,
    count: 40,
    slopeLimitDeg: 35,
    sampleHeight: bowl,
    minX: -200,
    maxX: 200,
    minZ: -200,
    maxZ: 200,
  };
  const a = placeTrees(opts);
  const b = placeTrees(opts);
  assert.equal(a.length, 40);
  assert.deepEqual(a, b);
  const c = placeTrees({ ...opts, seed: 99 });
  assert.notDeepEqual(
    a.map((t) => [t.x, t.z]),
    c.map((t) => [t.x, t.z])
  );
});

test('tree placement respects the slope limit', () => {
  const slopeLimitDeg = 18;
  const trees = placeTrees({
    seed: 7,
    count: 50,
    slopeLimitDeg,
    sampleHeight: (x, z) => bowl(x, z) + (x > 80 ? 80 : 0),
    minX: -200,
    maxX: 200,
    minZ: -200,
    maxZ: 200,
    maxAttemptsFactor: 40,
  });
  assert.ok(trees.length > 0);
  for (const tree of trees) {
    const slope = slopeDegrees((x, z) => bowl(x, z) + (x > 80 ? 80 : 0), tree.x, tree.z);
    assert.ok(slope <= slopeLimitDeg + 1e-6, `slope ${slope} exceeded limit`);
    assert.ok(tree.slope <= slopeLimitDeg + 1e-6);
  }

  const none = placeTrees({
    seed: 3,
    count: 20,
    slopeLimitDeg: 5,
    sampleHeight: (x) => cliff(x),
    minX: -10,
    maxX: 10,
    minZ: -10,
    maxZ: 10,
    maxAttemptsFactor: 8,
  });
  for (const tree of none) {
    assert.ok(tree.slope <= 5 + 1e-6);
  }
});
