/**
 * Mutable values shared between modules that are not part of the project.
 *
 * ES modules cannot reassign what they import, so anything that several modules
 * need to change lives in this object. Saved data belongs in `state` instead.
 */
export const runtime = {
  /** The projector window, or null. */
  projectorWindow: null,
  /** Its WebGL renderer. */
  projectorRenderer: null,
  /** Mouse position in the projector window, or null. */
  projectorMouse: null,
  /** Its 2D canvas for the test grid and the pointer. */
  projectorOverlay: null,
  /** SVG with the handles in the projector window. */
  projectorSvg: null,
  /** Cage around the lines or the group being fitted, or null. */
  cage: null,
  /** True once something has been fitted to the wall. */
  fitted: false,
  /** Next id for layers, media and groups. */
  nextId: 1,
  /** True once the projector has been filled, until the user leaves it on purpose. */
  wantsFullscreen: false,
  /** Where the mouse is on the wall, on the canvas, or null. */
  projectorAt: null,
  /** True when the card of an empty project is no longer needed. */
  welcomed: false,
  /** True while the handles are hidden to see only the light. */
  peek: false,
  /** What is being dragged on the stage, or null. */
  drag: null,
  /** Time and position of the last press, to detect double clicks. */
  lastPress: [0, 0, 0],
  /** Library item being dragged, or null. */
  draggedMedia: null,
  /** Zone under the dragged item, or null. */
  dropTarget: null,
  /** Seconds since the show started. */
  playhead: 0,
  /** True while a row of the layer list is dragged. */
  isDraggingRow: false,
  /** 0 while a row is dragged, -1 otherwise. */
  draggedRowMark: -1,
  /** Snapshots to go back to. */
  undoStack: [],
  /** Snapshots undone. */
  redoStack: [],
  /** WebGL renderer of the preview. */
  mainRenderer: null,
  /** Ids of the layers picked with Shift. */
  multiSelection: new Set(),
  /** True once a slider drag has its undo step. */
  bulkUndoRecorded: false,
  /** Index of the last scene applied, or -1. */
  currentScene: -1,
  /** What the library strip shows, to avoid needless redraws. */
  libraryKey: '',
  /** Shape used last. */
  lastShape: 'rect',
};
