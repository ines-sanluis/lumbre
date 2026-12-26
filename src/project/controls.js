/**
 * Save a copy, open a copy, resume and new project.
 */
import { $, download } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { language, tr } from '../i18n/index.js';
import {
  blobToDataUrl,
  loadAutosave,
  openDatabase,
  restoreProject,
  serializeProject,
} from './storage.js';

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  $('#exp').onclick = async () => {
    toast(tr('Preparando la copia…'));
    const o = serializeProject();
    o.photo = await blobToDataUrl(o.photo);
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
      const data = JSON.parse(await f.text());
      if (!data.lumbre) throw 0;
      const un = async (u, n) => {
        const [h, d] = u.split(','),
          q = atob(d),
          a = new Uint8Array(q.length);
        for (let i = 0; i < q.length; i++) a[i] = q.charCodeAt(i);
        return new File([a], n, {
          type: h.slice(5).split(';')[0],
        });
      };
      data.photo = await un(data.photo, 'foto');
      for (const i of data.media || data.items) if (i.blob) i.blob = await un(i.blob, i.name);
      await restoreProject(data);
    } catch (x) {
      toast(tr('Ese archivo no es una copia de Lumbre.'));
    }
  };
  loadAutosave().then((o) => {
    if (o && o.photo) {
      $('#resume').hidden = false;
      $('#resume').onclick = () => restoreProject(o);
    }
  });
  $('#new').onclick = () => {
    if (
      confirm(
        tr('Se borrará la foto, los puntos y los vídeos de este proyecto. ¿Empezar de nuevo?'),
      )
    ) {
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
