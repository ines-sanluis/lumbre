/**
 * Data model, written down as JSDoc types. This file has no code: editors use it for
 * hints, and it is the place to look when a field name is not clear.
 *
 * Coordinates are canvas pixels unless noted. The canvas is the projector's screen. A Quad is always
 * [topLeft, topRight, bottomRight, bottomLeft].
 *
 * @typedef {[number, number]} Point
 * @typedef {[Point, Point, Point, Point]} Quad
 *
 * @typedef {object} Mesh  Bends a layer. See layers/mesh.js.
 * @property {number} n  Cells per side.
 * @property {boolean} smooth  Curved between points, instead of straight.
 * @property {Point[]} p  (n + 1)² points by rows, in 0..1 of the quad.
 *
 * @typedef {object} Media  An entry of the library.
 * @property {number|string|null} id  Built-in effects use 'fx:<kind>'. Null means empty.
 * @property {Kind} kind
 * @property {string} [name]
 * @property {Blob} [blob]  Original file.
 * @property {string} [code]  Source of an animation written by Claude.
 * @property {number} [dur]  Loop length in seconds.
 * @property {Layer[]} [parts]  Layers inside a merged piece, in its own pixels.
 *
 * @typedef {'video'|'image'|'gen'|'mix'|'vacia'|'texto'|'trazo'|string} Kind
 *   gen = written by Claude, mix = merged layers, vacia = empty zone, texto = text,
 *   trazo = lines. Any other value is an effect from EFFECT_KINDS. The Spanish values
 *   are stored in saved projects, so do not rename them.
 *
 * @typedef {object} Layer  Something projected: a zone, a picture, a set of lines...
 * @property {number} id
 * @property {Kind} kind
 * @property {number|string|null} mediaId  Library item it shows.
 * @property {Quad} quad  Where it goes on the canvas.
 * @property {Mesh} [mesh]
 * @property {string} name  Empty to use the name of its content.
 * @property {boolean} on  Visible.
 * @property {boolean} [lock]
 * @property {number} opacity
 * @property {'key'|'over'|'add'} mode  Blending: black is transparent, opaque, or additive.
 * @property {boolean} [blendFixed]  The user chose `mode`, so new content must not change it.
 * @property {number} [groupId]
 * @property {'cover'|'contain'|'stretch'} [fit]  Set on zones. Without it, the layer is as
 *   large as its content or covers the whole canvas.
 * @property {[number, number, number, number]} [inner]  Content inside its zone:
 *   offset x, offset y, zoom, rotation in radians.
 * @property {string} [color]  For text, lines and effects with a color of their own.
 * @property {string} [tint]  For everything else.
 * @property {number} [speed]  1 is normal.
 * @property {string} [text]
 * @property {number} [a]  Second of the show at which it appears.
 * @property {number} [b]  Second at which it leaves.
 * @property {{in?: Ramp, loop?: Movement, out?: Ramp, g?: boolean}} [anim]  See
 *   show/animation.js. With `g`, it moves around the center of its group.
 * @property {Point[]} [poly]  Polygon zones, in 0..1 of the quad.
 * @property {boolean} [round]  Elliptical zones.
 * @property {{w: number, h: number, s: BrushStroke[]}} [paint]  Zones painted by hand.
 * @property {LightStyle} [border]
 * @property {Point[]} [path]  Freehand lines.
 * @property {NodeLine[]} [lines]  Lines made of nodes.
 * @property {'curva'|'recta'|'surco'} [join]  Curve, straight or follow the groove.
 * @property {string} [style]  Line style, as in LightStyle.s.
 * @property {number} [lineWidth]  Fraction of the long side of the canvas.
 * @property {boolean} [sharp]  Lines with square ends and pointed corners, not rounded.
 * @property {number} [glow]  Strength of the halo around lines, 0..1. Default 1; with 0, the
 *   light is exactly as wide as `lineWidth`.
 *
 * @typedef {{k: string, d: number}} Ramp  Kind of entrance or exit, and its seconds.
 * @typedef {{k: string}} Movement  Kind of movement.
 *
 * @typedef {object} LightStyle
 * @property {string} c  Color.
 * @property {number} w  Width, relative to the size of the zone.
 * @property {'fija'|'corre'|'dibuja'|'unavez'|'late'|'raya'} s  Still, running light, draws itself
 *   over and over, draws itself once and stays,
 *   pulses or moving dashes.
 *
 * @typedef {object} NodeLine
 * @property {Point[]} n  Nodes.
 * @property {boolean} c  Closed.
 * @property {Point[][]} [s]  Traced segments, when following a groove.
 *
 * @typedef {object} BrushStroke
 * @property {boolean} e  Erases instead of painting.
 * @property {number} r  Radius.
 * @property {Point[]} p
 *
 * @typedef {object} Group
 * @property {number} id
 * @property {string} name
 * @property {boolean} on
 * @property {boolean} open  Expanded in the layer list.
 * @property {boolean} [lock]
 * @property {number} opacity
 */
export {};
