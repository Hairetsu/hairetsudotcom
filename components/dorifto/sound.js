// Harmonics follow crank speed. Filtered noise supplies intake, road and tire sounds.
export function motor() {
  let ctx,
    master,
    voices,
    road,
    skid,
    hit,
    prev = false,
    unlock = false,
    disposed = false
  const gain = (to, level = 0) => {
    const g = ctx.createGain()
    g.gain.value = level
    g.connect(to)
    return g
  }
  function start() {
    if (disposed) return
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume()
      return
    }
    if (!window.AudioContext) return
    ctx = new AudioContext()
    const limiter = ctx.createDynamicsCompressor()
    limiter.connect(ctx.destination)
    master = gain(limiter)
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1500
    filter.connect(master)
    voices = [1, 1.5, 3, 4.5, 6, 9, 12].map((n, i) => {
      const osc = ctx.createOscillator()
      osc.type = i === 2 ? 'triangle' : 'sine'
      const g = gain(filter)
      osc.connect(g)
      osc.start()
      return { osc, g, n, level: [0.046, 0.053, 0.114, 0.025, 0.043, 0.022, 0.013][i] }
    })
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    const hiss = (freq, q) => {
      const source = ctx.createBufferSource()
      source.buffer = noise
      source.loop = true
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.frequency.value = freq
      f.Q.value = q
      const g = gain(master)
      source.connect(f)
      f.connect(g)
      source.start()
      return { f, g }
    }
    road = hiss(295, 0.74)
    skid = hiss(1350, 14)
    hit = hiss(155, 0.6)
  }
  function render(s) {
    if (!ctx || disposed) return
    const smooth = (param, value, t = 0.035) => param.setTargetAtTime(value, ctx.currentTime, t)
    smooth(master.gain, s.muted || s.paused || s.over ? 0 : 0.74)
    const rev = (s.rpm / 60) * (1 + Math.sin(s.elapsed * 40) * 0.002)
    for (const v of voices) {
      smooth(v.osc.frequency, rev * v.n, 0.018)
      smooth(v.g.gain, v.level * (0.43 + s.throttle * 0.8) * (s.shift ? 0.36 : 1))
    }
    smooth(road.g.gain, Math.abs(s.speed) * 0.0039 + s.throttle * 0.06)
    smooth(road.f.frequency, 120 + rev * 2.1)
    smooth(skid.g.gain, s.skid * Math.min(0.18, Math.abs(s.speed) * 0.014) * (0.6 + Math.abs(s.slip)))
    smooth(skid.f.frequency, 1330 + 180 * Math.sin(18 * s.elapsed) + s.skid * 270)
    if (s.hit && !prev) {
      hit.g.gain.setValueAtTime(1.7, ctx.currentTime)
      hit.g.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + 0.42)
    }
    prev = !!s.hit
    if (s.unlockedTime > 0 && !unlock) {
      for (const [i, f] of [523.25, 659.25, 783.99, 1046.5].entries()) {
        const note = ctx.createOscillator(),
          g = gain(master)
        note.frequency.value = f
        const t = ctx.currentTime + i * 0.085
        g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(0.105, t + 0.018)
        g.gain.exponentialRampToValueAtTime(0.00001, t + 0.6)
        note.connect(g)
        note.start(t)
        note.stop(t + 0.61)
      }
    }
    unlock = s.unlockedTime > 0
  }
  function dispose() {
    disposed = true
    if (ctx) {
      void ctx.close().catch(() => {})
      ctx = null
    }
  }
  return { start, render, dispose }
}
