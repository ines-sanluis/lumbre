# Lumbre

**Free projection mapping software that runs in your browser**, with corner pinning, mesh warping and animated light drawings. The canvas is what your projector sees. Put videos, drawings and effects on it, then drag their corners and meshes until they fit the wall, a Christmas tree or a carved stone.

[Versión en español](README.es.md)

![Lumbre with a mesh being fitted and several effects](docs/images/create.png)

Lumbre is a single HTML file. There is nothing to install and no account, and your photos and videos stay on your computer.

## Try it

1. **[Download Lumbre](https://github.com/ines-sanluis/lumbre/releases/latest/download/lumbre.html)** and open it with Chrome or Edge.
2. A short guide opens the first time. You can always open it again with **Guide**, and it includes a list of common problems.

## How it works

The four steps at the top show only what each moment needs. You can go back and forth at any time.

1. **Projector**: open its window and press **Full screen**. If Chrome asks to manage windows, allow it and Lumbre takes the window to the projector. Otherwise, drag it there first. The wall shows a grid whose border is everything you can light up.
2. **Add**: videos, pictures, effects and saved drawings. The tools come in two kinds: **Zones**, areas you fill, and **Drawing**, strokes of light.
3. **Fit**: drag the four corners while you look at the wall, then use the **Mesh** for reliefs and curves. You can drag the points on your screen or directly on the wall, and nudge them with the arrow keys.
4. **Show**: play it, recall scenes with the number keys, or point things out with a light that follows your mouse (press `L`).

### See the wall on your screen

In the first step, **Use a photo of the wall** projects a numbered grid. Take a photo that contains it, however large, and drag four numbers to the corners of the grid. Lumbre crops and straightens the photo to exactly what the projector covers, so you can draw on top of it and it lands in place.

It is exact on flat surfaces. On reliefs, finish with the mesh.

### Draw on the wall

Switch on **White light** to see the surface well, pick _Lines_ or _Freehand_, and draw in the projector window over the real thing. With _Lines_, right-click starts another line, and `Enter` finishes any tool, so you do not have to go back to the computer.

## Features

- **Corner pinning and meshes** for every layer and for whole groups, from 2 × 2 to 6 × 6, smooth or with straight folds.
- **Zones** in any shape: rectangles, circles, stars, free corners, or painted with a brush.
- **25 built-in effects** and text: fire, rain, northern lights, neon outlines and more. They adapt to the shape of the zone.
- **Saved copies as layers.** _Add drawing (JSON)_ adds a saved copy to the open project as a group, which can be fitted on its own.
- **Animated lines**: drawn once, drawn in a loop, a light that runs along them, a pulse or moving dashes, for one line or a whole group.
- **Grid** in white on black or black on white, also over your content while you work (press `G`).
- **Drawings in order**: the layers of a group can be drawn one after another.
- **Only the light**: hold `H` to hide the handles on the wall and check the fit.
- **Stays awake**: the computer does not go to sleep while you project.
- **Draw on the wall**: choose a tool on the computer and use the mouse on the projection. Everything lands in the same place on both screens.
- **White light behind** the show: white lines turn into shadows.
- **Turn your view** on the computer in steps of 90°, for a projector on its side or upside down. The wall does not change.
- **Several mesh points at once**: hold `Shift` to choose them, one by one or by dragging around them.
- **Times**: decide when each layer appears and leaves, and see it on a timeline in the show.
- **Duplicate** layers and whole groups with a button or `Cmd`/`Ctrl` + `D`, and change each copy on its own.
- **Names of your own** for uploads, layers and groups: double-click a layer to rename it.
- **Lines made of nodes**, straight or curved. _Follow groove_ traces a carved groove in the photo of the wall between two points, which helps with rock art and reliefs.
- **Layers** with order, groups, blending, tint, timing, and merging into a reusable piece.
- **Borders** that glow, run, pulse or draw themselves around any zone.
- **Edit many layers at once**, with undo and redo for everything.
- **Ask Claude** for a new animation in your own words (optional, see below).
- English and Spanish.

## Tips for a good projection

- Set the projector as an extended display, not mirrored.
- Do not move the projector once you have started fitting.
- Fit the four corners first and use the smallest mesh that does the job.
- Black projects no light. Use bright colors and turn off the room lights.
- Use `.mp4` (H.264) videos. Browsers cannot play Motion-JPEG or ProRes `.mov` files.

## Ask Claude

You can describe an animation and have [Claude](https://claude.com) write it. This needs your own key from the [Claude Console](https://platform.claude.com), and its use is billed to you.

- The key is sent only to the Claude API. It is kept in memory unless you ask the browser to remember it.
- A picture of the canvas is sent only if you leave that box ticked.
- The code that comes back runs in a sandbox with no access to the network, the page or your key. See [`src/claude/sandbox.js`](src/claude/sandbox.js).

Everything else works offline.

## Development

You need Node.js 20 or later.

```sh
npm install
npm run dev      # http://localhost:5173, rebuilt on every reload
npm run build    # writes dist/lumbre.html
npm run lint
npx playwright install chromium   # once
npm test
```

There are no runtime dependencies and no framework: it is plain JavaScript modules, WebGL and canvas. Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and see [CONTRIBUTING.md](CONTRIBUTING.md) to add an effect or a language.

## Browser support

Developed and tested with Chrome. Edge should behave the same. Safari and Firefox have not been tested.

## License

[MIT](LICENSE)
