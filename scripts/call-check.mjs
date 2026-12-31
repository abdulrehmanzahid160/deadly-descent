// Calls the president's plane to every airfield, boards it and flies on, without waiting for pictures: node scripts/call-check.mjs   (needs the dev server)
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 320, height: 180 } }), errors = []; page.on('pageerror', e => errors.push(e.message))
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 80000 })
  console.log(JSON.stringify(await page.evaluate(() => {
    const game = window.__open, d = game.debug, g = d.government, out = [], skip = s => { for (let i = 0; i < s * 20; i++) d.simulate(1 / 20) }
    const near = jet => { const { body: b } = jet, c = Math.cos(b.heading), s = Math.sin(b.heading); d.standAt(b.x + c * jet.door.x - s * jet.door.z, b.z + s * jet.door.x + c * jet.door.z, 0) }
    game.start(); game.setThreat('peace')
    for (const [name, x, z] of [['home, own plane in its hall', -850, 800], ['airport', 420, 1350], ['airport again', 420, 1350], ['capital', -400, -1660], ['town, far from any airfield', 500, 300]]) {
      d.standAt(x, z, 0); skip(.5); const called = game.callPlane(), flying = d.statePlanes.filter(j => d.shuttle.has(j)).map(j => j.name); let t = 0; while (d.statePlanes.some(j => d.shuttle.has(j)) && t < 120) { skip(1); t++ }
      const jet = [...d.statePlanes].sort((a, b) => Math.hypot(a.body.x - x, a.body.z - z) - Math.hypot(b.body.x - x, b.body.z - z))[0]; skip(1); near(jet); skip(.2); const text = g.spot()?.text
      out.push({ name, called, flying, seconds: t, jet: jet.name, at: [Math.round(jet.body.x), Math.round(jet.body.z)], onGround: jet.body.onGround, health: jet.body.health, hit: !!d.colliders.bodyContact(jet.body), text })
    }
    // Aboard State Two at home, and on to the capital.
    d.standAt(-850, 800, 0); game.callPlane(); skip(70); const jet = d.statePlanes.find(j => Math.hypot(j.body.x + 850, j.body.z - 800) < 80); near(jet); skip(.2); g.use(); skip(2)
    const went = game.government.flyTo('capital'); skip(55); out.push({ name: 'flight', from: jet.name, where: g.state.where, went, at: [Math.round(jet.body.x), Math.round(jet.body.z)] })
    return out
  }), null, 1))
} catch (e) { console.log('FAILED', e.message.slice(0, 400)) }
console.log('errors', errors); await browser.close()
