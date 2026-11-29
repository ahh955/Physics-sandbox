// RUNTUH! — the world: everything simulated, the score, the goals, the tests.
// Pure numbers again (no DOM), so Node can drive it headlessly.

import { CFG, mulberry32 } from './config.js';
import {
  integrate,
  solveLinks,
  collideGround,
  collideSegments,
  collidePoints,
  applyBlast,
  groundY,
  makePoint,
  makeLink,
} from './physics.js';
import { addWreckingBall } from './parts.js';

export function createWorld(seed = 1234) {
  const rng = mulberry32(seed);
  const world = {
    points: [],
    links: [],
    parts: [],
    carts: [],
    particles: [],
    flashes: [],
    score: 0,
    brokenCount: 0,
    time: 0,
    steps: 0,
    goals: { bridge: false, tower: false, breaker: false },
    quakeT: 0,
    shake: 0,
    nextPartId: 1,
    rng,
    rngInt(n) {
      return Math.floor(rng() * n);
    },

    addPoint(p) {
      this.points.push(p);
      return p;
    },
    addLink(l) {
      this.links.push(l);
      return l;
    },

    /** Remove a whole part (eraser): its points, its links, its cart. */
    removePart(part) {
      const pts = new Set(part.points);
      const lns = new Set(part.links);
      this.points = this.points.filter((p) => !pts.has(p));
      this.links = this.links.filter((l) => !lns.has(l));
      this.parts = this.parts.filter((q) => q !== part);
      if (part.cart) this.carts = this.carts.filter((c) => c !== part.cart);
    },

    clear() {
      this.points = [];
      this.links = [];
      this.parts = [];
      this.carts = [];
      this.particles = [];
      this.flashes = [];
      this.score = 0;
      this.brokenCount = 0;
      this.time = 0;
      this.steps = 0;
      this.goals = { bridge: false, tower: false, breaker: false };
      this.quakeT = 0;
      this.shake = 0;
    },

    startQuake() {
      if (this.quakeT > 0) return;
      this.quakeT = CFG.QUAKE_STEPS;
    },

    /** Radial blast at (x, y): fling, snap links, flash, debris, score. */
    blast(x, y) {
      const broken = applyBlast(this.points, this.links, x, y);
      this.registerBroken(broken);
      this.flashes.push({ x, y, r: 10, life: 18, max: 18 });
      for (let i = 0; i < 26; i++) {
        const a = rng() * Math.PI * 2;
        const sp = 2 + rng() * 7;
        this.particles.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 2,
          life: 30 + rng() * 30,
          max: 60,
          color: ['#ff9a3d', '#ff5f45', '#ffd23d', '#8a8f98'][Math.floor(rng() * 4)],
          size: 2 + rng() * 3,
        });
      }
      this.shake = 10;
      return broken;
    },

    /** A wrecking ball on a gantry crane, pulled left so it swings right. */
    spawnWrecking() {
      // Gantry: two posts and a top beam, so the anchor hangs from something.
      const x0 = 560, x1 = 720, topY = 60;
      const lf = this.addPoint(makePoint(x0, CFG.GROUND_Y, { pinned: true, kind: 'foot' }));
      const rf = this.addPoint(makePoint(x1, CFG.GROUND_Y, { pinned: true, kind: 'foot' }));
      const lt = this.addPoint(makePoint(x0, topY, { pinned: true, kind: 'deck' }));
      const rt = this.addPoint(makePoint(x1, topY, { pinned: true, kind: 'deck' }));
      const mid = this.addPoint(makePoint(640, topY, { pinned: true, kind: 'anchor' }));
      for (const [a, b, kind] of [[lf, lt, 'pier'], [rf, rt, 'pier'], [lt, mid, 'deck'], [mid, rt, 'deck']]) {
        this.addLink(makeLink(a, b, { kind }));
      }
      return addWreckingBall(this, 640, 60, { length: 460, angle: -0.8 });
    },

    registerBroken(n) {
      if (n <= 0) return;
      this.brokenCount += n;
      this.score += 5 * n;
      if (this.brokenCount >= 10 && !this.goals.breaker) {
        this.goals.breaker = true;
        this.score += 25;
      }
    },

    /** One fixed step of the simulation. */
    step() {
      this.steps++;
      this.time += 1 / 60;

      // Quake: a shaking horizontal push that ramps in and out.
      if (this.quakeT > 0) {
        this.quakeT--;
        const phase = CFG.QUAKE_STEPS - this.quakeT;
        const env = Math.min(phase / 15, (CFG.QUAKE_STEPS - phase) / 15, 1);
        const force = CFG.QUAKE_AMP * Math.sin(phase * 0.15) * Math.max(0, env);
        for (const p of this.points) {
          if (!p.pinned) p.fx += force;
        }
        this.shake = Math.abs(force) * 22;
        if (this.quakeT === 0) this.checkTowerGoal();
      } else if (this.shake > 0) {
        this.shake *= 0.85;
        if (this.shake < 0.3) this.shake = 0;
      }

      // Cart motors: push the wheels right while they touch something.
      for (const cart of this.carts) {
        for (const w of cart.wheels) {
          if (!w.contact) continue;
          const vx = w.x - w.px;
          if (vx < CFG.MAX_SPEED) w.fx += 0.12;
        }
      }

      integrate(this.points);
      const brokenLinks = solveLinks(this.links);
      if (brokenLinks.length > 0) {
        this.registerBroken(brokenLinks.length);
        // Debris puffs where links snapped.
        for (const l of brokenLinks) {
          if (this.particles.length >= 240) break;
          const mx = (l.a.x + l.b.x) / 2, my = (l.a.y + l.b.y) / 2;
          this.particles.push({
            x: mx, y: my,
            vx: (rng() - 0.5) * 3, vy: -rng() * 2,
            life: 25, max: 25, color: '#b08954', size: 2,
          });
        }
      }
      collideGround(this.points);
      // Resolve contacts several times: one pass leaves the pushes
      // order-dependent (a corner shoved by the first contact is still
      // inside the next), several passes let the stack converge to rest.
      for (let c = 0; c < 5; c++) {
        collideSegments(this.points, this.links);
        collidePoints(this.points);
      }

      // Wheel spin follows horizontal motion.
      for (const p of this.points) {
        if (p.kind === 'wheel' && p.r > 0) p.angle += (p.x - p.px) / p.r;
      }

      // Bridge goal: a cart that reaches the far platform.
      for (const cart of this.carts) {
        if (cart.crossed) continue;
        const cx = (cart.wheels[0].x + cart.wheels[1].x) / 2;
        const cy = (cart.wheels[0].y + cart.wheels[1].y) / 2;
        if (cx > CFG.PIT_X1 + 40 && cy < CFG.GROUND_Y + 40) {
          cart.crossed = true;
          this.goals.bridge = true;
          this.score += 100;
        }
      }

      // Survival tick: one point per second alive.
      if (this.steps % 60 === 0) this.score += 1;

      // Particles and flashes age.
      for (const pt of this.particles) {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.2;
        pt.life--;
      }
      this.particles = this.particles.filter((pt) => pt.life > 0);
      for (const f of this.flashes) {
        f.r += 9;
        f.life--;
      }
      this.flashes = this.flashes.filter((f) => f.life > 0);
    },

    /** After a quake: did any intact block stay high up? */
    checkTowerGoal() {
      for (const part of this.parts) {
        if (part.kind !== 'block') continue;
        if (part.links.some((l) => l.broken)) continue;
        const top = Math.min(...part.points.map((p) => p.y));
        if (top < 500) {
          this.goals.tower = true;
          this.score += 50;
          return;
        }
      }
    },
  };
  return world;
}

export { groundY };
