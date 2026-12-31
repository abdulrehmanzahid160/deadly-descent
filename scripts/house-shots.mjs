// Pictures of the mansion from within: node scripts/house-shots.mjs [names]   (needs the dev server)
import { chromium } from 'playwright'
const F = .45, L2 = 4.75, R2 = 8.2, soft = process.env.SOFT
// name: x, z (mansion frame), height, heading, pitch, hour
const views = { front: [-14, -24, null, 0], door: [-14, -12, F, 0], hall: [-14, -7.8, F, 0], hall2: [-9, 1.6, L2 + .1, -.9, .25], bridge: [-20.8, -1.05, L2, 1.2, .2], dining: [-19.5, 10, F, .9], library: [-23, -6.8, F, -2.4], study: [-23, 7.6, F, -1.1], living: [15.8, -1, F, -1.2], fire: [7, -7, F, 3.14], kitchen: [20.2, -7, F, 2.6], lounge: [16, 8, F, -1.1], cinema: [22.7, 8.3, F, 0], spa: [27, 7.8, F, .4], stairs: [18.2, 6.6, F, 0], stairs2: [18.2, 6.6, L2, 0], master: [-23, -7, L2, -2.5], dressing: [-23, 7.9, L2, -.9], bed1: [2.6, -7, L2, -2.6], sitting: [12, 8, L2, -1], roof: [18.2, -4, R2, -1.7], bar: [11, 5.8, R2, .5], gallery: [-46.5, -3, F, 1.2], garage: [-52, .9, 0, 1.57], balcony: [9, -9, L2, 0] }
const names = (process.argv[2] || Object.keys(views).join(',')).split(','), hour = +(process.env.HOUR || 13)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 780, height: 440 } }), errors = []; page.setDefaultTimeout(soft ? 40000 : 15000)
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)) })
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 90000 }); await page.setViewportSize(soft ? { width: 640, height: 360 } : { width: 960, height: 540 })
  await page.evaluate(h => { window.__open.start(); window.__open.setThreat('peace'); window.__open.setWeather('clear'); window.__open.debug.state.hours = h; document.querySelector('.open-ui, .dd-hud')?.style.setProperty('opacity', '1') }, hour); await page.waitForTimeout(400)
  for (const name of names) {
    const v = views[name]; await page.evaluate(([x, z, y, heading, pitch]) => { const d = window.__open.debug, Y = d.map.pads.house.y; d.standAt(x - 750, z + 714, heading); d.walker.place(x - 750, z + 714, heading, y === null ? null : Y + y + .1); d.rig.snap(heading); d.rig.pitch = pitch ?? .08 }, v)
    await page.waitForTimeout(soft ? 1500 : 450); await page.screenshot({ path: `artifacts/house-${name}.jpg`, type: 'jpeg', quality: 84 })
  }
  console.log(JSON.stringify(await page.evaluate(() => { const d = window.__open.debug; return { fps: d.state.fps, calls: d.renderer.info.render.calls, tris: d.renderer.info.render.triangles } })))
} catch (error) { console.log('FAILED', error.message.slice(0, 300)) }
console.log('errors', errors.slice(0, 5)); await browser.close()
