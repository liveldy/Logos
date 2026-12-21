/**
 * Pure ESM strict-mode-safe 4-point projective homography solver adapted from
 * MIT-licensed `perspective-transform` (solving the 8x8 DLT system with partial pivoting).
 */
export function computeHomography(
  srcPts: readonly number[], // [x0, y0, x1, y1, x2, y2, x3, y3]
  dstPts: readonly number[], // [u0, v0, u1, v1, u2, v2, u3, v3]
): number[] {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const x = srcPts[i * 2];
    const y = srcPts[i * 2 + 1];
    const u = dstPts[i * 2];
    const v = dstPts[i * 2 + 1];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  // Gaussian elimination with partial pivoting (8x8)
  const n = 8;
  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r += 1) {
      const av = Math.abs(A[r][col]);
      if (av > maxAbs) {
        maxAbs = av;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) {
      return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    }
    if (pivotRow !== col) {
      [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
      [b[col], b[pivotRow]] = [b[pivotRow], b[col]];
    }
    const diag = A[col][col];
    for (let r = col + 1; r < n; r += 1) {
      const factor = A[r][col] / diag;
      if (factor === 0) continue;
      for (let c = col; c < n; c += 1) {
        A[r][c] -= factor * A[col][c];
      }
      b[r] -= factor * b[col];
    }
  }

  const h = new Array<number>(9).fill(0);
  h[8] = 1;
  for (let r = n - 1; r >= 0; r -= 1) {
    let sum = b[r];
    for (let c = r + 1; c < n; c += 1) {
      sum -= A[r][c] * h[c];
    }
    h[r] = sum / A[r][r];
  }
  return h;
}
