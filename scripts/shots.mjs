// Pictures of the running dev game from free camera positions.
//   node scripts/shots.mjs <name> '[[x,y,z, tx,ty,tz, hour, fov?], ...]'
import { chromium } from 'playwright'
const [, , name = 'shot', list = '[]'] = process.argv, views = JSON.parse(list)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)) })
await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 90000 })
await page.evaluate(() => { window.__open.start(); window.__open.pause(); document.head.insertAdjacentHTML('beforeend', '<style>.dd > :not(canvas) { display: none !important }</style>') })
for (let i = 0; i < views.length; i++) {
  await page.evaluate(([x, y, z, tx, ty, tz, hour = 10, fov = 55]) => {
    const { camera, player, state } = window.__open.debug; state.hours = hour
    Object.assign(player, { x: tx, y: ty, z: tz }); camera.position.set(x, y, z); camera.fov = fov; camera.near = .2; camera.updateProjectionMatrix(); camera.lookAt(tx, ty, tz)
  }, views[i])
  await page.waitForTimeout(900)
  await page.screenshot({ path: `artifacts/${name}-${i}.jpg`, type: 'jpeg', quality: 82 })
}
const info = await page.evaluate(() => { const { renderer } = window.__open.debug; return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } })
console.log(JSON.stringify(info), errors.length ? errors.slice(0, 5) : 'no errors'); await browser.close()
