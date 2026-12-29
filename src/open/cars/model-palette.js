// Every untextured solid part of a car shares one material: its UV points at one of these swatches,
// so chrome, rubber, seats and plastics cost a single draw call. [name, colour, roughness, metalness]
// The .glb files store positions in this list, so never add, remove or reorder: only restyle.
export const PALETTE = [
  ['black', '#0b0c0e', .5, 0], ['gloss', '#08090a', .12, 0], ['rough', '#141517', .92, 0], ['chrome', '#d6dade', .1, 1],
  ['metal', '#73787d', .36, .9], ['darkmetal', '#2a2d30', .42, .8], ['rubber', '#16171a', .88, 0], ['rim', '#aeb4ba', .22, .95],
  ['rimdark', '#33373b', .3, .85], ['disc', '#8d9195', .34, .9], ['caliper', '#a3161c', .35, .1], ['seat', '#2a2522', .72, 0],
  ['trim', '#1c1c1e', .78, 0], ['dash', '#17181a', .7, 0], ['carpet', '#121214', .97, 0], ['headliner', '#8b8983', .95, 0],
  ['wood', '#4a2a17', .28, 0], ['screen', '#0b1420', .15, 0], ['amber', '#d9650a', .2, 0], ['white', '#dadbd8', .4, 0],
  ['mirror', '#e4eaee', .03, 1], ['bowl', '#c9ced3', .16, 1], ['roof', '#0d0d0e', .62, 0], ['reflector', '#7c0d12', .22, .1],
  ['gauge', '#e8e6dc', .5, 0], ['stitch', '#b9b2a4', .8, 0], ['olive', '#2f3528', .4, .2], ['plate', '#e2e2dc', .45, 0],
  ['ink', '#1b1f26', .5, 0], ['under', '#0a0a0b', .95, 0], ['caution', '#b32018', .5, 0], ['spare', '#3c4146', .5, .4],
]
export const swatch = name => { const i = PALETTE.findIndex(p => p[0] === name); if (i < 0) throw new Error(`No swatch "${name}"`); return (i + .5) / PALETTE.length }
