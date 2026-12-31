// Flies State One to every stop and steps out, without waiting for pictures: node scripts/trip-check.mjs   (needs the dev server)
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 320, height: 180 } }), errors = []; page.on('pageerror', e => errors.push(e.message))
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 80000 })
  console.log(JSON.stringify(await page.evaluate(() => {
    const game = window.__open, d = game.debug, g = d.government, out = [], skip = s => { for (let i = 0; i < s * 20; i++) d.simulate(1 / 20) }, room = (x, z) => d.walker.place(-220 + x, -1774 + z, 0, d.walker.y + .1)
    game.start(); game.setThreat('peace'); const jet = d.vehicles.find(v => v.id === 'state-airliner-0'), foot = () => { const { body: b } = jet, c = Math.cos(b.heading), s = Math.sin(b.heading); d.standAt(b.x + c * jet.door.x - s * jet.door.z, b.z + s * jet.door.x + c * jet.door.z, 0) }
    for (const stop of ['home', 'airport', 'capital']) {
      foot(); const text = g.spot()?.text; g.use(); skip(2); const inside = g.state.where; room(-.9, -5.6); skip(.2); g.use(); const went = game.government.flyTo(stop); skip(4); const early = g.spot()?.text; skip(50); room(-2.2, 6.6); skip(.2); const leave = g.spot()?.text; g.use(); skip(2)
      const w = d.walker, near = d.vehicles.filter(v => v.kind === 'car').map(v => ({ id: v.id, far: Math.round(Math.hypot(v.body.x - w.x, v.body.z - w.z)), health: v.body.health })).sort((a, b) => a.far - b.far)[0]
      out.push({ stop, text, inside, went, early, leave, outside: g.state.where === null, at: [Math.round(w.x), Math.round(w.z)], offGround: +(w.y - d.map.heightAt(w.x, w.z)).toFixed(2), jetHealth: jet.body.health, jetHit: !!d.colliders.bodyContact(jet.body), near })
    }
    return out
  }), null, 1))
} catch (e) { console.log('FAILED', e.message.slice(0, 400)) }
console.log('errors', errors); await browser.close()
