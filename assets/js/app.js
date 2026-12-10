import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import Lenis from '../vendor/lenis.mjs';
import { loadCar } from './car.js?v=3';
import { buildWorld } from './world.js?v=2';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouch = matchMedia('(pointer:coarse)').matches;

function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
await loadScript('assets/vendor/gsap.min.js').catch(() => {});
const gsap = window.gsap;

/* ============ loader gauge ============ */
const gTicks = $('#g-ticks');
for (let i = 0; i <= 10; i++) { const a = (-180 + i * 18) * Math.PI / 180, r1 = 112, r2 = i % 5 ? 120 : 126; const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); l.setAttribute('x1', 160 + Math.cos(a) * r1); l.setAttribute('y1', 170 + Math.sin(a) * r1); l.setAttribute('x2', 160 + Math.cos(a) * r2); l.setAttribute('y2', 170 + Math.sin(a) * r2); gTicks.appendChild(l); }
let gShown = 0, gTarget = 0;
function gauge(p) { gShown = p; $('#g-fill').style.strokeDashoffset = 100 - p * 100; $('#g-needle').style.transform = `rotate(${-120 + p * 240}deg)`; $('#g-pct').textContent = Math.round(p * 100); }
gauge(0);
const gTick = setInterval(() => { gauge(gShown + (gTarget - gShown) * 0.12); }, 16);

/* ============ renderer ============ */
const canvas = $('#gl');
// if the browser blocks 3D, carry on without the car so the page still opens and works
let renderer, has3d = true;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
catch (e) {
  has3d = false; console.warn('3D unavailable:', e.message); document.body.classList.add('no-3d');
  const noop = () => {}; renderer = { setClearColor: noop, setPixelRatio: noop, setSize: noop, compile: noop, render: noop };
}
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const maxDpr = isTouch ? 1.5 : 2;
renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr));
const scene = new THREE.Scene();
if (has3d) scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8f9a, 0.8); scene.add(hemi);
const sunL = new THREE.DirectionalLight(0xffffff, 2.2); sunL.position.set(-5, 8, 6); scene.add(sunL);
const rimL = new THREE.DirectionalLight(0x9fd8ff, 0.8); rimL.position.set(6, 3, -6); scene.add(rimL);

const world = buildWorld(scene);
let car = null;
try {
  if (has3d) car = await loadCar('assets/drivo.glb', (p) => { gTarget = Math.max(gTarget, p * 0.92); });
} catch (e) { console.error('car load failed', e); }
if (car) scene.add(car.rig);
// build all shaders while the loader is still up, so sections do not stutter the first time they appear
{ const hidden = []; scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } }); renderer.compile(scene, camera); hidden.forEach((o) => (o.visible = false)); }
gTarget = 1;
await new Promise((r) => setTimeout(r, 650));
const pickBox = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.7, 4.7), new THREE.MeshBasicMaterial({ visible: false }));
pickBox.position.y = 0.85; if (car) car.rig.add(pickBox);

/* ============ layout ============ */
let vw = innerWidth, vh = innerHeight;
const ORDER = ['hero', 'calc', 'trust', 'how', 'get', 'demo', 'pricing', 'free', 'fit', 'faq', 'audit', 'foot'];
const secs = ORDER.map((id) => ({ id, el: document.getElementById(id) }));
function layout() {
  vw = innerWidth; vh = innerHeight;
  const ringK = vw > 980 && vw < 1200 ? 0.62 : 0.63; world.show.scale.set(ringK, 1, ringK); // keeps the platform ring off the hero paragraph
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh;
  secs.forEach((s) => { const r = s.el.getBoundingClientRect(); s.top = r.top + scrollY; s.h = r.height; s.theme = s.el.dataset.theme; });
}
layout();
// section positions move when the window resizes, so the time-of-day anchors must be rebuilt too
function relayout() { layout(); ANCH = anchors(); }
new ResizeObserver(() => relayout()).observe(document.body);
addEventListener('resize', relayout);

/* ============ smooth scroll ============ */
let lenis = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 0.95 });
}
let lastY = scrollY, vel = 0;
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href'); if (!id || id[0] !== '#') return; e.preventDefault();
  const t = document.querySelector(id); if (!t) { return; }
  if (a.dataset.tier) { $('#f-need').value = a.dataset.tier; }
  const y = t.getBoundingClientRect().top + scrollY - (t.classList.contains('pin') ? 0 : 0);
  lenis ? lenis.scrollTo(y, { duration: 1.6 }) : scrollTo({ top: y });
}));

/* ============ time of day ============ */
const KEYS = [
  [0, '#BFE0F3', '#F4EEE2'], [58, '#CFE2EC', '#F1E3CC'], [133, '#F6A56E', '#FDE1B8'],
  [178, '#E97C6B', '#F7B982'], [208, '#2A2F5C', '#6B4E7D'], [268, '#060A14', '#141D38']
].map(([t, a, b]) => [t, new THREE.Color(a), new THREE.Color(b)]);
const STAGE_T = { hero: 0, calc: 8, trust: 13, how: [13, 58], get: 88, demo: 133, pricing: 178, free: 208, fit: 223, faq: 238, audit: 263, foot: 268 };
function anchors() {
  const a = [];
  secs.forEach((s) => {
    const t = STAGE_T[s.id];
    if (Array.isArray(t)) { a.push([s.top, t[0]], [s.top + s.h - vh, t[1]]); }
    else a.push([s.top + (s.id === 'hero' ? 0 : s.h / 2), t]);
  });
  return a.sort((x, y) => x[0] - y[0]);
}
let ANCH = anchors();
function timeAt(u) {
  if (u <= ANCH[0][0]) return ANCH[0][1];
  for (let i = 1; i < ANCH.length; i++) if (u <= ANCH[i][0]) { const [y0, t0] = ANCH[i - 1], [y1, t1] = ANCH[i]; return lerp(t0, t1, (u - y0) / Math.max(1, y1 - y0)); }
  return ANCH[ANCH.length - 1][1];
}
const cA = new THREE.Color(), cB = new THREE.Color();
function skyAt(T) {
  let i = 0; while (i < KEYS.length - 2 && T > KEYS[i + 1][0]) i++;
  const k0 = KEYS[i], k1 = KEYS[i + 1], f = clamp((T - k0[0]) / (k1[0] - k0[0]));
  cA.copy(k0[1]).lerp(k1[1], f); cB.copy(k0[2]).lerp(k1[2], f);
}
const skyEl = $('#sky'), sunEl = $('#sun'), moonEl = $('#moon'), starsEl = $('#stars');
const clockT = $('#clock-t'), clockL = $('#clock-l');
function fmtClock(T) { const m = Math.round(16 * 60 + 32 + T); const h24 = Math.floor(m / 60) % 24, mm = m % 60; const h12 = ((h24 + 11) % 12) + 1; return `${h12}:${String(mm).padStart(2, '0')} ${h24 >= 12 ? 'PM' : 'AM'}`; }
function phaseName(T) { return T < 60 ? 'Afternoon' : T < 125 ? 'Late afternoon' : T < 170 ? 'Golden hour' : T < 205 ? 'Sunset' : T < 240 ? 'Dusk' : 'Night'; }

/* ============ poses ============ */
const KEYS_NUM = ['ry', 'sx', 'sy', 'd', 'h', 'ly', 'fov', 'sc', 'drive', 'road', 'fobw', 'rz'];
const WK = ['show', 'road', 'lots', 'gar', 'park'];
const base = { ry: 0.7, sx: 0, sy: 0, d: 8, h: 1.6, ly: 0.5, fov: 34, sc: 1, drive: 0, road: 0, fobw: 0, rz: 0, wt: {} };
const P = (o) => ({ ...base, ...o, wt: { ...(o.wt || {}) } });
const FRAC = [[0, .02], [.14, .18], [.3, .18], [.42, .38], [.55, .38], [.66, .62], [.8, .62], [.88, .86], [1, .9]];
function frac(p) { for (let i = 1; i < FRAC.length; i++) if (p <= FRAC[i][0]) { const [a, b] = FRAC[i - 1], [c, d] = FRAC[i]; const t = (p - a) / (c - a); return lerp(b, d, t * t * (3 - 2 * t)); } return FRAC[FRAC.length - 1][1]; }
const POSE = {
  // short desktop screens: sit the car a little lower so the status chips don't cover its roof sign
  hero: () => P({ ry: 0.75, sx: 0.24, sy: vw > 980 ? 0.09 : -0.1, d: 11.5, h: 2.0, wt: { show: 1 } }),
  calc: (p) => P({ ry: 1.25, sx: -0.22, sy: lerp(0.42, vw > 980 ? 0.41 : 0.28, sm(0.0, 0.7, p)), d: 12, h: 13.5, ly: 0, fov: 36, sc: 1, wt: { lots: 1, road: 0.8 } }),
  trust: () => P({ ry: 2.4, sx: 0, sy: 0.55, d: 9, h: 3, fov: 36, wt: { road: 0.8 } }),
  how: (p) => { const f = frac(p); return P({ ry: Math.PI + 0.55 - 0.3 * p, sx: 0.22, sy: 0.3, d: 13, h: 3.2, ly: 0.6, fov: 36, road: f, wt: { road: 1 } }); },
  get: (p) => { const k = [0.45, 1.55, 3.5]; const i = clamp(p * 3, 0, 2.999), a = Math.floor(i), t = sm(0.55, 0.95, i - a); const ry = lerp(k[a], k[Math.min(2, a + 1)], a < 2 ? t : 0) + p * 0.6; return P({ ry, sx: 0.24, sy: vw > 980 ? 0.02 : 0.25, d: lerp(11.5, 9.8, Math.sin(p * Math.PI)), h: 2.1, fov: 34, wt: { gar: 1 } }); },
  demo: (p) => P({ ry: 0.5 + p * 0.5, sx: 0.035, sy: 0.34, d: 13, h: 3.6, ly: 0.2, fov: 34, sc: 0.78, wt: { park: 0.3 } }),
  pricing: (p) => P({ ry: lerp(0.7, 2.0, p), sx: 0.25, sy: vw > 980 ? -0.06 - sm(0.12, 0.45, p) * 0.9 : -0.9, d: 10, h: 2.0, wt: { park: 0.25 } }),
  free: () => P({ ry: -0.7, sx: -0.25, sy: vw > 980 ? 0.08 : -0.18, d: 10.5, h: 1.7, fobw: vw > 980 ? 1 : 0, wt: { park: 1 } }),
  fit: () => P({ ry: 0.4, sx: 0, sy: 0.55, d: 9, h: 2.5, wt: { park: 1 } }),
  faq: () => P({ ry: 0.3, sx: -0.26, sy: 0.35, d: 12, h: 2.2, wt: { park: 1 } }),
  audit: () => P({ ry: 3.0, sx: 0.28, sy: -0.1, d: 12, h: 2.0, wt: { park: 1 } }),
  // sy drops the departing car below the footer link columns so it doesn't sit behind their text
  foot: (p) => P({ ry: Math.PI, sx: 0, sy: vw > 980 ? 0.38 : 0.22, d: 10, h: 2.6, drive: sm(0.15, 1, p), road: sm(0.15, 1, p) * 0.0, wt: { road: 1 } })
};
function localP(s, scrollY_, u) { return s.h > vh * 1.2 ? clamp((scrollY_ - s.top) / (s.h - vh)) : clamp((u - s.top) / s.h); }
function blend(a, b, t) { const o = { wt: {} }; KEYS_NUM.forEach((k) => (o[k] = lerp(a[k], b[k], t))); WK.forEach((k) => (o.wt[k] = lerp(a.wt[k] || 0, b.wt[k] || 0, t))); return o; }
function evalPose(y) {
  const u = y + vh * 0.5;
  let i = secs.findIndex((s) => u < s.top + s.h); if (i < 0) i = secs.length - 1;
  const S = secs[i], p = localP(S, y, u);
  let cur = POSE[S.id](p);
  // blend with neighbours around boundaries
  const nb = (j, bound) => {
    const A = secs[j], B = secs[j + 1]; if (!B) return null;
    const Wd = Math.min(0.45 * vh, 0.5 * A.h, 0.5 * B.h);
    const t = sm(bound - Wd, bound + Wd, u);
    if (t <= 0 || t >= 1) return null;
    const pa = POSE[A.id](localP(A, y, u)), pb = POSE[B.id](localP(B, y, u));
    return blend(pa, pb, t);
  };
  const bNext = nb(i, S.top + S.h), bPrev = i > 0 ? nb(i - 1, secs[i].top) : null;
  return bNext || bPrev || cur;
}

/* ============ state & sounds ============ */
const st = { ry: 0, sx: 0.23, sy: 0, d: 8, h: 1.6, ly: 0.5, fov: 34, sc: 1, drive: 0, road: 0, fobw: 0, rz: 0, wt: { show: 0, road: 0, lots: 0, gar: 0, park: 0 } };
let dragRy = 0, dragging = false, dragVel = 0, lastDragT = 0, flash = 0, hazardT = 0, hop = 0, soundOn = false;
let audio = null;
function initAudio() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  const ctx = new AC(); const master = ctx.createGain(); master.gain.value = 0.0; master.connect(ctx.destination);
  const eng = ctx.createOscillator(); eng.type = 'sawtooth'; eng.frequency.value = 48;
  const eng2 = ctx.createOscillator(); eng2.type = 'square'; eng2.frequency.value = 24;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
  const eg = ctx.createGain(); eg.gain.value = 0.18; eng.connect(lp); eng2.connect(lp); lp.connect(eg); eg.connect(master); eng.start(); eng2.start();
  audio = { ctx, master, eng, eng2, eg, lp };
}
function setSound(on) {
  soundOn = on; const b = $('#sound'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Sound on. Click to turn off' : 'Sound off. Click to turn on');
  if (on && !audio) initAudio(); if (audio) { audio.ctx.resume(); audio.master.gain.setTargetAtTime(on ? 0.5 : 0, audio.ctx.currentTime, 0.1); }
}
$('#sound').addEventListener('click', () => setSound(!soundOn));
function tone(f, dur, type = 'square', vol = 0.18, delay = 0) {
  if (!soundOn || !audio) return; const { ctx, master } = audio; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
  const t0 = ctx.currentTime + delay; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.02); g.gain.setValueAtTime(vol, t0 + dur - 0.05); g.gain.linearRampToValueAtTime(0, t0 + dur); o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}
const horn = () => { tone(420, 0.28, 'square', .12); tone(530, 0.28, 'square', .1); tone(420, 0.3, 'square', .12, .38); tone(530, 0.3, 'square', .1, .38); };
const tick = () => tone(1800, 0.03, 'square', .06);
function honk() {
  flash = 1; hazardT = 1.4; hop = 1; horn();
  const b = $('#beep'); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
}

/* ============ pointer: drag / hover / click on the car ============ */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let ptr = { x: -1, y: -1, down: false, sx: 0, sy: 0, moved: 0, onCar: false, inCanvas: false };
function hitCar(x, y) {
  if (!car) return false; ndc.set((x / vw) * 2 - 1, -(y / vh) * 2 + 1); ray.setFromCamera(ndc, camera);
  return ray.intersectObject(pickBox, false).length > 0;
}
const cur = $('#cursor');
addEventListener('pointermove', (e) => {
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.inCanvas = e.target === canvas;
  cur.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
  if (ptr.down) { const dx = e.clientX - ptr.sx; ptr.moved += Math.abs(dx); dragRy += dx * 0.012; dragVel = dx * 0.012; ptr.sx = e.clientX; lastDragT = performance.now(); }
  ptr.onCar = ptr.inCanvas && hitCar(e.clientX, e.clientY);
  const link = e.target.closest && e.target.closest('a,button,summary,input,select');
  cur.classList.toggle('car', ptr.onCar && !link); cur.classList.toggle('link', !!link && !ptr.onCar);
  canvas.style.cursor = ptr.onCar ? 'grab' : '';
});
addEventListener('pointerdown', (e) => { if (e.target !== canvas) return; ptr.down = true; ptr.sx = e.clientX; ptr.moved = 0; ptr.onCar = hitCar(e.clientX, e.clientY); dragging = ptr.onCar; if (!ptr.onCar) ptr.down = false; });
addEventListener('pointerup', () => { if (ptr.down && ptr.moved < 6 && ptr.onCar) honk(); ptr.down = false; dragging = false; lastDragT = performance.now(); });

/* ============ UI: nav, rail, strip, magnetic ============ */
$('#strip-x').addEventListener('click', () => $('#topstrip').classList.add('hide'));
const rail = $('#rail'); const RAIL = [['hero', 'Start'], ['calc', 'Loss report'], ['how', 'How it works'], ['get', 'What you get'], ['demo', 'Conversation'], ['pricing', 'Pricing'], ['free', 'Free build'], ['fit', 'Fit'], ['faq', 'FAQ'], ['audit', 'Audit'], ['foot', 'Home']];
RAIL.forEach(([id, l]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id; b.dataset.l = l; b.setAttribute('aria-label', l); b.addEventListener('click', () => { const t = document.getElementById(id); const y = t.getBoundingClientRect().top + scrollY; lenis ? lenis.scrollTo(y, { duration: 1.6 }) : scrollTo({ top: y }); }); rail.appendChild(b); });
if (!isTouch) $$('.mag').forEach((b) => {
  b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); const x = (e.clientX - r.left - r.width / 2) * 0.25, y = (e.clientY - r.top - r.height / 2) * 0.35; b.style.transform = `translate(${x}px,${y}px)`; });
  b.addEventListener('pointerleave', () => (b.style.transform = ''));
});

/* paint swatches */
$$('.paint button').forEach((b) => b.addEventListener('click', () => { $$('.paint button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); car && car.setPaint(+b.dataset.paint); tick(); }));

/* ============ reveals ============ */
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { const el = e.target; const sib = [...el.parentElement.children].filter((c) => c.classList.contains('rv')); el.style.transitionDelay = Math.max(0, sib.indexOf(el)) * 0.08 + 's'; el.classList.add('in'); if (el.id === 'receipt') $('.stamp').classList.add('in'); io.unobserve(el); } }), { threshold: 0.12 });
$$('.rv').forEach((el) => io.observe(el));
const stampIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { $('.stamp').classList.add('in'); stampIO.disconnect(); } }), { threshold: 0.6 });
stampIO.observe($('#receipt'));

/* ============ calculator ============ */
const WEEKS = 52 / 12, fmt = (n) => '£' + Math.round(n).toLocaleString('en-GB');
const sc = $('#s-calls'), sa = $('#s-avg'), sx = $('#s-close'), sl = $('#s-lost');
const shown = { m: 0, a: 0, s: 0, b1: 0, b2: 0 };
let calcTween = null;
function calc(animate = true) {
  const calls = +sc.value, avg = +sa.value, close = +sx.value / 100, lost = +sl.value / 100;
  [sc, sa, sx, sl].forEach((r) => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%'));
  $('#v-calls').textContent = calls + ' replies'; $('#v-avg').textContent = fmt(avg); $('#v-close').textContent = sx.value + '%'; $('#v-lost').textContent = sl.value + '%';
  $('#r-w1').style.width = sl.value + '%'; $('#r-w2').style.width = 100 - sl.value + '%';
  $('#r-calls').textContent = calls; $('#r-avg').textContent = fmt(avg); $('#r-close').textContent = sx.value + '%';
  const total = calls * WEEKS * close * avg, monthly = total * lost, students = Math.round(calls * WEEKS * close * lost);
  const to = { m: monthly, a: monthly * 12, s: students, b1: monthly, b2: total - monthly };
  const paint = () => { $('#r-monthly').textContent = fmt(shown.m); $('#r-annual').textContent = fmt(shown.a); $('#r-students').textContent = Math.round(shown.s); $('#r-extra').textContent = Math.round(shown.s); $('#r-b1').textContent = fmt(shown.b1); $('#r-b2').textContent = fmt(shown.b2); };
  if (gsap && animate) { calcTween && calcTween.kill(); calcTween = gsap.to(shown, { ...to, duration: 0.6, ease: 'power3.out', onUpdate: paint }); } else { Object.assign(shown, to); paint(); }
  ghostCount = Math.min(18, Math.round(calls * 0.5));
  const wk = Math.max(1, Math.round(calls * close * lost));
  $('#ghost-cap').textContent = `${wk} ${wk === 1 ? 'learner a week drives' : 'learners a week drive'} to your competitor ↗`;
}
let ghostCount = 8;
[sc, sa, sx, sl].forEach((r) => r.addEventListener('input', () => { calc(); tick(); }));
calc(false);

/* ============ FAQ ============ */
$$('#faq-list details').forEach((d) => d.addEventListener('toggle', () => { if (d.open) $$('#faq-list details').forEach((o) => o !== d && (o.open = false)); }));

/* ============ pricing dial ============ */
let mode = 1;
function setMode(m) {
  mode = m; $$('.modes button').forEach((b) => { const on = +b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  $$('.plan').forEach((p) => p.classList.toggle('active', +p.dataset.mode === m));
  $('#dial-needle').style.transform = `rotate(${(m - 1) * 55}deg)`; $('#dial-arc').style.strokeDashoffset = 100 - ((m + 1) / 3) * 100;
  if (audio && soundOn) audio.eng.frequency.setTargetAtTime(48 + m * 14, audio.ctx.currentTime, 0.15);
  tick();
}
$$('.modes button').forEach((b) => b.addEventListener('click', () => setMode(+b.dataset.mode)));
$$('.plan').forEach((p) => p.addEventListener('pointerenter', () => +p.dataset.mode !== mode && setMode(+p.dataset.mode)));
setMode(1);

/* ============ form ============ */
const form = $('#form'), FORM_URL = 'https://formsubmit.co/ajax/contact@vorqen.pro';
form.addEventListener('submit', async (e) => {
  e.preventDefault(); let ok = true;
  $$('.field', form).forEach((f) => { const i = $('input', f); if (!i || !i.required) return; const bad = !i.value.trim() || (i.type === 'email' && !/^\S+@\S+\.\S+$/.test(i.value)); f.classList.toggle('bad', bad); if (bad) ok = false; });
  if (!ok) return;
  const btn = $('#f-send'), err = $('#senderr'), need = $('#f-need');
  btn.disabled = true; err.hidden = true; const label = btn.innerHTML; btn.textContent = 'Sending…';
  try {
    // FormSubmit forwards the enquiry by email; the address must click its activation email once
    const res = await fetch(FORM_URL, { method: 'POST', signal: AbortSignal.timeout(90000), headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({
      _subject: 'New Drivo audit request: ' + $('#f-biz').value.trim(), _template: 'table', _honey: $('#f-honey').value,
      'Business name': $('#f-biz').value.trim(), email: $('#f-email').value.trim(), Phone: $('#f-phone').value.trim(),
      'Needs': need.value ? need.options[need.selectedIndex].text : 'Not chosen', 'Website or Google link': $('#f-site').value.trim()
    }) });
    const data = await res.json();
    if (!res.ok || String(data.success) !== 'true') throw new Error(data.message || res.status);
  } catch (x) { console.warn('form not sent:', x.message); err.hidden = false; btn.disabled = false; btn.innerHTML = label; return; }
  $('#formwrap').hidden = true; $('#success').hidden = false;
  const t = $('#toast'); t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 4200);
  honk(); confetti();
});
function confetti() {
  if (!gsap) return; const cols = ['#FF6A13', '#56C2EE', '#2DBE7E', '#FFB867', '#fff'];
  for (let i = 0; i < 70; i++) { const d = document.createElement('i'); d.style.cssText = `position:fixed;z-index:95;left:50%;top:60%;width:${6 + Math.random() * 6}px;height:${10 + Math.random() * 8}px;background:${cols[i % 5]};pointer-events:none;border-radius:2px`; document.body.appendChild(d); gsap.to(d, { x: (Math.random() - 0.5) * 900, y: -200 - Math.random() * 400, rotation: Math.random() * 720, duration: 0.9, ease: 'power2.out' }); gsap.to(d, { y: '+=700', opacity: 0, duration: 1.4, delay: 0.9, ease: 'power1.in', onComplete: () => d.remove() }); }
}

/* ============ pinned sections: how / get / demo ============ */
const how = $('#how'), get = $('#get'), demo = $('#demo');
const steps = $$('.step'), feats = $$('.feat');
let howIdx = -1, getIdx = -1, demoN = -1;
const msgs = $$('#phone .msg');
function pinP(el) { const top = secOf(el).top, h = secOf(el).h; return clamp((scrollY - top) / (h - vh)); }
function secOf(el) { return secs.find((s) => s.el === el); }
const hsWrap = $('#hotspots');
const HS = [[0.35, 0.15, 0.9], [1.12, -0.25, 1.24], [0, -0.05, -2.2]].map((pt, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'hs'; b.textContent = i + 1; b.setAttribute('aria-label', 'Feature ' + (i + 1));
  b.addEventListener('click', () => { const s = secOf(get); const y = s.top + (s.h - vh) * ((i + 0.5) / 3); lenis ? lenis.scrollTo(y, { duration: 1.3 }) : scrollTo({ top: y }); });
  hsWrap.appendChild(b); return { b, pt: new THREE.Vector3(pt[0], pt[1] + (car ? car.lift : 0), pt[2]) };
});
const tmpV = new THREE.Vector3();

/* ============ main loop ============ */
let clock = new THREE.Clock(), tt = 0, theme = 'day', lastTick = 0, curSec = '';
const smoothScroll = { y: scrollY };
let lastRoad = 0, postZ = 0, skyCss = '', sunCss = '';
const scrimEl = $('#scrim');
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta()); tt += dt;
  lenis && lenis.raf(now);
  const y = scrollY; vel += (Math.abs(y - lastY) / Math.max(dt, 0.001) - vel) * 0.12; lastY = y;
  const u = y + vh * 0.5;
  // theme + chapter
  const S = secs.find((s) => u < s.top + s.h) || secs[secs.length - 1];
  if (S.theme !== theme) { theme = S.theme; document.documentElement.dataset.theme = theme; }
  if (S.id !== curSec) { curSec = S.id; $$('#rail button').forEach((b) => b.classList.toggle('on', b.dataset.id === (S.id === 'trust' ? 'calc' : S.id))); }
  // sky
  const T = timeAt(u); skyAt(T);
  const sky = `linear-gradient(#${cA.getHexString()},#${cB.getHexString()})`;
  if (sky !== skyCss) { skyCss = sky; skyEl.style.background = sky; scrimEl.style.setProperty('--sky-top', '#' + cA.getHexString()); }
  scrimEl.style.opacity = clamp(y / 80);
  const night = sm(185, 235, T), dayness = 1 - night;
  sunEl.style.transform = `translate(${-T * 0.22}vw, ${T * 0.2}vh)`; sunEl.style.opacity = clamp(1 - sm(185, 215, T)) * (T > 100 ? 1 : 0.85);
  const sun = `hue-rotate(${(-sm(80, 180, T) * 25).toFixed(0)}deg) saturate(${(1 + sm(80, 170, T)).toFixed(2)})`;
  if (sun !== sunCss) { sunCss = sun; sunEl.style.filter = sun; }
  moonEl.style.opacity = sm(200, 235, T); starsEl.style.opacity = sm(205, 255, T);
  clockT.textContent = fmtClock(T); clockL.textContent = phaseName(T);
  // lighting
  const warm = sm(90, 175, T) * (1 - night);
  sunL.color.setRGB(1, 1 - warm * 0.32, 1 - warm * 0.62); sunL.intensity = lerp(2.2, 0.15, night) + warm * 0.4;
  hemi.intensity = lerp(0.85, 0.28, night); hemi.color.setRGB(lerp(1, 0.45, night), lerp(1, 0.55, night), lerp(1, 0.85, night));
  rimL.intensity = lerp(0.6, 1.6, night); rimL.color.setHex(night > 0.5 ? 0x7aa8ff : 0x9fd8ff);
  renderer.toneMappingExposure = lerp(1.0, 0.95, night);
  if (car) car.setEnv(lerp(1.15, 0.45, night));
  // pose
  const tgt = evalPose(y);
  const k = 1 - Math.exp(-dt * (reduced ? 40 : 6));
  KEYS_NUM.forEach((n) => (st[n] = lerp(st[n], tgt[n], k)));
  WK.forEach((n) => (st.wt[n] = lerp(st.wt[n], tgt.wt[n] || 0, k)));
  WK.forEach((n) => world.set(n, st.wt[n]));
  world.road.userData.set(Math.max(st.wt.road, 0));
  world.nightDim(night);
  // drag
  if (!ptr.down && performance.now() - lastDragT > 1200) dragRy *= Math.exp(-dt * 1.2); else if (!ptr.down) { dragRy += dragVel * 0.9; dragVel *= 0.92; }
  hop = Math.max(0, hop - dt * 2.2); flash = Math.max(0, flash - dt * 1.6); hazardT = Math.max(0, hazardT - dt);
  // road scroll + stops
  const roadSpeed = Math.min(14, vel * 0.01);
  const dRoad = st.road - lastRoad; lastRoad = st.road;
  if (S.id === 'how') { world.stops.position.z = st.road * 40; world.roadTex.offset.y -= dRoad * 8; postZ += dRoad * 40; }
  else if (S.id === 'foot' || curSec === 'trust') { world.roadTex.offset.y += dt * 0.6; postZ += dt * 8; world.stops.position.z = 400; }
  else { world.roadTex.offset.y += dt * 0.15; world.stops.position.z = 400; }
  world.posts.position.z = ((postZ % 4) + 4) % 4;
  world.stops.children.forEach((c) => (c.visible = c.position.z + world.stops.position.z < 3.5));
  // traffic light
  const how_p = S.id === 'how' ? pinP(how) : 0;
  const lampCol = how_p < 0.58 ? 0 : how_p < 0.66 ? 1 : 2; world.tlamps.forEach((l, i) => l.material.color.setScalar(i === lampCol ? 1 : 0.18).multiply(new THREE.Color([0xE8484F, 0xFFB020, 0x2DBE7E][i])));
  // lots + ghosts
  world.ghosts.forEach((g, i) => {
    g.visible = i < ghostCount; const ph = (tt * 0.09 + i / Math.max(1, ghostCount)) % 1; // evenly spaced however many are showing
    g.position.set(lerp(0.4, 7, ph), 0.35 + ph * 1.5 + Math.sin(tt * 1.3 + i) * 0.1, lerp(2.4, -3, ph) + Math.sin(ph * 5 + i) * 0.35);
    g.scale.setScalar(1.3 + ph * 2.2); g.material.rotation = i + tt * 0.25 * (i % 2 ? 1 : -1);
    g.material.opacity = st.wt.lots * sm(0, 0.18, ph) * (1 - sm(0.55, 1, ph)) * 0.9;
  });
  // fob
  world.fob.visible = st.fobw > 0.02; world.fob.scale.setScalar(st.fobw); world.fob.rotation.y = tt * 0.8; world.fob.position.y = 2.45 + Math.sin(tt * 1.6) * 0.12;
  const gw = st.wt.gar; world.gar.rotation.y = tt * 0.2;
  world.lampLight.intensity = night * 30 * st.wt.park; world.lamp(sm(0.05, 0.5, night) * st.wt.park);
  world.trail.children.forEach((m) => (m.material.opacity = sm(0.1, 1, st.drive) * night * 0.8));
  // car
  if (car) {
    const driveZ = -st.drive * 38;
    car.rig.position.set(0, hop > 0 ? Math.sin((1 - hop) * Math.PI) * 0.12 : 0, driveZ);
    car.rig.rotation.y = st.ry + dragRy; car.rig.scale.setScalar(st.sc);
    const L = Math.max(sm(178, 205, T), flash > 0 ? (Math.sin(tt * 30) > 0 ? 1 : 0.3) * flash : 0);
    car.setLights(L); car.setGlow(sm(200, 235, T) * (1 - sm(0.4, 0.9, st.drive))); car.setHazard(hazardT > 0 ? 1 : 0); car.setSign(1);
    const spd = S.id === 'how' ? Math.min(12, vel * 0.02) : S.id === 'foot' ? 3 + st.drive * 14 : Math.min(8, vel * 0.008);
    car.update(dt, spd, S.id === 'how' ? Math.sin(tt * 0.7) * 0.15 : 0, tt);
    if (audio && soundOn) { audio.eng.frequency.setTargetAtTime(46 + mode * 6 + spd * 7, audio.ctx.currentTime, 0.1); audio.eng2.frequency.setTargetAtTime(23 + mode * 3 + spd * 3.5, audio.ctx.currentTime, 0.1); audio.lp.frequency.setTargetAtTime(240 + spd * 60, audio.ctx.currentTime, 0.1); }
  }
  // camera
  const asp = vw / vh, pf = clamp(1.7 / asp, 1, 2.6);
  camera.fov = st.fov; camera.position.set(0, st.h, st.d * pf); camera.lookAt(0, st.ly, 0);
  camera.setViewOffset(vw, vh, -vw * st.sx * (asp < 1 ? 0 : 1), -vh * (asp < 1 ? (st.sy + 0.0) : st.sy), vw, vh);
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  renderer.render(scene, camera);

  // section-driven DOM
  if (S.id === 'how') {
    const p = pinP(how), i = p < 0.34 ? 0 : p < 0.54 ? 1 : p < 0.74 ? 2 : 3;
    if (i !== howIdx) { howIdx = i; steps.forEach((s, j) => s.classList.toggle('on', j === i)); $('#how-n').textContent = '0' + (i + 1); tick(); }
    $('#how-bar').style.width = p * 100 + '%';
  }
  const getP = S.id === 'get' ? pinP(get) : -1;
  if (getP >= 0) { const i = Math.min(2, Math.floor(getP * 3)); if (i !== getIdx) { getIdx = i; feats.forEach((f, j) => f.classList.toggle('on', j === i)); tick(); } }
  HS.forEach((h, i) => {
    const vis = getP > 0 && getP < 1 && car;
    h.b.classList.toggle('vis', !!vis); h.b.classList.toggle('on', getIdx === i);
    if (vis) { tmpV.copy(h.pt).applyMatrix4(car.rig.matrixWorld).project(camera); h.b.style.left = (tmpV.x * 0.5 + 0.5) * vw + 'px'; h.b.style.top = (-tmpV.y * 0.5 + 0.5) * vh + 'px'; h.b.style.pointerEvents = 'auto'; } else h.b.style.pointerEvents = 'none';
  });
  if (S.id === 'demo') {
    const p = pinP(demo), N = msgs.length, n = Math.floor(clamp(p * 1.08, 0, 1) * N);
    if (n !== demoN) { demoN = n; msgs.forEach((m, j) => { const shownM = j < n || (j === 0 && n >= 0); const isTyping = m.classList.contains('typing'); m.classList.toggle('show', j < n && (!isTyping || j === n - 1)); }); if (n > 0) tick(); }
  }
  // hotspot hint
  $('#mbar').style.transform = (S.id === 'audit' || S.id === 'foot') ? 'translateY(110%)' : '';
}
$('#mbar').style.transition = 'transform .4s';

/* ============ intro ============ */
function intro() {
  clearInterval(gTick); gauge(1);
  $('#loader').classList.add('done'); document.body.classList.remove('is-loading');
  setTimeout(() => $('#loader').remove(), 1200);
  if (gsap) {
    gsap.from('.h1 .ln > span', { yPercent: 115, duration: 1.1, stagger: 0.09, ease: 'power4.out', delay: 0.15, onComplete: () => $$('.h1 .ln').forEach((l) => (l.style.overflow = 'visible')) });
    gsap.from('.nav', { y: -30, opacity: 0, duration: 0.9, delay: 0.3, ease: 'power3.out' });
    gsap.to('#notif', { opacity: 1, duration: 0.6, delay: 1.2 }); gsap.from('#notif', { y: 16, duration: 0.8, delay: 1.2, ease: 'back.out(2)' });
    gsap.to('#note', { opacity: 1, duration: 0.8, delay: 2.0 });
    gsap.from('.paint,.duty,.hint', { opacity: 0, y: 10, duration: 0.8, delay: 1.5, stagger: 0.1 });
  } else { $('#notif').style.opacity = 1; $('#note').style.opacity = 1; }
  setTimeout(() => $('.circ').classList.add('draw'), 300);
  hazardT = 0;
}
window.__rb = { secs, st, car, lenis, camera, THREE, honk, setSound, layout, intro, get ready() { return true; } };
await new Promise((r) => setTimeout(r, 200));
layout(); ANCH = anchors();
requestAnimationFrame(frame);
intro();
setTimeout(() => { layout(); ANCH = anchors(); }, 1500);
if (document.fonts) document.fonts.ready.then(() => { layout(); ANCH = anchors(); });
