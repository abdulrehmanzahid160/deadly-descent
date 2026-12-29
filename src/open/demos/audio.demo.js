// Renders the game's sounds offline, measures them and draws a spectrogram of each. Shots: engines, world, shots, stress.
import { createAudio } from '../audio/index.js'
import { ENGINES, firingHz, needle } from '../audio/curves.js'
import { clamp, lerp } from '../core/noise.js'

const RATE = 44100, SIZE = 4096, db = v => 20 * Math.log10(Math.max(1e-6, v)), fixed = v => v.toFixed(1)
const base = { mode: 'car', engine: { type: 'super', rpm: 0, load: 0, on: false }, speed: 0, slip: 0, surface: 'asphalt', wind: 0, siren: { on: false, distance: 0, pan: 0 }, night: 0, foot: { speed: 0, surface: 'paving' } }

/** Runs the real audio graph for a while. frame(t, audio) returns the state for that moment, exactly as the game would. */
async function record(seconds, frame, fps = 60) {
  const context = new OfflineAudioContext(2, Math.round(RATE * seconds), RATE), audio = createAudio({ context }), began = performance.now()
  audio.setVolume(1); audio.unlock()
  const tick = t => audio.update(1 / fps, { ...base, ...frame(t, audio) })
  tick(0)
  for (let k = 1; k < seconds * fps - 1; k++) context.suspend(k / fps).then(() => { tick(k / fps); context.resume() })
  const out = await context.startRendering(), cost = (performance.now() - began) / seconds / 10
  audio.destroy()
  return { left: out.getChannelData(0), right: out.getChannelData(1), seconds, cost }
}
const bits = Uint32Array.from({ length: SIZE }, (_, i) => { let r = 0; for (let b = 1, v = i; b < SIZE; b <<= 1, v >>= 1) r = r << 1 | v & 1; return r })
const hann = Float64Array.from({ length: SIZE }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / SIZE)), re = new Float64Array(SIZE), im = new Float64Array(SIZE)
/** Power spectrum around one moment, into `out` (SIZE / 2 bins). */
function spectrum(x, middle, out) {
  for (let i = 0; i < SIZE; i++) { re[bits[i]] = (x[middle - SIZE / 2 + i] || 0) * hann[i]; im[i] = 0 }
  for (let n = 2; n <= SIZE; n <<= 1) {
    for (let k = 0; k < n / 2; k++) {
      const c = Math.cos(-2 * Math.PI * k / n), s = Math.sin(-2 * Math.PI * k / n)
      for (let i = k; i < SIZE; i += n) { const j = i + n / 2, a = re[j] * c - im[j] * s, b = re[j] * s + im[j] * c; re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b }
    }
  }
  for (let i = 0; i < SIZE / 2; i++) out[i] = (re[i] ** 2 + im[i] ** 2) / (SIZE * SIZE / 16)
  return out
}
// How sensitive the ear is at each frequency, as a power factor (A-weighting).
const ear = Float64Array.from({ length: SIZE / 2 }, (_, i) => { const f = (i * RATE / SIZE) ** 2; return 1.585 * (12194 ** 2 * f * f / ((f + 20.6 ** 2) * Math.sqrt((f + 107.7 ** 2) * (f + 737.9 ** 2)) * (f + 12194 ** 2))) ** 2 })
function measure({ left, right }, from = 0, to = left.length / RATE) {
  const a = Math.floor(from * RATE), b = Math.floor(to * RATE), sum = new Float64Array(SIZE / 2), bins = new Float64Array(SIZE / 2)
  let top = 0, power = 0, jump = 0, bad = 0
  for (const x of [left, right]) for (let i = a; i < b; i++) { const v = x[i]; if (!Number.isFinite(v)) bad++; top = Math.max(top, Math.abs(v)); power += v * v / 2; if (i > a) jump = Math.max(jump, Math.abs(v - x[i - 1])) }
  let frames = 0
  for (let m = a + SIZE / 2; m < b - SIZE / 4; m += SIZE / 2) { spectrum(left, m, bins); for (let i = 0; i < bins.length; i++) sum[i] += bins[i]; frames++ }
  let total = 0, moment = 0, heard = 0, harsh = 0, strongest = 1
  for (let i = 1; i < sum.length; i++) { const w = sum[i] * ear[i], hz = i * RATE / SIZE; total += w; moment += w * hz; heard += w; if (hz > 2500 && hz < 6000) harsh += w; if (sum[i] > sum[strongest]) strongest = i }
  return { peak: top, rms: db(Math.sqrt(power / (b - a))), heard: 10 * Math.log10(Math.max(1e-12, heard / Math.max(1, frames) / 3)), centroid: moment / (total || 1), harsh: harsh / (total || 1), strongest: strongest * RATE / SIZE, jump, bad }
}
const text = m => `peak ${m.peak.toFixed(2)} rms ${fixed(m.rms)} heard ${fixed(m.heard)} dB, centroid ${m.centroid.toFixed(0)} Hz, strongest ${m.strongest.toFixed(0)} Hz, 2.5-6k ${(m.harsh * 100).toFixed(0)}%, jump ${m.jump.toFixed(2)}${m.bad ? ` BAD ${m.bad}` : ''}`

export default async () => {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')
  canvas.width = innerWidth; canvas.height = innerHeight; canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh'
  document.body.append(canvas)
  let cells = 0, columns = 2, rows = 4
  const begin = (c, r) => { columns = c; rows = r; cells = 0; g.fillStyle = '#0b0d12'; g.fillRect(0, 0, canvas.width, canvas.height) }
  function draw(title, sound) {
    const w = Math.floor(canvas.width / columns), h = Math.floor(canvas.height / rows), x0 = cells % columns * w, y0 = Math.floor(cells / columns) * h, W = w - 8, H = h - 24, image = g.createImageData(W, H), bins = new Float64Array(SIZE / 2); cells++
    for (let x = 0; x < W; x += 2) {
      spectrum(sound.left, Math.round((x + .5) / W * sound.left.length), bins)
      for (let y = 0; y < H; y++) {
        const at = 40 * (12000 / 40) ** (1 - y / H) * SIZE / RATE, i = Math.floor(at), v = clamp((10 * Math.log10(lerp(bins[i], bins[i + 1], at - i) + 1e-12) + 92) / 72, 0, 1)
        for (let k = 0; k < 2 && x + k < W; k++) image.data.set([255 * clamp(v * 2.2 - .35, 0, 1), 255 * clamp(v * 1.9 - .85, 0, 1), 255 * (v < .5 ? v * 1.25 : clamp(1.1 - v, .12, .62)) , 255], (y * W + x + k) * 4)
      }
    }
    g.putImageData(image, x0 + 4, y0 + 20)
    g.fillStyle = '#dde3ee'; g.font = '13px sans-serif'; g.fillText(title, x0 + 6, y0 + 15)
    g.fillStyle = '#ffffff66'; g.font = '10px sans-serif'
    for (const hz of [100, 300, 1000, 3000, 8000]) { const y = y0 + 20 + H * (1 - Math.log(hz / 40) / Math.log(300)); g.fillRect(x0 + 4, y, 5, 1); g.fillText(hz, x0 + 12, y + 3) }
  }
  const drive = (type, rpm, load) => ({ mode: type === 'heli' || type === 'plane' ? type : 'car', engine: { type, rpm, load, on: true }, surface: 'snow' }) // No birds over snow, so only the engine is measured.
  const shots = {
    async engines() {
      begin(2, 4)
      for (const type of Object.keys(ENGINES)) {
        // Idle, a pull through the revs, a gear change, a second pull, then off the throttle.
        const sweep = await record(8, t => t < 1 ? drive(type, .12, 0) : t < 4 ? drive(type, lerp(.12, .97, (t - 1) / 3), 1) : t < 6 ? drive(type, lerp(.97, .7, clamp((t - 4) / .08, 0, 1)) + .2 * clamp((t - 4.1) / 1.9, 0, 1), 1) : drive(type, lerp(.9, .2, (t - 6) / 2), 0))
        const all = measure(sweep); draw(`${type}  peak ${all.peak.toFixed(2)}`, sweep)
        console.log(`# ${type} sweep: ${text(all)}, CPU ${sweep.cost.toFixed(1)}%`)
        const line = []
        for (const [n, load] of [[.12, 0], [.4, .3], [.5, 1], [.9, 1]]) { const m = measure(await record(1.6, () => drive(type, n, load)), .6); line.push(`${n}/${load}: ${fixed(m.rms)} heard ${fixed(m.heard)} c${m.centroid.toFixed(0)} f${m.strongest.toFixed(0)}(${firingHz(type, needle(type, n, load)).toFixed(0)}) h${(m.harsh * 100).toFixed(0)}% j${m.jump.toFixed(2)}`) }
        console.log(`# ${type} ${line.join(' | ')}`)
      }
    },
    async world() {
      begin(3, 4)
      const scenes = {
        'road 0-60 m/s': t => ({ speed: t * 15, wind: t * 15 / 70 }), gravel: t => ({ speed: t * 8, surface: 'gravel', slip: t > 3 ? .8 : 0 }), grass: () => ({ speed: 15, surface: 'grass' }),
        'snow 15 m/s': () => ({ speed: 15, surface: 'snow' }), 'tyre slip 0-1': t => ({ speed: 22, slip: t / 4 }), 'siren 300 m to 10 m to 200 m': t => ({ siren: { on: true, distance: t < 2 ? 300 - t * 145 : 10 + (t - 2) * 95, pan: t / 2 - 1 } }),
        'walk paving, run gravel': t => ({ mode: 'foot', foot: t < 2 ? { speed: 1.6, surface: 'paving' } : { speed: 5.4, surface: 'gravel' } }), 'run grass, walk snow': t => ({ mode: 'foot', foot: t < 2 ? { speed: 5.4, surface: 'grass' } : { speed: 1.6, surface: 'snow' } }),
        'day ambience': () => ({ mode: 'foot' }), 'night ambience': () => ({ mode: 'foot', night: 1 }), menu: () => ({ mode: 'menu' }), 'scrape 1 s': (t, audio) => { if (t > .5 && t < 1.5) audio.play('scrape', { volume: .5 }); return {} },
      }
      for (const [name, scene] of Object.entries(scenes)) { const sound = await record(name.includes('ambience') || name === 'menu' ? 12 : 4, scene), m = measure(sound, .3); draw(name, sound); console.log(`# ${name}: ${text(m)}`) }
    },
    async shots() {
      begin(4, 4)
      for (const [name, volume] of [['crash', .15], ['crash', .5], ['crash', 1], ['horn', 1], ['door', 1], ['engineStart', 1], ['splash', 1], ['cash', 1], ['click', 1], ['busted', 1], ['escaped', 1], ['whoosh', .6]]) {
        let done = false
        const sound = await record(2, (t, audio) => { if (!done && t >= .2) { done = true; audio.play(name, { volume }) } return name === 'engineStart' ? drive('sedan', .12, 0) : { night: .5 } }), m = measure(sound, .15, name === 'click' ? .4 : 1.6)
        draw(`${name} ${volume}`, sound); console.log(`# ${name} ${volume}: ${text(m)}`)
      }
      for (const type of ['heli', 'plane', 'super']) { let done = false; const sound = await record(4, (t, audio) => { if (!done) { done = true; audio.play('engineStart') } return drive(type, type === 'super' ? .12 : t / 4, .5) }); draw(`${type} start`, sound); console.log(`# ${type} start: ${text(measure(sound))}`) }
    },
    // Everything at once, for the limiter; then nonsense input, vehicle swaps, pause and mute.
    async stress() {
      begin(1, 2)
      let next = 0
      const loud = await record(6, (t, audio) => {
        if (t >= next) { next += .4; audio.play('crash', { volume: 1.5 }); audio.play('horn', { volume: 1 }); audio.play('splash'); audio.play('whoosh') }
        audio.play('scrape', { volume: 1 })
        return { ...drive('muscle', .5 + .5 * Math.sin(t * 3), 1), speed: 80, slip: 1, wind: 1, siren: { on: true, distance: 3, pan: 0 } }
      })
      draw('everything at once', loud); console.log(`# everything: ${text(measure(loud))}, CPU ${loud.cost.toFixed(1)}%`)
      const types = [...Object.keys(ENGINES), 'spaceship', undefined, 'toString']
      const odd = await record(8, (t, audio) => {
        const k = Math.floor(t * 4)
        audio.play(['nope', 'constructor', undefined, 'horn'][k % 4], k % 2 ? null : { volume: NaN, pan: NaN, rate: -4 })
        if (k === 9) audio.setMuted(true); if (k === 12) audio.setMuted(false)
        if (k === 14) { audio.update(0, undefined); audio.update(NaN, { mode: 'boat' }) }
        return k % 5 === 4 ? { mode: 'menu' } : { mode: 'car', engine: { type: types[k % types.length], rpm: k % 3 ? .6 : NaN, load: Infinity, on: true }, speed: k % 7 ? 30 : NaN, slip: NaN, surface: k % 2 ? 'lava' : undefined, wind: -3, night: NaN, siren: k % 3 ? null : { on: true }, foot: null }
      })
      // The real speakers path: headless Chrome keeps it asleep, but nothing may throw.
      const live = createAudio(); live.unlock(); live.play('engineStart')
      for (let i = 0; i < 30; i++) { live.update(1 / 60, { ...base, ...drive('super', i / 30, 1) }); await new Promise(requestAnimationFrame) }
      live.setMuted(true); live.setMuted(false); console.log(`# live context: ${JSON.stringify(live.state)}`); live.destroy(); live.update(1 / 60, base)
      draw('nonsense input, swaps, pauses, mute at 2.25-3 s', odd); console.log(`# nonsense: ${text(measure(odd))}; muted part ${text(measure(odd, 2.6, 2.95))}`)
    },
  }
  return { shots }
}
