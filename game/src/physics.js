// The physics core: verlet points, distance constraints, circle bodies and
// collision with the ground, the pit walls and each other. Pure numbers —
// no drawing, no browser — so the same step runs in the game, in the
// scripted screenshot scenes, and in a headless test.
import {
  AIR_DAMPING, FIELD, GAP, GRAVITY, POINT_MIN_DIST, QUAKE, SOLVER,
} from './config.js';

// A point: where it is now, where it was, inverse mass (0 = pinned), and a
// small radius used for point-to-point separation. `part` is the id of the
// part that owns it, so parts can be counted and removed as a group.
export function makePoint(x, y, invMass, part, radius) {
  return { x, y, ox: x, oy: y, invMass, part, radius: radius || 0, gx: 0, gy: 0 };
}

// A distance constraint between two points. `stiff` is 0..1 per solve pass.
// `breakStrain` above 0 means the link snaps when stretched past it.
export function makeConstraint(a, b, rest, stiff, breakStrain) {
  return { a, b, rest, stiff, breakStrain: breakStrain || 0, strain: 0, broken: false };
}

// A circle body: the index of its centre point, plus radius, bounciness and
// ground friction.
export function makeCircle(point, radius, restitution, friction) {
  return { point, radius, restitution, friction };
}

export function createPhysics() {
  const points = [];
  const constraints = [];
  const circles = [];
  let gravityOn = true;
  let quakeTime = 0;
  let quakePhase = 0;
  // Resting points freeze (sleep) so a stack stays stacked — except while a
  // test is running, when everything has to be free to move.
  let sleepOn = true;

  function addPoint(p) {
    points.push(p);
    return points.length - 1;
  }

  function addConstraint(c) {
    constraints.push(c);
    return constraints.length - 1;
  }

  function addCircle(c) {
    circles.push(c);
    return circles.length - 1;
  }

  // Remove a part's points from the simulation. Points are flagged dead
  // instead of spliced out, so constraint and circle indices stay valid.
  function removePart(partId) {
    for (const p of points) {
      if (p.part === partId) p.dead = true;
    }
    for (const c of constraints) {
      if (c.part === partId) c.broken = true;
    }
    for (const c of circles) {
      if (c.part === partId) c.dead = true;
    }
  }

  // Ground height at x: the ground line, or the pit floor inside the gap.
  function groundAt(x) {
    return (x > GAP.x0 && x < GAP.x1) ? GAP.floorY : FIELD.groundY;
  }

  function isOverGap(x) {
    return x > GAP.x0 && x < GAP.x1;
  }

  function integrate(dt) {
    const g = gravityOn ? GRAVITY : 0;
    const quakeX = quakeTime > 0 ? Math.sin(quakePhase * 5) * QUAKE.strength : 0;
    for (const p of points) {
      if (p.invMass === 0 || p.dead) continue;
      const vx = (p.x - p.ox) * AIR_DAMPING;
      const vy = (p.y - p.oy) * AIR_DAMPING;
      p.ox = p.x;
      p.oy = p.y;
      p.x += vx + (p.gx + quakeX) * dt * dt;
      p.y += vy + (p.gy + g) * dt * dt;
      p.gx = 0;
      p.gy = 0;
    }
    if (quakeTime > 0) {
      quakeTime -= dt;
      quakePhase += dt;
    }
  }

  function solveConstraints() {
    for (const c of constraints) {
      if (c.broken) continue;
      const a = points[c.a];
      const b = points[c.b];
      if (!a || !b || a.dead || b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
      const diff = (dist - c.rest) / dist;
      c.strain = (dist - c.rest) / c.rest;
      const w = a.invMass + b.invMass;
      if (w === 0) continue;
      const k = c.stiff * 0.5;
      const ox = dx * diff * k;
      const oy = dy * diff * k;
      a.x += ox * (a.invMass / w);
      a.y += oy * (a.invMass / w);
      b.x -= ox * (b.invMass / w);
      b.y -= oy * (b.invMass / w);
    }
  }

  // A point barely moving on a surface stops: its velocity is zeroed, so a
  // stack of blocks stays stacked instead of slowly sliding apart. A real
  // push (a test, a new part) wakes it again.
  function maybeSleep(p) {
    if (!sleepOn) return;
    const vx = p.x - p.ox;
    const vy = p.y - p.oy;
    if (vx * vx + vy * vy < 1.44) {
      p.ox = p.x;
      p.oy = p.y;
    }
  }

  // Push a point out of a solid edge (a beam or a block side, treated as a
  // capsule). The point is pushed back to the side it came from — judged
  // from its previous position — so a point that sinks a hair below the
  // edge's centreline is pushed back UP onto it, not down through it.
  function pushOutOfEdge(p, a, b, radius, edgeLen) {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const ab2 = abx * abx + aby * aby || 0.0001;
    let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / ab2;
    t = Math.max(0, Math.min(1, t));
    const cx = a.x + abx * t;
    const cy = a.y + aby * t;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= radius * radius) return;
    // Tangential friction applies whenever the point touches the edge, even
    // when it sits exactly on it (d2 ~ 0): without it a block slides freely
    // along the block below and the stack spreads. The tangent is the
    // edge's own direction, well defined even when the normal is not.
    const tx = abx / edgeLen;
    const ty = aby / edgeLen;
    const vt = (p.x - p.ox) * tx + (p.y - p.oy) * ty;
    p.ox += tx * vt * 0.35;
    p.oy += ty * vt * 0.35;
    if (d2 < 0.01) return;
    // Side from the previous position.
    let ot = ((p.ox - a.x) * abx + (p.oy - a.y) * aby) / ab2;
    ot = Math.max(0, Math.min(1, ot));
    const ocx = a.x + abx * ot;
    const ocy = a.y + aby * ot;
    let odx = p.ox - ocx;
    let ody = p.oy - ocy;
    const od2 = odx * odx + ody * ody;
    if (od2 < 0.0001) {
      const vx = p.x - p.ox;
      const vy = p.y - p.oy;
      const vl = Math.hypot(vx, vy);
      if (vl > 0.01) {
        odx = -vx / vl;
        ody = -vy / vl;
      } else {
        odx = 0;
        ody = -1;
      }
    } else {
      const od = Math.sqrt(od2);
      odx /= od;
      ody /= od;
    }
    p.x = cx + odx * radius;
    p.y = cy + ody * radius;
    maybeSleep(p);
  }

  function collide() {
    // Points against the ground and the pit floor.
    for (const p of points) {
      if (p.invMass === 0 || p.dead) continue;
      let gy = groundAt(p.x);
      // Sticky pit: a point already below the platform level is in the
      // pit (or has rolled under a platform). Its ground is the pit
      // floor, not the platform top — otherwise the ground level jumps
      // 120px the moment it crosses the gap edge and the point is
      // teleported up, which launches it skyward. A point falling onto
      // a platform from above (p.oy <= groundY) still lands on it.
      if (p.y > FIELD.groundY && p.oy > FIELD.groundY && gy === FIELD.groundY) {
        gy = GAP.floorY;
      }
      if (p.y > gy) {
        p.y = gy;
        // Ground friction: drag the previous x toward the current x.
        p.ox += (p.x - p.ox) * 0.25;
        maybeSleep(p);
      }
      // Pit walls: below the ground line, a point that has slipped just
      // past a gap edge is pushed back into the pit, to the edge
      // itself (not 4px into the dirt — that teleport moved the point
      // further in its direction of motion and injected velocity).
      // The clamp absorbs the velocity into the wall, the same way
      // the ground clamp absorbs downward velocity.
      if (p.y > FIELD.groundY && p.y < GAP.floorY) {
        if (p.x < GAP.x0 && p.x > GAP.x0 - 12) p.x = GAP.x0;
        if (p.x > GAP.x1 && p.x < GAP.x1 + 12) p.x = GAP.x1;
      }
      // World sides and ceiling.
      if (p.x < 0) p.x = 0;
      if (p.x > FIELD.width) p.x = FIELD.width;
      if (p.y < 0) p.y = 0;
    }
    // Circles against the ground and the pit floor, with a bounce.
    // Sticky pit (as above): a disc already below the platform level
    // rests on the pit floor even if it has rolled under a platform,
    // instead of being teleported up 120px to the platform top.
    for (const c of circles) {
      if (c.dead) continue;
      const p = points[c.point];
      if (!p || p.invMass === 0 || p.dead) continue;
      let gy = groundAt(p.x);
      if (p.y > FIELD.groundY && p.oy > FIELD.groundY && gy === FIELD.groundY) {
        gy = GAP.floorY;
      }
      if (p.y + c.radius > gy) {
        p.y = gy - c.radius;
        const vy = p.y - p.oy;
        if (vy > 0) {
          p.oy = p.y + vy * c.restitution;
          // The disc bounces as a unit: give its rim points the same
          // upward velocity, so the spokes do not have to absorb a centre
          // moving up against rim points still falling into the floor.
          // Without this, a disc dropped hard pumps itself up and out.
          for (const q of points) {
            if (q.part === c.part && q !== p && !q.dead && q.invMass !== 0) {
              q.oy = q.y + vy * c.restitution;
            }
          }
        }
        p.ox += (p.x - p.ox) * (1 - c.friction);
      }
      if (p.x - c.radius < 0) p.x = c.radius;
      if (p.x + c.radius > FIELD.width) p.x = FIELD.width - c.radius;
    }
    // Circles against points (a ball resting on a beam, a wheel on a block).
    for (const c of circles) {
      if (c.dead) continue;
      const cp = points[c.point];
      if (!cp || cp.dead) continue;
      for (const p of points) {
        // A disc's own rim points sit inside its own circle: they must not
        // collide with it, or the disc launches itself on the first step.
        if (p === cp || p.part === c.part || p.invMass === 0 || p.dead) continue;
        const dx = p.x - cp.x;
        const dy = p.y - cp.y;
        const d2 = dx * dx + dy * dy;
        const min = c.radius + (p.radius || 0);
        if (d2 > 0.0001 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = (min - d) / d;
          const w = cp.invMass + p.invMass;
          p.x += dx * push * (cp.invMass / w);
          p.y += dy * push * (cp.invMass / w);
          cp.x -= dx * push * (p.invMass / w);
          cp.y -= dy * push * (p.invMass / w);
        }
      }
    }
    // Circles against circles.
    for (let i = 0; i < circles.length; i += 1) {
      if (circles[i].dead) continue;
      for (let j = i + 1; j < circles.length; j += 1) {
        if (circles[j].dead) continue;
        const a = points[circles[i].point];
        const b = points[circles[j].point];
        if (!a || !b || a.dead || b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = circles[i].radius + circles[j].radius;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.0001 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = (min - d) / d * 0.5;
          const w = a.invMass + b.invMass;
          a.x -= dx * push * (b.invMass / w) * 2;
          a.y -= dy * push * (b.invMass / w) * 2;
          b.x += dx * push * (a.invMass / w) * 2;
          b.y += dy * push * (a.invMass / w) * 2;
        }
      }
    }
    // Solid edges (beams and block sides) are capsules: push points and
    // circles out of the segment so things can rest on a beam or a block
    // instead of falling through it.
    for (const c of constraints) {
      if (!c.edge || c.broken) continue;
      const a = points[c.a];
      const b = points[c.b];
      if (!a || !b || a.dead || b.dead) continue;
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abLen = Math.sqrt(abx * abx + aby * aby) || 0.0001;
      const ab2 = abx * abx + aby * aby || 0.0001;
      for (const p of points) {
        if (p.dead || p.invMass === 0) continue;
        if (p === a || p === b) continue;
        pushOutOfEdge(p, a, b, c.radius, abLen);
      }
      for (const circ of circles) {
        if (circ.dead) continue;
        const cp = points[circ.point];
        if (!cp || cp.dead || cp.invMass === 0) continue;
        if (cp === a || cp === b) continue;
        let t = ((cp.x - a.x) * abx + (cp.y - a.y) * aby) / ab2;
        t = Math.max(0, Math.min(1, t));
        const cx = a.x + abx * t;
        const cy = a.y + aby * t;
        const dx = cp.x - cx;
        const dy = cp.y - cy;
        const min = c.radius + circ.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 0.01 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = (min - d) / d;
          cp.x += dx * push;
          cp.y += dy * push;
        }
      }
    }
    // Gentle point-to-point separation so stacked blocks do not sink into
    // each other. Only points of different parts, and only when close.
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      if (a.invMass === 0 || a.dead) continue;
      for (let j = i + 1; j < points.length; j += 1) {
        const b = points[j];
        if (b.invMass === 0 || b.dead || a.part === b.part) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.0001 && d2 < POINT_MIN_DIST * POINT_MIN_DIST) {
          const d = Math.sqrt(d2);
          const push = (POINT_MIN_DIST - d) / d * 0.25;
          const w = a.invMass + b.invMass;
          a.x -= dx * push * (b.invMass / w);
          a.y -= dy * push * (b.invMass / w);
          b.x += dx * push * (a.invMass / w);
          b.y += dy * push * (a.invMass / w);
          // Contact friction: damp the relative motion so stacked blocks
          // stay put instead of sliding off each other.
          const avgOx = (a.ox + b.ox) / 2;
          const avgOy = (a.oy + b.oy) / 2;
          a.ox += (avgOx - a.ox) * 0.3;
          a.oy += (avgOy - a.oy) * 0.3;
          b.ox += (avgOx - b.ox) * 0.3;
          b.oy += (avgOy - b.oy) * 0.3;
        }
      }
    }
  }

  // One fixed step. Returns the constraints that snapped during it.
  function step(dt, onBreak) {
    const sub = dt / SOLVER.substeps;
    const snapped = [];
    for (let s = 0; s < SOLVER.substeps; s += 1) {
      integrate(sub);
      for (let it = 0; it < SOLVER.iterations; it += 1) {
        solveConstraints();
      }
      // Collision once per substep, after the constraints have converged:
      // applying it inside the iteration loop corrects the same penetration
      // over and over and injects energy.
      collide();
    }
    for (const c of constraints) {
      if (!c.broken && c.breakStrain > 0 && c.strain > c.breakStrain) {
        c.broken = true;
        snapped.push(c);
        if (onBreak) onBreak(c);
      }
    }
    return snapped;
  }

  function startQuake(duration) {
    quakeTime = duration;
    quakePhase = 0;
  }

  function isQuaking() {
    return quakeTime > 0;
  }

  // Radial blast: push points away from the centre, break links near it.
  function explode(x, y, radius, power, breakRadius, onBreak) {
    for (const p of points) {
      if (p.invMass === 0 || p.dead) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < radius && d > 0.001) {
        const f = (1 - d / radius) * power;
        p.ox -= (dx / d) * f * 0.016;
        p.oy -= (dy / d) * f * 0.016 - f * 0.008;
      }
    }
    for (const c of constraints) {
      if (c.broken) continue;
      const a = points[c.a];
      const b = points[c.b];
      if (!a || !b || a.dead || b.dead) continue;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const d = Math.sqrt((mx - x) * (mx - x) + (my - y) * (my - y));
      if (d < breakRadius) {
        c.broken = true;
        if (onBreak) onBreak(c);
      }
    }
  }

  function setGravityOn(value) {
    gravityOn = value;
  }

  function setSleepOn(value) {
    sleepOn = value;
  }

  function clear() {
    points.length = 0;
    constraints.length = 0;
    circles.length = 0;
    quakeTime = 0;
  }

  return {
    points, constraints, circles,
    addPoint, addConstraint, addCircle, removePart,
    groundAt, isOverGap, step, startQuake, isQuaking, explode,
    setGravityOn, setSleepOn, clear,
  };
}
