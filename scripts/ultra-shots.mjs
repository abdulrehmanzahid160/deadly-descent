// Pictures of an ultra war from the ground: node scripts/ultra-shots.mjs. Needs the dev server on 5174.
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1000, height: 600 } }), errors = []
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 60000 })
  await page.evaluate(() => { const g = window.__open, d = g.debug; g.start(); g.setThreat('ultra'); g.setWeather('clear'); d.state.hours = 17; d.standAt(420, 1330, 0); d.rig.pitch = -.3; window.frames = 0; const count = () => { window.frames++; requestAnimationFrame(count) }; count() })
  const info = () => page.evaluate(() => { const { ultra, dogfights, state } = window.__open.debug; return { coming: ultra.state.missiles.length, shots: ultra.state.shots.length, down: ultra.state.down, reds: dogfights.targets().length, cash: Math.round(state.cash), frames: window.frames, calls: window.__open.debug.renderer.info.render.calls } })
  const look = (yaw, pitch) => page.evaluate(([y, p]) => { const { rig } = window.__open.debug; rig.snap(y); rig.pitch = p }, [yaw, pitch])
  await page.waitForTimeout(8000); await look(0, -.32); await page.waitForTimeout(500); await page.screenshot({ path: 'artifacts/ultra-1.jpg', type: 'jpeg' }); console.log(await info())
  await page.keyboard.press('n'); await page.waitForTimeout(1300); await page.screenshot({ path: 'artifacts/ultra-2.jpg', type: 'jpeg' }); console.log(await info())
  await page.waitForTimeout(2500); await look(2.2, -.32); await page.keyboard.press('n'); await page.waitForTimeout(1800); await page.screenshot({ path: 'artifacts/ultra-3.jpg', type: 'jpeg' }); console.log(await info())
  // A close look at one dogfight.
  await page.evaluate(() => { const { camera, renderer, scene, dogfights } = window.__open.debug, draw = renderer.render.bind(renderer); renderer.render = (s, c) => { if (c === camera) { const p = dogfights.state.pairs[0], [a, b] = p.jets, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }; camera.position.set(m.x + 45, m.y + 22, m.z + 75); camera.lookAt(m.x, m.y, m.z); camera.updateMatrixWorld() } draw(s, c) } })
  await page.waitForTimeout(1200); await page.screenshot({ path: 'artifacts/ultra-4.jpg', type: 'jpeg' }); const a = await info(); await page.waitForTimeout(3000); const b = await info(); console.log(b, `${Math.round((b.frames - a.frames) / 3)} fps`)
} finally { console.log(errors.length ? errors.slice(0, 6) : 'no errors'); await browser.close() }
