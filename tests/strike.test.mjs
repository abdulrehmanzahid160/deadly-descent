import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createStrike } from '../src/open/government/strike.js'
import { createCountry, TARGETS } from '../src/open/government/country.js'

const REAL = TARGETS.filter(target => target.real).map(target => target.id), quiet = new Proxy({}, { get: () => () => {} })
function setup() {
  const told = [], country = createCountry({}, () => .999), strike = createStrike({ scene: new THREE.Scene(), map: { pads: { silo: { y: 170 } } }, screens: quiet, country, audio: quiet, camera: new THREE.PerspectiveCamera(), renderer: { getDrawingBufferSize: size => size.set(800, 600) }, tell: (kind, detail) => told.push([kind, detail]) })
  return { told, country, strike, run(until, most = 90) { let t = 0; for (; t < most && strike.state.phase !== until; t += .05) strike.update(.05, 0); return t } }
}
test('all enemy bases and test sites can be hit in one launch', () => {
  const { told, country, strike, run } = setup(); assert.equal(REAL.length, 5); assert.ok(strike.start({ target: REAL, power: 'medium', real: true })); assert.equal(strike.names, '5 targets')
  assert.ok(run('lift') <= 3.2); assert.equal(country.state.launched, 5); assert.ok(run('result') < 45); const struck = told.find(([kind]) => kind === 'struck')[1]; assert.deepEqual(struck.map(target => target.id), REAL); assert.match(strike.state.result[0], /5 TARGETS/)
  strike.clear(); assert.equal(strike.state.targets.length, 0)
})
test('a list with an own city, a wrong name or nothing in it is refused, and a launch can be called off', () => {
  const { country, strike, run } = setup(), own = TARGETS.find(target => target.kind === 'Own city').id
  for (const target of [[REAL[0], own], own, ['nowhere'], []]) assert.equal(strike.start({ target, power: 'medium', real: true }), false)
  assert.ok(strike.start({ target: own, power: 'medium', real: false }), 'the simulation may use it'); run('nothing', 14); assert.ok(strike.state.result); strike.clear()
  assert.ok(strike.start({ target: REAL.slice(0, 2), power: 'large', real: true })); strike.update(1, 0); assert.ok(strike.abort()); assert.equal(country.state.launched, 0)
  assert.ok(strike.start({ target: REAL[2], power: 'large', real: true })); run('result'); assert.equal(country.state.launched, 1); assert.match(strike.state.result[0], /Fort Grask/)
})
