/**
 * Entry point: starts every module and runs the main loop.
 */
import { requestFrame } from './claude/sandbox.js';
import { $, previewCanvas, stageEl } from './core/dom.js';
import { runtime } from './core/runtime.js';
import { state } from './core/state.js';
import { drawEffect } from './effects/effects.js';
import { language, setLanguage } from './i18n/index.js';
import { releaseOldContent } from './layers/content.js';
import { isGenerated } from './layers/kinds.js';
import { drawMergedLayer } from './layers/merge.js';
import { drawZoneBorder } from './lines/draw.js';
import { photoToProjector } from './projector/warp.js';
import {
  advanceClock,
  hasTiming,
  layersAndParts,
  restartDrawing,
  showLength,
  timingOpacity,
  wasVisible,
} from './show/playback.js';
import { drawPointerOnStage } from './show/pointer.js';
import { isAligning, layoutStage } from './stage/view.js';
import { drawLayerThumbs } from './ui/layers-panel.js';

import { init as initI18nIndex } from './i18n/index.js';
import { init as initStageView } from './stage/view.js';
import { init as initStagePointer } from './stage/pointer.js';
import { init as initStageKeyboard } from './stage/keyboard.js';
import { init as initClaudeSandbox } from './claude/sandbox.js';
import { init as initClaudePanel } from './claude/panel.js';
import { init as initMediaRecord } from './media/record.js';
import { init as initProjectControls } from './project/controls.js';
import { init as initMediaDemo } from './media/demo.js';
import { init as initMediaFiles } from './media/files.js';
import { init as initProjectGuide } from './project/guide.js';
import { init as initProjectorWindow } from './projector/window.js';
import { init as initShowPointer } from './show/pointer.js';
import { init as initUiSteps } from './ui/steps.js';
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
  if (state.step === 5 && hasTiming())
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
      requestFrame(
        layer,
        state.step === 5 && hasTiming()
          ? Math.max(0, (runtime.playhead % showLength()) - (layer.a || 0))
          : t,
      );
    else if (layer.on && isGenerated(layer)) {
      const d = t - (layer.lastEffectTick == null ? t : layer.lastEffectTick);
      layer.lastEffectTick = t;
      layer.effectTime =
        (layer.effectTime == null ? (layer.kind === 'trazo' ? 0 : t) : layer.effectTime) +
        Math.max(0, d) * (layer.speed == null ? 1 : layer.speed);
      drawEffect(layer, layer.effectTime);
    }
  for (const layer of state.layers) if (layer.parts && layer.on) drawMergedLayer(layer);
  if (runtime.mainRenderer && state.photo && !stageEl.hidden) {
    previewCanvas.style.visibility = state.step >= 3 ? 'visible' : 'hidden';
    if (state.step >= 3)
      runtime.mainRenderer.draw(
        isAligning() ? photoToProjector() : (x, y) => [x / state.photoWidth, y / state.photoHeight],
        state.blackout && state.step === 5 ? 0 : state.brightness,
      );
  }
  requestAnimationFrame(frame);
}

/** Starts the app. Translations go first, because they read the HTML as written. */
function start() {
  initI18nIndex();
  initStageView();
  initStagePointer();
  initStageKeyboard();
  initClaudeSandbox();
  initClaudePanel();
  initMediaRecord();
  initProjectControls();
  initMediaDemo();
  initMediaFiles();
  initProjectGuide();
  initProjectorWindow();
  initShowPointer();
  initUiSteps();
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

  new ResizeObserver(() => layoutStage()).observe(stageEl);
  new ResizeObserver(() => {
    stageEl.style.top = Math.max(62, $('#bar').offsetHeight + 20) + 'px';
  }).observe($('#bar'));
  setLanguage(language);
  requestAnimationFrame(frame);
}

start();

/** For the browser console and the tests. */
globalThis.lumbre = { state };
