/**
 * Small linear algebra: solvers and the transforms fitted to point pairs.
 */

/**
 * Solves A·x = b by Gauss-Jordan elimination with partial pivoting. Returns null if
 * singular.
 */
export function solveLinear(A, b) {
  const n = b.length,
    M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
    if (Math.abs(M[p][i]) < 1e-11) return null;
    [M[i], M[p]] = [M[p], M[i]];
    for (let j = 0; j < n; j++)
      if (j !== i) {
        const f = M[j][i] / M[i][i];
        if (f) for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k];
      }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/** Least-squares solution through the normal equations. */
export function leastSquares(R, y) {
  const n = R[0].length,
    A = [],
    b = [];
  for (let i = 0; i < n; i++) {
    A.push([]);
    b.push(0);
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (const r of R) s += r[i] * r[j];
      A[i].push(s);
    }
    for (let k = 0; k < R.length; k++) b[i] += R[k][i] * y[k];
  }
  return solveLinear(A, b);
}

/**
 * Projective transform that maps `src` points onto `dst` (4 points exact, more = best
 * fit). Returns (x, y) => [x, y, w].
 */
export function homography(src, dst) {
  const R = [],
    y = [];
  src.forEach(([a, b], i) => {
    const [u, v] = dst[i];
    R.push([a, b, 1, 0, 0, 0, -u * a, -u * b]);
    y.push(u);
    R.push([0, 0, 0, a, b, 1, -v * a, -v * b]);
    y.push(v);
  });
  const h = src.length === 4 ? solveLinear(R, y) : leastSquares(R, y);
  return (
    h &&
    ((x, y) => {
      const w = h[6] * x + h[7] * y + 1;
      return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w, w];
    })
  );
}

/** Best affine transform between two sets of 3 or more points. */
export function affineFit(src, dst) {
  const R = src.map((p) => [p[0], p[1], 1]),
    a = leastSquares(
      R,
      dst.map((p) => p[0]),
    ),
    b = leastSquares(
      R,
      dst.map((p) => p[1]),
    );
  return a && b && ((x, y) => [a[0] * x + a[1] * y + a[2], b[0] * x + b[1] * y + b[2], 1]);
}
