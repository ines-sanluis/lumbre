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
  /** 'projector', 'add', 'fit', 'animate' or 'show'. Change it with setStep(). */
  step: 'projector',
  /** True in the animate and show steps, where time counts and nothing can be moved. */
  live: false,
  /** What the projector shows while setting up: 'show', 'grid' or 'white'. */
  wall: 'show',
  selectedLayer: -1,
  darkPreview: false,
  /** Fit step: on, corners or mesh, selected handle and size for new meshes. */
  warping: false,
  meshMode: false,
  warpHandle: -1,
  meshSize: 3,
  meshSmooth: true,
  areaPoints: null,
  freehandPath: null,
  drawingZone: false,
  media: [],
  scenes: [],
  /** Length of the show in seconds, or null to work it out, and whether it repeats. */
  show: { len: null, loop: false },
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
  maskVersion: 0,
};
