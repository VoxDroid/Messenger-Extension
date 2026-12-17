/**
 * Motion shared by the in-page UI and the settings page. The curves are damped
 * springs: they start quickly and settle without a visible bounce. page.css
 * and the settings page carry the same curves as CSS linear() easings.
 */

function springCurve(zeta: number, omega: number): (t: number) => number {
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const raw = (t: number) =>
    1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
  // Time until the curve stays within 0.1% of the end.
  let settle = 0;
  for (let t = 0; t < 5; t += 0.002) if (Math.abs(1 - raw(t)) > 0.001) settle = t;
  return (p: number) => (!Number.isFinite(p) || p <= 0 ? 0 : p >= 1 ? 1 : raw(p * settle));
}

/** Layout moves: a quick start and a soft landing with a 0.5% settle. */
export const spring = springCurve(0.86, 14);

/** Fades and small moves: critically damped, no overshoot. */
export const smooth = springCurve(0.999, 16);

export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A duration that drops to zero when the user asks for reduced motion. */
export function ms(duration: number): number {
  if (reducedMotion() || !Number.isFinite(duration) || duration <= 0) return 0;
  return duration;
}
