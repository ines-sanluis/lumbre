/**
 * The project and the state of the interface, in one plain object. Change it, then
 * call render().
 */

export const state = {
  /** The canvas is the projector's screen, always 1080 high. */
  canvasWidth: 1920,
  canvasHeight: 1080,
  /** Photo of the wall as the projector sees it: { blob, photo, marks, canvas }, or null. */
  guide: null,
  layers: [],
  blockedAreas: [],
  /** 'projector', 'add', 'fit' or 'show'. Change it with setStep(). */
  step: 'projector',
  /** True in the show step. */
  live: false,
  /** What the projector shows while setting up: 'show', 'grid' or 'white'. */
  wall: 'show',
  selectedLayer: -1,
  darkPreview: false,
  /** Fit step: on, corners or mesh, selected handle and size for new meshes. */
  warping: false,
  meshMode: false,
  /** Points chosen in the Fit step, as positions in its list of handles. */
  warpPoints: [],
  meshSize: 3,
  meshSmooth: true,
  areaPoints: null,
  freehandPath: null,
  drawingZone: false,
  media: [],
  scenes: [],
  /** Quarter turns of the stage on the computer. Nothing changes on the wall. */
  viewTurn: 0,
  /** The grid: whether it is over the content, and whether it is black on white. */
  grid: { over: false, inverted: false },
  /** Right panel: 'layers' or 'library'. */
  sideTab: 'library',
  libraryTab: 0,
  brush: null,
  lineTool: null,
  shapeTool: null,
  zoom: 1,
  panX: 0.5,
  panY: 0.5,
  defaultBorder: null,
  groups: [],
  selectedGroup: null,
  editInside: false,
  pointer: {
    on: false,
    c: '#ffe9a8',
    s: 'foco',
    z: 0.05,
  },
  clickReplaces: {
    edit: 0,
    live: 1,
  },
  playing: true,
  blackout: false,
  sound: false,
  brightness: 1,
  /** White light behind the show. */
  backLight: { on: false, level: 1 },
  maskVersion: 0,
};
