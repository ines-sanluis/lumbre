/**
 * Data model, written down as JSDoc types. This file has no code: editors use it for
 * hints, and it is the place to look when a field name is not clear.
 *
 * Coordinates are photo pixels unless noted. A Quad is always
 * [topLeft, topRight, bottomRight, bottomLeft].
 *
 * @typedef {[number, number]} Point
 * @typedef {[Point, Point, Point, Point]} Quad
 *
 * @typedef {object} AlignmentPoint  A recognizable spot marked on the photo.
 * @property {number} x
 * @property {number} y
 * @property {number} [groupId]  Set on the points of an added drawing, which only place
 *   that group.
 * @property {?Point} o  Where it falls on the projector (0..1), once aligned.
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
 * @property {Quad} quad  Where it goes on the photo.
 * @property {string} name  Empty to use the name of its content.
 * @property {boolean} on  Visible.
 * @property {boolean} [lock]
 * @property {number} opacity
 * @property {'key'|'over'|'add'} mode  Blending: black is transparent, opaque, or additive.
 * @property {boolean} [blendFixed]  The user chose `mode`, so new content must not change it.
 * @property {number} [groupId]
 * @property {'cover'|'contain'|'stretch'} [fit]  Set on zones. Without it, the layer is as
 *   large as its content or covers the whole photo.
 * @property {[number, number, number, number]} [inner]  Content inside its zone:
 *   offset x, offset y, zoom, rotation in radians.
 * @property {string} [color]  For text, lines and effects with a color of their own.
 * @property {string} [tint]  For everything else.
 * @property {number} [speed]  1 is normal.
 * @property {string} [text]
 * @property {number} [a]  Second of the show at which it appears.
 * @property {number} [b]  Second at which it leaves.
 * @property {Point[]} [poly]  Polygon zones, in 0..1 of the quad.
 * @property {boolean} [round]  Elliptical zones.
 * @property {{w: number, h: number, s: BrushStroke[]}} [paint]  Zones painted by hand.
 * @property {LightStyle} [border]
 * @property {Point[]} [path]  Freehand lines.
 * @property {NodeLine[]} [lines]  Lines made of nodes.
 * @property {'curva'|'recta'|'surco'} [join]  Curve, straight or follow the groove.
 * @property {string} [style]  Line style, as in LightStyle.s.
 * @property {number} [lineWidth]  Fraction of the long side of the photo.
 * @property {boolean} [sharp]  Lines with square ends and pointed corners, not rounded.
 * @property {number} [glow]  Strength of the halo around lines, 0..1. Default 1; with 0, the
 *   light is exactly as wide as `lineWidth`.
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
 * @property {AlignmentPoint[]} [points]  Its own points, while they are not in use.
 * @property {boolean} [lock]
 * @property {number} opacity
 */
export {};
