// RUNTUH! — wiring: game loop, toolbar, HUD, and the scripted shot mode.
// The simulation lives in world.js; this file only drives it and paints it.

import { CFG } from './config.js';
import { createWorld } from './world.js';
import { drawWorld } from './render.js';
import { createInput, TOOLS, TOOL_LABELS } from './input.js';
import { buildShot } from './shots.js';
import { addTower, addBridge, addCart, addBlock, addBeam } from './parts.js';
import { groundY } from './physics.js';
import { sndBreak, sndGoal, sndBoom, sndQuake, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const world = createWorld(20261129);

/** A starter scene so the game is alive on first load. */
function starterScene() {
  addTower(world, 300, CFG.GROUND_Y, 4);
  addBridge(world);
  addCart(world, 420, groundY(420));
  addBlock(world, 900, CFG.GROUND_Y - 18);
  addBlock(world, 900, CFG.GROUND_Y - 54);
  addBeam(world, 860, CFG.GROUND_Y - 80, 940, CFG.GROUND_Y - 80);
}

// ---- HUD -----------------------------------------------------------------

const el = (id) => document.getElementById(id);
const scoreEl = el('score');
const timeEl = el('time');
const partsEl = el('parts');
const brokenEl = el('broken');
const goalBridge = el('goal-bridge');
const goalTower = el('goal-tower');
const goalBreaker = el('goal-breaker');
const toastEl = el('toast');
let toastTimer = null;

function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

function refreshHud() {
  scoreEl.textContent = String(Math.floor(world.score));
  timeEl.textContent = `${Math.floor(world.time)} dtk`;
  partsEl.textContent = String(world.parts.length);
  brokenEl.textContent = String(world.brokenCount);
  goalBridge.classList.toggle('done', world.goals.bridge);
  goalTower.classList.toggle('done', world.goals.tower);
  goalBreaker.classList.toggle('done', world.goals.breaker);
  document.querySelectorAll('[data-tool]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === input.tool);
  });
}

// ---- input ----------------------------------------------------------------

let paused = false;
const input = createInput(canvas, world, {
  onChange: refreshHud,
  onTogglePause: () => {
    paused = !paused;
    el('pause-btn').textContent = paused ? '▶ Lanjut' : '⏸ Jeda';
  },
});

// Toolbar: build tools.
document.querySelectorAll('[data-tool]').forEach((b) => {
  b.addEventListener('click', () => input.setTool(b.dataset.tool));
});

// Test buttons.
function doQuake() {
  world.startQuake();
  sndQuake();
}
function doBlast() {
  world.blast(input.mouse.x, input.mouse.y);
  sndBoom();
}
function doWrecking() {
  world.spawnWrecking();
}
el('quake-btn').addEventListener('click', doQuake);
el('blast-btn').addEventListener('click', doBlast);
el('wreck-btn').addEventListener('click', doWrecking);
el('clear-btn').addEventListener('click', () => {
  world.clear();
  starterScene();
  refreshHud();
});
el('pause-btn').addEventListener('click', () => {
  paused = !paused;
  el('pause-btn').textContent = paused ? '▶ Lanjut' : '⏸ Jeda';
});
el('mute-btn').addEventListener('click', () => {
  setMuted(!isMuted());
  el('mute-btn').textContent = isMuted() ? '🔇 Suara mati' : '🔊 Suara';
});

// ---- game loop -------------------------------------------------------------

let lastBroken = 0;
let lastGoals = { bridge: false, tower: false, breaker: false };
let last = performance.now();
let acc = 0;
const STEP = 1000 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  if (!paused) {
    acc += now - last;
    last = now;
    let n = 0;
    while (acc >= STEP && n < 3) {
      world.step();
      acc -= STEP;
      n++;
    }
    if (n === 3) acc = 0;
    // Sounds on what just happened.
    if (world.brokenCount > lastBroken) sndBreak();
    lastBroken = world.brokenCount;
    for (const g of ['bridge', 'tower', 'breaker']) {
      if (world.goals[g] && !lastGoals[g]) {
        sndGoal();
        showToast(
          g === 'bridge'
            ? '🎉 Gerobak sampai seberang! +100'
            : g === 'tower'
              ? '🎉 Menara bertahan saat gempa! +50'
              : '🎉 10 sambungan putus! +25',
        );
      }
      lastGoals[g] = world.goals[g];
    }
  } else {
    last = now;
  }
  drawWorld(ctx, world, input.preview);
  refreshHud();
}

// ---- shot mode (for screenshots) -------------------------------------------
// ?shot=collapse|bridge|wrecking|explosion builds the scene, runs it a fixed
// number of steps, freezes it, and flags window.__shotReady.

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
window.__runtuh = { world, input };

if (shotName) {
  // Full-bleed canvas for the screenshot: hide the page chrome so the
  // 1280x720 world fills the frame (otherwise the ground and the game
  // sit below the fold and the shot is only sky).
  document.body.classList.add('shot');
  const spec = buildShot(world, shotName);
  let i = 0;
  const fireAt = (step) => {
    for (const a of spec.at ?? []) if (a.step === step) a.do(world);
  };
  if (spec.until) {
    let guard = spec.maxSteps ?? 1500;
    while (!spec.until(world) && guard-- > 0) {
      fireAt(i);
      world.step();
      i++;
    }
  } else {
    for (let k = 0; k < (spec.steps ?? 60); k++) {
      fireAt(i);
      world.step();
      i++;
    }
  }
  paused = true;
  lastBroken = world.brokenCount;
  lastGoals = { ...world.goals };
  drawWorld(ctx, world, null);
  refreshHud();
  window.__shotReady = true;
} else {
  starterScene();
}

requestAnimationFrame(frame);
