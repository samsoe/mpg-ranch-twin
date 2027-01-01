export function mulberry32(seed) {
  let t = seed >>> 0;
  return function next() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function slopeDegrees(sampleHeight, x, z, epsilon = 8) {
  const hL = sampleHeight(x - epsilon, z);
  const hR = sampleHeight(x + epsilon, z);
  const hD = sampleHeight(x, z - epsilon);
  const hU = sampleHeight(x, z + epsilon);
  const dx = (hR - hL) / (2 * epsilon);
  const dz = (hU - hD) / (2 * epsilon);
  return (Math.atan(Math.hypot(dx, dz)) * 180) / Math.PI;
}

/**
 * Place trees deterministically for a seed. Skips steep slopes and
 * elevations outside [minElevation, maxElevation].
 */
export function placeTrees({
  seed = 1,
  count = 1000,
  slopeLimitDeg = 28,
  sampleHeight,
  minX,
  maxX,
  minZ,
  maxZ,
  minElevation = -Infinity,
  maxElevation = Infinity,
  maxAttemptsFactor = 12,
} = {}) {
  if (typeof sampleHeight !== 'function') {
    throw new Error('placeTrees requires sampleHeight(x, z)');
  }
  const rand = mulberry32(seed);
  const trees = [];
  const maxAttempts = Math.max(count * maxAttemptsFactor, count);
  for (let attempt = 0; attempt < maxAttempts && trees.length < count; attempt += 1) {
    const x = minX + rand() * (maxX - minX);
    const z = minZ + rand() * (maxZ - minZ);
    const y = sampleHeight(x, z);
    if (!Number.isFinite(y)) continue;
    if (y < minElevation || y > maxElevation) continue;
    const slope = slopeDegrees(sampleHeight, x, z);
    if (slope > slopeLimitDeg) continue;
    trees.push({
      x,
      y,
      z,
      scale: 0.75 + rand() * 0.7,
      yaw: rand() * Math.PI * 2,
      slope,
    });
  }
  return trees;
}
