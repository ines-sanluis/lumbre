# Architecture

Lumbre is plain JavaScript modules bundled into one HTML file. This page explains the few ideas that hold it together.

## The render loop of the interface

There is one object with the whole project, `state` ([core/state.js](../src/core/state.js)). To change something:

```js
recordUndo(); // 1. store a snapshot
layer.opacity = 0.5; // 2. change the state
render(); // 3. refresh the interface
scheduleSave(); // 4. autosave
```

`render()` calls one function per panel ([ui/panels.js](../src/ui/panels.js)). Each one updates existing elements, so calling it after every change is cheap.

`runtime` ([core/runtime.js](../src/core/runtime.js)) holds shared values that are not part of the project, such as the current drag. ES modules cannot reassign their imports, which is why it is an object.

The data model is described in [core/types.js](../src/core/types.js).

## Coordinates

| Space     | Units               | Used for                                    |
| --------- | ------------------- | ------------------------------------------- |
| Photo     | pixels of the photo | Everything that is saved: layers and points |
| Stage     | CSS pixels          | The preview, handles and pointer            |
| Projector | 0..1                | Where things land on the wall               |
| Zone      | 0..1 of its quad    | Masks, polygons and borders                 |

`photoToStage` and `eventToPhoto` in [stage/view.js](../src/stage/view.js) convert between the first two.

## Alignment

[projector/warp.js](../src/projector/warp.js) turns point pairs (photo, projector) into a function that maps any photo position to the wall:

1. A homography is fitted to the points. It is exact for a flat wall.
2. A thin-plate spline corrects what is left, so every point lands exactly where it was clicked. This is what makes trees and reliefs work.

With fewer than four points it falls back to simpler transforms, which is how the app predicts where the next point will be.

Without a photo (`state.freeform`), the "photo" is a blank 1920×1080 canvas, there are no points, and the scene is fitted to the projector. Code that needs to see the picture, such as the loupe and _follow groove_, calls `drawScene()` instead of reading `state.photo`.

Points with a `groupId` belong to a drawing added by [project/import.js](../src/project/import.js) and only place that group. `sceneToProjector()` gives the renderer the right mapping for each layer.

## Drawing

[render/renderer.js](../src/render/renderer.js) draws each layer as a 36 × 36 mesh whose corners go through the warp. The same class draws the preview, the projector window and merged layers. Its fragment shader applies, in order: fit and position inside the zone, tint, blending, zone mask and blocked areas.

Effects, text, lines and borders are drawn on 2D canvases, which are then used as textures.

## Follow groove

[lines/groove.js](../src/lines/groove.js) compares fine and coarse blurs of the photo to find where it is darker or lighter than its surroundings. The path between two nodes is the cheapest route over that map (Dijkstra), then smoothed.

## Animations written by Claude

Generated code is untrusted. [claude/sandbox.js](../src/claude/sandbox.js) runs it in a worker inside a sandboxed iframe with a policy that blocks every connection. The page sends a time and gets a bitmap back. If you change this file, keep the test that proves the code cannot reach the network or the page.

## Saved projects

[project/storage.js](../src/project/storage.js) writes to IndexedDB and to JSON copies. If you change what is saved, raise `PROJECT_VERSION` and add the conversion in [project/migrate.js](../src/project/migrate.js), so that older copies keep opening.

## Folders

| Folder       | Contents                                                      |
| ------------ | ------------------------------------------------------------- |
| `core/`      | State, undo, data model, access to the page                   |
| `math/`      | Geometry and linear algebra, with no dependencies             |
| `stage/`     | Preview: zoom, handles, pointer and keyboard                  |
| `layers/`    | Content, selection, groups, transforms, merging, bulk editing |
| `tools/`     | One file per tool of the toolbar                              |
| `lines/`     | Lines, borders and groove tracing                             |
| `effects/`   | Built-in effects                                              |
| `render/`    | WebGL compositor and masks                                    |
| `projector/` | Second window and alignment                                   |
| `show/`      | Playback, scenes and light pointer                            |
| `media/`     | Library, importing and recording                              |
| `claude/`    | Request, prompt, sandbox and panel                            |
| `project/`   | Saving, loading, migrations and the PNG guide                 |
| `ui/`        | Panels                                                        |
| `i18n/`      | Languages                                                     |

## Known rough edges

- Interface text is written in Spanish and doubles as the translation key.
- Some stored values are Spanish (`trazo` for lines, `vacia` for empty). Renaming them needs a migration.
- Element ids are short. They are listed in [index.html](../src/index.html), next to their labels.
- The math-heavy functions still use short local names.
