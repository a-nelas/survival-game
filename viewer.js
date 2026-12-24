import * as T from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.module.js';
import { Ink, inked } from './ink.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), canvas = $('gl'), panel = $('panel'), note = $('load');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// head = middle of the skull in the standing pose, in metres; hs = how much larger than a real head
const WHO = {
  rogue: { name: 'Rogue', mask: 'fox', head: [0, 1.726, .0698], hs: 1.12, skills: [['Smoke bomb', 'A thick cloud that hides everyone inside it.'], ['Soft steps', 'Footsteps carry half as far, but are never silent.']] },
  mage: { name: 'Mage', mask: 'moon', head: [0, 1.8043, .0628], hs: 1.12, skills: [['Freeze', 'A bolt of ice that stops whoever it hits, friend or enemy.'], ['Parchment map', 'Every so often it shows opponents who are near.']] },
  berserk: { name: 'Berserk', mask: 'devil', head: [0, 1.8656, .0789], hs: 1.1872, skills: [['Destroy wall', 'Smashes through weak walls and leaves a hole behind.'], ['Momentum', 'Gets faster while running without sharp turns.']] },
};
const MASK = {
  fox: ['Fox', 'Red brush marks and a white muzzle.'], raven: ['Raven', 'A plague doctor’s beak with brass rings.'], moon: ['Moon', 'A sleeping face in a golden crescent.'],
  porcelain: ['Porcelain', 'Broken once and mended with gold.'], skull: ['Skull', 'Old bone with deep black sockets.'], devil: ['Devil', 'Red, horned and grinning.'],
  iron: ['Iron', 'A knight’s faceplate with a brass cross.'], scarecrow: ['Scarecrow', 'Sackcloth, a button eye, a stitched mouth.'], jester: ['Jester', 'A smile that is far too wide.'],
};
const LIGHT = {
  warm: { lamp: 0xffa347, power: 13, moon: .5, sky: .5, flame: 0xffb04a, own: 3 },
  red: { lamp: 0xff1a08, power: 30, moon: .5, sky: .45, flame: 0xff1a08, own: 8 },
  moon: { lamp: 0xffa347, power: 0, moon: 3.8, sky: 1.7, flame: 0x241c14, own: 0 },
};
let who = 'rogue', worn = 'fox', chosen = false, mode = 'warm', pose = 'Stand', near = false;

let ren, ink;
try { ren = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); ink = new Ink(ren); }
catch { ren = null; note.textContent = 'This browser could not start 3D graphics, so here is a picture instead.'; }

const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 60);
const sky = new T.HemisphereLight(0x5a78e0, 0x3a2050, .5), moon = new T.DirectionalLight(0x8fb0ff, .5), rim = new T.SpotLight(0x7aa4ff, 60, 9, .34, .6, 2), moonAt = new T.Vector3(3.1, 7.6, -24);
moon.position.set(-2, 6, 3.5); rim.position.set(.9, 3.5, -3); rim.target.position.set(0, 1.2, 0); // from behind, on the figure only
const lamp = new T.PointLight(0xffa04c, 9, 16, 1.8); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.002; lamp.shadow.normalBias = .025; lamp.shadow.camera.near = .12; lamp.shadow.radius = 2;
const own = new T.PointLight(0xffa04c, 3, 5, 2), torches = [[-1.62, 2.18, .55], [1.64, 2.23, -4]].map(p => { const l = new T.PointLight(0xff9238, 4.5, 8, 2); l.position.set(...p); return l; });
scene.add(sky, moon, rim, rim.target, lamp, own, ...torches);

// everything is drawn through the ink, so every material gets a number: up to .25 for the street, above it for people
let count = 0; const flames = [];
const paint = (o, person) => {
  const m = o.material, hot = m.emissive.r + m.emissive.g + m.emissive.b > 0; if (m.userData.n) return;
  m.userData.n = ++count; if (hot && m.name === 'flame') m.color.set(0); m.metalness = 0; if (m.map) { m.map.generateMipmaps = false; m.map.minFilter = m.map.magFilter = T.LinearFilter; } m.roughness = .85; m.side = person ? T.FrontSide : T.DoubleSide; if (m.name === 'flame') flames.push(m); inked(m, (person ? 90 + count * 7 % 160 : 8 + count * 3 % 50) / 255, hot);
};

// the lantern in your hand: an iron cage around a flame
const lantern = new T.Group(), flame = new T.MeshStandardMaterial({ color: 0, emissive: 0xffb060, emissiveIntensity: 2.6 }), iron = new T.MeshStandardMaterial({ color: 0x7a4c22 });
{
  const box = (w, h, d, x, y, z, m) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); paint(b); lantern.add(b); };
  flame.name = 'flame'; box(.05, .085, .05, 0, 0, 0, flame); box(.09, .014, .09, 0, -.052, 0, iron); box(.09, .014, .09, 0, .052, 0, iron); box(.05, .016, .05, 0, .066, 0, iron);
  for (const x of [-.038, .038]) for (const z of [-.038, .038]) box(.008, .1, .008, x, 0, z, iron);
  const ring = new T.Mesh(new T.TorusGeometry(.028, .004, 6, 18), iron); ring.position.y = .1; lantern.add(ring);
}
scene.add(lantern);

const turn = new T.Group(); scene.add(turn);
let yaw = -.35, yawTo = -.35, tilt = .05, model = null, mixer = null, acts = {}, asked = 0, maskAsked = 0;
const eyes = () => WHO[who].head[1];
// where the lantern hangs until you move it: beside the figure, but never over the text
const rest = () => {
  const z = near ? .55 : 1.05, x = near ? .3 : .72, d = span(), metre = H / (2 * Math.tan(cam.fov * Math.PI / 360) * (d - z));
  const free = wide ? W - panel.getBoundingClientRect().right : W, room = free / 2 / metre - (near ? .05 : .08);
  return [-Math.min(x, W ? room : x), near ? eyes() + .06 : 1.3, z];
};
const aim = new T.Vector3(-.72, 1.3, 1.05), hand = aim.clone(), cache = {};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const get = (f, more) => cache[f] ??= loader.loadAsync(`models/${f}.glb`).then(g => { more(g); return g; }).catch(e => { delete cache[f]; throw e; });
const fetchBody = k => get(k, g => {
  g.scene.updateMatrixWorld(true); const head = g.scene.getObjectByName('head'), c = WHO[k];
  g.slot = new T.Group(); g.slot.matrixAutoUpdate = false; g.slot.matrix.copy(head.matrixWorld).invert().multiply(new T.Matrix4().makeTranslation(...c.head)).multiply(new T.Matrix4().makeScale(c.hs, c.hs, c.hs)); head.add(g.slot);
  g.light = g.scene.getObjectByName('lantern');
  g.scene.traverse(o => { if (o.isMesh) { paint(o, true); o.frustumCulled = false; o.castShadow = o.material.name !== 'flame' && o.material.name !== 'lantern'; o.receiveShadow = true; } });
});
const fetchMask = k => get('masks/' + k, g => g.scene.traverse(o => { if (o.isMesh) { paint(o, true); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; } }));
const street = () => get('alley', g => { g.scene.position.z = 3.3; g.scene.traverse(o => { if (o.isMesh) { paint(o); o.receiveShadow = true; } }); scene.add(g.scene); });

let body = null;
async function show(k) {
  const n = ++asked; note.textContent = `Loading the ${WHO[k].name}`;
  try {
    const [g] = await Promise.all([fetchBody(k), fetchMask(worn), street()]); if (n !== asked) return;
    if (model) turn.remove(model);
    body = g; model = g.scene; turn.add(model); mixer = new T.AnimationMixer(model);
    acts = Object.fromEntries(g.animations.map(a => [a.name, mixer.clipAction(a)]));
    setPose(true); mood(); await wear(); note.textContent = ''; stage.classList.add('on'); wake();
  } catch (e) { if (n === asked) { note.textContent = `The ${WHO[k].name} could not be loaded. Check your connection and pick a character again.`; console.error(e); } }
}
async function wear() {
  const n = ++maskAsked, k = worn;
  try { const g = await fetchMask(k); if (n !== maskAsked || !body) return; body.slot.clear(); body.slot.add(g.scene); mood(); if (!on) draw(0); }
  catch (e) { if (n === maskAsked) note.textContent = `The ${MASK[k][0]} mask could not be loaded. Check your connection and pick it again.`; console.error(e); }
}
function setPose(now) {
  for (const k in acts) { const a = acts[k], on = k === pose; a.enabled = true; a.play(); if (now) a.setEffectiveWeight(on ? 1 : 0); else on ? a.reset().setEffectiveWeight(1).fadeIn(.35).play() : a.fadeOut(.35); }
  if (calm && mixer) { for (const k in acts) acts[k].stopFading().setEffectiveWeight(k === pose ? 1 : 0); mixer.setTime(0); }
}

function texts() {
  const c = WHO[who]; $('skills').innerHTML = c.skills.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('');
  $('get').href = `models/${who}.glb`; $('get').textContent = `the ${c.name}`; $('getm').href = `models/masks/${worn}.glb`; $('getm').textContent = `the ${MASK[worn][0]} mask`;
  $('mname').textContent = MASK[worn][0]; $('mtext').textContent = MASK[worn][1];
  for (const b of $('mask').children) b.setAttribute('aria-pressed', b.dataset.m === worn);
  canvas.setAttribute('aria-label', `The ${c.name} in 3D, wearing the ${MASK[worn][0]} mask`);
}
function mood() {
  const l = LIGHT[mode]; lamp.color.set(l.lamp); own.color.set(l.lamp); lamp.visible = lantern.visible = l.power > 0; own.visible = l.own > 0;
  moon.intensity = l.moon; sky.intensity = l.sky; for (const m of flames) { m.emissive.set(l.flame); m.emissiveIntensity = l.power ? 2.6 : 1; }
}

let W = 0, H = 0, wide = true, dist = 5, look = .98;
function size() {
  W = stage.clientWidth; H = stage.clientHeight; wide = innerWidth > 1040; if (!W || !H) return;
  const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (W * H))); ren.setPixelRatio(dpr); ren.setSize(W, H, false); ink.size(canvas.width, canvas.height, dpr); cam.aspect = W / H;
  // keep the figure in the space beside the text
  const left = wide ? panel.getBoundingClientRect().right : 0; cam.setViewOffset(W, H, -left / 2, 0, W, H); cam.updateProjectionMatrix(); if (!on && model) draw(0);
}
const span = () => { const free = wide ? W - panel.getBoundingClientRect().right : W, t = Math.tan(cam.fov * Math.PI / 360) * 2; return near ? Math.max(.95 / t, .8 / (t * free / H)) : Math.min(5.6, Math.max(2.5 / t, 1.5 / (t * free / H))); };

let last = 0, on = false, seen = true, clock = 0; const spot = new T.Vector3(), warmC = new T.Color(1, .55, .16), redC = new T.Color(1, .10, .06);
function draw(dt) {
  clock += dt; if (!calm) mixer?.update(dt);
  const e = calm ? 1 : 1 - Math.exp(-dt * 7), tl = near ? eyes() + .02 : 1.04;
  yaw += (yawTo - yaw) * e; dist += (span() - dist) * e; look += (tl - look) * e; hand.lerp(aim, calm ? 1 : 1 - Math.exp(-dt * 9));
  turn.rotation.y = yaw; cam.position.set(0, look + Math.sin(tilt) * dist, Math.cos(tilt) * dist); cam.lookAt(0, look, 0); scene.updateMatrixWorld(); cam.updateMatrixWorld();
  lantern.position.copy(hand); lantern.scale.setScalar(near ? .6 : 1.25); lamp.position.copy(hand); lamp.position.z += .02; lantern.rotation.z = calm ? 0 : (hand.x - aim.x) * .5 + Math.sin(clock * 1.7) * .04;
  const f = calm ? 1 : 1 + .04 * Math.sin(clock * 11) + .03 * Math.sin(clock * 17.3 + 1), l = LIGHT[mode];
  lamp.intensity = l.power * f * (near ? .17 : 1); own.intensity = l.own * f;
  if (body) { body.light.getWorldPosition(spot); spot.y -= .2; own.position.copy(spot); own.position.z += .12; }
  const c = mode === 'red' ? redC : warmC, lit = l.power > 0;
  ink.render(scene, cam, [{ on: lit, p: lantern.position, r: near ? .1 : .19, c }, { on: lit && !!body, p: spot, r: .17, c }, { on: true, p: torches[0].position, r: .3, c: warmC }, { on: true, p: torches[1].position, r: .32, c: warmC }], moonAt, mode === 'red' ? .8 : 0);
}
function loop(t) { if (!on) return; const dt = Math.max(0, Math.min(.05, (t - last) / 1000 || .016)); /* a late first frame can carry an earlier time */ last = t; draw(dt); requestAnimationFrame(loop); }
function wake() { const go = seen && !document.hidden && !!model; if (go && !on) { on = true; last = performance.now(); requestAnimationFrame(loop); } else if (!go) on = false; }

const press = (box, b) => { for (const x of box.querySelectorAll('[data-v],[data-c]')) x.setAttribute('aria-pressed', x === b); };
const still = () => { $('still').src = `img/${who}.jpg`; };
$('mask').innerHTML = Object.entries(MASK).map(([k, [n]]) => `<button data-m="${k}" aria-pressed="false" aria-label="${n}" title="${n}"><img src="img/masks/${k}.jpg" width="96" height="96" alt=""></button>`).join('');
$('mask').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; worn = b.dataset.m; chosen = true; texts(); if (ren) wear(); };
// each character starts with a mask of their own, until you pick one
$('who').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; who = b.dataset.c; if (!chosen) worn = WHO[who].mask; press($('who'), b); texts(); still(); if (ren) show(who); };
texts();

if (ren) {
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFShadowMap; ren.toneMapping = T.NoToneMapping; ren.autoClear = false; mood();
  $('light').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; mode = b.dataset.v; press($('light'), b); mood(); };
  $('pose').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'near') { near = !near; b.setAttribute('aria-pressed', near); aim.set(...rest()); return; } pose = b.dataset.v; press($('pose'), b); setPose(); };
  let drag = null; const ray = new T.Raycaster(), pt = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 0, 1), 0);
  const carry = (x, y) => {
    const r = canvas.getBoundingClientRect(), z = rest()[2], px = wide ? Math.max(x, panel.getBoundingClientRect().right + 40) : x; // stay off the text
    pt.set((px - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2); ray.setFromCamera(pt, cam); plane.constant = -z;
    const q = new T.Vector3(); if (ray.ray.intersectPlane(plane, q)) aim.set(T.MathUtils.clamp(q.x, -1.5, 1.5), T.MathUtils.clamp(q.y, .25, 2.4), z);
  };
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, from: e.clientX }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointerup', e => { if (drag && e.pointerType !== 'mouse' && Math.abs(e.clientX - drag.from) < 8) carry(e.clientX, e.clientY); drag = null; }); canvas.addEventListener('pointercancel', () => drag = null);
  canvas.addEventListener('pointermove', e => { if (!drag) return; yawTo += (e.clientX - drag.x) * .009; if (e.pointerType === 'mouse') tilt = Math.max(-.05, Math.min(.5, tilt + (e.clientY - drag.y) * .004)); drag.x = e.clientX; drag.y = e.clientY; });
  $('hero').addEventListener('pointermove', e => { if (!drag && e.pointerType === 'mouse') carry(e.clientX, e.clientY); });
  new ResizeObserver(size).observe(stage); size(); dist = span(); aim.set(...rest());
  new IntersectionObserver(e => { seen = e[0].isIntersecting; wake(); }).observe(stage); document.addEventListener('visibilitychange', wake);
  show(who);
}
// for tests: stop the clock and draw single frames
window.__v = { draw, stop() { seen = false; on = false; }, aim, set(o) { if (o.tilt != null) tilt = o.tilt; if (o.yaw != null) yaw = yawTo = o.yaw; }, LIGHT, scene, cam, get ready() { return !!model && note.textContent === ''; }, get mixer() { return mixer; } };
