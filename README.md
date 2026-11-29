# RUNTUH! — Build & Collapse

A 2D physics sandbox. Build towers and bridges from beams, blocks, wheels,
balls, rope and a cart — then test them until they collapse: swing the
wrecking ball, shake the ground with an earthquake, or blow it up.

## How to play

- **Build**: pick a tool from the toolbar (or keys 1–0) and use the mouse.
  Drag to draw a beam or a rope, click to place a block, wheel, ball or cart,
  click a part with the Eraser to remove it. Beams snap onto nearby joints.
- **Test**: pick Wrecking, drag the heavy ball back and let go; pick Quake
  and click to shake the ground for 3 seconds; pick Blast and click where
  the explosion should go off.
- **Goals**: build a tower 6 blocks high that survives a quake, drive the
  cart across the gap on a bridge you built, or knock 10 parts into the
  target zone in one test. The score counts what fell, what survived, and
  what landed in the target.

## Controls

- Mouse: place / drag parts, fire tests, drag the wrecking ball.
- Keys 1–0: pick a toolbar tool.
- Space: pause / resume. R: reset the scene. C: clear all parts.
  G: toggle gravity on/off (zero-g float).

## Tech

Plain JavaScript, no library: a custom verlet physics engine (points,
distance constraints that snap under stress, circle bodies, gravity,
collision with the ground, the pit and each other). All art is drawn on
canvas; all sound is generated with WebAudio. No network request, no
external files.

Serve locally with `node serve.ts` and open http://localhost:8080.
