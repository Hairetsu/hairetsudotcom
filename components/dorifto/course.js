import { CatmullRomCurve3, Vector3 } from 'three'
import { routes } from './journey.js'

// The pass runs counterclockwise around the ridge. Distances are in meters.
export const setup = {
  guard: 6.05,
  // Drift scoring only counts on asphalt, inside this lateral offset.
  paved: 4.86,
  duration: 90,
  bankDelay: 1.75,
  step: 1 / 120,
  slipThreshold: 0.155,
  medals: [1200, 3500, 7000],
}
const control = [
  [0, 0, 0],
  [-1, -1, -24],
  [-19, -2, -55],
  [-80, -5, -98],
  [-94, -5, -130],
  [-74, -4, -166],
  [-88, -2, -198],
  [-150, 1, -229],
  [-209, 1, -224],
  [-252, 0, -198],
  [-324, -2, -204],
  [-376, -4, -180],
  [-387, -4, -142],
  [-345, -3, -113],
  [-334, -2, -82],
  [-358, 1, -51],
  [-422, 3, -30],
  [-449, 5, 12],
  [-417, 6, 60],
  [-369, 6, 69],
  [-324, 8, 115],
  [-288, 9, 131],
  [-243, 10, 116],
  [-195, 9, 139],
  [-149, 7, 194],
  [-92, 6, 211],
  [-57, 5, 186],
  [-69, 4, 137],
  [-43, 3, 106],
  [1, 2, 77],
  [0, 1, 44],
]
export let count, spacing, course
// Extra half-width added to the road (meters), and whether the inside of the
// loop is open pavement (a skid pad) instead of roadside scenery.
export let widen = 0,
  open = false
export function setCourse(stage) {
  setRoute(routes[stage])
}
// Build the course from control points (null = the Fuji Pass default).
export function setRoute(points, options = {}) {
  widen = options.widen || 0
  open = !!options.open
  setup.guard = 6.05 + widen
  setup.paved = 4.86 + widen
  const curve = new CatmullRomCurve3(
    (points || control).map((p) => new Vector3(...p)),
    true,
  )
  curve.arcLengthDivisions = 5000
  const length = curve.getLength()
  count = Math.round(length / 1.25)
  spacing = length / count
  course = Array.from({ length: count }, (_, index) => {
    const p = curve.getPointAt(index / count)
    const d = curve.getTangentAt(index / count)
    const yaw = Math.atan2(d.x, -d.z)
    return { ...p, index, yaw, cos: Math.cos(yaw), sin: Math.sin(yaw), slope: Math.asin(d.y) }
  })
}
setCourse(0)
export const mod = (v, m = count) => ((v % m) + m) % m
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
export const delta = (x) => Math.atan2(Math.sin(x), Math.cos(x))
export function offset(i, x = 0, h = 0) {
  const p = course[mod(i)]
  return new Vector3(p.x + p.cos * x, p.y + h, p.z + p.sin * x)
}
export function locate(s) {
  let best = Infinity,
    index = s.index
  for (let i = s.index - 4; i <= s.index + 4; i++) {
    const p = course[mod(i)]
    const dist = (p.x - s.x) ** 2 + (p.z - s.z) ** 2
    if (dist < best) {
      index = p.index
      best = dist
    }
  }
  s.index = index
  const p = course[index],
    dx = s.x - p.x,
    dz = s.z - p.z
  s.offset = dx * p.cos + dz * p.sin
  const along = dx * p.sin - dz * p.cos
  const q = course[mod(index + Math.sign(along))]
  s.y = p.y + ((q.y - p.y) * Math.abs(along)) / spacing
  s.slope = p.slope + ((q.slope - p.slope) * Math.abs(along)) / spacing
  return p
}
