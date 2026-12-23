import * as T from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.module.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), canvas = $('gl'), panel = $('panel'), note = $('load');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// h = eye height in metres, used by the close view
const WHO = {
  rogue: { name: 'Rogue', h: 1.6, skills: [['Smoke bomb', 'A thick cloud that hides everyone inside it.'], ['Soft steps', 'Footsteps carry half as far, but are never silent.']] },
  mage: { name: 'Mage', h: 1.74, skills: [['Freeze', 'A bolt of ice that stops whoever it hits, friend or enemy.'], ['Parchment map', 'Every so often it shows opponents who are near.']] },
  berserk: { name: 'Berserk', h: 1.76, skills: [['Destroy wall', 'Smashes through weak walls and leaves a hole behind.'], ['Momentum', 'Gets faster while running without sharp turns.']] },
};
const LIGHT = {
  warm: { lamp: 0xffb068, power: 9, moon: 1.3, sky: .14, bg: 0x0b0908, exposure: 1.15 },
  red: { lamp: 0xff1d08, power: 14, moon: 1.3, sky: .12, bg: 0x0c0605, exposure: 1.15 },
  day: { lamp: 0xffa04c, power: 0, moon: 2.2, sky: 1.7, bg: 0x2c3032, exposure: 1.15 },
};
let who = 'rogue', mode = 'warm', pose = 'Stand', near = false;

let ren;
try { ren = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch { note.textContent = 'This browser could not start 3D graphics, so here is a picture instead.'; }

const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 40);
scene.fog = new T.Fog(0, 5, 13);
const sky = new T.HemisphereLight(0xb8c6d6, 0x4a3f36, .1), moon = new T.DirectionalLight(0x9db8e0, .5), key = new T.DirectionalLight(0xfff0dc, 0);
moon.position.set(-2.5, 4, -3.5); key.position.set(2.5, 4, 4);
const lamp = new T.PointLight(0xffa04c, 9, 14, 1.9); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.002; lamp.shadow.normalBias = .02; lamp.shadow.camera.near = .12; lamp.shadow.radius = 5;
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = .02; Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 2.4, bottom: -.4, near: 1, far: 10 });
const ground = new T.Mesh(new T.CircleGeometry(14, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x3d352e, roughness: .95 })); ground.receiveShadow = true;
scene.add(sky, moon, key, lamp, ground);

// the lantern in your hand: an iron cage around a flame
const lantern = new T.Group(), flame = new T.MeshBasicMaterial({ color: 0xffb060, fog: false, toneMapped: false }), iron = new T.MeshStandardMaterial({ color: 0x15110f, roughness: .6, metalness: .6 });
{
  const box = (w, h, d, x, y, z, m) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); lantern.add(b); };
  box(.05, .085, .05, 0, 0, 0, flame); box(.09, .014, .09, 0, -.052, 0, iron); box(.09, .014, .09, 0, .052, 0, iron); box(.05, .016, .05, 0, .066, 0, iron);
  for (const x of [-.038, .038]) for (const z of [-.038, .038]) box(.008, .1, .008, x, 0, z, iron);
  const ring = new T.Mesh(new T.TorusGeometry(.028, .004, 6, 18), iron); ring.position.y = .1; lantern.add(ring);
}
const halo = document.createElement('canvas'); halo.width = halo.height = 128;
{ const g = halo.getContext('2d'), a = g.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, 'rgba(255,255,255,.55)'); a.addColorStop(.25, 'rgba(255,255,255,.16)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 128, 128); }
const glow = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(halo), blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })); glow.scale.setScalar(.55); lantern.add(glow);
scene.add(lantern);

const turn = new T.Group(); scene.add(turn);
let yaw = -.35, yawTo = -.35, tilt = .06, model = null, mixer = null, acts = {}, asked = 0;
// where the lantern hangs until you move it: beside the figure, but never over the text
const rest = () => {
  const z = near ? .5 : 1.05, x = near ? .27 : .62, d = span(), metre = H / (2 * Math.tan(cam.fov * Math.PI / 360) * (d - z));
  const free = wide ? W - panel.getBoundingClientRect().right : W, room = free / 2 / metre - (near ? .05 : .08);
  return [-Math.min(x, W ? room : x), near ? WHO[who].h - .02 : 1.15, z];
};
const aim = new T.Vector3(-.62, 1.15, 1.05), hand = aim.clone(), cache = {};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const fetchModel = k => cache[k] ??= loader.loadAsync(`models/${k}.glb`, e => { if (k === who && !model?.userData[k]) note.textContent = e.total ? `Loading the ${WHO[k].name}, ${Math.min(99, Math.round(e.loaded / e.total * 100))}%` : `Loading the ${WHO[k].name}`; })
  .then(g => {
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
      const m = o.material; m.envMapIntensity = .3; if (m.emissiveMap) m.emissiveIntensity = 2.2;
      for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = 8;
    });
    g.scene.userData[k] = true; return g;
  }).catch(e => { delete cache[k]; throw e; });

async function show(k) {
  const n = ++asked; note.textContent = `Loading the ${WHO[k].name}`;
  try {
    const g = await fetchModel(k); if (n !== asked) return;
    if (model) turn.remove(model);
    model = g.scene; turn.add(model); mixer = new T.AnimationMixer(model);
    acts = Object.fromEntries(g.animations.map(a => [a.name, mixer.clipAction(a)]));
    setPose(true); note.textContent = ''; stage.classList.add('on'); wake();
  } catch (e) { if (n === asked) { note.textContent = `The ${WHO[k].name} could not be loaded. Check your connection and pick a character again.`; console.error(e); } }
}
function setPose(now) {
  for (const k in acts) { const a = acts[k], on = k === pose; a.enabled = true; a.play(); now ? a.setEffectiveWeight(on ? 1 : 0) : a.crossFadeTo ? (on ? a.reset().setEffectiveWeight(1).fadeIn(.35).play() : a.fadeOut(.35)) : 0; }
  if (calm && mixer) { for (const k in acts) acts[k].stopFading().setEffectiveWeight(k === pose ? 1 : 0); mixer.setTime(k0()); }
}
const k0 = () => pose === 'Run' ? .02 : 0;

function texts() {
  const c = WHO[who]; $('skills').innerHTML = c.skills.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('');
  $('get').href = `models/${who}.glb`; canvas.setAttribute('aria-label', `The ${c.name} in 3D`);
}
function mood() {
  const l = LIGHT[mode]; lamp.color.set(l.lamp); flame.color.set(mode === 'red' ? 0xff4a22 : 0xffc67a); glow.material.color.set(l.lamp); lamp.visible = lantern.visible = l.power > 0;
  moon.intensity = l.moon; sky.intensity = l.sky; key.intensity = mode === 'day' ? 3.4 : 0; key.castShadow = mode === 'day';
  scene.background = new T.Color(l.bg); scene.fog.color.set(l.bg); if (ren) ren.toneMappingExposure = l.exposure;
}

let W = 0, H = 0, wide = true, dist = 5, look = .98;
function size() {
  W = stage.clientWidth; H = stage.clientHeight; wide = innerWidth > 1040; if (!W || !H) return;
  ren.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); ren.setSize(W, H, false); cam.aspect = W / H;
  // keep the figure in the space beside the text
  const left = wide ? panel.getBoundingClientRect().right : 0; cam.setViewOffset(W, H, -left / 2, 0, W, H); cam.updateProjectionMatrix();
}
const span = () => { const free = wide ? W - panel.getBoundingClientRect().right : W, t = Math.tan(cam.fov * Math.PI / 360) * 2; return near ? .95 / t : Math.max(2.25 / t, 1.75 / (t * free / H)); };

let last = 0, on = false, seen = true, clock = 0;
function draw(dt) {
  clock += dt; if (!calm) mixer?.update(dt);
  const e = calm ? 1 : 1 - Math.exp(-dt * 7), tl = near ? WHO[who].h : .98;
  yaw += (yawTo - yaw) * e; dist += (span() - dist) * e; look += (tl - look) * e; hand.lerp(aim, calm ? 1 : 1 - Math.exp(-dt * 9));
  turn.rotation.y = yaw; cam.position.set(0, look + Math.sin(tilt) * dist, Math.cos(tilt) * dist); cam.lookAt(0, look, 0);
  lantern.position.copy(hand); lantern.scale.setScalar(near ? .6 : 1); lamp.position.copy(hand); lamp.position.z += .02; lantern.rotation.z = calm ? 0 : (hand.x - aim.x) * .5 + Math.sin(clock * 1.7) * .04;
  const f = calm ? 1 : 1 + .06 * Math.sin(clock * 11) + .05 * Math.sin(clock * 17.3 + 1) + .04 * Math.sin(clock * 29);
  lamp.intensity = LIGHT[mode].power * f * (near ? .26 : 1);
  ren.render(scene, cam);
}
function loop(t) { if (!on) return; const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; draw(dt); requestAnimationFrame(loop); }
function wake() { const go = seen && !document.hidden && !!model; if (go && !on) { on = true; last = performance.now(); requestAnimationFrame(loop); } else if (!go) on = false; }

const press = (box, b) => { for (const x of box.querySelectorAll('[data-v],[data-c]')) x.setAttribute('aria-pressed', x === b); };
$('who').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; who = b.dataset.c; press($('who'), b); texts(); $('still').src = `img/${who}.jpg`; if (ren) show(who); };
texts();

if (ren) {
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.toneMapping = T.ACESFilmicToneMapping;
  // soft surroundings, so metal has something to reflect
  const p = new T.PMREMGenerator(ren), s = new T.Scene(), sph = new T.Mesh(new T.SphereGeometry(5, 24, 12), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 v;void main(){vec3 n=normalize(v);float a=pow(max(dot(n,normalize(vec3(-.5,.6,-.6))),0.),6.);float b=pow(max(dot(n,normalize(vec3(.6,.2,.8))),0.),5.);gl_FragColor=vec4(vec3(.10,.12,.15)*(.5+.5*n.y)+vec3(.5,.65,.9)*a+vec3(.9,.6,.35)*b*.7,1.);}' }));
  s.add(sph); scene.environment = p.fromScene(s, .02).texture; scene.environmentIntensity = .35;
  mood();
  $('light').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; mode = b.dataset.v; press($('light'), b); mood(); };
  $('pose').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'near') { near = !near; b.setAttribute('aria-pressed', near); aim.set(...rest()); return; } pose = b.dataset.v; press($('pose'), b); setPose(); };
  let drag = null; const ray = new T.Raycaster(), pt = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 0, 1), 0);
  const carry = (x, y) => {
    const r = canvas.getBoundingClientRect(), z = rest()[2], px = wide ? Math.max(x, panel.getBoundingClientRect().right + 40) : x; // stay off the text
    pt.set((px - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2); ray.setFromCamera(pt, cam); plane.constant = -z;
    const q = new T.Vector3(); if (ray.ray.intersectPlane(plane, q)) aim.set(T.MathUtils.clamp(q.x, -1.5, 1.5), T.MathUtils.clamp(q.y, .25, 2.2), z);
  };
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, from: e.clientX }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointerup', e => { if (drag && e.pointerType !== 'mouse' && Math.abs(e.clientX - drag.from) < 8) carry(e.clientX, e.clientY); drag = null; }); canvas.addEventListener('pointercancel', () => drag = null);
  canvas.addEventListener('pointermove', e => { if (!drag) return; yawTo += (e.clientX - drag.x) * .009; if (e.pointerType === 'mouse') tilt = Math.max(-.05, Math.min(.7, tilt + (e.clientY - drag.y) * .004)); drag.x = e.clientX; drag.y = e.clientY; });
  $('hero').addEventListener('pointermove', e => { if (!drag && e.pointerType === 'mouse') carry(e.clientX, e.clientY); });
  new ResizeObserver(size).observe(stage); size(); dist = span(); aim.set(...rest());
  new IntersectionObserver(e => { seen = e[0].isIntersecting; wake(); }).observe(stage); document.addEventListener('visibilitychange', wake);
  show(who);
}
// for tests: stop the clock and draw single frames
window.__v = { draw, stop() { seen = false; on = false; }, aim, set(o) { if (o.tilt != null) tilt = o.tilt; if (o.yaw != null) yaw = yawTo = o.yaw; }, get ready() { return !!model; }, get mixer() { return mixer; } };
