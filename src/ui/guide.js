/**
 * The guide: a few illustrated pages, opened by itself on the first visit, and a list of
 * common problems.
 */
import { $ } from '../core/dom.js';
import { state } from '../core/state.js';
import { tr } from '../i18n/index.js';
import { setStep } from './steps.js';

const SEEN_KEY = 'lumbre-guide';

/** Star used as the example picture, with its top left corner at 0,0. */
const STAR = 'M30 0l8 19 21 2-16 14 5 21-18-11-18 11 5-21L1 21l21-2z';

const loop = (attribute, values, seconds = 6) =>
  `<animate attributeName="${attribute}" dur="${seconds}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.15;.5;.85;1" keySplines=".4 0 .2 1;.4 0 .2 1;.4 0 .2 1;.4 0 .2 1" values="${values}"/>`;

const slide = (values) =>
  `<animateTransform attributeName="transform" type="translate" dur="6s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.15;.5;.85;1" keySplines=".4 0 .2 1;.4 0 .2 1;.4 0 .2 1;.4 0 .2 1" values="${values}"/>`;

/** A laptop, a projector and what it lights up on the wall. */
const scene = (screen, wall) =>
  `<rect class="w" x="300" y="14" width="244" height="172" rx="6"/>
   <path class="beam" d="M262 171L322 38v124z"/>
   <rect class="lit" x="322" y="38" width="200" height="124"/>
   <g transform="translate(322 38)">${wall}</g>
   <rect class="d" x="24" y="52" width="176" height="112" rx="8"/><rect class="sc" x="32" y="60" width="160" height="96"/>
   <path class="d" d="M12 168h200l-10 12H22z"/>
   <g transform="translate(32 60) scale(.8 .774)">${screen}</g>
   <rect class="d" x="232" y="160" width="34" height="22" rx="4"/><circle class="k" cx="262" cy="171" r="4"/>`;

const movingStar = `<g>${slide('20 20;20 20;110 50;110 50;20 20')}<path class="s" d="${STAR}"/></g>`;

const flat = '30,24 170,24 170,100 30,100',
  bent = '14,16 182,34 160,112 38,92';
const corners = [
  ['30', '24', '14', '16'],
  ['170', '24', '182', '34'],
  ['170', '100', '160', '112'],
  ['30', '100', '38', '92'],
];
const fitted = `<polygon class="t" points="${bent}"/><polygon class="q" points="${flat}">${loop('points', `${flat};${flat};${bent};${bent};${flat}`)}</polygon>${corners
  .map(
    ([a, b, c, d]) =>
      `<circle class="h" r="6" cx="${a}" cy="${b}">${loop('cx', `${a};${a};${c};${c};${a}`)}${loop('cy', `${b};${b};${d};${d};${b}`)}</circle>`,
  )
  .join('')}`;

const mesh = () => {
  const line = (p, q) => `<path class="m" d="${p}">${loop('d', `${p};${p};${q};${q};${p}`)}</path>`;
  return `<path class="rock" d="M20 104C24 40 70 12 104 34c26-26 72 0 76 70z"/>
    ${line('M24 100Q24 60 24 24', 'M24 100Q18 62 40 40')}
    ${line('M100 100Q100 60 100 24', 'M100 100Q96 66 102 36')}
    ${line('M176 100Q176 60 176 24', 'M176 100Q180 62 158 36')}
    ${line('M24 24Q62 24 100 24T176 24', 'M40 40Q70 14 102 36T158 36')}
    ${line('M24 62Q62 62 100 62T176 62', 'M25 68Q62 50 98 66T176 66')}
    ${line('M24 100Q62 100 100 100T176 100', 'M24 100Q62 100 100 100T176 100')}`;
};

const show = `<path class="s" d="${STAR}" transform="translate(70 34)">${loop('opacity', '0;0;1;1;0')}</path>
  <path class="n" pathLength="1" d="M14 92c30-50 50 30 84 0s50-40 88-16">${loop('stroke-dashoffset', '1;1;0;0;1')}</path>`;

/** Two bars of a timeline, and the line of the current second going over them. */
const bars = `<rect class="v" x="12" y="30" width="150" height="22" rx="5"/><rect class="s" x="60" y="66" width="118" height="22" rx="5"/><path class="g" d="M0 8v104">${`<animateTransform attributeName="transform" type="translate" dur="6s" repeatCount="indefinite" values="6 0;192 0"/>`}</path>`;

const PAGES = [
  {
    title: () => tr('Lo que ves aquí es lo que sale en la pared'),
    text: () =>
      tr(
        'El rectángulo del centro es la pantalla de tu proyector. Mueves algo en el ordenador y se mueve en la pared.',
      ),
    art: () => scene(movingStar, movingStar),
  },
  {
    title: () => tr('1. Prepara el proyector'),
    text: () =>
      tr(
        'Lumbre abre una ventana aparte. Llévala al proyector y haz clic dentro para que llene la pantalla. Verás una rejilla: su borde es todo lo que puedes iluminar.',
      ),
    art: () => {
      const grid =
        '<path class="g" d="M0 0h200v124H0zM50 0v124M100 0v124M150 0v124M0 41h200M0 83h200"/>';
      return scene(grid, grid);
    },
  },
  {
    title: () => tr('2. Añade lo que quieras proyectar'),
    text: () =>
      tr(
        'Un vídeo, una imagen, un dibujo guardado o un efecto. A la izquierda tienes dos tipos de herramientas: Zonas, huecos que rellenas, y Dibujo, trazos de luz.',
      ),
    art: () => {
      const add = `<path class="s" d="${STAR}" transform="translate(18 34)"/><g>${slide('120 140;120 140;112 38;112 38;120 140')}<rect class="v" width="66" height="44" rx="5"/><path class="k" d="M26 12l18 10-18 10z"/></g>`;
      return scene(add, add);
    },
  },
  {
    title: () => tr('3. Ajústalo a la pared'),
    text: () =>
      tr(
        'Mira la pared, no la pantalla. Arrastra las cuatro esquinas hasta que coincidan con el objeto real. Puedes hacerlo en el ordenador o llevar el ratón a la pared.',
      ),
    art: () => scene(fitted, fitted),
  },
  {
    title: () => tr('Si tiene relieve, usa la malla'),
    text: () =>
      tr(
        'La malla añade puntos por dentro. Mueve solo los que no encajen. Empieza con pocos y añade más si hacen falta.',
      ),
    art: () => scene(mesh(), mesh()),
  },
  {
    title: () => tr('4. Anima cada capa'),
    text: () =>
      tr(
        'Elige cómo entra, cómo se mueve y cómo sale cada cosa. Abajo tienes la línea de tiempo: arrastra una barra para decidir cuándo aparece y sus bordes para que dure más o menos.',
      ),
    art: () => scene(bars, show),
  },
  {
    title: () => tr('5. Función'),
    text: () =>
      tr(
        'Desaparecen los puntos y las líneas de ayuda, y queda solo tu proyección. Desde ahí la empiezas de cero, apagas la luz o cambias de escena.',
      ),
    art: () => scene(show, show),
  },
  { title: () => tr('Si algo no va'), problems: true },
];

/** Common problems and their solutions. */
const problems = () => [
  [
    tr('No sale nada en la pared'),
    tr(
      'Comprueba en el paso 1 que las tres casillas están marcadas. En Función, mira que la luz no esté apagada (tecla B). El negro no proyecta luz.',
    ),
  ],
  [
    tr('En la pared veo mi escritorio'),
    tr(
      'El proyector funciona, pero la ventana de Lumbre sigue en tu ordenador. Arrástrala hasta que salga por el lado del proyector y haz clic dentro.',
    ),
  ],
  [
    tr('Al poner la pantalla completa se me apaga la otra pantalla'),
    tr(
      'Pasa en Mac con un ajuste desactivado. En Ajustes del Sistema, Escritorio y Dock, activa «Las pantallas tienen espacios separados», cierra la sesión y vuelve a entrar.',
    ),
  ],
  [
    tr('No encuentro la ventana del proyector'),
    tr(
      'Puede estar detrás de otra. Ciérrala con el botón del paso 1 y ábrela de nuevo: tu trabajo no se pierde. Si Chrome está a pantalla completa, sal antes.',
    ),
  ],
  [
    tr('Se ve más pequeño que la pantalla del proyector'),
    tr(
      'Falta la pantalla completa: haz clic en la ventana del proyector y pulsa F. Si se cortan los bordes, busca «overscan» en el menú del proyector y ponlo a 0.',
    ),
  ],
  [
    tr('Se ha movido el proyector y ya no encaja nada'),
    tr(
      'En Ajustar, pulsa Cmd + A (Ctrl + A en Windows) para elegirlo todo y recoloca las cuatro esquinas a la vez.',
    ),
  ],
  [
    tr('Mis líneas negras no se ven'),
    tr('Un proyector no puede proyectar negro. Usa blanco o un color vivo.'),
  ],
  [
    tr('Lo he estropeado'),
    tr('Cmd + Z deshace paso a paso. En Ajustar, Enderezar quita la deformación.'),
  ],
];

let page = 0;

function renderGuide() {
  const { title, text, art, problems: isList } = PAGES[page];
  $('#ht').textContent = title();
  $('#hp').hidden = $('#ha').hidden = !!isList;
  $('#hq').hidden = !isList;
  if (isList) {
    $('#hq').textContent = '';
    for (const [question, answer] of problems()) {
      const item = document.createElement('details'),
        summary = document.createElement('summary'),
        p = document.createElement('p');
      summary.textContent = question;
      p.textContent = answer;
      item.append(summary, p);
      $('#hq').append(item);
    }
  } else {
    $('#hp').textContent = text();
    $('#ha').innerHTML = `<svg viewBox="0 0 560 200" aria-hidden="true">${art()}</svg>`;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const svg = $('#ha svg');
      svg.setCurrentTime(4);
      svg.pauseAnimations();
    }
  }
  $('#hd').innerHTML = PAGES.map((_, i) => `<i class="${i === page ? 'on' : ''}"></i>`).join('');
  $('#hback').style.visibility = page ? 'visible' : 'hidden';
  const last = page === PAGES.length - 1;
  $('#hnext').textContent = last ? tr('Cerrar') : tr('Siguiente');
  $('#hfix').hidden = last;
}

/** Opens the guide on a page. */
export function openGuide(at = 0) {
  page = at;
  renderGuide();
  if (!$('#help').open) $('#help').showModal();
}

/** Page of the guide about each step. */
const PAGE_OF_STEP = { projector: 1, add: 2, fit: 3, animate: 5, show: 6 };

/** Opens the guide if this browser has never seen it. */
export function openGuideOnFirstVisit() {
  try {
    if (localStorage.getItem(SEEN_KEY)) return;
  } catch (e) {
    return;
  }
  openGuide();
}

/** Connects the controls of this module. Called once at start-up. */
export function init() {
  const dialog = $('#help');
  $('#hopen').onclick = () => openGuide();
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-guide]')) openGuide(PAGE_OF_STEP[state.step]);
  });
  $('#hback').onclick = () => {
    page--;
    renderGuide();
  };
  $('#hnext').onclick = () => {
    if (page === PAGES.length - 1) return dialog.close();
    page++;
    renderGuide();
  };
  $('#hfix').onclick = () => openGuide(PAGES.length - 1);
  $('#hx').onclick = () => dialog.close();
  dialog.onclick = (event) => event.target === dialog && dialog.close();
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' && page < PAGES.length - 1) page++;
    else if (event.key === 'ArrowLeft' && page) page--;
    else return;
    renderGuide();
  });
  dialog.addEventListener('close', () => {
    $('#ha').textContent = '';
    try {
      const first = !localStorage.getItem(SEEN_KEY);
      localStorage.setItem(SEEN_KEY, '1');
      if (first && !state.layers.length) setStep('projector');
    } catch (e) {
      // Without storage, the guide simply opens again next time.
    }
  });
}
