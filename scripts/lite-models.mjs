// node scripts/lite-models.mjs [only]   Makes the light copies of all models that phones load: public/models/** to public/models-lite/**.
// Needs the development server (npx vite --config scripts/vite.dev.mjs).
import { chromium } from '@playwright/test'
import { gzipSync } from 'node:zlib'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
const RULES = {
  cars: { share: .07, least: 200, error: .012, parts: { '^paint': { share: .16, error: .006 }, '^(wheel|caliper)': { share: .1, least: 380 } } }, 'cars/traffic-cars': { share: .3, least: 60, error: .012 }, 'cars/police': { share: .16, least: 200, error: .012 },
  aircraft: { share: .16, least: 160, error: .008 }, people: { share: .3, least: 500, error: .01 }, 'people/player': { share: .3, least: 900, error: .006 },
}
const browser = await chromium.launch({ channel: 'chrome', headless: true }), page = await browser.newPage(); page.on('pageerror', e => console.log('ERROR', e.message))
await page.goto('http://127.0.0.1:5174/scripts/lite.html'); await page.waitForFunction(() => window.lite)
let before = 0, after = 0
for (const folder of ['cars', 'aircraft', 'people']) for (const file of await readdir(`public/models/${folder}`)) {
  if (!file.endsWith('.glb') || /^_|^clips/.test(file) || process.argv[2] && !file.includes(process.argv[2])) continue
  const key = `${folder}/${file.slice(0, -4)}`, { data, from, to, rows, maps } = await page.evaluate(([url, rule]) => window.lite(url, rule), [`/models/${key}.glb`, RULES[key] || RULES[folder]]), bytes = Buffer.from(data, 'base64'), old = (await stat(`public/models/${key}.glb`)).size
  await mkdir(`public/models-lite/${folder}`, { recursive: true }); await writeFile(`public/models-lite/${key}.glb`, bytes); before += gzipSync(await readFile(`public/models/${key}.glb`)).length; after += gzipSync(bytes).length
  console.log(`${key}: ${from} > ${to} triangles, ${Math.round(old / 1024)} > ${Math.round(bytes.length / 1024)} kB, packed ${Math.round(gzipSync(bytes).length / 1024)}, ${maps} pictures${process.argv[2] ? '\n  ' + rows.join('\n  ') : ''}`)
}
console.log(`together ${Math.round(before / 1024)} > ${Math.round(after / 1024)} kB`); await browser.close()
