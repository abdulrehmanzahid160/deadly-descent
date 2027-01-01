// How the game state turns into pitches and levels. Pure numbers, so all of this is tested in Node.
import { clamp, lerp, smoothstep } from '../core/noise.js'

const even = (count, amps = [1], width = 1) => Array.from({ length: count }, (_, i) => ({ at: i / count, amp: amps[i % amps.length], width }))
// A cross-plane V8 fires evenly overall, but each bank gets uneven gaps. The banks sound different, which makes the burble.
const crossPlane = [0, 1, 0, 1, 1, 0, 1, 0].map((bank, i) => ({ at: i / 8 + bank * .014, amp: bank ? .62 : 1, width: bank ? 1.5 : 1 }))

// rpm at idle and at the red line; pulses in one engine cycle (two turns of the crank); layers = recorded speeds of the two loops.
// width: length of one exhaust pulse as a share of the cycle. body: [Hz, Q, dB] resonances that stay put while the pitch moves.
// dark/bright: low-pass limits. spool: revs left when the throttle is closed, for a propeller.
// whine: [Hz at rest, Hz at full speed, level], for turbines and turbochargers.
export const ENGINES = {
  super: { idle: 1000, red: 8600, pulses: even(8, [1, .8, .94, .84]), layers: [[1900, 28], [5600, 80]], width: [.0085, .0098], jitter: .0016, uneven: .12, rasp: .2, body: [[430, .9, 4], [1180, 1.3, 7], [2500, 1.2, 4]], dark: 1500, bright: 7600, drive: 1.7, intake: .5, crackle: 1, whine: null, level: .25 },
  sedan: { idle: 680, red: 6400, pulses: even(6, [1, .95, .98]), layers: [[1500, 24], [4000, 60]], width: [.021, .023], jitter: .0012, uneven: .06, rasp: .1, body: [[170, .8, 3], [420, 1, 3], [1700, .8, -5]], dark: 900, bright: 2500, drive: .9, intake: .3, crackle: 0, whine: null, level: .25 },
  muscle: { idle: 720, red: 6200, pulses: crossPlane, layers: [[1300, 22], [3900, 60]], width: [.0125, .0145], jitter: .004, uneven: .3, rasp: .24, body: [[105, .9, 4], [260, 1, 5], [820, 1.1, 5]], dark: 1000, bright: 3900, drive: 1.9, intake: .4, crackle: .8, whine: null, level: .24 },
  suv: { idle: 650, red: 6000, pulses: even(8, [1, .86, .9, .82]), layers: [[1300, 22], [3700, 56]], width: [.017, .022], jitter: .002, uneven: .12, rasp: .14, body: [[125, .8, 5], [330, 1, 4], [1200, .9, -2]], dark: 780, bright: 3000, drive: 1.3, intake: .4, crackle: .15, whine: null, level: .22 },
  pickup: { idle: 700, red: 4400, pulses: even(6, [1, .9, .96]), layers: [[1100, 20], [2900, 44]], width: [.015, .019], jitter: .003, uneven: .2, rasp: .22, knock: .5, body: [[140, .9, 5], [620, 1, 3], [1900, 1.1, 5]], dark: 1500, bright: 3300, drive: 1.3, intake: .35, crackle: 0, whine: [900, 4200, .006], level: .24 },
  tank: { idle: 620, red: 3200, pulses: even(12, [1, .88, .94, .84]), layers: [[900, 18], [2400, 40]], width: [.017, .021], jitter: .003, uneven: .2, rasp: .26, knock: .6, body: [[78, 1, 6], [210, 1, 5], [760, 1, 3]], dark: 1000, bright: 2900, drive: 1.6, intake: .5, crackle: 0, whine: [700, 3600, .012], level: .3 },
  classic: { idle: 850, red: 7000, pulses: even(4, [1, .7, .92, .76]), layers: [[1700, 26], [4600, 66]], width: [.013, .0088], jitter: .004, uneven: .24, rasp: .3, body: [[290, .9, 5], [900, 1.2, 6], [2100, 1.2, 2]], dark: 1100, bright: 6200, drive: 1.6, intake: .75, crackle: .5, whine: null, level: .26 },
  // One "cycle" of the helicopter is two turns of a three-blade rotor.
  heli: { idle: 0, red: 390, air: true, pulses: even(6, [1, .84, .92]), layers: [[390, 6]], width: [.0042], jitter: .0025, uneven: .16, rasp: 0, swish: .55, tail: 74, body: [[95, .8, 1], [260, .9, 6], [900, .8, 4]], dark: 900, bright: 2600, drive: 1.2, intake: .5, crackle: 0, whine: [500, 2650, .008], level: .27 },
  // A six-cylinder boxer with a two-blade propeller, whose tips beat twice per turn.
  plane: { idle: 600, red: 2650, air: true, pulses: even(6, [1, .85, .95, .8]), layers: [[1800, 28]], width: [.014], jitter: .003, uneven: .2, rasp: .12, blades: 4, spool: .42, body: [[120, .8, 1], [420, 1, 6], [1250, 1, 4]], dark: 800, bright: 4200, drive: 1.5, intake: .45, crackle: 0, whine: null, level: .27 },
  // Jet spool sets the fan pitch; throttle also controls the exhaust roar at a given spool speed.
  jet: { idle: 2200, red: 9000, air: true, pulses: [], layers: [[6500]], body: [[155, .75, 4], [620, .9, 2]], dark: 1250, bright: 6800, drive: 1.35, intake: .4, crackle: 0, whine: [430, 2650, .14], level: .29 },
}
export const engineSpec = type => Object.hasOwn(ENGINES, type) ? ENGINES[type] : ENGINES.sedan
const unit = v => Number.isFinite(v) ? clamp(v, 0, 1) : 0

/** A propeller's revs follow the throttle, while the game's needle only says that the engine runs. */
export const needle = (type, n, load) => unit(n) * lerp(engineSpec(type).spool ?? 1, 1, unit(load))
/** Turns per minute for the game's 0..1 needle. Aircraft rotors really stop at 0; car engines never go below idle. */
export function engineRpm(type, n) {
  const spec = engineSpec(type)
  return spec.air ? spec.red * lerp(spec.idle / spec.red, 1, unit(n)) : Math.max(spec.idle, spec.idle + (spec.red - spec.idle) * (unit(n) - .1) / .9)
}
/** Exhaust pulses (or rotor blades) per second: the pitch that is heard. */
export const firingHz = (type, n) => engineRpm(type, n) / 120 * engineSpec(type).pulses.length

/** Level and tone of an engine. `low` is the share of the low-speed loop. */
export function engineMix(type, n, load, out = {}) {
  const spec = engineSpec(type); n = unit(n); load = unit(load)
  out.level = spec.level * (spec.air ? smoothstep(0, .35, n) * lerp(.6, 1, n) * lerp(.72, 1, load) : lerp(.6, 1, n ** .8) * lerp(.62, 1, load))
  out.drive = lerp(.7, spec.drive, load) * lerp(.8, 1.25, n)
  out.cutoff = lerp(spec.dark, spec.bright, n ** 1.15 * lerp(.45, 1, load))
  out.intake = spec.intake * n ** 1.5 * lerp(.2, 1, load)
  out.intakeHz = lerp(420, 1500, n)
  out.low = spec.layers.length < 2 ? 1 : 1 - smoothstep(.22, .62, n)
  out.whineHz = spec.whine ? lerp(spec.whine[0], spec.whine[1], n) : 0
  out.whine = spec.whine ? spec.whine[2] * n * (spec.air ? 1 : load) : 0
  if (type === 'jet') {
    out.level = spec.level * smoothstep(0, .4, n) * lerp(.55, 1, n) * lerp(.12, 1, load ** 1.4)
    out.whineHz = lerp(spec.whine[0], spec.whine[1], n * lerp(.35, 1, load ** .7))
  }
  return out
}

// road: rolling noise, tone: its brightness, loose: stones or slush, cut: how bright those are, squeal: how well rubber sings.
const SURFACES = {
  asphalt: { road: 1, tone: 1, loose: 0, cut: 2400, squeal: 1, step: 'hard' },
  concrete: { road: 1.1, tone: 1.3, loose: 0, cut: 2400, squeal: 1, step: 'hard' },
  paving: { road: 1.25, tone: .85, loose: .05, cut: 1800, squeal: .75, step: 'hard' },
  gravel: { road: .9, tone: .7, loose: 1, cut: 2700, squeal: 0, step: 'gravel' },
  sand: { road: .6, tone: .4, loose: .7, cut: 1100, squeal: 0, step: 'grass' },
  grass: { road: .8, tone: .45, loose: .4, cut: 800, squeal: 0, step: 'grass' },
  snow: { road: .55, tone: .4, loose: .5, cut: 1200, squeal: 0, step: 'snow' },
  water: { road: .4, tone: .5, loose: .8, cut: 1500, squeal: 0, step: 'water' },
}
export const surfaceOf = name => Object.hasOwn(SURFACES, name) ? SURFACES[name] : SURFACES.asphalt

export function tyreMix(speed, slip, surface, out = {}) {
  const s = surfaceOf(surface), v = Math.max(0, Number.isFinite(speed) ? speed : 0); slip = unit(slip)
  out.road = .21 * s.road * (1 - Math.exp(-v / 26)) * smoothstep(0, 4, v)
  out.roadHz = 160 + (v * 11 + 60) * s.tone
  const spray = s.squeal ? 0 : slip
  out.loose = .26 * s.loose * Math.min(1, (1 - Math.exp(-v / 11)) + spray * .5)
  out.looseRate = clamp(.7 + v / 45 + spray * .15, .6, 1.7)
  out.looseHz = s.cut * lerp(.8, 1.25, clamp(v / 40, 0, 1))
  // A little slip only scrubs; it starts to sing once the tyre is properly past its grip.
  out.squeal = .18 * s.squeal * smoothstep(.12, .75, slip)
  out.squealRate = clamp(.84 + slip * .16 + v / 260, .8, 1.2)
  return out
}
export const windLevel = w => .24 * unit(w) ** 1.8
export const windHz = w => 260 + 620 * unit(w)

/** Spherical spreading with a soft start, faded so that it ends at 600 m. */
export const sirenLevel = distance => Number.isFinite(distance) ? .27 / (1 + Math.max(0, distance) / 42) * (1 - smoothstep(380, 600, distance)) : 0
export const sirenHz = distance => lerp(700, 2700, Math.exp(-Math.max(0, distance || 0) / 130))
/** Pitch change in cents for a siren whose distance grows by `rate` m/s. */
export const dopplerCents = rate => -1200 * Math.log2(1 + clamp(rate || 0, -80, 80) / 343)

/** Footfalls per second. Runners take much longer steps, so the rate climbs slowly. */
export function stepsPerSecond(speed) {
  if (!(speed > .25)) return 0
  return Math.min(4, 2 * speed / lerp(Math.min(1.45, .55 + speed * .6), 3.4, smoothstep(1.6, 5.6, speed)))
}
/** Slider position to gain: hearing is logarithmic. */
export const volumeGain = v => unit(v) ** 1.7
