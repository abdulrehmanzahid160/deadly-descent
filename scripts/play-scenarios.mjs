const log = (label, data) => console.log(`   ${label}`, JSON.stringify(data))
export const scenarios = {
  async boot({ page, shot, wait, read }) {
    await wait(1200); await shot('title'); await page.evaluate(() => window.__open.start()); await wait(700); await shot('spawn'); log('spawned', await read())
  },
  async walk({ page, shot, wait, read }) {
    await page.keyboard.down('Shift'); await page.keyboard.down('w'); await wait(450); await shot('walk'); await wait(900); await page.keyboard.up('w'); await page.keyboard.up('Shift'); await wait(300)
    log('at the cars', await read()); log('prompt', await page.evaluate(() => document.body.innerText.match(/(Drive|Fly) [^\n]*/)?.[0]))
    await page.keyboard.press('f'); await wait(900); await shot('entering'); await wait(1900); log('entered', await read())
  },
  async drive({ page, shot, wait, read }) {
    await page.keyboard.down('w'); await wait(2200); await shot('driveout'); await page.keyboard.up('w'); log('driving out', await read())
  },
}
