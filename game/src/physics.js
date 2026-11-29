// RUNTUH! — verlet physics core. No DOM here: pure numbers, testable in Node.
// Points carry position + previous position (velocity is the difference).
// Links are distance constraints that snap when overstretched.

import { CFG } from './config.js';

/** A simulated point. `r` is its collision radius (0 = no collision). */
export function makePoint(x, y, opts = {}) {
  const mass = opts.mass ?? 1;
  return {
    x, y, px: x, py: y,
    m: mass,
    // A pinned point never moves: zero inverse mass, whatever its mass.
    inv: opts.pinned ? 0 : mass > 0 ? 1 / mass : 0,
    r: opts.r ?? 0,
    solid: !!opts.solid,
    pinned: !!opts.pinned,
    mu: opts.mu ?? 0.12, // surface friction of this point
    fx: 0, fy: 0, // forces added this step (motor, quake)
    contact: false, // set by the collision passes when touching something
    angle: 0, // visual spin, advanced from horizontal motion
    kind: opts.kind ?? 'dot',
  };
}

/** A distance constraint between two points. */
export function makeLink(a, b, opts = {}) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b,
    rest: opts.rest ?? Math.hypot(dx, dy),
    stiff: opts.stiff ?? 1,
    breakAt: opts.breakAt ?? CFG.BREAK_AT,
    broken: false,
    kind: opts.kind ?? 'beam',
  };
}

/** The ground height at x: two platforms with a pit between them. */
export function groundY(x) {
  return x >= CFG.PIT_X0 && x <= CFG.PIT_X1 ? CFG.PIT_FLOOR_Y : CFG.GROUND_Y;
}

/** Verlet integration: advance every point by its velocity plus forces. */
export function integrate(points) {
  for (const p of points) {
    if (p.pinned) {
      p.px = p.x;
      p.py = p.y;
      p.fx = 0;
      p.fy = 0;
      continue;
    }
    const vx = (p.x - p.px) * CFG.DAMPING;
    const vy = (p.y - p.py) * CFG.DAMPING;
    p.px = p.x;
    p.py = p.y;
    p.x += vx + p.fx;
    p.y += vy + p.fy + CFG.GRAVITY;
    p.fx = 0;
    p.fy = 0;
    p.contact = false;
  }
}

/**
 * Solve the distance constraints `iterations` times. Links stretched past
 * breakAt snap; the newly broken links are returned. Corrections split by
 * inverse mass, so heavy points barely move and pinned points never do.
 */
export function solveLinks(links, iterations = CFG.ITERATIONS) {
  const brokenNow = [];
  for (const l of links) {
    if (l.broken) continue;
    const dx = l.b.x - l.a.x;
    const dy = l.b.y - l.a.y;
    const d = Math.hypot(dx, dy);
    if (d > l.rest * l.breakAt) {
      l.broken = true;
      brokenNow.push(l);
    }
  }
  for (let it = 0; it < iterations; it++) {
    for (const l of links) {
      if (l.broken) continue;
      const totalInv = l.a.inv + l.b.inv;
      if (totalInv === 0) continue;
      const dx = l.b.x - l.a.x;
      const dy = l.b.y - l.a.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const diff = ((d - l.rest) / d) * l.stiff;
      const ox = dx * diff;
      const oy = dy * diff;
      const fa = l.a.inv / totalInv;
      const fb = l.b.inv / totalInv;
      l.a.x += ox * fa;
      l.a.y += oy * fa;
      l.b.x -= ox * fb;
      l.b.y -= oy * fb;
    }
  }
  return brokenNow;
}

/**
 * Rub a point's velocity along a surface normal (friction). The normal
 * points OUT of the surface, so a point moving INTO it has a negative
 * normal velocity: stop that inward motion (a resting stack stays put, no
 * bounce) and damp the slide along the surface.
 */
function rub(p, nx, ny) {
  const vx = p.x - p.px;
  const vy = p.y - p.py;
  const vn = vx * nx + vy * ny;
  const tx = vx - vn * nx;
  const ty = vy - vn * ny;
  const keep = 1 - p.mu;
  let nvx, nvy;
  if (vn < 0) {
    // Moving into the surface: stop the inward motion, damp the slide.
    nvx = tx * keep;
    nvy = ty * keep;
  } else {
    // Moving away: only damp the slide.
    nvx = vn * nx + tx * keep;
    nvy = vn * ny + ty * keep;
  }
  p.px = p.x - nvx;
  p.py = p.y - nvy;
}

/** Collide points with the platforms, the pit floor and the pit walls. */
export function collideGround(points) {
  for (const p of points) {
    if (p.pinned) continue;
    // Pit walls: a point inside the pit's vertical band cannot cross a wall.
    if (p.y > CFG.GROUND_Y + 1 && p.y < CFG.PIT_FLOOR_Y) {
      for (const wx of [CFG.PIT_X0, CFG.PIT_X1]) {
        if (Math.abs(p.x - wx) < p.r + 1) {
          if (p.px <= wx) p.x = wx - p.r - 0.5;
          else p.x = wx + p.r + 0.5;
          p.contact = true;
          rub(p, p.px <= wx ? -1 : 1, 0);
        }
      }
    }
    // Floor: the platform tops, or the pit floor between them.
    const gy = groundY(p.x);
    if (p.y + p.r > gy) {
      p.y = gy - p.r;
      p.contact = true;
      rub(p, 0, -1);
    }
    // Keep everything inside the canvas.
    if (p.x < p.r) { p.x = p.r; p.contact = true; }
    if (p.x > CFG.W - p.r) { p.x = CFG.W - p.r; p.contact = true; }
    if (p.y < p.r) { p.y = p.r; }
  }
}

/**
 * Solid points rest on link segments (bridge decks, beam tops, block edges).
 * This is what makes beams walkable and the cart drivable. The point is
 * always pushed fully out of the segment (so stacks rest at the right
 * height); the segment's ends yield a little in return, more for a heavy
 * point (a wrecking ball smashes through, a resting block barely dents it).
 */
export function collideSegments(points, links) {
  for (const p of points) {
    if (p.pinned || !p.solid || p.r <= 0) continue;
    for (const l of links) {
      if (l.broken) continue;
      // A point never collides with a link it belongs to (its own chain,
      // the cart's frame): it sits exactly on the link's end.
      if (l.a === p || l.b === p) continue;
      const ax = l.a.x, ay = l.a.y, bx = l.b.x, by = l.b.y;
      const abx = bx - ax, aby = by - ay;
      const len2 = abx * abx + aby * aby;
      if (len2 === 0) continue;
      let t = ((p.x - ax) * abx + (p.y - ay) * aby) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + abx * t;
      const cy = ay + aby * t;
      const dx = p.x - cx, dy = p.y - cy;
      const d = Math.hypot(dx, dy);
      const min = p.r + 1;
      if (d < min) {
        // Push-out direction: the segment's perpendicular, pointing toward
        // the point. A radial push is unstable for resting contact — a
        // corner hanging a hair past an edge endpoint gets shoved sideways
        // and topples the stack. The perpendicular pushes it straight up,
        // so a resting block stays put. When the point sits essentially ON
        // the segment, orient the normal by its incoming path instead.
        const segLen = Math.sqrt(len2);
        let nx = -aby / segLen, ny = abx / segLen;
        if (d > 0.5) {
          if (dx * nx + dy * ny < 0) {
            nx = -nx;
            ny = -ny;
          }
        } else {
          const vx = p.px - cx, vy = p.py - cy;
          if (vx * nx + vy * ny < 0) {
            nx = -nx;
            ny = -ny;
          }
        }
        const pen = min - d;
        // The point rests exactly on the surface.
        p.x += nx * pen;
        p.y += ny * pen;
        // The segment yields a little, scaled by how heavy the point is.
        const reaction = pen * (p.m / (p.m + 2)) * 0.8;
        const wa = 1 - t, wb = t;
        const invSeg = l.a.inv * wa + l.b.inv * wb;
        if (invSeg > 0) {
          l.a.x -= nx * reaction * ((l.a.inv * wa) / invSeg);
          l.a.y -= ny * reaction * ((l.a.inv * wa) / invSeg);
          l.b.x -= nx * reaction * ((l.b.inv * wb) / invSeg);
          l.b.y -= ny * reaction * ((l.b.inv * wb) / invSeg);
        }
        p.contact = true;
        rub(p, nx, ny);
      }
    }
  }
}

/** Solid points push each other apart (wheels, balls, block corners). */
export function collidePoints(points) {
  const solids = points.filter((p) => p.solid && p.r > 0 && !p.pinned);
  for (let i = 0; i < solids.length; i++) {
    const a = solids[i];
    for (let j = i + 1; j < solids.length; j++) {
      const b = solids[j];
      // Two block corners stacked exactly coincide; pushing them apart
      // shoves whole stacks sideways. Corners rest on edges instead.
      if (a.kind === 'corner' && b.kind === 'corner') continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      const overlap = min - d;
      const totalInv = a.inv + b.inv;
      if (totalInv === 0) continue;
      const fa = a.inv / totalInv, fb = b.inv / totalInv;
      a.x -= nx * overlap * fa;
      a.y -= ny * overlap * fa;
      b.x += nx * overlap * fb;
      b.y += ny * overlap * fb;
      a.contact = true;
      b.contact = true;
    }
  }
}

/**
 * Radial blast: fling points away from (x, y) and snap the links nearest
 * the centre. Returns how many links broke.
 */
export function applyBlast(points, links, x, y, radius = CFG.BLAST_R, power = CFG.BLAST_POWER) {
  for (const p of points) {
    if (p.pinned) continue;
    const dx = p.x - x, dy = p.y - y;
    const d = Math.hypot(dx, dy);
    if (d >= radius) continue;
    const f = power * (1 - d / radius);
    const nx = d > 0.001 ? dx / d : 0;
    const ny = d > 0.001 ? dy / d : -1;
    p.px -= nx * f;
    p.py -= ny * f;
  }
  let broken = 0;
  for (const l of links) {
    if (l.broken) continue;
    const mx = (l.a.x + l.b.x) / 2, my = (l.a.y + l.b.y) / 2;
    if (Math.hypot(mx - x, my - y) < radius * 0.55) {
      l.broken = true;
      broken++;
    }
  }
  return broken;
}
