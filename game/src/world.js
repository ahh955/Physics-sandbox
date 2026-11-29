// The game's rules and state, with no drawing and no browser in it: the
// parts the player built, the tests (wrecking ball, earthquake, explosion),
// scoring and the goals. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing
// about screens or sound.
import {
  BLAST, FIELD, GAP, GOALS, QUAKE, STEP, TARGET, WRECKING, makeRng,
} from './config.js';
import { createPhysics } from './physics.js';
import {
  KIND_BLOCK, KIND_CART, KIND_WRECKING,
  addBeam, addBlock, addCart, addDisc, addRope, addWreckingBall,
  createParts, removePartFromWorld,
} from './parts.js';

export const EVENT_BREAK = 1;
export const EVENT_TEST_DONE = 2;
export const EVENT_GOAL = 4;

// A test in progress: which kind, how long it has run, and the parts-count
// snapshot taken when it started, so the result can be counted when the
// motion settles.
function emptyTest() {
  return { kind: null, time: 0, settleTime: 0, before: 0, counted: false };
}

export function createWorld(seed) {
  const physics = createPhysics();
  const parts = createParts();
  const rng = makeRng(seed || 1);
  const state = {
    score: 0,
    best: 0,
    partCount: 0,
    standing: 0,
    fallen: 0,
    inTarget: 0,
    towerHeight: 0,
    towerBlocks: 0,
    goals: { tower: false, bridge: false, demolition: false },
    test: emptyTest(),
    testResult: null,
    quakeLeft: 0,
    shake: 0,
    flash: 0,
    gravityOn: true,
    paused: false,
    elapsed: 0,
    message: '',
    messageTime: 0,
    cartCrossed: false,
    lastBreaks: 0,
  };
  let wrecking = null;
  let dragBall = null;

  function reset() {
    physics.clear();
    parts.list.length = 0;
    parts.nextId = 1;
    wrecking = null;
    dragBall = null;
    state.score = 0;
    state.partCount = 0;
    state.standing = 0;
    state.fallen = 0;
    state.inTarget = 0;
    state.towerHeight = 0;
    state.towerBlocks = 0;
    state.goals = { tower: false, bridge: false, demolition: false };
    state.test = emptyTest();
    state.testResult = null;
    state.quakeLeft = 0;
    state.shake = 0;
    state.flash = 0;
    state.elapsed = 0;
    state.message = '';
    state.messageTime = 0;
    state.cartCrossed = false;
    state.lastBreaks = 0;
  }

  function clearParts() {
    for (const part of parts.list) {
      if (part.alive) removePartFromWorld(physics, parts, part);
    }
    if (wrecking) {
      removePartFromWorld(physics, parts, wrecking);
      wrecking = null;
    }
    dragBall = null;
    state.test = emptyTest();
    state.testResult = null;
    state.message = 'Cleared.';
    state.messageTime = 2;
    recount();
  }

  // The parts still in the world, alive and not lost in the pit.
  function liveParts() {
    return parts.list.filter((p) => p.alive && p.kind !== KIND_WRECKING);
  }

  function partCentre(part) {
    let x = 0;
    let y = 0;
    let n = 0;
    for (const i of part.points) {
      const p = physics.points[i];
      if (!p || p.dead) continue;
      x += p.x;
      y += p.y;
      n += 1;
    }
    return n === 0 ? null : { x: x / n, y: y / n };
  }

  function partTop(part) {
    let top = Infinity;
    for (const i of part.points) {
      const p = physics.points[i];
      if (!p || p.dead) continue;
      if (p.y < top) top = p.y;
    }
    return top === Infinity ? null : top;
  }

  function partLost(part) {
    const c = partCentre(part);
    return c !== null && c.y > FIELD.groundY + 30;
  }

  // A part is down when it is lost in the pit or shattered (at least half of
  // its constraints broken).
  function partDown(part) {
    if (partLost(part)) return true;
    const cons = part.constraints || [];
    if (cons.length > 0) {
      let broken = 0;
      for (const ci of cons) {
        if (physics.constraints[ci] && physics.constraints[ci].broken) broken += 1;
      }
      if (broken * 2 >= cons.length) return true;
    }
    return false;
  }

  function recount() {
    const live = liveParts();
    let standing = 0;
    let fallen = 0;
    let inTarget = 0;
    let top = Infinity;
    let blocks = 0;
    for (const part of live) {
      const c = partCentre(part);
      if (!c) continue;
      if (partDown(part)) {
        fallen += 1;
        continue;
      }
      standing += 1;
      if (c.x >= TARGET.x0 && c.x <= TARGET.x1 && c.y > FIELD.groundY - 60) inTarget += 1;
      const t = partTop(part);
      if (t !== null && t < top) top = t;
      if (part.kind === KIND_BLOCK) blocks += 1;
    }
    state.partCount = live.length;
    state.standing = standing;
    state.fallen = fallen;
    state.inTarget = inTarget;
    state.towerHeight = top === Infinity ? 0 : Math.max(0, FIELD.groundY - top);
    state.towerBlocks = blocks;
  }

  function startTest(kind) {
    recount();
    state.test = {
      kind, time: 0, settleTime: 0, before: state.standing + state.fallen, counted: false,
    };
    state.testResult = null;
  }

  function finishTest() {
    const test = state.test;
    if (!test.kind || test.counted) return;
    test.counted = true;
    recount();
    const fell = test.before - state.standing;
    const points = fell * 5 + state.inTarget * 10;
    state.score += points;
    state.testResult = {
      kind: test.kind,
      fell: Math.max(0, fell),
      standing: state.standing,
      inTarget: state.inTarget,
      points,
    };
    if (state.inTarget >= GOALS.demolitionParts && !state.goals.demolition) {
      state.goals.demolition = true;
      state.score += 50;
    }
    if (state.towerHeight >= GOALS.towerHeightPx && !state.goals.tower && test.kind === 'quake') {
      state.goals.tower = true;
      state.score += 100;
    }
    state.message = `Test done: ${state.testResult.fell} parts fell, ${state.testResult.standing} still standing, +${points} points.`;
    state.messageTime = 4;
    state.test = emptyTest();
  }

  // Is the whole scene nearly still? Used to end a test once it settles.
  function isSettled() {
    let fastest = 0;
    for (const p of physics.points) {
      if (p.dead || p.invMass === 0) continue;
      const v = Math.abs(p.x - p.ox) + Math.abs(p.y - p.oy);
      if (v > fastest) fastest = v;
    }
    return fastest < 0.6;
  }

  function fireQuake() {
    physics.startQuake(QUAKE.duration);
    state.quakeLeft = QUAKE.duration;
    state.shake = QUAKE.shake;
    startTest('quake');
  }

  function fireBlast(x, y) {
    physics.explode(x, y, BLAST.radius, BLAST.power, BLAST.breakRadius, () => {
      state.lastBreaks += 1;
    });
    state.flash = 1;
    state.shake = 9;
    spawnDebris(x, y, 14, '#ff9a3d');
    spawnDebris(x, y, 10, '#5b5b5b');
    startTest('blast');
  }

  function ensureWrecking() {
    if (!wrecking || !wrecking.alive) {
      wrecking = addWreckingBall(physics, parts);
    }
    return wrecking;
  }

  function dragWreckingTo(x, y) {
    const w = ensureWrecking();
    dragBall = { x, y };
    // Lay the chain out along the pivot-to-ball line, so no link is left
    // stretched: a stretched chain would yank the ball on release. The
    // chain is the first 17 points (pivot + 16 links); the ball is the
    // last 9 (centre + 8 rim), and it rides at (x, y) as a disc, not
    // spread along the chain — spreading the rim points along the line is
    // what used to launch the ball into a corner on release.
    const pivot = physics.points[w.pivot];
    const chainCount = WRECKING.chainLinks + 1;
    for (let i = 1; i < chainCount; i += 1) {
      const t = i / WRECKING.chainLinks;
      const p = physics.points[w.points[i]];
      if (!p || p.dead) continue;
      p.x = pivot.x + (x - pivot.x) * t;
      p.y = pivot.y + (y - pivot.y) * t;
      p.ox = p.x;
      p.oy = p.y;
    }
    const bp = physics.points[w.ballCentre];
    if (bp) {
      bp.x = x;
      bp.y = y;
      bp.ox = x;
      bp.oy = y;
    }
    // Rim points: a circle around the ball centre, at the disc's own
    // radius — NOT the wrecking ballRadius (26): placing them at 26
    // inflates the disc past its spoke rest length, and the solver's
    // snap-back is what used to launch the ball.
    const r = w.ballPart.radius;
    for (let i = 0; i < 8; i += 1) {
      const p = physics.points[w.points[chainCount + 1 + i]];
      if (!p || p.dead) continue;
      const a = (i / 8) * Math.PI * 2;
      p.x = x + Math.cos(a) * r;
      p.y = y + Math.sin(a) * r;
      p.ox = p.x;
      p.oy = p.y;
    }
  }

  function releaseWrecking() {
    if (!wrecking) return;
    const bp = physics.points[wrecking.ballCentre];
    if (bp) {
      // A small push toward the structure so the swing starts.
      bp.ox = bp.x + 2;
    }
    dragBall = null;
    startTest('wrecking');
  }

  const particles = [];

  function spawnDebris(x, y, count, colour) {
    for (let i = 0; i < count; i += 1) {
      const a = rng() * Math.PI * 2;
      const speed = 60 + rng() * 320;
      particles.push({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 120,
        life: 0.5 + rng() * 0.7,
        age: 0,
        size: 3 + rng() * 6,
        colour,
      });
    }
  }

  function spawnDust(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      particles.push({
        x: x + (rng() - 0.5) * 30,
        y: y + (rng() - 0.5) * 8,
        vx: (rng() - 0.5) * 40,
        vy: -20 - rng() * 40,
        life: 0.4 + rng() * 0.5,
        age: 0,
        size: 4 + rng() * 7,
        colour: '#d8cbb2',
      });
    }
  }

  function stepParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 500 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function checkCartCrossing() {
    if (state.goals.bridge) return;
    for (const part of parts.list) {
      if (!part.alive || part.kind !== KIND_CART) continue;
      const c = partCentre(part);
      if (!c) continue;
      if (c.x > GAP.x1 + 10 && c.y < FIELD.groundY + 20 && !partLost(part)) {
        state.goals.bridge = true;
        state.score += 100;
        state.message = 'Bridge goal! The cart crossed the gap. +100 points.';
        state.messageTime = 4;
      }
    }
  }

  function step(dt) {
    let events = 0;
    state.elapsed += dt;
    if (state.messageTime > 0) state.messageTime -= dt;
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.5);
    if (state.shake > 0 && !physics.isQuaking()) state.shake = Math.max(0, state.shake - dt * 14);
    if (state.quakeLeft > 0) {
      state.quakeLeft -= dt;
      state.shake = QUAKE.shake;
      if (state.quakeLeft <= 0) state.shake = 0;
    }
    if (state.paused) {
      stepParticles(dt);
      return events;
    }
    // Sleep is off while a test runs, so the quake, the blast and the
    // wrecking ball can actually move things — and off while a cart is
    // alive, because sleep zeroes a slow cart's velocity every substep
    // faster than its motor can rebuild it, so the cart stalls dead
    // at the first bump instead of driving over it.
    const hasCart = parts.list.some((part) => part.alive && part.kind === KIND_CART);
    physics.setSleepOn(!state.test.kind && !physics.isQuaking() && !hasCart);
    // The cart drives itself: a steady rightward push on its wheels and
    // chassis, up to a top speed, so it can climb out of a dip and cross a
    // bridge instead of rocking in a valley.
    for (const part of parts.list) {
      if (!part.alive || part.kind !== KIND_CART) continue;
      let vx = 0;
      let n = 0;
      for (const i of part.points) {
        const p = physics.points[i];
        if (p && !p.dead && p.invMass > 0) {
          vx += p.x - p.ox;
          n += 1;
        }
      }
      const speed = n > 0 ? (vx / n) * 60 : 0;
      if (speed < 260) {
        for (const i of part.points) {
          const p = physics.points[i];
          if (p && !p.dead && p.invMass > 0) p.gx += 3000;
        }
      }
    }
    // The break callback only counts; dust is spawned from the snapped
    // list below, where the constraint endpoints are known.
    const snapped = physics.step(dt, () => {
      state.lastBreaks += 1;
    });
    for (const c of snapped) {
      const a = physics.points[c.a];
      const b = physics.points[c.b];
      if (a && b) spawnDust((a.x + b.x) / 2, (a.y + b.y) / 2, 3);
    }
    if (snapped.length > 0) events |= EVENT_BREAK;
    // A hard impact kicks up dust: a fast point hitting the ground.
    for (const p of physics.points) {
      if (p.dead || p.invMass === 0) continue;
      const vy = p.y - p.oy;
      if (vy > 9 && p.y >= FIELD.groundY - 1 && p.y <= FIELD.groundY + 1) {
        spawnDust(p.x, FIELD.groundY, 1);
      }
    }
    stepParticles(dt);
    // A test ends when the scene settles, or after 6 seconds at most.
    const test = state.test;
    if (test.kind) {
      test.time += dt;
      if (isSettled()) test.settleTime += dt;
      else test.settleTime = 0;
      if ((test.settleTime > 0.8 && test.time > 1.2) || test.time > 5.99) {
        finishTest();
        events |= EVENT_TEST_DONE;
      }
    }
    if (state.elapsed - Math.floor(state.elapsed) < dt) recount();
    checkCartCrossing();
    return events;
  }

  function setGravityOn(value) {
    state.gravityOn = value;
    physics.setGravityOn(value);
  }

  reset();
  return {
    state, physics, parts, particles,
    reset, clearParts, step, recount,
    fireQuake, fireBlast, ensureWrecking, dragWreckingTo, releaseWrecking,
    dragBall: () => dragBall,
    wrecking: () => wrecking,
    setGravityOn,
    partCentre, partTop, partLost, liveParts,
    spawnDebris, spawnDust,
  };
}
