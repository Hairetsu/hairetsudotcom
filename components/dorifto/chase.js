import { clamp, delta } from './course.js'

const fields = [
  'x',
  'y',
  'z',
  'slope',
  'spin',
  'rearSpin',
  'steering',
  'turn',
  'slip',
  'steer',
  'load',
  'yaw',
  'direction',
  'speed',
  'shake',
  'camHeading',
  'opening',
]
export function remember(prev, s) {
  for (const key of fields) prev[key] = s[key]
}
export function interpolate(out, prev, s, t) {
  for (const key of fields) out[key] = prev[key] + (s[key] - prev[key]) * t
  out.brake = s.brake
}
export function cameraStep(s, dt) {
  const target = s.yaw - clamp(s.slip, -1.14, 1.14) * 0.92
  s.camHeading += clamp(delta(target - s.camHeading), -0.32, 0.32) * (1 - Math.exp(-8.5 * dt))
  if (s.started) s.opening = Math.max(0, s.opening - dt * 0.82)
}
export function chase(camera, car, view, mode) {
  const intro = view.opening ** 2 * (3 - 2 * view.opening)
  const speed = clamp(view.speed / 40, 0, 1)
  const a = view.camHeading + 0.207 * intro
  const portrait = clamp((1.4 - camera.aspect) / 0.9, 0, 1)
  const yaw = view.yaw - 0.19 * intro
  const t = view.slope * Math.cos(view.slip)
  car.position.set(view.x, view.y + 0.009, view.z)
  car.rotation.set(t, -yaw, -view.slope * Math.sin(view.slip), 'YXZ')
  const vibration = view.shake * 0.054
  const height = (mode === 1 ? 3.72 : 2.33) - intro * 0.17 + speed * 0.29
  const r = (mode === 1 ? 9.6 : 7.36) + portrait * 1.5
  const heading = a + 0.052 * intro
  camera.position.set(
    view.x - Math.sin(a) * r,
    view.y + height - view.slope * r * (1 - intro),
    view.z + Math.cos(a) * r,
  )
  camera.rotation.set(
    -Math.atan((height - 0.23) / (r * 2)) + view.slope * (1 - intro) + vibration * (Math.random() - 0.5),
    -heading,
    -view.turn * 0.014,
    'YXZ',
  )
  camera.fov = (mode === 1 ? 55 : 50) + portrait * 16 + speed * 8 - 3 * intro
  if (mode === 2) {
    camera.position.set(view.x + Math.sin(yaw) * 0.41, view.y + 1.44, view.z - Math.cos(yaw) * 0.41)
    camera.rotation.set(t - 0.085, -yaw, view.turn * 0.022, 'YXZ')
    camera.fov = 69 + speed * 8
  }
  camera.updateProjectionMatrix()
}
