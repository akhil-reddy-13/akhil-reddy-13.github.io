# Updating the site

```bash
npm install   # once
```

## Photos

Drop photos into `photos-inbox/` → `npm run photos:add`. Full guide: **[docs/PHOTOS.md](docs/PHOTOS.md)**.

## Cafes

Edit **`data/cafes.json`**. A new cafe only needs this much:

```json
{ "name": "Coupa Café", "emoji": "☕", "score": 8.8, "note": "Iced mocha", "tags": ["Coffee Shop"], "address": "538 Ramona St, Palo Alto, CA 94301" }
```

Then `npm run cafes:geocode` fills in `id`, `lat` and `lng` from the address. Cafes sort by score; the number on each map pin is its rank.

## Music

Put a Spotify playlist, album or track link in **`data/music.config.json`** (`spotify_url`). No API key needed.

## One Across intro

First-time visitors (once per session) see One Across full-screen, with sound; when it is solved or skipped it lifts to show the site. `assets/js/intro.js` runs it from `one-across/?intro`. To turn it off, delete the small script in `<head>`. Its source lives in `~/one-across`; edit there, then run `tools/to-site.sh`.

## ASCII scenes (top of the page)

Interactive 3D ASCII scenes, rendered by a tiny dependency-free engine:

- `assets/js/ascii3d.js` — renderer (point cloud → z-buffered character grid, glyph atlas, blurred bloom layer, drag/inertia/cursor parallax, pauses offscreen, respects reduced motion).
- `assets/js/ascii-scenes.js` — the scenes, themed by place: `golden-gate` (SF), `hoover-tower`, `the-dish` (Stanford), `shuttlecocks` (Kansas City). Reorder/remove via the `SCENES` array at the bottom.
- `assets/js/ascii-hero.js` — wires the stage + tabs in `index.html`.

Default scene = `data-scene` on the `.scene` element (`data-zoom` scales the scene). Preview any scene with `?scene=<id>` (e.g. `index.html?scene=the-dish`).

A new scene is an object with `materials` (char ramp + colour, optional `lit`, `glow`, `wave`, `dir`), a `camera`, `build(b)` for static geometry (`b.box`, `b.line`, `b.curve`, `b.sphere`, `b.cylinder`, `b.add`) and optional `update(t, dt, state, stage)` for animation (`stage.emit(...)` per-frame points, `stage.groupGain[g]` to brighten groups).
