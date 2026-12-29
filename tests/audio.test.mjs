import test from 'node:test'
import assert from 'node:assert/strict'
import { ENGINES, dopplerCents, engineMix, engineRpm, firingHz, needle, sirenHz, sirenLevel, stepsPerSecond, surfaceOf, tyreMix, volumeGain, windLevel } from '../src/open/audio/curves.js'
import { LOOP_NAMES, SHOT_NAMES, peak, render, rms, saturate, softClip } from '../src/open/audio/synth.js'
import { createAudio } from '../src/open/audio/index.js'

const types = Object.keys(ENGINES), cars = types.filter(type => !ENGINES[type].air), steps = Array.from({ length: 41 }, (_, i) => i / 40)
const rises = values => values.every((v, i) => i === 0 || v >= values[i - 1] - 1e-9)

test('revs follow the needle: idle at the bottom, the red line at the top', () => {
  for (const type of types) {
    assert.ok(rises(steps.map(n => engineRpm(type, n))), type); assert.ok(Math.abs(engineRpm(type, 1) - ENGINES[type].red) < 1e-6, type)
    if (!ENGINES[type].air) assert.equal(engineRpm(type, 0), ENGINES[type].idle)
  }
  assert.equal(engineRpm('heli', 0), 0); assert.equal(needle('super', .5, 0), .5); assert.ok(needle('plane', 1, 0) < .5 && needle('plane', 1, 1) === 1)
  // A V8 fires four times per turn, a six three times, a four twice.
  assert.ok(Math.abs(firingHz('super', 1) - 8600 / 60 * 4) < 1e-6); assert.ok(Math.abs(firingHz('sedan', 1) - 6400 / 60 * 3) < 1e-6); assert.ok(Math.abs(firingHz('classic', 1) - 7000 / 60 * 2) < 1e-6)
  assert.ok(firingHz('super', .9) > firingHz('muscle', .9) && firingHz('muscle', .9) > firingHz('pickup', .9))
})
test('engines get louder and brighter with revs and load, and the sedan stays the quiet one', () => {
  for (const type of types) {
    for (const key of ['level', 'cutoff', 'intake']) { assert.ok(rises(steps.map(n => engineMix(type, n, 1)[key])), `${type} ${key}`); assert.ok(engineMix(type, .6, 1)[key] > engineMix(type, .6, 0)[key], `${type} ${key} load`) }
    for (const n of steps) { const m = engineMix(type, n, n); assert.ok(m.low >= 0 && m.low <= 1 && m.level <= .4) }
  }
  for (const type of cars) if (type !== 'sedan') assert.ok(engineMix('sedan', .9, 1).cutoff < engineMix(type, .9, 1).cutoff, type)
  assert.equal(engineMix('heli', 0, 1).level, 0)
})
test('tyres, wind, siren and steps behave', () => {
  assert.equal(tyreMix(0, 0, 'asphalt').road, 0); assert.equal(tyreMix(30, .05, 'asphalt').squeal, 0)
  assert.ok(tyreMix(30, .9, 'asphalt').squeal > .1); assert.equal(tyreMix(30, .9, 'gravel').squeal, 0)
  assert.ok(tyreMix(20, 0, 'gravel').loose > 4 * tyreMix(20, 0, 'paving').loose); assert.equal(surfaceOf('lava'), surfaceOf('asphalt')); assert.equal(surfaceOf('toString'), surfaceOf('asphalt'))
  assert.equal(windLevel(0), 0); assert.ok(rises(steps.map(windLevel)))
  assert.ok(rises([600, 400, 200, 80, 20, 0].map(sirenLevel))); assert.equal(sirenLevel(600), 0); assert.ok(sirenHz(20) > sirenHz(400))
  assert.ok(dopplerCents(-30) > 0 && dopplerCents(30) < 0 && dopplerCents(0) === 0)
  assert.equal(stepsPerSecond(0), 0); assert.ok(stepsPerSecond(1.6) > 1.7 && stepsPerSecond(1.6) < 2.5, `${stepsPerSecond(1.6)}`); assert.ok(stepsPerSecond(5.5) > 2.8 && stepsPerSecond(5.5) < 3.6, `${stepsPerSecond(5.5)}`)
  assert.equal(volumeGain(0), 0); assert.equal(volumeGain(1), 1)
})
test('bad numbers never leave the curves', () => {
  for (const bad of [NaN, undefined, Infinity, -5]) {
    const all = [engineRpm('super', bad), sirenLevel(bad), sirenHz(bad), stepsPerSecond(bad), windLevel(bad), volumeGain(bad), dopplerCents(bad), ...Object.values(engineMix('nope', bad, bad)), ...Object.values(tyreMix(bad, bad, bad))]
    assert.ok(all.every(Number.isFinite), `${bad}: ${all}`)
  }
})
test('every sound is finite and starts and ends in silence; loops have no seam', () => {
  for (const name of SHOT_NAMES) for (const x of render(name)) {
    const top = peak(x); assert.ok(top > .5 && top <= 1.0001, `${name} ${top}`); assert.ok(Math.abs(x[0]) < .01 && Math.abs(x[x.length - 1]) < .01, name)
  }
  for (const name of LOOP_NAMES) for (const x of render(name)) {
    assert.ok(rms(x) > .02 && Number.isFinite(peak(x)), name)
    let usual = 0; for (let i = 1; i < x.length; i++) usual = Math.max(usual, Math.abs(x[i] - x[i - 1]))
    assert.ok(Math.abs(x[0] - x[x.length - 1]) <= usual, `${name} seam`)
  }
  assert.deepEqual(render('crash2')[0].slice(0, 500), render('crash2')[0].slice(0, 500))
})
test('the last stage cannot clip', () => {
  for (const x of [-9, -1, -.8, 0, .5, .75, 1, 50]) assert.ok(Math.abs(softClip(x)) <= .97)
  assert.equal(softClip(.5), .5); assert.equal(saturate(0), 0)
})
test('without Web Audio everything is a harmless no-op', () => {
  const audio = createAudio()
  audio.update(.016, { mode: 'car' }); audio.play('crash'); audio.unlock(); audio.update(.016); audio.play('nope', null); audio.setVolume(.4); audio.setMuted(true); audio.unlock(); audio.destroy(); audio.destroy(); audio.play('horn'); audio.unlock()
  assert.equal(audio.state.ready, false)
})
