// RUNTUH! — scripted scenes for the four screenshots. Each builder clears the
// world, builds one scene, and says how long to run it before freezing.
// Pure world + parts, so Node can run them headlessly for tuning.

import { CFG } from './config.js';
import { groundY } from './physics.js';
import { makePoint, makeLink } from './physics.js';
import { addBlock, addTower, addBridge, addCart, addBeam, addWreckingBall } from './parts.js';

/** A gantry crane: two posts and a top beam, so a hanging anchor is not floating. */
function addGantry(world, x0, x1, topY, anchorX) {
  const foot = (x) => world.addPoint(makePoint(x, CFG.GROUND_Y, { pinned: true, kind: 'foot' }));
  const top = (x, kind) => world.addPoint(makePoint(x, topY, { pinned: true, kind }));
  const lf = foot(x0);
  const rf = foot(x1);
  const lt = top(x0, 'deck');
  const rt = top(x1, 'deck');
  const mid = top(anchorX, 'anchor');
  const links = [
    makeLink(lf, lt, { kind: 'pier' }),
    makeLink(rf, rt, { kind: 'pier' }),
    makeLink(lt, mid, { kind: 'deck' }),
    makeLink(mid, rt, { kind: 'deck' }),
  ];
  for (const l of links) world.addLink(l);
  return { mid };
}

export const SHOTS = {
  /** A tall tower mid-topple in the quake. */
  collapse: {
    build(world) {
      addTower(world, 300, CFG.GROUND_Y, 6);
      // A couple of loose beams leaning on the tower for clutter.
      addBeam(world, 250, CFG.GROUND_Y - 40, 300, CFG.GROUND_Y - 150);
      world.startQuake();
      // Step 40: the tower is leaning hard (top ~395, spread ~120) but
      // not yet flat on the ground.
      return { steps: 40 };
    },
  },

  /** A cart driving over the truss bridge, goal checked. */
  bridge: {
    build(world) {
      addBridge(world);
      addCart(world, 420, groundY(420));
      return { until: (w) => w.goals.bridge, maxSteps: 1500 };
    },
  },

  /** A wrecking ball swinging into a block tower. */
  wrecking: {
    build(world) {
      // Tower on the right platform (x=850: clear of the pit at 560-720).
      // Crane: a far-left post and a long arm, so no post stands in the
      // ball's swing arc; the anchor hangs from the arm above the tower.
      addTower(world, 850, CFG.GROUND_Y, 4);
      addGantry(world, 200, 1000, 60, 700);
      addWreckingBall(world, 700, 60, { length: 460, angle: -0.8 });
      // Step 72: the ball (x~806) just touches the tower's left side.
      return { steps: 72 };
    },
  },

  /** A little house, blown apart mid-blast. */
  explosion: {
    build(world) {
      // Two-by-two block house with a beam roof.
      addBlock(world, 742, CFG.GROUND_Y - 18);
      addBlock(world, 778, CFG.GROUND_Y - 18);
      addBlock(world, 742, CFG.GROUND_Y - 54);
      addBlock(world, 778, CFG.GROUND_Y - 54);
      addBeam(world, 720, CFG.GROUND_Y - 78, 800, CFG.GROUND_Y - 78);
      addBeam(world, 724, CFG.GROUND_Y - 78, 760, CFG.GROUND_Y - 108);
      addBeam(world, 796, CFG.GROUND_Y - 78, 760, CFG.GROUND_Y - 108);
      return {
        // Freeze 6 steps after the blast (step 36): the flash is still
        // bright and the debris is mid-flight. By step 48 the flash is
        // gone and only scattered dust is left.
        steps: 36,
        at: [{ step: 30, do: (w) => w.blast(760, CFG.GROUND_Y - 60) }],
      };
    },
  },
};

/**
 * Build a scene by name. Returns the run spec: { steps } to run a fixed
 * count, or { until, maxSteps } to run until a condition, plus optional
 * `at` actions { step, do } fired at a step index.
 */
export function buildShot(world, name) {
  const shot = SHOTS[name];
  if (!shot) throw new Error(`unknown shot: ${name}`);
  world.clear();
  return shot.build(world);
}
