# Lumbre

**Projection mapping in the browser.** Take a photo of your wall, your Christmas tree or a carved stone, draw on it, click on the real objects to line everything up, and project.

[Versión en español](README.es.md)

![Lumbre with several zones, effects and a border over the example scene](docs/images/create.png)

Lumbre is a single HTML file. There is nothing to install and no account, and your photos and videos stay on your computer.

## Try it

1. Download [`dist/lumbre.html`](dist/lumbre.html) and open it with Chrome or Edge.
2. Press **Try an example**, or choose a photo of what you want to light up.

## How it works

| Step        | What you do                                                                                                                                     |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Photo**   | Take a photo from where the projector sits.                                                                                                     |
| **Points**  | Click on four or more things that are easy to recognize, such as a corner or a star.                                                            |
| **Create**  | Draw zones and fill them with videos, images, effects or text. The preview shows the result on your photo.                                      |
| **Line up** | Move the mouse onto the projector and click on each real object. The picture bends to fit, so there are no meshes to adjust.                    |
| **Show**    | Play it. Change what each zone shows, recall scenes with the number keys, or point things out with a light that follows your mouse (press `L`). |

### Without a photo

Nothing to match? Press **Project without a photo**. You get a blank canvas that fills the projector and skips marking and aligning: add a picture or a video, draw zones, lines or text on top, and start the show.

## Features

- **Zones** in any shape: rectangles, circles, stars, free corners, or painted with a brush.
- **25 built-in effects** and text: fire, rain, northern lights, neon outlines and more. They adapt to the shape of the zone.
- **Saved copies as layers.** _Add drawing (JSON)_ adds a saved copy to the open project as a group, and lines it up with its own points. Several drawings can go on different objects.
- **Lines that draw themselves**, over and over or just once and then stay lit.
- **Lines made of nodes**, straight or curved. _Follow groove_ traces a carved groove in the photo between two points, which helps with rock art and reliefs.
- **Layers** with order, groups, blending, tint, timing, and merging into a reusable piece.
- **Borders** that glow, run, pulse or draw themselves around any zone.
- **Edit many layers at once**, with undo and redo for everything.
- **Ask Claude** for a new animation in your own words (optional, see below).
- English and Spanish.

## Tips for a good projection

- Set the projector as an extended display, not mirrored.
- Take the photo from as close to the projector as you can. Things at different depths only line up from there.
- Mark seven or more points, spread out. Every point you add makes the fit better.
- Black projects no light. Use bright colors and turn off the room lights.
- Use `.mp4` (H.264) videos. Browsers cannot play Motion-JPEG or ProRes `.mov` files.

## Ask Claude

You can describe an animation and have [Claude](https://claude.com) write it. This needs your own key from the [Claude Console](https://platform.claude.com), and its use is billed to you.

- The key is sent only to the Claude API. It is kept in memory unless you ask the browser to remember it.
- Your photo is sent only if you leave that box ticked.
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
