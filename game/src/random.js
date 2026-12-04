// Seeded random numbers (mulberry32): one seed always builds the same star
// map, which is what makes ?seed=N runs and the screenshot scenes repeatable.

export function createRandom(seed) {
  let state = seed | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [low, high) from a seeded generator. */
export function range(random, low, high) {
  return low + random() * (high - low);
}

/** An integer in [low, high] inclusive from a seeded generator. */
export function intRange(random, low, high) {
  return low + Math.floor(random() * (high - low + 1));
}

/** One element of a list, picked by a seeded generator. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}
