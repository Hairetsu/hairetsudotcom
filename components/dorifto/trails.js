import * as T from 'three'
import { texture, randomStream } from './material.js'
import { course, clamp } from './course.js'

export function trails(scene) {
  const rand = randomStream(3345)
  const smoke = texture(128, 128, (c) => {
    for (let i = 0; i < 70; i++) {
      const x = 64 + 64 * (rand() - 0.5),
        y = 64 + 64 * (rand() - 0.5)
      const g = c.createRadialGradient(x, y, 0, x, y, 32)
      g.addColorStop(0, '#fff3')
      g.addColorStop(1, '#fff0')
      c.fillStyle = g
      c.fillRect(x - 32, y - 32, 64, 64)
    }
  })
  const clouds = Array.from({ length: 96 }, () => {
    const o = new T.Sprite(
      new T.SpriteMaterial({ map: smoke, transparent: true, depthWrite: false, rotation: rand() * 6 }),
    )
    scene.add(o)
    o.visible = false
    return { o, age: 2, vx: 0, vz: 0, alpha: 0 }
  })
  const limit = 1800
  const g = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(limit * 18), 3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position', pos)
  const skid = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      color: 0x090511,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  )
  skid.frustumCulled = false
  scene.add(skid)
  let lastX = 0,
    lastZ = 0,
    step = 0,
    index = 0,
    ptr = 0,
    active = false
  const last = [new T.Vector3(), new T.Vector3()],
    cur = new T.Vector3(),
    off = new T.Vector3()
  function update(s, dt) {
    for (const puff of clouds) {
      if (!puff.o.visible) continue
      puff.age += dt
      const t = puff.age
      const o = puff.o
      if (t > 1.5) {
        o.visible = false
        continue
      }
      o.position.x += puff.vx * dt
      o.position.z += puff.vz * dt
      o.position.y += dt * 1.17
      o.material.rotation += dt * 0.47
      o.scale.set(1.03 + t * 3.4, 0.57 + t * 2.35, 1)
      o.material.opacity = puff.alpha * (1 - t / 1.5) ** 2
    }
    const intensity = clamp((s.skid - 0.31) * 1.55, 0, 1) * clamp(Math.abs(s.speed) * 0.19, 0, 1)
    if (intensity < 0.14) {
      active = false
      return
    }
    step += dt
    if ((s.x - lastX) ** 2 + (s.z - lastZ) ** 2 < 0.28 ** 2) return
    const a = Math.sin(s.yaw),
      b = Math.cos(s.yaw)
    const p = course[s.index]
    off.set(0.125 * b, 0, 0.125 * a)
    for (let i = 0; i < 2; i++) {
      const side = i * 2 - 1
      const x = side * 0.855 * b - 1.365 * a,
        z = side * 0.855 * a + 1.365 * b
      cur.set(s.x + x, s.y + 0.029 + (x * p.sin - z * p.cos) * s.slope, s.z + z)
      if (step > 1 / 40) {
        const puff = clouds[ptr++ % clouds.length]
        puff.o.position.copy(cur)
        puff.o.position.y += 0.26
        puff.o.visible = true
        puff.age = 0
        puff.alpha = intensity * (0.22 + rand() * 0.2) * (0.14 + Math.abs(s.slip))
        puff.vx = side * b * (rand() + 0.4) + a * s.u * 0.17 + (rand() - 0.5) * 1.6
        puff.vz = side * a * (rand() + 0.4) - b * s.u * 0.17 + (rand() - 0.5) * 1.6
      }
      if (active) {
        const start = index * 6
        const write = (j, v, d) => pos.setXYZ(start + j, v.x + off.x * d, v.y, v.z + off.z * d)
        write(0, last[i], -1)
        write(1, last[i], 1)
        write(2, cur, -1)
        write(3, cur, -1)
        write(4, last[i], 1)
        write(5, cur, 1)
        pos.addUpdateRange(start * 3, 18)
        pos.needsUpdate = true
        index = (index + 1) % limit
      }
      last[i].copy(cur)
    }
    if (step > 1 / 40) step = 0
    lastX = s.x
    lastZ = s.z
    active = true
  }
  function reset() {
    active = false
    for (const puff of clouds) puff.o.visible = false
    pos.array.fill(0)
    pos.clearUpdateRanges()
    pos.needsUpdate = true
  }
  return { update, reset }
}
