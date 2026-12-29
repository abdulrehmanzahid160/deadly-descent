import test from 'node:test'
import assert from 'node:assert/strict'
import { createCountry, estimate, TARGETS, DECISIONS, MISSILES_MAX } from '../src/open/government/country.js'

const run = (country, minutes) => { const events = []; for (let i = 0; i < minutes * 60; i++) { const e = country.update(1); if (e) events.push(e) } return events }
const never = () => .999

test('a country left alone stays calm and solvent', () => {
  const c = createCountry({}, never), start = c.state.treasury; run(c, 20)
  assert.ok(c.state.treasury > start && c.state.treasury < start + 400, `${c.state.treasury}`); assert.ok(c.state.mood > 58 && c.state.mood < 70); assert.equal(c.protest, false)
})
test('higher taxes fill the treasury and bring protests, lower ones do the opposite', () => {
  const high = createCountry({}, never), low = createCountry({}, never)
  for (const id of ['income', 'business', 'fuel']) { high.setTax(id, 50); low.setTax(id, 5) }
  assert.ok(high.income() > createCountry().income() * 1.4 && low.income() < createCountry().income() * .4)
  const events = run(high, 8); run(low, 8)
  assert.ok(events.includes('protest') && high.protest); assert.ok(low.state.mood > 70 && low.state.mood > high.state.mood + 30); assert.ok(high.state.treasury > low.state.treasury)
  for (const id of ['income', 'business', 'fuel']) high.setTax(id, 12)
  assert.ok(run(high, 8).includes('calm') && !high.protest)
})
test('spending costs money and lifts the mood', () => {
  const a = createCountry({}, never), b = createCountry({}, never); for (const id of ['police', 'roads', 'hospitals']) b.setBudget(id, 5)
  assert.ok(b.spending() > a.spending() + 40 && b.moodGoal() > a.moodGoal() + 10)
  b.setBudget('roads', 99); assert.equal(b.state.budgets.roads, 5); b.setTax('income', -5); assert.equal(b.state.taxes.income, 0)
})
test('decisions come up one at a time and are carried out', () => {
  const c = createCountry(); assert.ok(run(c, 4).includes('decision')); const { treasury } = c.state, first = c.state.decision, option = first.options[0]
  assert.equal(c.decide(7), null); assert.equal(c.decide(0), option); assert.equal(c.state.decision, null); assert.ok(Math.abs(c.state.treasury - treasury - (option.money || 0)) < 1e-9)
  for (const d of DECISIONS) assert.equal(d.options.length, 3)
})
test('only enemy bases and test sites can be struck for real', () => {
  const c = createCountry({ missiles: 4 })
  for (const target of TARGETS) assert.equal(c.canLaunch(target.id), target.kind !== 'Own city')
  assert.equal(c.spendMissile('town'), false); assert.equal(c.spendMissile('capital'), false); assert.equal(c.state.missiles, 4)
  const { tension } = c.state; assert.ok(c.spendMissile('korvath-port')); assert.equal(c.state.missiles, 3); assert.ok(c.state.tension > tension)
  for (let i = 0; i < 3; i++) c.spendMissile('ice-range')
  assert.equal(c.canLaunch('ice-range'), false); c.state.treasury = 1000; for (let i = 0; i < 9; i++) c.buyMissile(); assert.equal(c.state.missiles, MISSILES_MAX)
})
test('what was saved comes back, and nonsense does not', () => {
  const c = createCountry(); c.setTax('fuel', 40); c.setAlert(2); c.state.treasury = 123.4; const again = createCountry(JSON.parse(JSON.stringify(c.save())))
  assert.equal(again.state.taxes.fuel, 40); assert.equal(again.state.alert, 2); assert.equal(again.state.treasury, 123.4)
  const odd = createCountry({ treasury: 'x', mood: 900, taxes: { income: NaN }, missiles: -4 }); assert.equal(odd.state.treasury, 900); assert.equal(odd.state.mood, 100); assert.equal(odd.state.taxes.income, 22); assert.equal(odd.state.missiles, 0)
})
test('estimates grow with the yield', () => { const t = TARGETS[2], a = estimate(t, 20), b = estimate(t, 800); assert.ok(b.rings[0].km > a.rings[0].km * 3 && a.distance > 500 && a.flight > 60) })
