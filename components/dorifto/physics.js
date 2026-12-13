import { integrate, parked } from './dynamics.js'
import { journey } from './journey.js'
import { course, setup as t, clamp, delta, locate, offset } from './course.js'

export function fresh(mode = 'free', best = 0, record = 0) {
  return {
    ...parked(),
    trip: journey(),
    easy: true,
    assist: true,
    manual: false,
    mode,
    best,
    record,
    paused: false,
    over: false,
    started: false,
    camera: 0,
    muted: false,
    time: t.duration,
    elapsed: 0,
    travel: 0,
    score: 0,
    peak: 0,
    combo: 0,
    mult: 1,
    chainTime: 0,
    linked: 0,
    lastSlide: 0,
    linkFlash: 0,
    slow: 0,
    secured: 0,
    stuck: 0,
    unlockedTime: 0,
    bank: 0,
    message: '',
    messageTime: 0,
    drifting: false,
    hit: 0,
    shake: 0,
    initiation: 0,
    index: 0,
    x: 0,
    y: 0,
    z: 0,
    offset: 0,
    slope: 0,
    direction: 0,
    yaw: 0,
    camHeading: 0,
    opening: 1,
  }
}
export function recover(s, index = s.index) {
  const p = course[index]
  const lateral = s.started ? -1.85 : 1.52
  const v = offset(index, lateral)
  Object.assign(s, {
    ...parked(),
    ...v,
    index,
    offset: lateral,
    slope: p.slope,
    direction: p.yaw,
    yaw: p.yaw,
    camHeading: p.yaw,
    opening: s.started ? 0 : 1,
    drifting: false,
    gear: s.manual ? 1 : 0,
    hit: 0,
    shake: 0,
    stuck: 0,
    initiation: 0,
  })
  closeChain(s, true)
}
// Secure the last section without breaking the streak on long straights.
export function bankSection(s) {
  const pts = Math.round(s.combo)
  if (pts > 0) {
    s.score += pts
    s.secured += pts
    s.peak = Math.max(s.peak, s.secured)
    s.best = Math.max(s.best, s.secured)
    s.message = '+' + pts.toLocaleString('en-US') + '  BANKED'
    s.messageTime = 1.35
  }
  s.bank = s.combo = 0
}
export function closeChain(s, lost = false) {
  if (!lost) bankSection(s)
  else if (s.linked || s.combo) {
    s.message = 'CHAIN LOST'
    s.messageTime = 1.35
  }
  s.lastSlide = s.linked = s.linkFlash = s.secured = s.slow = 0
  s.mult = 1
  s.chainTime = s.bank = s.combo = 0
}
export function scoring(s, dt) {
  const angle = Math.abs(s.slip)
  const wasDrifting = s.drifting
  s.linkFlash = Math.max(0, s.linkFlash - dt)
  s.drifting =
    s.initiation > 0 &&
    s.speed > 5 &&
    angle > (s.easy ? 0.094 : t.slipThreshold) * (wasDrifting ? 0.69 : 1) &&
    !s.hit &&
    Math.abs(s.offset) < t.paved
  if (s.drifting) {
    const side = Math.sign(s.slip)
    if (!s.linked || (s.linkFlash === 0 && (side !== s.lastSlide || !s.bank))) {
      if (s.linked) bankSection(s)
      s.lastSlide = side
      s.linked++
      s.linkFlash = 0.55
    }
    s.chainTime += dt
    s.mult = Math.min(10, 1 + Math.floor(s.chainTime / 1.65) * 0.5 + (s.linked - 1) * 0.25)
    s.combo += dt * s.speed * angle * s.mult * 31
    s.bank = t.bankDelay
  } else if (s.bank > 0 && (s.bank -= dt) <= 0) bankSection(s)
  if (s.linked) {
    s.slow = s.speed < 3 ? s.slow + dt : 0
    if (s.slow > 0.8) closeChain(s)
  }
  if (s.mode === 'sprint') {
    s.time = Math.max(0, s.time - dt)
    if (!s.time) {
      closeChain(s)
      s.over = true
      s.record = Math.max(s.record, s.score)
    }
  }
}
export function update(s, input, dt = t.step) {
  if (s.paused || s.over) return
  if (!s.started && (input.accel || input.reverse)) s.started = true
  if (!s.started) return
  s.elapsed += dt
  // The guide can help hold a corner. A driver must initiate each slide.
  s.initiation = Math.abs(input.steer) > 0.1 || input.handbrake ? 1.3 : Math.max(0, s.initiation - dt)
  s.hit = Math.max(0, s.hit - dt)
  s.shake = Math.max(0, s.shake - dt * 3.5)
  s.messageTime = Math.max(0, s.messageTime - dt)
  s.unlockedTime = Math.max(0, s.unlockedTime - dt)
  integrate(s, input, dt)
  const p = locate(s)
  const angle = delta(s.yaw - p.yaw)
  const nx = Math.sin(angle),
    ny = Math.cos(angle)
  const limit = t.guard - 1.01 * Math.abs(ny) - 2.19 * Math.abs(nx)
  if (Math.abs(s.offset) > limit) {
    const side = Math.sign(s.offset),
      depth = s.offset - side * limit
    s.x -= depth * p.cos
    s.z -= depth * p.sin
    s.offset -= depth
    const impact = side * (s.u * nx + s.v * ny)
    if (impact > 0) {
      const impulse = (1 + (s.hit ? 0 : 0.12)) * impact * side
      s.u -= nx * impulse
      s.v -= ny * impulse
      if (!s.hit && impact > 1.6) {
        if (impact > (s.easy ? 10 : 6)) closeChain(s, true)
        else bankSection(s)
        s.shake = clamp(impact / 14, 0.12, 0.68)
        s.hit = 0.58
        const retention = s.easy ? clamp(1 - impact * 0.012, 0.81, 0.99) : 0.88
        s.u *= retention
        s.v *= retention
        s.turn -= Math.sign(nx * ny) * Math.min(impact * 0.12, 1.6)
      }
      if (s.turn * nx * ny > 0) s.turn *= 0.78
    }
  }
  if (s.easy && s.gas && !s.brake && Math.abs(s.offset) > t.guard - 3.05 && Math.abs(s.speed) < 1.2) s.stuck += dt
  else s.stuck = 0
  if (s.stuck > 1.05) recover(s)
  scoring(s, dt)
}
