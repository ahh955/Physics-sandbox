// RUNTUH! — all the numbers that tune the game, in one place.
//
// The world is a fixed 1280x720 logical field. The renderer scales it to
// whatever window it gets, so nothing here depends on the screen. The
// ground runs at y=600 with a gap in the middle (a bridge must cross it),
// and the toolbar strip sits at the bottom (y=636..720).

export const FIELD = { width: 1280, height: 720, groundY: 600, toolbarY: 636 };

// The pit: no ground between x0 and x1, just a drop to the pit floor.
export const GAP = { x0: 560, x1: 720, floorY: 720 };

// The chalk target box on the right-hand platform. Parts that land in it score.
export const TARGET = { x0: 900, x1: 1120, label: 'TARGET' };

// Fixed simulation step: 60 updates per second, whatever the display does.
export const STEP = 1 / 60;

// How the solver runs each step: two substeps, five constraint passes each.
export const SOLVER = { substeps: 2, iterations: 10 };

export const GRAVITY = 1400;
export const AIR_DAMPING = 0.999;
// Points closer than this get pushed apart (keeps stacked blocks separate).
export const POINT_MIN_DIST = 8;

export const BEAM = {
  minLength: 40,
  maxLength: 260,
  thickness: 10,
  // Strain past warnStrain flashes the beam red; past breakStrain it snaps.
  warnStrain: 0.22,
  breakStrain: 0.45,
};

export const BLOCK = { width: 56, height: 36, mass: 1 };

export const DISC = {
  wheelRadius: 22,
  ballRadius: 20,
  ballMass: 3,
  wheelMass: 1,
  rimPoints: 8,
};

export const CART = { bodyWidth: 64, bodyHeight: 26, wheelRadius: 18, wheelGap: 44 };

export const ROPE = { segments: 8, segmentLength: 18 };

export const WRECKING = { pivotX: 1180, pivotY: 70, chainLinks: 16, ballRadius: 26, ballMass: 14 };

export const QUAKE = { duration: 3, strength: 1700, shake: 7 };

export const BLAST = { radius: 260, power: 1500, breakRadius: 130 };

export const GOALS = {
  towerBlocks: 6,
  towerHeightPx: 6 * BLOCK.height,
  demolitionParts: 10,
};

export const PALETTE = {
  skyTop: '#7ec8f7',
  skyBottom: '#dff3ff',
  sun: '#ffd94d',
  cloud: '#ffffff',
  hillFar: '#a8d8a0',
  hillNear: '#8cc184',
  grass: '#5da24a',
  grassDark: '#4a8a3c',
  dirt: '#8a6b46',
  dirtDark: '#6f5439',
  pit: '#3d2c1e',
  wood: '#b07a3f',
  woodDark: '#8a5f2e',
  woodLight: '#d09a5c',
  stone: '#9aa0a8',
  stoneDark: '#6e747c',
  stoneLight: '#c3c8ce',
  wheel: '#3a3f46',
  wheelHub: '#e8b23a',
  ball: '#e0533d',
  rope: '#7a5c33',
  cart: '#d64541',
  cartDark: '#9e2f2b',
  target: '#e8b23a',
  toolbarBg: '#2b2f38',
  toolbarButton: '#3d434f',
  toolbarButtonHot: '#e8b23a',
  toolbarText: '#f2f2f2',
  hudText: '#22303c',
  hudPanel: 'rgba(255,255,255,0.82)',
  titleBg: 'rgba(20,30,44,0.72)',
  titleText: '#ffffff',
  titleAccent: '#ffd94d',
};

// The toolbar, left to right. Keys 1..9 then 0 select them.
export const TOOLS = [
  { id: 'beam', label: 'Beam', key: '1', hint: 'drag to draw' },
  { id: 'block', label: 'Block', key: '2', hint: 'click to place' },
  { id: 'wheel', label: 'Wheel', key: '3', hint: 'click to place' },
  { id: 'ball', label: 'Ball', key: '4', hint: 'click to place' },
  { id: 'rope', label: 'Rope', key: '5', hint: 'drag from a point' },
  { id: 'cart', label: 'Cart', key: '6', hint: 'click to place' },
  { id: 'eraser', label: 'Eraser', key: '7', hint: 'click a part' },
  { id: 'wrecking', label: 'Wrecking', key: '8', hint: 'drag the ball, let go' },
  { id: 'quake', label: 'Quake', key: '9', hint: 'click to shake' },
  { id: 'blast', label: 'Blast', key: '0', hint: 'click to explode' },
];

// A tiny deterministic RNG (mulberry32) so scripted scenes always play the same.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
