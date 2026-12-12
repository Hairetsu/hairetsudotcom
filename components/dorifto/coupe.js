import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { texture } from './material.js'
import { clamp } from './course.js'

const pi = Math.PI,
  { sin, cos, abs } = Math
const lerp = (a, b, t) => a + (b - a) * t
const squash = (x, n = 1) => clamp(x, 0, n)
function plate(id) {
  return texture(660, 330, (c, w, h) => {
    c.fillStyle = '#eeeade'
    c.fillRect(0, 0, w, h)
    c.lineWidth = 9
    c.strokeStyle = '#b8b5a7'
    c.beginPath()
    c.roundRect(6, 6, w - 12, h - 12, 21)
    c.stroke()
    c.fillStyle = '#163732'
    c.textAlign = 'center'
    c.font = 'bold 76px "Yu Gothic", sans-serif'
    c.fillText('静 岡  330', 330, 98)
    c.font = 'bold 79px "Yu Gothic", sans-serif'
    c.fillText('せ', 76, 247)
    c.font = 'bold 204px Arial'
    c.fillText(['13-37', '24-07', '58-90', '72-01', '87-39'][id], 372, 289, 503)
    for (const x of [90, 570]) {
      c.fillStyle = '#444'
      c.beginPath()
      c.arc(x, 60, 16, 0, 7)
      c.fill()
      c.fillStyle = '#ccc'
      c.beginPath()
      c.arc(x, 55, 12, 0, 7)
      c.fill()
    }
  })
}
function lens() {
  return texture(256, 256, (c) => {
    c.translate(128, 128)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 128)
    for (const [t, color] of [
      [0, '#9e0805'],
      [0.24, '#620301'],
      [0.46, '#3c0000'],
      [0.52, '#a60000'],
      [0.62, '#fe1600'],
      [0.69, '#ff9684'],
      [0.73, '#ff3518'],
      [0.79, '#ff0801'],
      [0.86, '#9a0302'],
      [0.91, '#ff2c17'],
      [1, '#260102'],
    ])
      g.addColorStop(t, color)
    c.fillStyle = g
    c.fillRect(-128, -128, 256, 256)
    for (let i = 0; i < 80; i++) {
      c.rotate(pi / 40)
      c.fillStyle = 'rgba(255,164,125,.22)'
      c.fillRect(-1.6, 68, 3.2, 39)
      c.fillStyle = 'rgba(37,0,0,.28)'
      c.fillRect(-1, 28, 2, 40)
    }
    for (let i = 0; i < 30; i++) {
      c.rotate(pi / 15)
      c.fillStyle = '#ffba91'
      c.fillRect(-4, 86, 8, 9)
    }
    c.fillStyle = 'rgba(255,186,157,.27)'
    c.beginPath()
    c.ellipse(0, -104, 47, 9, 0, 0, 7)
    c.fill()
  })
}
function shadowTex() {
  return texture(256, 512, (c, w, h) => {
    c.filter = 'blur(15px)'
    c.fillStyle = '#030104'
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      c.roundRect(42, 51, w - 84, h - 106, 40)
      c.fill()
    }
    c.filter = 'blur(4px)'
    for (const x of [42, 188]) for (const y of [110, 354]) c.fillRect(x, y, 26, 44)
  })
}
export function glowTexture() {
  return texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [at, v] of [
      [0, 1],
      [0.09, 0.89],
      [0.22, 0.43],
      [0.42, 0.14],
      [0.7, 0.04],
      [1, 0],
    ])
      g.addColorStop(at, 'rgba(255,255,255,' + v + ')')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}

// Parametric patches share normals along each panel, with separate edges for creases.
function patch(cols, rows, fn) {
  const pos = [],
    uv = [],
    idx = []
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const u = j / cols,
        v = i / rows
      pos.push(...fn(u, v, j, i))
      uv.push(u, v)
      if (i && j) {
        const a = i * (cols + 1) + j,
          b = a - cols - 1
        idx.push(b - 1, b, a, a, a - 1, b - 1)
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function coupe(probe, id, spec) {
  const root = new T.Group(),
    body = new T.Group()
  root.add(body)
  const parts = new Map()
  function enamel(color, reflectivity = 0, shininess = 64, specular = 0x161616) {
    const mat = new T.MeshPhongMaterial({
      color,
      reflectivity,
      shininess,
      specular,
      side: T.DoubleSide,
      envMap: reflectivity ? probe : null,
      combine: T.MixOperation,
    })
    if (reflectivity)
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <envmap_fragment>',
          `
        vec3 N=inverseTransformDirection(normal,viewMatrix);
        vec3 V=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
        vec3 R=reflect(-V,N);
        vec3 env=textureCube(envMap,R).rgb;
        float F=pow(1.-max(0.,dot(N,V)),3.);
        float sky=pow(max(N.y,0.),.52);
        outgoingLight*=.54+.32*sky+.16*max(0.,N.x)+.1*N.y;
        outgoingLight+=env*(reflectivity+F*.38)*1.32;
        outgoingLight+=pow(max(dot(R,normalize(vec3(.27,.18,-1.))),0.),190.)*vec3(2.,1.25,.52);
      `,
        )
      }
    return mat
  }
  const paint = enamel(spec.color, id ? 0.112 : 0.165, 80, 0x484848)
  const glass = enamel(0x0b111f, 0.12, 120, 0x0c0b0a)
  const dark = enamel(0x101118, 0.085)
  const black = enamel(0x090910)
  const rubber = enamel(0x17171a, 0, 18, 0x080808)
  const rim = enamel([0x40342c, 0xe2dcca, 0xad712b, 0x262432, 0xc4bdde][id], 0.32, 105)
  const steel = enamel(0x888484, 0.68, 108)
  const red = enamel(0x940308, 0.16)
  const basic = (color, map = null) => new T.MeshBasicMaterial({ color, map, side: T.DoubleSide })
  const lights = basic(0xffffff, lens()),
    led = basic(0xff3924)
  const recess = basic(0x08080a)
  function add(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (!parts.has(mat)) parts.set(mat, [])
    g.rotateX(rx)
    g.rotateY(ry)
    g.rotateZ(rz)
    g.translate(x, y, z)
    parts.get(mat).push(g.index ? g.toNonIndexed() : g)
  }
  function bake(group) {
    for (const [mat, geos] of parts) {
      const mesh = new T.Mesh(mergeGeometries(geos), mat)
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
      geos.forEach((g) => g.dispose())
    }
    parts.clear()
  }
  function box(mat, x, y, z, w, h, l, r = 0, rx = 0, ry = 0, rz = 0) {
    add(mat, r ? new RoundedBoxGeometry(w, h, l, 2, r) : new T.BoxGeometry(w, h, l), x, y, z, rx, ry, rz)
  }
  function disc(mat, x, y, z, r, l = 0) {
    if (l) add(mat, new T.CylinderGeometry(r, r, l, 44), x, y, z, pi / 2)
    else add(mat, new T.CircleGeometry(r, 48), x, y, z)
  }
  function line(mat, r, ...coords) {
    const path = new T.CatmullRomCurve3(coords.map((x) => new T.Vector3(...x)))
    add(mat, new T.TubeGeometry(path, coords.length * 4, r, 5, false))
  }
  function sticker(x, y, z, w, h, text, col, angle = 0) {
    const map = texture(512, 128, (c) => {
      c.font = 'italic 1000 110px Arial'
      c.textAlign = 'center'
      c.fillStyle = col
      c.fillText(text, 256, 103, 500)
    })
    const mat = basic(0xffffff, map)
    mat.alphaTest = 0.43
    add(mat, new T.PlaneGeometry(w, h), x, y, z, angle)
  }

  const axle = 1.365,
    radius = 0.381
  const width = (z) =>
    0.951 + 0.072 * Math.exp(-(((abs(z) - axle) / 0.57) ** 2)) - 0.057 * squash((abs(z) - 1.89) / 0.38) ** 2
  const belt = (z) => 0.927 + 0.035 * z - 0.082 * squash((-z - 1.4) / 0.87) ** 2
  const flare = (z) => 0.036 * Math.exp(-(((abs(z) - axle) / 0.47) ** 2))
  // Continuous shoulder, waist and flared wheel arches.
  for (const side of [-1, 1]) {
    const segment = (a, b, cut) => {
      const sections = 48
      add(
        paint,
        patch(sections, 11, (u, v, j, i) => {
          const z = cut ? a + (b - a) * (0.5 - 0.5 * cos(u * pi)) : lerp(a, b, u)
          const w = width(z),
            base = cut ? 0.329 + radius * sin(u * pi) : 0.146
          const top = belt(z),
            f = flare(z)
          const contour = [
            [w - 0.054, base],
            [w - 0.008, base + 0.01],
            [w + 0.003, lerp(base, top, 0.13)],
            [w + 0.004, lerp(base, top, 0.56)],
            [w, lerp(base, top, 0.81)],
            [w - 0.008, top - 0.043],
            [w - 0.026 - f * 0.48, top - 0.009],
            [w - 0.051 - f, top + 0.014],
            [w - 0.091 - f, top + 0.034],
            [w - 0.18 - f, top + 0.047],
            [w * 0.49, top + 0.062],
            [0, top + 0.071],
          ]
          return [side * contour[i][0], contour[i][1], z]
        }),
      )
    }
    const a = axle - radius,
      b = axle + radius
    segment(-2.25, -b, false)
    segment(-b, -a, true)
    segment(-a, a, false)
    segment(a, b, true)
    segment(b, 2.25, false)
    for (const base of [-axle, axle]) {
      add(
        paint,
        patch(44, 4, (u, v, j, i) => {
          const r = radius + [0.061, 0.027, 0.007, 0, 0.005][i]
          const z = base + r * cos(pi * u)
          return [side * (width(z) + [0.0, 0.021, 0.024, -0.005, -0.104][i]), 0.329 + r * sin(pi * u), z]
        }),
      )
      add(
        black,
        patch(38, 1, (u, v) => [
          side * (0.63 + v * 0.35),
          0.315 + 0.385 * sin(pi * u),
          base + 0.384 * cos(pi * u),
        ]),
      )
    }
    box(paint, 0.956 * side, 0.185, 0, 0.142, 0.146, 1.945, 0.034)
    box(dark, 0.962 * side, 0.105, 0, 0.165, 0.052, 1.968, 0.015)
    for (const z of [-0.94, 0.61]) {
      const edgePoint = (z, y) => [side * (width(z) + 0.005), y, z]
      line(black, 0.005, edgePoint(z, 0.24), edgePoint(z + 0.035, 0.55), edgePoint(z, 0.81), [
        side * (width(z) - 0.054),
        belt(z) + 0.012,
        z,
      ])
    }
    box(black, side * 0.99, 0.852, 0.45, 0.025, 0.047, 0.168, 0.012)
    box(steel, side * 0.996, 0.86, 0.45, 0.023, 0.028, 0.153, 0.009)
  }
  box(black, 0, 0.343, 0, 1.68, 0.476, 4.32, 0.08)
  // Trimmed glasshouse, swept rear pillars and curved roof
  const roof = (x, z) => [1.348, 1.292, 1.38, 1.305, 1.33][id] - 0.057 * x * x - 0.023 * (z - 0.05) ** 2
  const wind = (x, t, front) => {
    const end = front ? -1.063 : [1.556, 1.81, 1.34, 1.95, 1.74][id]
    const start = front ? -0.286 : 0.584
    const z = lerp(end, start, t) + (front ? 1 : -1) * x * x * lerp(0.104, 0.024, t)
    return [
      x * lerp(0.846, 0.701, t),
      lerp(belt(z) + 0.083 - 0.052 * x * x, roof(x, z), t) + 0.014 * sin(pi * t),
      z,
    ]
  }
  for (const front of [true, false]) {
    const limit = front ? 0.958 : 0.853
    add(
      glass,
      patch(24, 8, (u, v) => wind((u * 2 - 1) * limit, v, front)),
    )
    for (const d of [-1, 1]) {
      add(
        paint,
        patch(5, 10, (u, v) => wind(d * lerp(limit, 1.025, u), v, front)),
      )
      line(dark, 0.011, ...[0, 0.3, 0.7, 1].map((t) => wind(d * limit, t, front)))
    }
    for (const t of [0, 1]) line(black, 0.012, ...[-1, -0.6, 0, 0.6, 1].map((x) => wind(x, t, front)))
  }
  add(
    paint,
    patch(26, 9, (u, v) => {
      const x = u * 2 - 1,
        z = lerp(-0.286 + 0.024 * x * x, 0.584 - 0.024 * x * x, v)
      return [x * 0.722, roof(x, z) + 0.013 * sin(pi * v), z]
    }),
  )
  for (const d of [-1, 1]) {
    function sideWindow(u, t) {
      const start = wind(1.025, t, true),
        end = wind(1.025, t, false)
      return [d * (start[0] + 0.022 * sin(pi * t)), lerp(start[1], end[1], u), lerp(start[2], end[2], u)]
    }
    add(
      glass,
      patch(14, 6, (u, t) => sideWindow(u * (0.775 + 0.13 * t), t)),
    )
    add(
      paint,
      patch(5, 7, (u, t) => sideWindow(1 - u * (0.225 - 0.13 * t), t)),
    )
    for (const a of [0, 0.577, 0.6, 0.836, 1])
      line(dark, a === 0.577 ? 0.029 : 0.012, ...[0, 0.32, 0.68, 1].map((t) => sideWindow(a, t)))
    for (const t of [0, 1]) line(black, 0.016, ...[0, 0.5, 1].map((u) => sideWindow(u, t)))
    // Slim aero mirrors
    box(dark, d * 0.918, 0.99, -0.752, 0.231, 0.05, 0.116, 0.02, 0, 0, d * 0.18)
    box(paint, d * 1.043, 1.045, -0.739, 0.253, 0.128, 0.157, 0.057, 0, -d * 0.29)
    box(black, d * 1.056, 1.043, -0.678, 0.229, 0.113, 0.048, 0.022, 0, -d * 0.29)
    box(steel, d * 1.056, 1.044, -0.664, 0.209, 0.093, 0.034, 0.016, 0, -d * 0.29)
  }
  // Nose and intercooler vents
  box(paint, 0, 0.468, -2.184, 1.855, 0.594, 0.282, 0.103)
  box(dark, 0, 0.137, -2.22, 1.923, 0.08, 0.331, 0.027)
  box(dark, 0, 0.369, -2.301, 1.06, 0.306, 0.092, 0.044)
  box(black, 0, 0.651, -2.323, 0.69, 0.156, 0.036, 0.017)
  for (let i = 0; i < 6; i++) box(steel, 0, 0.29 + i * 0.032, -2.354, 0.86, 0.011, 0.01)
  for (const d of [-1, 1]) {
    box(black, d * 0.672, 0.663, -2.281, 0.564, 0.167, 0.065, 0.043, 0, -d * 0.15)
    box(black, d * 0.73, 0.35, -2.308, 0.285, 0.202, 0.058, 0.022)
    for (const x of [0.52, 0.693]) disc(steel, d * x, 0.662, -2.334, 0.069, 0.045)
    box(basic(0xfff1cb), d * 0.648, 0.61, -2.36, 0.414, 0.016, 0.02, 0.007)
  }
  // Sculpted rear bumper, diffuser, reverse lamps and inset license plate
  box(paint, 0, 0.503, 2.147, 1.875, 0.641, 0.308, 0.094)
  box(paint, 0, 0.435, 2.168, 1.916, 0.47, 0.338, 0.09)
  box(dark, 0, 0.688, 2.19, 1.87, 0.022, 0.246, 0.01)
  box(paint, 0, 0.863, 2.178, 1.857, 0.34, 0.276, 0.089)
  box(paint, 0, 1.013, 2.11, 1.789, 0.105, 0.396, 0.05)
  box(black, 0, 0.216, 2.205, 1.78, 0.183, 0.273, 0.061)
  box(dark, 0, 0.147, 2.231, 1.892, 0.078, 0.294, 0.027)
  for (const x of [-0.422, -0.22, 0, 0.22, 0.422]) box(black, x, 0.151, 2.221, 0.027, 0.127, 0.358, 0.008)
  box(dark, 0, 0.492, 2.326, 0.569, 0.284, 0.066, 0.032)
  box(black, 0, 0.485, 2.358, 0.451, 0.236, 0.035, 0.012)
  add(basic(0xffffff, plate(id)), new T.PlaneGeometry(0.42, 0.21), 0, 0.485, 2.377)
  const glow = new T.SpriteMaterial({
    map: glowTexture(),
    color: 0xff1103,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  })
  for (const d of [-1, 1]) {
    box(dark, d * 0.853, 0.297, 2.317, 0.137, 0.052, 0.025, 0.01)
    box(red, d * 0.853, 0.297, 2.334, 0.115, 0.033, 0.01, 0.004)
    box(dark, d * 0.717, 0.526, 2.337, 0.237, 0.072, 0.021, 0.009)
    box(steel, d * 0.681, 0.526, 2.35, 0.146, 0.052, 0.017, 0.007)
    box(basic(0xd96e20), d * 0.79, 0.526, 2.35, 0.053, 0.056, 0.017, 0.007)
    line(
      dark,
      0.006,
      [d * 0.352, 0.693, 2.315],
      [d * 0.348, 0.795, 2.321],
      [d * 0.358, 0.965, 2.302],
      [d * 0.477, 1.04, 2.297],
      [d * 0.55, 1.066, 2.112],
    )
    if (id === 1 || id === 4) {
      box(black, d * 0.445, 0.851, 2.315, 0.89, 0.226, 0.065, 0.031)
      box(red, d * 0.445, 0.861, 2.352, 0.88, 0.15, 0.033, 0.015)
      box(led, d * 0.62, 0.898, 2.372, 0.49, 0.037, 0.02, 0.008)
      box(led, d * 0.653, 0.829, 2.372, 0.425, 0.026, 0.02, 0.009)
      box(dark, d * 0.752, 0.58, 2.352, 0.23, 0.043, 0.025)
    } else if (id === 3) {
      box(black, d * 0.576, 0.86, 2.315, 0.664, 0.216, 0.069, 0.031)
      for (let i = 0; i < 3; i++) {
        box(red, d * (0.467 + i * 0.156), 0.861, 2.35, 0.12, 0.18, 0.025, 0.01, 0, 0, -d * 0.32)
        box(led, d * (0.467 + i * 0.156), 0.861, 2.37, 0.065, 0.154, 0.015, 0.006, 0, 0, -d * 0.32)
      }
    } else
      for (const [x, r] of id === 2
        ? [
            [0.7, 0.124],
            [0.411, 0.124],
          ]
        : [
            [0.743, 0.145],
            [0.477, 0.113],
          ]) {
        const y = 0.854
        disc(black, d * x, y, 2.307, r + 0.012, 0.059)
        disc(red, d * x, y, 2.338, r, 0.02)
        disc(lights, d * x, y, 2.35, r - 0.005)
        add(red, new T.TorusGeometry(r - 0.003, 0.006, 8, 40), d * x, y, 2.35)
        const shine = new T.Sprite(glow)
        shine.position.set(d * x, y, 2.38)
        shine.scale.setScalar(r * 6)
        body.add(shine)
      }
    if (id === 1 || id === 3 || id === 4) {
      const lamp = new T.Sprite(glow)
      lamp.position.set(d * 0.63, 0.85, 2.42)
      lamp.scale.set(1, 0.42, 1)
      body.add(lamp)
    }
    if (id === 1) continue
    if (id === 2) {
      box(paint, d * 0.778, 1.162, 2.032, 0.104, 0.21, 0.271, 0.044, 0.22)
      continue
    }
    // Elevated two-post rear wing with satin black foil
    for (const h of [1.074, 1.249]) box(dark, d * 0.621, h, 2.045, 0.139, 0.034, 0.271, 0.015)
    box(dark, d * 0.621, 1.166, 2.04, 0.059, 0.196, 0.187, 0.023, 0.32)
    box(dark, d * 1.022, 1.306, 2.083, 0.036, 0.165, 0.365, 0.014, -0.16)
  }
  if (id === 1) {
    box(paint, 0, 1.086, 2.23, 1.81, 0.077, 0.222, 0.037, -0.215)
    box(dark, 0, 1.129, 2.318, 1.815, 0.032, 0.032, 0.012)
  } else if (id === 2) {
    box(paint, 0, 1.27, 2.067, 1.706, 0.093, 0.308, 0.042, -0.094)
  } else {
    box(dark, 0, 1.284, 2.071, 2.05, 0.063, 0.303, 0.028, -0.119)
    box(black, 0, 1.323, 2.212, 2.046, 0.022, 0.025, 0.011)
    if (id === 3 || id === 4) box(paint, 0, 1.375, 2.112, 2.06, 0.036, 0.173, 0.014, -0.14)
  }
  box(led, 0, 1.03, 2.311, 0.432, 0.022, 0.008, 0.004)
  box(steel, 0, 0.879, 2.322, 0.075, 0.075, 0.025, 0.01, 0, 0, 0.785)
  box(dark, 0, 0.879, 2.335, 0.046, 0.046, 0.012, 0.005, 0, 0, 0.785)
  sticker(
    0,
    0.764,
    2.376,
    0.47,
    0.049,
    spec.name.split(' ')[0].toUpperCase().split('').join('  '),
    id ? '#eee' : '#262733',
  )
  sticker(0.614, 0.623, 2.345, 0.188, 0.064, spec.name.split(' ')[1], '#202024')
  if (id > 1) {
    disc(steel, 0.646, 0.218, 2.356, 0.116, 0.236)
    disc(recess, 0.646, 0.218, 2.476, 0.098)
    add(steel, new T.TorusGeometry(0.104, 0.009, 8, 40), 0.646, 0.218, 2.476)
  }
  disc(steel, -0.646, 0.218, 2.356, 0.116, 0.236)
  disc(recess, -0.646, 0.218, 2.476, 0.098)
  add(steel, new T.TorusGeometry(0.104, 0.009, 8, 40), -0.646, 0.218, 2.476)
  bake(body)

  // Build one wheel in its axle frame and share geometry between all four.
  const wheel = new T.Group()
  add(rubber, new T.TorusGeometry(0.267, 0.073, 14, 48), 0, 0, 0, 0, pi / 2)
  add(rubber, new T.CylinderGeometry(0.334, 0.334, 0.255, 48), 0, 0, 0, 0, 0, pi / 2)
  add(black, new T.CylinderGeometry(0.274, 0.274, 0.264, 48), 0, 0, 0, 0, 0, pi / 2)
  for (const [r, x, w, m] of [
    [0.31, 0.125, 0.005, black],
    [0.269, 0.132, 0.008, steel],
    [0.236, 0.136, 0.012, rim],
    [0.086, 0.117, 0.018, rim],
    [0.046, 0.135, 0.01, black],
  ])
    add(m, new T.TorusGeometry(r, w, 6, 42), x, 0, 0, 0, pi / 2)
  for (let i = 0; i < spec.spokes; i++) {
    const a = (i * 2 * pi) / spec.spokes
    box(rim, 0.123, 0.154 * cos(a), 0.154 * sin(a), 0.036, 0.219, 0.054, 0.009, a)
    box(steel, 0.151, 0.067 * cos(a), 0.067 * sin(a), 0.021, 0.016, 0.016, 0.003)
  }
  bake(wheel)
  const wheels = []
  for (const d of [-1, 1])
    for (const front of [-1, 1]) {
      const pivot = new T.Group()
      pivot.position.set(d * 0.874, 0.34, front * axle)
      const tire = wheel.clone()
      tire.rotation.y = d < 0 ? pi : 0
      pivot.rotation.z = d * 0.048
      pivot.add(tire)
      root.add(pivot)
      wheels.push({ pivot, tire, front })
    }
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.28, 5.95),
    new T.MeshBasicMaterial({
      map: shadowTex(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  )
  shadow.rotation.x = -pi / 2
  shadow.position.y = 0.031
  root.add(shadow)
  return {
    root,
    paint,
    animate(s) {
      body.rotation.z = s.turn * 0.049
      body.rotation.x = s.load * 0.024
      for (const { pivot, tire, front } of wheels) {
        if (front < 0) pivot.rotation.y = -s.steering
        tire.rotation.order = 'XYZ'
        tire.rotation.x = front > 0 ? s.rearSpin : s.spin
      }
      lights.color.setScalar(s.brake ? 2.3 : 1)
      led.color.setHex(s.brake ? 0xff643b : 0x7d0405)
      glow.opacity = s.brake ? 1.52 : 0.69
    },
  }
}
