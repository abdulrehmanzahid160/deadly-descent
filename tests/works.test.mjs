import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorks, RENT } from '../src/open/government/works.js'
import { design, PLOTS, STYLES } from '../src/open/towers/grammar.js'

function setup(treasury = 900) {
  const plots = PLOTS.map(p => ({ ...p, y: 10, built: null, progress: 0 })), said = [], party = []
  const towers = {
    plots, preview: (id, seed, style) => { const { name, floors, height, cost, style: kind } = design(plots.find(p => p.id === id), { seed, style }); return { name, floors, height, cost, style: kind } },
    order(id, { seed, style }) { const p = plots.find(k => k.id === id); p.built = { seed, style }; p.progress = .001; return true }, tearDown(id) { const p = plots.find(k => k.id === id); p.built = null; p.progress = 0 },
  }
  const country = { state: { treasury, mood: 60, rent: 0 } }
  const works = createWorks({ towers, country, map: { heightAt: () => 10 }, sparks: { later: (_, act) => act(), burst: (...at) => party.push(at) }, toast: text => said.push(text), random: () => .37 })
  const done = id => { const p = plots.find(k => k.id === id); p.progress = 1; works.event('done', { id, x: p.x, y: 200, z: p.z }) }
  return { works, country, plots, said, party, done }
}
test('a tower costs what was offered, and pays rent only when it is finished', () => {
  const { works, country, done, said, party } = setup(), [a] = PLOTS, plan = works.offer(a.id, 'deco')
  assert.deepEqual(works.offer(a.id, 'deco'), plan) // The same design until another is asked for.
  assert.deepEqual(works.order(a.id, 'deco'), plan); assert.equal(country.state.treasury, 900 - plan.cost); assert.equal(country.state.rent, 0)
  assert.ok(works.shot); done(a.id)
  assert.ok(Math.abs(country.state.rent - plan.cost * RENT) < 1e-9); assert.equal(country.state.mood, 63); assert.match(said.at(-1), /finished/); assert.ok(party.length > 5 && party.every(([, , , { color, second }]) => color.length === 3 && second.length === 3))
  assert.equal(works.hud().plots[0].built.name, plan.name)
})
test('no money, a busy crew and a taken plot each stop an order', () => {
  const poor = setup(20); assert.equal(poor.works.order(PLOTS[0].id, 'needle'), null); assert.equal(poor.country.state.treasury, 20); assert.equal(poor.plots[0].built, null)
  const rich = setup(5000); assert.ok(rich.works.order(PLOTS[0].id, 'needle')); assert.equal(rich.works.order(PLOTS[1].id, 'twist'), null); rich.done(PLOTS[0].id)
  assert.equal(rich.works.order(PLOTS[0].id, 'twist'), null); assert.ok(rich.works.order(PLOTS[1].id, 'twist')); assert.equal(rich.works.tearDown(PLOTS[1].id), false); assert.equal(rich.works.order('nowhere', 'twist'), null)
  assert.ok(rich.works.tearDown(PLOTS[0].id)); assert.equal(rich.country.state.rent, 0)
})
test('the camera stays above the ground, follows every style to the top, and lets go by itself', () => {
  for (const style of Object.keys(STYLES)) {
    const { works, plots, done } = setup(5000), [p] = plots; works.order(p.id, style)
    for (let t = 0; t <= 40; t++) { p.progress = Math.min(.999, t / 40); works.update(1); const { eye, aim } = works.shot; assert.ok(eye.y > 14 && aim.y >= 10 && Math.hypot(eye.x - p.x, eye.z - p.z) > 40, `${style} ${t}`) }
    done(p.id); for (let i = 0; i < 12; i++) works.update(1); assert.equal(works.shot, null)
  }
  const { works } = setup(); assert.equal(works.look(PLOTS[0].id), false); assert.equal(works.skip(), false)
})
