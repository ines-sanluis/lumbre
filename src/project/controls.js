/**
 * Save a copy, open a copy, resume and new project.
 */
import { $, download } from '../core/dom.js';
import { state } from '../core/state.js';
import { toast } from '../core/toast.js';
import { language, tr } from '../i18n/index.js';
import { showWorkspace } from '../ui/steps.js';
import {
  blobToDataUrl,
  openDatabase,
  readCopy,
  restoreProject,
  serializeProject,
} from './storage.js';

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#exp').onclick = async () => {
    toast(tr('Preparando la copia…'));
    const o = serializeProject();
    if (o.guide) o.guide.blob = await blobToDataUrl(o.guide.blob);
    for (const i of o.media) if (i.blob) i.blob = await blobToDataUrl(i.blob);
    download(
      new Blob(
        [
          JSON.stringify({
            lumbre: 1,
            ...o,
          }),
        ],
        {
          type: 'application/json',
        },
      ),
      language === 'en' ? 'lumbre-project.json' : 'proyecto-lumbre.json',
    );
  };
  $('#fp').onchange = async (event) => {
    const f = event.target.files[0];
    event.target.value = '';
    if (!f) return;
    try {
      await restoreProject(await readCopy(f));
      state.sideTab = 'layers';
      showWorkspace();
    } catch (x) {
      toast(tr('Ese archivo no es una copia de Lumbre.'));
    }
  };
  $('#new').onclick = () => {
    if (confirm(tr('Se borrará todo lo de este proyecto. ¿Empezar de nuevo?'))) {
      openDatabase()
        .then((d) => {
          const t = d.transaction('p', 'readwrite');
          t.objectStore('p').delete('actual');
          t.oncomplete = () => location.reload();
        })
        .catch(() => location.reload());
    }
  };
}
