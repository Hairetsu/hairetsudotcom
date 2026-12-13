import { ConvexClient } from "convex/browser";
import type * as THREE from "three";
import { api } from "@/convex/_generated/api";
import { coupe } from "./coupe.js";
import { cars, maps } from "./journey.js";
import {
  startGrid,
  stakes,
  handlings,
  handlingMeta,
  hz,
  duration,
  durations,
  clock,
  pose,
  total,
} from "./duel.js";
import { clamp } from "./course.js";

const fmt = (x: number) => Math.round(x).toLocaleString("en-US");
const mapName = (i: number) => (maps[i] || maps[0]).name as string;
type MapInfo = { name: string; subtitle: string; easy: boolean; widen?: number };
const mapOptions = (group: "touge" | "easy" | "wide") =>
  (maps as MapInfo[])
    .map((m, i) =>
      (m.widen ? "wide" : m.easy ? "easy" : "touge") === group
        ? '<option value="' + i + '">' + m.name + " · " + m.subtitle + "</option>"
        : ""
    )
    .join("");
const MOVING_KEYS = [
  "x",
  "y",
  "z",
  "slope",
  "yaw",
  "turn",
  "spin",
  "rearSpin",
  "steering",
  "load",
  "slip",
] as const;

type Pose = {
  x: number;
  y: number;
  z: number;
  slope: number;
  yaw: number;
  turn: number;
  spin: number;
  rearSpin: number;
  steering: number;
  load: number;
  slip: number;
  brake: boolean;
};

type RoomOutcome = {
  round: string;
  reason: "time" | "forfeit" | "cancelled";
  title: "Victory" | "Defeat" | "Draw" | "Cancelled";
  myScore: number;
  rivalScore: number;
  net: number;
  settledAt: number;
};

type HandlingMode = "relaxed" | "sport" | "unassisted";

type RoomState = {
  code: string;
  round: string;
  seat: number;
  stake: number;
  handling: HandlingMode;
  hidden: boolean;
  status: "waiting" | "racing";
  raceStartAt: number | null;
  duration: number;
  map: number;
  names: string[];
  ready: boolean[];
  lastOutcome: RoomOutcome | null;
};

type RoomSnapshot = {
  credits: number;
  room: RoomState | null;
};

type GameState = {
  x: number;
  z: number;
  camHeading: number;
  score: number;
  combo: number;
  [key: string]: unknown;
};

export type BattleCallbacks = {
  begin: (grid: Record<string, unknown>) => void;
  // Switch the loaded course/scenery to a stage index (idempotent).
  stage: (map: number) => void;
  stop: () => void;
  exitToSolo: () => void;
  exitToSite: () => void;
};

export type BattleController = {
  active: () => boolean;
  quit: () => void;
  elapsed: (dt: number, now: number) => number;
  reset: () => void;
  render: (now: number) => boolean;
  controls: (input: Record<string, unknown>) => Record<string, unknown>;
  afterTick: () => void;
  finished: () => boolean;
  dispose: () => void;
};

function errorMessage(err: unknown): string {
  if (
    err &&
    typeof err === "object" &&
    "data" in err &&
    typeof (err as { data: unknown }).data === "string"
  ) {
    return (err as { data: string }).data;
  }
  if (err instanceof Error) return err.message;
  return "Connection error. Please try again.";
}

function createRival(scene: THREE.Scene, texture: THREE.CubeTexture) {
  const car = coupe(texture, 1, cars[1]);
  car.root.visible = false;
  scene.add(car.root);

  const materials = new Set<THREE.Material>();
  car.root.traverse((o: THREE.Object3D) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.material) return;
    mesh.castShadow = false;
    const mat = mesh.material as THREE.Material;
    if (materials.has(mat)) return;
    materials.add(mat);
    mat.transparent = true;
    mat.userData.alpha = mat.opacity;
  });

  const samples: { p: Pose; now: number }[] = [];
  const view: Record<string, number | boolean> = {};

  function push(p: Pose, now = performance.now()) {
    samples.push({ p, now });
    if (samples.length > 10) samples.shift();
  }

  return {
    clear() {
      samples.length = 0;
      car.root.visible = false;
    },
    push,
    draw(now: number, self: GameState) {
      if (!samples.length) return;
      // 135ms interpolation buffer smooths 10Hz Convex telemetry updates cleanly
      const time = now - 135;
      while (samples.length > 2 && samples[1].now <= time) samples.shift();
      const a = samples[0];
      const b = samples[1] ?? a;
      const f = clamp((time - a.now) / Math.max(1, b.now - a.now), 0, 1);
      for (const k of MOVING_KEYS) {
        view[k] = a.p[k] + (b.p[k] - a.p[k]) * f;
      }
      view.brake = a.p.brake;

      const vx = view.x as number;
      const vy = view.y as number;
      const vz = view.z as number;
      const vslope = view.slope as number;
      const vslip = view.slip as number;
      const vyaw = view.yaw as number;

      car.root.position.set(vx, vy + 0.009, vz);
      car.root.rotation.set(
        vslope * Math.cos(vslip),
        -vyaw,
        -vslope * Math.sin(vslip),
        "YXZ"
      );

      const dx = vx - self.x;
      const dz = vz - self.z;
      const gap = Math.hypot(dx, dz);
      const across = Math.abs(
        dx * Math.cos(self.camHeading) + dz * Math.sin(self.camHeading)
      );
      const behind =
        dx * Math.sin(self.camHeading) - dz * Math.cos(self.camHeading) < 0;

      car.root.visible = gap < 180 && gap > 0.7;
      if (car.root.visible) {
        car.animate(view);
        const fade =
          clamp((gap - 0.6) / 2.6, 0.08, 0.95) *
          (behind ? clamp(across / 2.9, 0.18, 1) : 1);
        for (const mat of materials) {
          mat.opacity = (mat.userData.alpha as number) * fade;
        }
      }
    },
  };
}

export function online(
  scene: THREE.Scene,
  probe: THREE.CubeTexture,
  s: GameState,
  root: HTMLElement,
  inviteCode: string,
  callbacks: BattleCallbacks
): BattleController {
  const ghost = createRival(scene, probe);
  root.classList.add("duel");

  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    root.querySelector<T>("#" + id)!;

  const dialog = document.createElement("dialog");
  dialog.id = "arena";
  dialog.innerHTML = `
    <div class="arenaTop"><span class="eyebrow"><span class="flag"></span> Fuji Pass &nbsp; / &nbsp; 1 vs 1</span><b id="balance"></b></div>
    <h1 id="duelTitle">Battle lobby</h1>
    <section id="identity">
      <p>Challenge another driver to a timed drift battle. Both cars use the same setup and pass through each other.</p>
      <form id="login"><label>Driver name<input id="driver" maxlength="16" autocomplete="nickname" required></label>
      <button id="connect" class="primary">Enter lobby</button></form>
    </section>
    <section id="browse" hidden>
      <div class="lobbyGrid">
       <div><h2>Create a room</h2>
       <label>Map<select id="battleMap"><optgroup label="Touge">${mapOptions(
         "touge"
       )}</optgroup><optgroup label="Easy">${mapOptions(
         "easy"
       )}</optgroup><optgroup label="Wide roads & skid pad">${mapOptions(
         "wide"
       )}</optgroup></select></label>
       <label>Handling<select id="handling">${handlings
         .map(
           (h: { id: string; label: string }) =>
             '<option value="' + h.id + '">' + h.label + "</option>"
         )
         .join("")}</select></label>
       <label>Match time<select id="matchTime">${durations
         .map(
           (n: number) =>
             '<option value="' +
             n +
             '"' +
             (n === duration ? " selected" : "") +
             ">" +
             clock(n) +
             "</option>"
         )
         .join("")}</select></label>
       <label>Stake per driver<select id="amount">${stakes
         .map(
           (n: number) =>
             '<option value="' +
             n +
             '">' +
             (n ? n + " credits" : "Free battle") +
             "</option>"
         )
         .join("")}</select></label>
       <label class="private"><input type="checkbox" id="private"> Private room</label>
       <button id="host" class="primary">Create room</button></div>
       <div><h2>Join a room</h2>
       <form id="join"><input id="code" aria-label="Room code" placeholder="Room code" autocomplete="off" maxlength="6"><button>Join</button></form>
       <div id="rooms"></div></div>
      </div>
    </section>
    <section id="room" hidden>
      <div id="outcome"></div>
      <div class="arenaTop"><span id="roomCode"></span><button id="copy">Copy invite</button></div>
      <input id="invite" aria-label="Room invite" readonly hidden>
      <div id="seats"></div>
      <p id="rules"></p>
      <div class="pair"><button id="leave">Leave room</button><button class="primary" id="ready"></button></div>
    </section>
    <section id="quit" hidden><p>The clock keeps running. Leaving after the start forfeits your stake.</p>
      <div class="pair"><button id="forfeit">Leave battle</button><button class="primary" id="continue">Keep driving</button></div></section>
    <div id="arenaError" role="alert"></div>
    <p class="legal">Free play credits only · No purchases or cash value</p>
    <div class="arenaLinks">
      <button type="button" id="solo" class="linkBtn">Return to solo</button>
      <button type="button" id="arenaSite" class="linkBtn">Back to hairetsu.com</button>
    </div>`;
  root.append(dialog);

  el("hud").insertAdjacentHTML(
    "beforeend",
    '<div id="countIn"></div><div id="versus"><b id="opponent"></b><strong id="rivalPoints"></strong><span id="gap"></span></div>'
  );

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL || "";
  const convexSiteUrl =
    process.env.NEXT_PUBLIC_CONVEX_SITE_URL ||
    (convexUrl ? convexUrl.replace(/\.convex\.cloud\/?$/, ".convex.site") : "");

  const client = convexUrl ? new ConvexClient(convexUrl) : null;

  let disposed = false;
  let token = "";
  let clockOffset = 0;
  let roomCode = "";
  let room: RoomState | null = null;
  let activeRound = "";
  let activeSeat = 0;
  let startPerf = 0;
  let tick = 0;
  let lastSentTick = -1;
  let sendingFrame = false;
  let finalSent = false;
  let other = 0;
  let pendingReset = false;
  let raceDuration = duration;
  let results = false;
  let lastOutcomeRound = "";
  let invitation = inviteCode.trim().toUpperCase();

  let unsubRooms: (() => void) | null = null;
  let unsubRoom: (() => void) | null = null;
  let unsubRival: (() => void) | null = null;
  let heartbeatTimer: number | null = null;

  const active = () => !!activeRound;

  function screen(id: "browse" | "identity" | "room" | "quit", title: string) {
    if (disposed) return;
    el("duelTitle").textContent = title;
    for (const page of ["browse", "identity", "room", "quit"] as const) {
      el(page).hidden = id !== page;
    }
    el("solo").hidden = id === "quit";
    el("arenaSite").hidden = id === "quit";
    if (!dialog.open) dialog.showModal();
  }

  function setError(message = "") {
    if (disposed) return;
    el("arenaError").textContent = message;
  }

  function endRace() {
    activeRound = "";
    unsubRival?.();
    unsubRival = null;
    ghost.clear();
    el("countIn").textContent = "";
    callbacks.stop();
  }

  function leaveRoomLocal() {
    unsubRoom?.();
    unsubRoom = null;
    roomCode = "";
    room = null;
    results = false;
    setError();
    screen("browse", "Battle lobby");
  }

  function sendBeaconLeave() {
    if (!token || !roomCode || !convexSiteUrl) return;
    try {
      navigator.sendBeacon(
        `${convexSiteUrl}/dorifto/leave`,
        new Blob([JSON.stringify({ token })], { type: "text/plain" })
      );
    } catch {
      // ignore
    }
  }

  async function doLeaveRoom() {
    if (!client || !token || !roomCode) {
      leaveRoomLocal();
      return;
    }
    try {
      const res = await client.mutation(api.dorifto.leave, { token });
      if (!disposed) {
        el("balance").textContent = fmt(res.credits) + " CR";
        if (active()) endRace();
        leaveRoomLocal();
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function showRoom(m: RoomState, credits: number) {
    room = m;
    callbacks.stage(m.map);
    const handling = handlingMeta(m.handling);
    screen("room", results ? "Battle results" : "Starting grid");
    el("roomCode").textContent =
      (m.hidden ? "Private" : "Open") +
      "  /  " +
      m.code +
      "  ·  " +
      mapName(m.map) +
      "  ·  " +
      handling.short +
      "  ·  " +
      clock(m.duration);
    const seats = el("seats");
    seats.replaceChildren();
    for (let i = 0; i < 2; i++) {
      const row = document.createElement("div");
      const label = document.createElement("b");
      const status = document.createElement("span");
      label.textContent = m.names[i]
        ? m.names[i] + (i === m.seat ? "  ·  You" : "")
        : "Waiting for a rival…";
      status.textContent = m.names[i] ? (m.ready[i] ? "Ready" : "In room") : "";
      row.append(label, status);
      seats.append(row);
    }
    el("rules").textContent =
      mapName(m.map) +
      " · " +
      handling.label +
      " handling · " +
      clock(m.duration) +
      " match. " +
      (m.stake
        ? "Each driver stakes " +
          m.stake +
          " credits. The winner takes " +
          m.stake * 2 +
          ". Ties refund both. "
        : "Free battle. ") +
      "Highest drift score wins. Disconnecting after the start forfeits.";

    const readyBtn = el<HTMLButtonElement>("ready");
    readyBtn.textContent = m.ready[m.seat]
      ? "Cancel ready"
      : (results ? "Rematch" : "Ready") +
        (m.stake ? " · " + m.stake + " CR" : "");
    readyBtn.disabled = m.names.length < 2 || credits < m.stake;
    if (credits < m.stake) {
      setError("Leave this room and choose a lower stake or a free battle.");
    }
  }

  function handleRoomSnapshot(snapshot: RoomSnapshot) {
    if (disposed) return;
    el("balance").textContent = fmt(snapshot.credits) + " CR";

    if (!snapshot.room) {
      if (active()) endRace();
      leaveRoomLocal();
      return;
    }

    const m = snapshot.room;

    // Show battle results if a round we participated in just settled
    if (
      m.lastOutcome &&
      m.lastOutcome.round !== lastOutcomeRound &&
      (activeRound === m.lastOutcome.round || m.status === "waiting")
    ) {
      if (active()) endRace();
      lastOutcomeRound = m.lastOutcome.round;
      results = true;
      const o = m.lastOutcome;
      el("outcome").textContent =
        o.title +
        "   " +
        fmt(o.myScore) +
        " – " +
        fmt(o.rivalScore) +
        (o.reason === "forfeit" ? "  ·  Forfeit" : "") +
        "  ·  " +
        (o.net > 0 ? "+" : "") +
        o.net +
        " CR";
    } else if (active() && m.status === "waiting") {
      endRace();
    }

    // Start race when room transitions to racing on a new round
    if (m.status === "racing" && m.round !== activeRound) {
      room = m;
      activeRound = m.round;
      activeSeat = m.seat;
      raceDuration = m.duration;
      results = false;
      el("outcome").textContent = "";
      setError();
      if (dialog.open) dialog.close();

      tick = 0;
      lastSentTick = -1;
      sendingFrame = false;
      finalSent = false;
      other = 0;
      pendingReset = false;

      const serverStart = m.raceStartAt ?? Date.now() + clockOffset + 3200;
      const delayMs = serverStart - (Date.now() + clockOffset);
      startPerf = performance.now() + clamp(delayMs, -4000, 10000);

      callbacks.stage(m.map);
      callbacks.begin(startGrid(m.seat, m.handling));
      ghost.clear();
      ghost.push(pose(startGrid(1 - m.seat, m.handling)));
      el("opponent").textContent = m.names[1 - m.seat] || "Rival";
      el("rivalPoints").textContent = "0";
      el("timer").textContent = clock(m.duration);

      unsubRival?.();
      if (client) {
        const roundId = m.round;
        unsubRival = client.onUpdate(
          api.dorifto.getRivalTelemetry,
          { round: roundId, seat: 1 - m.seat },
          (tel) => {
            if (disposed || !tel || activeRound !== roundId) return;
            ghost.push(tel.pose);
            other = tel.score;
            el("rivalPoints").textContent = fmt(other);
          }
        );
      }
      return;
    }

    if (m.status === "waiting") {
      showRoom(m, snapshot.credits);
    }
  }

  function enterRoom(code: string) {
    if (!client) return;
    unsubRoom?.();
    roomCode = code;
    room = null;
    results = false;
    setError();
    el<HTMLInputElement>("invite").hidden = true;
    el("outcome").textContent = "";

    unsubRoom = client.onUpdate(
      api.dorifto.getRoom,
      { code, token },
      (snapshot) => handleRoomSnapshot(snapshot)
    );
  }

  async function joinRoomByCode(code: string) {
    if (!client || !token) return;
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      setError("Enter a six-character room code.");
      return;
    }
    setError();
    try {
      const t0 = Date.now();
      const res = await client.mutation(api.dorifto.join, {
        token,
        code: clean,
      });
      const t1 = Date.now();
      clockOffset = res.serverNow - (t0 + t1) / 2;
      enterRoom(res.code);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function quit() {
    if (!active()) return;
    if (dialog.open) dialog.close();
    else screen("quit", "Leave battle?");
  }

  dialog.oncancel = (e) => {
    e.preventDefault();
    if (active()) dialog.close();
    else if (roomCode) void doLeaveRoom();
    else callbacks.exitToSolo();
  };

  const onPageHide = () => sendBeaconLeave();
  window.addEventListener("pagehide", onPageHide);

  const driverInput = el<HTMLInputElement>("driver");
  driverInput.value =
    localStorage.getItem("drift-name") ||
    "Driver " + Math.floor(Math.random() * 900 + 100);
  try {
    const saved = JSON.parse(localStorage.getItem("fuji-pass") || "{}");
    const defaultHandling: HandlingMode =
      saved.assist === false
        ? "unassisted"
        : saved.easy === false
          ? "sport"
          : "relaxed";
    el<HTMLSelectElement>("handling").value = defaultHandling;
  } catch {
    // ignore storage errors
  }
  screen("identity", invitation ? "Join " + invitation : "Battle lobby");
  driverInput.select();

  if (!client) {
    el<HTMLButtonElement>("connect").disabled = true;
    setError(
      "Multiplayer lobby is not configured yet (missing NEXT_PUBLIC_CONVEX_URL). Play solo anytime!"
    );
  }

  el<HTMLFormElement>("login").onsubmit = async (e) => {
    e.preventDefault();
    if (!client) return;
    const name = driverInput.value.trim();
    if (!/^[\p{L}\p{N} _-]{1,16}$/u.test(name)) {
      setError("Use letters, numbers, spaces, hyphens or underscores.");
      return;
    }
    setError();
    const connectBtn = el<HTMLButtonElement>("connect");
    connectBtn.disabled = true;
    try {
      const t0 = Date.now();
      const res = await client.mutation(api.dorifto.hello, {
        name,
        token: sessionStorage.getItem("drift-ticket") || undefined,
      });
      const t1 = Date.now();
      if (disposed) return;

      clockOffset = res.serverNow - (t0 + t1) / 2;
      token = res.token;
      sessionStorage.setItem("drift-ticket", res.token);
      localStorage.setItem("drift-name", name);
      el("balance").textContent = fmt(res.credits) + " CR";

      unsubRooms?.();
      unsubRooms = client.onUpdate(api.dorifto.listOpenRooms, {}, (rooms) => {
        if (disposed) return;
        const container = el("rooms");
        container.replaceChildren();
        if (!rooms.length) {
          container.textContent = "No open rooms yet.";
          return;
        }
        for (const item of rooms) {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent =
            item.name +
            "  ·  " +
            mapName(item.map) +
            "  ·  " +
            handlingMeta(item.handling).short +
            "  ·  " +
            clock(item.duration) +
            "  ·  " +
            (item.stake ? item.stake + " CR" : "Free") +
            "  ›";
          b.onclick = () => void joinRoomByCode(item.code);
          container.append(b);
        }
      });

      if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
      heartbeatTimer = window.setInterval(() => {
        if (!token || disposed) return;
        const h0 = Date.now();
        void client
          .mutation(api.dorifto.heartbeat, { token })
          .then((hb) => {
            if (disposed) return;
            const h1 = Date.now();
            clockOffset = hb.serverNow - (h0 + h1) / 2;
            el("balance").textContent = fmt(hb.credits) + " CR";
          })
          .catch(() => {});
      }, 8000);

      screen("browse", "Battle lobby");
      if (invitation) {
        el<HTMLInputElement>("code").value = invitation;
        const invite = invitation;
        invitation = "";
        await joinRoomByCode(invite);
      }
    } catch (err) {
      setError(errorMessage(err));
      connectBtn.disabled = false;
    }
  };

  el<HTMLButtonElement>("host").onclick = async () => {
    if (!client || !token) return;
    setError();
    const stake = +el<HTMLSelectElement>("amount").value;
    const handling = el<HTMLSelectElement>("handling").value as HandlingMode;
    const matchTime = +el<HTMLSelectElement>("matchTime").value;
    const map = +el<HTMLSelectElement>("battleMap").value;
    const hidden = el<HTMLInputElement>("private").checked;
    try {
      const t0 = Date.now();
      const res = await client.mutation(api.dorifto.host, {
        token,
        stake,
        hidden,
        handling,
        duration: matchTime,
        map,
      });
      const t1 = Date.now();
      clockOffset = res.serverNow - (t0 + t1) / 2;
      enterRoom(res.code);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  el<HTMLFormElement>("join").onsubmit = (e) => {
    e.preventDefault();
    void joinRoomByCode(el<HTMLInputElement>("code").value);
  };

  el<HTMLButtonElement>("copy").onclick = async () => {
    if (!room) return;
    const link = `${location.origin}/dorifto?lobby=${room.code}`;
    const inviteInput = el<HTMLInputElement>("invite");
    const copyBtn = el<HTMLButtonElement>("copy");
    inviteInput.value = link;
    inviteInput.hidden = false;
    inviteInput.select();
    try {
      await navigator.clipboard.writeText(link);
      copyBtn.textContent = "Copied!";
    } catch {
      copyBtn.textContent = "Select link";
    }
    window.setTimeout(() => {
      if (!disposed) copyBtn.textContent = "Copy invite";
    }, 1800);
  };

  el<HTMLButtonElement>("leave").onclick = el<HTMLButtonElement>(
    "forfeit"
  ).onclick = () => void doLeaveRoom();
  el<HTMLButtonElement>("continue").onclick = () => dialog.close();

  el<HTMLButtonElement>("ready").onclick = async () => {
    if (!client || !token || !room) return;
    setError();
    try {
      const t0 = Date.now();
      const res = await client.mutation(api.dorifto.setReady, {
        token,
        code: room.code,
        round: room.round,
        stake: room.stake,
        ready: !room.ready[room.seat],
      });
      const t1 = Date.now();
      clockOffset = res.serverNow - (t0 + t1) / 2;
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  el<HTMLButtonElement>("solo").onclick = () => {
    sendBeaconLeave();
    callbacks.exitToSolo();
  };
  el<HTMLButtonElement>("arenaSite").onclick = () => {
    sendBeaconLeave();
    callbacks.exitToSite();
  };

  function flushTelemetry(isFinal: boolean) {
    if (!client || !token || !activeRound || disposed) return;
    if (!isFinal && sendingFrame) return;
    if (isFinal && finalSent) return;
    if (isFinal) finalSent = true;
    else sendingFrame = true;

    lastSentTick = tick;
    const payload = {
      token,
      round: activeRound,
      seat: activeSeat,
      tick,
      score: total(s),
      finished: isFinal,
      pose: pose(s) as Pose,
    };

    void client
      .mutation(api.dorifto.pushFrame, payload)
      .catch(() => {})
      .finally(() => {
        if (!isFinal) sendingFrame = false;
      });
  }

  return {
    active,
    quit,
    elapsed(dt, now) {
      return Math.min(dt, Math.max(0, (now - startPerf) / 1000));
    },
    reset() {
      pendingReset = true;
    },
    render(now) {
      if (!active()) return false;
      const t = (now - startPerf) / 1000;
      const remaining = Math.min(
        raceDuration,
        Math.max(0, Math.ceil(raceDuration - t))
      );
      const text =
        t < 0
          ? String(Math.min(3, Math.ceil(-t)))
          : t < 0.62
            ? "GO!"
            : remaining
              ? ""
              : "Finish";
      if (el("countIn").textContent !== text) el("countIn").textContent = text;
      el("timer").textContent = clock(remaining);
      const lead = total(s) - other;
      el("gap").textContent =
        lead > 0
          ? "+" + fmt(lead) + " ahead"
          : lead < 0
            ? fmt(-lead) + " behind"
            : "Even";
      ghost.draw(now, s);
      return t >= 0 && tick < raceDuration * hz;
    },
    controls(input) {
      const frame = { ...input, reset: pendingReset };
      pendingReset = false;
      tick++;
      return frame;
    },
    afterTick() {
      if (!active()) return;
      if (tick >= raceDuration * hz) {
        flushTelemetry(true);
      } else if (tick - lastSentTick >= 12) {
        // 12 ticks at 120Hz = 10Hz realtime ghost updates
        flushTelemetry(false);
      }
    },
    finished: () => tick >= raceDuration * hz,
    dispose() {
      disposed = true;
      window.removeEventListener("pagehide", onPageHide);
      if (heartbeatTimer !== null) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      sendBeaconLeave();
      unsubRooms?.();
      unsubRoom?.();
      unsubRival?.();
      if (dialog.open) dialog.close();
      dialog.remove();
      root.classList.remove("duel");
      void client?.close().catch(() => {});
    },
  };
}
