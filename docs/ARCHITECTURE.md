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

## Steps

`state.step` is `projector`, `add`, `fit`, `animate` or `show`. [ui/steps.js](../src/ui/steps.js) changes it with `setStep()`, which also sets `state.live` and `state.warping`. The step is written to `data-step` on the body, and the styles use it to lay out the columns. The guide is in [ui/guide.js](../src/ui/guide.js).

## Coordinates

The canvas **is** the projector's screen. A position on it is a fixed position on the wall, so nothing has to be converted between the two windows except the scale.

| Space  | Units                           | Used for                         |
| ------ | ------------------------------- | -------------------------------- |
| Canvas | pixels, always 1080 high        | Everything that is saved         |
| Stage  | CSS pixels                      | The preview, handles and pointer |
| Layer  | 0..1 of its quad, plus its mesh | Content, masks and borders       |

`canvasToStage` and `eventToCanvas` in [stage/view.js](../src/stage/view.js) convert between the first two. `eventToCanvas` also takes events from the projector window, which is why everything can be dragged on the wall: both windows share the same handlers ([stage/pointer.js](../src/stage/pointer.js)), and the handles are the same SVG.

[projector/placement.js](../src/projector/placement.js) knows on which screen the projector window is and what it still needs. When it fills the projector and its size settles, the canvas takes its shape ([projector/canvas.js](../src/projector/canvas.js)). Until then, the canvas is shown whole, never stretched.

## Fitting to the wall

Each layer has four corners (`quad`) and may have a `mesh` ([layers/mesh.js](../src/layers/mesh.js)), a grid of points in 0..1 of the quad. `layerMap(layer)` combines both into one function from the layer to the canvas. The renderer, the outlines and the hit tests all use it.

[tools/warp.js](../src/tools/warp.js) is the Fit step. A picture or a zone keeps its own mesh. Lines and groups are bent with a temporary cage: the nodes themselves move ([layers/bake.js](../src/layers/bake.js)), so lines stay sharp and editable. While nothing else touches them, every drag is recalculated from the state before the cage, so nothing degrades.

## Photo of the wall

[projector/guide-photo.js](../src/projector/guide-photo.js) turns a photo of the test grid into the projector's point of view, with a homography from its four corners. It is a background for the stage and is never projected. Code that needs to see the wall, such as the magnifier and _follow groove_, calls `drawScene()`.

## Drawing

[render/renderer.js](../src/render/renderer.js) draws each layer as a 36 × 36 grid placed by `layerMap`. The same class draws the preview, the projector window and merged layers. Its fragment shader applies, in order: fit and position inside the zone, tint, blending, zone mask and blocked areas.

Effects, text, lines and borders are drawn on 2D canvases, which are then used as textures.

## Follow groove

[lines/groove.js](../src/lines/groove.js) compares fine and coarse blurs of the photo of the wall to find where it is darker or lighter than its surroundings. The path between two nodes is the cheapest route over that map (Dijkstra), then smoothed.

## Animations and timeline

A layer has `a` and `b`, the seconds when it appears and leaves, and `anim`, with an entrance (`in`), a movement (`loop`) and an exit (`out`). [show/animation.js](../src/show/animation.js) turns that into a pose for any second, with no memory of earlier frames, so the timeline can jump anywhere. The renderer applies the pose to the grid of the layer, after its mesh. To add an animation, add its name to `ANIMATIONS`, what it does to `applyRamp` or `applyLoop`, its label to [ui/animate-panel.js](../src/ui/animate-panel.js) and its icon to the styles.

Time only counts in the Animate and Show steps (`state.live`). [ui/timeline.js](../src/ui/timeline.js) draws the bars. The length of the show and whether it repeats are in `state.show`.

## Animations written by Claude

Generated code is untrusted. [claude/sandbox.js](../src/claude/sandbox.js) runs it in a worker inside a sandboxed iframe with a policy that blocks every connection. The page sends a time and gets a bitmap back. If you change this file, keep the test that proves the code cannot reach the network or the page.

## Saved projects

[project/storage.js](../src/project/storage.js) writes to IndexedDB and to JSON copies. If you change what is saved, raise `PROJECT_VERSION` and add the conversion, so that older copies keep opening. [project/migrate.js](../src/project/migrate.js) renames old fields, and [project/convert.js](../src/project/convert.js) places projects from before version 5, which were laid out on a photo.

## Folders

| Folder       | Contents                                                              |
| ------------ | --------------------------------------------------------------------- |
| `core/`      | State, undo, data model, access to the page                           |
| `math/`      | Geometry and linear algebra, with no dependencies                     |
| `stage/`     | Preview: zoom, handles, pointer and keyboard                          |
| `layers/`    | Content, selection, groups, transforms, meshes, merging, bulk editing |
| `tools/`     | One file per tool of the toolbar                                      |
| `lines/`     | Lines, borders and groove tracing                                     |
| `effects/`   | Built-in effects                                                      |
| `render/`    | WebGL compositor and masks                                            |
| `projector/` | Second window, size of the canvas and photo of the wall               |
| `show/`      | Playback, scenes and light pointer                                    |
| `media/`     | Library, importing and recording                                      |
| `claude/`    | Request, prompt, sandbox and panel                                    |
| `project/`   | Saving, loading and migrations                                        |
| `ui/`        | Panels                                                                |
| `i18n/`      | Languages                                                             |

## Known rough edges

- Interface text is written in Spanish and doubles as the translation key.
- Some stored values are Spanish (`trazo` for lines, `vacia` for empty). Renaming them needs a migration.
- Element ids are short. They are listed in [index.html](../src/index.html), next to their labels.
- The math-heavy functions still use short local names.
