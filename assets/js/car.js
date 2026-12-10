import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const GROUND = -0.79; // lowest point of the tyres in model space
// Parts that rotate with the wheels (tyres, rims, discs, hubs). Everything else belongs to the body.
const SPIN = /^(Circle(02[123])?_Weels_Protectors_0|Circle00[13]_Darc_Metall_0|Circle004_(Darc_M|m)etall_0|Circle006_metall_0|Circle009_Darc_Metall_0|Circle020_metall_0)$/;
// Brake calipers steer with the front wheels but never spin.
const CALIPER = /^Circle00[78]_Orange_Pure_0$/;
const HIDE = /^(Text_metall_0|Text001_Darc_Metall_0|Plane008_Darc_Metall_0|Plane019_metall_0)$/;

function radial(stops, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => r.addColorStop(o, col));
  g.fillStyle = r; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowSprite(color, size, tex) {
  const m = new THREE.SpriteMaterial({ map: tex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
  const s = new THREE.Sprite(m); s.scale.setScalar(size); return s;
}

function paintShader(mat, uni) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uHue = uni.uHue; sh.uniforms.uSat = uni.uSat; sh.uniforms.uVal = uni.uVal;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uHue;uniform float uSat;uniform float uVal;
vec3 rbHue(vec3 c,float a){float cs=cos(a),sn=sin(a);
 float Y=dot(c,vec3(.299,.587,.114));float I=dot(c,vec3(.596,-.274,-.322));float Q=dot(c,vec3(.211,-.523,.312));
 float I2=I*cs-Q*sn;float Q2=I*sn+Q*cs;
 return vec3(Y+.956*I2+.621*Q2,Y-.272*I2-.647*Q2,Y-1.106*I2+1.703*Q2);}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ float rbM=smoothstep(.04,.28,diffuseColor.b-diffuseColor.r);
  vec3 rbC=rbHue(diffuseColor.rgb,uHue);
  float rbL=dot(rbC,vec3(.299,.587,.114));
  rbC=mix(vec3(rbL),rbC,uSat)*uVal;
  diffuseColor.rgb=mix(diffuseColor.rgb,max(rbC,0.),rbM);}`);
  };
  mat.needsUpdate = true;
}

// the stripe lettering is baked into the paint textures: cover it and letter it again
// box = stripe interior, (cx, cy) = middle of the lettering, all in 1024px texture space
function relabelStripe(map, [x, y, w, h], cx, cy, text) {
  const img = map.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const k = img.width / 1024; g.scale(k, k);
  const [r, gr, b] = g.getImageData((x + 6) * k, cy * k, 1, 1).data;
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = `rgb(${r},${gr},${b})`; g.fillRect(x, y, w, h);
  g.translate(cx, cy); g.rotate(-Math.PI / 2); g.scale(1, -1); // this part of the model is UV-mirrored
  g.fillStyle = '#f4e6dc'; g.font = '700 64px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 0, 0);
  map.image = c; map.needsUpdate = true;
}

function relabelPlate(map, text) {
  const img = map.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const k = img.width / 1024; g.scale(k, k);
  const [r, gr, b] = g.getImageData(270 * k, 445 * k, 1, 1).data;
  g.fillStyle = `rgb(${r},${gr},${b})`; g.fillRect(254, 440, 508, 150);
  g.fillStyle = '#17202e'; g.font = '800 112px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 508, 515);
  map.image = c; map.needsUpdate = true;
}

export async function loadCar(url, onProgress) {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await new Promise((res, rej) => loader.load(url, res, (e) => e.total && onProgress && onProgress(e.loaded / e.total), rej));
  const model = gltf.scene;
  const rig = new THREE.Group(); // origin at ground centre
  const body = new THREE.Group(); // bob / roll / pitch
  rig.add(body); body.add(model); model.position.y = -GROUND;
  rig.updateMatrixWorld(true);

  const uni = { uHue: { value: 0 }, uSat: { value: 1 }, uVal: { value: 1 } };
  const lights = { tail: [], paint: [] };
  const wheelMeshes = [], kill = [];
  const seenMat = new Set();

  model.traverse((o) => {
    if (!o.isMesh) return;
    if (HIDE.test(o.name)) { o.visible = false; return; }
    o.frustumCulled = false;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach((m) => {
      if (seenMat.has(m)) return; seenMat.add(m);
      const n = m.name || '';
      if (n === 'Kuzov' && m.map) relabelStripe(m.map, [464, 387, 98, 637], 513, 705, 'SCHOOL  ·  SCHOOL  ·  SCHOOL');
      if (n === 'Number' && m.map) relabelPlate(m.map, 'DRIVO');
      if (n === 'Bagaznik' && m.map) relabelStripe(m.map, [458, 8, 104, 412], 510, 214, 'SCHOOL');
      if (/kuzov/i.test(n) && !/hamam/i.test(n)) { paintShader(m, uni); lights.paint.push(m); }
      if (/hamam/i.test(n) && m.map) { m.map.wrapT = THREE.RepeatWrapping; m.map.repeat.y = -1; m.map.offset.y = 1; m.map.needsUpdate = true; }
      if (/emission/i.test(n)) { m.emissiveIntensity = 1; lights.tail.push(m); }
      if (m.envMapIntensity !== undefined) m.envMapIntensity = 1;
    });
    if (SPIN.test(o.name) || CALIPER.test(o.name)) wheelMeshes.push(o);
  });

  /* ---- wheel split (index partition, geometry shared) ---- */
  const inv = new THREE.Matrix4().copy(rig.matrixWorld).invert();
  const wheels = [0, 1, 2, 3].map(() => ({ bb: new THREE.Box3(), parts: [] })); // 0 FL(+x,+z) 1 FR 2 RL 3 RR
  const v = new THREE.Vector3(), cen = new THREE.Vector3();
  wheelMeshes.forEach((mesh) => {
    const g = mesh.geometry, pos = g.attributes.position;
    const idx = g.index ? g.index.array : null;
    const triN = (idx ? idx.length : pos.count) / 3;
    const m4 = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    const buckets = [[], [], [], []];
    for (let t = 0; t < triN; t++) {
      cen.set(0, 0, 0);
      const ids = [0, 1, 2].map((k) => (idx ? idx[t * 3 + k] : t * 3 + k));
      ids.forEach((i) => { v.fromBufferAttribute(pos, i).applyMatrix4(m4); cen.add(v); });
      cen.multiplyScalar(1 / 3);
      const w = (cen.x >= 0 ? 0 : 1) + (cen.z > -0.03 ? 0 : 2);
      buckets[w].push(ids[0], ids[1], ids[2]);
      if (!CALIPER.test(mesh.name)) ids.forEach((i) => { v.fromBufferAttribute(pos, i).applyMatrix4(m4); wheels[w].bb.expandByPoint(v); });
    }
    buckets.forEach((b, w) => { if (b.length) wheels[w].parts.push({ mesh, index: b, spins: !CALIPER.test(mesh.name) }); });
    kill.push(mesh);
  });

  const wheelRig = [];
  wheels.forEach((W, i) => {
    const c = new THREE.Vector3(); W.bb.getCenter(c);
    const steer = new THREE.Group(), spin = new THREE.Group();
    steer.position.copy(c); steer.add(spin); rig.add(steer);
    rig.updateMatrixWorld(true);
    W.parts.forEach(({ mesh, index, spins }) => {
      const geo = new THREE.BufferGeometry();
      for (const k in mesh.geometry.attributes) geo.setAttribute(k, mesh.geometry.attributes[k]);
      geo.setIndex(new THREE.BufferAttribute(index.length > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
      const nm = new THREE.Mesh(geo, mesh.material);
      nm.frustumCulled = false;
      mesh.parent.add(nm); nm.position.copy(mesh.position); nm.quaternion.copy(mesh.quaternion); nm.scale.copy(mesh.scale);
      nm.updateMatrixWorld(true);
      (spins ? spin : steer).attach(nm);
    });
    wheelRig.push({ steer, spin, front: i < 2, r: Math.max(0.5, (W.bb.max.y - W.bb.min.y) / 2) });
  });
  kill.forEach((m) => m.parent.remove(m));
  rig.updateMatrixWorld(true);

  /* ---- bounds ---- */
  const bb = new THREE.Box3().setFromObject(model);
  const roofY = bb.max.y + GROUND; // relative to ground=0? model is shifted so ground at y=0 in rig space
  const top = bb.max.y; // rig-space top (ground at 0 => body y shift handled below)

  /* ---- extras (in rig space where y=0 is ground) ---- */
  const glowTex = radial([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]);
  const extras = new THREE.Group(); body.add(extras);
  // everything below is in "model space" with ground at y=GROUND => converted to rig space by Y()
  const Y = (y) => y - GROUND; // model-space y -> rig-space y
  const fx = { head: [], hazard: [], spots: [] };
  [-1, 1].forEach((s) => {
    const sp = glowSprite(0xfff1cf, 1.1, glowTex); sp.position.set(s * 0.86, Y(0.42), 2.18); extras.add(sp); fx.head.push(sp);
    const hz = glowSprite(0xffa21a, 0.5, glowTex); hz.position.set(s * 0.98, Y(0.3), 2.2); extras.add(hz); fx.hazard.push(hz);
    const light = new THREE.SpotLight(0xfff1d6, 0, 14, 0.45, 0.7, 1.4);
    light.position.set(s * 0.86, Y(0.42), 2.1); light.target.position.set(s * 0.7, Y(-0.9), 9); extras.add(light, light.target); fx.spots.push(light);
  });
  const tailSp = [-1, 1].map((s) => { const t = glowSprite(0xff2a2a, 0.9, glowTex); t.position.set(s * 0.82, Y(0.32), -2.3); extras.add(t); return t; });

  // roof sign
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 160;
  const sg = sc.getContext('2d');
  sg.fillStyle = '#FF6A13'; sg.fillRect(0, 0, 512, 160);
  sg.fillStyle = '#fff'; sg.font = '800 86px "Bricolage Grotesque", Arial Black, sans-serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('SCHOOL', 256, 86);
  sg.fillStyle = '#0E1A2B'; sg.fillRect(0, 0, 512, 14); sg.fillRect(0, 146, 512, 14);
  const signTex = new THREE.CanvasTexture(sc); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 4;
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: .15, roughness: .5 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.26, 0.2), [new THREE.MeshStandardMaterial({ color: 0xFF6A13 }), new THREE.MeshStandardMaterial({ color: 0xFF6A13 }), new THREE.MeshStandardMaterial({ color: 0xFF6A13 }), new THREE.MeshStandardMaterial({ color: 0xFF6A13 }), signMat, signMat]);
  sign.position.set(0, top + 0.14, 0.15); extras.add(sign);
  const signGlow = glowSprite(0xff8a3a, 1.9, glowTex); signGlow.position.copy(sign.position); extras.add(signGlow);

  // underglow + shadow blob
  const ug = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.4), new THREE.MeshBasicMaterial({ map: radial([[0, 'rgba(86,194,238,.95)'], [.55, 'rgba(86,194,238,.28)'], [1, 'rgba(86,194,238,0)']]), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
  ug.rotation.x = -Math.PI / 2; ug.position.y = 0.02; rig.add(ug);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.2), new THREE.MeshBasicMaterial({ map: radial([[0, 'rgba(0,0,0,.62)'], [.55, 'rgba(0,0,0,.28)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; rig.add(sh);

  const state = { lights: 0, hazard: 0, sign: 0, glow: 0, wheelAng: 0, steer: 0 };
  const PAINTS = [
    { hue: 0, sat: 1, val: 1 }, { hue: -3.0, sat: 1.1, val: 1.05 }, { hue: -0.85, sat: 1, val: .95 },
    { hue: 2.4, sat: 1, val: 1.05 }, { hue: 0, sat: .06, val: .42 }
  ];
  const api = {
    rig, body, wheels: wheelRig, uni, roofTop: top, lift: -GROUND, state,
    setPaint(i) { const p = PAINTS[i] || PAINTS[0]; api._paint = p; },
    setLights(a) { state.lights = a; },
    setHazard(a) { state.hazard = a; },
    setSign(a) { state.sign = a; },
    setGlow(a) { state.glow = a; },
    setEnv(e) { lights.paint.forEach((m) => (m.envMapIntensity = e)); },
    update(dt, speed, steer, t) {
      // paint tween
      const p = api._paint || PAINTS[0];
      uni.uHue.value += (p.hue - uni.uHue.value) * Math.min(1, dt * 6);
      uni.uSat.value += (p.sat - uni.uSat.value) * Math.min(1, dt * 6);
      uni.uVal.value += (p.val - uni.uVal.value) * Math.min(1, dt * 6);
      state.steer += (steer - state.steer) * Math.min(1, dt * 6);
      state.wheelAng += speed * dt / 0.8;
      wheelRig.forEach((w) => { w.spin.rotation.x = state.wheelAng; w.steer.rotation.y = w.front ? state.steer * 0.5 : 0; });
      const L = state.lights;
      fx.head.forEach((s) => (s.material.opacity = L * 0.95));
      fx.spots.forEach((s) => (s.intensity = L * 55));
      lights.tail.forEach((m) => (m.emissiveIntensity = 1 + L * 3));
      tailSp.forEach((s) => (s.material.opacity = 0.25 + L * 0.6));
      const hz = state.hazard * (Math.sin(t * 9) > 0 ? 1 : 0.08);
      fx.hazard.forEach((s) => (s.material.opacity = hz));
      signMat.emissiveIntensity = 0.15 + L * 0.9 + state.sign * 0.3; signGlow.material.opacity = L * 0.5 + state.sign * 0.2;
      ug.material.opacity = state.glow * (0.5 + 0.1 * Math.sin(t * 2));
      body.position.y = Math.sin(t * 1.4) * 0.004 + (speed > 0.5 ? Math.sin(t * 22) * 0.003 : 0);
    }
  };
  api.setPaint(0);
  return api;
}
