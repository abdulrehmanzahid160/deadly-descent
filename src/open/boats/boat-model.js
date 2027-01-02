// z, half beam at the sheer, half beam at the waterline, keel y, sheer y.
import { glossy } from '../glossy.js'
const SECTIONS = [
  [-4.6, 0, 0, -.29, 1.12], [-4.46, .17, .09, -.34, 1.07], [-4.23, .36, .24, -.42, 1.02],
  [-3.94, .55, .42, -.49, .97], [-3.59, .73, .60, -.57, .92], [-3.18, .90, .77, -.63, .87],
  [-2.73, 1.04, .90, -.69, .82], [-2.25, 1.15, 1.01, -.74, .78], [-1.79, 1.23, 1.09, -.77, .75],
  [-1.35, 1.28, 1.15, -.79, .73], [-.8, 1.30, 1.19, -.79, .71], [-.2, 1.30, 1.21, -.77, .69],
  [.4, 1.29, 1.21, -.74, .68], [1.03, 1.27, 1.20, -.70, .66], [1.64, 1.24, 1.18, -.66, .65],
  [2.2, 1.21, 1.15, -.63, .64], [2.77, 1.17, 1.10, -.60, .63], [3.3, 1.12, 1.05, -.56, .62],
  [3.79, 1.06, .98, -.53, .61], [4.23, .99, .91, -.50, .61], [4.6, .89, .81, -.47, .62],
]

export function createBoatModel(THREE) {
  const group = new THREE.Group(), wheel = new THREE.Group()
  group.name = 'Mahogany runabout'
  wheel.name = 'Steering wheel'
  wheel.position.set(-.51, .79, -1.17)
  wheel.rotation.x = -.5
  group.add(wheel)
  const vec = (x, y, z) => new THREE.Vector3(x, y, z)
  const color = hex => new THREE.Color(hex)
  const white = color(0xf5f0e7), bottom = color(0xdadfe0), blue = color(0x0c2b4c), lining = color(0x233345)
  const cream = color(0xf2ddba), piping = color(0xe6cda3), silver = color(0xcfdce3), rubber = color(0x292126)
  const caulk = color(0xe0b083), dash = color(0x63311d), glassTint = color(0xe1f5fc)
  const planks = [0x884426, 0x985132, 0x8f4729, 0xa05a35, 0x9a4e2b, 0x844426, 0xa75932].map(color)
  const metal = { metalness: .8, roughness: .21 }

  function batch(name, material, parent = group) {
    const positions = [], normals = [], colors = []
    function vertex(p, n, tint) {
      positions.push(p.x, p.y, p.z); normals.push(n.x, n.y, n.z); colors.push(tint.r, tint.g, tint.b)
    }
    function tri(a, b, c, tint, na, nb, nc) {
      const normal = b.clone().sub(a).cross(c.clone().sub(a))
      if (normal.lengthSq() < 1e-16) return
      normal.normalize()
      vertex(a, na ?? normal, tint); vertex(b, nb ?? normal, tint); vertex(c, nc ?? normal, tint)
    }
    function quad(a, b, c, d, tint, n = []) {
      tri(a, b, c, tint, n[0], n[1], n[2]); tri(a, c, d, tint, n[0], n[2], n[3])
    }
    function add(geometry, tint, matrix) {
      if (matrix) geometry.applyMatrix4(matrix)
      const p = geometry.attributes.position, n = geometry.attributes.normal, index = geometry.index
      const point = vec(), normal = vec()
      for (let i = 0; i < (index?.count ?? p.count); i++) {
        const j = index ? index.getX(i) : i
        vertex(point.fromBufferAttribute(p, j), normal.fromBufferAttribute(n, j), tint)
      }
      geometry.dispose()
    }
    function finish() {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      geometry.userData.shellVertices = shellVertices
      const mesh = new THREE.Mesh(geometry, material)
      mesh.name = name; mesh.castShadow = !material.transparent && material.isMeshStandardMaterial
      mesh.receiveShadow = mesh.castShadow
      parent.add(mesh)
      return mesh
    }
    let shellVertices = 0
    return { tri, quad, add, finish, endShell() { shellVertices = positions.length / 3 } }
  }

  const standard = options => new THREE.MeshStandardMaterial({ vertexColors: true, ...options })
  const paint = batch('Paint and upholstery', standard({ roughness: .43 }))
  const wood = batch('Varnished mahogany', glossy({ vertexColors: true, roughness: .36, clearcoat: .85, clearcoatRoughness: .19 }))
  const brightwork = batch('Chrome', standard(metal))
  const screen = batch('Windscreen glass', standard({ roughness: .16, transparent: true, opacity: .32, depthWrite: false }))
  const lamps = batch('Navigation light lenses', new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
  const steering = batch('Wheel rim and spokes', standard({ metalness: .33, roughness: .32 }), wheel)

  function crossSection([z, w, water, keel, edge], side) {
    const rake = Math.max(0, 1 - (z + 4.6) / 2.2), tuck = Math.max(0, z - 3.6)
    return [
      [0, keel, .83, -.24], [water * .44, keel * .73, .65, -.19],
      [water * .87, -.22, .42, -.13], [water * .98, -.047, .29, -.08],
      [water * 1.015, .049, .23, -.062], [water * .38 + w * .62, edge * .57, .11, -.026],
      [w, edge, 0, 0],
    ].map(([x, y, bow, stern]) => vec(side * x, y, z + bow * rake + stern * tuck))
  }

  const hullPaint = [bottom, bottom, white, blue, white, white]
  for (const side of [-1, 1]) {
    const rows = SECTIONS.map(section => crossSection(section, side))
    const normals = rows.map((row, i) => row.map((p, j) => {
      const around = row[Math.min(j + 1, row.length - 1)].clone().sub(row[Math.max(0, j - 1)])
      const along = rows[Math.min(i + 1, rows.length - 1)][j].clone().sub(rows[Math.max(0, i - 1)][j])
      return around.cross(along).normalize().multiplyScalar(side)
    }))
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < hullPaint.length; j++) {
      const a = rows[i], b = rows[i + 1], na = normals[i], nb = normals[i + 1], tint = hullPaint[j]
      if (side > 0) paint.quad(a[j], a[j + 1], b[j + 1], b[j], tint, [na[j], na[j + 1], nb[j + 1], nb[j]])
      else paint.quad(a[j], b[j], b[j + 1], a[j + 1], tint, [na[j], nb[j], nb[j + 1], na[j + 1]])
    }
  }

  // The caulking occupies its own strips of deck surface.
  const cuts = [-1]
  for (let i = -9; i <= 9; i++) cuts.push(i / 10 - .004, i / 10, i / 10 + .004)
  cuts.push(1)
  const port = cuts.indexOf(-.8), starboard = cuts.indexOf(.8)
  const fore = SECTIONS.findIndex(([z]) => z === -1.35), aft = SECTIONS.findIndex(([z]) => z === 2.2)
  const deck = SECTIONS.map(([z, w, , , edge]) => cuts.map(u => vec(w * u, edge + .074 * (1 - u * u) * Math.min(1, w / .6), z)))
  const floor = (i, j) => vec(deck[i][j].x * .91, .075, deck[i][j].z)
  for (let i = 0; i < deck.length - 1; i++) for (let j = 0; j < cuts.length - 1; j++) {
    const a = deck[i], b = deck[i + 1], u = (cuts[j] + cuts[j + 1]) / 2
    if (i >= fore && i < aft && j >= port && j < starboard) {
      paint.quad(floor(i, j), floor(i + 1, j), floor(i + 1, j + 1), floor(i, j + 1), lining)
    } else {
      const plank = Math.floor((u + 1) * 10)
      const tint = Math.abs(u * 10 - Math.round(u * 10)) < .03 ? caulk : planks[plank % planks.length]
      wood.quad(a[j], b[j], b[j + 1], a[j + 1], tint)
    }
  }
  for (let i = fore; i < aft; i++) {
    paint.quad(deck[i][port], deck[i + 1][port], floor(i + 1, port), floor(i, port), lining)
    paint.quad(deck[i][starboard], floor(i, starboard), floor(i + 1, starboard), deck[i + 1][starboard], lining)
  }
  for (let j = port; j < starboard; j++) {
    paint.quad(deck[fore][j + 1], deck[fore][j], floor(fore, j), floor(fore, j + 1), lining)
    paint.quad(deck[aft][j], deck[aft][j + 1], floor(aft, j + 1), floor(aft, j), lining)
  }

  // Close the transom with the same paint bands and deck edge as the loft.
  const last = SECTIONS.at(-1), stern = deck.at(-1), left = crossSection(last, -1), right = crossSection(last, 1)
  for (let j = 0; j < hullPaint.length; j++) paint.quad(left[j], right[j], right[j + 1], left[j + 1], hullPaint[j])
  const cap = vec(0, last[4] + .027, last[0] - .008)
  paint.tri(cap, stern[0], stern.at(-1), white)
  for (let j = 0; j < stern.length - 1; j++) paint.tri(cap, stern[j + 1], stern[j], white)
  paint.endShell(); wood.endShell()

  const scale = vec(1, 1, 1), q = new THREE.Quaternion(), up = vec(0, 1, 0), turn = new THREE.Euler()
  const transform = (at, rx) => new THREE.Matrix4().compose(at, q.setFromEuler(turn.set(rx, 0, 0)), scale)
  function tube(out, path, radius, tint, segments = 14) {
    const curve = new THREE.CatmullRomCurve3(path.map(p => vec(...p)))
    out.add(new THREE.TubeGeometry(curve, segments, radius, 7), tint)
  }
  function post(out, a, b, radius, tint, radiusTop = radius) {
    const start = vec(...a), end = vec(...b), axis = end.clone().sub(start)
    const matrix = new THREE.Matrix4().compose(start.lerp(end, .5), q.setFromUnitVectors(up, axis.clone().normalize()), scale)
    out.add(new THREE.CylinderGeometry(radiusTop, radius, axis.length(), 10), tint, matrix)
  }
  function cushion(at, radii, rx, tint) {
    const geometry = new THREE.SphereGeometry(1, 20, 10)
    const { position, normal } = geometry.attributes
    const shape = .43, power = 2 / shape - 1
    const rounded = v => Math.abs(v) < 1e-10 ? 0 : Math.sign(v) * Math.abs(v) ** shape
    const gradient = (v, r) => Math.sign(v) * Math.abs(v) ** power / r
    const n = vec()
    for (let i = 0; i < position.count; i++) {
      const x = rounded(position.getX(i)), y = rounded(position.getY(i)), z = rounded(position.getZ(i))
      position.setXYZ(i, x * radii[0], y * radii[1], z * radii[2])
      n.set(gradient(x, radii[0]), gradient(y, radii[1]), gradient(z, radii[2])).normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
    }
    paint.add(geometry, tint, transform(vec(...at), rx))
  }

  for (const x of [-.485, .485]) for (const z of [-.61, 1.03]) {
    post(brightwork, [x, .076, z], [x, .292, z], .135, silver, .095)
    cushion([x, .373, z], [.37, .093, .34], -.06, cream)
    cushion([x, .67, z + .37], [.35, .248, .088], .21, cream)
  }
  for (const x of [-.45, .45]) {
    cushion([x, .765, 3.24], [.443, .098, .80], 0, cream)
    cushion([x, .823, 3.862], [.438, .091, .178], -.20, piping)
  }

  const lower = [[-1.11, .777, -1.13], [-.85, .797, -1.57], [0, .81, -1.68], [.85, .797, -1.57], [1.11, .777, -1.13]]
  const upper = [[-.99, .987, -.98], [-.72, 1.38, -1.17], [0, 1.45, -1.26], [.72, 1.38, -1.17], [.99, .987, -.98]]
  const points = (row, offset) => row.map(([x, y, z]) => vec(x, y, z + offset))
  const lo = points(lower, 0), hi = points(upper, 0), backLo = points(lower, .012), backHi = points(upper, .012)
  for (let i = 0; i < lo.length - 1; i++) {
    const j = i + 1
    screen.quad(lo[i], hi[i], hi[j], lo[j], glassTint)
    screen.quad(backLo[j], backHi[j], backHi[i], backLo[i], glassTint)
    screen.quad(hi[i], backHi[i], backHi[j], hi[j], glassTint)
    screen.quad(lo[j], backLo[j], backLo[i], lo[i], glassTint)
    post(brightwork, lower[i], lower[j], .021, silver)
    post(brightwork, upper[i], upper[j], .021, silver)
  }
  screen.quad(lo[0], backLo[0], backHi[0], hi[0], glassTint)
  screen.quad(lo.at(-1), hi.at(-1), backHi.at(-1), backLo.at(-1), glassTint)
  for (const i of [0, 2, 4]) post(brightwork, lower[i], upper[i], .019, silver)

  const column = [-.51, .744, -1.34]
  post(brightwork, column, [-.51, .783, -1.19], .054, silver)
  for (const [x, r] of [[-.77, .062], [-.59, .073], [-.42, .073], [-.24, .058], [.14, .049]]) {
    post(brightwork, [x, .798, -1.44], [x, .811, -1.415], r, silver)
    post(paint, [x, .811, -1.414], [x, .814, -1.408], r * .81, lining)
  }
  steering.add(new THREE.TorusGeometry(.178, .016, 8, 32), dash)
  post(steering, [0, 0, -.025], [0, 0, .019], .048, silver)
  for (let i = 0; i < 3; i++) {
    const a = Math.PI * (.5 + i * 2 / 3)
    post(steering, [.029 * Math.cos(a), .029 * Math.sin(a), 0], [.172 * Math.cos(a), .172 * Math.sin(a), 0], .009, silver)
  }

  function cleat(x, y, z) {
    post(brightwork, [x, y, z - .073], [x, y + .038, z - .073], .028, silver)
    post(brightwork, [x, y, z + .073], [x, y + .038, z + .073], .028, silver)
    tube(brightwork, [[x, y + .043, z - .14], [x, y + .056, z - .065], [x, y + .056, z + .065], [x, y + .043, z + .14]], .018, silver, 10)
  }
  cleat(0, 1.013, -3.7)
  for (const s of [-1, 1]) {
    const rail = [[s * 1.12, .791, 2.36], [s * 1.07, .816, 3.16], [s * .99, .777, 3.83], [s * .87, .722, 4.24]]
    tube(brightwork, rail, .022, silver)
    for (const [x, y, z] of rail) post(brightwork, [x, .618, z], [x, y, z], .016, silver)
    cleat(s * .78, .648, 3.93)

    const exhaust = [[.057, -.055], [.08, -.055], [.08, .036], [.057, .036], [.057, -.055]]
    brightwork.add(new THREE.LatheGeometry(exhaust.map(([r, z]) => new THREE.Vector2(r, z)), 20), silver, transform(vec(s * .53, .196, 4.56), Math.PI / 2))
    post(paint, [s * .53, .196, 4.565], [s * .53, .196, 4.57], .056, rubber)
  }

  function nav(x, y, z, tint) {
    post(brightwork, [x, y - .064, z], [x, y, z], .056, silver)
    const lens = new THREE.SphereGeometry(1, 12, 6)
    lens.scale(.047, .032, .047)
    lamps.add(lens, tint, transform(vec(x, y + .014, z), 0))
  }
  nav(-.87, .913, -2.7, color(0xff2336))
  nav(.87, .913, -2.7, color(0x13ec67))
  post(brightwork, [0, .703, 4.32], [0, 1.04, 4.32], .017, silver)
  nav(0, 1.069, 4.32, color(0xffffff))

  const meshes = [paint, wood, brightwork, screen, lamps, steering].map(part => part.finish())
  const lightMaterial = meshes[4].material
  function setLights(on) { lightMaterial.color.setScalar(on ? 1 : .2) }
  setLights(false)
  Object.assign(group.userData, {
    dims: { length: 9.2, width: 2.6, height: 1.45 }, seat: { x: -.485, y: .466, z: -.61 },
    door: { x: -1.27, z: .15 }, steeringWheel: wheel, setLights,
  })
  return {
    group, wheel, setLights,
    dispose() {
      for (const mesh of meshes) { mesh.geometry.dispose(); mesh.material.dispose() }
    },
  }
}
