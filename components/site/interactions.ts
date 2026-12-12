import type { World } from "./world";

/* Everything imperative lives here: the boot sequence, scroll choreography,
   the pinned gallery, cursor, reveal effects and the optional soundscape. */

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const PIN_RATIO = 0.62; // vertical scroll spent per pixel of horizontal travel
const GLYPHS = "!<>-_\\/[]{}=+*^?#01";

function scramble(el: HTMLElement) {
  const final = el.dataset.text ?? el.textContent ?? "";
  el.dataset.text = final;
  const start = performance.now();
  const dur = 500 + final.length * 14;
  const step = (now: number) => {
    const p = clamp((now - start) / dur);
    const shown = Math.floor(p * final.length);
    let out = final.slice(0, shown);
    for (let i = shown; i < final.length; i++) {
      const ch = final[i];
      out += ch === " " ? " " : i < shown + 6 ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : " ";
    }
    el.textContent = out;
    if (p < 1) requestAnimationFrame(step);
    else el.textContent = final;
  };
  requestAnimationFrame(step);
}

function countUp(el: HTMLElement) {
  const to = parseFloat(el.dataset.count ?? "0");
  const dec = parseInt(el.dataset.decimals ?? "0", 10);
  const suffix = el.dataset.suffix ?? "";
  const start = performance.now();
  const step = (now: number) => {
    const p = clamp((now - start) / 1400);
    const e = 1 - Math.pow(1 - p, 4);
    el.textContent = (to * e).toFixed(dec) + suffix;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

type Sound = { ctx: AudioContext; master: GainNode; on: boolean };

function makeSound(): Sound {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  // low drone: three detuned voices through a slowly breathing filter
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.value = 260; lp.Q.value = 4;
  const lfo = ctx.createOscillator(); const lfoG = ctx.createGain();
  lfo.frequency.value = 0.07; lfoG.gain.value = 120;
  lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
  const droneG = ctx.createGain(); droneG.gain.value = 0.16;
  lp.connect(droneG); droneG.connect(master);
  ([[55, "sawtooth"], [55.5, "sawtooth"], [82.4, "triangle"], [110.3, "sine"]] as [number, OscillatorType][]).forEach(([f, type]) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(lp); o.start();
  });

  // rain and city rumble from one noise buffer
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2400;
  const rainG = ctx.createGain(); rainG.gain.value = 0.035;
  noise.connect(hp); hp.connect(rainG); rainG.connect(master);
  const rl = ctx.createBiquadFilter(); rl.type = "lowpass"; rl.frequency.value = 90;
  const rumG = ctx.createGain(); rumG.gain.value = 0.5;
  noise.connect(rl); rl.connect(rumG); rumG.connect(master);
  noise.start();

  return { ctx, master, on: false };
}

function blip(s: Sound, f = 1400) {
  const t = s.ctx.currentTime;
  const o = s.ctx.createOscillator(); const g = s.ctx.createGain();
  o.type = "square"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.05);
  g.gain.setValueAtTime(0.025, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(g); g.connect(s.master); o.start(t); o.stop(t + 0.08);
}

export function initSite(root: HTMLElement) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer: fine)").matches;
  const mobile = window.innerWidth < 820 || !fine;
  const cleanups: (() => void)[] = [];
  let dead = false;
  let world: World | null = null;
  let sound: Sound | null = null;

  const on = <T extends EventTarget>(t: T, ev: string, fn: EventListenerOrEventListenerObject, o?: AddEventListenerOptions) => {
    t.addEventListener(ev, fn, o);
    cleanups.push(() => t.removeEventListener(ev, fn, o));
  };
  const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const $$ = <T extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

  root.classList.add("js");
  if (fine && !reduced) root.classList.add("has-cursor");
  const docEl = document.documentElement;
  docEl.classList.add("hx-lock");
  cleanups.push(() => docEl.classList.remove("hx-lock"));

  /* ---------- layout: section tops + pinned gallery ---------- */
  const sections = $$("[data-stage]");
  const work = $(".hx-work")!;
  const track = $(".hx-track")!;
  const cards = $$("[data-card]");
  let tops: number[] = [];
  let vh = window.innerHeight;
  let pinned = false;
  let overflow = 0;
  let workTop = 0;
  let cardCenters: number[] = [];

  const measure = () => {
    vh = window.innerHeight;
    pinned = window.innerWidth >= 900 && vh >= 560;
    root.classList.toggle("is-pinned", pinned);
    if (pinned) {
      track.style.transform = "";
      overflow = Math.max(0, track.scrollWidth - window.innerWidth);
      work.style.height = `${vh + overflow * PIN_RATIO}px`;
      const tr = track.getBoundingClientRect();
      cardCenters = cards.map((c) => {
        const r = c.getBoundingClientRect();
        return r.left - tr.left + r.width / 2;
      });
    } else {
      work.style.height = "";
      track.style.transform = "";
      overflow = 0;
    }
    const y = window.scrollY;
    tops = sections.map((s) => s.getBoundingClientRect().top + y);
    workTop = work.getBoundingClientRect().top + y;
  };

  const stageAt = (y: number) => {
    const p = y + vh * 0.5;
    let s = 0;
    for (let i = 1; i < tops.length; i++) s += clamp((p - (tops[i] - vh * 0.45)) / (vh * 0.7));
    return s;
  };

  measure();
  let lastW = window.innerWidth;
  let resizeT = 0;
  on(window, "resize", () => {
    window.clearTimeout(resizeT);
    resizeT = window.setTimeout(() => {
      const w = window.innerWidth;
      // phones fire resize when the URL bar slides; ignore height-only changes there
      if (mobile && w === lastW && Math.abs(window.innerHeight - vh) < 140) return;
      lastW = w;
      measure();
      world?.resize();
    }, 120);
  });
  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(() => { if (!dead) measure(); });
    ro.observe($("main")!);
    cleanups.push(() => ro.disconnect());
  }

  /* ---------- HUD refs ---------- */
  const depthEl = $("[data-depth]");
  const progEl = $("[data-progress]");
  const clockEl = $("[data-clock]");
  const workN = $("[data-work-n]");
  const workBar = $("[data-work-bar]");
  const rail = $$("[data-rail]");
  const nav = $$("[data-nav]");
  const ids = sections.map((s) => s.id);
  let activeIdx = -1;
  let lastDepth = -1;
  let lastCard = -1;

  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const tickClock = () => { if (clockEl) clockEl.textContent = fmt.format(new Date()); };
  tickClock();
  const clockI = window.setInterval(tickClock, 1000);
  cleanups.push(() => window.clearInterval(clockI));

  /* ---------- main loop ---------- */
  let smoothY = window.scrollY;
  let raf = 0;
  let mx = window.innerWidth / 2, my = window.innerHeight / 2, cx = mx, cy = my;
  const cursor = $(".hx-cursor");

  const frame = () => {
    raf = requestAnimationFrame(frame);
    const y = window.scrollY;
    smoothY += (y - smoothY) * (reduced ? 1 : 0.12);
    if (Math.abs(y - smoothY) < 0.05) smoothY = y;

    const stage = stageAt(y);
    world?.setScroll(y);
    world?.setStage(stage);

    if (pinned && overflow > 0) {
      const p = clamp((smoothY - workTop) / (overflow * PIN_RATIO));
      const x = p * overflow;
      track.style.transform = `translate3d(${-x}px,0,0)`;
      if (workBar) workBar.style.transform = `scaleX(${p})`;
      const mid = x + window.innerWidth / 2;
      let best = 0, bd = Infinity;
      cardCenters.forEach((c, i) => { const dd = Math.abs(c - mid); if (dd < bd) { bd = dd; best = i; } });
      if (best !== lastCard) {
        lastCard = best;
        if (workN) workN.textContent = String(best + 1).padStart(2, "0");
        cards.forEach((c, i) => c.classList.toggle("is-focus", i === best));
        if (sound?.on) blip(sound, 900 + best * 60);
      }
    }

    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    const depth = Math.round(clamp(y / max) * 100);
    if (depth !== lastDepth) {
      lastDepth = depth;
      if (depthEl) depthEl.textContent = String(depth).padStart(3, "0");
      if (progEl) progEl.style.transform = `scaleX(${depth / 100})`;
    }
    const ai = Math.round(stage);
    if (ai !== activeIdx) {
      activeIdx = ai;
      const id = ids[ai];
      rail.forEach((r) => r.classList.toggle("is-on", r.dataset.rail === id));
      nav.forEach((n) => n.classList.toggle("is-on", n.dataset.nav === id || (id === "quests" && n.dataset.nav === "work")));
      root.dataset.active = String(ai);
    }

    if (cursor) {
      cx += (mx - cx) * 0.42; cy += (my - cy) * 0.42;
      cursor.style.transform = `translate3d(${cx}px,${cy}px,0)`;
    }
  };
  raf = requestAnimationFrame(frame);
  cleanups.push(() => cancelAnimationFrame(raf));

  /* ---------- pointer ---------- */
  on(window, "pointermove", ((e: PointerEvent) => {
    mx = e.clientX; my = e.clientY;
    world?.setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  }) as EventListener, { passive: true });
  on(root, "pointerover", ((e: PointerEvent) => {
    const t = (e.target as HTMLElement).closest("a,button,[data-card]");
    cursor?.classList.toggle("is-link", !!t && !t.matches("[data-card]"));
    cursor?.classList.toggle("is-card", !!t && t.matches("[data-card]"));
    if (t && sound?.on && t.matches("a,button") && !(e.relatedTarget instanceof Node && t.contains(e.relatedTarget))) blip(sound);
  }) as EventListener);
  on(document, "pointerleave", () => cursor?.classList.add("is-out"));
  on(document, "pointerenter", () => cursor?.classList.remove("is-out"));

  if (fine && !reduced) {
    cards.forEach((card) => {
      on(card, "pointermove", ((e: PointerEvent) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        card.style.setProperty("--rx", `${(0.5 - py) * 5}deg`);
        card.style.setProperty("--ry", `${(px - 0.5) * 7}deg`);
        card.style.setProperty("--mx", `${px * 100}%`);
        card.style.setProperty("--my", `${py * 100}%`);
      }) as EventListener);
      on(card, "pointerleave", () => {
        card.style.setProperty("--rx", "0deg");
        card.style.setProperty("--ry", "0deg");
      });
    });
  }

  /* ---------- reveals ---------- */
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target as HTMLElement;
        el.classList.add("in");
        io.unobserve(el);
        if (reduced) return;
        const delay = parseInt(el.style.getPropertyValue("--i") || "0", 10) * 70;
        el.querySelectorAll<HTMLElement>("[data-count]").forEach((c) => window.setTimeout(() => countUp(c), delay));
        if (el.classList.contains("hx-eyebrow")) {
          const b = el.childNodes[1];
          if (b && b.nodeType === Node.TEXT_NODE) {
            const span = document.createElement("span");
            span.className = "hx-scr";
            span.textContent = b.textContent;
            el.replaceChild(span, b);
            scramble(span);
          }
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
  );
  $$("[data-reveal]").forEach((el) => io.observe(el));
  cleanups.push(() => io.disconnect());

  /* ---------- copy + sound ---------- */
  $$("[data-copy]").forEach((btn) => {
    on(btn, "click", () => {
      const label = btn.textContent;
      const done = (ok: boolean) => {
        btn.textContent = ok ? "Copied" : "Press Ctrl+C";
        window.setTimeout(() => { btn.textContent = label; }, 1600);
      };
      navigator.clipboard?.writeText(btn.dataset.copy ?? "").then(() => done(true), () => done(false));
    });
  });

  const soundBtn = $("[data-sound]");
  const soundLabel = $("[data-sound-label]");
  if (soundBtn) {
    on(soundBtn, "click", () => {
      try {
        if (!sound) sound = makeSound();
        sound.on = !sound.on;
        void sound.ctx.resume();
        sound.master.gain.cancelScheduledValues(sound.ctx.currentTime);
        sound.master.gain.linearRampToValueAtTime(sound.on ? 0.55 : 0, sound.ctx.currentTime + 0.8);
        soundBtn.setAttribute("aria-pressed", String(sound.on));
        soundBtn.classList.toggle("is-on", sound.on);
        if (soundLabel) soundLabel.textContent = sound.on ? "Sound on" : "Sound off";
      } catch {
        if (soundLabel) soundLabel.textContent = "No audio";
      }
    });
  }
  cleanups.push(() => { void sound?.ctx.close(); });

  /* ---------- boot ---------- */
  const boot = $(".hx-boot");
  const pctEl = $("[data-boot-pct]");
  const barEl = $(".hx-boot-bar i");
  let target = 0.25, shown = 0, finished = false;
  const bootStart = performance.now();
  const minBoot = reduced ? 300 : 2100;

  const finish = () => {
    if (finished || dead) return;
    finished = true;
    root.classList.add("is-ready");
    docEl.classList.remove("hx-lock");
    boot?.classList.add("is-done");
    world?.pulse(1);
    const k = $(".hx-kicker");
    if (k && !reduced) window.setTimeout(() => scramble(k), 500);
    window.setTimeout(() => { if (boot) boot.style.display = "none"; }, 1300);
    measure();
  };
  const bootTick = () => {
    if (finished || dead) return;
    const cap = performance.now() - bootStart < minBoot ? Math.min(target, (performance.now() - bootStart) / minBoot) : target;
    shown += (cap - shown) * 0.14;
    if (cap - shown < 0.004) shown = cap;
    if (pctEl) pctEl.textContent = String(Math.round(shown * 100)).padStart(3, "0");
    if (barEl) barEl.style.transform = `scaleX(${shown})`;
    if (shown >= 0.999) window.setTimeout(finish, 180);
    else requestAnimationFrame(bootTick);
  };
  requestAnimationFrame(bootTick);
  const failsafe = window.setTimeout(() => { target = 1; }, 9000);
  cleanups.push(() => window.clearTimeout(failsafe));

  (async () => {
    const canvas = $<HTMLCanvasElement>(".hx-canvas");
    try {
      const cs = getComputedStyle(root);
      const fontJP = cs.getPropertyValue("--font-jp").trim() || "sans-serif";
      const fontDisplay = cs.getPropertyValue("--font-display").trim() || "sans-serif";
      const [mod] = await Promise.all([
        import("./world"),
        Promise.race([
          Promise.all([
            document.fonts.load(`400 120px ${fontJP}`, "配列機械学習開発人工知能セキュリティドリフト"),
            document.fonts.load(`700 120px ${fontDisplay}`, "NOTATE LOST GALAXY DORIFTO"),
          ]),
          new Promise((r) => window.setTimeout(r, 3500)),
        ]),
      ]);
      if (dead || !canvas) return;
      target = 0.7;
      await new Promise((r) => requestAnimationFrame(r));
      world = new mod.World(canvas, {
        mobile,
        reduced,
        fontJP,
        fontDisplay,
        onReady: () => { target = 1; },
      });
      target = 0.9;
      world.setScroll(window.scrollY);
      world.setStage(stageAt(window.scrollY));
      world.start();
    } catch (err) {
      console.warn("[hairetsu] WebGL unavailable, using the static backdrop.", err);
      root.classList.add("no-gl");
      target = 1;
    }
  })();

  return () => {
    dead = true;
    cleanups.forEach((fn) => fn());
    world?.dispose();
    world = null;
  };
}
