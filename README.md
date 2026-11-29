# RUNTUH! — Bangun & Runtuhkan

A 2D physics sandbox in plain JavaScript (no library, no network). Build
structures from beams, blocks, wheels, ropes and carts on two platforms
divided by a pit, then test them with a wrecking ball, an earthquake, or an
explosion.

## How to play

- **Balok (beam)**: drag between two points. Ends snap onto nearby points.
- **Kotak (block)**: click to place a rigid square.
- **Roda (wheel)**: click to place a rolling wheel.
- **Bola (wrecking ball)**: click to hang a heavy ball from a chain.
- **Tali (rope)**: drag a line; it sags and can hold things.
- **Gerobak (cart)**: click to place a motor cart — it drives right by itself.
- **Hapus (eraser)**: click or drag to remove parts.
- Drag any point to pull a structure around by hand.
- **Uji**: Bola Penghancur (swings a heavy ball), Gempa (shakes the ground),
  Ledakan (radial blast at the mouse).
- Keys: 1–7 tools, Q quake, E blast, W wrecking ball, Space pause, C restart.

## Goals (score)

- 🌉 Cart reaches the far platform: **+100**
- 🗼 A tower survives the quake: **+50**
- 💥 Break 10 links: **+25**, plus 5 per broken link and 1 per second alive.

## Physics

Custom verlet integration: points with position + previous position,
distance constraints solved 10 times per step, links snap past 1.6× their
rest length. Solid points rest on link segments, so beams are walkable and
the cart can drive over a bridge. Ground, pit walls and pit floor are static
colliders. Audio is tiny WebAudio bleeps (no files).

## Files

- `game/index.html`, `game/style.css` — page and toolbar
- `game/src/config.js` — tuning numbers, seeded RNG
- `game/src/physics.js` — verlet points, links, collisions, blast
- `game/src/parts.js` — beam, block, wheel, ball, rope, cart, tower, bridge
- `game/src/world.js` — state, stepping, score, goals, quake, blast
- `game/src/input.js` — pointer + keyboard tools
- `game/src/render.js` — canvas painter
- `game/src/audio.js` — WebAudio bleeps
- `game/src/shots.js` — scripted scenes for the four screenshots
- `game/src/main.js` — game loop, HUD, shot mode (`?shot=name`)

## Run locally

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots: `game/index.html?shot=collapse|bridge|wrecking|explosion`.
