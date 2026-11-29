// RUNTUH! — part factories. A part is a bundle of points + links the world
// tracks as one thing, so the eraser can remove it and the score can count it.
// Every factory below is my own construction for this game.

import { CFG } from './config.js';
import { makePoint, makeLink } from './physics.js';

const BLOCK_COLORS = ['#e07840', '#d95f4b', '#e8a33d', '#c96a8a', '#7fb069', '#5b8dd9'];

/** Find a live point near (x, y), for snapping new builds onto old ones. */
export function nearPoint(world, x, y, radius = 16) {
  let best = null;
  let bestD = radius;
  for (const p of world.points) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

function register(world, kind, points, links, extra = {}) {
  const part = { kind, points, links, id: world.nextPartId++, ...extra };
  world.parts.push(part);
  return part;
}

/** A beam between two points; ends snap onto nearby points to join structures. */
export function addBeam(world, x1, y1, x2, y2, opts = {}) {
  if (Math.hypot(x2 - x1, y2 - y1) < 8) return null;
  const a = nearPoint(world, x1, y1) ?? world.addPoint(makePoint(x1, y1, { kind: 'joint' }));
  const b = nearPoint(world, x2, y2) ?? world.addPoint(makePoint(x2, y2, { kind: 'joint' }));
  if (a === b) return null;
  const link = makeLink(a, b, { stiff: 1, breakAt: opts.breakAt ?? CFG.BREAK_AT, kind: 'beam' });
  world.addLink(link);
  return register(world, 'beam', [a, b], [link]);
}

/** A rigid square: four corners, four edges, two diagonals. */
export function addBlock(world, cx, cy, size = CFG.BLOCK_SIZE, opts = {}) {
  const h = size / 2;
  const color = opts.color ?? BLOCK_COLORS[world.rngInt(BLOCK_COLORS.length)];
  const corners = [
    makePoint(cx - h, cy - h, { solid: true, r: 3, mu: 0.35, kind: 'corner' }),
    makePoint(cx + h, cy - h, { solid: true, r: 3, mu: 0.35, kind: 'corner' }),
    makePoint(cx + h, cy + h, { solid: true, r: 3, mu: 0.35, kind: 'corner' }),
    makePoint(cx - h, cy + h, { solid: true, r: 3, mu: 0.35, kind: 'corner' }),
  ];
  for (const c of corners) world.addPoint(c);
  const [tl, tr, br, bl] = corners;
  const links = [
    makeLink(tl, tr, { kind: 'edge' }),
    makeLink(tr, br, { kind: 'edge' }),
    makeLink(br, bl, { kind: 'edge' }),
    makeLink(bl, tl, { kind: 'edge' }),
    makeLink(tl, br, { kind: 'edge' }),
    makeLink(tr, bl, { kind: 'edge' }),
  ];
  for (const l of links) world.addLink(l);
  return register(world, 'block', corners, links, { color, size, cx, cy });
}

/** A rolling wheel: one heavy solid point that the renderer draws as a disc. */
export function addWheel(world, x, y, r = CFG.WHEEL_R) {
  const p = makePoint(x, y, { solid: true, r, mass: 2, mu: 0.02, kind: 'wheel' });
  world.addPoint(p);
  return register(world, 'wheel', [p], [], { r });
}

/**
 * A wrecking ball: a pinned anchor, a chain of links, and a heavy ball.
 * `angle` swings the ball away from straight down (radians, + = to the right).
 */
export function addWreckingBall(world, ax, ay, opts = {}) {
  const len = opts.length ?? CFG.CHAIN_LEN;
  const angle = opts.angle ?? 0;
  const bx = ax + Math.sin(angle) * len;
  const by = ay + Math.cos(angle) * len;
  const anchor = makePoint(ax, ay, { pinned: true, kind: 'anchor' });
  world.addPoint(anchor);
  // Few, heavy chain links: the chain must stay taut under the heavy ball
  // instead of stretching and letting it drop to the ground.
  const segs = 4;
  const chain = [anchor];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const p = makePoint(ax + (bx - ax) * t, ay + (by - ay) * t, { mass: 4, kind: 'chain' });
    world.addPoint(p);
    chain.push(p);
  }
  const ball = makePoint(bx, by, {
    solid: true, r: CFG.BALL_R, mass: CFG.BALL_MASS, mu: 0.05, kind: 'ball',
  });
  world.addPoint(ball);
  chain.push(ball);
  const links = [];
  for (let i = 0; i < chain.length - 1; i++) {
    const l = makeLink(chain[i], chain[i + 1], { stiff: 1, breakAt: 2.5, kind: 'chain' });
    world.addLink(l);
    links.push(l);
  }
  // A taut rod from anchor to ball (never drawn): a chain of light links
  // alone cannot hold a heavy ball — the solver lets it go slack and the
  // ball drops. The rod enforces the pendulum radius; the chain is the look.
  const rod = makeLink(anchor, ball, { stiff: 1, breakAt: 3, kind: 'rod' });
  world.addLink(rod);
  links.push(rod);
  return register(world, 'wrecking', chain, links, { anchor, ball });
}

/** A sagging rope: a line of light points. The start pins itself when free. */
export function addRope(world, x1, y1, x2, y2, segments = 8) {
  const start = nearPoint(world, x1, y1) ?? world.addPoint(makePoint(x1, y1, { pinned: true, kind: 'anchor' }));
  const pts = [start];
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const near = i === segments ? nearPoint(world, x2, y2) : null;
    const p = near ?? makePoint(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, { mass: 0.3, kind: 'rope' });
    if (!near) world.addPoint(p);
    pts.push(p);
  }
  const links = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const l = makeLink(pts[i], pts[i + 1], { stiff: 0.9, breakAt: CFG.BREAK_AT, kind: 'rope' });
    world.addLink(l);
    links.push(l);
  }
  return register(world, 'rope', pts, links);
}

/**
 * A little motor cart: two wheels, a chassis, and a rigid frame between them.
 * The world drives it right while a wheel touches something.
 */
export function addCart(world, x, groundY) {
  const y = groundY - 12; // wheel radius 12: rests exactly on the ground
  const w1 = makePoint(x, y, { solid: true, r: 12, mass: 2, mu: 0.02, kind: 'wheel' });
  const w2 = makePoint(x + 42, y, { solid: true, r: 12, mass: 2, mu: 0.02, kind: 'wheel' });
  const c1 = makePoint(x + 6, y - 26, { solid: true, r: 4, mass: 1, mu: 0.1, kind: 'cart' });
  const c2 = makePoint(x + 36, y - 26, { solid: true, r: 4, mass: 1, mu: 0.1, kind: 'cart' });
  for (const p of [w1, w2, c1, c2]) world.addPoint(p);
  const links = [
    makeLink(w1, w2, { stiff: 1, breakAt: 2.2, kind: 'frame' }),
    makeLink(c1, c2, { stiff: 1, breakAt: 2.2, kind: 'frame' }),
    makeLink(w1, c1, { stiff: 1, breakAt: 2.2, kind: 'frame' }),
    makeLink(w1, c2, { stiff: 1, breakAt: 2.2, kind: 'frame' }),
    makeLink(w2, c1, { stiff: 1, breakAt: 2.2, kind: 'frame' }),
    makeLink(w2, c2, { stiff: 1, breakAt: 2.2, kind: 'frame' }),
  ];
  for (const l of links) world.addLink(l);
  const cart = { wheels: [w1, w2], body: [c1, c2], crossed: false };
  world.carts.push(cart);
  return register(world, 'cart', [w1, w2, c1, c2], links, { cart });
}

/**
 * A narrow stack of blocks — the classic quake victim. Built as one
 * rigid lattice (two columns of points, every cell triangulated) instead
 * of a stack of loose blocks: loose blocks in a sequential solver walk
 * themselves off each other and the tower falls apart on its own, while
 * a lattice stands as one piece, sways under a quake, and topples as one
 * piece when shaken hard. Its links still break under a wrecking ball
 * or a blast, so it can come apart.
 */
export function addTower(world, x, baseY, rows, size = CFG.BLOCK_SIZE) {
  const gap = 4; // corner radius (3) + 1, the resting distance
  const step = size + gap; // vertical pitch between lattice rows
  const half = size / 2;
  // Grid of points: 2 columns, rows+1 horizontal lines.
  const grid = [];
  for (let r = 0; r <= rows; r++) {
    const y = baseY - 3 - r * step;
    const row = [
      makePoint(x - half, y, { solid: true, r: 3, mu: 0.35, kind: 'corner' }),
      makePoint(x + half, y, { solid: true, r: 3, mu: 0.35, kind: 'corner' }),
    ];
    for (const p of row) world.addPoint(p);
    grid.push(row);
  }
  const points = grid.flat();
  const links = [];
  const link = (a, b) => {
    const l = makeLink(a, b, { stiff: 1, breakAt: CFG.BREAK_AT, kind: 'edge' });
    world.addLink(l);
    links.push(l);
  };
  for (let r = 0; r <= rows; r++) link(grid[r][0], grid[r][1]);
  for (let r = 0; r < rows; r++) {
    link(grid[r][0], grid[r + 1][0]);
    link(grid[r][1], grid[r + 1][1]);
    link(grid[r][0], grid[r + 1][1]);
    link(grid[r][1], grid[r + 1][0]);
  }
  const color = BLOCK_COLORS[world.rngInt(BLOCK_COLORS.length)];
  const part = register(world, 'tower', points, links, { color, size });
  // Return one entry per lattice row so callers that map over the tower
  // (the tests, the shots) keep working: each row is its two points.
  return grid.map((row) => ({ points: row, links }));
}

/**
 * A truss bridge across the pit: a deck at platform height, pinned at both
 * ends, with piers down to the pit floor and diagonals triangulating it.
 * The deck points are pinned, so the bridge is a sturdy pre-built crossing
 * the cart can always drive over; the truss is still breakable by a blast.
 */
export function addBridge(world) {
  const y = CFG.GROUND_Y;
  const xs = [540, 580, 620, 660, 700, 740];
  const deck = xs.map((x) => {
    const p = makePoint(x, y, { pinned: true, kind: 'deck' });
    world.addPoint(p);
    return p;
  });
  const feet = [580, 620, 660, 700].map((x) => {
    const p = makePoint(x, CFG.PIT_FLOOR_Y, { pinned: true, kind: 'foot' });
    world.addPoint(p);
    return p;
  });
  const links = [];
  const link = (a, b, kind = 'beam') => {
    const l = makeLink(a, b, { stiff: 1, breakAt: 2.2, kind });
    world.addLink(l);
    links.push(l);
    return l;
  };
  for (let i = 0; i < deck.length - 1; i++) link(deck[i], deck[i + 1], 'deck');
  // Piers: deck points 1..4 down to the pit floor.
  for (let i = 0; i < 4; i++) link(deck[i + 1], feet[i], 'pier');
  // Diagonals between neighbouring piers.
  for (let i = 0; i < 3; i++) {
    link(deck[i + 1], feet[i + 1], 'pier');
    link(deck[i + 2], feet[i], 'pier');
  }
  return register(world, 'bridge', [...deck, ...feet], links);
}
