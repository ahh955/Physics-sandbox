// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between two screens: title
// and play (plus paused). The mouse builds with the selected tool; the
// wrecking ball is dragged and let go; quake and blast fire on click.
//
// ?seed=N fixes the scene's randomness. ?shot=collapse|bridge|wrecking|
// explosion (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { FIELD, STEP } from './config.js';
import { createWorld } from './world.js';
import {
  ACTION_CLEAR, ACTION_CONFIRM, ACTION_GRAVITY, ACTION_PAUSE, ACTION_RESET, createInput,
} from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { addBall, addBeam, addBlock, addCart, addDisc, addRope } from './parts.js';
import { removePartFromWorld } from './parts.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let lastTool = input.tool();
  let wreckingDrag = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    screen = SCREEN_PLAY;
    announce('Playing. Build with the mouse, test with the wrecking ball, quake or blast.');
  }

  /** What a click or drag does with the current tool. */
  function useToolAt(x, y, drag) {
    const tool = input.tool();
    const { physics, parts } = world;
    if (tool === 'beam' && drag) {
      const part = addBeam(physics, parts, drag.start.x, drag.start.y, drag.current.x, drag.current.y);
      if (part) audio.tick();
    } else if (tool === 'block') {
      addBlock(physics, parts, x, y);
      audio.tick();
    } else if (tool === 'wheel') {
      addDisc(physics, parts, 'wheel', x, y);
      audio.tick();
    } else if (tool === 'ball') {
      addBall(physics, parts, x, y);
      audio.tick();
    } else if (tool === 'rope' && drag) {
      const part = addRope(physics, parts, drag.start.x, drag.start.y, drag.current.x, drag.current.y);
      if (part) audio.tick();
    } else if (tool === 'cart') {
      addCart(physics, parts, x, y);
      audio.tick();
    } else if (tool === 'eraser') {
      const hit = pickPart(x, y);
      if (hit) {
        removePartFromWorld(physics, parts, hit);
        audio.tick();
      }
    } else if (tool === 'quake') {
      world.fireQuake();
      audio.boom();
    } else if (tool === 'blast') {
      world.fireBlast(x, y);
      audio.boom();
    }
    world.recount();
  }

  /** The nearest live part whose centre is close to (x, y). */
  function pickPart(x, y) {
    let best = null;
    let bestD = 40 * 40;
    for (const part of world.parts.list) {
      if (!part.alive) continue;
      const c = world.partCentre(part);
      if (!c) continue;
      const d2 = (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y);
      if (d2 < bestD) {
        bestD = d2;
        best = part;
      }
    }
    return best;
  }

  function handlePointer() {
    const mouse = input.mouse();
    const tool = input.tool();
    if (tool !== lastTool) {
      lastTool = tool;
      audio.tick();
    }
    if (tool === 'wrecking') {
      if (mouse.down && !wreckingDrag) {
        wreckingDrag = true;
        world.ensureWrecking();
      }
      if (wreckingDrag) {
        if (mouse.down) world.dragWreckingTo(mouse.x, mouse.y);
        else {
          wreckingDrag = false;
          world.releaseWrecking();
        }
      }
      return;
    }
    // A finished drag (mouse released) applies drag tools; a plain click
    // applies click tools. takeDrag consumes the drag once.
    const drag = input.takeDrag();
    if (drag && drag.moved && (tool === 'beam' || tool === 'rope')) {
      useToolAt(drag.current.x, drag.current.y, drag);
    } else if (drag && !drag.moved && tool !== 'beam' && tool !== 'rope') {
      useToolAt(drag.start.x, drag.start.y, null);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      world.state.paused = true;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      world.state.paused = false;
      announce('Playing.');
    }
    if (actions & ACTION_RESET) {
      world.reset();
      announce('Scene reset.');
    }
    if (actions & ACTION_CLEAR) world.clearParts();
    if (actions & ACTION_GRAVITY) {
      world.setGravityOn(!world.state.gravityOn);
      announce(world.state.gravityOn ? 'Gravity on.' : 'Gravity off — everything floats.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      handlePointer();
      while (accumulator >= STEP) {
        const before = world.state.lastBreaks;
        world.step(STEP);
        if (world.state.lastBreaks > before) audio.crack();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, input);
  }

  canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    if (screen === SCREEN_TITLE) startGame();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      world.state.paused = true;
      announce('Paused.');
    }
  });

  announce('RUNTUH! Build and collapse. Click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
