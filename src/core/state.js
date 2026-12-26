/**
 * The project and the state of the interface, in one plain object. Change it, then
 * call render().
 */

export const state = {
  /** Projecting without matching real objects: the photo is a blank canvas. */
  freeform: false,
  photo: null,
  photoWidth: 0,
  photoHeight: 0,
  points: [],
  layers: [],
  blockedAreas: [],
  step: 1,
  selectedPoint: -1,
  selectedLayer: -1,
  darkPreview: true,
  bendCorners: false,
  areaPoints: null,
  freehandPath: null,
  drawingZone: false,
  media: [],
  scenes: [],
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
    3: 0,
    5: 1,
  },
  playing: true,
  blackout: false,
  showPoints: false,
  sound: false,
  brightness: 1,
  maskVersion: 0,
};
