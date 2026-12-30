/**
 * Entry point: starts every module and runs the main loop.
 */
import { requestFrame } from './claude/sandbox.js';
import { $, previewCanvas, stageBox } from './core/dom.js';
import { runtime } from './core/runtime.js';
import { state } from './core/state.js';
import { toast } from './core/toast.js';
import { drawEffect } from './effects/effects.js';
import { language, setLanguage, tr } from './i18n/index.js';
import { releaseOldContent } from './layers/content.js';
import { isGenerated } from './layers/kinds.js';
import { drawMergedLayer } from './layers/merge.js';
import { loadAutosave, restoreProject } from './project/storage.js';
import { Renderer } from './render/renderer.js';
import { drawZoneBorder, linesAreSettled } from './lines/draw.js';
import {
  advanceClock,
  hasTiming,
  layersAndParts,
  restartDrawing,
  showTime,
  timingOpacity,
  wasVisible,
} from './show/playback.js';
import { drawPointerOnStage } from './show/pointer.js';
import { layoutStage } from './stage/view.js';
import { init as initLineStyles } from './ui/line-styles.js';
import { init as initTimeline, movePlayhead } from './ui/timeline.js';
import { init as initGrid, backLight } from './projector/grid.js';
import { drawingTime } from './show/sequence.js';
import { init as initWake } from './show/wake.js';
import { init as initCursor } from './ui/cursor.js';
import { drawLayerThumbs } from './ui/layers-panel.js';

import { init as initI18nIndex } from './i18n/index.js';
import { init as initStageView } from './stage/view.js';
import { init as initStagePointer } from './stage/pointer.js';
import { init as initStageKeyboard } from './stage/keyboard.js';
import { init as initClaudeSandbox } from './claude/sandbox.js';
import { init as initClaudePanel } from './claude/panel.js';
import { init as initMediaRecord } from './media/record.js';
import { init as initProjectControls } from './project/controls.js';
import { init as initMediaFiles } from './media/files.js';
import { init as initProjectorWindow } from './projector/window.js';
import { init as initShowPointer } from './show/pointer.js';
import { init as initUiSteps, showWorkspace } from './ui/steps.js';
import { init as initUiGuide, openGuideOnFirstVisit } from './ui/guide.js';
import { init as initToolsWarp } from './tools/warp.js';
import { init as initGuidePhoto } from './projector/guide-photo.js';
import { init as initShowScenes } from './show/scenes.js';
import { init as initStageControls } from './stage/controls.js';
import { init as initUiLibrary } from './ui/library.js';
import { init as initUiProperties } from './ui/properties.js';
import { init as initUiLayersPanel } from './ui/layers-panel.js';
import { init as initToolsTools } from './tools/tools.js';
import { init as initUiBulkPanel } from './ui/bulk-panel.js';
import { init as initShowPlayback } from './show/playback.js';
import { init as initToolsZones } from './tools/zones.js';
import { init as initToolsLines } from './tools/lines.js';
import { init as initToolsBrush } from './tools/brush.js';
import { init as initToolsShapes } from './tools/shapes.js';

/** Main loop: advances time, draws generated layers and paints the preview. */
export function frame() {
  const t = advanceClock();
  drawPointerOnStage();
  movePlayhead();
  if (state.live && hasTiming())
    for (const layer of state.layers) {
      const v = timingOpacity(layer) > 0;
      if (v && wasVisible.get(layer.id) === false) {
        if (layer.kind === 'video') layer.el.currentTime = 0;
        if (layer.kind === 'trazo' || layer.border) restartDrawing(layer);
      }
      wasVisible.set(layer.id, v);
    }
  else wasVisible.clear();
  drawLayerThumbs();
  for (const layer of state.layers)
    if (layer.old && layer.old.at && performance.now() - layer.old.at > 520) {
      releaseOldContent(layer.old);
      layer.old = null;
    }
  for (const layer of layersAndParts()) if (layer.on && layer.border) drawZoneBorder(layer, t);
  for (const layer of layersAndParts())
    if (layer.kind === 'mix') continue;
    else if (layer.on && layer.kind === 'gen')
      requestFrame(layer, state.live && hasTiming() ? Math.max(0, showTime() - (layer.a || 0)) : t);
    else if (layer.on && isGenerated(layer)) {
      const d = t - (layer.lastEffectTick == null ? t : layer.lastEffectTick);
      layer.lastEffectTick = t;
      layer.effectTime =
        (layer.effectTime == null ? (layer.kind === 'trazo' ? 0 : t) : layer.effectTime) +
        Math.max(0, d) * (layer.speed == null ? 1 : layer.speed);
      if (layer.kind === 'trazo' && linesAreSettled(layer, drawingTime(layer))) continue;
      drawEffect(layer, layer.kind === 'trazo' ? drawingTime(layer) : layer.effectTime);
      layer.drawing = (layer.drawing || 0) + 1;
    }
  for (const layer of state.layers) if (layer.parts && layer.on) drawMergedLayer(layer);
  runtime.mainRenderer?.draw(
    (x, y) => [x / state.canvasWidth, y / state.canvasHeight],
    state.live && state.blackout ? 0 : state.brightness,
    undefined,
    false,
    // With a photo of the wall, all that white would cover it.
    backLight() * (!state.guide ? 1 : state.live ? 0.4 : 0),
  );
  requestAnimationFrame(frame);
}

/** Starts the app. Translations go first, because they read the HTML as written. */
async function start() {
  initI18nIndex();
  initStageView();
  initStagePointer();
  initStageKeyboard();
  initClaudeSandbox();
  initClaudePanel();
  initMediaRecord();
  initProjectControls();
  initMediaFiles();
  initProjectorWindow();
  initShowPointer();
  initUiSteps();
  initUiGuide();
  initLineStyles();
  initGrid();
  initCursor();
  initWake();
  initTimeline();
  initToolsWarp();
  initGuidePhoto();
  initShowScenes();
  initStageControls();
  initUiLibrary();
  initUiProperties();
  initUiLayersPanel();
  initToolsTools();
  initUiBulkPanel();
  initShowPlayback();
  initToolsZones();
  initToolsLines();
  initToolsBrush();
  initToolsShapes();

  new ResizeObserver(() => layoutStage()).observe(stageBox);
  new ResizeObserver(() => layoutStage()).observe($('#bar'));
  try {
    runtime.mainRenderer = new Renderer(previewCanvas);
  } catch (e) {
    toast(tr('Este navegador no tiene WebGL activado. Prueba con Chrome.'), 20000);
  }
  setLanguage(language);
  requestAnimationFrame(frame);

  openGuideOnFirstVisit();

  // Back to where the last visit ended.
  const saved = await loadAutosave();
  if (saved && !state.layers.length)
    try {
      await restoreProject(saved);
      if (state.layers.length) {
        state.sideTab = 'layers';
        showWorkspace();
      }
    } catch (e) {
      console.error(e);
      toast(tr('No he podido recuperar el proyecto anterior.'));
    }
}

start();

/** For the browser console and the tests. */
globalThis.lumbre = { state };
