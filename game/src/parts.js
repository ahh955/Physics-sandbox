// Part types: beam, block, wheel, ball, rope, cart, wrecking ball. Each
// part is a small group of physics points, constraints and circles, plus
// the numbers the renderer needs to draw it. Parts are the unit the player
// places, erases and scores: every part has an id, a kind, and its points.
import {
  BEAM, BLOCK, CART, DISC, ROPE, WRECKING,
} from './config.js';
import { makeCircle, makeConstraint, makePoint } from './physics.js';

export const KIND_BEAM = 'beam';
export const KIND_BLOCK = 'block';
export const KIND_WHEEL = 'wheel';
export const KIND_BALL = 'ball';
export const KIND_ROPE = 'rope';
export const KIND_CART = 'cart';
export const KIND_WRECKING = 'wrecking';

// Snap a position onto an existing point when one is close, so beams and
// ropes join onto structures instead of floating beside them. Returns the
// point index, or -1 when nothing is near.
export function snapPoint(physics, x, y, maxDist) {
  let best = -1;
  let bestD = maxDist * maxDist;
  for (let i = 0; i < physics.points.length; i += 1) {
    const p = physics.points[i];
    if (p.dead || p.invMass === 0) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      best = i;
    }
  }
  return best;
}

function registerPart(parts, kind, pointIds, extra) {
  const part = {
    id: parts.nextId,
    kind,
    points: pointIds,
    alive: true,
    ...(extra || {}),
  };
  parts.nextId += 1;
  parts.list.push(part);
  return part;
}

// A beam: two points joined by one breakable constraint. The ends snap onto
// nearby points so a beam joins the structure it touches.
export function addBeam(physics, parts, x0, y0, x1, y1) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < BEAM.minLength) return null;
  const clamped = Math.min(len, BEAM.maxLength);
  const t = clamped / len;
  const ex = x0 + (x1 - x0) * t;
  const ey = y0 + (y1 - y0) * t;
  // Snap both ends before creating anything, so the second end never snaps
  // onto the point the first end just created.
  const a = snapPoint(physics, x0, y0, 14);
  const b = snapPoint(physics, ex, ey, 14);
  if (a >= 0 && a === b) return null;
  const ai = a >= 0 ? a : physics.addPoint(makePoint(x0, y0, 1, parts.nextId, 4));
  const bi = b >= 0 ? b : physics.addPoint(makePoint(ex, ey, 1, parts.nextId, 4));
  if (ai === bi) return null;
  const c = physics.addConstraint(makeConstraint(ai, bi, clamped, 0.9, BEAM.breakStrain));
  physics.constraints[c].part = parts.nextId;
  // Beams are solid: points and circles collide with the whole segment, not
  // just its endpoints, so things can rest on a beam.
  physics.constraints[c].edge = true;
  physics.constraints[c].radius = BEAM.thickness / 2;
  return registerPart(parts, KIND_BEAM, [ai, bi], { constraint: c, rest: clamped });
}

// A stone block: four corners, four edges and two diagonals, nearly rigid.
export function addBlock(physics, parts, cx, cy, opts) {
  const hw = BLOCK.width / 2;
  const hh = BLOCK.height / 2;
  const id = parts.nextId;
  const corners = [
    [cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh],
  ];
  // Snap the corners onto existing points first (a block placed on top of
  // another shares that block's corners), so a stack becomes one connected
  // truss instead of loose blocks that slide off each other. Snap all four
  // before creating anything, so a corner never snaps onto a point this
  // block itself just created. Pass { snap: false } for a free block: it
  // gets its own corners, so when the beams bracing it break it falls apart
  // as its own piece instead of stretching the whole truss like a sheet.
  const snapped = opts && opts.snap === false
    ? [-1, -1, -1, -1]
    : corners.map(([x, y]) => snapPoint(physics, x, y, 14));
  const pts = corners.map(([x, y], i) => (
    snapped[i] >= 0
      ? snapped[i]
      : physics.addPoint(makePoint(x, y, 1 / BLOCK.mass, id, 5))
  ));
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
  const cons = edges.map(([a, b], index) => {
    const rest = Math.hypot(
      physics.points[pts[a]].x - physics.points[pts[b]].x,
      physics.points[pts[a]].y - physics.points[pts[b]].y,
    );
    // Breakable: a hard hit snaps a block's edges, so the tower folds and
    // falls apart instead of standing as one indestructible truss. The
    // threshold is high enough that the tower's own weight never breaks it.
    const breakStrain = index < 4 ? 0.35 : 0.25;
    const ci = physics.addConstraint(makeConstraint(pts[a], pts[b], rest, 1, breakStrain));
    physics.constraints[ci].part = id;
    // The four outer edges are solid: other parts rest on them, so a stack
    // of blocks stands instead of sinking through. The diagonals are not.
    if (index < 4) {
      physics.constraints[ci].edge = true;
      physics.constraints[ci].radius = 1;
    }
    return ci;
  });
  return registerPart(parts, KIND_BLOCK, pts, { constraints: cons, cx, cy });
}

// A disc body (wheel or ball): centre point, 8 rim points, spokes and rim.
export function addDisc(physics, parts, kind, cx, cy) {
  const radius = kind === KIND_BALL ? DISC.ballRadius : DISC.wheelRadius;
  const mass = kind === KIND_BALL ? DISC.ballMass : DISC.wheelMass;
  const id = parts.nextId;
  const centre = physics.addPoint(makePoint(cx, cy, 1 / mass, id, radius));
  const rim = [];
  for (let i = 0; i < DISC.rimPoints; i += 1) {
    const a = (i / DISC.rimPoints) * Math.PI * 2;
    rim.push(physics.addPoint(makePoint(
      cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 1 / mass, id, 4,
    )));
  }
  const cons = [];
  for (let i = 0; i < DISC.rimPoints; i += 1) {
    const ci = physics.addConstraint(makeConstraint(centre, rim[i], radius, 1, 0));
    physics.constraints[ci].part = id;
    cons.push(ci);
    const ni = (i + 1) % DISC.rimPoints;
    const chord = 2 * radius * Math.sin(Math.PI / DISC.rimPoints);
    const ri = physics.addConstraint(makeConstraint(rim[i], rim[ni], chord, 1, 0));
    physics.constraints[ri].part = id;
    cons.push(ri);
  }
  const circle = physics.addCircle(makeCircle(
    centre, radius, kind === KIND_BALL ? 0.55 : 0.15, kind === KIND_BALL ? 0.1 : 0.35,
  ));
  physics.circles[circle].part = id;
  return registerPart(parts, kind, [centre, ...rim], {
    constraints: cons, circle, centre, radius,
  });
}

// A rope: a chain of points from an anchor to a free end. The anchor is
// pinned when it starts in empty space, or snapped onto an existing point.
export function addRope(physics, parts, x0, y0, x1, y1) {
  const id = parts.nextId;
  let a = snapPoint(physics, x0, y0, 14);
  if (a < 0) {
    a = physics.addPoint(makePoint(x0, y0, 0, id, 4));
    physics.points[a].pinned = true;
  }
  const len = Math.hypot(x1 - x0, y1 - y0);
  const count = Math.max(2, Math.min(ROPE.segments, Math.round(len / ROPE.segmentLength)));
  const pts = [a];
  let prev = a;
  for (let i = 1; i <= count; i += 1) {
    const t = i / count;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const pi = physics.addPoint(makePoint(x, y, 1, id, 3));
    const rest = Math.hypot(
      physics.points[prev].x - x, physics.points[prev].y - y,
    );
    const ci = physics.addConstraint(makeConstraint(prev, pi, Math.max(rest, 6), 1, 0));
    physics.constraints[ci].part = id;
    pts.push(pi);
    prev = pi;
  }
  return registerPart(parts, KIND_ROPE, pts, {});
}

// A cart: a wooden chassis beam on two wheels, ready to roll.
export function addCart(physics, parts, cx, cy) {
  const id = parts.nextId;
  const hw = CART.wheelGap / 2;
  const wheelY = cy + CART.bodyHeight / 2;
  const wheels = [];
  for (const sx of [-1, 1]) {
    wheels.push(addDisc(physics, parts, KIND_WHEEL, cx + sx * hw, wheelY));
  }
  // Chassis: two points above the wheels, joined by a beam and to the wheels.
  const left = physics.addPoint(makePoint(cx - hw, cy - CART.bodyHeight / 2, 1, id, 4));
  const right = physics.addPoint(makePoint(cx + hw, cy - CART.bodyHeight / 2, 1, id, 4));
  const chassis = physics.addConstraint(makeConstraint(left, right, CART.wheelGap, 1, 0));
  physics.constraints[chassis].part = id;
  const cons = [chassis];
  for (let w = 0; w < 2; w += 1) {
    const wheelCentre = wheels[w].centre;
    const axle = physics.addConstraint(
      makeConstraint(w === 0 ? left : right, wheelCentre, CART.bodyHeight / 2 + CART.wheelRadius - 6, 1, 0),
    );
    physics.constraints[axle].part = id;
    cons.push(axle);
  }
  // Bottom beam between the wheel centres, closing the chassis into a
  // rigid rectangle. Without it the chassis is an open "U" that can
  // rotate on its axles: on landing or on a bump it twists ~60 degrees
  // and jams, and the cart stalls dead in open ground instead of
  // driving over the bridge.
  const bottom = physics.addConstraint(
    makeConstraint(wheels[0].centre, wheels[1].centre, CART.wheelGap, 1, 0),
  );
  physics.constraints[bottom].part = id;
  cons.push(bottom);
  return registerPart(parts, KIND_CART, [left, right, ...wheels[0].points, ...wheels[1].points], {
    constraints: cons, wheels, body: { left, right },
  });
}

// Convenience wrappers so callers name the part, not the disc kind.
export function addWheel(physics, parts, x, y) { return addDisc(physics, parts, 'wheel', x, y); }
export function addBall(physics, parts, x, y) { return addDisc(physics, parts, 'ball', x, y); }

// The wrecking ball: a heavy disc on a chain from a fixed crane pivot.
export function addWreckingBall(physics, parts) {
  const id = parts.nextId;
  const pivot = physics.addPoint(makePoint(WRECKING.pivotX, WRECKING.pivotY, 0, id, 4));
  physics.points[pivot].pinned = true;
  const chainLen = WRECKING.chainLinks * 26;
  const startX = WRECKING.pivotX - chainLen * 0.7;
  const startY = WRECKING.pivotY + chainLen * 0.7;
  let prev = pivot;
  const pts = [pivot];
  for (let i = 1; i <= WRECKING.chainLinks; i += 1) {
    const t = i / WRECKING.chainLinks;
    const x = WRECKING.pivotX + (startX - WRECKING.pivotX) * t;
    const y = WRECKING.pivotY + (startY - WRECKING.pivotY) * t;
    const pi = physics.addPoint(makePoint(x, y, 1, id, 4));
    const ci = physics.addConstraint(makeConstraint(prev, pi, 26, 1, 0));
    physics.constraints[ci].part = id;
    pts.push(pi);
    prev = pi;
  }
  const ball = addDisc(physics, parts, KIND_BALL, startX, startY);
  // Make the ball heavy and tie it to the chain end.
  physics.points[ball.centre].invMass = 1 / WRECKING.ballMass;
  const tie = physics.addConstraint(makeConstraint(prev, ball.centre, 4, 1, 0));
  physics.constraints[tie].part = id;
  return registerPart(parts, KIND_WRECKING, [...pts, ...ball.points], {
    pivot, ballCentre: ball.centre, ballRadius: WRECKING.ballRadius, ballPart: ball,
  });
}

// Remove a part (and its ball, for the wrecking ball; its wheels, for the
// cart) from the simulation.
export function removePartFromWorld(physics, parts, part) {
  physics.removePart(part.id);
  part.alive = false;
  if (part.kind === KIND_WRECKING && part.ballPart) {
    physics.removePart(part.ballPart.id);
    part.ballPart.alive = false;
  }
  if (part.kind === KIND_CART && part.wheels) {
    for (const w of part.wheels) {
      physics.removePart(w.id);
      w.alive = false;
    }
  }
}

export function createParts() {
  return { list: [], nextId: 1 };
}
