import { clamp, delta, course, mod, spacing } from './course.js'
import { cars } from './journey.js'
import { car as C, keyboard as K, torqueAt } from './tune.js'

const { min, max, abs, sin, cos, sign, atan2, hypot, sqrt } = Math
const wheelbase = C.front + C.rear,
  gravity = 9.81
const toRPM = 60 / (2 * Math.PI)
const toward = (a, b, amount) => a + clamp(b - a, -amount, amount)

export function parked() {
  return {
    u: 0,
    v: 0,
    ax: 0,
    ay: 0,
    turn: 0,
    speed: 0,
    slip: 0,
    spin: 0,
    rearSpin: 0,
    wheel: [0, 0, 0, 0],
    normal: [0, 0, 0, 0],
    scrub: [0, 0, 0, 0],
    gear: 0,
    rpm: 920,
    shift: 0,
    revCut: 0,
    reversing: 0,
    clutch: 0,
    throttle: 0,
    foot: 0,
    ebrake: 0,
    steering: 0,
    steer: 0,
    keyTurn: 0,
    guide: 0,
    limiter: 1,
    load: 0,
    gas: 0,
    brake: false,
    handbrake: false,
    skid: 0,
  }
}

export function changeGear(s, dir) {
  const next = clamp(s.gear + dir, -1, 6)
  if (next === s.gear || (next < 0 && s.u > 1) || (next > 0 && s.u < -2)) return
  const rpm = abs((s.u / C.radius) * C.ratios[next + 1] * C.finalDrive * toRPM)
  if (rpm > C.redline * 1.04) return
  s.gear = next
  s.shift = 0.133
}

function controls(s, input, dt) {
  let gas = input.accel
  let brake = input.reverse
  s.shift = max(0, s.shift - dt)
  if (!s.manual) {
    if (gas && s.gear <= 0 && s.u > -0.6) {
      s.gear = 1
      s.reversing = 0
    }
    if (brake && !gas && abs(s.u) < 0.48 && s.gear >= 0) {
      s.reversing += dt
      if (s.reversing > 0.42 || s.gear === 0) s.gear = -1
    } else s.reversing = 0
    if (s.gear === -1) {
      brake = gas
      gas = brake ? 0 : input.reverse
    } else if (s.gear > 0 && !s.shift) {
      const rollingRpm = (abs(s.speed) * C.ratios[s.gear + 1] * C.finalDrive * toRPM) / C.radius
      if (rollingRpm > 7490 || (s.rpm > 7940 && rollingRpm > 6230)) changeGear(s, 1)
      if (s.gear > 1 && rollingRpm < 3200 && abs(s.slip) < 0.36) changeGear(s, -1)
    }
  }
  // Relaxed handling anticipates sharp bends, easing the throttle before
  // turn-in. The steering helper can only act through the front tires.
  const speed = abs(s.speed)
  let guide = 0
  if (s.easy && s.gear > 0 && s.u > 2) {
    const here = course[s.index]
    const aim = course[mod(s.index + Math.round((10 + speed * 0.57) / spacing))]
    const far = course[mod(s.index + Math.round((20 + speed * 0.98) / spacing))]
    const curve = abs(delta(far.yaw - here.yaw)) / (20 + speed * 0.98)
    const cap = clamp(sqrt(8.3 / (curve + 0.002)), 13.5, 25.5)
    if (!brake && !input.trail && !input.handbrake) {
      s.limiter += (clamp(0.67 + (cap - speed) * 0.29, 0.06, 1) - s.limiter) * dt * 8
      gas *= s.limiter
      brake = clamp((speed - cap - 1.1) * 0.09, 0, 0.46)
    }
    const error = delta(atan2(aim.x - s.x, s.z - aim.z) - s.direction)
    guide = clamp(error * 2.8, -1, 1)
  }
  const keyGas = !s.assist && input.keyGas && s.gear > 0 && !input.clutch
  // Map W to optimal grip torque in 1st gear launch and strong drift power in corners,
  // using actual RPM torque so upper gears keep full acceleration.
  s.keyTurn = keyGas ? max(abs(s.steer), s.keyTurn - dt * K.unwind) : 0
  if (keyGas) {
    const car = cars[s.trip.car]
    const launchRamp = clamp(speed / 16, 0, 1)
    const straightCap = K.launchTorque + (K.straightTorque - K.launchTorque) * launchRamp
    const target = straightCap + (K.cornerTorque - straightCap) * s.keyTurn
    const ratio = C.ratios[s.gear + 1] * C.finalDrive
    const rollingRpm = (speed / C.radius) * ratio * toRPM
    const engine = torqueAt(clamp(rollingRpm, 2400, C.redline - 200))
    const axle = engine * ratio * C.efficiency * car.power
    gas *= min(1, (target * car.grip) / max(1, axle))
  }
  s.gas = gas
  const pedalRate = keyGas ? (gas > s.throttle ? K.throttleIn : K.throttleOut) : 7.4
  s.throttle = toward(s.throttle, gas, dt * pedalRate)
  s.foot = toward(s.foot, max(brake, input.trail || 0), dt * 6.3)
  s.handbrake = !!input.handbrake
  const pullRate = !s.assist && input.keyHandbrake ? K.handbrakeIn : 14
  s.ebrake = toward(s.ebrake, +s.handbrake, dt * pullRate)
  s.brake = s.foot > 0.025 || s.handbrake
  s.clutch = s.shift || input.clutch || s.ebrake > 0.05 || !s.gear ? 1 : 0
  s.guide += (guide - s.guide) * dt * 14
  let demand
  let rackRate = C.steeringRate
  if (!s.assist) {
    const speedFade = clamp((speed - 3) / 6, 0, 1)
    const axleVelAngle = s.u > 2 ? atan2(s.v + K.frontYawWeight * C.front * s.turn, max(s.u, 2)) : 0
    const counter = input.steer * s.slip < -K.counterThreshold || input.steer * s.steer < 0
    if (input.keySteer) {
      const rate = !input.steer ? K.steerReturn : counter ? K.counterRate : K.steerIn
      s.steer = toward(s.steer, input.steer, dt * rate)
      const lock = clamp((K.lockSpeed / (speed + 0.4)) * min(1, K.highSpeed / max(speed, 1)), K.minLock, 0.72)
      const opposing = s.steer * axleVelAngle > 0
      const extra = opposing ? abs(axleVelAngle) * speedFade * K.extraGain : 0
      demand = s.steer * (lock * (K.centerGain + (1 - K.centerGain) * abs(s.steer)) + extra)
    } else {
      const rate = input.steer ? 5.8 : 8.5
      s.steer = toward(s.steer, input.steer, dt * rate)
      const lock = clamp(4.8 / (speed + 0.4), 0.16, 0.72)
      const opposing = s.steer * axleVelAngle > 0
      const extra = opposing ? abs(axleVelAngle) * speedFade * K.extraGain : 0
      demand = s.steer * (lock + extra)
    }
    // Mechanical front caster / pneumatic trail pulls wheels partway toward travel vector
    // without electronic yaw stabilization — driver still controls angle and catches slides.
    if (s.u > 2) {
      demand += axleVelAngle * K.caster * speedFade
    }
    rackRate = counter ? K.counterRackRate : K.steeringRate
  } else {
    const rate = s.easy ? (input.steer ? 5.7 : 4.4) : input.steer ? 5.1 : 7.5
    s.steer = toward(s.steer, input.steer, dt * rate)
    demand = clamp(4.8 / (speed + 0.4), 0.16, 0.7) * s.steer
  }
  if (s.assist && s.u > 2) {
    // A steering aid works through the actual front tires. Point them
    // into the slide, then trim the angle to catch excess yaw.
    const slip = atan2(-s.v, max(s.u, 2))
    const intent = s.easy ? clamp(0.62 * s.steer + s.guide * (0.91 - 0.18 * abs(s.steer)), -1, 1) : s.steer
    const slipGoal = s.easy
      ? intent * 0.17 + s.steer * (0.3 * input.accel + 0.16 * s.ebrake)
      : s.steer * (0.1 + 0.44 * s.throttle + 0.35 * s.ebrake)
    const yawGoal = intent * min(1.15, 12.7 / max(5, speed)) + (slipGoal - slip) * (s.easy ? 3.2 : 2.1)
    const correction =
      atan2(s.v + C.front * s.turn, s.u) + 0.118 * intent + clamp((yawGoal - s.turn) * 0.23, -0.36, 0.36)
    demand += (correction - demand) * clamp((speed - 3) / 7, 0, 1)
  }
  s.steering = toward(s.steering, clamp(demand, -C.steerLock, C.steerLock), dt * rackRate)
}

function driveline(s, dt) {
  const ratio = C.ratios[s.gear + 1] * C.finalDrive
  const wheelRpm = (s.wheel[2] + s.wheel[3]) * 0.5 * ratio * toRPM
  const launch = 920 + (C.clutchRpm - 920) * s.throttle
  s.revCut = max(0, s.revCut - dt)
  if (s.rpm > C.redline) s.revCut = s.clutch ? 0.018 : 0.052
  const throttle = s.revCut ? 0 : s.throttle
  if (s.clutch) {
    const target = 920 + (s.shift ? 0 : throttle * 7630)
    s.rpm += (target - s.rpm) * dt * (s.shift ? 1.9 : 5.7)
    return 0
  }
  s.rpm += (max(launch, wheelRpm) - s.rpm) * dt * 24
  const engineBraking = max(0, min(64, (wheelRpm - 1100) * 0.012))
  let torque = torqueAt(s.rpm) * throttle - engineBraking * (1 - throttle)
  if (wheelRpm > C.redline) torque -= max(0, wheelRpm - C.redline) * 0.26
  if (s.assist && torque > 0) {
    // A soft throttle trim limits wheelspin on launch. Open the limit as
    // steering and slip build to allow power oversteer.
    const spin = abs((s.wheel[2] + s.wheel[3]) * 0.5 * C.radius) - abs(s.u)
    const limit = 1.04 + 0.058 * abs(s.u) + abs(s.steer) * 3.45 + abs(s.slip) * 4.2
    torque *= clamp(1 - (spin - limit) * 0.29, 0.22, 1)
  }
  return torque * ratio * C.efficiency * cars[s.trip.car].power
}

function tireStep(s, dt, driveTorque) {
  const absU = abs(s.u)
  const transfer = (s.ax * C.mass * C.cgHeight) / wheelbase
  const front = clamp((C.mass * gravity * C.rear) / wheelbase - transfer, 1500, C.mass * gravity - 1500)
  const roll = (s.ay * C.mass * C.cgHeight) / C.track
  const diff = clamp((s.wheel[3] - s.wheel[2]) * C.differential, -1250, 1250)
  const weight = C.mass * gravity * 0.25
  const cs = cos(s.steering),
    sn = sin(s.steering)
  let fx = -C.aero * s.u * absU - C.rolling * C.mass * gravity * clamp(s.u, -1, 1)
  let fy = 0,
    moment = 0
  for (let i = 0; i < 4; i++) {
    const steer = i < 2,
      side = i % 2 === 0 ? -1 : 1
    const x = steer ? C.front : -C.rear,
      y = side * C.track * 0.5
    const vertical = (steer ? front : C.mass * gravity - front) * 0.5 - side * roll * (steer ? 0.55 : 0.45)
    const fz = (s.normal[i] = max(80, vertical))
    const c = steer ? cs : 1,
      d = steer ? sn : 0
    const vx = s.u - s.turn * y,
      vy = s.v + s.turn * x
    const along = vx * c + vy * d,
      across = vy * c - vx * d
    const slipSpeed = s.wheel[i] * C.radius - along
    const den = max(3, abs(along))
    const sx = (C.longitudinalStiffness * slipSpeed) / den
    const sy = (-C.lateralStiffness * across) / den
    const q = sqrt(sx * sx + sy * sy)
    // Combined-slip brush curve with load sensitivity and sliding falloff.
    const capacity =
      fz * C.tireGrip * cars[s.trip.car].grip * clamp(1 - 0.085 * (fz / weight - 1), 0.81, 1.14)
    const force = capacity * (q < 1.8 ? 1 - q / 3.6 : (0.9 - (0.14 * (q - 1.8)) / (q + 2)) / q)
    const longitudinal = sx * force,
      lateral = sy * force
    const f = longitudinal * c - lateral * d,
      l = longitudinal * d + lateral * c
    fx += f
    fy += l
    moment += x * l - y * f
    const engine = steer ? 0 : driveTorque * 0.5 - side * diff
    const inertia = C.wheelInertia + (!steer && !s.clutch ? 2.3 : 0)
    let w = s.wheel[i] + ((engine - longitudinal * C.radius) * dt) / inertia
    let brake = s.foot * C.brakeTorque * 0.5 * (steer ? C.frontBias : 1 - C.frontBias)
    // ABS modulates the service brakes only. The rear handbrake can lock.
    if (abs(along) > 3 && slipSpeed * sign(along) < -0.13 * den) brake *= 0.22
    if (!steer) brake += s.ebrake * C.handbrakeTorque
    s.wheel[i] = toward(w, 0, (brake * dt) / inertia)
    s.scrub[i] += dt * 26 * (clamp((q - 0.92) * 0.47, 0, 1) - s.scrub[i])
  }
  const ax = fx / C.mass,
    ay = fy / C.mass
  s.ax += (ax - s.ax) * dt * 9
  s.ay += (ay - s.ay) * dt * 12
  const u = s.u
  s.u += (ax + s.v * s.turn - gravity * sin(s.slope)) * dt
  s.v += (ay - u * s.turn) * dt
  s.turn += (moment / (C.yawInertia * cars[s.trip.car].inertia)) * dt
  s.yaw += s.turn * dt
}

export function integrate(s, input, dt) {
  controls(s, input, dt)
  for (let n = 0; n < C.substeps; n++) {
    const sub = dt / C.substeps
    tireStep(s, sub, driveline(s, sub))
  }
  if (abs(s.u) < 0.1 && abs(s.v) < 0.09 && (!s.gas || s.handbrake)) {
    s.u = s.v = s.turn = 0
    s.wheel.fill(0)
  }
  s.spin -= (s.wheel[0] + s.wheel[1]) * 0.5 * dt
  s.rearSpin -= (s.wheel[2] + s.wheel[3]) * 0.5 * dt
  s.load = clamp(s.ax / 11, -1, 1)
  s.skid = (s.scrub[2] + s.scrub[3]) * 0.5
  s.direction += delta(s.yaw + atan2(s.v, max(3, abs(s.u))) * sign(s.u) - s.direction)
  s.speed = hypot(s.u, s.v) * (s.u < 0 ? -1 : 1)
  s.slip = atan2(-s.v, max(2, abs(s.u)))
  s.travel += s.u * dt
  s.x += (sin(s.yaw) * s.u + cos(s.yaw) * s.v) * dt
  s.z += (-cos(s.yaw) * s.u + sin(s.yaw) * s.v) * dt
}
