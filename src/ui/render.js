/**
 * Keeps the interface in step with the state.
 *
 * There is no framework: every change edits `state` and calls render(), which updates
 * the existing elements. Each panel has its own function in panels.js.
 */
import { normalizeLayers } from '../layers/groups.js';
import { renderScenes } from '../show/scenes.js';
import { layoutStage } from '../stage/view.js';
import {
  renderAlignment,
  renderBulk,
  renderGroup,
  renderHint,
  renderInnerContent,
  renderLayer,
  renderPoints,
  renderShow,
  renderStageButtons,
  renderSteps,
  renderTools,
  renderTransform,
  renderWorkspace,
} from './panels.js';

/** Refreshes the whole interface. Cheap enough to call after every change. */
export function render() {
  normalizeLayers();
  renderSteps();
  renderPoints();
  renderWorkspace();
  renderScenes();
  renderGroup();
  renderTransform();
  renderInnerContent();
  renderBulk();
  renderLayer();
  renderTools();
  renderAlignment();
  renderShow();
  renderStageButtons();
  renderHint();
  layoutStage();
}
