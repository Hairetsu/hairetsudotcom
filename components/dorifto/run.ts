import * as T from "three";
import { setup as t, setRoute } from "./course.js";
import { award, journey, cars, maps, tripMap } from "./journey.js";
import { fresh, recover, update } from "./physics.js";
import { changeGear } from "./dynamics.js";
import { remember, interpolate, chase, cameraStep } from "./chase.js";
import { textures } from "./material.js";
import { mountain } from "./road.js";
import { coupe } from "./coupe.js";
import { createHud } from "./hud.js";
import { trails } from "./trails.js";
import { motor } from "./sound.js";
import { bind } from "./input.js";
import { online, type BattleController } from "./online";
import { driveTick } from "./duel.js";

export type RunOptions = {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  lobbyParam: string | null;
  signal: AbortSignal;
  onOpenLobby: () => void;
  onExitToSolo: () => void;
  onReload: () => void;
  onExitToSite: () => void;
};

export async function run(opts: RunOptions): Promise<() => void> {
  const {
    root,
    canvas,
    lobbyParam,
    signal,
    onOpenLobby,
    onExitToSolo,
    onReload,
    onExitToSite,
  } = opts;
  let disposed = signal.aborted;
  if (disposed) return () => {};

  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(
    47,
    window.innerWidth / window.innerHeight,
    0.07,
    520
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s: any = fresh();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const prev: any = {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const view: any = {};

  try {
    const saved = JSON.parse(localStorage.getItem("fuji-pass") || "{}");
    s.trip = journey(saved.trip);
    for (const k of [
      "best",
      "record",
      "manual",
      "muted",
      "assist",
      "easy",
    ] as const) {
      if (typeof saved[k] === typeof s[k]) s[k] = saved[k];
    }
  } catch {
    // ignore storage errors
  }
  if (!s.assist) s.easy = false;

  function save() {
    const { best, record, manual, muted, assist, easy, trip } = s;
    try {
      localStorage.setItem(
        "fuji-pass",
        JSON.stringify({ best, record, manual, muted, assist, easy, trip })
      );
      return true;
    } catch {
      return false;
    }
  }

  const isArena = lobbyParam !== null;
  let battle: BattleController | undefined;
  if (isArena) {
    Object.assign(s, fresh("duel"), { paused: true, muted: s.muted });
  }
  const startMap = maps[tripMap(s.trip)];
  setRoute(startMap.route, startMap);
  recover(s);

  const mobile = window.matchMedia("(pointer:coarse)").matches;
  let scale = 1;
  let dirty = true;

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    const cap = Math.sqrt((mobile ? 1300000 : 3000000) / Math.max(1, w * h));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap) * scale);
    renderer.setSize(w, h, false);
    dirty = true;
  }
  resize();
  window.addEventListener("resize", resize);

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const theme = startMap.theme;
  let stageTextures = await textures(theme);
  if (disposed || signal.aborted) {
    disposed = true;
    window.removeEventListener("resize", resize);
    renderer.dispose();
    return () => {};
  }

  // Scenery for the current stage is tracked so online battles can swap maps
  // in place without tearing down the lobby connection.
  let loadedStage = tripMap(s.trip);
  let stageLoad = 0;
  let stageObjects: T.Object3D[] = [];
  let follow = (() => {}) as ReturnType<typeof mountain>;
  function mountStage(stage: number) {
    const before = new Set(scene.children);
    follow = mountain(scene, stageTextures, stage);
    stageObjects = scene.children.filter((o) => !before.has(o));
  }
  function disposeTextures(tex: Record<string, unknown>) {
    for (const v of Object.values(tex)) {
      if (v instanceof T.Texture) v.dispose();
    }
  }
  function unmountStage() {
    for (const root of stageObjects) {
      scene.remove(root);
      root.traverse((o) => {
        const mesh = o as T.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : mesh.material
            ? [mesh.material]
            : [];
        for (const m of mats) {
          disposeTextures(m as unknown as Record<string, unknown>);
          m.dispose();
        }
      });
    }
    stageObjects = [];
    disposeTextures(stageTextures);
  }

  mountStage(startMap.look);
  const target = new T.WebGLCubeRenderTarget(256, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const probe = new T.CubeCamera(0.1, 500, target);
  probe.position.set(s.x, 1, s.z);
  follow(probe, probe.position);
  probe.update(renderer, scene);

  const model = coupe(target.texture, s.trip.car, cars[s.trip.car]);
  scene.add(model.root);

  const marks = trails(scene);
  const audio = motor();
  let remain = 0;
  const running = () => !s.over && !s.paused;

  function reset() {
    recover(s);
    remember(prev, s);
    remain = 0;
    dirty = true;
    marks.reset();
    hud.refreshMap();
  }

  function restart(mode = s.mode) {
    const { muted, manual, assist, camera: cam, easy, trip } = s;
    Object.assign(s, fresh(mode, s.best, s.record), {
      muted,
      assist,
      manual,
      camera: cam,
      easy,
      trip,
    });
    reset();
    controls.clear();
    hud.info();
  }

  function pause() {
    if (isArena) {
      controls.clear();
      battle?.quit();
      return;
    }
    if (s.over) return;
    s.garage = false;
    s.paused = !s.paused;
    dirty = true;
    controls.clear();
    hud.info();
    audio.render(s);
  }

  const actions = {
    pause,
    exit: () => {
      onExitToSite();
    },
    lobby: () => {
      if (!isArena) onOpenLobby();
    },
    resume: () => (s.over ? restart() : pause()),
    camera: () => {
      if (running()) {
        s.camera = (s.camera + 1) % 3;
        dirty = true;
      }
    },
    sound: () => {
      s.muted = !s.muted;
      if (!isArena) save();
      hud.info();
      audio.render(s);
    },
    restart: () => restart(),
    switch: () => restart(s.mode === "free" ? "sprint" : "free"),
    recover: () => {
      if (isArena) {
        battle?.reset();
        return;
      }
      if (running()) reset();
    },
    assist: () => {
      if (s.easy) s.easy = false;
      else if (s.assist) s.assist = false;
      else s.easy = s.assist = true;
      save();
      hud.info();
    },
    journey: () => {
      if (isArena) return;
      if (!s.paused && !s.over) pause();
      s.garage = !s.garage;
      hud.info();
    },
    // `target` indexes `maps`: Journey stages first, then always-open easy courses.
    launch: (target: number, car: number) => {
      const map = maps[target];
      if (!map || car > s.trip.unlocked) return;
      if (!map.easy && target > s.trip.unlocked) return;
      const stage = map.easy ? s.trip.stage : target;
      const practice = map.easy ? target : null;
      if (
        stage === s.trip.stage &&
        practice === s.trip.practice &&
        car === s.trip.car
      ) {
        s.garage = false;
        restart();
        return;
      }
      const previous = s.trip;
      s.trip = { ...previous, stage, practice, car };
      if (save()) {
        onReload();
      } else {
        s.trip = previous;
        const launchBtn = root.querySelector("#launch");
        if (launchBtn) {
          launchBtn.textContent = "Enable site storage to switch stages";
        }
      }
    },
    manual: () => {
      s.manual = !s.manual;
      if (!s.gear && s.manual) s.gear = 1;
      save();
      hud.info();
    },
    up: () => {
      if (running() && s.manual) {
        changeGear(s, 1);
        dirty = true;
      }
    },
    down: () => {
      if (running() && s.manual) {
        changeGear(s, -1);
        dirty = true;
      }
    },
  };

  const hud = createHud(s, actions, root);
  const controls = bind(s, actions, audio, root);
  reset();

  // Online only: move to another battle map without reloading the page. The
  // course geometry switches immediately (so start grids are correct); the
  // scenery follows once that map's textures have loaded.
  function switchStage(index: number) {
    const map = maps[index];
    if (!isArena || !map || index === loadedStage) return;
    loadedStage = index;
    setRoute(map.route, map);
    s.index = 0;
    reset();
    hud.stageName(map.name);
    const ticket = ++stageLoad;
    void textures(map.theme)
      .then((tex) => {
        if (disposed || ticket !== stageLoad) {
          disposeTextures(tex);
          return;
        }
        unmountStage();
        stageTextures = tex;
        mountStage(map.look);
        model.root.visible = false;
        probe.position.set(s.x, 1, s.z);
        follow(probe, probe.position);
        probe.update(renderer, scene);
        model.root.visible = true;
        dirty = true;
      })
      .catch(() => {});
  }

  if (isArena) {
    battle = online(scene, target.texture, s, root, lobbyParam || "", {
      begin(grid) {
        const { camera: cam, muted, trip } = s;
        Object.assign(s, grid, { camera: cam, muted, trip });
        remember(prev, s);
        remain = 0;
        dirty = true;
        marks.reset();
        controls.clear();
        hud.info();
        hud.refreshMap();
      },
      stage: switchStage,
      stop() {
        s.paused = true;
        controls.clear();
        audio.render(s);
        dirty = true;
      },
      exitToSolo: onExitToSolo,
      exitToSite: onExitToSite,
    });
  }

  let last = performance.now();
  let frameTime = 0;
  let frames = 0;

  function frame(now: number) {
    if (disposed) return;
    const input = controls.sample() as {
      steer?: number;
      accel?: number;
      reverse?: number;
      trail?: number;
      handbrake?: boolean;
      clutch?: boolean;
      [key: string]: unknown;
    };
    const elapsed = Math.min(0.12, Math.max(0, (now - last) / 1000));
    last = now;
    const active = battle
      ? battle.render(now)
      : running() && (s.started || Boolean(input.accel) || Boolean(input.reverse));
    if (!dirty && !active && !battle?.active()) return;
    if (active) {
      frameTime += elapsed;
      frames++;
      if (frames >= 90) {
        if (frameTime / frames > 0.023 && scale > 0.61) {
          scale *= 0.83;
          resize();
        }
        frames = frameTime = 0;
      }
      remain += battle ? battle.elapsed(elapsed, now) : elapsed;
      while (remain >= t.step && running() && !battle?.finished()) {
        const score = s.score;
        remember(prev, s);
        if (battle) {
          driveTick(s, battle.controls(input));
          battle.afterTick();
        } else {
          update(s, input);
        }
        cameraStep(s, t.step);
        marks.update(s, t.step);
        remain -= t.step;
        if (!battle && s.trip.practice === null && s.score > score) {
          const reward = award(s.trip, s.score - score);
          if (reward) s.unlockedTime = 6;
          save();
        }
        if (s.over) {
          save();
          hud.info();
          controls.clear();
        }
      }
    }
    interpolate(view, prev, s, Math.min(1, remain / t.step));
    chase(camera, model.root, view, s.camera);
    model.animate(view);
    follow(camera, model.root.position, -model.root.rotation.y);
    renderer.render(scene, camera);
    hud.draw();
    audio.render(s);
    dirty = false;
  }

  frame(last);
  const loading = root.querySelector("#loading");
  if (loading) loading.setAttribute("hidden", "");
  renderer.setAnimationLoop(frame);

  return () => {
    disposed = true;
    renderer.setAnimationLoop(null);
    window.removeEventListener("resize", resize);
    battle?.dispose();
    stageLoad++;
    unmountStage();
    controls.dispose();
    hud.dispose();
    audio.dispose();
    target.dispose();
    renderer.dispose();
    const hudEl = root.querySelector("#hud");
    if (hudEl) hudEl.innerHTML = "";
  };
}
