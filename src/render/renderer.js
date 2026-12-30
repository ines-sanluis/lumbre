/**
 * WebGL compositor shared by the preview, the projector window and merged layers.
 */
import { state } from '../core/state.js';
import { groupOpacity, isShown } from '../layers/groups.js';
import { hasOwnColor } from '../layers/kinds.js';
import { layerMap } from '../layers/mesh.js';
import { quadAspect } from '../math/geometry.js';
import { blockedAreasMask, drawZoneMask, fitScale } from './masks.js';
import { timingOpacity } from '../show/playback.js';

/** From this much light behind, white content is shown as a shadow. */
const LIT = 0.4;

/**
 * How the black of some content becomes transparent: from which brightness it can be seen,
 * and how fast it becomes solid. What Lumbre draws is light: a halo at 30 % lets 70 % of
 * what is behind through, or it would look like a dark edge. In videos and pictures, dark
 * parts are often things that have to cover what is behind.
 */
function opacityOfLight(src) {
  if (['video', 'image', 'mix', 'gen'].includes(src.kind)) return [0.03, 6];
  if (!hasOwnColor(src) || !src.color) return [0, 1];
  const brightest = Math.max(...[1, 3, 5].map((i) => parseInt(src.color.slice(i, i + 2), 16)));
  return [0, 255 / Math.max(40, brightest)];
}

const isWhitish = (color) =>
  !!color && Math.min(...[1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))) > 165;

/** WebGL compositor. Draws every layer as a warped mesh, back to front, on one canvas. */
export class Renderer {
  constructor(cv) {
    this.canvas = cv;
    const gl = (this.gl = cv.getContext('webgl', {
      alpha: false,
      antialias: true,
      preserveDrawingBuffer: true,
    }));
    if (!gl) throw Error('webgl');
    const sh = (t, s) => {
        const o = gl.createShader(t);
        gl.shaderSource(o, s);
        gl.compileShader(o);
        return o;
      },
      p = (this.p = gl.createProgram());
    gl.attachShader(
      p,
      sh(
        gl.VERTEX_SHADER,
        'attribute vec2 a,u,m;varying vec2 U,M;void main(){U=u;M=m;gl_Position=vec4(a,0.,1.);}',
      ),
    );
    gl.attachShader(
      p,
      sh(
        gl.FRAGMENT_SHADER,
        'precision mediump float;varying vec2 U,M;uniform sampler2D T,K,Z;uniform vec2 s;uniform float o,b;uniform vec4 t,w;uniform float z;uniform vec2 y;void main(){vec2 d=U-.5-w.xy;d.x*=z;float cs=cos(w.w),sn=sin(w.w);d=vec2(d.x*cs+d.y*sn,d.y*cs-d.x*sn)/w.z;d.x/=z;vec2 q=d*s+.5;vec4 c=texture2D(T,q);if(c.a>0.)c.rgb/=c.a;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)c=vec4(0.);float g=max(c.r,max(c.g,c.b)),k=b<.5?clamp((g-y.x)*y.y,0.,1.):(b<1.5?1.:0.),n=o*c.a*texture2D(K,M).r*texture2D(Z,U).r;c.rgb=mix(c.rgb,min(vec3(1.),t.rgb*g*1.08),t.a);gl_FragColor=vec4(c.rgb*n,k*n);}',
      ),
    );
    gl.linkProgram(p);
    gl.useProgram(p);
    this.N = 36;
    const N = this.N,
      ix = [];
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const q = j * (N + 1) + i;
        ix.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1);
      }
    this.ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    this.cnt = ix.length;
    this.vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    ['a', 'u', 'm'].forEach((n, i) => {
      const l = gl.getAttribLocation(p, n);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 24, i * 8);
    });
    gl.uniform1i(gl.getUniformLocation(p, 'T'), 0);
    gl.uniform1i(gl.getUniformLocation(p, 'K'), 1);
    this.uo = gl.getUniformLocation(p, 'o');
    this.ub = gl.getUniformLocation(p, 'b');
    this.us = gl.getUniformLocation(p, 's');
    this.ut = gl.getUniformLocation(p, 't');
    this.uw = gl.getUniformLocation(p, 'w');
    this.uz = gl.getUniformLocation(p, 'z');
    this.uy = gl.getUniformLocation(p, 'y');
    gl.uniform1i(gl.getUniformLocation(p, 'Z'), 2);
    // Without this, the soft edge of a cut-out picture mixes with the black around it.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.tx = new Map();
    /** Which drawing of each line layer is in its texture. */
    this.sent = new Map();
    this.mt = this.tex();
    this.wt = this.tex();
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([255, 255, 255, 255]),
    );
    this.mv = -1;
    this.v = new Float32Array((N + 1) * (N + 1) * 6);
  }
  tex() {
    const gl = this.gl,
      t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [a, b] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    ])
      gl.texParameteri(gl.TEXTURE_2D, a, b);
    return t;
  }
  /** Sends the grid of a layer. `project` takes it from the unit square to the canvas. */
  place(project, map) {
    const { gl, N, v } = this;
    let q = 0;
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const [x, y] = project(i / N, j / N),
          e = map(x, y);
        v[q++] = e[0] * 2 - 1;
        v[q++] = 1 - e[1] * 2;
        v[q++] = i / N;
        v[q++] = j / N;
        v[q++] = x / state.canvasWidth;
        v[q++] = y / state.canvasHeight;
      }
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW);
  }
  /** White light behind everything, except where the wall has to stay dark. */
  drawBackLight(map, level) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.wt);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.wt);
    gl.uniform2f(this.us, 1, 1);
    gl.uniform4f(this.ut, 0, 0, 0, 0);
    gl.uniform4f(this.uw, 0, 0, 1, 0);
    gl.uniform1f(this.uz, 1);
    gl.uniform1f(this.uo, level);
    gl.uniform1f(this.ub, 1);
    this.place((u, v) => [u * state.canvasWidth, v * state.canvasHeight], map);
    gl.drawElements(gl.TRIANGLES, this.cnt, gl.UNSIGNED_SHORT, 0);
  }
  draw(map, gain, items = state.layers, plain = false, backLight = 0) {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!state.canvasWidth || gain <= 0) return;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.mt);
    if (plain) gl.bindTexture(gl.TEXTURE_2D, this.wt);
    else if (this.mv !== state.maskVersion) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, blockedAreasMask());
      this.mv = state.maskVersion;
    }
    gl.activeTexture(gl.TEXTURE0);
    if (backLight > 0) this.drawBackLight(map, backLight);
    const seen = new Set(),
      now = performance.now();
    for (const layer of items) {
      if (!isShown(layer)) continue;
      const vz = timingOpacity(layer);
      if (vz <= 0) continue;
      let zt = this.wt;
      if (layer.poly || layer.round || layer.paint) {
        const k = 'z' + layer.id + '.' + (layer.paintVersion || 0);
        seen.add(k);
        zt = this.tx.get(k);
        if (!zt) {
          zt = this.tex();
          this.tx.set(k, zt);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawZoneMask(layer));
        }
      }
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, zt);
      gl.activeTexture(gl.TEXTURE0);
      const o = layer.old,
        u = !o ? 1 : !layer.ready ? 0 : Math.min(1, (now - (o.at || now)) / 500);
      for (const [src, k] of o && u < 1
        ? [
            [o, 1 - u],
            [layer, u],
          ]
        : [[layer, 1]]) {
        if (
          k <= 0 ||
          (src === layer && !layer.ready) ||
          (src.kind === 'vacia' && (state.live || plain))
        )
          continue;
        const key = layer.id + '|' + src.contentVersion;
        seen.add(key);
        let t = this.tx.get(key);
        const fresh = !t;
        if (!t) {
          t = this.tex();
          this.tx.set(key, t);
        }
        gl.bindTexture(gl.TEXTURE_2D, t);
        // Lines that have not changed since they were sent do not need to be sent again.
        const same = !fresh && src.kind === 'trazo' && this.sent.get(key) === src.drawing;
        if (src.kind === 'video' ? src.el.readyState >= 2 : fresh || src.kind !== 'image') {
          if (!same) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src.el);
          this.sent.set(key, src.drawing);
        } else if (fresh) {
          this.tx.delete(key);
          continue;
        }
        // White light over white light cannot be seen: it is shown as a shadow.
        const isShadow = backLight > LIT && isWhitish(hasOwnColor(src) ? src.color : layer.tint),
          tn = isShadow ? '#000000' : layer.tint && !hasOwnColor(src) ? layer.tint : null;
        gl.uniform4f(
          this.ut,
          ...(tn ? [1, 3, 5].map((q) => parseInt(tn.slice(q, q + 2), 16) / 255) : [0, 0, 0]),
          tn ? 1 : 0,
        );
        const iv = layer.inner || [0, 0, 1, 0];
        gl.uniform4f(this.uw, iv[0], iv[1], iv[2], iv[3]);
        gl.uniform1f(this.uz, quadAspect(layer.quad));
        const fs = fitScale(layer, src);
        gl.uniform2f(this.us, fs[0], fs[1]);
        const project = layerMap(layer);
        if (!project) continue;
        this.place(project, map);
        gl.uniform1f(this.uo, layer.opacity * vz * k * groupOpacity(layer));
        gl.uniform2f(this.uy, ...opacityOfLight(src));
        const blend = { key: 0, over: 1, add: 2 }[src.mode || layer.mode] || 0;
        // Adding light to white changes nothing.
        gl.uniform1f(this.ub, blend === 2 && backLight > LIT ? 0 : blend);
        gl.drawElements(gl.TRIANGLES, this.cnt, gl.UNSIGNED_SHORT, 0);
      }
      if (layer.border && layer.borderCanvas) {
        const key = 'b' + layer.id;
        seen.add(key);
        let t = this.tx.get(key);
        if (!t) {
          t = this.tex();
          this.tx.set(key, t);
        }
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, this.wt);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layer.borderCanvas);
        gl.uniform2f(this.us, 1, 1);
        gl.uniform4f(this.ut, 0, 0, 0, 0);
        gl.uniform4f(this.uw, 0, 0, 1, 0);
        gl.uniform1f(this.uz, 1);
        const project = layerMap(layer);
        if (project) {
          this.place(project, map);
          gl.uniform1f(this.uo, layer.opacity * vz * groupOpacity(layer));
          gl.uniform1f(this.ub, 1);
          gl.drawElements(gl.TRIANGLES, this.cnt, gl.UNSIGNED_SHORT, 0);
        }
      }
    }
    for (const [k, t] of this.tx)
      if (!seen.has(k)) {
        gl.deleteTexture(t);
        this.tx.delete(k);
        this.sent.delete(k);
      }
    this.canvas.style.opacity = gain;
  }
}
