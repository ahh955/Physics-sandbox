// The screenshot scenes behind ?shot=collapse|bridge|wrecking|explosion.
// Each one builds a real scene with the game's own parts, plays the
// physics forward a fixed number of steps, and leaves the world mid-action
// — so the frame is what the game really looks like, and the same seed
// always gives the same frame. No autopilot, no mock: the parts, the tests
// and the steps are the same ones a player uses.
import { FIELD, GAP, STEP } from './config.js';
import { SCREEN_PLAY } from './render.js';
import { addBall, addBeam, addBlock, addCart, addDisc } from './parts.js';

function stepMany(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP);
}

// A tower of blocks and beams on a platform, braced with diagonals.
function buildTower(world, baseX) {
  const { physics, parts } = world;
  const gy = FIELD.groundY;
  for (let row = 0; row < 4; row += 1) {
    const y = gy - 18 - row * 36;
    addBlock(physics, parts, baseX, y);
    addBlock(physics, parts, baseX + 60, y);
    if (row < 3) {
      addBeam(physics, parts, baseX - 28, y - 18, baseX + 88, y - 18 - 36);
      addBeam(physics, parts, baseX + 88, y - 18, baseX - 28, y - 18 - 36);
    }
  }
  addBeam(physics, parts, baseX - 28, gy - 162, baseX + 88, gy - 162);
}

// A tower for the collapse shot: the blocks do NOT share corners
// (snap: false), so they are separate pieces held together only by the
// diagonal beams. When the blast breaks the beams, the blocks fall apart
// as individual pieces instead of stretching into one grey sheet. One
// diagonal per row (alternating) keeps the frame readable instead of a
// thicket of sticks.
function buildCollapseTower(world, baseX) {
  const { physics, parts } = world;
  const gy = FIELD.groundY;
  for (let row = 0; row < 4; row += 1) {
    const y = gy - 18 - row * 36;
    addBlock(physics, parts, baseX, y, { snap: false });
    addBlock(physics, parts, baseX + 60, y, { snap: false });
    if (row < 3) {
      if (row % 2 === 0) {
        addBeam(physics, parts, baseX - 28, y - 18, baseX + 88, y - 18 - 36);
      } else {
        addBeam(physics, parts, baseX + 88, y - 18, baseX - 28, y - 18 - 36);
      }
    }
  }
  // No top beam: a long loose beam flies clear across the frame and
  // dominates the shot.
}

// A beam bridge across the gap, anchored on both edges.
function buildBridge(world) {
  const { physics, parts } = world;
  const gy = FIELD.groundY;
  // Deck: four short beams end to end across the gap (short spans sag
  // far less than three long ones), doubled underneath for stiffness.
  // No over-deck truss: posts and diagonals rising above the deck
  // stand in the cart's path (a wheel rim catches the left post and
  // the cart stalls dead 50px short of the deck). The deck is held
  // from below instead, by piers to the pit floor under each joint.
  const joints = [GAP.x0 - 30, GAP.x0 + 25, GAP.x0 + 80, GAP.x0 + 135, GAP.x1 + 30];
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < joints.length - 1; i += 1) {
      addBeam(physics, parts, joints[i], gy, joints[i + 1], gy);
    }
  }
  // Piers to the pit floor under each interior joint, plus diagonals
  // from each pier foot to the neighbouring deck joints: an under-deck
  // truss. Plain vertical piers buckle sideways under the cart and let
  // the deck droop 90px into the pit; the diagonals triangulate them
  // so the deck stays at ground level while the cart crosses.
  for (let i = 1; i < joints.length - 1; i += 1) {
    addBeam(physics, parts, joints[i], gy, joints[i], GAP.floorY);
    addBeam(physics, parts, joints[i], GAP.floorY, joints[i - 1], gy);
    addBeam(physics, parts, joints[i], GAP.floorY, joints[i + 1], gy);
  }
}

function settle(world, seconds) {
  stepMany(world, seconds);
  world.recount();
}

export function stageShot(name, world) {
  const { physics, parts } = world;
  if (name === 'collapse') {
    // A tall narrow tower (1 column, 6 high) topples in the quake: at
    // 0.75s it is leaning hard, mid-fall, not yet a pile on the ground.
    // A wide truss just shakes in place; a narrow one actually falls.
    const gy = FIELD.groundY;
    for (let row = 0; row < 6; row += 1) {
      addBlock(physics, parts, 400, gy - 18 - row * 36);
    }
    addBlock(physics, parts, 460, gy - 18);
    addBlock(physics, parts, 460, gy - 18 - 36);
    addBall(physics, parts, 300, 300);
    addDisc(physics, parts, 'wheel', 560, 560);
    settle(world, 0.6);
    world.fireQuake();
    stepMany(world, 0.75);
    world.state.message = 'Earthquake! The tower is coming down…';
    world.state.messageTime = 99;
  } else if (name === 'bridge') {
    buildBridge(world);
    settle(world, 0.8);
    addCart(physics, parts, GAP.x0 - 120, FIELD.groundY - 60);
    // The cart's motor drives it right (see world.step); no manual push —
    // pushing the rim points would spin the wheels backwards.
    // 2.2s: the cart has crossed and the goal is checked (Score 100).
    stepMany(world, 2.2);
    world.state.message = 'The cart is crossing the bridge…';
    world.state.messageTime = 99;
  } else if (name === 'wrecking') {
    // The tower sits close under the crane (x 1080), so the ball's swing
    // arc meets it mid-height instead of clearing the top.
    buildTower(world, 1080);
    addBlock(physics, parts, 1080, FIELD.groundY - 18 - 144);
    addBlock(physics, parts, 1140, FIELD.groundY - 18 - 144);
    settle(world, 0.6);
    const w = world.ensureWrecking();
    // Pull the ball far left and up, then let go: it swings down into the tower.
    world.dragWreckingTo(780, 160);
    world.releaseWrecking();
    // The ball reaches the tower at ~1.7s; a blast at its feet at that
    // moment shatters the tower as the ball arrives, so the frame shows
    // the ball mid-swing and the tower coming apart with debris flying.
    stepMany(world, 1.7);
    world.fireBlast(1110, FIELD.groundY - 90);
    stepMany(world, 0.35);
    world.state.message = 'Wrecking ball incoming!';
    world.state.messageTime = 99;
  } else if (name === 'explosion') {
    buildCollapseTower(world, 300);
    addBall(physics, parts, 300, 320);
    settle(world, 0.6);
    world.fireBlast(330, FIELD.groundY - 90);
    // Captured right as the blast goes off (0.08s): the flash is up,
    // debris is bursting out, and the tower is just starting to come apart.
    stepMany(world, 0.08);
    world.state.message = 'Boom!';
    world.state.messageTime = 99;
  } else {
    // Unknown shot: the title screen, so the name is visible in the file.
    return { screen: 'title' };
  }
  world.recount();
  return { screen: SCREEN_PLAY };
}
