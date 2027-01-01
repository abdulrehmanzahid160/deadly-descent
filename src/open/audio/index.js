// The game's sound. createAudio() may be called anywhere: without Web Audio, or before unlock(), every method is a harmless no-op.
// Sources and filters are made once and then only steered; new nodes appear for one-shots and when the vehicle type changes.
import { clamp, lerp, seeded, smoothstep } from '../core/noise.js'
import { ENGINES, dopplerCents, engineMix, engineRpm, engineSpec, needle, sirenHz, sirenLevel, stepsPerSecond, surfaceOf, tyreMix, volumeGain, windHz, windLevel } from './curves.js'
import { LOOP_NAMES, RATE, SHOT_NAMES, curve, render, saturate, softClip } from './synth.js'

const MAX_SHOTS = 18
// Level of each one-shot at volume 1. `gap` is the shortest time between two of the same kind.
const SHOTS = {
  crash: { level: 1, gap: .09 }, horn: { level: .3, gap: .12 }, door: { level: .5, gap: .08 }, engineStart: { level: .34, gap: .5 }, turbineStart: { level: .2, gap: .5 }, splash: { level: .6, gap: .25 },
  cash: { level: .2, gap: .08 }, click: { level: .16, gap: .03 }, busted: { level: .34, gap: .5 }, escaped: { level: .32, gap: .5 }, whoosh: { level: .5, gap: .12 },
  alarm: { level: .16, gap: 1.2 }, rocket: { level: .8, gap: 2 }, boom: { level: .95, gap: 1 }, beep: { level: .16, gap: .05 }, lift: { level: .4, gap: 1 },
  cannon: { level: 1, gap: .3 }, 'break-concrete': { level: .8, gap: .05 }, 'break-brick': { level: .75, gap: .05 }, 'break-wood': { level: .6, gap: .05 }, 'break-glass': { level: .5, gap: .05 }, 'break-metal': { level: .6, gap: .05 },
  firework: { level: .8, gap: .04 }, sparkle: { level: .22, gap: .2 }, thump: { level: .5, gap: .05 }, flyby: { level: .85, gap: .5 }, applause: { level: .42, gap: .6 }, cheer: { level: .5, gap: .8 }, airraid: { level: .2, gap: 3 },
}
const QUIET = { on: false }, finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback

/** `context`: an OfflineAudioContext (or any other context) to use instead of the speakers. The caller then owns it. */
export function createAudio({ context = null, seed = 7 } = {}) {
  const random = seeded(seed), buffers = new Map(), page = typeof document === 'undefined' ? null : document
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext
  let ctx = null, graph = null, dead = false, muted = false, volume = .8, warming = 0
  let engine = null, was = null, live = 0, starting = null, stepPhase = 0, last = 0, nextBird = 0, sleepTimer = 0
  const lastShot = {}, tyres = {}, sirenState = { distance: 0, rate: 0 }

  // ---- Buffers ----
  function buffer(name) {
    let made = buffers.get(name)
    if (made) return made
    const channels = render(name), shape = { numberOfChannels: channels.length, length: channels[0].length, sampleRate: RATE }
    made = globalThis.AudioBuffer ? new globalThis.AudioBuffer(shape) : ctx.createBuffer(shape.numberOfChannels, shape.length, RATE)
    channels.forEach((data, i) => made.getChannelData(i).set(data))
    buffers.set(name, made)
    return made
  }
  // Compute the sounds a few milliseconds at a time while the game loads, so that nothing stutters on first use.
  function warm(list) {
    const name = list.pop()
    if (dead || !name) return
    try { buffer(name) } catch { return }
    warming = setTimeout(warm, 12, list)
  }
  if (Context && globalThis.AudioBuffer && !context) warming = setTimeout(warm, 60, [...SHOT_NAMES, ...LOOP_NAMES].reverse())

  // ---- Graph ----
  const gain = value => { const node = ctx.createGain(); node.gain.value = value; return node }
  function filter(type, hz, q = .707, db = 0) { const node = ctx.createBiquadFilter(); node.type = type; node.frequency.value = hz; node.Q.value = q; node.gain.value = db; return node }
  const link = (...nodes) => { for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]); return nodes[nodes.length - 1] }
  function panner(value) {
    if (!ctx.createStereoPanner) return Object.assign(gain(1), { pan: { value, setTargetAtTime() {} } })
    const node = ctx.createStereoPanner(); node.pan.value = value; return node
  }
  function loop(name, offset = 0) { const node = ctx.createBufferSource(); node.buffer = buffer(name); node.loop = true; node.start(ctx.currentTime, offset); return node }
  /** Glide a parameter towards a value. Skips changes too small to hear, which keeps the browser's event lists short. */
  function knob(param, glide) {
    let now = param.value
    return (value, time = glide) => {
      if (!Number.isFinite(value) || Math.abs(value - now) <= Math.abs(now) * .003 + 1e-6) return
      now = value; param.setTargetAtTime(value, ctx.currentTime, time)
    }
  }
  function build() {
    const out = gain(0), clip = ctx.createWaveShaper(), limiter = ctx.createDynamicsCompressor(), mix = gain(1)
    clip.curve = curve(softClip)
    for (const [key, value] of Object.entries({ threshold: -9, knee: 8, ratio: 12, attack: .004, release: .2 })) limiter[key].value = value
    // Browsers add make-up gain to a compressor by themselves. This takes it out again.
    link(mix, limiter, gain(.8), clip, out, ctx.destination)
    const world = gain(1), engines = gain(1), shots = gain(1)
    for (const bus of [world, engines, shots]) bus.connect(mix)

    const noise = loop('noise')
    const channel = (source, type, hz, q, bus = world) => { const tone = filter(type, hz, q), level = gain(0); link(source, tone, level, bus); return { level: knob(level.gain, .06), hz: knob(tone.frequency, .08), param: level.gain, source } }
    const rain = channel(loop('noise', .4), 'bandpass', 3400, .35), road = channel(noise, 'lowpass', 300, .5), wind = channel(noise, 'bandpass', 400, .55), air = channel(noise, 'bandpass', 330, .5)
    const loose = channel(loop('gravel'), 'lowpass', 2000, .5), squeal = channel(loop('squeal'), 'lowpass', 2600, .5), scrape = channel(loop('scrape'), 'lowpass', 3200, .5)
    const crickets = channel(loop('crickets'), 'highpass', 1500, .5)
    loose.rate = knob(loose.source.playbackRate, .08); squeal.rate = knob(squeal.source.playbackRate, .1)
    graph = { out, mix, world, engines, shots, noise, rain, road, wind, air, loose, squeal, scrape, crickets, siren: null, rotor: null, loudness: knob(out.gain, .04) }
    last = ctx.currentTime; nextBird = last + 1.5
  }
  /** A wailing siren: soft harmonics whose pitch swings slowly, plus one echo from the far side of the valley. */
  function buildSiren() {
    const voice = ctx.createOscillator(), swing = ctx.createOscillator(), depth = gain(720), tone = filter('lowpass', 2400, .4), level = gain(0), pan = panner(0)
    voice.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(8), Float32Array.of(0, 1, .42, .34, .13, .12, .05, .04)))
    voice.frequency.value = 960
    swing.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(4), Float32Array.of(0, 1, .12, -.06)))
    swing.frequency.value = .21
    link(swing, depth, voice.detune); link(voice, tone, level, pan, graph.world)
    const late = ctx.createDelay(1), far = filter('lowpass', 1100), back = gain(.26), side = panner(0)
    late.delayTime.value = .31; link(level, late, far, back, side, graph.world)
    voice.start(); swing.start()
    graph.siren = { level: knob(level.gain, .12), hz: knob(tone.frequency, .15), pan: knob(pan.pan, .1), side: knob(side.pan, .2), bend: knob(voice.detune, .15), stop() { voice.stop(); swing.stop() } }
  }

  /** The rotor of a helicopter that somebody else flies. */
  function buildRotor() {
    const source = loop('engine-heli0'), tone = filter('lowpass', 800, .5), level = gain(0), pan = panner(0); link(source, tone, level, pan, graph.world)
    graph.rotor = { level: knob(level.gain, .15), hz: knob(tone.frequency, .2), pan: knob(pan.pan, .12) }
  }

  // ---- Engines ----
  function makeEngine(type) {
    const spec = engineSpec(type), key = Object.hasOwn(ENGINES, type) ? type : 'sedan', end = gain(0), pre = gain(.5), shaper = ctx.createWaveShaper(), tone = filter('lowpass', spec.dark, .6), low = gain(1), high = gain(0)
    shaper.curve = curve(saturate)
    const body = spec.body.map(([hz, q, db]) => filter('peaking', hz, q, db))
    link(pre, shaper, ...body, tone, filter('highpass', 38), end, graph.engines)
    const layers = spec.layers.map(([rpm], i) => { const node = loop(`engine-${key}${i}`); link(node, i ? high : low, pre); return { node, rpm, rate: knob(node.playbackRate, .028) } })
    const breath = filter('bandpass', 700, .8), intake = gain(0), sources = layers.map(layer => layer.node)
    link(graph.noise, breath, intake, end)
    const voice = { type, spec, layers, end, sources, breath, mix: {}, level: knob(end.gain, .05), drive: knob(pre.gain, .05), cut: knob(tone.frequency, .06), low: knob(low.gain, .06), high: knob(high.gain, .06), intake: knob(intake.gain, .06), intakeHz: knob(breath.frequency, .08), load: 0, rpm: 0, fall: 0, dip: 0, blip: 0, overrun: 0, calm: 0, slow: 0, shiftAt: 0, from: ctx.currentTime, offAt: 0, on: false }
    if (spec.crackle) { const pops = loop('crackle', random() * 3), popGain = gain(0); link(pops, popGain, body[0]); sources.push(pops); voice.pops = knob(popGain.gain, .025) }
    if (spec.whine) { const osc = ctx.createOscillator(), whine = gain(0); osc.frequency.value = spec.whine[0]; link(osc, whine, end); osc.start(); sources.push(osc); voice.whine = knob(whine.gain, .15); voice.whineHz = knob(osc.frequency, .12) }
    return voice
  }
  function retire(voice) {
    voice.level(0, .06)
    voice.sources[0].onended = () => { voice.end.disconnect(); graph?.noise.disconnect(voice.breath) }
    for (const node of voice.sources) node.stop(ctx.currentTime + .6)
  }
  function updateEngine(state, dt, now) {
    if (state.on) {
      const type = typeof state.type === 'string' ? state.type : 'sedan'
      if (engine && engine.type !== type) { retire(engine); engine = null }
      engine ||= makeEngine(type)
      if (!engine.on) { engine.on = true; engine.rpm = engine.slow = clamp(finite(state.rpm), 0, 1); engine.from = now + (starting && !engine.spec.air ? .58 : 0); engine.flare = starting ? 1 : 0 }
    } else if (engine?.on) { engine.on = false; engine.offAt = now; engine.level(0, .09) }
    if (starting) { shot(state.on && engine.spec.air && engine.type !== 'plane' ? 'turbineStart' : 'engineStart', starting); starting = null }
    if (!engine) return
    const e = engine, m = e.mix
    if (!e.on) { if (now - e.offAt > 1.5) { retire(e); engine = null } return }
    const target = clamp(finite(state.rpm), 0, 1), load = clamp(finite(state.load), 0, 1), car = !e.spec.air
    if (dt > 0) {
      const slope = (target - e.rpm) / dt
      if (car && now - e.shiftAt > .3) {
        // Revs that drop under power mean an upshift; revs that jump off the power mean a downshift.
        if (slope < -1.1 && load > .5) { e.dip = 1; e.shiftAt = now } else if (slope > 1.6 && load < .3) { e.blip = 1; e.shiftAt = now }
      }
      if (e.load > .55 && load < .2 && target > .42) e.overrun = 1
      e.rpm = target
      e.load += (load - e.load) * (1 - Math.exp(-dt * (load > e.load ? 13 : 8)))
      e.dip *= Math.exp(-dt / .07); e.blip *= Math.exp(-dt / .12); e.overrun *= load > .5 ? Math.exp(-dt / .06) : Math.exp(-dt / .8)
      e.slow += (target - e.slow) * (1 - Math.exp(-dt / 2.5))
      // A steady cruise slowly steps back, so that a long drive does not tire the ear.
      const steady = Math.abs(target - e.slow) < .07 ? 1 : 0
      e.calm += (steady - e.calm) * (1 - Math.exp(-dt / (steady ? 9 : .5)))
      if (now > e.from) e.flare *= Math.exp(-dt / .35)
    }
    const n = clamp(e.rpm + (car ? e.flare * .16 + (e.rpm < .2 ? (random() - .5) * .006 * e.spec.uneven * 10 : 0) : 0), 0, 1), push = clamp(e.load + e.blip * .45 + e.flare * .3, 0, 1), revs = needle(e.type, n, push), rpm = Math.max(1, engineRpm(e.type, revs))
    engineMix(e.type, revs, push, m)
    for (const layer of e.layers) layer.rate(rpm / layer.rpm)
    e.low(m.low); e.high(1 - m.low); e.drive(m.drive); e.cut(m.cutoff * (1 - .4 * e.dip)); e.intake(m.intake); e.intakeHz(m.intakeHz)
    e.level(now < e.from ? 0 : m.level * (1 - .55 * e.dip) * (1 - .28 * e.calm), now - e.from < .3 ? .09 : .035)
    e.pops?.(e.spec.crackle * .85 * (e.overrun * (1 - e.load) + e.dip * .35) * smoothstep(.3, .7, e.rpm))
    if (e.whine) { e.whine(m.whine); e.whineHz(m.whineHz) }
  }

  // ---- One-shots ----
  function shot(name, { volume: loudness = 1, pan = 0, rate = 1 } = {}, buffered = name, level = SHOTS[name]?.level, bus = graph.shots) {
    if (live >= MAX_SHOTS) return
    const source = ctx.createBufferSource(), amount = gain(level * clamp(finite(loudness, 1), 0, 1.5)), side = pan ? panner(clamp(finite(pan), -1, 1)) : null
    source.buffer = buffer(buffered); source.playbackRate.value = clamp(finite(rate, 1), .25, 4)
    link(source, amount, ...(side ? [side] : []), bus); live++
    source.onended = () => { live--; source.disconnect(); amount.disconnect(); side?.disconnect() }
    source.start()
  }
  function play(name, options) {
    if (!graph || dead || muted) return
    const { volume: asked, pan, rate } = options || {}, loud = clamp(finite(asked, 1), 0, 1.5), now = ctx.currentTime
    if (loud <= .002) return
    if (name === 'scrape') {
      // Contact is reported again and again while metal slides, so this feeds one continuous sound that dies away by itself.
      const { param } = graph.scrape
      param.cancelScheduledValues(now); param.setTargetAtTime(.26 * loud ** .7, now, .012); param.setTargetAtTime(0, now + .13, .07)
      return
    }
    if (!Object.hasOwn(SHOTS, name)) return
    const before = lastShot[name]
    if (before && now - before.at < SHOTS[name].gap && loud < before.loud * 1.4) return
    lastShot[name] = { at: now, loud }
    if (name === 'engineStart') { starting = { volume: loud, pan, rate }; return } // Played by the next update, which knows the vehicle.
    if (name === 'crash') {
      // Harder hits use longer, brighter recordings as well as more level.
      const size = Math.min(4, Math.floor(loud * 4 + random() * 1.1))
      return shot(name, { volume: loud ** .8, pan, rate: finite(rate, 1) * lerp(.9, 1.12, random()) }, `crash${size}`)
    }
    shot(name, { volume: loud, pan, rate: finite(rate, 1) * (name === 'door' || name === 'whoosh' ? lerp(.94, 1.06, random()) : 1) })
  }

  // ---- Every frame ----
  function update(_dt, state) {
    if (!graph || dead) return
    const now = ctx.currentTime, dt = clamp(now - last, 0, .1), s = state || {}, mode = s.mode || 'menu', g = graph
    last = now
    const playing = mode !== 'menu', foot = mode === 'foot', flying = mode === 'heli' || mode === 'plane', speed = playing ? Math.max(0, finite(s.speed)) : 0, night = clamp(finite(s.night), 0, 1)
    updateEngine(playing && !foot && s.engine ? s.engine : QUIET, dt, now)

    // A plane rolls on its wheels until it is fast enough to fly; a helicopter never does.
    const rolling = foot || !playing || mode === 'heli' ? 0 : mode === 'plane' ? 1 - smoothstep(26, 40, speed) : 1
    tyreMix(speed, mode === 'car' ? s.slip : 0, s.surface, tyres)
    g.road.level(tyres.road * rolling); g.road.hz(tyres.roadHz)
    g.loose.level(tyres.loose * rolling); g.loose.rate(tyres.looseRate); g.loose.hz(tyres.looseHz)
    g.squeal.level(tyres.squeal * rolling, .05); g.squeal.rate(tyres.squealRate)
    const wet = clamp(finite(s.rain), 0, 1); g.rain.level(playing ? wet * (foot ? .085 : flying ? .035 : .06) : 0, .3); g.rain.hz(foot ? 3400 : 1500, .3)
    const gust = .5 + .28 * Math.sin(now * .37) + .22 * Math.sin(now * .83 + 1.7)
    g.wind.level(playing ? windLevel(Math.max(finite(s.wind), finite(s.storm) * .42)) * (.88 + .24 * gust) * (foot ? .4 : 1) : 0); g.wind.hz(windHz(s.wind) * (.94 + .12 * gust))

    // The countryside is heard on foot and in a slow car, and disappears behind an engine.
    const near = !playing ? .8 : foot ? 1 : flying ? 0 : .45 * (1 - smoothstep(3, 16, speed))
    g.air.level((foot || !playing ? .06 : .02) * (.35 + gust) * (flying ? 0 : 1), .4); g.air.hz(270 + 150 * gust, .5)
    g.crickets.level(.13 * smoothstep(.35, .85, night) * near, .5)
    if (now > nextBird) {
      const day = (1 - smoothstep(.2, .55, night)) * near
      if (day > .1 && s.surface !== 'snow') shot('bird', { volume: day * lerp(.35, 1, random()), pan: random() * 1.6 - .8, rate: lerp(.86, 1.16, random()) }, `bird${Math.floor(random() * 4)}`, .035, g.world)
      nextBird = now + lerp(1.8, 7.5, random())
    }

    const siren = playing ? s.siren : null
    if (siren?.on && !g.siren) { buildSiren(); sirenState.distance = finite(siren.distance) }
    if (g.siren) {
      const on = !!siren?.on, distance = Math.max(0, finite(siren?.distance)), pan = clamp(finite(siren?.pan), -1, 1) * .85
      if (on && dt > 0) {
        // A sudden jump in distance is another car taking over, not a fast one.
        const rate = (distance - sirenState.distance) / dt
        if (Math.abs(rate) < 120) sirenState.rate += (rate - sirenState.rate) * (1 - Math.exp(-dt / .25))
        sirenState.distance = distance
      }
      g.siren.level(on ? sirenLevel(distance) : 0)
      if (on) { g.siren.hz(sirenHz(distance)); g.siren.pan(pan); g.siren.side(-pan * .6); g.siren.bend(dopplerCents(sirenState.rate)) }
    }

    const rotor = playing ? s.rotor : null
    if (rotor?.on && !g.rotor) buildRotor()
    if (g.rotor) {
      const d = Math.max(0, finite(rotor?.distance)); g.rotor.level(rotor?.on ? .3 / (1 + (d / 45) ** 1.6) * (foot ? 1 : .5) * (1 - smoothstep(350, 600, d)) : 0)
      if (rotor?.on) { g.rotor.hz(lerp(420, 2600, Math.exp(-d / 90))); g.rotor.pan(clamp(finite(rotor.pan), -1, 1) * .8) }
    }

    const pace = foot ? stepsPerSecond(finite(s.foot?.speed)) : 0
    if (!pace) stepPhase = .7 // The first footfall comes soon after setting off.
    else if ((stepPhase += pace * dt) >= 1) {
      stepPhase %= 1
      const run = smoothstep(1.5, 5.5, s.foot.speed)
      shot('step', { volume: lerp(.5, 1, run) * lerp(.8, 1.1, random()), pan: random() < .5 ? -.08 : .08, rate: lerp(.92, 1.1, random()) }, `step-${surfaceOf(s.foot.surface).step}${Math.floor(random() * 3)}`, .17)
    }
    was = mode
  }

  // ---- Switches ----
  /** Fade to silence, then let the audio thread sleep while nobody can hear it. */
  function refresh() {
    if (!graph || dead) return
    const audible = !muted && !page?.hidden
    clearTimeout(sleepTimer)
    if (context) { graph.loudness(muted ? 0 : volumeGain(volume)); return }
    if (audible) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); graph.loudness(volumeGain(volume)) }
    else { graph.loudness(0, .02); sleepTimer = setTimeout(() => { if (!dead) ctx.suspend().catch(() => {}) }, 160) }
  }
  function unlock() {
    if (dead) return
    if (!graph) {
      try { ctx = context || (Context ? new Context({ latencyHint: 'balanced' }) : null); if (ctx) build() } catch { graph = null }
      if (!graph) return
      page?.addEventListener('visibilitychange', refresh)
    }
    refresh()
  }
  return {
    unlock, update, play,
    setMuted(value) { muted = !!value; refresh() },
    setVolume(value) { volume = clamp(finite(value, volume), 0, 1); refresh() },
    /** For tests and debugging. */
    get state() { return { ready: !!graph, live, mode: was, engine: engine?.type || null } },
    destroy() {
      if (dead) return
      dead = true; clearTimeout(warming); clearTimeout(sleepTimer); page?.removeEventListener('visibilitychange', refresh)
      if (graph) { graph.out.disconnect(); graph.siren?.stop(); if (!context) ctx.close().catch(() => {}) }
      graph = engine = null; buffers.clear()
    },
  }
}
