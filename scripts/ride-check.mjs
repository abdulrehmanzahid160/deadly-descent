// Plays it like a player would, without waiting for real time: jumps out of the helicopter in different places, lands, is picked up, gets in and
// travels on. Then a motorcade trip with the cleared road: node scripts/ride-check.mjs [part of a name]   (needs the dev server)
import { chromium } from 'playwright'
const only = process.argv[2]
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)) })
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 60000 }); await page.evaluate(() => { window.__open.start(); window.__open.setThreat('peace'); window.__open.setWeather('clear') })
  for (const [name, x, z, go] of [['valley', -1100, -500, 'heli'], ['beside Valley Road', -262, 200, 'car'], ['Mirror Lake', -432, -200, 'boat'], ['the sea at the edge of the map', -900, 1880, 'boat']].filter(([label]) => !only || label.includes(only))) console.log(JSON.stringify(await page.evaluate(([label, px, pz, kind]) => {
    const game = window.__open, d = game.debug, skip = (s, until = () => false) => { let t = 0; for (; t < s && !until(); t += 1 / 30) d.simulate(1 / 30); return Math.round(t) }, held = d.input.held, v = id => d.vehicles.find(k => k.id === id)
    d.toHome(); d.enter(v('heli-airport')); skip(1); const b = d.player.body; Object.assign(b, { x: px, z: pz, y: d.map.heightAt(px, pz) + 320, vx: 0, vy: 0, vz: 0, onGround: false, engine: 1, heading: 3 }); skip(.3)
    d.interact(); const jumped = d.chute.state.on; const fall = skip(90, () => !d.chute.state.on || d.chute.state.phase === 'float'), afloat = d.chute.state.phase === 'float' && d.chute.state.on; skip(.2)
    const sent = d.pickup.state.kind, came = skip(70, () => ['there', 'hover'].includes(d.pickup.state.phase) || d.state.mode !== 'foot'), ride = d.pickup.state.vehicle
    if (d.state.mode === 'foot' && ride) { // Walks to it and gets in.
      let t = 0; for (; t < 40 && d.state.mode === 'foot'; t += 1 / 30) { const dx = ride.body.x - d.walker.x, dz = ride.body.z - d.walker.z; d.rig.yaw = Math.atan2(dx, -dz); held.forward = true; held.shift = true; if (Math.hypot(dx, dz) < ride.body.hw + 1.9 || t > 20 && Math.hypot(dx, dz) < ride.body.hl + 2) d.interact(); d.simulate(1 / 30) } held.forward = held.shift = false }
    skip(3); const mode = d.state.mode, from = { x: d.player.x, z: d.player.z }; let trip = ''
    if (mode === 'car') { game.autoDrive('town'); skip(25); trip = `${Math.round(Math.hypot(d.player.x - from.x, d.player.z - from.z))} m driven` } else { if (mode === 'heli') held.space = true; else held.forward = true; skip(8); held.space = held.forward = false; trip = mode === 'heli' ? `${Math.round(d.player.y - d.map.heightAt(d.player.x, d.player.z))} m up` : `${Math.round(Math.hypot(d.player.x - from.x, d.player.z - from.z))} m on the water` }
    return { label, jumped, at: [Math.round(from.x), Math.round(from.z)], fall, afloat, sent, came, mode, ok: mode === kind, trip, health: d.player.body?.health, left: d.pickup.state.phase }
  }, [name, x, z, go])))
  await page.waitForTimeout(300); await page.screenshot({ path: 'artifacts/ride-c0.jpg', type: 'jpeg', quality: 86 }); if (only) throw new Error('only that one')
  // The motorcade in the chase camera, with the helicopter in view.
  await page.evaluate(() => { const d = window.__open.debug; d.toHome(); d.state.hours = 11; d.enter(d.vehicles.find(k => k.id === 'limo-home')); for (let i = 0; i < 90; i++) d.simulate(1 / 30); d.autoDrive('town'); d.setEscort(true); for (let i = 0; i < 30 * 92; i++) d.simulate(1 / 30) })
  await page.waitForTimeout(6500); await page.screenshot({ path: 'artifacts/ride-c1.jpg', type: 'jpeg', quality: 86 }); await page.evaluate(() => { const d = window.__open.debug; for (let i = 0; i < 30 * 5; i++) d.simulate(1 / 30) }); await page.waitForTimeout(400); await page.screenshot({ path: 'artifacts/ride-c2.jpg', type: 'jpeg', quality: 86 })
  const seconds = await page.evaluate(() => { const d = window.__open.debug; let worst = 0, sum = 0, n = 0; for (let i = 0; i < 30 * 50; i++) { const t = performance.now(); d.simulate(1 / 30); const ms = performance.now() - t; worst = Math.max(worst, ms); sum += ms; n++ } return { arrived: d.autopilot.state.arrived, left: Math.round(d.autopilot.state.left), ms: +(sum / n).toFixed(2), worst: +worst.toFixed(1) } }); console.log('motorcade', JSON.stringify(seconds))
  await page.evaluate(() => { const d = window.__open.debug; d.toHome(); d.standAt(-900, -700, 1) }); await page.waitForTimeout(300); await page.keyboard.press('KeyU'); await page.waitForTimeout(300); console.log('U sends', await page.evaluate(() => window.__open.debug.pickup.state.kind)); await page.waitForTimeout(2500)
  console.log('fps', await page.evaluate(() => window.__open.debug.state.fps))
} catch (e) { console.log('FAILED', e.message.slice(0, 500)) }
console.log('errors', errors); await browser.close()
