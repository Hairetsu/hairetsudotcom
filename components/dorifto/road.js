import * as T from 'three'
import { course, count, spacing, delta, offset as center, mod, setup, widen, open } from './course.js'
import { texture, roadMaterial, createSky, randomStream } from './material.js'

// Wide roads: stretch everything on the asphalt (|x| <= 5) and push everything
// past the edge (rails, cliffs, trees, signs) outward by `widen`.
function wide(x) {
  return Math.abs(x) <= 5 ? (x * (5 + widen)) / 5 : x + Math.sign(x) * widen
}
function offset(i, x = 0, h = 0) {
  return center(i, wide(x), h)
}

function strip(scene, material, profile, repeat = 1, shadow = false) {
  const pos = [],
    uv = [],
    colors = [],
    idx = []
  for (let i = 0; i <= count; i++) {
    for (const [x, h, u, c] of profile(i)) {
      pos.push(...offset(i, x, h))
      uv.push(u, (i * spacing) / repeat)
      colors.push(c, c, c)
    }
  }
  const cols = profile(0).length
  for (let i = 0; i < count; i++)
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j,
        b = a + cols
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new T.BufferGeometry()
  for (const [name, data, dim] of [
    ['position', pos, 3],
    ['uv', uv, 2],
    ['color', colors, 3],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(data, dim))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, material)
  mesh.receiveShadow = true
  mesh.castShadow = shadow
  scene.add(mesh)
}

function signTexture(side) {
  return texture(256, 320, (ctx, w, h) => {
    ctx.fillStyle = '#1c1a16'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#ffba21'
    ctx.fillRect(6, 6, w - 12, h - 12)
    ctx.fillStyle = '#12151b'
    if (side < 0) {
      ctx.translate(w, 0)
      ctx.scale(-1, 1)
    }
    ctx.beginPath()
    ctx.moveTo(150, 6)
    ctx.lineTo(22, 160)
    ctx.lineTo(150, 314)
    ctx.lineTo(234, 314)
    ctx.lineTo(106, 160)
    ctx.lineTo(234, 6)
    ctx.fill()
    ctx.fillStyle = '#bbb'
    ctx.fillRect(122, 26, 10, 10)
    ctx.fillRect(122, h - 34, 10, 10)
  })
}
function warningSign() {
  return texture(384, 384, (c, w, h) => {
    c.translate(w / 2, h / 2)
    c.rotate(Math.PI / 4)
    c.fillStyle = '#ffb61e'
    c.beginPath()
    c.roundRect(-132, -132, 264, 264, 20)
    c.fill()
    c.strokeStyle = '#161616'
    c.lineWidth = 8
    c.beginPath()
    c.roundRect(-123, -123, 246, 246, 14)
    c.stroke()
    c.rotate(-Math.PI / 4)
    c.beginPath()
    c.moveTo(0, 108)
    c.lineTo(0, 70)
    c.bezierCurveTo(0, 25, 80, 36, 50, -5)
    c.bezierCurveTo(24, -36, -64, -15, -40, -77)
    c.strokeStyle = '#141517'
    c.lineWidth = 25
    c.stroke()
    c.fillStyle = '#141517'
    c.beginPath()
    c.moveTo(-68, -90)
    c.lineTo(-15, -59)
    c.lineTo(-12, -120)
    c.fill()
    c.fillStyle = '#ddd'
    c.fillRect(-4, -155, 8, 8)
    c.fillRect(-4, 142, 8, 8)
  })
}
function speedSign() {
  return texture(384, 384, (c) => {
    c.fillStyle = '#db2021'
    c.beginPath()
    c.arc(192, 192, 191, 0, 7)
    c.fill()
    c.fillStyle = '#fff'
    c.beginPath()
    c.arc(192, 192, 156, 0, 7)
    c.fill()
    c.fillStyle = '#183c62'
    c.font = 'bold 205px Arial'
    c.textAlign = 'center'
    c.fillText('40', 192, 264)
  })
}

// Batch repeated roadside details by material and primitive.
function batch(scene, geo, material, shadows = false) {
  const data = []
  const tmp = new T.Object3D()
  function place(p, dx, dy, dz, yaw = 0, color = 0xffffff, tilt = 0, pitch = 0) {
    tmp.position.copy(p)
    tmp.rotation.set(pitch, -yaw, tilt, 'YXZ')
    tmp.scale.set(dx, dy, dz)
    tmp.updateMatrix()
    data.push([tmp.matrix.clone(), new T.Color(color)])
  }
  place.flush = () => {
    const mesh = new T.InstancedMesh(geo, material, data.length)
    mesh.castShadow = shadows
    mesh.receiveShadow = true
    for (let i = 0; i < data.length; i++) {
      mesh.setMatrixAt(i, data[i][0])
      mesh.setColorAt(i, data[i][1])
    }
    scene.add(mesh)
  }
  return place
}
function forest(scene, tex, rand, stage) {
  const groups = []
  const atlas = [
    [0.016, 0.215],
    [0.229, 0.495],
    [0.5, 0.747],
    [0.758, 0.998],
  ]
  for (const [start, end] of atlas) {
    const geo = new T.PlaneGeometry(1, 1)
    const uv = geo.getAttribute('uv')
    for (let j = 0; j < uv.count; j++) uv.setX(j, start + (end - start) * uv.getX(j))
    const material = new T.MeshBasicMaterial({
      map: tex.forest,
      color: stage === 3 ? 0x323654 : 0xffffff,
      side: T.DoubleSide,
      alphaTest: 0.45,
    })
    groups.push(batch(scene, geo, material, true))
  }
  function tree(i, x, ground, h, id, brightness) {
    if (open && x < 0) return
    const width = h * (id === 0 ? 0.57 : 0.87) * (0.86 + 0.4 * rand())
    const a = rand() * Math.PI
    const pos = offset(i, x, ground + h * 0.47)
    const c = new T.Color(brightness, brightness * 0.91, brightness * 0.88)
    for (let k = 0; k < 2; k++) groups[id](pos, width, h, 1, a + k * 1.571, c)
  }
  for (let i = 0; i < count; i++) {
    const grove = Math.sin(i * 0.024) + 0.46 * Math.cos(i * 0.052)
    const type = () =>
      stage === 1
        ? rand() < 0.68
          ? 3
          : 0
        : stage === 2
          ? rand() < 0.72
            ? 0
            : 1
          : rand() < 0.37
            ? 0
            : rand() < 0.35
              ? 3
              : rand() < 0.68
                ? 1
                : 2
    if (i % 3 === 0) tree(i, -11 - rand() * 3, 2, 8 + rand() * 10, type(), 0.38 + rand() * 0.45)
    if (i % 5 === 0)
      tree(i, -15 - rand() * 6, 3, 15 + rand() * 15, rand() < 0.63 ? 0 : type(), 0.34 + 0.32 * rand())
    if (i % 2 === 1) tree(i, -7.4 - rand(), -0.3, 1.6 + rand() * 2.5, type() || 3, 0.2 + rand() * 0.27)
    if (i % 3 === 0) tree(i, 10 + rand() * 4, -5.2, 2 + rand() * 4, type(), 0.32 + 0.43 * rand())
    if ((stage === 2 || (i > 66 && i < count - 42 && grove < (stage === 0 ? 0.4 : -0.55))) && i % 3 === 0) {
      tree(i, 10 + rand() * 4, -4, 6 + rand() * 13, type(), 0.28 + rand() * 0.62)
      tree(i, 18 + rand() * 6, -9, 14 + rand() * 13, 0, 0.49)
    }
    if (i % 3 === 0)
      tree(i, 7.8 + rand() * 1.4, -1.8, 1 + rand() * (i < 55 ? 1.15 : 2.6), type() || 3, 0.35 + rand() * 0.45)
  }
  groups.forEach((g) => g.flush())
}
function details(scene, rand) {
  const solid = new T.MeshLambertMaterial()
  const box = batch(scene, new T.BoxGeometry(), solid, true)
  const pole = batch(scene, new T.CylinderGeometry(0.47, 0.5, 1, 10), solid, true)
  const plane = (map) =>
    batch(scene, new T.PlaneGeometry(), new T.MeshBasicMaterial({ map, side: T.DoubleSide, alphaTest: 0.4 }))
  const warnings = plane(warningSign()),
    limits = plane(speedSign())
  const turn = [plane(signTexture(1)), plane(signTexture(-1))]
  const amber = batch(scene, new T.BoxGeometry(), new T.MeshBasicMaterial({ color: 0xff7a0b }))
  const wires = []
  for (let i = 0; i < count; i++) {
    const p = course[i]
    for (const d of open ? [1] : [-1, 1]) {
      if (i % 3 === 0) {
        box(offset(i, d * 6.23, 0.39), 0.14, 0.87, 0.155, p.yaw, 0x858586)
        box(offset(i, d * 6.115, 0.573), 0.115, 0.21, 0.128, p.yaw, 0x67696a)
      }
      if (i % 9 === 0) {
        pole(offset(i, d * 6.17, 0.915), 0.057, 0.56, 0.057, 0, 0xe4e4e0)
        box(offset(i, d * 6.17, 1.12), 0.14, 0.19, 0.06, p.yaw, 0x24232a)
        amber(offset(i, d * 6.17, 1.12), 0.109, 0.124, 0.071, p.yaw)
      }
    }
    const bend = delta(course[mod(i + 8)].yaw - course[mod(i - 8)].yaw)
    if (i % 7 === 0 && Math.abs(bend) > 0.34 && i > 11) {
      const side = bend < 0 ? 1 : -1
      if (open && side < 0) continue
      pole(offset(i, side * 6.42, 0.84), 0.067, 1.97, 0.067, 0, 0xb5af9f)
      turn[side > 0 ? 0 : 1](offset(i, side * 6.34, 1.69), 0.86, 1.075, 1, p.yaw + side * 0.49)
    }
    if (i % 125 === 9 && !open) {
      pole(offset(i, -6.53, 1.7), 0.09, 3.45, 0.09, 0, 0xc6c5c0)
      warnings(offset(i, -6.1, 3.23), 1.36, 1.36, 1, p.yaw - 0.18)
      limits(offset(i, -6.1, 2.08), 0.86, 0.86, 1, p.yaw - 0.18)
    }
    if (i % 25 === 5 && !open) {
      const x = -6.81
      pole(offset(i, x, 5.6), 0.295, 11.3, 0.295, 0, 0x646062)
      for (const h of [7.9, 10.1, 10.85]) {
        box(offset(i, x, h), 2.8, 0.1, 0.11, p.yaw, 0x484449)
        box(offset(i, x, h - 0.18), 0.34, 0.4, 0.36, p.yaw, 0x38343a)
        for (const dx of [-1.23, 1.23]) {
          pole(offset(i, x + dx, h + 0.145), 0.116, 0.28, 0.116, 0, 0x504f4e)
          const a = offset(i, x + dx, h + 0.24),
            b = offset(i + 25, x + dx, h + 0.24)
          for (let j = 0; j < 10; j++)
            for (const t of [j / 10, (j + 1) / 10]) {
              const v = a.clone().lerp(b, t)
              v.y -= t * (1 - t) * (h < 9 ? 4.3 : 2.5)
              wires.push(...v)
            }
        }
      }
      pole(offset(i, x, 1.24), 0.319, 1.61, 0.319, 0, 0x292832)
      for (let k = 0; k < 5; k++) pole(offset(i, x, 0.64 + k * 0.28), 0.325, 0.123, 0.325, 0, 0xffac19)
      if (i % 50 === 5) {
        pole(offset(i, x + 0.45, 8.67), 0.56, 1.16, 0.56, 0, 0x777875)
        pole(offset(i, x + 0.45, 9.22), 0.62, 0.12, 0.62, 0, 0x303238)
      }
    }
  }
  const lines = new T.BufferGeometry()
  lines.setAttribute('position', new T.Float32BufferAttribute(wires, 3))
  scene.add(new T.LineSegments(lines, new T.LineBasicMaterial({ color: 0x2b2830 })))
  for (const b of [box, pole, warnings, limits, ...turn, amber]) b.flush()

  const leafGeo = new T.CircleGeometry(0.5, 5)
  const leaf = batch(scene, leafGeo, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const palette = [0xb24e23, 0xbe7924, 0x8c411b, 0xe79128, 0xbcb17b, 0x6a4728]
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 7; j++) {
      const x = (5.96 - Math.pow(rand(), 4) * rand() * 5.92) * (rand() > 0.33 ? -1 : 1)
      const q = offset(i, x, 0.015).lerp(offset(i + 1, x, 0.015), rand())
      leaf(
        q,
        0.035 + rand() * 0.102,
        0.04 + rand() * 0.13,
        1,
        rand() * 6.28,
        palette[Math.floor(rand() * palette.length)],
        0,
        Math.PI * 0.5 + 0.24 * rand(),
      )
    }
  }
  leaf.flush()
}
function rubber(scene, rand) {
  const pos = [],
    indices = [],
    alpha = []
  for (let k = 0; k < 135; k++) {
    const begin = k === 0 ? count - 18 : Math.floor(rand() * count)
    const length = 18 + Math.floor(rand() * 58)
    const x = rand() * 5 - 2.5,
      amp = rand() * 1.54 + 0.48,
      a = rand() * 5
    for (const d of [-0.81, 0.81])
      for (let j = 0; j <= length; j++) {
        const z = pos.length / 3,
          t = j / length
        const b = wide(x + d + amp * Math.sin(a + t * 4.6))
        pos.push(...center(begin + j, b - 0.118, 0.011), ...center(begin + j, b + 0.118, 0.011))
        const opacity = (0.12 + rand() * 0.085) * Math.sin(t * Math.PI)
        alpha.push(0.012, 0.009, 0.012, opacity, 0.012, 0.009, 0.012, opacity)
        if (j) indices.push(z - 2, z - 1, z, z, z - 1, z + 1)
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(alpha, 4))
  g.setIndex(indices)
  scene.add(
    new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        transparent: true,
        vertexColors: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    ),
  )
}

export function mountain(scene, tex, stage) {
  const night = stage === 3
  const random = randomStream(945 + stage * 52)
  scene.fog = new T.FogExp2([0x667387, 0xb7dcf9, 0x857782, 0x101429][stage], stage === 2 ? 0.009 : 0.0052)
  const sky = createSky(tex)
  scene.add(
    sky,
    new T.HemisphereLight(night ? 0x929aff : 0xfff4ee, night ? 0x513f75 : 0xe5dcff, night ? 0.92 : 1.69),
  )
  const sun = new T.DirectionalLight([0xffd59a, 0xfffbee, 0xffa46d, 0x619fff][stage], night ? 1.65 : 3.25)
  const beam = new T.SpotLight(0xfff4e6, 360, 53, 0.53, 0.8, 1.5)
  if (night) scene.add(beam, beam.target)
  sun.castShadow = true
  const resolution = matchMedia('(pointer:coarse)').matches ? 1024 : 2048
  sun.shadow.mapSize.set(resolution, resolution)
  Object.assign(sun.shadow.camera, { left: -33, right: 33, top: 24, bottom: -24, near: 1, far: 200 })
  sun.shadow.normalBias = 0.035
  sun.shadow.bias = -0.00025
  scene.add(sun, sun.target)
  strip(scene, roadMaterial(tex, widen), () => [
    [-6.65, 0, wide(-6.65), 0.54],
    [-5, 0, wide(-5), 0.96],
    [0, 0, 0, 1],
    [5, 0, wide(5), 1],
    [6.65, 0, wide(6.65), 0.69],
  ])
  const rock = new T.MeshLambertMaterial({ map: tex.cliff, vertexColors: true, side: T.DoubleSide })
  if (!open)
    strip(
    scene,
    rock,
    (i) => {
      const s = Math.sin(i * 0.135) + 0.22 * Math.sin(i * 0.75)
      return [
        [-25, 11 + s * 4, 2.8, 0.46],
        [-15, 8 + s * 2, 2, 0.51],
        [-11 + s, 5 + s, 1.28, 0.46],
        [-8.7 + s * 0.5, 2.6, 0.76, 0.55],
        [-6.49, -0.12, 0, 0.18],
      ]
    },
    7,
    true,
  )
  strip(
    scene,
    rock,
    () => [
      [6.33, -0.03, 0, 0.7],
      [8, -0.66, 0.44, 0.68],
      [18, -9, 2, 0.48],
      [32, -35, 4, 0.22],
    ],
    7,
  )
  const concrete = new T.MeshLambertMaterial({ map: tex.aggregate, vertexColors: true })
  if (!open)
    strip(
    scene,
    concrete,
    () => [
      [-7.3, 1.31, 0.67, 0.37],
      [-6.85, 1.31, 0.52, 0.59],
      [-6.52, -0.08, 0, 0.24],
    ],
    2.9,
  )
  const rail = new T.MeshPhongMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    shininess: 30,
    specular: 0x777775,
  })
  for (const d of open ? [1] : [-1, 1]) {
    strip(
      scene,
      rail,
      () => {
        const shape = [
          [0.108, 0.77, 0.59],
          [0, 0.73, 0.94],
          [0, 0.66, 0.49],
          [0.07, 0.581, 0.29],
          [0.07, 0.54, 0.57],
          [0, 0.46, 0.75],
          [0, 0.402, 0.41],
          [0.1, 0.355, 0.23],
        ]
        return shape.map(([x, h, c]) => [d * (6.01 + x), h, 0, c])
      },
      1,
      true,
    )
  }
  details(scene, random)
  forest(scene, tex, random, stage)
  rubber(scene, random)
  if (open) island(scene)
  return function follow(camera, p, heading = 0) {
    if (night) {
      const a = heading
      beam.position.set(p.x + Math.sin(a) * 2, p.y + 1, p.z - Math.cos(a) * 2)
      beam.target.position.set(p.x + Math.sin(a) * 16, p.y - 0.9, p.z - Math.cos(a) * 16)
    }
    sky.position.copy(camera.position)
    sun.target.position.copy(p)
    sun.position.copy(p).addScaledVector(sunDir, 91)
  }
}
const sunDir = new T.Vector3(0.35, 0.42, -0.91).normalize()

// Skid pad centre: a tyre-wall island inside the inner guard, plus painted
// guide circles so drivers can pick a radius.
function island(scene) {
  const c = new T.Vector3()
  for (const p of course) c.add(new T.Vector3(p.x, p.y, p.z))
  c.divideScalar(count)
  const radius = Math.hypot(course[0].x - c.x, course[0].z - c.z)
  const core = Math.max(0.8, radius - setup.guard - 0.2)
  const tyre = new T.MeshLambertMaterial({ color: 0x1c1c20 })
  const paint = new T.MeshLambertMaterial({ color: 0xf2efe6 })
  for (let k = 0; k < 3; k++) {
    const ring = new T.Mesh(new T.CylinderGeometry(core, core, 0.3, 40), k === 1 ? paint : tyre)
    ring.position.set(c.x, c.y + 0.15 + k * 0.3, c.z)
    ring.castShadow = ring.receiveShadow = true
    scene.add(ring)
  }
  const flag = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 3.2, 8), paint)
  flag.position.set(c.x, c.y + 2.5, c.z)
  scene.add(flag)
  const lines = new T.MeshBasicMaterial({
    color: 0xf4efe2,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    side: T.DoubleSide,
  })
  const outer = radius + setup.paved
  for (let r = 12; r < outer - 4; r += 12) {
    const ring = new T.Mesh(new T.RingGeometry(r - 0.09, r + 0.09, 160), lines)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(c.x, c.y + 0.02, c.z)
    scene.add(ring)
  }
}
