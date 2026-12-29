// Pictures of the air battle and the parachute: node scripts/sky-shots.mjs [battle,eject,jump]
import { chromium } from 'playwright'
const wanted = (process.argv[2] || 'battle,eject,jump').split(','), out = name => ({ path: `artifacts/sky-${name}.jpg`, type: 'jpeg', quality: 84 })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), began = Date.now()
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = []; page.setDefaultTimeout(12000)
page.on('pageerror', e => errors.push(e.stack?.split('\n').slice(0, 3).join(' | '))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)) })
const wait = ms => page.waitForTimeout(ms), run = (fn, arg) => page.evaluate(fn, arg), log = (...a) => console.log(((Date.now() - began) / 1000).toFixed(1), ...a)
// Puts the player at the controls of an aircraft that is already flying.
const aloft = async (...args) => { await run(name => { const d = window.__open.debug; window.__open.goHome(); d.enter(d.vehicles.find(k => k.id === name)) }, args[0]); await page.waitForFunction(() => window.__open.debug.player.body, null, { timeout: 15000 }); await fly(...args) }
const fly = (id, x, y, z, heading, speed) => run(([name, px, py, pz, h, v]) => { const d = window.__open.debug, item = d.vehicles.find(k => k.id === name), b = item.body; b.place(px, pz, h); Object.assign(b, { y: py, vx: Math.sin(h) * v, vz: -Math.cos(h) * v, vy: 0, onGround: false, engine: 1, throttle: .7, gearDown: 0 }) }, [id, x, y, z, heading, speed])
const info = () => run(() => { const d = window.__open.debug, s = d.combat.state, b = d.vehicles.find(k => k.id === 'fighter').body; return { on: s.on, left: s.enemies.filter(e => e.alive).length, lock: +s.lock.toFixed(2), far: Math.round(s.target?.far || 0), missiles: s.missiles.map(m => (m.own ? 'own' : 'enemy') + Math.round(m.t * 10) / 10), health: +b.health.toFixed(2), alt: Math.round(b.altitude), chute: d.chute.state.on ? `${d.chute.state.phase} ${Math.round(d.chute.state.height)}` : null, fps: d.state.fps, kills: d.state.kills } })
// Steers the fighter to the nearest enemy, like a player would with the keys.
const chase = () => run(() => { const d = window.__open.debug, g = d.input.held, b = d.vehicles.find(k => k.id === 'fighter').body, e = d.combat.enemies().sort((p, q) => p.far - q.far)[0]; for (const k of ['arrowLeft', 'arrowRight', 'arrowUp', 'arrowDown']) g[k] = false; if (!e) return; const turn = Math.atan2(Math.sin(Math.atan2(e.x - b.x, -(e.z - b.z)) - b.heading), Math.cos(Math.atan2(e.x - b.x, -(e.z - b.z)) - b.heading)), up = Math.atan2(e.y - b.y, Math.hypot(e.x - b.x, e.z - b.z)); g.arrowRight = turn > .06; g.arrowLeft = turn < -.06; g.arrowDown = up > .05; g.arrowUp = up < -.05 })
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 90000 }); await run(() => window.__open.start()); await wait(500); log('ready')
  if (wanted.includes('battle')) {
    await run(() => { window.__open.debug.state.hours = 10 }); await aloft('fighter', -300, 560, 500, .6, 95); await wait(900); await page.screenshot(out('b0')); await page.keyboard.press('KeyX'); await page.waitForFunction(() => window.__open.debug.combat.state.on, null, { timeout: 15000 }); await wait(500); log(await info()); await page.screenshot(out('b1'))
    const end = Date.now() + 70000, taken = {}, shot = async (name, delay = 0) => { if (taken[name]) return; taken[name] = 1; if (delay) await wait(delay); await page.screenshot(out(name)); log(name, await info()) }
    while (Date.now() < end) {
      await chase(); const s = await run(() => { const { state: k } = window.__open.debug.combat; return { on: k.on, lock: k.lock, own: k.missiles.filter(m => m.own && m.t > .25).length, danger: k.danger, near: Math.min(9e9, ...k.missiles.filter(m => !m.own).map(m => Math.hypot(m.x - window.__open.debug.player.x, m.z - window.__open.debug.player.z))), down: k.down } }); if (!s.on) break
      if (s.lock >= 1 && !s.own) { await shot('b2'); await page.keyboard.press('Space') } if (s.own) await shot('b3'); if (s.down) await shot('b4'); if (s.down) await shot('b5', 900)
      if (s.danger && s.near < 450) { await page.keyboard.press('KeyX'); await shot('b6', 300) } await wait(60)
    }
    await wait(300); await page.screenshot(out('b7')); log('end', await info())
  }
  if (wanted.includes('eject')) { await aloft('fighter', -300, 560, 500, .6, 95); await wait(300); await run(() => window.__open.debug.jump(true)); await wait(450); await page.screenshot(out('e0')); await wait(1500); await page.screenshot(out('e1')); log(await info()) }
  if (wanted.includes('jump')) {
    await run(() => { window.__open.debug.state.hours = 17; window.__open.setWaypoint(-700, 720) }); await aloft('heli-home', -860, 420, 880, .4, 12); await wait(900); await page.screenshot(out('j0')); await page.keyboard.press('KeyF'); await wait(1900); log(await info()); await page.screenshot(out('j1')); await page.keyboard.press('KeyF'); await wait(700); await page.screenshot(out('j2')); await wait(1800); log(await info()); await page.screenshot(out('j3'))
    await run(() => { window.__open.debug.input.held.forward = true }); await page.waitForFunction(() => { const { state: s } = window.__open.debug.chute; return !s.on || s.height < 14 }, null, { timeout: 60000 }); await page.screenshot(out('j4')); await page.waitForFunction(() => !window.__open.debug.chute.state.on, null, { timeout: 20000 }); await run(() => { window.__open.debug.input.held.forward = false }); await wait(700); log(await info()); await page.screenshot(out('j5'))
  }
  if (wanted.includes('halls')) {
    await run(() => { window.__open.debug.state.hours = 11 }); const views = { h0: [-40, -1604, 0, -.12], h1: [-90, -1634, 0, -.1], h2: [-30, -1640, -.5, -.02], h3: [26, -1626, -.5, 0], h4: [58, -1622, .1, .05], h5: [-10, -1650, -.2, 0] }
    for (const [name, [x, z, h, p]] of Object.entries(views)) { await run(([a, b, c, d]) => { const g = window.__open.debug; g.standAt(a, b, c); g.rig.snap(c); g.rig.pitch = d }, [x, z, h, p]); await wait(700); await page.screenshot(out(name)) }
    log('fps', await run(() => window.__open.debug.state.fps), 'calls', await run(() => window.__open.debug.renderer.info.render.calls))
    for (const id of ['state-airliner-0', 'state-bizjet-1', 'state-turboprop-2', 'state-plane-3', 'state-fighter-4', 'state-fighter-5']) log(id, await run(name => {
      const d = window.__open.debug, item = d.vehicles.find(k => k.id === name), b = item.body; window.__open.goHome(); d.walker.place(b.x + 3, b.z, 0); d.enter(item); for (let i = 0; i < 40; i++) d.simulate(1 / 30)
      const from = b.z; d.input.held.forward = true; let t = 0; while (t < 25 && b.z < -1618 && !b.crashed) { if (Math.hypot(b.vx, b.vz) > 9) d.input.held.forward = false; d.simulate(1 / 30); t += 1 / 30 } d.input.held.forward = false
      return { out: b.z > -1619, rolled: +(b.z - from).toFixed(1), seconds: +t.toFixed(1), health: b.health, crashed: b.crashed }
    }, id))
    log('helicopter', await run(() => { const d = window.__open.debug, item = d.vehicles.find(k => k.id === 'state-heli-6'), b = item.body; window.__open.goHome(); d.walker.place(b.x + 3, b.z, 0); d.enter(item); for (let i = 0; i < 40; i++) d.simulate(1 / 30); d.input.held.space = true; for (let i = 0; i < 240; i++) d.simulate(1 / 30); d.input.held.space = false; return { up: Math.round(b.altitude), health: b.health } }))
  }
  if (wanted.includes('roofs')) for (const [name, x, z, h, hours] of [['r0', 500, 215, .2, 13], ['r1', -90, -1652, 3.1, 13], ['r2', 500, 215, .2, 21.5]]) { await run(([a, b, c, t]) => { const g = window.__open.debug; window.__open.setWeather('storm'); g.weather.set('storm', 1); g.state.hours = t; g.standAt(a, b, c); g.rig.snap(c); g.rig.pitch = .05 }, [x, z, h, hours]); await wait(name === 'r0' ? 7000 : 1500); await page.screenshot(out(name)) }
  if (wanted.includes('weather')) {
    const look = async (name, kind, hours, x, z, h, p = 0) => { await run(([k, t, a, b, c, d]) => { const g = window.__open.debug; window.__open.setWeather(k); g.weather.set(k, 1); g.state.hours = t; g.standAt(a, b, c); g.rig.snap(c); g.rig.pitch = d }, [kind, hours, x, z, h, p]); await wait(1500); await page.screenshot(out(name)); log(name, await run(() => { const { state: s } = window.__open.debug.weather; return [s.now, s.cover.toFixed(2), s.fall.toFixed(2), s.snow, window.__open.debug.state.fps] })) }
    await look('w0', 'rain', 13, 500, 215, .2); await look('w1', 'storm', 15, -760, 640, 0, -.05); await run(() => { const d = window.__open.debug; d.weather.strike({ x: d.camera.position.x, y: d.camera.position.y, z: d.camera.position.z }) }); await run(() => { const d = window.__open.debug; d.walker.place(-760, 600, 0); let n = 0; const seen = () => { d.weather.state.flash = .9; const { array: a } = d.scene.children.find(o => o.renderOrder === 955).geometry.attributes.position; d.rig.snap(Math.atan2(a[0] - d.walker.x, -(a[2] - d.walker.z))); if (n++ < 40) requestAnimationFrame(seen) }; seen() }); await wait(500); await page.screenshot(out('w2'))
    await run(() => { window.__open.debug.weather.state.snow = 1 }); await look('w3', 'snow', 12, -220, -1712, 0); await look('w4', 'snow', 20.5, -220, -1700, .5); await run(() => { window.__open.debug.weather.state.snow = 0 }); await look('w5', 'storm', 22, 500, 215, .2); await look('w6', 'clear', 12, -760, 640, 0)
    await page.keyboard.press('KeyP'); await wait(500); await page.getByRole('button', { name: 'Settings' }).first().click(); await wait(500); await page.screenshot(out('w7'))
  }
} catch (error) { log('FAILED', error.message.slice(0, 300)); await page.screenshot(out('failed')) }
console.log('errors', errors.slice(0, 5)); await browser.close()
