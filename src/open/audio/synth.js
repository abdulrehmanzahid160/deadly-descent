// Everything that is heard is computed here once, as plain sample arrays. No Web Audio, so it also runs in Node.
import { clamp, lerp, seeded, smoothstep } from '../core/noise.js'
import { ENGINES } from './curves.js'

export const RATE = 44100
const TAU = Math.PI * 2
const make = seconds => new Float32Array(Math.round(seconds * RATE))

/** Standard biquad. With `loop` it runs twice, so the filter's memory at the end matches the start and the loop has no seam. */
function filter(x, type, hz, q = .707, loop = false) {
  const w = TAU * hz / RATE, cos = Math.cos(w), alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha
  const b = type === 'low' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : type === 'high' ? [(1 + cos) / 2, -1 - cos, (1 + cos) / 2] : [alpha, 0, -alpha]
  const [b0, b1, b2] = b.map(v => v / a0), a1 = -2 * cos / a0, a2 = (1 - alpha) / a0, out = new Float32Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let pass = loop ? 0 : 1; pass < 2; pass++) {
    for (let i = 0; i < x.length; i++) {
      const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y; out[i] = y
    }
  }
  return out
}
function white(length, random) { const x = new Float32Array(length); for (let i = 0; i < length; i++) x[i] = random() * 2 - 1; return x }
export const rms = x => { let sum = 0; for (const v of x) sum += v * v; return Math.sqrt(sum / x.length) }
export const peak = x => { let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); return top }
function centre(x) { let sum = 0; for (const v of x) sum += v; sum /= x.length; for (let i = 0; i < x.length; i++) x[i] -= sum; return x }
function scale(x, k) { for (let i = 0; i < x.length; i++) x[i] *= k; return x }
const toRms = (x, level) => scale(centre(x), level / (rms(x) || 1))
/** Finish a one-shot: set its peak and round off both ends, so that it can never click. */
function finish(x, level = 1, attack = .0015, release = .02) {
  const a = attack * RATE, r = release * RATE
  for (let i = 0; i < x.length; i++) x[i] *= Math.min(1, i / a, (x.length - 1 - i) / r)
  return scale(x, level / (peak(x) || 1))
}
/** Smooth random curve in 0..1 with `points` values over the whole array; it wraps. */
function wander(length, points, random) {
  const p = Array.from({ length: points }, random), x = new Float32Array(length)
  for (let i = 0; i < length; i++) { const u = i / length * points, k = Math.floor(u); x[i] = lerp(p[k % points], p[(k + 1) % points], smoothstep(0, 1, u - k)) }
  return x
}
/** Struck object: decaying sines, [Hz, level, decay in seconds]. */
function ring(out, at, partials, attack = .001) {
  const from = Math.round(at * RATE)
  for (const [hz, level, decay] of partials) {
    const n = Math.min(out.length - from, Math.round(decay * 7 * RATE))
    for (let i = 0; i < n; i++) { const t = i / RATE; out[from + i] += Math.sin(TAU * hz * t) * level * Math.exp(-t / decay) * Math.min(1, t / attack) }
  }
}
/** Decaying noise with its own colour. */
function puff(out, at, level, decay, random, type, hz, q, attack = .001) {
  const from = Math.round(at * RATE), n = Math.min(out.length - from, Math.round(decay * 7 * RATE))
  if (n <= 0) return
  const x = filter(white(n, random), type, hz, q)
  for (let i = 0; i < n; i++) { const t = i / RATE; out[from + i] += x[i] * level * Math.exp(-t / decay) * Math.min(1, t / attack) }
}
/** Noise through a band-pass whose centre moves. */
function sweep(seconds, random, hzAt, levelAt, damping) {
  const out = make(seconds)
  let low = 0, band = 0
  for (let i = 0; i < out.length; i++) {
    const u = i / out.length, f = 2 * Math.sin(Math.PI * hzAt(u) / RATE)
    low += f * band; band += f * (random() * 2 - 1 - low - damping * band); out[i] = band * levelAt(u)
  }
  return out
}

// ---- Loops --------------------------------------------------------------------------------------------------------
/** Many engine cycles of exhaust pulses, each slightly different, recorded at one speed. Playback rate then sets the revs. */
export function engineLoop(type, layer, seed = 5) {
  if (type === 'jet') {
    const random = seeded(seed + 173), x = white(RATE * 3, random)
    const roar = filter(x, 'low', 420, .65, true), wash = filter(x, 'low', 5100, .55, true)
    for (let i = 0; i < x.length; i++) x[i] = roar[i] * 2.4 + wash[i] * .85
    return toRms(filter(x, 'high', 70, .65, true), .2)
  }
  const spec = ENGINES[type], random = seeded(seed + type.length * 31 + layer), [rpm, cycles] = spec.layers[layer]
  const length = Math.round(cycles * 120 / rpm * RATE), cycle = length / cycles, out = new Float32Array(length)
  const hiss = filter(white(length, random), 'low', 3600, .6, true)
  const pulse = (at, amp, width, rasp) => {
    const start = at * cycle, w = width * cycle, from = Math.ceil(start), n = Math.ceil(w * 10)
    for (let i = 0; i < n; i++) {
      // Fast rise and slower fall, like the pressure when a valve opens. The gas behind it is turbulent, hence the noise.
      const u = (from + i - start) / w, e = u * Math.sqrt(u) * Math.exp(-u) * 1.7, j = ((from + i) % length + length) % length
      out[j] += amp * (e + rasp * e * hiss[j] * 3)
    }
  }
  for (let c = 0; c < cycles; c++) {
    for (const p of spec.pulses) {
      const at = c + p.at + (random() - .5) * spec.jitter, amp = p.amp * (1 + (random() - .5) * spec.uneven)
      pulse(at, amp, spec.width[layer] * p.width, spec.rasp)
      // The back of a rotor pulse goes negative: a slap rather than a push.
      if (spec.swish) { pulse(at + spec.width[layer] * 2.6, -amp * .7, spec.width[layer] * 1.3, 0); swish(at, amp * spec.swish) }
      if (spec.knock) knock(at, amp * spec.knock)
    }
    for (let b = 0; b < (spec.blades || 0); b++) pulse(c + b / spec.blades + .03, .8, .02, .5)
  }
  function swish(at, level) {
    const from = Math.round((at - .05) * cycle), n = Math.round(cycle * .16)
    for (let i = 0; i < n; i++) { const j = ((from + i) % length + length) % length; out[j] += hiss[j] * level * Math.sin(Math.PI * i / n) ** 2 }
  }
  // Diesel fuel lights all at once: a short, hard ring in the block with every stroke.
  function knock(at, level) {
    const from = Math.round(at * cycle), hz = 1150 + random() * 850, amp = level * (.5 + random() * .7)
    for (let i = 0; i < 380; i++) { const j = ((from + i) % length + length) % length, t = i / RATE; out[j] += amp * Math.sin(TAU * hz * t) * Math.exp(-t / .0016) * Math.min(1, i / 12) }
  }
  if (spec.tail) { const turns = Math.round(spec.tail * length / RATE); for (let i = 0; i < length; i++) { const a = TAU * turns * i / length; out[i] += .05 * Math.sin(a) + .035 * Math.sin(a * 2) + .02 * Math.sin(a * 4) } }
  return toRms(out, .2)
}
/** Pink-ish noise: white with its highs rolled off gently. */
function noiseLoop(random) {
  const x = white(RATE * 5, random), a = filter(x, 'low', 220, .5, true), b = filter(x, 'low', 1400, .5, true)
  for (let i = 0; i < x.length; i++) x[i] = a[i] * 3.2 + b[i] * 1.2 + x[i] * .22
  return toRms(filter(x, 'high', 55, .6, true), .2) // Deeper rumble only eats headroom.
}
function grains(seconds, perSecond, random, hz, decay) {
  const out = make(seconds)
  for (let g = 0; g < seconds * perSecond; g++) {
    const from = Math.floor(random() * out.length), f = lerp(hz[0], hz[1], random() ** 1.6), d = lerp(decay[0], decay[1], random()) * RATE, level = random() ** 3, n = Math.round(d * 6), phase = random() * TAU
    for (let i = 0; i < n; i++) out[(from + i) % out.length] += level * Math.sin(phase + TAU * f * i / RATE) * Math.exp(-i / d) * Math.min(1, i / 14)
  }
  return out
}
function gravelLoop(random) {
  const out = grains(3, 420, random, [500, 4200], [.0012, .005]), low = filter(white(out.length, random), 'low', 320, .6, true)
  for (let i = 0; i < out.length; i++) out[i] += low[i] * .8
  return toRms(out, .2)
}
/** Rubber sticking and slipping: a few unsteady tones over scrubbing noise, kept low and soft so it does not pierce. */
function squealLoop(random) {
  const out = make(3), n = out.length, scrub = filter(white(n, random), 'band', 1250, .8, true), rough = wander(n, 210, random)
  for (const [hz, level] of [[640, .5], [815, 1], [1090, .55], [1660, .16]]) {
    const drift = wander(n, 26, random), shiver = wander(n, 150, random), swell = wander(n, 17, random), phase = new Float64Array(n)
    let p = 0
    for (let i = 0; i < n; i++) { p += hz * (1 + (drift[i] - .5) * .07 + (shiver[i] - .5) * .035) / RATE; phase[i] = p }
    const fix = (Math.round(p) - p) / n // Whole turns only, or the loop would click.
    for (let i = 0; i < n; i++) { const a = TAU * (phase[i] + fix * i); out[i] += (Math.sin(a) + .28 * Math.sin(2 * a) + .1 * Math.sin(3 * a)) * level * (.35 + .65 * swell[i]) * (.65 + .35 * rough[i]) }
  }
  for (let i = 0; i < n; i++) out[i] += scrub[i] * 1.1
  return toRms(out, .2)
}
function scrapeLoop(random) {
  const source = grains(1.7, 900, random, [300, 3000], [.0006, .002]), n = source.length, out = new Float32Array(n), press = wander(n, 34, random)
  for (const [hz, level] of [[410, .8], [735, 1], [1270, .8], [1910, .5], [2840, .28]]) { const x = filter(source, 'band', hz, 14, true); for (let i = 0; i < n; i++) out[i] += x[i] * level }
  for (let i = 0; i < n; i++) out[i] = (out[i] + source[i] * .22) * (.35 + .65 * press[i])
  return toRms(out, .2)
}
/** Unburnt fuel popping in the exhaust after lifting off: loose clusters, never a steady rattle. */
function crackleLoop(random) {
  const out = make(4), colour = filter(white(out.length, random), 'low', 1700, .7, true)
  for (let at = .02; at < 3.95; at += random() < .6 ? .028 + random() * .05 : .1 + random() * .24) {
    const from = Math.floor(at * RATE), level = .25 + random() ** 2, hz = 130 + random() * 170, d = (.004 + random() * .009) * RATE
    for (let i = 0; i < d * 6; i++) { const j = (from + i) % out.length; out[j] += level * Math.exp(-i / d) * Math.min(1, i / 20) * (colour[j] * 2.4 + Math.sin(TAU * hz * i / RATE) * .8) }
  }
  return toRms(out, .2)
}
/** Three field crickets, left, right and far. Their chirps divide the loop evenly, so it repeats without a gap. */
function cricketLoop(random) {
  const seconds = 6, left = make(seconds), right = make(seconds)
  for (const [hz, chirps, notes, gain, pan] of [[4180, 11, 3, 1, .25], [4420, 9, 4, .7, .85], [3920, 13, 3, .35, .5]]) {
    for (let c = 0; c < chirps; c++) {
      const start = (c + random() * .16) * seconds / chirps, strength = gain * (.8 + random() * .2)
      for (let k = 0; k < notes; k++) {
        const from = Math.floor((start + k * .031) * RATE), n = Math.floor(.019 * RATE)
        for (let i = 0; i < n; i++) { const v = Math.sin(TAU * hz * i / RATE) * Math.sin(Math.PI * i / n) ** 2 * strength, j = (from + i) % left.length; left[j] += v * Math.cos(pan * Math.PI / 2); right[j] += v * Math.sin(pan * Math.PI / 2) }
      }
    }
  }
  return [left, right].map(x => scale(x, .3))
}

// ---- One-shots ----------------------------------------------------------------------------------------------------
function crash(random, size) {
  const out = make(.5 + size * 1.1)
  ring(out, 0, [[52 + random() * 12, 1, .09 + size * .05], [96, .8, .06], [171, .7, .045], [305, .4, .03]], .002)
  puff(out, 0, 2.4, .03 + size * .035, random, 'low', 500 + size * 900, .7, .002)
  // Sheet metal folds in several quick blows rather than one.
  for (let k = 0, at = 0; k < 2 + size * 6; k++, at += .012 + random() * .045) {
    const level = (.15 + size * .4) * Math.exp(-at * 6)
    ring(out, at, Array.from({ length: 6 }, () => [240 + random() ** 1.5 * 2100, level * (.12 + random() * .28), .015 + random() * .05 * (1 + size)]))
    puff(out, at, level * .9, .02 + random() * .03, random, 'band', 700 + random() * 1300, .7)
  }
  if (size > .5) {
    for (let k = 0; k < 34; k++) ring(out, .05 + random() ** 1.7 * .8, [[2700 + random() * 3600, .035 + random() * .06, .008 + random() * .03]])
    puff(out, .05, .22, .16, random, 'band', 2600, .6, .02)
  }
  return finish(out)
}
function horn() {
  const out = make(.62)
  // Two notes a third apart. Harmonics fade quickly, for a trumpet horn rather than a buzzer.
  for (const [hz, level] of [[415, 1], [523, .85]]) for (let k = 1; k <= 9; k++) {
    const a = level * Math.exp(-(((k * hz - 900) / 1100) ** 2)) + level * .12 / k
    for (let i = 0; i < out.length; i++) { const t = i / RATE; out[i] += a * Math.sin(TAU * hz * k * t * (1 - .012 * Math.exp(-t * 60)) + k) }
  }
  return finish(out, 1, .018, .09)
}
function door(random) {
  const out = make(.42)
  puff(out, 0, .3, .006, random, 'band', 2100, 1.2); ring(out, .002, [[1450, .1, .008], [890, .12, .01]])
  ring(out, .05, [[74, .8, .06], [121, .8, .045], [212, .6, .03], [390, .35, .02]], .003)
  puff(out, .05, 1.1, .022, random, 'low', 620, .7, .002); puff(out, .072, .22, .007, random, 'band', 1700, 1)
  return finish(out)
}
function engineStart(random) {
  const out = make(1.05), noise = filter(white(out.length, random), 'band', 1100, .7)
  let a = 0
  for (let i = 0; i < out.length; i++) {
    // The starter slows each time a cylinder comes up on compression.
    const t = i / RATE, labour = .5 + .5 * Math.sin(TAU * 8.6 * t - 1.2), hold = smoothstep(0, .03, t) * (1 - smoothstep(.55, .66, t))
    a += (165 - labour * 38) / RATE
    const tone = Math.sin(TAU * a) + .5 * Math.sin(TAU * a * 2) + .32 * Math.sin(TAU * a * 5.02) + .16 * Math.sin(TAU * a * 7.03)
    out[i] = hold * (tone * .2 * (.55 + .45 * labour) + noise[i] * (.35 + labour * .5))
  }
  ring(out, 0, [[520, .22, .01], [1240, .12, .008]])
  for (let k = 0; k < 6; k++) { const at = .55 + k * .042; ring(out, at, [[70 + k * 6, .55 * Math.exp(-k * .22), .03], [148, .35 * Math.exp(-k * .22), .022]], .004); puff(out, at, .7 * Math.exp(-k * .25), .018, random, 'low', 900, .7, .003) }
  return finish(out, 1, .004, .15)
}
/** Turbine light-up: igniters ticking under a rising whistle. */
function turbineStart(random) {
  const out = sweep(2.4, random, u => 300 + 1900 * u * u, u => .9 * smoothstep(0, .5, u) * (1 - smoothstep(.7, 1, u)), .5)
  let a = 0
  for (let i = 0; i < out.length; i++) { const u = i / out.length; a += (240 + 1500 * u ** 1.5) / RATE; out[i] += .1 * (Math.sin(TAU * a) + .3 * Math.sin(TAU * 2 * a)) * smoothstep(0, .3, u) * (1 - smoothstep(.65, 1, u)) }
  for (let k = 0; k < 9; k++) ring(out, .06 + k * .13, [[1900, .1, .004], [820, .1, .006]])
  return finish(out, 1, .02, .3)
}
function splash(random) {
  const out = sweep(1.3, random, u => 2300 * Math.exp(-u * 2.6) + 260, u => Math.min(1, u * 30) * Math.exp(-u * 4.2), .9)
  ring(out, 0, [[64, .9, .09], [112, .5, .06]], .006)
  for (let k = 0; k < 26; k++) { const at = .12 + random() ** 1.4 * .85, hz = 380 + random() * 900, n = Math.round(.03 * RATE), from = Math.round(at * RATE); for (let i = 0; i < n && from + i < out.length; i++) out[from + i] += .13 * (1 - at) * Math.sin(TAU * hz * (i / RATE) * (1 + i / n * .5)) * Math.sin(Math.PI * i / n) }
  return finish(out, 1, .004, .15)
}
const bell = (hz, level, decay) => [[hz, level, decay], [hz * 2.01, level * .32, decay * .55], [hz * 3.02, level * .1, decay * .3]]
function cash(random) {
  const out = make(.75)
  puff(out, 0, .16, .008, random, 'band', 2600, 1); ring(out, .02, bell(1318, .5, .07), .002); ring(out, .1, bell(1976, .7, .14), .002)
  return finish(out, 1, .001, .1)
}
function click(random) { const out = make(.07); ring(out, 0, [[1050, .7, .008], [1720, .22, .005]]); puff(out, 0, .12, .003, random, 'band', 2400, 1); return finish(out, 1, .0008, .01) }
/** A soft chord line for the two endings of a chase. */
function tune(notes, seconds, decay, mellow) {
  const out = make(seconds)
  for (const [at, midi, level] of notes) {
    const hz = 440 * 2 ** ((midi - 69) / 12)
    ring(out, at, [[hz, level, decay], [hz * 1.004, level * .6, decay], [hz * 2, level * .38 * mellow, decay * .6], [hz * 3, level * .2 * mellow, decay * .4], [hz * 4, level * .08 * mellow, decay * .3]], .012)
  }
  return finish(out, 1, .005, .25)
}
const busted = () => tune([[0, 57, .8], [0, 60, .6], [.24, 55, .8], [.24, 58, .6], [.5, 50, 1], [.5, 53, .8], [.5, 38, .7]], 1.9, .32, 1.3)
const escaped = () => tune([[0, 67, .6], [.11, 72, .6], [.22, 76, .65], [.36, 79, .8], [.36, 60, .5], [.36, 72, .4]], 1.7, .3, .7)
const whoosh = random => finish(sweep(.62, random, u => lerp(1150, 380, smoothstep(.25, .75, u)), u => Math.sin(Math.PI * u ** .8) ** 2.4, .8), 1, .01, .06)
/** Two-tone klaxon of the war room. */
function alarm() {
  const out = make(1.5)
  for (const [from, hz] of [[0, 370], [.75, 296]]) for (let k = 1; k <= 7; k++) for (let i = 0, n = Math.floor(.7 * RATE), at = Math.floor(from * RATE); i < n; i++) {
    const t = i / RATE, a = Math.min(1, t * 30) * Math.min(1, (.7 - t) * 18) * (k % 2 ? 1 : .55) / k ** .8
    out[at + i] += a * Math.sin(TAU * hz * k * t)
  }
  return finish(out, 1, .01, .05)
}
/** A big rocket motor: it lights, roars and climbs away. */
function rocket(random) {
  const seconds = 9, out = make(seconds), low = filter(white(out.length, random), 'low', 210, .7), mid = filter(white(out.length, random), 'band', 620, .5)
  for (let i = 0; i < out.length; i++) { const t = i / RATE, up = smoothstep(0, .7, t), away = 1 - smoothstep(3.5, seconds, t); out[i] = up * away * (low[i] * 2.6 + mid[i] * .9 * (.75 + .25 * Math.sin(t * 61 + Math.sin(t * 23) * 2)) * (1 - .6 * smoothstep(2, 6, t))) }
  return finish(out, 1, .05, .8)
}
/** Far away and very large: a sharp front, then a long rolling echo. */
function boom(random) {
  const seconds = 7, out = make(seconds), low = filter(white(out.length, random), 'low', 120, .8)
  for (let i = 0; i < out.length; i++) { const t = i / RATE; out[i] = low[i] * 3.4 * (Math.exp(-t * 1.1) + .35 * Math.exp(-(((t - 1.5) / .5) ** 2)) + .22 * Math.exp(-(((t - 3) / .8) ** 2))) }
  ring(out, 0, [[31, 1.6, .5], [47, 1.1, .35], [68, .7, .2]], .004); puff(out, 0, 1.6, .06, random, 'low', 900, .7, .002)
  return finish(out, 1, .003, 1)
}
/** A big gun close by: a crack that hurts, the blow in the chest, then the echo running round the valley. */
function cannon(random) {
  const seconds = 3.4, out = make(seconds), low = filter(white(out.length, random), 'low', 190, .8), mid = filter(white(out.length, random), 'band', 900, .6)
  for (let i = 0; i < out.length; i++) { const t = i / RATE; out[i] = low[i] * 3.6 * (Math.exp(-t * 4.2) + .3 * Math.exp(-(((t - .62) / .2) ** 2)) + .16 * Math.exp(-(((t - 1.5) / .4) ** 2))) + mid[i] * 1.5 * Math.exp(-t * 17) }
  ring(out, 0, [[38, 1.9, .28], [57, 1.3, .2], [91, .8, .09]], .001); puff(out, 0, 2, .012, random, 'high', 1500, .7, .0006); puff(out, .24, .35, .03, random, 'band', 2300, 1.4, .004) // The breech opens.
  return finish(out, 1, .0008, .6)
}
/** Something solid comes apart: one blow, then the pieces landing. low and high: how heavy and how bright it sounds. */
function breaking(random, { seconds, low, hz, q = .9, kind = 'band', bits, spread, grain, blow = 1, bright = null }) {
  const out = make(seconds)
  ring(out, 0, [[low, blow, .07], [low * 1.7, blow * .5, .045]], .002); puff(out, 0, 1.1, .03, random, kind, hz, q, .001)
  for (let k = 0; k < bits; k++) {
    const u = random() ** 1.7, at = .012 + u * spread, loud = (1 - u * .75) * (.18 + random() * .5), tone = hz * (.55 + random() * 1.1); puff(out, at, loud, grain * (.6 + random()), random, 'band', tone, q * 1.6, .0008)
    if (bright && random() < bright.share) ring(out, at, [[bright.hz * (.7 + random() * .9), loud * .5, bright.decay * (.5 + random())], [bright.hz * (1.6 + random()), loud * .22, bright.decay * .5]], .0006)
  }
  return finish(out, 1, .0008, .15)
}
function beep() { const out = make(.16); ring(out, 0, [[1240, .6, .06], [2480, .16, .03]], .002); return finish(out, 1, .002, .04) }
/** The lift: doors, a motor humming down, a stop and a soft bell. */
function lift(random) {
  const out = make(3.2); let a = 0
  puff(out, .02, .5, .05, random, 'low', 700, .7, .01)
  for (let i = 0; i < out.length; i++) { const t = i / RATE, on = smoothstep(.35, .7, t) * (1 - smoothstep(2.2, 2.5, t)); a += (58 + 14 * on) / RATE; out[i] += on * .3 * (Math.sin(TAU * a) + .5 * Math.sin(TAU * 2.01 * a) + .2 * Math.sin(TAU * 4.98 * a)) }
  ring(out, 2.5, [[90, .6, .06], [180, .3, .04]], .003); ring(out, 2.62, bell(1046, .4, .25), .002)
  return finish(out, 1, .01, .2)
}
/** A shell opening overhead: a hard thump, then the echo from the mountains. */
function firework(random) {
  const seconds = 2.6, out = make(seconds), low = filter(white(out.length, random), 'low', 340, .7)
  for (let i = 0; i < out.length; i++) { const t = i / RATE; out[i] = low[i] * 2.6 * (Math.exp(-t * 9) + .2 * Math.exp(-(((t - .55) / .16) ** 2)) + .1 * Math.exp(-(((t - 1.2) / .3) ** 2))) }
  ring(out, 0, [[58, 1.3, .1], [92, .7, .06]], .002); puff(out, 0, 1, .02, random, 'low', 1600, .7, .001)
  return finish(out, 1, .002, .5)
}
/** Hundreds of small cracks. */
function sparkle(random) {
  const out = make(2.2)
  for (let k = 0; k < 260; k++) { const at = .15 + random() * 1.7; puff(out, at, (.25 + random() * .7) * Math.sin(Math.PI * Math.min(1, at / 1.9)), .0015 + random() * .002, random, 'band', 2400 + random() * 3000, .8) }
  return finish(out, 1, .01, .2)
}
function thump(random) { const out = make(.5); ring(out, 0, [[64, 1, .07], [101, .5, .04]], .003); puff(out, 0, .9, .03, random, 'low', 500, .7, .002); return finish(out, 1, .002, .1) }
/** A fast jet passes low: a rising hiss, then the roar behind it that drops in pitch. */
function flyby(random) {
  const seconds = 6.5, out = make(seconds), high = sweep(seconds, random, u => 2600 - 1900 * smoothstep(.36, .5, u), u => .5 * smoothstep(0, .42, u) ** 3 * (1 - smoothstep(.42, .7, u)), .7), low = sweep(seconds, random, u => 520 - 330 * smoothstep(.4, .75, u), u => smoothstep(.2, .46, u) ** 2 * (1 - smoothstep(.5, 1, u)), .5), deep = filter(white(out.length, random), 'low', 170, .7)
  for (let i = 0; i < out.length; i++) { const u = i / out.length; out[i] = high[i] + low[i] * 2 + deep[i] * 2.2 * smoothstep(.36, .5, u) * (1 - smoothstep(.55, 1, u)) * (.8 + .2 * Math.sin(u * 420)) }
  return finish(out, 1, .05, .6)
}
/** Many pairs of hands, each with its own beat. */
function applause(random, seconds = 5.5) {
  const out = make(seconds)
  for (let p = 0; p < 46; p++) {
    const every = .17 + random() * .12, near = .15 + random() ** 2 * .85, hz = 900 + random() * 1500, from = random() * .5, to = seconds - .4 - random() * 1.6
    for (let at = from; at < to; at += every * (.9 + random() * .2)) puff(out, at, near * (.7 + random() * .5), .004 + random() * .004, random, 'band', hz, .9)
  }
  return finish(out, 1, .15, 1)
}
/** Voices: a buzzing source through two mouth resonances, sliding up and down again. */
function cheer(random) {
  const seconds = 3.4, out = applause(random, seconds); scale(out, .1)
  for (let v = 0; v < 22; v++) {
    const base = (random() < .5 ? 150 : 250) * (.85 + random() * .5), start = random() * .7, length = 1.1 + random() * 1.4, buzz = make(length), level = .3 + random() * .7; let a = random()
    for (let i = 0; i < buzz.length; i++) { const u = i / buzz.length; a += base * (1 + .35 * Math.sin(Math.PI * Math.min(1, u * 1.25)) + .012 * Math.sin(u * length * 36)) / RATE; buzz[i] = ((a % 1) * 2 - 1) * Math.sin(Math.PI * u) ** .7 * level }
    const f1 = filter(buzz.slice(), 'band', 620 + random() * 260, 5), f2 = filter(buzz, 'band', 1150 + random() * 500, 6), at = Math.floor(start * RATE)
    for (let i = 0; i < f1.length && at + i < out.length; i++) out[at + i] += f1[i] * 1.1 + f2[i] * .7
  }
  return finish(out, 1, .1, .9)
}
/** The old hand-cranked town siren, once up and down. */
function airraid() {
  const seconds = 5, out = make(seconds); let a = 0
  for (let i = 0; i < out.length; i++) { const u = i / out.length, up = smoothstep(0, .4, u) * (1 - smoothstep(.6, 1, u)); a += (190 + 260 * up) / RATE; for (let k = 1; k <= 6; k++) out[i] += Math.sin(TAU * a * k) / k ** 1.1 * (.25 + .75 * up) + .6 * Math.sin(TAU * a * k * 1.2) / k ** 1.2 * up }
  return finish(out, 1, .2, .5)
}
function step(kind, random) {
  const out = make(.26)
  if (kind === 'hard') {
    ring(out, 0, [[118 + random() * 30, .8, .016], [260, .3, .009]], .0015); puff(out, 0, .6, .007, random, 'band', 1500 + random() * 500, .8)
    puff(out, .055 + random() * .015, .3, .016, random, 'band', 1900, .6, .006)
  } else if (kind === 'grass') {
    puff(out, 0, .9, .022, random, 'low', 420, .7, .006); puff(out, .02, .55, .035, random, 'band', 1500 + random() * 500, .5, .016)
  } else if (kind === 'water') {
    puff(out, 0, .8, .045, random, 'band', 620, .6, .008); puff(out, .03, .5, .04, random, 'band', 1700, .7, .015); ring(out, .05, [[430 + random() * 300, .2, .02]], .006)
  } else {
    const snow = kind === 'snow', count = snow ? 46 : 26
    ring(out, 0, [[96, .5, .02]], .003)
    for (let k = 0; k < count; k++) puff(out, random() ** 1.2 * (snow ? .15 : .1), .2 + random() * .45, .002 + random() * .003, random, 'band', snow ? 700 + random() * 900 : 1100 + random() * 2300, 1)
  }
  return finish(out, 1, .001, .03)
}
/** One short phrase of birdsong with two faint echoes, so that it sits in the trees and not in the ear. */
function bird(kind, random) {
  const out = make(1.9)
  const note = (at, from, to, length, level, trill = 0) => {
    for (const [delay, gain] of [[0, 1], [.09, .22], [.19, .12]]) {
      const start = Math.round((at + delay) * RATE), n = Math.round(length * RATE)
      let p = 0
      for (let i = 0; i < n && start + i < out.length; i++) { const u = i / n; p += (lerp(from, to, smoothstep(0, 1, u)) + trill * Math.sin(TAU * 38 * i / RATE)) / RATE; out[start + i] += Math.sin(TAU * p) * Math.sin(Math.PI * u) ** 1.4 * level * gain }
    }
  }
  if (kind === 0) for (let k = 0; k < 4; k++) note(k * .19, 3300 + random() * 500, 2500 + random() * 300, .11, .8)
  else if (kind === 1) { note(0, 2350, 2600, .24, .9); note(.3, 3150, 2900, .2, .7); note(.56, 2200, 2050, .36, .8, 60) }
  else if (kind === 2) for (let k = 0; k < 9; k++) note(k * .085, 3900 - k * 90, 3300 - k * 90, .055, .4 + k * .05)
  else { note(0, 2900, 3700, .12, .7); note(.17, 3700, 2700, .16, .9); note(.42, 2900, 3700, .12, .5); note(.59, 3700, 2700, .16, .65) }
  return finish(out, 1, .005, .1)
}

const SHOTS = {
  crash0: r => crash(r, 0), crash1: r => crash(r, .45), crash2: r => crash(r, .5), crash3: r => crash(r, .85), crash4: r => crash(r, 1),
  horn, door, engineStart, turbineStart, splash, cash, click, busted, escaped, whoosh, alarm, rocket, boom, beep, lift,
  cannon,
  'break-concrete': r => breaking(r, { seconds: 1.7, low: 62, hz: 700, bits: 60, spread: 1.3, grain: .014, blow: 1.3 }),
  'break-brick': r => breaking(r, { seconds: 1.6, low: 88, hz: 1250, bits: 90, spread: 1.25, grain: .008, blow: 1, bright: { share: .3, hz: 1500, decay: .012 } }),
  'break-wood': r => breaking(r, { seconds: 1.1, low: 130, hz: 950, q: 1.6, bits: 34, spread: .7, grain: .011, blow: .8, bright: { share: .6, hz: 620, decay: .03 } }),
  'break-glass': r => breaking(r, { seconds: 1.5, low: 420, hz: 5200, bits: 120, spread: 1.15, grain: .0025, blow: .18, bright: { share: .8, hz: 4200, decay: .05 } }),
  'break-metal': r => breaking(r, { seconds: 1.5, low: 105, hz: 1700, bits: 30, spread: 1, grain: .008, blow: .9, bright: { share: 1, hz: 880, decay: .16 } }),
  firework, sparkle, thump, flyby, applause: r => applause(r), cheer, airraid,
}
for (const kind of ['hard', 'gravel', 'grass', 'snow', 'water']) for (let i = 0; i < 3; i++) SHOTS[`step-${kind}${i}`] = r => step(kind, r)
for (let i = 0; i < 4; i++) SHOTS[`bird${i}`] = r => bird(i, r)
const LOOPS = { noise: r => [noiseLoop(r), noiseLoop(r)], gravel: gravelLoop, squeal: squealLoop, scrape: scrapeLoop, crackle: crackleLoop, crickets: cricketLoop }
for (const [type, spec] of Object.entries(ENGINES)) spec.layers.forEach((_, i) => { LOOPS[`engine-${type}${i}`] = () => engineLoop(type, i) })
export const LOOP_NAMES = Object.keys(LOOPS), SHOT_NAMES = Object.keys(SHOTS)

/** Samples of a named sound: an array of channels, always the same for the same name. */
export function render(name) {
  const make = LOOPS[name] || SHOTS[name]
  let seed = 11; for (const c of name) seed = Math.imul(seed, 31) + c.charCodeAt(0) | 0
  const out = make(seeded(seed))
  return Array.isArray(out) ? out : [out]
}
/** Soft clip: untouched up to .75, then bends towards `top` and never passes it. */
export function softClip(x, top = .97) {
  const a = Math.abs(x), knee = .75
  return a <= knee ? x : Math.sign(x) * Math.min(top, knee + (top - knee) * Math.tanh((a - knee) / (top - knee)))
}
/** Exhaust saturation. A slight bias adds the even harmonics that make it warm instead of buzzy. */
export const saturate = x => Math.tanh(x * 2.6 + .22) - Math.tanh(.22)
export function curve(fn, size = 2049) { return Float32Array.from({ length: size }, (_, i) => fn(clamp(i / (size - 1) * 2 - 1, -1, 1))) }
