// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred, the
// margin filled with the backdrop colour. Warm flat hand-drawn style:
// wooden beams, cracked stone blocks, grass ground, blue sky. Text that
// holds a number is rebuilt only when the number changes, so a frame
// allocates little.
import {
  BEAM, FIELD, GAP, GOALS, PALETTE, TARGET, TOOLS,
} from './config.js';
import { toolbarButtons } from './input.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const partsLabel = cachedLabel('Parts ');
  const standingLabel = cachedLabel('Standing ');
  const towerLabel = cachedLabel('Tower ');
  const buttons = toolbarButtons();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function drawSky(state) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Sun.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(1120, 90, 42, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,217,77,0.35)';
    context.beginPath();
    context.arc(1120, 90, 58, 0, Math.PI * 2);
    context.fill();
    // Clouds drift slowly with the elapsed time.
    const t = state.elapsed * 6;
    context.fillStyle = PALETTE.cloud;
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 340 + t) % (FIELD.width + 240)) - 120;
      const cy = 70 + i * 46;
      context.beginPath();
      context.ellipse(cx, cy, 52, 18, 0, 0, Math.PI * 2);
      context.ellipse(cx + 34, cy + 6, 38, 14, 0, 0, Math.PI * 2);
      context.ellipse(cx - 36, cy + 8, 34, 13, 0, 0, Math.PI * 2);
      context.fill();
    }
    // Rolling hills behind the ground.
    context.fillStyle = PALETTE.hillFar;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(320, 480, 640, FIELD.groundY);
    context.quadraticCurveTo(960, 500, 1280, FIELD.groundY);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.hillNear;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(220, 540, 520, FIELD.groundY);
    context.quadraticCurveTo(900, 530, 1280, FIELD.groundY);
    context.closePath();
    context.fill();
  }

  function drawGround() {
    // Dirt body.
    context.fillStyle = PALETTE.dirt;
    context.fillRect(0, FIELD.groundY, GAP.x0, FIELD.toolbarY - FIELD.groundY);
    context.fillRect(GAP.x1, FIELD.groundY, FIELD.width - GAP.x1, FIELD.toolbarY - FIELD.groundY);
    // Grass tops.
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, FIELD.groundY, GAP.x0, 14);
    context.fillRect(GAP.x1, FIELD.groundY, FIELD.width - GAP.x1, 14);
    context.fillStyle = PALETTE.grassDark;
    context.fillRect(0, FIELD.groundY + 14, GAP.x0, 4);
    context.fillRect(GAP.x1, FIELD.groundY + 14, FIELD.width - GAP.x1, 4);
    // Pit walls and floor.
    context.fillStyle = PALETTE.pit;
    context.fillRect(GAP.x0, FIELD.groundY, GAP.x1 - GAP.x0, FIELD.toolbarY - FIELD.groundY);
    context.fillStyle = PALETTE.dirtDark;
    context.fillRect(GAP.x0, FIELD.groundY, 6, FIELD.toolbarY - FIELD.groundY);
    context.fillRect(GAP.x1 - 6, FIELD.groundY, 6, FIELD.toolbarY - FIELD.groundY);
    // Target zone: a dashed chalk box on the right platform.
    context.strokeStyle = PALETTE.target;
    context.lineWidth = 3;
    context.setLineDash([10, 8]);
    context.strokeRect(TARGET.x0, FIELD.groundY - 64, TARGET.x1 - TARGET.x0, 64);
    context.setLineDash([]);
    text(TARGET.label, (TARGET.x0 + TARGET.x1) / 2, FIELD.groundY - 72, 20, PALETTE.target, 'center', 'bold');
    // Gap label.
    text('THE GAP — build a bridge!', (GAP.x0 + GAP.x1) / 2, FIELD.groundY - 72, 18, PALETTE.hudText, 'center', 'bold');
  }

  function drawBeam(world, part) {
    const { physics } = world;
    const a = physics.points[part.points[0]];
    const b = physics.points[part.points[1]];
    if (!a || !b || a.dead || b.dead) return;
    const con = physics.constraints[part.constraint];
    // A broken beam's two points can fly apart; drawing a line between
    // them would stretch a 116px beam into a 500px diagonal slash across
    // the scene (the wrecking shot showed exactly that). Skip a beam
    // stretched far past its rest length — but a broken beam whose
    // points stayed together (lumber lying on the ground after a blast)
    // is still drawn, so the explosion shot keeps its fallen beams.
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    if (part.rest && len > part.rest * 1.6) return;
    const strain = con ? Math.abs(con.strain) : 0;
    const nx = -dy / len;
    const ny = dx / len;
    const stressed = strain > BEAM.warnStrain;
    const flashing = stressed && Math.floor(world.state.elapsed * 8) % 2 === 0;
    context.strokeStyle = flashing ? '#e0533d' : PALETTE.woodDark;
    context.lineWidth = BEAM.thickness + 2;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.stroke();
    context.strokeStyle = PALETTE.wood;
    context.lineWidth = BEAM.thickness;
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.stroke();
    // Grain line along the beam.
    context.strokeStyle = PALETTE.woodLight;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(a.x + nx * 2, a.y + ny * 2);
    context.lineTo(b.x + nx * 2, b.y + ny * 2);
    context.stroke();
    // Joint bolts.
    context.fillStyle = PALETTE.woodDark;
    context.beginPath();
    context.arc(a.x, a.y, 4, 0, Math.PI * 2);
    context.arc(b.x, b.y, 4, 0, Math.PI * 2);
    context.fill();
  }

  function drawBlock(world, part) {
    const { physics } = world;
    const pts = part.points.map((i) => physics.points[i]).filter((p) => p && !p.dead);
    if (pts.length < 3) return;
    // A block whose corners have flown apart (its constraints snapped) is
    // rubble, not a solid slab: drawing the quadrilateral through distant
    // corners paints a giant grey sheet across the screen. Draw each corner
    // as its own small chunk instead.
    let maxEdge = 0;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      maxEdge = Math.max(maxEdge, Math.hypot(b.x - a.x, b.y - a.y));
    }
    if (maxEdge > 90) {
      context.fillStyle = PALETTE.stone;
      context.strokeStyle = PALETTE.stoneDark;
      context.lineWidth = 2;
      for (const p of pts) {
        context.beginPath();
        context.rect(p.x - 7, p.y - 7, 14, 14);
        context.fill();
        context.stroke();
      }
      return;
    }
    context.beginPath();
    context.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) context.lineTo(pts[i].x, pts[i].y);
    context.closePath();
    context.fillStyle = PALETTE.stone;
    context.fill();
    context.strokeStyle = PALETTE.stoneDark;
    context.lineWidth = 2;
    context.stroke();
    // Crack lines across the face.
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    context.strokeStyle = PALETTE.stoneDark;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(cx - 12, cy - 6);
    context.lineTo(cx - 2, cy + 2);
    context.lineTo(cx + 8, cy - 4);
    context.moveTo(cx + 4, cy + 8);
    context.lineTo(cx + 12, cy + 12);
    context.stroke();
    context.fillStyle = PALETTE.stoneLight;
    context.fillRect(cx - 14, cy - 12, 10, 4);
  }

  function drawDisc(world, part) {
    const { physics } = world;
    const c = physics.points[part.centre];
    const rim = physics.points[part.points[1]];
    if (!c || c.dead || !rim) return;
    const angle = Math.atan2(rim.y - c.y, rim.x - c.x);
    context.fillStyle = part.kind === 'ball' ? PALETTE.ball : PALETTE.wheel;
    context.beginPath();
    context.arc(c.x, c.y, part.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = part.kind === 'ball' ? '#a83426' : PALETTE.wheelHub;
    context.lineWidth = 3;
    context.stroke();
    // Spokes, so the roll reads.
    context.strokeStyle = part.kind === 'ball' ? 'rgba(255,255,255,0.65)' : PALETTE.wheelHub;
    context.lineWidth = 3;
    context.beginPath();
    for (let i = 0; i < 4; i += 1) {
      const a = angle + (i * Math.PI) / 2;
      context.moveTo(c.x, c.y);
      context.lineTo(c.x + Math.cos(a) * (part.radius - 3), c.y + Math.sin(a) * (part.radius - 3));
    }
    context.stroke();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(c.x, c.y, 4, 0, Math.PI * 2);
    context.fill();
  }

  function drawRope(world, part) {
    const { physics } = world;
    context.strokeStyle = PALETTE.rope;
    context.lineWidth = 3;
    context.lineCap = 'round';
    context.beginPath();
    let started = false;
    for (const i of part.points) {
      const p = physics.points[i];
      if (!p || p.dead) continue;
      if (!started) {
        context.moveTo(p.x, p.y);
        started = true;
      } else context.lineTo(p.x, p.y);
    }
    context.stroke();
  }

  function drawCart(world, part) {
    const { physics } = world;
    const left = physics.points[part.body.left];
    const right = physics.points[part.body.right];
    if (!left || !right || left.dead || right.dead) return;
    const mx = (left.x + right.x) / 2;
    const my = (left.y + right.y) / 2;
    const angle = Math.atan2(right.y - left.y, right.x - left.x);
    context.save();
    context.translate(mx, my);
    context.rotate(angle);
    context.fillStyle = PALETTE.cart;
    context.fillRect(-32, -26, 64, 26);
    context.fillStyle = PALETTE.cartDark;
    context.fillRect(-32, -6, 64, 6);
    context.fillStyle = '#7ec8f7';
    context.fillRect(-20, -26, 22, 14);
    context.restore();
    for (const w of part.wheels) drawDisc(world, w);
  }

  function drawWrecking(world, part) {
    const { physics } = world;
    // Chain: a straight cable from the crane pivot to the ball. (Drawing
    // it through every link would zigzag across the screen once a blast
    // has scattered the links.)
    const pivot = physics.points[part.pivot];
    const ball = physics.points[part.ballCentre];
    if (pivot && ball) {
      context.strokeStyle = '#4a4f57';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(pivot.x, pivot.y);
      context.lineTo(ball.x, ball.y);
      context.stroke();
    }
    // Crane pivot.
    if (pivot) {
      context.fillStyle = '#4a4f57';
      context.fillRect(pivot.x - 26, pivot.y - 12, 52, 12);
      context.fillStyle = PALETTE.target;
      context.fillRect(pivot.x - 26, pivot.y - 12, 52, 4);
    }
    if (part.ballPart) drawDisc(world, part.ballPart);
  }

  function drawParts(world) {
    for (const part of world.parts.list) {
      if (!part.alive) continue;
      if (part.kind === 'beam') drawBeam(world, part);
      else if (part.kind === 'block') drawBlock(world, part);
      else if (part.kind === 'wheel' || part.kind === 'ball') drawDisc(world, part);
      else if (part.kind === 'rope') drawRope(world, part);
      else if (part.kind === 'cart') drawCart(world, part);
      else if (part.kind === 'wrecking') drawWrecking(world, part);
    }
  }

  function drawParticles(world) {
    for (const p of world.particles) {
      const alpha = 1 - p.age / p.life;
      context.globalAlpha = Math.max(0, alpha);
      context.fillStyle = p.colour;
      context.beginPath();
      context.arc(p.x, p.y, p.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawDragPreview(input) {
    const drag = input && input.drag ? input.drag() : null;
    if (!drag || !drag.moved) return;
    const tool = input.tool();
    if (tool === 'beam' || tool === 'rope') {
      context.strokeStyle = 'rgba(34,48,60,0.7)';
      context.lineWidth = tool === 'beam' ? BEAM.thickness : 3;
      context.setLineDash([8, 6]);
      context.beginPath();
      context.moveTo(drag.start.x, drag.start.y);
      context.lineTo(drag.current.x, drag.current.y);
      context.stroke();
      context.setLineDash([]);
    }
  }

  function drawToolbar(selectedTool) {
    context.fillStyle = PALETTE.toolbarBg;
    context.fillRect(0, FIELD.toolbarY, FIELD.width, FIELD.height - FIELD.toolbarY);
    for (const b of buttons) {
      const hot = b.id === selectedTool;
      context.fillStyle = hot ? PALETTE.toolbarButtonHot : PALETTE.toolbarButton;
      context.beginPath();
      context.roundRect(b.x, b.y, b.w, b.h, 8);
      context.fill();
      text(b.label, b.x + b.w / 2, b.y + 30, 20, hot ? '#22303c' : PALETTE.toolbarText, 'center', 'bold');
      text(`[${b.key}]`, b.x + b.w / 2, b.y + 52, 14, hot ? '#22303c' : '#aab2bd', 'center');
    }
  }

  function drawHud(world, screen) {
    const s = world.state;
    context.fillStyle = PALETTE.hudPanel;
    context.beginPath();
    context.roundRect(12, 12, 400, 108, 10);
    context.fill();
    context.textBaseline = 'alphabetic';
    text(scoreLabel(s.score), 26, 44, 26, PALETTE.hudText, 'left', 'bold');
    text(partsLabel(s.partCount), 26, 74, 18, PALETTE.hudText, 'left');
    text(standingLabel(`${s.standing} standing · ${s.fallen} fell`), 26, 98, 18, PALETTE.hudText, 'left');
    text(towerLabel(`${Math.round(s.towerHeight)} px tall`), 26, 118, 18, PALETTE.hudText, 'left');
    // Goals checklist, top right.
    const goals = [
      [`Tower ${GOALS.towerBlocks} blocks high, survive a quake`, s.goals.tower],
      ['Drive the cart across the gap', s.goals.bridge],
      [`Knock ${GOALS.demolitionParts} parts into the target`, s.goals.demolition],
    ];
    context.fillStyle = PALETTE.hudPanel;
    context.beginPath();
    context.roundRect(FIELD.width - 372, 12, 360, 108, 10);
    context.fill();
    text('GOALS', FIELD.width - 356, 40, 18, PALETTE.hudText, 'left', 'bold');
    for (let i = 0; i < goals.length; i += 1) {
      const [label, done] = goals[i];
      context.fillStyle = done ? '#3d8a3d' : PALETTE.hudText;
      context.font = `18px ${FONT}`;
      context.textAlign = 'left';
      context.fillText(`${done ? '✓' : '○'} ${label}`, FIELD.width - 356, 66 + i * 24);
    }
    // Message line under the HUD.
    if (s.messageTime > 0 && s.message) {
      context.fillStyle = PALETTE.hudPanel;
      const w = Math.min(900, 24 + s.message.length * 9);
      context.beginPath();
      context.roundRect((FIELD.width - w) / 2, 126, w, 34, 8);
      context.fill();
      text(s.message, FIELD.width / 2, 150, 18, PALETTE.hudText, 'center');
    }
    // Test result banner.
    if (s.testResult) {
      const r = s.testResult;
      const line = `Test over: ${r.fell} fell · ${r.standing} standing · ${r.inTarget} in target · +${r.points} pts`;
      context.fillStyle = 'rgba(34,48,60,0.88)';
      context.beginPath();
      context.roundRect((FIELD.width - 560) / 2, 168, 560, 36, 8);
      context.fill();
      text(line, FIELD.width / 2, 192, 18, '#ffffff', 'center', 'bold');
    }
    // Help line above the toolbar.
    text('1-0 tools · Space pause · R reset · C clear · G gravity · drag the wrecking ball, then let go', FIELD.width / 2, FIELD.toolbarY - 10, 16, PALETTE.hudText, 'center');
    if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(20,30,44,0.45)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      text('PAUSED — Space to resume', FIELD.width / 2, FIELD.height / 2, 40, '#ffffff', 'center', 'bold');
    }
  }

  function drawTitle(world) {
    context.fillStyle = PALETTE.titleBg;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('RUNTUH!', FIELD.width / 2, 250, 84, PALETTE.titleAccent, 'center', 'bold');
    text('Build & Collapse — a physics sandbox', FIELD.width / 2, 300, 28, PALETTE.titleText, 'center');
    text('Build towers and bridges from beams, blocks, wheels and rope.', FIELD.width / 2, 360, 22, PALETTE.titleText, 'center');
    text('Then test them: swing the wrecking ball, shake the ground, or blow it up.', FIELD.width / 2, 392, 22, PALETTE.titleText, 'center');
    text('Click to start', FIELD.width / 2, 470, 30, PALETTE.titleAccent, 'center', 'bold');
    text('Mouse builds · keys 1-0 pick tools · Space pauses · R resets', FIELD.width / 2, 520, 18, '#cdd6df', 'center');
  }

  // Paint one frame. `input` may be null (scripted scenes draw without it).
  function draw(world, screen, input) {
    const s = world.state;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#22303c';
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Screen shake: deterministic, driven by the elapsed time.
    const shake = s.shake;
    const sx = shake > 0 ? Math.sin(s.elapsed * 47) * shake : 0;
    const sy = shake > 0 ? Math.cos(s.elapsed * 39) * shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + sx * view.scale, view.y + sy * view.scale);
    drawSky(s);
    drawGround();
    drawParts(world);
    drawParticles(world);
    if (input) drawDragPreview(input);
    if (s.flash > 0) {
      context.fillStyle = `rgba(255,240,180,${(s.flash * 0.55).toFixed(3)})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    drawToolbar(input ? input.tool() : 'beam');
    drawHud(world, screen);
    if (screen === SCREEN_TITLE) drawTitle(world);
  }

  resize();
  if (typeof window !== 'undefined') window.addEventListener('resize', resize);
  return { draw, resize };
}
