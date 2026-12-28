/**
 * Keeps the interface in step with the state.
 *
 * There is no framework: every change edits `state` and calls render(), which updates
 * the existing elements. Each panel has its own function in panels.js.
 */
import { normalizeLayers } from '../layers/groups.js';
import { keepAwake } from '../show/wake.js';
import { renderScenes } from '../show/scenes.js';
import { layoutStage } from '../stage/view.js';
import { renderWarp } from '../tools/warp.js';
import { renderProjectorInfo } from '../projector/window.js';
import { renderGridButtons } from '../projector/grid.js';
import { renderLineStyles } from './line-styles.js';
import { renderTimeline } from './timeline.js';
import { renderSteps } from './steps.js';
import {
  renderBulk,
  renderGroup,
  renderHint,
  renderInnerContent,
  renderLayer,
  renderShow,
  renderStageButtons,
  renderTools,
  renderTransform,
  renderWorkspace,
} from './panels.js';

/** Refreshes the whole interface. Cheap enough to call after every change. */
export function render() {
  normalizeLayers();
  renderSteps();
  renderProjectorInfo();
  renderWorkspace();
  renderScenes();
  renderGroup();
  renderTransform();
  renderInnerContent();
  renderBulk();
  renderLayer();
  renderTools();
  renderWarp();
  renderLineStyles();
  renderGridButtons();
  renderTimeline();
  renderShow();
  renderStageButtons();
  renderHint();
  layoutStage();
  keepAwake();
}
