// Sky Rings: the seeded random numbers. One small generator, so a level and a
// screenshot scene always play out the same way from the same seed.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random helper bound to one generator: ranges, picks and smooth noise. */
function makeRandom(seed) {
  const next = mulberry32(seed);
  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    // Smooth 1D noise in [0, 1): a wandering value, good for course bends and hills.
    wander(x, scale) {
      const s = Math.sin(x * 0.011 * scale + seed * 0.37) * 0.6
        + Math.sin(x * 0.0043 * scale + seed * 1.13) * 0.3
        + Math.sin(x * 0.0017 * scale + seed * 2.71) * 0.1;
      return s;
    },
  };
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}
