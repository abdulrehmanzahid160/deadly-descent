import test from 'node:test'
import assert from 'node:assert/strict'
import { engineMix, engineSpec } from './curves.js'
import { LOOP_NAMES, render, rms } from './synth.js'

test('jet has a quiet idle and a rising fan tone and broadband roar under thrust', () => {
  assert.equal(engineSpec('jet').air, true)
  assert.equal(engineMix('jet', 0, 0).level, 0)
  const idle = engineMix('jet', 1, 0), thrust = engineMix('jet', 1, 1)
  assert.ok(idle.level < engineMix('heli', 1, 0).level)
  assert.ok(thrust.level > idle.level * 4 && thrust.cutoff > idle.cutoff)
  assert.ok(thrust.whine > 0 && thrust.whineHz > idle.whineHz)
  assert.ok(LOOP_NAMES.includes('engine-jet0'))
  const [roar] = render('engine-jet0')
  assert.ok(Math.abs(rms(roar) - .2) < .001)
  const slow = new Float32Array(roar.length), fast = new Float32Array(roar.length)
  let average = 0
  for (let i = 0; i < roar.length; i++) {
    average += .06 * (roar[i] - average)
    slow[i] = average; fast[i] = roar[i] - average
  }
  assert.ok(rms(slow) > .07 && rms(fast) > .07)
})
