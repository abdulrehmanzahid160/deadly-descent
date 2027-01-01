// Rain on the ground. Roads, runways and pavements all use this: damp asphalt first, then puddles in the hollows, with rings
// where drops fall. How much of a pixel mirrors its surroundings goes into the alpha channel for the film step (film.js).
export const WET = {
  uWet: { value: 0 }, // 0 dry .. 1 soaked. Dries slowly after the rain.
  uRain: { value: 0 }, // How hard it rains now: rings in the puddles.
  uDrip: { value: 0 }, // Seconds, for the rings.
  uFilm: { value: 0 }, // 1 while the film step draws the picture. Otherwise alpha stays as it is.
}
/** Needs `uniform float uWet` before it. */
export const WET_GLSL = /* glsl */`
uniform float uRain, uDrip, uFilm;
float wetHash(vec2 p) { p = fract(p * vec2(.1031, .1113)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 37.); }
float wetNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(wetHash(i), wetHash(i + vec2(1., 0.)), f.x), mix(wetHash(i + vec2(0., 1.)), wetHash(i + 1.), f.x), f.y); }
/** 0..1: standing water. low: how much deeper this spot lies, such as a gutter or a worn wheel track. far: metres from the eye; fine detail there would only flicker. */
float puddleAt(vec2 p, float low, float far) {
  if (uWet < .04) return 0.;
  float n = wetNoise(p * .19) * .58 + wetNoise(p * .67 + 7.) * .29 + mix(wetNoise(p * 2.7 + 3.), .5, smoothstep(14., 40., far)) * .13, edge = mix(1.05, .5, uWet) - low, soft = .0016 * min(far, 90.);
  return smoothstep(edge - soft, edge + .07 + soft, n);
}
/** Slope of the small rings that drops make in standing water. */
vec2 dropRings(vec2 p, float far) {
  vec2 slope = vec2(0.); if (uRain < .03 || far > 24.) return slope;
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (2.3 + float(k) * 1.4) + float(k) * 5.7, c = floor(q); float h = wetHash(c + float(k) * 17.), t = fract(uDrip * (.9 + h * .6) + h * 7.);
    vec2 d = q - c - .5 - (vec2(wetHash(c + 3.1), wetHash(c + 9.7)) - .5) * .45; float r = length(d), w = (r - t * .42) * 30.;
    slope += d / max(r, .02) * sin(w) * exp(-w * w * .09) * (1. - t) * smoothstep(.5, .38, r);
  }
  return slope * uRain * .22 * smoothstep(24., 7., far);
}`
/** Last line of a ground shader. mirror: 0..1. Below zero means "this much mirror"; anything drawn on top lifts it back. */
export const WET_ALPHA = mirror => `if (uFilm > .5) gl_FragColor.a = ${mirror} > .01 ? -8. * (${mirror}) : 1.;`
