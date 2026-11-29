// RUNTUH! — pointer + keyboard input: the build tools and the test buttons.
// The canvas owns the mouse; the toolbar buttons live in main.js.

import { CFG } from './config.js';
import { groundY } from './physics.js';
import { addBeam, addBlock, addWheel, addWreckingBall, addRope, addCart, nearPoint } from './parts.js';
import { sndPlace, unlockAudio } from './audio.js';

export const TOOLS = ['beam', 'block', 'wheel', 'ball', 'rope', 'cart', 'eraser'];

export const TOOL_LABELS = {
  beam: 'Balok',
  block: 'Kotak',
  wheel: 'Roda',
  ball: 'Bola',
  rope: 'Tali',
  cart: 'Gerobak',
  eraser: 'Hapus',
};

/**
 * Wire the canvas to the world.
 * `hooks` — { onChange() } called after any edit so the HUD refreshes.
 * Returns { tool, setTool(name), preview, destroy() }.
 */
export function createInput(canvas, world, hooks = {}) {
  const input = {
    tool: 'beam',
    preview: null,
    mouse: { x: 0, y: 0 },
  };
  let dragStart = null;
  let grabbed = null;
  let erasing = false;
  let lastMouse = { x: 0, y: 0 };

  function setTool(name) {
    if (!TOOLS.includes(name)) return;
    input.tool = name;
    dragStart = null;
    grabbed = null;
    erasing = false;
    input.preview = null;
    hooks.onChange?.();
  }
  input.setTool = setTool;

  function posOf(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * CFG.W,
      y: ((e.clientY - r.top) / r.height) * CFG.H,
    };
  }

  function eraseAt(x, y) {
    let removed = false;
    for (const part of [...world.parts]) {
      if (part.points.some((p) => Math.hypot(p.x - x, p.y - y) < 28)) {
        world.removePart(part);
        removed = true;
      }
    }
    if (removed) hooks.onChange?.();
  }

  function onDown(e) {
    unlockAudio();
    const p = posOf(e);
    input.mouse = p;
    lastMouse = p;
    canvas.setPointerCapture(e.pointerId);
    if (input.tool === 'eraser') {
      erasing = true;
      eraseAt(p.x, p.y);
      return;
    }
    // Grabbing a point beats every tool: drag structures around by hand.
    const near = nearPoint(world, p.x, p.y, 14);
    if (near && !near.pinned) {
      grabbed = near;
      return;
    }
    if (input.tool === 'block') {
      addBlock(world, p.x, p.y);
      sndPlace();
      hooks.onChange?.();
    } else if (input.tool === 'wheel') {
      addWheel(world, p.x, p.y);
      sndPlace();
      hooks.onChange?.();
    } else if (input.tool === 'ball') {
      addWreckingBall(world, p.x, p.y);
      sndPlace();
      hooks.onChange?.();
    } else if (input.tool === 'cart') {
      addCart(world, p.x - 21, groundY(p.x));
      sndPlace();
      hooks.onChange?.();
    } else if (input.tool === 'beam' || input.tool === 'rope') {
      dragStart = p;
    }
  }

  function onMove(e) {
    const p = posOf(e);
    const mvx = p.x - lastMouse.x;
    const mvy = p.y - lastMouse.y;
    lastMouse = p;
    input.mouse = p;
    if (erasing) {
      eraseAt(p.x, p.y);
      return;
    }
    if (grabbed) {
      // Follow the pointer, keeping its flick velocity so throws work.
      grabbed.x = p.x;
      grabbed.y = p.y;
      grabbed.px = p.x - mvx;
      grabbed.py = p.y - mvy;
      return;
    }
    if (dragStart) {
      input.preview = { x1: dragStart.x, y1: dragStart.y, x2: p.x, y2: p.y, kind: input.tool };
    }
  }

  function onUp(e) {
    const p = posOf(e);
    if (dragStart) {
      const d = Math.hypot(p.x - dragStart.x, p.y - dragStart.y);
      if (d > 12) {
        if (input.tool === 'beam') addBeam(world, dragStart.x, dragStart.y, p.x, p.y);
        else if (input.tool === 'rope') {
          addRope(world, dragStart.x, dragStart.y, p.x, p.y, Math.max(4, Math.min(14, Math.round(d / 28))));
        }
        sndPlace();
        hooks.onChange?.();
      }
      dragStart = null;
      input.preview = null;
    }
    grabbed = null;
    erasing = false;
  }

  function onKey(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    const idx = ['1', '2', '3', '4', '5', '6', '7'].indexOf(k);
    if (idx >= 0) {
      setTool(TOOLS[idx]);
      return;
    }
    if (k === 'q') {
      world.startQuake();
      hooks.onChange?.();
    } else if (k === 'e') {
      world.blast(input.mouse.x, input.mouse.y);
      hooks.onChange?.();
    } else if (k === 'w') {
      world.spawnWrecking();
      hooks.onChange?.();
    } else if (k === ' ') {
      e.preventDefault();
      hooks.onTogglePause?.();
    } else if (k === 'c') {
      world.clear();
      hooks.onChange?.();
    }
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKey);

  input.destroy = () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
    window.removeEventListener('keydown', onKey);
  };
  return input;
}
