/**
 * Kinds of content a layer can show, and what each one allows.
 */
import { DEFAULT_EFFECT_COLOR } from '../effects/effects.js';
import { tr } from '../i18n/index.js';
import { mediaById, mediaName } from '../media/library.js';

/** Built-in effects, in library order. */
export const EFFECT_KINDS = [
  'texto',
  'neon',
  'fuego',
  'nieve',
  'lluvia',
  'tormenta',
  'estrellas',
  'luces',
  'fuegos',
  'confeti',
  'corazones',
  'burbujas',
  'brillo',
  'luciernagas',
  'ojos',
  'hojas',
  'aurora',
  'arcoiris',
  'olas',
  'lava',
  'humo',
  'disco',
  'ecu',
  'espiral',
  'tunel',
  'liso',
];

/** Display name of a layer. */
export const layerName = (layer) =>
  layer.name ||
  (layer.kind === 'trazo' ? tr('Dibujo de luz') : mediaName(mediaById(layer.mediaId)));

/** True for layers that cover the whole photo instead of living in a zone. */
export const coversPhoto = (layer) =>
  !layer.fit &&
  ((EFFECT_KINDS.includes(layer.kind) && layer.kind !== 'texto') ||
    layer.kind === 'trazo' ||
    layer.kind === 'gen');

/** True for content drawn by code instead of loaded from a file. */
export const isGenerated = (layer) => layer.kind !== 'video' && layer.kind !== 'image';

/** True when the content draws in a color of its own; the rest are tinted. */
export const hasOwnColor = (layer) =>
  layer.kind === 'texto' || layer.kind === 'trazo' || !!DEFAULT_EFFECT_COLOR[layer.kind];

/** A zone with nothing to project. */
export const isEmptyZone = (layer) => layer.kind === 'vacia' && !layer.border;

/** Display names of each kind of content. */
export const KIND_NAMES = {
  vacia: 'Vacía',
  neon: 'Contorno de neón',
  fuego: 'Fuego',
  lluvia: 'Lluvia',
  tormenta: 'Tormenta',
  estrellas: 'Noche estrellada',
  confeti: 'Confeti',
  corazones: 'Corazones',
  burbujas: 'Burbujas',
  brillo: 'Purpurina',
  luciernagas: 'Luciérnagas',
  ojos: 'Ojos curiosos',
  hojas: 'Hojas de otoño',
  aurora: 'Aurora boreal',
  arcoiris: 'Arcoíris',
  olas: 'Olas',
  lava: 'Lava',
  humo: 'Humo',
  disco: 'Bola de discoteca',
  ecu: 'Ecualizador',
  espiral: 'Espiral',
  tunel: 'Túnel',
  liso: 'Color liso',
  mix: 'Fusión',
  nieve: 'Nieve',
  luces: 'Luces en los puntos',
  fuegos: 'Fuegos artificiales',
  texto: 'Texto',
  trazo: 'Dibujo de luz',
  gen: 'Animación de Claude',
};
