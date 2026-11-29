// RUNTUH! — canvas renderer. Draws the world from points, links and parts.
// Nothing here simulates; it only paints what the world holds.

import { CFG } from './config.js';

const CLOUDS = [
  { x: 150, y: 90, s: 1.0 },
  { x: 480, y: 60, s: 0.7 },
  { x: 830, y: 110, s: 0.9 },
  { x: 1120, y: 70, s: 0.6 },
];

function wood(ctx, x1, y1, x2, y2, w, color, inner) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  if (inner) {
    ctx.strokeStyle = inner;
    ctx.lineWidth = Math.max(1, w - 4);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
}

function disc(ctx, x, y, r, fill, stroke) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawGround(ctx) {
  // Dirt bodies.
  ctx.fillStyle = '#8a6b46';
  ctx.fillRect(0, CFG.GROUND_Y, CFG.PIT_X0, CFG.H - CFG.GROUND_Y);
  ctx.fillRect(CFG.PIT_X1, CFG.GROUND_Y, CFG.W - CFG.PIT_X1, CFG.H - CFG.GROUND_Y);
  ctx.fillStyle = '#6e5439';
  ctx.fillRect(CFG.PIT_X0, CFG.GROUND_Y, CFG.PIT_X1 - CFG.PIT_X0, CFG.H - CFG.GROUND_Y);
  // Pit floor.
  ctx.fillStyle = '#5d4630';
  ctx.fillRect(CFG.PIT_X0, CFG.PIT_FLOOR_Y, CFG.PIT_X1 - CFG.PIT_X0, CFG.H - CFG.PIT_FLOOR_Y);
  // Grass strips.
  ctx.fillStyle = '#6faf4f';
  ctx.fillRect(0, CFG.GROUND_Y, CFG.PIT_X0, 10);
  ctx.fillRect(CFG.PIT_X1, CFG.GROUND_Y, CFG.W - CFG.PIT_X1, 10);
  ctx.fillStyle = '#5d9c42';
  ctx.fillRect(0, CFG.GROUND_Y + 10, CFG.PIT_X0, 4);
  ctx.fillRect(CFG.PIT_X1, CFG.GROUND_Y + 10, CFG.W - CFG.PIT_X1, 4);
  // Pit edge warnings.
  ctx.fillStyle = '#e8a33d';
  ctx.fillRect(CFG.PIT_X0 - 4, CFG.GROUND_Y - 4, 8, 4);
  ctx.fillRect(CFG.PIT_X1 - 4, CFG.GROUND_Y - 4, 8, 4);
}

function drawWheel(ctx, p) {
  disc(ctx, p.x, p.y, p.r, '#33363b', '#191b1e');
  disc(ctx, p.x, p.y, p.r - 5, '#4a4e55', null);
  // Spokes that spin with the wheel.
  ctx.strokeStyle = '#c9ced6';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a = p.angle + (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a) * (p.r - 3), p.y + Math.sin(a) * (p.r - 3));
    ctx.stroke();
  }
  disc(ctx, p.x, p.y, 3, '#e8e8e8', null);
}

/** Paint one frame. `preview` is an optional ghost line {x1,y1,x2,y2,kind}. */
export function drawWorld(ctx, world, preview = null) {
  const W = CFG.W, H = CFG.H;
  ctx.save();
  if (world.shake > 0.3) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }

  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#8ec8ee');
  sky.addColorStop(0.7, '#cfe9f7');
  sky.addColorStop(1, '#eef7ee');
  ctx.fillStyle = sky;
  ctx.fillRect(-20, -20, W + 40, H + 40);
  // Sun.
  disc(ctx, 1150, 80, 34, '#ffe9a3', null);
  disc(ctx, 1150, 80, 26, '#ffdf6b', null);
  // Clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const c of CLOUDS) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 46 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 26 * c.s, c.y + 6 * c.s, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawGround(ctx);

  // Links: wood for beams, thin lines for rope and chain.
  for (const l of world.links) {
    if (l.broken) continue;
    if (l.kind === 'beam') wood(ctx, l.a.x, l.a.y, l.b.x, l.b.y, 7, '#a9713d', '#c98f56');
    else if (l.kind === 'deck') wood(ctx, l.a.x, l.a.y, l.b.x, l.b.y, 8, '#8a5a2e', '#b07a45');
    else if (l.kind === 'pier') wood(ctx, l.a.x, l.a.y, l.b.x, l.b.y, 5, '#7a6a55', null);
    else if (l.kind === 'rope') {
      ctx.strokeStyle = '#e8e8e8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(l.a.x, l.a.y);
      ctx.lineTo(l.b.x, l.b.y);
      ctx.stroke();
    } else if (l.kind === 'chain') {
      ctx.strokeStyle = '#4a4e55';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(l.a.x, l.a.y);
      ctx.lineTo(l.b.x, l.b.y);
      ctx.stroke();
    }
  }

  // Blocks as filled quads — but only while the block is intact. Once a
  // blast or a ball snaps an edge, the corners are debris: drawing the
  // quad through far-apart corners makes a giant distorted triangle.
  // Broken blocks render as small squares, one per corner.
  for (const part of world.parts) {
    if (part.kind !== 'block') continue;
    const edges = part.links.slice(0, 4);
    const intact = edges.every((l) => !l.broken);
    if (intact) {
      const [a, b, c, d] = part.points;
      ctx.fillStyle = part.color;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = part.color;
      for (const p of part.points) {
        ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
      }
    }
  }

  // Towers (rigid lattices) as a stack of filled cells, one per grid row
  // pair: the lattice points arrive two per row, bottom row first. A cell
  // whose boundary links snapped is not drawn as a quad (it would stretch
  // into a giant triangle); the break shows as a hole in the tower.
  for (const part of world.parts) {
    if (part.kind !== 'tower') continue;
    const pts = part.points;
    const rows = pts.length / 2;
    const links = part.links;
    const cellIntact = (r) => {
      // Links: rows+1 horizontals first, then 4 per row (2 verticals,
      // 2 diagonals). A cell's boundary is its two horizontals and its
      // two verticals.
      const top = links[r], bottom = links[r + 1];
      const left = links[rows + 1 + r * 4], right = links[rows + 1 + r * 4 + 1];
      return top && bottom && left && right &&
        !top.broken && !bottom.broken && !left.broken && !right.broken;
    };
    ctx.fillStyle = part.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 2;
    for (let r = 0; r < rows - 1; r++) {
      if (!cellIntact(r)) continue;
      const a = pts[r * 2], b = pts[r * 2 + 1];
      const c = pts[(r + 1) * 2 + 1], d = pts[(r + 1) * 2];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Cart bodies as quads (wheels drawn separately below).
  for (const part of world.parts) {
    if (part.kind !== 'cart') continue;
    const [w1, w2, c1, c2] = part.points;
    ctx.fillStyle = '#d94f3d';
    ctx.beginPath();
    ctx.moveTo(w1.x, w1.y - 6);
    ctx.lineTo(w2.x, w2.y - 6);
    ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(c1.x, c1.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8f2f24';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Anchors (pins and chain tops).
  for (const p of world.points) {
    if (p.kind === 'anchor' || p.kind === 'deck' || p.kind === 'foot') {
      ctx.fillStyle = '#3a3f46';
      ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
    }
  }

  // Wheels and wrecking balls.
  for (const p of world.points) {
    if (p.kind === 'wheel') drawWheel(ctx, p);
    else if (p.kind === 'ball') {
      disc(ctx, p.x, p.y, p.r, '#3a3f46', '#191b1e');
      disc(ctx, p.x - 8, p.y - 9, 7, 'rgba(255,255,255,0.25)', null);
    }
  }

  // Debris particles.
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  // Blast flashes.
  for (const f of world.flashes) {
    const a = Math.max(0, f.life / f.max);
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
    g.addColorStop(0, `rgba(255,210,90,${0.85 * a})`);
    g.addColorStop(0.5, `rgba(255,120,50,${0.5 * a})`);
    g.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ghost preview while dragging a beam or rope.
  if (preview) {
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = preview.kind === 'rope' ? '#ffffff' : '#ffd23d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(preview.x1, preview.y1);
    ctx.lineTo(preview.x2, preview.y2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}
