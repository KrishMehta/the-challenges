export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

// The fittings and their shadows share the same ground coordinates.
export const posts = {
  leftFire: [-3.12, 0.43],
  rightFire: [3.08, 6.97],
  leftFlag: [-2.55, -2.19],
  rightFlag: [3.12, 0.86]
} as const;
