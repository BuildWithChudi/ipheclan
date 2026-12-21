/**
 * The shapes for the admin's theme switch. Each is a list of CSS polygons, all
 * with the same number of points, that the browser tweens between. A polygon
 * is cheap to animate (no filters, no images), so this stays smooth on a
 * phone.
 *
 *  - "dark" creeps: a blob with a dozen uneven tendrils that run ahead of the
 *    body, thicken, and are swallowed as the body catches up.
 *  - "light" bursts: sharp rays that shoot out first, with the disc filling in
 *    behind them.
 */

const POINTS = 180;
const TAU = Math.PI * 2;

// Fixed, so the wipe looks designed, not random, and is the same every time.
const TENDRILS = [0.03, 0.11, 0.19, 0.27, 0.36, 0.44, 0.52, 0.61, 0.69, 0.78, 0.86, 0.94].map((at, i) => ({
  at: at * TAU,
  reach: [0.62, 0.34, 0.8, 0.46, 0.7, 0.3, 0.86, 0.52, 0.38, 0.74, 0.44, 0.58][i],
  width: [0.07, 0.05, 0.06, 0.09, 0.05, 0.08, 0.06, 0.05, 0.09, 0.06, 0.07, 0.05][i],
  lead: [0.0, 0.12, 0.04, 0.18, 0.08, 0.22, 0.02, 0.14, 0.2, 0.06, 0.16, 0.1][i],
}));

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function burst(theta: number, t: number, far: number): number {
  const RAYS = 16;
  const disc = far * 1.08 * easeOut(t);
  // |cos| gives a ray every 360/16 degrees; the power makes them thin.
  const ray = Math.pow(Math.abs(Math.cos((theta + t * 0.5) * (RAYS / 2))), 10);
  const long = Math.floor((theta / TAU) * RAYS) % 2 === 0 ? 1 : 0.6;
  return disc + ray * long * far * 0.9 * Math.sin(Math.PI * Math.min(1, t * 1.25)) * (1 - t * 0.5);
}

/**
 * The dark shape, built as an outline: round the body, and at each tendril
 * walk out along one side, round the tip, and back along the other. Tendrils
 * keep a near-constant width and bend as they go, which is what makes them
 * read as something crawling, not as a star.
 */
const SIDE = 8; // points along each side of a tendril
const ARC = 5; // points on the body between two tendrils
function creepOutline(t: number, far: number): [number, number][] {
  const body = Math.max(0.5, far * 1.1 * easeInOut(t));
  const out: [number, number][] = [];
  const polar = (r: number, a: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
  const ripple = (a: number) => 1 + 0.05 * Math.sin(a * 5 + t * 5) + 0.03 * Math.sin(a * 9 - t * 3);
  TENDRILS.forEach((k, n) => {
    const next = TENDRILS[(n + 1) % TENDRILS.length];
    const gap = (next.at - k.at + TAU) % TAU || TAU;
    const life = clamp01((t - k.lead * 0.45) / 0.7);
    const length = far * (0.35 + k.reach * 0.75) * Math.sin(Math.PI * life) * (1 - t * 0.4);
    const thick = (10 + k.width * 260) * Math.min(1, length / 80) * (1 + t * 1.5);
    const root = Math.min(gap * 0.3, thick / body);
    const bend = (n % 2 ? 1 : -1) * (0.25 + k.lead) * (length / far);
    const centre = (u: number) => {
      const a = k.at + bend * Math.sin(u * Math.PI * 1.4 + n);
      return { a, r: body * ripple(k.at) + u * length };
    };
    const side = (u: number, sign: number): [number, number] => {
      const c = centre(u);
      const half = thick * (0.22 + 0.78 * Math.pow(1 - u, 0.8));
      const [px, py] = polar(c.r, c.a);
      return [px - Math.sin(c.a) * half * sign, py + Math.cos(c.a) * half * sign];
    };
    out.push(polar(body * ripple(k.at), k.at - root));
    for (let i = 1; i <= SIDE; i++) out.push(side(i / (SIDE + 1), -1));
    const tip = centre(1);
    out.push(polar(tip.r, tip.a));
    for (let i = SIDE; i >= 1; i--) out.push(side(i / (SIDE + 1), 1));
    out.push(polar(body * ripple(k.at), k.at + root));
    for (let i = 1; i <= ARC; i++) {
      const a = k.at + root + ((gap - root * 2) * i) / (ARC + 1);
      out.push(polar(body * ripple(a), a));
    }
  });
  return out;
}

/** Polygons from "nothing at (x, y)" to "the whole window". */
export function wipeFrames(mode: "dark" | "light", x: number, y: number, width: number, height: number, steps = 16): string[] {
  const far = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const frames: string[] = [];
  const count = mode === "dark" ? creepOutline(0, far).length : POINTS;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    let pts: [number, number][];
    if (s === steps) {
      // The last frame must cover every corner whatever the shape.
      pts = Array.from({ length: count }, (_, i) => {
        const a = (i / count) * TAU + (mode === "dark" ? TENDRILS[0].at : 0);
        return [Math.cos(a) * far * 1.6, Math.sin(a) * far * 1.6];
      });
    } else if (mode === "dark") {
      pts = creepOutline(t, far);
    } else {
      pts = Array.from({ length: POINTS }, (_, i) => {
        const a = (i / POINTS) * TAU;
        const r = burst(a, t, far);
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
    }
    frames.push(`polygon(${pts.map(([px, py]) => `${(x + px).toFixed(1)}px ${(y + py).toFixed(1)}px`).join(",")})`);
  }
  return frames;
}
