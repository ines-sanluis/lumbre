/**
 * Request to the Claude API, sent straight from the browser with the user's own key.
 */
import { SYSTEM_PROMPT } from './prompt.js';
import { $ } from '../core/dom.js';
import { state } from '../core/state.js';
import { drawScene } from '../stage/view.js';
import { language, tr } from '../i18n/index.js';

/**
 * Asks Claude for an animation, streaming the reply. Returns its code, name and
 * length.
 */
export async function requestAnimation(q, prev, err, onp) {
  const key = $('#key').value.trim(),
    k = 1280 / Math.max(state.photoWidth, state.photoHeight),
    W = Math.round(state.photoWidth * k),
    H = Math.round(state.photoHeight * k),
    ct = [];
  if ($('#aip').checked) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    drawScene(canvas.getContext('2d'), 0, 0, state.photoWidth, state.photoHeight, W, H);
    ct.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/jpeg',
        data: canvas.toDataURL('image/jpeg', 0.82).split(',')[1],
      },
    });
  }
  ct.push({
    type: 'text',
    text: `Lienzo: W=${W}, H=${H}. ${ct.length ? (state.freeform ? 'No hay objetos reales: la imagen adjunta es lo que ya se proyecta, a ese mismo tamaño.' : 'La foto adjunta tiene justo ese tamaño.') : 'No hay foto.'}\nPuntos marcados: ${state.points.map((point, i) => `${i + 1}(${Math.round(point.x * k)},${Math.round(point.y * k)})`).join(' ') || 'ninguno'}.\n${prev ? 'Animación actual:\n```js\n' + prev + '\n```\n' : ''}${err ? 'Da este error al ejecutarse: ' + err + '\nCorrígelo y devuelve el código completo.' : (prev ? 'Cambio que quiero: ' : 'Quiero: ') + q}`,
  });
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: $('#model').value,
      max_tokens: 32000,
      stream: true,
      system: SYSTEM_PROMPT.replace('IDIOMA', language === 'en' ? 'inglés' : 'español'),
      messages: [
        {
          role: 'user',
          content: ct,
        },
      ],
    }),
  }).catch(() => {
    throw Error(
      tr('No hay conexión con Claude. Revisa internet o los bloqueadores del navegador.'),
    );
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw Error(
      {
        401: tr('La clave no es válida.'),
        403: tr('Esa clave no tiene permiso.'),
        429: tr('Has llegado al límite de uso. Espera un minuto.'),
        529: tr('Claude está saturado. Prueba en un momento.'),
      }[res.status] ||
        (j.error && j.error.message) ||
        'Error ' + res.status,
    );
  }
  const rd = res.body.getReader(),
    de = new TextDecoder();
  let buf = '',
    out = '',
    stop = '';
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    buf += de.decode(value, {
      stream: true,
    });
    const L = buf.split('\n');
    buf = L.pop();
    for (const l of L) {
      if (!l.startsWith('data:')) continue;
      let j;
      try {
        j = JSON.parse(l.slice(5));
      } catch (e) {
        continue;
      }
      if (j.type === 'content_block_delta' && j.delta.type === 'text_delta') {
        out += j.delta.text;
        onp(out);
      }
      if (j.type === 'message_delta' && j.delta.stop_reason) stop = j.delta.stop_reason;
      if (j.type === 'error') throw Error(j.error.message);
    }
  }
  if (stop === 'max_tokens')
    throw Error(tr('La animación ha salido demasiado larga. Pide algo más sencillo.'));
  if (stop === 'refusal')
    throw Error(tr('Claude no puede hacer esa animación. Prueba con otra idea.'));
  const m = out.match(/```(?:js|javascript)?\s*\n([\s\S]*?)```/),
    code = (m ? m[1] : out).trim();
  if (!/function\s+draw\s*\(/.test(code))
    throw Error(tr('Claude no ha devuelto una animación. Explícaselo de otra forma.'));
  return {
    code,
    name: ((code.match(/titulo:\s*(.+)/i) || [])[1] || tr('Animación de Claude'))
      .trim()
      .slice(0, 60),
    dur: Math.min(
      60,
      Math.max(3, parseFloat((code.match(/duraci[oó]n:\s*([\d.]+)/i) || [])[1]) || 12),
    ),
  };
}
