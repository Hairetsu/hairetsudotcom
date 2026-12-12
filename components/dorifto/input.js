export function bind(s, actions, audio, root) {
  const keys = {},
    input = {}
  const hot = {
    KeyR: 'recover',
    KeyM: 'sound',
    KeyC: 'camera',
    Escape: 'pause',
    KeyP: 'pause',
    KeyE: 'up',
    KeyQ: 'down',
    KeyJ: 'journey',
    KeyL: 'lobby',
  }
  const drive = [
    'KeyA',
    'KeyD',
    'KeyW',
    'KeyS',
    'ArrowUp',
    'ArrowDown',
    'ArrowRight',
    'ArrowLeft',
    'Space',
    'KeyX',
    'ShiftLeft',
    'ShiftRight',
  ]
  function clear() {
    for (const k in keys) keys[k] = 0
  }
  const onKeyDown = (e) => {
    const arena = root.querySelector('#arena')
    if (arena?.open) return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return
    if (e.target?.tagName === 'BUTTON' && ['Space', 'Enter'].includes(e.code)) return
    if (hot[e.code] || drive.includes(e.code)) e.preventDefault()
    if (e.repeat) return
    audio.start()
    if (hot[e.code]) actions[hot[e.code]]()
    else if (!s.paused && !s.over) keys[e.code] = 1
  }
  const onKeyUp = (e) => {
    keys[e.code] = 0
  }
  const onPointerDown = () => audio.start()
  const onBlur = () => {
    clear()
    if (s.mode !== 'duel' && s.started && !s.over && !s.paused) actions.pause()
  }

  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('blur', onBlur)

  for (const button of root.querySelectorAll('[data-key]')) {
    button.onpointerdown = (e) => {
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      keys[button.dataset.key] = 1
    }
    button.onpointerup =
      button.onpointercancel =
      button.onlostpointercapture =
        () => (keys[button.dataset.key] = 0)
  }

  const padMap = { 9: 'pause', 3: 'camera', 2: 'recover', 4: 'down', 5: 'up' }
  const prev = {}
  function sample() {
    const pad = navigator.getGamepads?.()[0]
    const analog = (i) => pad?.buttons[i]?.value || 0
    if (pad) {
      for (const i in padMap) {
        const down = analog(i) > 0.5
        if (down && !prev[i]) actions[padMap[i]]()
        prev[i] = down
      }
    }
    const axis = pad?.axes[0] || 0
    const stick = Math.sign(axis) * Math.max(0, (Math.abs(axis) - 0.083) / 0.917)
    const direction = (keys.KeyD || keys.ArrowRight || 0) - (keys.KeyA || keys.ArrowLeft || 0)
    const gas = keys.KeyW || keys.ArrowUp
    input.steer = direction || stick
    input.accel = gas || analog(7)
    // Source hints are local. Duels send only the canonical controls.
    if (s.mode !== 'duel') {
      input.keySteer = !!direction || !stick
      input.keyGas = !!gas || !input.accel
      input.keyHandbrake = !!keys.Space
    }
    input.reverse = keys.KeyS || keys.ArrowDown || analog(6)
    input.trail = keys.ShiftLeft || keys.ShiftRight ? 0.34 : 0
    input.handbrake = !!(keys.Space || analog(0))
    input.clutch = !!(keys.KeyX || analog(1))
    return input
  }
  function dispose() {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('pointerdown', onPointerDown)
    window.removeEventListener('blur', onBlur)
  }
  return { sample, clear, dispose }
}
