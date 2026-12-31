// Pictures of any places: node scripts/place-shots.mjs name:x:z:heading[:pitch[:up[:hour]]] …   (needs the dev server; SOFT=1 without the graphics card)
import { chromium } from 'playwright'
const soft = process.env.SOFT, views = process.argv.slice(2).map(v => { const [name, ...n] = v.split(':'); return [name, ...n.map(Number)] })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), errors = new Set(); page.setDefaultTimeout(soft ? 40000 : 15000)
page.on('pageerror', e => errors.add(e.message)); page.on('console', m => { if (m.type() === 'error') errors.add(m.text().slice(0, 400)) })
try {
  await page.goto(`http://127.0.0.1:${process.env.PORT || 5174}/open.html`); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 90000 })
  await page.evaluate(() => { const d = window.__open.debug; window.__open.start(); window.__open.setThreat('peace'); window.__open.setWeather('clear')
    window.look = null; const { camera } = d, render = d.renderer.render.bind(d.renderer); d.renderer.render = (s, c) => { if (window.look && c === camera) { const [x, y, z, h, p] = window.look; c.position.set(x, y, z); c.rotation.set(p, -h, 0, 'YXZ'); c.updateMatrixWorld() } render(s, c) } })
  for (const [name, x, z, heading, pitch = 0, up = 2, hour = 11] of views) {
    await page.evaluate(([x, z, heading, pitch, up, hour]) => { const d = window.__open.debug; d.state.hours = hour; d.standAt(x, z, heading); d.rig.snap(heading); window.look = [x, d.map.groundAt(x, z, {}).y + up, z, heading, pitch] }, [x, z, heading, pitch, up, hour])
    await page.waitForTimeout(soft ? 2500 : 1300); await page.screenshot({ path: `artifacts/place-${name}.jpg`, type: 'jpeg', quality: 84 })
    console.log(name, JSON.stringify(await page.evaluate(() => { const i = window.__open.debug.info(); return { fps: Math.round(i.fps), calls: i.calls, triangles: i.triangles } })))
  }
} catch (error) { console.log('FAILED', error.message.slice(0, 300)) }
console.log('errors', [...errors].slice(0, 6)); await browser.close()
