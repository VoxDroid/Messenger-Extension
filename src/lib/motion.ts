/**
 * Motion shared by the in-page UI and the settings page. The curves are damped
 * springs: they start quickly and settle without a visible bounce. page.css
 * and the settings page carry the same curves as CSS linear() easings.
 */

function springCurve(zeta: number, omega: number): (t: number) => number {
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const raw = (t: number) =>
    1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
  // Compute settle time lazily on first animation frame instead of at module import.
  let settle: number | null = null;
  return (p: number) => {
    if (!Number.isFinite(p) || p <= 0) return 0;
    if (p >= 1) return 1;
    if (settle === null) {
      let s = 0;
      for (let t = 0; t < 5; t += 0.002) if (Math.abs(1 - raw(t)) > 0.001) s = t;
      settle = s;
    }
    return raw(p * settle);
  };
}

/** Layout moves: a quick start and a soft landing with a 0.5% settle. */
export const spring = springCurve(0.86, 14);

/** Fades and small moves: critically damped, no overshoot. */
export const smooth = springCurve(0.999, 16);

export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && Boolean(matchMedia('(prefers-reduced-motion: reduce)')?.matches);
}

/** A duration that drops to zero when the user asks for reduced motion. */
export function ms(duration: number): number {
  if (reducedMotion() || !Number.isFinite(duration) || duration <= 0) return 0;
  return duration;
}
