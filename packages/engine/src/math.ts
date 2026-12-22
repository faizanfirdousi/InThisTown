/* Arithmetic that gives the same bits in every JavaScript engine.

   ECMAScript only guarantees exact results for + - * / and Math.sqrt. Math.exp, Math.log and
   Math.pow may differ in the last bit between Chrome, Firefox and Safari. In a simulation where
   one tiny difference can flip a decision, that means a shared link would show a different
   history on a different phone. So exp, log and pow are built here from exact operations only,
   using the fdlibm polynomials. */

const LN2_HI = 6.93147180369123816490e-01;
const LN2_LO = 1.90821492927058770002e-10;
const INV_LN2 = 1.44269504088896338700;

function scale2(x: number, k: number): number {
  // Multiplying by two is exact, so a loop is safe. k is small for every value the town uses.
  let n = k;
  while (n > 0) { const s = n > 30 ? 30 : n; x *= 1 << s >>> 0; n -= s; }
  while (n < 0) { const s = n < -30 ? 30 : -n; x /= 1 << s >>> 0; n += s; }
  return x;
}

export function exp(x: number): number {
  if (x !== x) return x;
  if (x > 709.782712893384) return Infinity;
  if (x < -745.1332191019411) return 0;
  const k = Math.floor(x * INV_LN2 + 0.5);
  const hi = x - k * LN2_HI, lo = k * LN2_LO, r = hi - lo, t = r * r;
  const c = r - t * (1.66666666666666019037e-01 + t * (-2.77777777770155933842e-03 + t * (6.61375632143793436117e-05
    + t * (-1.65339022054652515390e-06 + t * 4.13813679705723846039e-08))));
  return scale2(1 - ((lo - (r * c) / (2 - c)) - hi), k);
}

export function log(x: number): number {
  if (x !== x || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return x;
  let k = 0;
  while (x >= 1.4142135623730951) { x /= 2; k++; }
  while (x < 0.7071067811865476) { x *= 2; k--; }
  const f = x - 1, s = f / (2 + f), z = s * s;
  const R = z * (6.666666666666735130e-01 + z * (3.999999999940941908e-01 + z * (2.857142874366239149e-01
    + z * (2.222219843214978396e-01 + z * (1.818357216161805012e-01 + z * (1.531383769920937332e-01 + z * 1.479819860511658591e-01))))));
  const hfsq = 0.5 * f * f;
  return k * LN2_HI - ((hfsq - (s * (hfsq + R) + k * LN2_LO)) - f);
}

/** x to the power y, for x >= 0. Consistent everywhere rather than correct to the last bit. */
export function pow(x: number, y: number): number {
  if (y === 0) return 1;
  if (y === 2) return x * x;
  if (x === 0) return y > 0 ? 0 : Infinity;
  return exp(y * log(x));
}

export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);

/** One chance event in [0, 1), fixed by who, when and what for. There is no hidden random state,
    so two towns with the same seed get the same luck even after their histories diverge. */
export function hash(a: number, b: number, c: number, d: number): number {
  let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f) ^ Math.imul(d + 1, 0x165667b1);
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d);
  x ^= x >>> 12; x = Math.imul(x, 0x297a2d39);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}
