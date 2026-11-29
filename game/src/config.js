// RUNTUH! — shared tuning numbers and a tiny seeded random generator.
// Every number here is a design choice for this game only.

export const CFG = {
  // Canvas and world geometry.
  W: 1280,
  H: 720,
  GROUND_Y: 620, // top of the two side platforms
  PIT_X0: 560, // left edge of the pit
  PIT_X1: 720, // right edge of the pit
  PIT_FLOOR_Y: 700, // floor of the pit

  // Physics.
  GRAVITY: 0.35, // px per step squared
  DAMPING: 0.999, // velocity kept each step (air drag)
  ITERATIONS: 20, // constraint solver passes per step
  BREAK_AT: 1.6, // a link snaps past this multiple of its rest length
  MAX_SPEED: 3.4, // cart top speed, px per step

  // Tools.
  BLOCK_SIZE: 36,
  WHEEL_R: 14,
  BALL_R: 26,
  BALL_MASS: 12,
  CHAIN_LEN: 220,

  // Tests.
  QUAKE_STEPS: 120,
  QUAKE_AMP: 0.45, // horizontal push per step at the peak of a shake
  BLAST_R: 170,
  BLAST_POWER: 13,
};

/** Deterministic PRNG (mulberry32) so scripted scenes play the same every run. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
