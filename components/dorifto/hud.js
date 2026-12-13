import { asset } from './assets.js'
import { course, mod, setup, widen } from './course.js'
import { cars, stages, maps, tripMap } from './journey.js'

const icon = {
  home: '<path d="M15 18l-6-6 6-6"/>',
  lobby: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a7 6 0 0 1 14 0v2M16 4q6 3 0 7m2 3q4 1 4 7"/>',
  journey: '<path d="M4 22V4c6-5 10 5 16 0v11c-6 5-10-5-16 0"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6l-6 6"/>',
  camera:
    '<path d="M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2z"/><circle cx="12" cy="13" r="4"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
}
const svg = (name) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">' +
  icon[name] +
  '</svg>'
const fmt = (n) => Math.round(n).toLocaleString('en-US')

function dial() {
  const range = 256,
    start = 142
  const point = (angle, r) =>
    [120 + r * Math.cos((angle * Math.PI) / 180), 120 + r * Math.sin((angle * Math.PI) / 180)].join(',')
  let out = ''
  for (let i = 0; i <= 45; i++) {
    const a = start + (range * i) / 45,
      major = i % 5 === 0
    const [x, y] = point(a, 76).split(',')
    const color = i >= 35 ? '#ff5136' : '#fff'
    out +=
      '<path d="M' +
      point(a, major ? 86 : 91) +
      ' L' +
      point(a, 98) +
      '" stroke="' +
      color +
      '" opacity="' +
      (major ? 1 : 0.68) +
      '" stroke-width="' +
      (major ? 2.3 : 1.2) +
      '"/>'
    if (major)
      out +=
        '<text fill="' +
        color +
        '" text-anchor="middle" x="' +
        x +
        '" y="' +
        (+y + 5) +
        '">' +
        i / 5 +
        '</text>'
  }
  const arc = (a, b) => 'M' + point(a, 106) + ' A106 106 0 ' + (b - a > 180 ? 1 : 0) + ' 1 ' + point(b, 106)
  return (
    '<svg viewBox="0 0 240 240">' +
    out +
    '<path fill="none" stroke="#ffffff50" stroke-width="6" d="' +
    arc(start, start + range) +
    '"/>' +
    '<path fill="none" stroke="#ff432d" stroke-width="6" d="' +
    arc(start + (range * 7) / 9, start + range) +
    '"/>' +
    '<path id="revs" fill="none" stroke="white" stroke-width="6" pathLength="9000" d="' +
    arc(start, start + range) +
    '"/>' +
    '<path id="needle" d="M198 120L232 118V122Z" fill="#ff3e23"/></svg>'
  )
}

function drawMap(c, s) {
  c.clearRect(0, 0, 240, 204)
  c.save()
  c.translate(120, 123)
  const a = course[s.index].yaw
  c.rotate(-a)
  c.scale(0.86, 0.86)
  c.translate(-s.x, -s.z)
  c.beginPath()
  for (let i = -105; i <= 147; i++) {
    const p = course[mod(i + s.index)]
    c.lineTo(p.x, p.z)
  }
  c.strokeStyle = 'rgba(14,12,14,.42)'
  c.lineWidth = 11 + widen * 2
  c.lineJoin = 'round'
  c.stroke()
  c.strokeStyle = '#fff'
  c.lineWidth = 6.3 + widen * 2
  c.stroke()
  c.restore()
  c.save()
  c.translate(120, 123)
  c.rotate(s.yaw - a)
  c.fillStyle = '#ff4628'
  c.strokeStyle = '#fff'
  c.lineWidth = 2.6
  c.lineJoin = 'round'
  c.shadowColor = '#0b0906'
  c.shadowBlur = 6
  c.beginPath()
  c.moveTo(0, -16)
  c.lineTo(11, 12)
  c.lineTo(0, 7)
  c.lineTo(-11, 12)
  c.closePath()
  c.stroke()
  c.fill()
  c.restore()
}

export function createHud(s, actions, root) {
  const el = (id) => root.querySelector('#' + id)
  const set = (id, value) => {
    const e = el(id)
    if (e && e.textContent !== String(value)) e.textContent = value
  }

  el('hud').innerHTML = `
    <header>
      <div class="brandWrap">
        <button id="exitHome" title="Back to hairetsu.com" aria-label="Back to hairetsu.com">${svg('home')}<span>hairetsu.com</span></button>
        <div class="brand"><i></i><i></i><i></i><b>DORIFTO</b></div>
      </div>
      <nav>
        <button id="lobby" title="Battle lobby (L)" aria-label="Battle lobby">${svg('lobby')}<span>Lobby</span></button>
        <button id="journey" aria-label="Journey and garage" title="Journey and garage (J)">${svg('journey')}<span>Journey</span></button>
        <button id="sound" aria-label="Mute sound" title="Sound (M)">${svg('sound')}</button>
        <button id="camera" aria-label="Change camera" title="Camera (C)">${svg('camera')}</button>
        <button id="pause" aria-label="Pause" title="Pause (Esc)">${svg('pause')}</button>
      </nav>
    </header>
    <div class="scoring">
      <div class="label">Drift score</div><div id="score">0</div>
      <div id="timer"></div>
      <div id="links" hidden></div>
      <div id="combo"><strong id="points"></strong> <em id="mult"></em>
        <div id="bank"><div></div></div><div id="angle"></div></div>
      <div id="toast"></div>
    </div>
    <div class="location"><canvas width="480" height="408" id="map"></canvas>
      <div class="route"><span class="flag"></span>${maps[tripMap(s.trip)].name}<span id="mode"></span></div>
      <div class="progress"><i id="progress"></i></div>
      <button class="objective" id="progressButton"><b id="goal"></b><span id="prize"></span></button>
    </div>
    <div id="instruments">${dial()}<div class="digital"><div id="speed">000</div>
      <small>KM/H</small><div id="gear">N</div></div>
      <div id="pedals"><div id="foot"></div><div id="gas"></div></div><span id="ebrake">E-BRAKE</span>
    </div>
    <div id="hints"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Drive</span>
      <span><kbd>Shift</kbd> Left-foot brake</span><span><kbd>Space</kbd> E-brake</span><span><kbd>R</kbd> Reset</span></div>
    <div id="touch"><div><button data-key="KeyA">❮</button><button data-key="KeyD">❯</button></div>
      <div id="shift"><button id="down">−</button><button id="up">+</button></div>
      <div><button data-key="Space">E-brake</button><button data-key="KeyS">Brake</button><button data-key="KeyW">Gas</button></div></div>
    <button id="reward"></button>
    <dialog id="menu">
     <section id="settings">
      <div class="eyebrow"><span class="flag"></span> ${maps[tripMap(s.trip)].name} &nbsp; / &nbsp; <span id="session"></span></div>
      <h1 id="heading">Paused</h1>
      <div class="records"><span>Best chain <b id="best"></b></span><span>Best sprint <b id="record"></b></span></div>
      <button id="resume" class="primary">Resume</button>
      <div class="pair"><button id="restart">Restart</button><button id="switch"></button></div>
      <div class="pair"><button id="assist"></button><button id="manual"></button></div>
      <button id="garageLink">Journey &amp; garage</button>
      <button id="lobbyLink">Multiplayer lobby</button>
      <button id="siteLink">Back to hairetsu.com</button>
      <p id="advice"></p>
      <div class="guide">
        <span>Drive / brake</span><b>WASD or arrows</b>
        <span>Left-foot brake</span><b>Shift</b>
        <span>E-brake / clutch</span><b>Space / X</b>
        <span>Shift down / up</span><b>Q / E</b>
        <span>Camera / recover / mute</span><b>C / R / M</b>
      </div>
     </section>
     <section id="garage">
      <div class="eyebrow"><span class="flag"></span> Japan &nbsp; / &nbsp; Drift tour</div>
      <h1>Journey</h1>
      <p id="goalInfo"></p>
      <div id="stages"></div>
       <h2>Easy courses &nbsp; · &nbsp; Practice, no unlocks</h2>
       <div id="easyStages"></div>
      <h2>Garage</h2>
      <div id="cars"></div>
      <div class="pair"><button id="return">Back</button><button class="primary" id="launch">Start run</button></div>
     </section>
    </dialog>`
  const c = el('map').getContext('2d')
  c.scale(2, 2)
  const menu = el('menu')
  menu.oncancel = (e) => {
    e.preventDefault()
    actions.pause()
  }
  for (const id of [
    'up',
    'lobby',
    'down',
    'journey',
    'sound',
    'camera',
    'pause',
    'resume',
    'restart',
    'switch',
    'assist',
    'manual',
  ]) {
    el(id).onclick = () => {
      el(id).blur()
      actions[id]()
    }
  }
  el('exitHome').onclick = el('siteLink').onclick = () => {
    actions.exit()
  }
  el('reward').onclick =
    el('progressButton').onclick =
    el('garageLink').onclick =
    el('return').onclick =
      actions.journey
  el('lobbyLink').onclick = actions.lobby
  let stage, car
  function garage() {
    const j = s.trip
    const next = Math.min(stages.length - 1, j.unlocked)
    set(
      'goalInfo',
      j.unlocked === stages.length
        ? 'Tour complete. Every car and stage is yours.'
        : 'Bank ' +
            fmt(stages[next].goal - j.points[next]) +
            ' more drift points on ' +
            stages[next].name +
            ' to unlock ' +
            cars[next + 1].name +
            (next < stages.length - 1 ? ' and ' + stages[next + 1].name : '') +
            '.',
    )
    el('stages').innerHTML = stages
      .map(
        (
          l,
          i,
        ) => `<button data-stage="${i}" style="--sky:url('${asset(l.theme + '.webp')}')" class="${i === stage ? 'selected' : ''}" ${i > j.unlocked ? 'disabled' : ''}>
      <small>0${i + 1} &nbsp; / &nbsp; ${i > j.unlocked ? 'Locked' : i < j.unlocked ? 'Complete' : fmt(j.points[i]) + ' / ' + fmt(l.goal)}</small><strong>${l.name}</strong><span>${l.subtitle}</span></button>`,
      )
      .join('')
    el('easyStages').innerHTML = maps
      .map((l, i) =>
        l.easy
          ? `<button data-stage="${i}" style="--sky:url('${asset(l.theme + '.webp')}')" class="${i === stage ? 'selected' : ''}">
      <small>${l.open ? 'Skid pad' : l.widen ? 'Extra wide' : 'Easy'} &nbsp; / &nbsp; Open</small><strong>${l.name}</strong><span>${l.subtitle.replace(/^[^·]+· /, '')}</span></button>`
          : '',
      )
      .join('')
    el('cars').innerHTML = cars
      .map(
        (
          l,
          i,
        ) => `<button data-car="${i}" class="${i === car ? 'selected' : ''}" ${i > j.unlocked ? 'disabled' : ''}>
      <img src="${asset('car' + i + '.webp')}" alt=""><b>${l.name}</b><span>${i > j.unlocked ? 'Finish 0' + i : l.style}</span></button>`,
      )
      .join('')
    for (const btn of root.querySelectorAll('[data-stage]'))
      btn.onclick = () => {
        stage = +btn.dataset.stage
        garage()
      }
    for (const btn of root.querySelectorAll('[data-car]'))
      btn.onclick = () => {
        car = +btn.dataset.car
        garage()
      }
    set('launch', 'Drive ' + cars[car].name)
  }
  el('launch').onclick = () => actions.launch(stage, car)
  const info = () => {
    el('garage').hidden = !s.garage
    el('settings').hidden = !!s.garage
    menu.classList.toggle('wide', !!s.garage)
    if (s.garage) {
      const move = s.trip.stage < s.trip.unlocked
      stage =
        s.trip.practice ?? (move ? Math.min(stages.length - 1, s.trip.unlocked) : s.trip.stage)
      car = move ? s.trip.unlocked : s.trip.car
      garage()
    }
    set('assist', s.easy ? 'Relaxed' : s.assist ? 'Sport' : 'Unassisted')
    set(
      'advice',
      s.assist
        ? (s.easy
            ? 'Relaxed helps steer and slows you for corners. '
            : 'Sport helps countersteer. You set the pace. ') +
          'Hold throttle through a turn. Tap the handbrake for more angle. Straighten up to bank your chain.'
        : 'Tap A or D for small turns. Hold to build angle. Lift off W and tap the opposite key to catch a slide.',
    )
    set('manual', s.manual ? 'Manual gears' : 'Auto gears')
    el('shift').hidden = !s.manual
    set('session', s.mode === 'free' ? 'Free run' : '90s sprint')
    const medals = setup.medals.filter((n) => s.score >= n).length
    set(
      'heading',
      s.over ? ['Finish', 'Bronze', 'Silver', 'Gold'][medals] + '  /  ' + fmt(s.score) : 'Paused',
    )
    set('best', fmt(s.best))
    set('record', fmt(s.record))
    set('switch', s.mode === 'free' ? '90s sprint' : 'Free run')
    set('resume', s.over ? 'Drive again' : 'Resume')
    el('restart').hidden = s.over
    el('sound').innerHTML = svg(s.muted ? 'muted' : 'sound')
    el('sound').setAttribute('aria-label', s.muted ? 'Enable sound' : 'Mute sound')
    if ((s.paused || s.over) && s.mode !== 'duel') {
      if (!menu.open) menu.showModal()
    } else if (menu.open) menu.close()
    set(
      'mode',
      s.mode === 'duel'
        ? 'Battle · ' + (s.easy ? 'Relaxed' : s.assist ? 'Sport' : 'Unassisted')
        : s.mode === 'free'
          ? s.trip.practice !== null
            ? 'Easy course'
            : 'Stage 0' + (s.trip.stage + 1)
          : '90s sprint',
    )
    el('timer').hidden = s.mode === 'free'
  }
  info()
  let lastMap = -1
  let progress = -1
  function draw() {
    const { stage, points, practice } = s.trip
    const value = practice !== null ? -1 : points[stage],
      goal = stages[stage].goal
    if (value !== progress) {
      progress = value
      if (practice !== null) {
        el('progress').style.transform = 'scaleX(0)'
        set('goal', 'Practice run')
        set('prize', 'No unlocks  ·  Journey  ›')
        el('journey').classList.remove('ready')
      } else {
        el('progress').style.transform = 'scaleX(' + value / goal + ')'
        set('goal', value === goal ? 'Complete' : fmt(value) + ' / ' + fmt(goal) + ' PTS')
        set('prize', value === goal ? 'Garage  ›' : 'Unlock ' + cars[stage + 1].name)
        set('reward', cars[stage + 1].name + ' unlocked  ·  Journey  ›')
        el('journey').classList.toggle('ready', value === goal)
      }
    }
    el('reward').hidden = !s.unlockedTime
    set('score', fmt(s.mode === 'duel' ? s.score + s.combo : s.score))
    el('links').hidden = !s.linked
    if (s.linked) {
      set('links', s.linked + ' LINK' + (s.linked === 1 ? '' : 'S') + '   ×' + Number(s.mult.toFixed(2)))
      el('links').classList.toggle('flash', s.linkFlash > 0.27)
    }
    set('speed', String(Math.round(Math.abs(s.speed) * 3.6)).padStart(3, '0'))
    set('gear', s.gear === -1 ? 'R' : s.gear || 'N')
    el('gear').classList.toggle('up', s.rpm > 7360)
    el('needle').setAttribute('transform', 'rotate(' + (142 + (256 * s.rpm) / 9000) + ' 120 120)')
    el('revs').style.strokeDasharray = Math.round(s.rpm) + ' 9000'
    el('gas').style.transform = 'scaleX(' + s.throttle + ')'
    el('foot').style.transform = 'scaleX(' + s.foot + ')'
    el('ebrake').hidden = !s.handbrake
    el('hints').classList.toggle('fade', s.started)
    el('pedals').style.opacity = s.started ? 1 : 0
    el('combo').hidden = !s.combo
    if (s.combo) {
      set('points', '+' + fmt(s.combo))
      set('mult', '×' + Number(s.mult.toFixed(2)))
      el('bank').firstElementChild.style.transform = 'scaleX(' + s.bank / setup.bankDelay + ')'
      set('angle', s.drifting ? Math.round((Math.abs(s.slip) * 180) / Math.PI) + '° DRIFT' : 'BANKING')
    }
    set('toast', !s.combo && s.messageTime ? s.message : '')
    if (s.mode === 'sprint') {
      const seconds = Math.ceil(s.time)
      set('timer', Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'))
    }
    if (Math.abs(s.elapsed - lastMap) > 0.028 || (s.speed === 0 && lastMap !== s.elapsed)) {
      drawMap(c, s)
      lastMap = s.elapsed
    }
  }
  function dispose() {
    if (menu.open) menu.close()
  }
  // Re-label the route after the course changes in place (online battles).
  function stageName(name = maps[tripMap(s.trip)].name) {
    const label = el('mode').previousSibling
    if (label) label.textContent = name
  }
  return { info, draw, refreshMap: () => drawMap(c, s), stageName, dispose }
}
