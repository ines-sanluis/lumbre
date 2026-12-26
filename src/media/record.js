/**
 * Saves an animated layer as a video file.
 */
import { $, download } from '../core/dom.js';
import { runtime } from '../core/runtime.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { tr } from '../i18n/index.js';
import { layerName } from '../layers/kinds.js';
import { setPlaying } from '../show/playback.js';
import { render } from '../ui/render.js';

export let isRecording = false;

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#rec').onclick = async () => {
    const layer = state.layers[state.selectedLayer];
    if (!layer || isRecording) return;
    const ty = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(
      (m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m),
    );
    if (!ty) return toast(tr('Este navegador no puede grabar vídeo.'));
    const D = layer.dur || 12;
    setPlaying(true);
    if (layer.dur) runtime.playhead = 0;
    if (layer.parts)
      layer.parts.forEach((p) => {
        if (p.kind === 'video') p.el.currentTime = 0;
      });
    isRecording = true;
    const mr = new MediaRecorder(layer.el.captureStream(30), {
        mimeType: ty,
        videoBitsPerSecond: 12e6,
      }),
      ch = [];
    mr.ondataavailable = (event) => ch.push(event.data);
    mr.onstop = () => {
      isRecording = false;
      download(
        new Blob(ch, {
          type: ty.split(';')[0],
        }),
        (layerName(layer)
          .replace(/[^\p{L}\d]+/gu, '-')
          .toLowerCase() || 'animacion') + (ty.includes('mp4') ? '.mp4' : '.webm'),
      );
      render();
    };
    mr.start();
    for (let n = D; n > 0; n--) {
      $('#rec').textContent = tr('Grabando, {n} s', {
        n: Math.ceil(n),
      });
      await new Promise((r) => setTimeout(r, 1000 * Math.min(1, n)));
    }
    mr.stop();
  };
}
