// Pictures of wet roads, reflections and motion blur in the real game: node scripts/film-shots.mjs [wet,night,storm,drive,bench] [quality]
import fs from 'node:fs/promises'
import { chromium } from 'playwright'
const wanted = (process.argv[2] || 'wet,night,storm,drive').split(','), quality = process.argv[3] || 'high', began = Date.now()
// The same lock as shot.mjs: one test browser at a time.
for (;;) { try { await fs.mkdir('.shotlock'); break } catch { const age = await fs.stat('.shotlock').then(s => Date.now() - s.mtimeMs, () => 0); if (age > 120000) await fs.rm('.shotlock', { recursive: true, force: true }); if (Date.now() - began > 200000) { console.log('GAVE UP waiting for the browser'); process.exit(2) } await new Promise(r => setTimeout(r, 500)) } }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), errors = new Set()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(20000)
  page.on('pageerror', e => errors.add(e.stack?.split('\n').slice(0, 3).join(' | '))); page.on('console', m => { if (m.type() === 'error' || /shader|WebGL/i.test(m.text())) errors.add(m.text().slice(0, 1500)) })
  const run = (fn, arg) => page.evaluate(fn, arg), log = (...a) => console.log(((Date.now() - began) / 1000).toFixed(1), ...a), shot = async name => { await page.waitForTimeout(250); await page.screenshot({ path: `artifacts/film-${name}.jpg`, type: 'jpeg', quality: 86 }) }
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 100000 }); await run(() => window.__open.start())
  await run(q => window.__open.setQuality(q), quality); log('ready', quality)
  const soak = (w, hours) => run(([name, h]) => { const d = window.__open.debug; d.weather.set(name, 1); d.state.weather = name; d.WET.uWet.value = name === 'clear' ? 0 : 1; d.state.hours = h }, [w, hours])
  /** In the car of this name at a place on a road, already moving. */
  const drive = (x, z, kmh, id = 'limo-home') => run(([px, pz, v, car]) => { const d = window.__open.debug, near = d.map.nearestRoad(px, pz, 300), p = d.map.roadPose(near.road, near.s, d.map.laneOffset(near.road, 0, 1)); const vehicle = d.vehicles.find(k => k.id === car); d.enter(vehicle); for (let i = 0; i < 90; i++) d.simulate(1 / 30); vehicle.body.place(p.x, p.z, p.heading, v / 3.6); for (let i = 0; i < 20; i++) d.simulate(1 / 60) }, [x, z, kmh, id])
  if (wanted.includes('wet')) { await soak('rain', 17.6); await drive(500, 10, 30); await shot('wet'); await run(() => { window.__open.debug.input.look.x += .9 }); await shot('wet2') }
  if (wanted.includes('night')) { await soak('rain', 21.5); await drive(500, 10, 30); await shot('night'); await drive(330, 250, 30); await shot('night2') }
  if (wanted.includes('storm')) { await soak('storm', 12); await run(() => { window.__open.goHome() }); await page.waitForTimeout(400); await shot('home') }
  if (wanted.includes('drive')) { await soak('clear', 10); await drive(-400, 420, 190, 'ferrari'); await page.keyboard.down('KeyW'); await page.waitForTimeout(500); await shot('drive'); await page.keyboard.up('KeyW'); log(await run(() => JSON.stringify({ blur: window.__open.debug.film.material.uniforms.uBlur.value, n: window.__open.debug.film.material.uniforms.uCount.value, fps: window.__open.debug.state.fps, kmh: window.__open.debug.player.speed * 3.6 }))) }
  if (wanted.includes('bench')) for (const [q, look] of [['medium', 'off'], ['medium', 'full'], ['high', 'off'], ['high', 'full']]) {
    await run(([a, b]) => { window.__open.setQuality(a); window.__open.setFilm(b) }, [q, look]); await soak('rain', 21.5); await drive(500, 10, 40); await page.waitForTimeout(600)
    log(q, look, await run(() => { const d = window.__open.debug, gl = d.renderer.getContext(), px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < 40; i++) { d.present(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) } return ((performance.now() - t) / 40).toFixed(1) + ' ms' }))
  }
  log('errors', [...errors].slice(0, 4).join('\n') || 'none')
} finally { await browser.close(); await fs.rm('.shotlock', { recursive: true, force: true }) }
