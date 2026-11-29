// Keyboard and pointer input. The toolbar lives on the canvas (bottom
// strip); clicks there pick a tool, clicks above it act on the world. One-shot
// key presses (pause, reset, clear, gravity) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost.
import { FIELD, TOOLS } from './config.js';

export const ACTION_PAUSE = 1;
export const ACTION_RESET = 2;
export const ACTION_CLEAR = 4;
export const ACTION_GRAVITY = 8;
export const ACTION_CONFIRM = 16;

/** Toolbar button rectangles, in logical coordinates. Shared with render.js. */
export function toolbarButtons() {
  const buttons = [];
  const count = TOOLS.length;
  const gap = 8;
  const totalGap = gap * (count + 1);
  const w = (FIELD.width - totalGap) / count;
  const h = 64;
  const y = FIELD.toolbarY + 10;
  for (let i = 0; i < count; i += 1) {
    buttons.push({
      id: TOOLS[i].id,
      label: TOOLS[i].label,
      key: TOOLS[i].key,
      x: gap + i * (w + gap),
      y,
      w,
      h,
    });
  }
  return buttons;
}

export function createInput(canvas) {
  let actions = 0;
  let tool = 'beam';
  let mouseX = FIELD.width / 2;
  let mouseY = FIELD.height / 2;
  let mouseDown = false;
  let dragStart = null;
  let dragCurrent = null;
  let dragMoved = false;
  /** The drag that just ended (set on pointerup), waiting to be taken. */
  let releasedDrag = null;
  const buttons = toolbarButtons();

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }

  function buttonAt(x, y) {
    for (const b of buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
  }

  function selectTool(id) {
    tool = id;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === ' ') {
      actions |= ACTION_PAUSE;
      event.preventDefault();
    } else if (key === 'r') actions |= ACTION_RESET;
    else if (key === 'c') actions |= ACTION_CLEAR;
    else if (key === 'g') actions |= ACTION_GRAVITY;
    else if (key === 'enter') actions |= ACTION_CONFIRM;
    else {
      const found = TOOLS.find((t) => t.key === event.key);
      if (found) selectTool(found.id);
    }
  });
  window.addEventListener('blur', () => {
    mouseDown = false;
    dragStart = null;
    dragCurrent = null;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event);
    mouseX = p.x;
    mouseY = p.y;
    const b = buttonAt(p.x, p.y);
    if (b) {
      selectTool(b.id);
      return;
    }
    mouseDown = true;
    dragMoved = false;
    dragStart = { x: p.x, y: p.y };
    dragCurrent = { x: p.x, y: p.y };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    mouseX = p.x;
    mouseY = p.y;
    if (mouseDown && dragStart) {
      dragCurrent = { x: p.x, y: p.y };
      if (Math.hypot(p.x - dragStart.x, p.y - dragStart.y) > 6) dragMoved = true;
    }
  });
  canvas.addEventListener('pointerup', (event) => {
    const p = toLogical(event);
    mouseX = p.x;
    mouseY = p.y;
    mouseDown = false;
    if (dragStart) {
      releasedDrag = { start: dragStart, current: dragCurrent || dragStart, moved: dragMoved };
    }
    dragStart = null;
    dragCurrent = null;
    dragMoved = false;
  });

  return {
    tool: () => tool,
    selectTool,
    mouse: () => ({ x: mouseX, y: mouseY, down: mouseDown }),
    /** The drag in progress (start + current), or null. */
    drag: () => (dragStart ? { start: dragStart, current: dragCurrent, moved: dragMoved } : null),
    /** Consume the drag that just ended: returns it once, then clears it. */
    takeDrag() {
      const d = releasedDrag;
      releasedDrag = null;
      return d;
    },
    buttons,
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
