import * as THREE from 'three';

function label(text, w, h, bg, fg, font = 800, px = 96) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 36); g.fill(); }
  g.fillStyle = fg; g.font = `${font} ${px}px "Bricolage Grotesque", Arial Black, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = text.split('\n');
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  if (widest > c.width * 0.9) { px *= (c.width * 0.9) / widest; g.font = `${font} ${px}px "Bricolage Grotesque", Arial Black, sans-serif`; }
  lines.forEach((l, i) => g.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * px * 1.05));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide }));
}
function fadeable(group) {
  const mats = [];
  group.traverse((o) => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.transparent = true; mats.push([m, m.opacity ?? 1]); }); } });
  group.userData.set = (w) => { group.visible = w > 0.01; mats.forEach(([m, b]) => (m.opacity = b * w)); };
  group.userData.set(0);
  return group;
}
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .8, metalness: .05, ...o });

export function buildWorld(scene) {
  const W = {};
  /* ---- showroom disc ---- */
  const show = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.7, .12, 80), mat(0xf0ebe0, { roughness: .35 })); disc.position.y = -.06; show.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.65, .035, 8, 120), new THREE.MeshBasicMaterial({ color: 0xFF6A13 })); ring.rotation.x = Math.PI / 2; ring.position.y = .01; show.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.2, .012, 8, 120), new THREE.MeshBasicMaterial({ color: 0x56C2EE })); ring2.rotation.x = Math.PI / 2; ring2.position.y = .01; show.add(ring2);
  scene.add(fadeable(show)); W.show = show;

  /* ---- road (scrolling) ---- */
  const road = new THREE.Group();
  const rc = document.createElement('canvas'); rc.width = 256; rc.height = 512;
  const rg = rc.getContext('2d'); rg.fillStyle = '#2b3140'; rg.fillRect(0, 0, 256, 512);
  rg.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 900; i++) rg.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  rg.fillStyle = '#f4efe2'; rg.fillRect(122, 40, 12, 200); rg.fillRect(122, 296, 12, 200);
  rg.fillStyle = '#f4efe2'; rg.fillRect(10, 0, 6, 512); rg.fillRect(240, 0, 6, 512);
  const rt = new THREE.CanvasTexture(rc); rt.wrapS = rt.wrapT = THREE.RepeatWrapping; rt.repeat.set(1, 14); rt.colorSpace = THREE.SRGBColorSpace; rt.anisotropy = 8;
  const rm = new THREE.Mesh(new THREE.PlaneGeometry(9, 70), new THREE.MeshStandardMaterial({ map: rt, roughness: .85 }));
  rm.rotation.x = -Math.PI / 2; rm.position.set(0, -.005, -4); road.add(rm);
  const verge = new THREE.Mesh(new THREE.PlaneGeometry(80, 70), mat(0x7fa06c, { roughness: 1 })); verge.rotation.x = -Math.PI / 2; verge.position.set(0, -.03, -4); road.add(verge);
  // roadside posts
  const post = new THREE.CylinderGeometry(.05, .05, 1.1, 6), pm = mat(0xf4efe2);
  const posts = new THREE.Group();
  for (let i = -8; i < 8; i++) [-5.2, 5.2].forEach((x) => { const p = new THREE.Mesh(post, pm); p.position.set(x, .55, i * 4); posts.add(p); });
  road.add(posts);
  scene.add(fadeable(road)); W.road = road; W.roadTex = rt; W.posts = posts;
  // dim the grass and posts after dark so text laid over them stays readable
  W.nightDim = (n) => { rm.material.color.setScalar(1 - .65 * n); verge.material.color.setHex(0x7fa06c).multiplyScalar(1 - .88 * n); pm.color.setHex(0xf4efe2).multiplyScalar(1 - .8 * n); };

  /* ---- drive stops (scrolling with progress) ---- */
  const stops = new THREE.Group();
  const mk = (zpos, fn) => { const g = new THREE.Group(); g.position.z = zpos; fn(g); stops.add(g); return g; };
  W.phoneStop = mk(-6, (g) => { const m = label('☎ RINGING…', 1.8, .66, '#E8484F', '#fff', 800, 78); m.position.set(3.6, 1.5, 0); g.add(m); const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.5, 6), mat(0x3c4658)); pole.position.set(3.6, .75, 0); g.add(pole); });
  W.gateStop = mk(-16, (g) => { const m = label('60 SEC', 2.0, .62, '#FF6A13', '#fff', 800, 120); m.position.set(0, 2.2, 0); g.add(m); [-4.4, 4.4].forEach((x) => { const p = new THREE.Mesh(new THREE.BoxGeometry(.16, 2.6, .16), mat(0x3c4658)); p.position.set(x, 1.3, 0); g.add(p); }); const bar = new THREE.Mesh(new THREE.BoxGeometry(9, .1, .1), mat(0x3c4658)); bar.position.y = 2.6; g.add(bar); });
  const tl = mk(-26, (g) => { const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3.2, 8), mat(0x2d3444)); pole.position.set(4, 1.6, 0); g.add(pole); const box = new THREE.Mesh(new THREE.BoxGeometry(.6, 1.7, .5), mat(0x161b27)); box.position.set(4, 3.3, 0); g.add(box); });
  W.tlamps = [0xE8484F, 0xFFB020, 0x2DBE7E].map((c, i) => { const l = new THREE.Mesh(new THREE.CircleGeometry(.2, 20), new THREE.MeshBasicMaterial({ color: c })); l.position.set(4, 3.8 - i * .5, .26); tl.add(l); return l; });
  W.bayStop = mk(-36, (g) => { const b = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 7), new THREE.MeshBasicMaterial({ color: 0xf4efe2, transparent: true, opacity: .16 })); b.rotation.x = -Math.PI / 2; b.position.set(0, .01, 0); g.add(b); const m = label('SAT 10:00 · BOOKED', 4.2, 1, '#2DBE7E', '#fff', 800, 64); m.position.set(0, 2.6, -3); g.add(m); });
  road.add(stops); W.stops = stops;

  /* ---- calc lots + ghosts ---- */
  const lots = new THREE.Group();
  const lot = (x, col, txt) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(5, 7), new THREE.MeshStandardMaterial({ color: col, roughness: .9 })); p.rotation.x = -Math.PI / 2; p.position.set(x, .004, -3); lots.add(p); const t = label(txt, 3, .8, null, '#0E1A2B', 800, 76); t.rotation.x = -Math.PI / 2; t.position.set(x, .02, -6); lots.add(t); };
  lot(-7.4, 0xcfe8d4, 'YOUR SCHOOL'); lot(7.4, 0xf2cfc9, 'COMPETITOR');
  const pc = document.createElement('canvas'); pc.width = pc.height = 128;
  const pg = pc.getContext('2d');
  [[64, 68, 46], [42, 72, 32], [86, 72, 32], [52, 48, 30], [80, 50, 28], [64, 84, 30]].forEach(([x, y, r]) => { const gr = pg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(.55, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); pg.fillStyle = gr; pg.fillRect(0, 0, 128, 128); });
  const puffTex = new THREE.CanvasTexture(pc); puffTex.colorSpace = THREE.SRGBColorSpace;
  W.ghosts = [];
  for (let i = 0; i < 18; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: i % 3 ? 0xee6f6c : 0xd9bdbd, transparent: true, depthWrite: false })); s.userData.ph = i / 18; lots.add(s); W.ghosts.push(s); }
  scene.add(fadeable(lots)); W.lots = lots;

  /* ---- garage turntable ---- */
  const gar = new THREE.Group();
  const tt = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.7, .18, 64), mat(0x1c2433, { roughness: .3, metalness: .4 })); tt.position.y = -.09; gar.add(tt);
  const tr = new THREE.Mesh(new THREE.TorusGeometry(3.6, .04, 8, 100), new THREE.MeshBasicMaterial({ color: 0xFFB867 })); tr.rotation.x = Math.PI / 2; gar.add(tr);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(3.6, 9, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1cf, transparent: true, opacity: .07, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); cone.position.y = 4.5; cone.rotation.x = Math.PI; gar.add(cone);
  scene.add(fadeable(gar)); W.gar = gar;

  /* ---- park bays + lamp ---- */
  const park = new THREE.Group();
  const asp = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), mat(0x232a3a, { roughness: .9 })); asp.rotation.x = -Math.PI / 2; asp.position.y = -.004; park.add(asp);
  for (let i = -2; i <= 2; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(.1, 5.4), new THREE.MeshBasicMaterial({ color: 0xf4efe2 })); l.rotation.x = -Math.PI / 2; l.position.set(i * 3.1, .005, 0); park.add(l); }
  const lp = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 5, 8), mat(0x3c4658)); lp.position.set(-4.6, 2.5, -2.8); park.add(lp);
  const lh = new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffe3a8 })); lh.position.set(-4.6, 5, -2.8); park.add(lh);
  const pl = new THREE.PointLight(0xffd9a0, 0, 16, 1.6); pl.position.set(-4.6, 4.8, -2.8); scene.add(pl); W.lampLight = pl;
  scene.add(fadeable(park)); W.park = park;
  W.lamp = (a) => [lp, lh].forEach((m) => { m.material.opacity = a; m.visible = a > 0.01; });

  /* ---- key fob prop ---- */
  const fob = new THREE.Group();
  const fb = new THREE.Mesh(new THREE.BoxGeometry(.7, 1.1, .16), mat(0x0E1A2B, { roughness: .35 })); fob.add(fb);
  const fbtn = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .05, 20), new THREE.MeshBasicMaterial({ color: 0xFF6A13 })); fbtn.rotation.x = Math.PI / 2; fbtn.position.set(0, .1, .1); fob.add(fbtn);
  const fring = new THREE.Mesh(new THREE.TorusGeometry(.17, .03, 8, 20), mat(0xcccccc, { metalness: .8, roughness: .2 })); fring.position.y = .7; fob.add(fring);
  fob.position.set(-1.5, 2.45, 1.8); fob.visible = false; scene.add(fob); W.fob = fob;

  /* ---- tail trails (footer) ---- */
  const trail = new THREE.Group();
  [-.82, .82].forEach((x) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(.12, 14), new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: .0, blending: THREE.AdditiveBlending, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, .35, -9.3); trail.add(m); });
  scene.add(trail); W.trail = trail;
  W.set = (name, w) => W[name].userData.set(w);
  return W;
}
