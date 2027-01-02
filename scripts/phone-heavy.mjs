// node scripts/phone-heavy.mjs   Which objects cost the most triangles and draw calls at phone size, at a few places.
import { chromium } from '@playwright/test'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2.75, hasTouch: true, isMobile: true }); page.on('pageerror', e => console.log('ERROR', e.message))
await page.goto('http://localhost:5174/?phone=1'); await page.getByRole('button', { name: /^start$/i }).waitFor({ timeout: 60000 }); await page.evaluate(() => window.__open.start())
const spots = { garage: null, house: [0, 30], town: 'town', city: 'capital', beach: 'amara' }
const count = name => page.evaluate(async name => {
  const g = window.__open, d = g.debug, { renderer, scene, THREE, camera } = d
  if (name !== 'garage') { const place = g.getPlaces().find(p => new RegExp(name, 'i').test(p.id + p.name)); if (!place) return name + ': no such place'; const car = d.vehicles.find(v => v.id === 'eclass') || d.vehicles[0]; d.walker.place ? d.walker.place(place.x, place.z, 0) : Object.assign(d.walker, { x: place.x, z: place.z }) }
  await new Promise(r => setTimeout(r, 2500))
  const rows = new Map(), orig = renderer.renderBufferDirect.bind(renderer), label = o => { const path = []; for (let p = o; p && p !== scene; p = p.parent) path.unshift(p.name || p.type); return path.slice(0, 3).join('/').slice(0, 70) }
  let shadow = 0, total = 0, calls = 0
  renderer.renderBufferDirect = (cam, sc, geo, mat, obj, group) => {
    const count = Math.min((geo.index || geo.attributes.position).count, geo.drawRange.count, group?.count ?? Infinity), tris = count / 3 * (obj.isInstancedMesh ? obj.count : geo.isInstancedBufferGeometry ? geo.instanceCount : 1), dark = cam !== camera
    const k = (dark ? 'SHADOW ' : '') + label(obj), row = rows.get(k) || [0, 0]; row[0] += tris; row[1]++; rows.set(k, row); total += tris; calls++; if (dark) shadow += tris
    return orig(cam, sc, geo, mat, obj, group)
  }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); renderer.renderBufferDirect = orig
  // Two frames may have been counted; only the shares matter.
  return `== ${name}: ${Math.round(total / 1000)}k triangles, of which shadows ${Math.round(shadow / 1000)}k, ${calls} calls\n` + [...rows].sort((a, b) => b[1][0] - a[1][0]).slice(0, 16).map(([k, [t, c]]) => `  ${Math.round(t / 1000)}k  ${c}x  ${k}`).join('\n')
}, name)
for (const name of Object.keys(spots).filter(n => n !== 'house')) console.log(await count(name).catch(e => name + ' ' + e.message.slice(0, 200)))
await browser.close()
