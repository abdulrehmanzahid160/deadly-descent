import test from 'node:test'
import assert from 'node:assert/strict'
import { seeded } from '../src/open/core/noise.js'
import { createCountry, INTERCEPTORS_MAX } from '../src/open/government/country.js'
import { BATTERIES } from '../src/open/core/mapData.js'
import { createDefence, createSurprise, GREEN } from '../src/open/government/defence.js'

const setup = (saved = {}, seed = 5) => { const seen = [], country = createCountry(saved, () => .999), defence = createDefence({ country, random: seeded(seed), tell: (kind, detail) => seen.push([kind, detail]) }); return { country, defence, seen } }
/** play(track) is called for every missile in every step and may fire. */
function run({ defence }, options, play = () => {}, seconds = 120) { for (let t = 0; t < seconds && defence.active(); t += .05) { defence.update(.05, options); for (const track of defence.state.tracks) if (track.status === 'coming') play(track) } }

test('shots in the green part stop nearly everything and please the people', () => {
  let down = 0, all = 0
  for (let seed = 1; seed < 30; seed++) {
    const world = setup({ mood: 50, tension: 80 }, seed), { country, defence } = world; assert.ok(defence.begin()); const count = defence.state.tracks.length; assert.ok(count >= 3 && count <= 6)
    run(world, { manual: true }, track => { if (track.worth && track.u > GREEN[0] + .02) defence.fire(track.id) })
    assert.equal(defence.state.phase, 'over'); const worth = defence.state.tracks.filter(track => track.worth); all += worth.length; down += worth.filter(track => track.status === 'down').length
    if (worth.every(track => track.status === 'down')) assert.ok(country.state.mood > 50 && country.state.tension < 80); assert.ok(country.state.interceptors < 8 && country.state.interceptors >= 0)
  }
  assert.ok(down / all > .9, `${down} of ${all}`)
})
test('doing nothing costs money and mood, and early shots mostly miss', () => {
  const idle = setup({ mood: 60, treasury: 900 }); idle.defence.begin(); run(idle, { manual: true }); const hits = idle.defence.state.tracks.filter(track => track.worth)
  assert.ok(hits.every(track => track.status === 'hit')); assert.equal(Math.round(900 - idle.country.state.treasury), hits.reduce((sum, track) => sum + track.worth, 0)); assert.ok(idle.country.state.mood < 60); assert.equal(idle.country.state.interceptors, 8)
  let down = 0, shots = 0
  for (let seed = 1; seed < 40; seed++) { const early = setup({}, seed), tried = new Set(); early.defence.begin(); run(early, { manual: true }, track => { if (track.u > .1 && !tried.has(track.id) && early.defence.fire(track.id)) tried.add(track.id) }); for (const track of early.defence.state.tracks) if (tried.has(track.id)) { shots++; if (track.status === 'down') down++ } }
  assert.ok(down / shots < .35, `${down} of ${shots}`)
})
test('the crew fires when the player is away, better on high alert, and never at harmless ones', () => {
  const share = alert => { let down = 0, all = 0; for (let seed = 1; seed < 60; seed++) { const world = setup({ alert, interceptors: 12 }, seed); world.defence.begin(); run(world, {}); for (const track of world.defence.state.tracks) if (track.worth) { all++; if (track.status === 'down') down++ } else assert.equal(track.shot, 0) } return down / all }
  const low = share(0), high = share(2); assert.ok(low > .55 && high > low + .05 && high <= 1, `${low} ${high}`)
})
test('a drill costs nothing and uses no real interceptors', () => {
  const world = setup({ treasury: 500, mood: 60, tension: 40 }), before = JSON.stringify(world.country.save()); world.defence.begin(true); run(world, { manual: true }, track => { if (track.u > .7) world.defence.fire(track.id) })
  assert.equal(world.defence.state.phase, 'over'); assert.equal(JSON.stringify(world.country.save()), before); assert.ok(world.seen.some(([kind]) => kind === 'drill over')); world.defence.clear(); assert.equal(world.defence.hud().phase, 'quiet')
})
test('Korvath attacks when the tension is high, never when it is calm, and answers a strike', () => {
  const waiting = tension => { const world = setup({ tension, interceptors: 12 }, 9); let first = 0; for (let t = 0; t < 3600 && !first; t++) { world.country.state.tension = tension; world.defence.update(1); if (world.defence.active()) first = t } return first }
  assert.equal(waiting(20), 0); const high = waiting(90); assert.ok(high > 60 && high < 1000, `${high}`)
  const usual = Array.from({ length: 12 }, (_, i) => { const world = setup({ tension: 35 }, i + 1); let t = 0; while (t < 20000 && !world.defence.active()) { t++; world.country.state.tension = 35; world.defence.update(1) } return t }), mean = usual.reduce((a, b) => a + b) / 12; assert.ok(mean > 600 && mean < 3600, `${mean}`)
  let answers = 0; for (let seed = 1; seed < 40; seed++) { const world = setup({ tension: 40 }, seed); world.defence.provoke(); for (let t = 0; t < 130; t++) world.defence.update(1); if (world.seen.some(([kind]) => kind === 'warning')) answers++ } assert.ok(answers > 20 && answers < 39, `${answers}`)
  const held = setup({}, 3); held.defence.provoke(); for (let t = 0; t < 400; t++) held.defence.update(1, { free: false }); assert.equal(held.seen.length, 0)
})
test('an exercise in the field gives time for the way, costs nothing, and the crew helps out', () => {
  const country = createCountry({ mood: 60 }, () => .999), before = JSON.stringify(country.save()), defence = createDefence({ country, random: seeded(3), limit: () => 90 }); defence.begin(true, 5, true); assert.equal(defence.hud().left, 90); assert.ok(defence.state.field)
  for (let t = 0; t < 40; t++) defence.update(1); assert.equal(defence.hud().left, 50); defence.hurry(5); assert.equal(defence.hud().left, 5)
  run({ defence }, {}); assert.equal(defence.state.phase, 'over'); assert.ok(defence.state.tracks.some(track => track.status === 'down')); assert.equal(JSON.stringify(country.save()), before); defence.clear(); assert.equal(defence.state.field, false)
})
test('a surprise missile: sirens first, then the battery destroys it, at every city sooner or later', () => {
  const seen = [], places = new Set(), surprise = createSurprise({ places: BATTERIES, random: seeded(8), tell: (kind, detail) => { seen.push([kind, time]); if (kind === 'siren') places.add(detail.id) } }); let time = 0
  for (; time < 7200; time += .1) surprise.update(.1, { near: { x: 500, z: 250 } })
  const of = kind => seen.filter(([name]) => name === kind), rounds = of('siren').length; assert.ok(rounds > 14 && rounds < 45, `${rounds}`); assert.equal(places.size, BATTERIES.length)
  assert.ok(of('fired').length >= rounds - 1 && of('down').length >= rounds - 1 && !of('hit').length); assert.ok(of('siren')[0][1] > 60 && of('siren')[0][1] < 160); assert.ok(of('fired')[0][1] - of('siren')[0][1] > 9)
  const held = createSurprise({ places: BATTERIES, random: seeded(2) }); for (let t = 0; t < 2000; t++) held.update(1, { free: false }); assert.equal(held.hud(), null)
})
test('interceptors are bought one at a time up to the limit and are saved', () => {
  const { country, defence } = setup({ treasury: 1000, interceptors: 10 }); assert.ok(defence.buy() && defence.buy()); assert.equal(defence.buy(), false); assert.equal(country.state.interceptors, INTERCEPTORS_MAX); assert.equal(country.state.treasury, 960)
  assert.equal(createCountry(country.save()).state.interceptors, 12); country.state.treasury = 5; country.state.interceptors = 0; assert.equal(defence.buy(), false); defence.begin(); for (let t = 0; t < 60; t++) defence.update(.5, { manual: true }); assert.ok(defence.state.tracks.every(track => !defence.fire(track.id)))
})
