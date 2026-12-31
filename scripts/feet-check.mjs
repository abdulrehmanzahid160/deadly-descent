// Do people stand on what is drawn? node scripts/feet-check.mjs   (needs the dev server)
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = []; page.on('pageerror', e => errors.push(e.message))
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 90000 }); await page.evaluate(() => window.__open.start()); await page.waitForTimeout(400)
  const spots = { plaza: [-220, -1722], 'plaza north': [-205, -1744], 'plaza south': [-205, -1697], 'plaza south-east': [-160, -1697], 'plaza edge': [-156, -1720], heliport: [58, -1625], runway: [-203, -1603], 'runway end': [-400, -1610], hall: [-41, -1640], avenue: [-300, -1690], garage: [-290, -1722], town: [500, 215], home: [-780, 684], airport: [540, 1370], silo: [-748, -1705] }
  const results = await page.evaluate(async list => {
    const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => import('three')), d = window.__open.debug, out = {}
    for (const [name, [x, z]] of Object.entries(list)) {
      d.standAt(x, z, 0); await new Promise(r => setTimeout(r, 350)); const { y } = d.walker, ray = new THREE.Raycaster(new THREE.Vector3(x, y + .5, z), new THREE.Vector3(0, -1, 0), 0, 2)
      const own = new Set(); d.scene.traverse(o => { if (o.isSkinnedMesh || o.isPoints || o.isSprite) own.add(o) })
      const hits = []; d.scene.traverseVisible(o => { if (o.isMesh && !own.has(o) && !o.isInstancedMesh) { try { o.raycast(ray, hits) } catch { /* no geometry */ } } })
      const top = hits.sort((a, b) => a.distance - b.distance)[0]; out[name] = top ? +(y - top.point.y).toFixed(3) : 'nothing below'
    }
    return out
  }, spots)
  console.log('feet above the drawn ground, metres:', results)
  await page.evaluate(() => { const g = window.__open.debug; g.state.hours = 12; g.standAt(-206, -1698, .4); g.rig.snap(.4); g.rig.pitch = .25 }); await page.waitForTimeout(900); await page.screenshot({ path: 'artifacts/feet.jpg', type: 'jpeg', quality: 85 })
} catch (e) { console.log('FAILED', e.message.slice(0, 400)) }
console.log('errors', errors); await browser.close()
