import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

/* The whole site sits on one scene: an endless avenue through a procedural
   city, a wet street that mirrors it, and a particle hologram that changes
   shape once per section. Scroll position drives the camera and the morph. */

export type WorldOptions = {
  mobile: boolean;
  reduced: boolean;
  fontJP: string;
  fontDisplay: string;
  onReady?: () => void;
};

const DEPTH = 480; // length of the city tile that repeats along z
const BACK = 40; // how far behind the camera a building survives before wrapping

const GLSL_NOISE = /* glsl */ `
float hash11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x), mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+17.; a*=.5; } return s; }
`;

const GLSL_FOG = /* glsl */ `
uniform float uFogD; uniform vec3 uFogLow; uniform vec3 uFogHigh;
float fogAmount(vec3 w){ float d = distance(w, cameraPosition); return clamp(1.-exp(-uFogD*uFogD*d*d), 0., 1.); }
vec3 fogColor(vec3 w){ return mix(uFogLow, uFogHigh, smoothstep(0., 260., w.y)); }
`;

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t: number) => t * t * (3 - 2 * t);
function key(values: number[], s: number) {
  const c = Math.min(Math.max(s, 0), values.length - 1);
  const i = Math.min(Math.floor(c), values.length - 2);
  return values[i] + (values[i + 1] - values[i]) * smooth(c - i);
}

/* ---------- hologram shapes: each fills n xyz triples ---------- */

function fillKanji(out: Float32Array, n: number, font: string, rnd: () => number) {
  const W = 640, H = 320;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  if (!cx) return false;
  cx.fillStyle = "#fff";
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.font = `400 250px ${font}, "Yu Gothic", "Hiragino Sans", "Noto Sans JP", sans-serif`;
  cx.fillText("配列", W / 2, H / 2 + 8);
  const data = cx.getImageData(0, 0, W, H).data;
  const pts: number[] = [];
  const edge: number[] = [];
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && data[(y * W + x) * 4 + 3] > 140;
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      if (!on(x, y)) continue;
      pts.push(x, y);
      if (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1)) edge.push(x, y);
    }
  const count = pts.length / 2;
  if (count < 500 || edge.length < 100) return false;
  for (let i = 0; i < n; i++) {
    const m = rnd();
    const src = m < 0.5 ? edge : pts;
    const k = Math.floor(rnd() * (src.length / 2)) * 2;
    const j = m < 0.5 ? 0.35 : 1;
    out[i * 3] = ((src[k] + (rnd() - 0.5) * j) / W - 0.5) * 36;
    out[i * 3 + 1] = -((src[k + 1] + (rnd() - 0.5) * j) / H - 0.5) * 18;
    out[i * 3 + 2] = m > 0.9 ? -2.4 - rnd() * 0.3 : (rnd() - 0.5) * (m < 0.5 ? 0.25 : 0.9);
  }
  return true;
}

function fillCore(out: Float32Array, n: number, rnd: () => number) {
  const shell = Math.floor(n * 0.58);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    let x: number, y: number, z: number;
    if (i < shell) {
      const yy = 1 - (i / (shell - 1)) * 2;
      const r = Math.sqrt(1 - yy * yy);
      const th = golden * i;
      const bump = 1 + 0.07 * Math.sin(yy * 9 + th * 0.5) + 0.05 * Math.sin(th * 3);
      const R = 6.6 * bump * (rnd() < 0.12 ? 0.55 : 1);
      x = Math.cos(th) * r * R; y = yy * R; z = Math.sin(th) * r * R;
    } else {
      const ring = i % 3;
      const a = rnd() * Math.PI * 2;
      const R = 9.6 + ring * 1.3 + (rnd() - 0.5) * 0.25;
      const px = Math.cos(a) * R, pz = Math.sin(a) * R, py = (rnd() - 0.5) * 0.15;
      const tilt = [0.5, -0.9, 1.35][ring], c = Math.cos(tilt), s = Math.sin(tilt);
      x = px * c - py * s; y = px * s + py * c; z = pz;
      if (ring === 1) { const t2 = y; y = z * 0.6 + t2 * 0.8; z = z * 0.8 - t2 * 0.6; }
    }
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z;
  }
}

function fillLattice(out: Float32Array, n: number, rnd: () => number) {
  // 配列 means "array": a 4x4x4 array of wireframe cells.
  const G = 4, gap = 4.3, size = 1.25;
  for (let i = 0; i < n; i++) {
    const cx = (Math.floor(rnd() * G) - (G - 1) / 2) * gap;
    const cy = (Math.floor(rnd() * G) - (G - 1) / 2) * gap;
    const cz = (Math.floor(rnd() * G) - (G - 1) / 2) * gap;
    const p = [0, 0, 0];
    if (rnd() < 0.8) {
      const axis = Math.floor(rnd() * 3);
      p[axis] = (rnd() * 2 - 1) * size;
      p[(axis + 1) % 3] = rnd() < 0.5 ? -size : size;
      p[(axis + 2) % 3] = rnd() < 0.5 ? -size : size;
    } else {
      const axis = Math.floor(rnd() * 3);
      p[axis] = rnd() < 0.5 ? -size : size;
      p[(axis + 1) % 3] = (rnd() * 2 - 1) * size;
      p[(axis + 2) % 3] = (rnd() * 2 - 1) * size;
    }
    out[i * 3] = cx + p[0]; out[i * 3 + 1] = cy + p[1]; out[i * 3 + 2] = cz + p[2];
  }
}

function fillTunnel(out: Float32Array, n: number, rnd: () => number) {
  for (let i = 0; i < n; i++) {
    let a = rnd() * Math.PI * 2;
    let z = (rnd() - 0.5) * 120;
    const mode = rnd();
    if (mode < 0.45) a = (Math.floor(rnd() * 28) / 28) * Math.PI * 2;
    else if (mode < 0.8) z = Math.floor(rnd() * 16) * 7.5 - 60 + (rnd() - 0.5) * 0.2;
    const R = 15 + (mode > 0.8 ? rnd() * 5 : 0);
    out[i * 3] = Math.cos(a) * R * 1.35; out[i * 3 + 1] = Math.sin(a) * R * 0.8; out[i * 3 + 2] = z;
  }
}

function fillHelix(out: Float32Array, n: number, rnd: () => number) {
  for (let i = 0; i < n; i++) {
    const u = rnd();
    const x = (u - 0.5) * 30;
    const a = u * Math.PI * 7;
    const m = rnd();
    let y: number, z: number;
    if (m < 0.76) {
      const ph = m < 0.38 ? 0 : Math.PI;
      const R = 4.2 + (rnd() - 0.5) * 0.35;
      y = Math.cos(a + ph) * R; z = Math.sin(a + ph) * R;
    } else {
      const q = Math.round(u * 34) / 34;
      const aq = q * Math.PI * 7, k = (rnd() * 2 - 1) * 4.2;
      out[i * 3] = (q - 0.5) * 30; out[i * 3 + 1] = Math.cos(aq) * k; out[i * 3 + 2] = Math.sin(aq) * k;
      continue;
    }
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z;
  }
}

function fillRadar(out: Float32Array, n: number, rnd: () => number) {
  for (let i = 0; i < n; i++) {
    const m = rnd();
    let x = 0, y = 0, z = 0;
    if (m < 0.6) {
      const R = (1 + Math.floor(rnd() * 6)) * 2.2 + (rnd() - 0.5) * 0.08;
      const a = rnd() * Math.PI * 2;
      x = Math.cos(a) * R; y = Math.sin(a) * R;
    } else if (m < 0.78) {
      const a = (Math.floor(rnd() * 8) / 8) * Math.PI * 2, R = rnd() * 13.2;
      x = Math.cos(a) * R; y = Math.sin(a) * R;
    } else if (m < 0.93) {
      const a = rnd() * 0.5, R = Math.sqrt(rnd()) * 13.2;
      x = Math.cos(a) * R; y = Math.sin(a) * R; z = (rnd() - 0.5) * 0.4;
    } else {
      const b = Math.floor(rnd() * 5);
      const ba = b * 1.9 + 0.7, bR = 4 + b * 1.9;
      const r = Math.sqrt(rnd()) * 0.5, a = rnd() * Math.PI * 2;
      x = Math.cos(ba) * bR + Math.cos(a) * r; y = Math.sin(ba) * bR + Math.sin(a) * r; z = 0.6;
    }
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z;
  }
}

/* ---------- neon signs ---------- */

function makeSign(text: string, color: string, vertical: boolean, font: string) {
  const long = 640, short = 150;
  const cv = document.createElement("canvas");
  cv.width = vertical ? short : long;
  cv.height = vertical ? long : short;
  const c = cv.getContext("2d")!;
  c.clearRect(0, 0, cv.width, cv.height);
  c.strokeStyle = color;
  c.lineWidth = 5;
  c.shadowColor = color;
  c.shadowBlur = 22;
  c.strokeRect(12, 12, cv.width - 24, cv.height - 24);
  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const chars = Array.from(text);
  if (vertical) {
    const step = (long - 70) / chars.length;
    const size = Math.min(104, step * 0.92);
    c.font = `700 ${size}px ${font}`;
    chars.forEach((ch, i) => {
      for (let k = 0; k < 2; k++) c.fillText(ch, short / 2, 35 + step * (i + 0.5) + 4);
    });
  } else {
    let size = 104;
    c.font = `700 ${size}px ${font}`;
    const w = c.measureText(text).width;
    if (w > long - 70) { size *= (long - 70) / w; c.font = `700 ${size}px ${font}`; }
    for (let k = 0; k < 2; k++) c.fillText(text, long / 2, short / 2 + 6);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class World {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(58, 1, 0.3, 2600);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private fx: ShaderPass;
  private holo!: THREE.Points;
  private holoMat!: THREE.ShaderMaterial;
  private sky!: THREE.Mesh;
  private ground!: Reflector;
  private signs: { mesh: THREE.Mesh; z0: number }[] = [];
  private U = {
    uTime: { value: 0 },
    uCamZ: { value: 0 },
    uFogD: { value: 0.0042 },
    uFogLow: { value: new THREE.Color(0.085, 0.03, 0.135) },
    uFogHigh: { value: new THREE.Color(0.012, 0.016, 0.04) },
  };

  private raf = 0;
  private running = false;
  private last = 0;
  private time = 0;
  private cruise = 0;
  private stageT = 0;
  private stage = 0;
  private scrollT = 0;
  private scroll = 0;
  private vel = 0;
  private px = 0; private py = 0; private pxT = 0; private pyT = 0;
  private glitch = 0;
  private lastStageInt = 0;
  private pr = 1;
  private frames = 0;
  private slowAcc = 0;
  private slowN = 0;
  private readyFired = false;
  private disposed = false;

  constructor(private canvas: HTMLCanvasElement, private opts: WorldOptions) {
    const { mobile } = opts;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.pr = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setClearColor(0x04050a, 1);
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.buildSky();
    this.buildCity();
    this.buildSigns();
    this.buildGround();
    this.buildTraffic();
    this.buildRain();
    this.buildHologram();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), mobile ? 0.4 : 0.48, 0.55, 0.62);
    this.composer.addPass(this.bloom);
    this.fx = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uGlitch: { value: 0 },
        uVel: { value: 0 },
        uDim: { value: 0 },
      },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform float uTime, uGlitch, uVel, uDim; varying vec2 vUv;
        ${GLSL_NOISE}
        vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
        void main(){
          vec2 uv = vUv;
          float tick = floor(uTime*24.);
          float rows = mix(6., 38., hash11(tick));
          float row = floor(uv.y*rows);
          float on = step(0.55, hash21(vec2(row*1.31, tick+3.)));
          uv.x += (hash21(vec2(row, tick))-.5) * on * 0.14 * uGlitch;
          vec2 c = uv-.5; float r2 = dot(c,c);
          float ca = (0.0016 + uGlitch*0.014 + uVel*0.006) * (0.25 + r2*3.2);
          vec3 col;
          col.r = texture2D(tDiffuse, uv + c*ca).r;
          col.g = texture2D(tDiffuse, uv).g;
          col.b = texture2D(tDiffuse, uv - c*ca).b;
          col *= mix(1., 0.22, smoothstep(0.12, 0.9, r2*1.7));
          col *= 1. - uDim;
          col = aces(col*1.05);
          col = mix(col, col*vec3(0.94,1.0,1.1) + vec3(0.,0.004,0.014), 0.6);
          col *= 1. - 0.045*(0.5+0.5*sin(gl_FragCoord.y*1.6));
          col += (hash21(gl_FragCoord.xy + fract(uTime)*311.)-.5)*0.05;
          col += uGlitch*0.05*vec3(0.2,0.9,1.0)*on;
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    this.composer.addPass(this.fx);

    this.resize();
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  /* ---------------- scene pieces ---------------- */

  private buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { uTime: this.U.uTime, uFogLow: this.U.uFogLow },
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform vec3 uFogLow; varying vec3 vDir;
        ${GLSL_NOISE}
        void main(){
          vec3 d = normalize(vDir);
          float y = d.y;
          vec3 zen = vec3(0.004,0.007,0.022);
          vec3 mid = vec3(0.02,0.035,0.09);
          vec3 hor = uFogLow*1.5;
          vec3 col = mix(hor, mid, smoothstep(0.0, 0.2, y));
          col = mix(col, zen, smoothstep(0.12, 0.7, y));
          // stars
          vec2 sp = d.xz/(abs(y)+0.25)*160.;
          float st = step(0.985, hash21(floor(sp))) * smoothstep(0.1, 0.5, y) * smoothstep(0.16, 0.02, length(fract(sp)-.5));
          col += st * (0.5+0.5*sin(uTime*2.+hash21(floor(sp))*40.)) * vec3(0.7,0.85,1.0);
          // moon over the end of the avenue
          vec3 md = normalize(vec3(0., 0.17, -1.));
          float ang = acos(clamp(dot(d, md), -1., 1.));
          float R = 0.115;
          float disc = smoothstep(R, R-0.004, ang);
          vec2 mp = (d.xy - md.xy)/R;
          float sur = fbm(mp*2.6+3.) * 0.7 + fbm(mp*7.+9.)*0.3;
          float limb = sqrt(max(1.-dot(mp,mp)*0.92, 0.));
          vec3 moon = mix(vec3(1.0,0.78,0.86), vec3(0.75,0.9,1.0), sur) * (0.45+0.9*sur) * limb * 1.15;
          float veil = smoothstep(-0.02, 0.2, y);
          col = mix(col, moon, disc*veil);
          col += vec3(0.5,0.25,0.55) * exp(-ang*5.) * 0.22;
          col += vec3(0.2,0.5,0.7) * exp(-ang*16.) * 0.25 * (1.-disc);
          // cloud deck lit from the city below
          vec2 cp = d.xz/(y+0.18)*1.4 + vec2(uTime*0.006, uTime*0.012);
          float cl = smoothstep(0.48, 0.85, fbm(cp*1.3)) * smoothstep(0.02, 0.22, y) * (1.-smoothstep(0.35,0.8,y));
          col = mix(col, col*0.35 + vec3(0.11,0.03,0.13), cl*0.75*(1.-disc*0.6));
          if (y < 0.) col = hor;
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 20), mat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  private buildCity() {
    const rnd = mulberry(7);
    const offs: number[] = [], scales: number[] = [], seeds: number[] = [];
    const rows = DEPTH / 24;
    for (let side = -1; side <= 1; side += 2) {
      for (let col = 0; col < 7; col++) {
        for (let r = 0; r < rows; r++) {
          if (col > 0 && rnd() < 0.12) continue;
          const w = 11 + rnd() * 8;
          const d = 12 + rnd() * 9;
          let h = 18 + Math.pow(rnd(), 2.2) * 120 + col * 6;
          if (rnd() < 0.07) h += 90 + rnd() * 120;
          if (col === 0) h = Math.max(h, 34 + rnd() * 30);
          const x = side * (25 + col * 27 + (rnd() - 0.5) * 5);
          const z = -r * 24 + (rnd() - 0.5) * 4;
          offs.push(x, 0, z); scales.push(w, h, d); seeds.push(Math.floor(rnd() * 900) + 1);
          if (rnd() < 0.35 && h > 60) {
            // setback tower on top
            offs.push(x, h, z); scales.push(w * 0.55, h * (0.2 + rnd() * 0.3), d * 0.55); seeds.push(Math.floor(rnd() * 900) + 1);
          }
        }
      }
    }
    const geo = new THREE.InstancedBufferGeometry();
    const box = new THREE.BoxGeometry(1, 1, 1);
    geo.index = box.index;
    geo.setAttribute("position", box.getAttribute("position"));
    geo.setAttribute("normal", box.getAttribute("normal"));
    geo.setAttribute("aOffset", new THREE.InstancedBufferAttribute(new Float32Array(offs), 3));
    geo.setAttribute("aScale", new THREE.InstancedBufferAttribute(new Float32Array(scales), 3));
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(seeds), 1));
    geo.instanceCount = seeds.length;

    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.U, uDepth: { value: DEPTH }, uBack: { value: BACK } },
      vertexShader: /* glsl */ `
        attribute vec3 aOffset; attribute vec3 aScale; attribute float aSeed;
        uniform float uCamZ, uDepth, uBack;
        varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vSeed; varying vec3 vS;
        void main(){
          vec3 p = position*aScale; p.y += aScale.y*0.5;
          float a = mod(uCamZ - aOffset.z + uBack, uDepth) - uBack;
          vec3 w = vec3(aOffset.x + p.x, aOffset.y + p.y, uCamZ - a + p.z);
          vP = p; vN = normal; vW = w; vSeed = aSeed; vS = aScale;
          gl_Position = projectionMatrix*viewMatrix*vec4(w,1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vSeed; varying vec3 vS;
        ${GLSL_NOISE}
        ${GLSL_FOG}
        void main(){
          float sd = floor(vSeed + 0.5);
          vec3 n = abs(vN);
          float dist = distance(vW, cameraPosition);
          vec3 col = vec3(0.010,0.012,0.02);
          if (n.y > 0.5) {
            col = vec3(0.012,0.012,0.018);
            float b = smoothstep(1.4, 0.5, length(vP.xz)) * step(70., vS.y);
            col += vec3(2.5,0.12,0.15) * b * (0.5+0.5*sin(uTime*2.2+sd*6.));
            float rim = max(smoothstep(vS.x*.5-.5, vS.x*.5-.1, abs(vP.x)), smoothstep(vS.z*.5-.5, vS.z*.5-.1, abs(vP.z)));
            col += rim * vec3(0.03,0.12,0.16);
          } else {
            float fw = n.x > 0.5 ? vS.z : vS.x;
            vec2 f = vec2(n.x > 0.5 ? vP.z : vP.x, vP.y);
            float style = hash11(sd*1.7);
            vec2 cell = style < 0.45 ? vec2(1.7, 2.7) : (style < 0.75 ? vec2(4.4, 2.5) : vec2(1.3, 5.6));
            vec2 g = f/cell + vec2(sd, 0.);
            vec2 id = floor(g); vec2 q = fract(g);
            float thr = mix(0.62, 0.93, hash11(sd*3.3));
            float rr = hash21(id + sd*0.37);
            float lit = step(thr, rr);
            float m = smoothstep(.1,.18,q.x)*smoothstep(.9,.82,q.x)*smoothstep(.16,.26,q.y)*smoothstep(.8,.7,q.y);
            float h2 = hash21(id*1.7 + sd);
            vec3 wc = h2 < 0.52 ? vec3(1.0,0.66,0.32) : (h2 < 0.9 ? vec3(0.5,0.82,1.0) : vec3(1.0,0.2,0.6));
            float flick = 1. - 0.6*step(0.985, hash21(id + floor(uTime*8.)))*step(0.9, h2);
            vec3 win = wc * lit * m * (0.3 + 1.1*pow(hash21(id+3.1), 2.)) * flick;
            vec3 avg = mix(vec3(1.0,0.66,0.32), vec3(0.5,0.82,1.0), 0.4) * (1.-thr) * 0.55;
            float lod = smoothstep(120., 300., dist);
            col += mix(win, avg, lod);
            // unlit glass picks up a little of the haze
            col += vec3(0.012,0.016,0.03) * m * (1.-lit) * (1.-lod);
            // neon trim
            float trim = hash11(sd*5.9);
            vec3 neon = trim < 0.5 ? vec3(0.1,0.9,1.0) : vec3(1.0,0.12,0.5);
            float edge = smoothstep(fw*.5-.42, fw*.5-.18, abs(f.x));
            col += neon * edge * step(0.62, hash11(sd*9.1)) * 1.5;
            float crown = smoothstep(1.4, .5, abs(f.y - (vS.y - 2.2))) * step(0.3, hash11(sd*2.9));
            col += neon.bgr * crown * 1.3;
            float band = step(0.82, hash11(sd*7.7)) * smoothstep(.5,.15, abs(fract(f.y/22.)-.5)*22.);
            col += neon * band * 1.0;
            // street glow climbing the lower floors
            col += vec3(0.30,0.05,0.22) * exp(-vW.y/9.) * 0.22;
          }
          float fg = fogAmount(vW);
          gl_FragColor = vec4(mix(col, fogColor(vW), fg), 1.);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  private buildSigns() {
    const jp = `${this.opts.fontJP}, "Yu Gothic", "Hiragino Sans", sans-serif`;
    const la = `${this.opts.fontDisplay}, "Arial Narrow", sans-serif`;
    const defs: [string, string, boolean, boolean][] = [
      ["配列", "#27e8ff", true, true],
      ["LOST GALAXY", "#ff2a78", false, false],
      ["DORIFTO", "#f4ff3a", false, false],
      ["NOTATE", "#ff2a78", true, false],
      ["ドリフト", "#f4ff3a", true, true],
      ["機械学習", "#ff2a78", true, true],
      ["RADAR", "#27e8ff", false, false],
      ["APEX ADS", "#f4ff3a", false, false],
      ["開発", "#f4ff3a", true, true],
      ["VOCALS", "#27e8ff", true, false],
      ["HIRING.FM", "#ff2a78", false, false],
      ["人工知能", "#27e8ff", true, true],
      ["DECIPHER", "#f4ff3a", false, false],
      ["セキュリティ", "#ff2a78", true, true],
      ["HAIRETSU", "#27e8ff", false, false],
    ];
    const rnd = mulberry(21);
    const total = this.opts.mobile ? 18 : 30;
    const texCache = defs.map(([t, c, v, isJp]) => makeSign(t, c, v, isJp ? jp : la));
    for (let i = 0; i < total; i++) {
      const k = i % defs.length;
      const vertical = defs[k][2];
      const tex = texCache[k];
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          map: { value: tex },
          uTime: this.U.uTime,
          uFogD: this.U.uFogD,
          uSeed: { value: rnd() * 100 },
        },
        vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D map; uniform float uTime, uFogD, uSeed; varying vec2 vUv; varying vec3 vW;
          ${GLSL_NOISE}
          void main(){
            vec2 uv = gl_FrontFacing ? vUv : vec2(1.-vUv.x, vUv.y);
            vec4 t = texture2D(map, uv);
            float fl = 1. - 0.75*step(0.93, hash11(floor(uTime*14.)+uSeed))*step(0.6, hash11(uSeed));
            float scan = 0.82+0.18*sin(vW.y*9.-uTime*5.);
            float d = distance(vW, cameraPosition);
            float fg = exp(-uFogD*uFogD*d*d*1.4);
            gl_FragColor = vec4(t.rgb*1.7*fl*scan*fg, t.a);
          }`,
      });
      const side = i % 2 === 0 ? -1 : 1;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(vertical ? 4.2 : 15, vertical ? 18 : 3.6), mat);
      const z0 = -(i / total) * DEPTH - rnd() * 8;
      if (vertical) mesh.position.set(side * (15.5 + rnd() * 2.5), 13 + rnd() * 24, z0);
      else mesh.position.set(side * (21 + rnd() * 3), 26 + rnd() * 34, z0);
      mesh.frustumCulled = false;
      this.signs.push({ mesh, z0 });
      this.scene.add(mesh);
    }
  }

  private buildGround() {
    const res = this.opts.mobile ? 512 : 1024;
    const shader = {
      name: "WetStreet",
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        uTime: { value: 0 },
        uFogD: { value: 0 },
        uFogLow: { value: new THREE.Color() },
        uFogHigh: { value: new THREE.Color() },
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        void main(){ vUv = textureMatrix*vec4(position,1.); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform float uTime; varying vec4 vUv; varying vec3 vW;
        ${GLSL_NOISE}
        ${GLSL_FOG}
        void main(){
          vec2 p = vW.xz;
          float n1 = fbm(p*0.22);
          float n2 = fbm(p*2.6+7.);
          float puddle = smoothstep(0.44, 0.6, n1);
          vec2 rip = vec2(vnoise(p*2.4+vec2(0.,uTime*.9)), vnoise(p*2.4+vec2(40.,-uTime*.9)))-.5;
          vec2 grit = vec2(vnoise(p*11.), vnoise(p*11.+31.))-.5;
          vec2 dis = rip*mix(0.045, 0.012, puddle) + grit*mix(0.014, 0.002, puddle);
          vec4 uv = vUv; uv.xy += dis*uv.w;
          float spread = mix(0.03, 0.004, puddle);
          vec3 refl = vec3(0.);
          for (int i=0;i<6;i++){
            float o = (float(i)-2.5)*spread;
            refl += texture2DProj(tDiffuse, uv + vec4(0., o*uv.w, 0., 0.)).rgb;
          }
          refl /= 6.;
          vec3 V = normalize(cameraPosition - vW);
          float fres = 0.06 + 0.94*pow(1.-max(V.y,0.), 3.);
          vec3 col = vec3(0.006,0.007,0.012)*(0.5+n2);
          col += refl * fres * mix(0.5, 1.15, puddle);
          float ax = abs(vW.x);
          float dash = smoothstep(.2,.08, abs(ax-4.6)) * step(.45, fract(vW.z/9.));
          float rail = smoothstep(.3,.08, abs(ax-13.4));
          float cross = smoothstep(.25,.05, abs(fract(vW.z/24.)-.5)*24.) * step(ax, 13.4) * 0.25;
          col += dash*vec3(0.9,0.7,0.25)*0.35*(0.4+n2);
          col += rail*vec3(0.1,0.9,1.0)*1.1;
          col += cross*vec3(0.9,0.15,0.5)*0.5;
          float fg = fogAmount(vW);
          gl_FragColor = vec4(mix(col, fogColor(vW), fg), 1.);
        }`,
    };
    const ground = new Reflector(new THREE.PlaneGeometry(3600, 3600), {
      textureWidth: res,
      textureHeight: res,
      shader,
      multisample: 0,
      clipBias: 0.003,
    });
    ground.rotation.x = -Math.PI / 2;
    const u = (ground.material as THREE.ShaderMaterial).uniforms;
    u.uTime = this.U.uTime; u.uFogD = this.U.uFogD; u.uFogLow = this.U.uFogLow; u.uFogHigh = this.U.uFogHigh;
    this.ground = ground;
    this.scene.add(ground);
  }

  private buildTraffic() {
    const rnd = mulberry(99);
    const N = this.opts.mobile ? 40 : 90;
    const lane: number[] = [], move: number[] = [];
    const heights = [0.5, 0.5, 14, 22, 31, 44, 62];
    for (let i = 0; i < N; i++) {
      const away = rnd() < 0.5;
      const y = heights[Math.floor(rnd() * heights.length)];
      const x = (away ? 1 : -1) * (2.2 + rnd() * 8.5);
      lane.push(x, y + rnd() * 2, -rnd() * DEPTH);
      const sp = 35 + rnd() * 60;
      move.push(away ? -sp : sp, 5 + rnd() * 12, rnd());
    }
    const geo = new THREE.InstancedBufferGeometry();
    const box = new THREE.BoxGeometry(1, 1, 1);
    geo.index = box.index;
    geo.setAttribute("position", box.getAttribute("position"));
    geo.setAttribute("aLane", new THREE.InstancedBufferAttribute(new Float32Array(lane), 3));
    geo.setAttribute("aMove", new THREE.InstancedBufferAttribute(new Float32Array(move), 3));
    geo.instanceCount = N;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...this.U, uDepth: { value: DEPTH }, uBack: { value: BACK } },
      vertexShader: /* glsl */ `
        attribute vec3 aLane; attribute vec3 aMove; uniform float uTime, uCamZ, uDepth, uBack;
        varying float vHead; varying float vAway; varying vec3 vW; varying float vHue;
        void main(){
          float z0 = aLane.z + aMove.x*uTime;
          float a = mod(uCamZ - z0 + uBack, uDepth) - uBack;
          vec3 p = position*vec3(0.55, 0.14, aMove.y);
          vec3 w = vec3(aLane.x + p.x, aLane.y + p.y, uCamZ - a + p.z);
          vAway = step(aMove.x, 0.);
          float al = position.z + 0.5;
          vHead = mix(al, 1.-al, vAway);
          vW = w; vHue = aMove.z;
          gl_Position = projectionMatrix*viewMatrix*vec4(w,1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFogD; varying float vHead; varying float vAway; varying vec3 vW; varying float vHue;
        void main(){
          vec3 c = mix(mix(vec3(0.75,0.95,1.0), vec3(1.0,0.9,0.6), step(.7,vHue)), vec3(1.0,0.1,0.28), vAway);
          float i = pow(vHead, 4.)*3. + vHead*0.2;
          float d = distance(vW, cameraPosition);
          float fg = exp(-uFogD*uFogD*d*d);
          gl_FragColor = vec4(c*i*fg, 1.);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  private buildRain() {
    const N = this.opts.mobile ? 900 : 2600;
    const rnd = mulberry(5);
    const base = new Float32Array(N * 2 * 3);
    const end = new Float32Array(N * 2 * 2);
    for (let i = 0; i < N; i++) {
      const x = rnd() * 90, y = rnd() * 70, z = rnd() * 90, sp = 0.7 + rnd() * 0.6;
      for (let k = 0; k < 2; k++) {
        base.set([x, y, z], (i * 2 + k) * 3);
        end.set([k, sp], (i * 2 + k) * 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(base, 3));
    geo.setAttribute("aEnd", new THREE.BufferAttribute(end, 2));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.U.uTime },
      vertexShader: /* glsl */ `
        attribute vec2 aEnd; uniform float uTime; varying float vA;
        void main(){
          vec3 c = cameraPosition;
          vec3 p = position;
          p.y -= uTime*62.*aEnd.y;
          p.x += p.y*0.06;
          p = mod(p - c + vec3(45.,35.,45.), vec3(90.,70.,90.)) - vec3(45.,35.,45.) + c;
          p += vec3(0.07, 1., 0.) * aEnd.x * 1.5 * aEnd.y;
          p.y = max(p.y, 0.02);
          vec4 mv = viewMatrix*vec4(p,1.);
          vA = (1.-aEnd.x*0.7) * smoothstep(48., 8., -mv.z) * smoothstep(0.5, 3., -mv.z);
          gl_Position = projectionMatrix*mv;
        }`,
      fragmentShader: /* glsl */ `varying float vA; void main(){ gl_FragColor = vec4(vec3(0.55,0.7,1.0), vA*0.3); }`,
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    this.scene.add(lines);
  }

  private buildHologram() {
    const n = this.opts.mobile ? 26000 : 80000;
    const rnd = mulberry(1234);
    const shapes = Array.from({ length: 6 }, () => new Float32Array(n * 3));
    fillCore(shapes[1], n, rnd);
    fillLattice(shapes[2], n, rnd);
    fillTunnel(shapes[3], n, rnd);
    fillHelix(shapes[4], n, rnd);
    fillRadar(shapes[5], n, rnd);
    if (!fillKanji(shapes[0], n, this.opts.fontJP, rnd)) shapes[0].set(shapes[1]);
    const rand = new Float32Array(n * 4);
    for (let i = 0; i < rand.length; i++) rand[i] = rnd();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(shapes[0], 3));
    for (let i = 1; i < 6; i++) geo.setAttribute(`p${i}`, new THREE.BufferAttribute(shapes[i], 3));
    geo.setAttribute("aRand", new THREE.BufferAttribute(rand, 4));

    this.holoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.U.uTime,
        uStage: { value: 0 },
        uSize: { value: 2 },
        uOpacity: { value: 1 },
        uColA: { value: new THREE.Color() },
        uColB: { value: new THREE.Color() },
      },
      vertexShader: /* glsl */ `
        uniform float uStage, uTime, uSize, uOpacity;
        attribute vec3 p1; attribute vec3 p2; attribute vec3 p3; attribute vec3 p4; attribute vec3 p5; attribute vec4 aRand;
        varying float vMix; varying float vAlpha;
        vec3 pick(float i){
          if (i < 0.5) return position;
          if (i < 1.5) return p1;
          if (i < 2.5) return p2;
          if (i < 3.5) { vec3 q = p3; q.z = mod(q.z + uTime*26. + 60., 120.) - 60.; return q; }
          if (i < 4.5) return p4;
          return p5;
        }
        void main(){
          float s = clamp(uStage, 0., 5.);
          float i0 = min(floor(s), 4.);
          float t = s - i0;
          vec3 a = pick(i0), b = pick(i0 + 1.);
          float tt = clamp((t - aRand.x*0.4)/0.6, 0., 1.);
          tt = tt*tt*(3.-2.*tt);
          vec3 p = mix(a, b, tt);
          float chaos = sin(tt*3.14159);
          vec3 q = p*0.21 + aRand.yzw*6.283 + uTime*0.35;
          p += vec3(sin(q.y)+sin(q.z*1.7), sin(q.z)+sin(q.x*1.3), sin(q.x)+sin(q.y*1.9)) * chaos * 3.4;
          p += (aRand.yzw-.5)*0.14*(1.+sin(uTime*1.7+aRand.x*50.));
          vec4 wp = modelMatrix*vec4(p,1.);
          vec4 mv = viewMatrix*wp;
          gl_Position = projectionMatrix*mv;
          float tw = 0.55+0.45*sin(uTime*3.+aRand.w*40.);
          gl_PointSize = uSize*(0.5+aRand.y*1.2)*(40./max(-mv.z, 1.)) * (1.+chaos*0.6);
          float scan = 0.6+0.4*sin(wp.y*2.4 - uTime*2.6);
          vAlpha = uOpacity*tw*scan*smoothstep(1., 7., -mv.z);
          vMix = clamp(aRand.z*0.55 + p.y*0.035 + 0.22 + chaos*0.3, 0., 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColA; uniform vec3 uColB; varying float vMix; varying float vAlpha;
        void main(){
          float d = length(gl_PointCoord-.5);
          float a = smoothstep(.5, 0., d); a *= a;
          gl_FragColor = vec4(mix(uColA, uColB, vMix)*1.25, a*vAlpha*0.6);
        }`,
    });
    this.holo = new THREE.Points(geo, this.holoMat);
    this.holo.frustumCulled = false;
    this.scene.add(this.holo);
  }

  /* ---------------- inputs ---------------- */

  setStage(s: number) { this.stageT = s; }
  setScroll(px: number) { this.scrollT = px; }
  setPointer(x: number, y: number) { this.pxT = x; this.pyT = y; }
  pulse(v = 1) { if (!this.opts.reduced) this.glitch = Math.max(this.glitch, v); }

  resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.pr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.holoMat.uniforms.uSize.value = (this.opts.mobile ? 2.3 : 2.5) * this.pr * (h / 900);
  };

  private onVisibility = () => {
    if (document.hidden) this.stop();
    else if (!this.disposed) this.start();
  };

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /* ---------------- frame ---------------- */

  private static COL_A = [[0.2, 0.92, 1.0], [0.25, 0.85, 1.0], [0.95, 1.0, 0.3], [1.0, 0.16, 0.5], [0.2, 0.95, 1.0], [1.0, 0.16, 0.5]];
  private static COL_B = [[1.0, 0.18, 0.52], [0.85, 0.9, 1.0], [0.2, 0.9, 1.0], [0.45, 0.3, 1.0], [0.3, 1.0, 0.65], [1.0, 0.72, 0.3]];

  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    const { reduced } = this.opts;
    this.time += dt;
    const t = this.time;

    const k = 1 - Math.exp(-dt * (reduced ? 20 : 5));
    const prevScroll = this.scroll;
    this.scroll += (this.scrollT - this.scroll) * k;
    this.stage += (this.stageT - this.stage) * (1 - Math.exp(-dt * (reduced ? 20 : 4)));
    this.px += (this.pxT - this.px) * (1 - Math.exp(-dt * 9));
    this.py += (this.pyT - this.py) * (1 - Math.exp(-dt * 9));
    const speed = Math.min(Math.abs(this.scroll - prevScroll) / Math.max(dt, 0.001) / 2600, 1);
    this.vel += (speed - this.vel) * (1 - Math.exp(-dt * 6));

    const s = this.stage;
    const w = (i: number) => Math.max(0, 1 - Math.abs(s - i));
    const si = Math.round(this.stageT);
    if (si !== this.lastStageInt) { this.lastStageInt = si; this.pulse(1); }
    this.glitch *= Math.exp(-dt * 4.5);
    if (this.glitch < 0.002) this.glitch = 0;

    if (!reduced) this.cruise += dt * (5 + w(3) * 34);
    const camZ = -(this.scroll * 0.1) - this.cruise;
    const aspect = this.camera.aspect;
    const narrow = aspect < 0.9;

    // camera path
    const y = key([6, 60, 30, 7.5, 21, 96], s) + (reduced ? 0 : Math.sin(t * 0.31) * 0.4);
    const lookY = key([11, -15, -1, 1.5, 3, 12.5], s);
    const roll = key([0, 0, 0.07, 0, -0.05, 0], s);
    const fov = key([58, 54, 55, 76, 60, 50], s) * (narrow ? 1.18 : 1) + this.vel * 7;
    const cam = this.camera;
    const sway = reduced ? 0 : Math.sin(t * 0.23) * 1.1;
    cam.position.set(this.px * 2.2 + sway, y, camZ);
    cam.up.set(0, 1, 0);
    cam.lookAt(sway * 0.4 + this.px * 9, y + lookY - this.py * 5, camZ - 60);
    cam.rotateZ(roll - this.px * 0.035 + (reduced ? 0 : Math.sin(t * 0.19) * 0.008));
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }

    this.U.uTime.value = t;
    this.U.uCamZ.value = camZ;
    this.sky.position.copy(cam.position);
    this.ground.position.set(cam.position.x, 0, camZ);

    for (const sg of this.signs) {
      const a = ((((camZ - sg.z0 + BACK) % DEPTH) + DEPTH) % DEPTH) - BACK;
      sg.mesh.position.z = camZ - a;
    }

    // hologram placement
    const hx = narrow ? 0 : key([0, 12.5, -12.5, 0, 12, 0], s);
    const hy = narrow ? key([19, -4, 7, 1, 9, 12], s) : key([24, -9, -0.5, 1, 2.5, 11], s);
    const hz = key([-40, -38, -36, -30, -36, -46], s);
    const hs = key([1, 0.92, 0.9, 1, 0.82, 1.25], s) * (narrow ? 0.5 + w(3) * 0.4 : 1);
    this.holo.position.set(cam.position.x * 0.6 + hx, y + hy, camZ + hz);
    this.holo.scale.setScalar(hs);
    this.holo.rotation.set(
      w(4) * t * 0.5 + this.py * 0.12 + w(1) * 0.25,
      w(1) * t * 0.22 + w(2) * (t * 0.2 + 0.5) + this.px * 0.22 + (reduced ? 0 : Math.sin(t * 0.4) * 0.06 * w(0)),
      w(5) * t * 0.12 + w(2) * 0.35
    );
    const hu = this.holoMat.uniforms;
    hu.uStage.value = s;
    hu.uOpacity.value = (narrow ? 0.62 : 0.9) * key([1.35, 0.85, 0.9, 0.55, 0.85, 0.8], s);
    const ca = hu.uColA.value as THREE.Color, cb = hu.uColB.value as THREE.Color;
    ca.setRGB(key(World.COL_A.map((c) => c[0]), s), key(World.COL_A.map((c) => c[1]), s), key(World.COL_A.map((c) => c[2]), s));
    cb.setRGB(key(World.COL_B.map((c) => c[0]), s), key(World.COL_B.map((c) => c[1]), s), key(World.COL_B.map((c) => c[2]), s));

    const fu = this.fx.uniforms;
    fu.uTime.value = t;
    fu.uGlitch.value = this.glitch;
    fu.uVel.value = this.vel;
    fu.uDim.value = key([0, 0.18, 0.2, 0.3, 0.38, 0.12], s);

    this.composer.render(dt);

    this.frames++;
    if (!this.readyFired && this.frames >= 2) {
      this.readyFired = true;
      this.opts.onReady?.();
    }
    // drop resolution if the machine can't hold the frame rate
    if (this.frames > 90) {
      this.slowAcc += dt; this.slowN++;
      if (this.slowN >= 80) {
        const avg = this.slowAcc / this.slowN;
        this.slowAcc = 0; this.slowN = 0;
        if (avg > 1 / 38 && this.pr > 0.7) { this.pr = Math.max(0.7, this.pr - 0.2); this.resize(); }
      }
    }
  };

  dispose() {
    this.disposed = true;
    this.stop();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    this.ground.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
