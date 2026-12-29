// Pictures of the state events and the missile defence: node scripts/event-shots.mjs [speech,fireworks,flypast,drill,attack]
import { chromium } from 'playwright'
const wanted = (process.argv[2] || 'speech,fireworks,flypast,drill,attack').split(','), out = name => ({ path: `artifacts/ev-${name}.jpg`, type: 'jpeg', quality: 84 })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), began = Date.now()
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = []; page.setDefaultTimeout(9000)
page.on('pageerror', e => errors.push(e.stack?.split('\n').slice(0, 3).join(' | '))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)) })
const wait = ms => page.waitForTimeout(ms), run = (fn, arg) => page.evaluate(fn, arg), log = (...a) => console.log(((Date.now() - began) / 1000).toFixed(1), ...a)
const state = () => run(() => { const d = window.__open.debug, g = d.government, c = g.country.state; return { where: g.state.where, event: g.events.state.id, t: +g.events.state.t.toFixed(1), watching: g.events.state.watching, mood: Math.round(c.mood), money: Math.round(c.treasury), tension: Math.round(c.tension), hours: +d.state.hours.toFixed(1), fps: d.state.fps, calls: d.renderer.info.render.calls, points: d.renderer.info.render.points } })
const until = async t => { await page.waitForFunction(() => window.__open.debug.government.events.state.id, null, { timeout: 20000 }); await page.waitForFunction(v => { const e = window.__open.debug.government.events.state; return !e.id || e.t >= v }, t, { timeout: 70000 }) }
async function office() { await run(() => { const g = window.__open.debug.government; if (g.state.where !== 'office') g.go('office') }); await page.waitForFunction(() => { const g = window.__open.debug.government; return g.state.where === 'office' && !g.state.cover }, null, { timeout: 20000 }); await wait(300) }
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 90000 })
  await run(() => { window.__open.start(); const d = window.__open.debug; d.standAt(-220, -1757.6, 0); d.rig.snap(0) }); await wait(800)
  if (wanted.includes('speech')) {
    await office(); await run(() => { const g = window.__open.debug.government, w = window.__open.debug.walker; w.place(-219.4, -1768.9, 0, 170.2); g.use() }); await wait(500); await page.getByRole('tab', { name: 'Events' }).click(); await wait(400); await page.screenshot(out('panel'))
    log('speech', await run(() => window.__open.government.hold('speech', 'taxes')))
    for (const [i, t] of [[0, 3], [1, 7.6], [2, 12.2], [3, 16.8], [4, 21.4]]) { await until(t); if (i === 1) log(await state()); await page.screenshot(out(`speech${i}`)) } await page.waitForFunction(() => !window.__open.debug.government.events.state.id, null, { timeout: 20000 }); log('after', await state())
  }
  if (wanted.includes('fireworks')) { await office(); log('fireworks', await run(() => window.__open.government.hold('fireworks'))); for (const [i, t] of [[0, 3.1], [1, 6.5], [2, 14], [3, 30.5], [4, 45], [5, 56], [6, 62.5]]) { await until(t); if (i % 2) log(await state()); await page.screenshot(out(`fire${i}`)) } }
  if (wanted.includes('flypast')) { await office(); log('flypast', await run(() => window.__open.government.hold('flypast'))); for (const [i, t] of [[0, 8], [1, 13.2], [2, 16.2], [3, 17.4], [4, 20], [5, 25], [6, 38.2], [7, 40]]) { await until(t); if (i % 2) log(await state()); await page.screenshot(out(`fly${i}`)) } }
  if (wanted.includes('drill')) {
    await run(() => window.__open.debug.government.go('bunker', true)); await wait(4500); await run(() => { const d = window.__open.debug; d.walker.place(-220, -1774 + 4.4, 0, 110.5); d.rig.snap(0) }); await page.waitForFunction(() => window.__open.debug.government.spot()?.text, null, { timeout: 9000 }); await wait(300); await page.keyboard.press('KeyF'); await wait(700)
    log(await run(() => ({ spot: window.__open.debug.government.spot()?.text, open: !!document.querySelector('[role=tablist]'), where: window.__open.debug.government.state.where, raid: window.__open.debug.government.defence.state.phase })))
    await page.getByRole('tab', { name: 'Defence' }).click(); await wait(300); await page.screenshot(out('defence')); await page.getByRole('button', { name: 'Start a practice drill' }).click(); await wait(1500); await page.screenshot(out('drill0'))
    const end = Date.now() + 60000; let shots = 0
    while (Date.now() < end) { const next = await run(() => { const { state: s } = window.__open.debug.government.defence; return { phase: s.phase, ready: s.tracks.find(k => k.status === 'coming' && k.worth && k.u > .62 && k.u < .82)?.id, best: Math.max(0, ...s.tracks.map(k => k.u)) } }); if (next.phase === 'over') break; if (next.ready) { if (!shots) await page.screenshot(out('drill1')); await page.keyboard.press(`Digit${next.ready}`); if (++shots === 2) { await wait(900); await page.screenshot(out('drill2')) } } await wait(150) }
    await wait(500); await page.screenshot(out('drill3')); log('drill', shots, await run(() => window.__open.debug.government.defence.state.result))
  }
  if (wanted.includes('surprise')) {
    await run(() => { const d = window.__open.debug; d.state.hours = 16; d.standAt(420, 130, 1.5); d.rig.snap(1.5); d.rig.pitch = -.3; d.government.surprise.begin(null, { id: 'town', name: 'Marlow Town', x: 329, z: 23, hx: 7, hz: 7.6, guards: { x: 500, z: 250 } }) }); await wait(1500); await page.screenshot(out('sur0'))
    const until2 = (name, extra) => page.waitForFunction(([s, e]) => { const { state: k } = window.__open.debug.government.surprise; return k.phase === 'quiet' || k.tracks.some(q => q.status === s && k.t - (q.ended || q.shot) > e) }, [name, extra], { timeout: 40000 })
    await until2('locked', .9); await page.screenshot(out('sur1')); await until2('locked', 1.9); await page.screenshot(out('sur2')); await until2('down', .3); await page.screenshot(out('sur3')); await wait(900); await page.screenshot(out('sur4')); log('surprise', await state())
    for (const [id, x, z, h, hour] of [['town', 350, 42, -.85, 15], ['home', -696, 716, 1.0, 10], ['airport', 806, 1352, .95, 17]]) { await run(([px, pz, a, b]) => { const d = window.__open.debug; d.state.hours = b; d.standAt(px, pz, a); d.rig.snap(a); d.rig.pitch = .06 }, [x, z, h, hour]); await wait(900); await page.screenshot(out(`bat-${id}`)) }
  }
  if (wanted.includes('tower')) {
    const at = id => run(name => { const d = window.__open.debug, g = d.government, t = g.towers.find(k => k.id === name); if (g.state.where) g.reset(); d.state.hours = name === 'airport' ? 18.6 : 14; d.standAt(t.plane.x - 26, t.plane.z - 9 * Math.cos(t.plane.heading), 1.5); d.rig.snap(Math.atan2(t.x - t.plane.x + 26, -(t.z - t.plane.z))); return t.name }, id)
    for (const id of (process.argv[3] || 'home,airport,capital').split(',')) {
      log(await at(id)); await run(() => { const d = window.__open.debug, w = d.walker, x = w.x, z = w.z; w.place(x - 400, z, 1.5, 300); d.government.defence.begin(true, 5, true); w.place(x, z, 1.5, 300) }); await wait(1100); log(await run(() => window.__open.debug.government.hud().raid.goal), await run(() => window.__open.debug.government.defence.hud().left)); await page.screenshot(out(`tower-${id}0`))
      await run(name => { const d = window.__open.debug, t = d.government.towers.find(k => k.id === name); d.standAt(t.door.x, t.door.z, 1.5) }, id); await wait(600); log(await run(() => window.__open.debug.government.spot()?.text)); await page.keyboard.press('KeyF'); await wait(1500); await page.screenshot(out(`tower-${id}1`))
      const end = Date.now() + 45000; let shots = 0
      while (Date.now() < end) { const next = await run(() => { const { state: s } = window.__open.debug.government.defence; return { phase: s.phase, ready: s.tracks.find(k => k.status === 'coming' && k.worth && k.u > .62 && k.u < .82)?.id, down: s.tracks.some(k => k.status === 'down' && s.t - k.ended > .15 && s.t - k.ended < .7) } }); if (next.phase === 'over') break; if (next.down && shots < 9) { shots = 9; await page.screenshot(out(`tower-${id}3`)); if (id !== 'home') break } if (next.ready) { await page.keyboard.press(`Digit${next.ready}`); if (!shots++) { await wait(1300); await page.screenshot(out(`tower-${id}2`)) } } await wait(120) }
      log(await run(() => window.__open.debug.government.defence.state.result), await state()); await run(() => { window.__open.debug.government.reset() }); await wait(300)
    }
  }
  if (wanted.includes('attack')) {
    await run(() => { const g = window.__open.debug.government; window.__open.government.close(); if (g.state.where) g.go(null) }); await wait(1800); await run(() => { const d = window.__open.debug; d.state.hours = 15; d.standAt(-250, -1715, 1.3); d.rig.snap(1.3); d.rig.pitch = -.3; d.government.defence.begin(false, 5) }); await wait(1500); log('time to get there', await run(() => window.__open.debug.government.defence.hud().left)); await page.screenshot(out('attack0')); await run(() => window.__open.debug.government.defence.hurry())
    let n = 1; for (const event of ['locked', 'down', 'locked', 'down']) { await page.waitForFunction(e => { const { state: s } = window.__open.debug.government.defence; return s.phase === 'over' || s.tracks.some(k => k.status === e && (e === 'locked' ? s.t - k.shot > 1.1 : s.t - k.ended < .6)) }, event, { timeout: 60000 }); await page.screenshot(out(`attack${n++}`)); await wait(700) }
    await page.waitForFunction(() => window.__open.debug.government.defence.state.phase === 'over', null, { timeout: 60000 }); await page.screenshot(out('attack5')); log('attack', await run(() => window.__open.debug.government.defence.state.result), await state())
    await run(() => { const d = window.__open.debug; d.state.hours = 11; d.camera.position.set(0, 0, 0); d.standAt(-746, -1692, .6); d.rig.snap(-.9); d.rig.pitch = .12 }); await wait(900); await page.screenshot(out('launcher'))
  }
} catch (e) { log('FAILED', e.message.slice(0, 400)); await page.screenshot(out('failed')) }
console.log('errors', JSON.stringify([...new Set(errors)].slice(0, 6), null, 1)); await browser.close()
