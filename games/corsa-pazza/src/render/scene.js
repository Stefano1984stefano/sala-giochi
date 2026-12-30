import * as THREE from 'three';
import {
  COURSES, moverX, sweeperAngle, pusherX, hammerHead,
} from '../game/course.js';
import { COLORS } from '../net/protocol.js';

// Nella logica si corre verso +z; in scena z è invertita così la destra resta a destra.
const PALETTE = { start: '#4fd1a5', check: '#ffb454', alt: '#f778ba', finish: '#ffe066', ice: '#e3fbff', bridge: '#c58b57', turbo: '#ff9f1c', spring: '#ff4fa3' };
const mat = (color) => new THREE.MeshLambertMaterial({ color });
const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);

function slab(s, color, under = '#3b3470') {
  const g = new THREE.Group();
  const top = box(s.w, 0.3, s.d, mat(color));
  top.position.y = -0.15;
  const base = box(s.w - 0.3, 1.2, s.d - 0.3, mat(under));
  base.position.y = -0.9;
  g.add(top, base);
  return g;
}

// Un pezzo di pavimento piegato lungo la pista: u = di lato, s = lungo il percorso.
function strip(track, u, s, w, d, y, h, material) {
  const geo = new THREE.BoxGeometry(w, h, d, 1, 1, Math.max(1, Math.ceil(d / 1.5)));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const q = track.point(u + pos.getX(i), s - pos.getZ(i));
    pos.setXYZ(i, q.x, y + pos.getY(i), q.z);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

function label(text, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.font = 'bold 40px system-ui, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 8; x.strokeStyle = '#111';
  x.strokeText(text, 128, 32);
  x.fillStyle = color; x.fillText(text, 128, 32);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  sprite.scale.set(3, 0.75, 1);
  return sprite;
}

// Robottino originale: corpo squadrato, visore, antenna.
function robot(color) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  const skin = mat(color);
  const torso = box(0.9, 0.75, 0.65, skin); torso.position.y = 0.65;
  const head = box(0.75, 0.5, 0.6, skin); head.position.y = 1.32;
  const visor = box(0.6, 0.2, 0.05, mat('#14213d')); visor.position.set(0, 1.34, -0.31);
  const eyeL = box(0.1, 0.1, 0.02, mat('#ffffff')); eyeL.position.set(-0.14, 1.34, -0.34);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.14;
  const stem = box(0.06, 0.25, 0.06, mat('#dddddd')); stem.position.y = 1.68;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mat('#ffffff')); bulb.position.y = 1.84;
  const feet = [-0.25, 0.25].map((x) => {
    const f = box(0.3, 0.28, 0.42, mat('#2b2d42')); f.position.set(x, 0.14, 0); return f;
  });
  body.add(torso, head, visor, eyeL, eyeR, stem, bulb, ...feet);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 16),
    new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#8ff0ff', transparent: true, opacity: 0.35, depthWrite: false }));
  bubble.position.y = 0.95; bubble.visible = false;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.9, 8), new THREE.MeshBasicMaterial({ color: '#ff9f1c' }));
  flame.position.set(0, 0.65, 0.75); flame.rotation.x = Math.PI / 2; flame.visible = false;
  body.add(flame);
  g.add(body, shadow, bubble);
  g.userData = { bubble, flame, body, feet, shadow, walk: 0, last: null };
  return g;
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#7cc6fe');
  scene.fog = new THREE.Fog('#7cc6fe', 40, 110);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight('#ffffff', '#5b4b8a', 2.2));
  const sun = new THREE.DirectionalLight('#fff4d6', 1.2);
  sun.position.set(8, 20, 10);
  scene.add(sun);

  const dispose = (root) => root.traverse((o) => {
    o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose();
  });
  let course, track, index = -1, world, movers, sweepers, hammers, pushers, items, perLap = 0;

  // Mette un oggetto nel punto (u, s) della pista, girato come la strada.
  const place = (obj, u, y, s) => {
    const q = track.point(u, s);
    obj.position.set(q.x, y, q.z);
    obj.rotation.y = -q.h;
    return obj;
  };

  function load(i) {
    if (i === index) return;
    if (world) { scene.remove(world); dispose(world); }
    index = i; course = COURSES[i]; track = course.track;
    const { sky, floor, base, danger } = course.theme;
    scene.background = new THREE.Color(sky);
    scene.fog = new THREE.Fog(sky, 40, 110);
    world = new THREE.Group();
    scene.add(world);
    const add = (obj, u, y, s) => { world.add(place(obj, u, y, s)); return obj; };
    const first = (list) => list.filter((o) => !o.lap);
    // Nei percorsi ad anello si disegna un giro solo: gli altri sono identici.
    for (const p of course.platforms.filter((o) => !o.lap)) {
      world.add(strip(track, p.x, p.z, p.w, p.d, p.top - 0.15, 0.3, mat(PALETTE[p.color] ?? floor)));
      world.add(strip(track, p.x, p.z, p.w - 0.3, Math.max(0.5, p.d - 0.3), p.top - 0.9, 1.2, mat(base)));
      if (p.turbo || p.bounce) {
        // Frecce che indicano il turbo o il trampolino.
        for (let at = p.z - p.d / 2 + 1.5; at < p.z + p.d / 2 - 0.5; at += p.bounce ? 9 : 4) {
          const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.2, 3), mat('#ffffff'));
          arrow.rotation.x = -Math.PI / 2; arrow.scale.z = 0.15;
          const holder = new THREE.Group(); holder.add(arrow);
          add(holder, p.x, p.top + 0.12, at);
        }
      }
    }
    movers = first(course.movers).map((m) => add(slab(m, '#4cc9f0', base), m.x, m.top, m.z));
    sweepers = first(course.sweepers).map((s) => {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 1.2, 12), mat(base)), s.x, 0.6, s.z);
      const arm = new THREE.Group();
      arm.add(box(s.length * 2, 0.5, 0.55, mat(danger)));
      return add(arm, s.x, 0.45, s.z);
    });
    hammers = first(course.hammers).map((h) => {
      const frame = new THREE.Group();
      for (const side of [-7, 7]) { const post = box(0.6, h.pivotY + 6, 0.6, mat(base)); post.position.set(side, (h.pivotY - 6) / 2, 0); frame.add(post); }
      const beam = box(14.6, 0.5, 0.6, mat(base)); beam.position.y = h.pivotY; frame.add(beam);
      const pivot = new THREE.Group(); pivot.position.set(h.x, h.pivotY, 0);
      const rod = box(0.25, h.len, 0.25, mat('#dddddd')); rod.position.y = -h.len / 2;
      const head = new THREE.Mesh(new THREE.SphereGeometry(1.2, 18, 14), mat(danger)); head.position.y = -h.len;
      pivot.add(rod, head); frame.add(pivot);
      add(frame, 0, 0, h.z);
      return pivot;
    });
    pushers = first(course.pushers).map((p) => add(box(p.w, p.h, p.d, mat('#ff7b00')), 0, p.h / 2, p.z));
    items = first(course.items).map((it) => {
      const g = new THREE.Group();
      const mark = label('?', '#fff'); mark.material.depthTest = true; mark.position.y = 0.95;
      g.add(box(0.9, 0.9, 0.9, mat('#ffd23f')), mark);
      add(g, it.x, it.y + 0.9, it.z);
      return g;
    });
    perLap = items.length;
    const arch = (s, y, width, color, text) => {
      const g = new THREE.Group();
      for (const side of [-width / 2, width / 2]) { const post = box(0.4, 4, 0.4, mat(color)); post.position.set(side, 2, 0); g.add(post); }
      const top = box(width + 0.4, 0.5, 0.4, mat(color)); top.position.y = 4; g.add(top);
      if (text) { const sign = label(text, '#fff'); sign.position.y = 5; g.add(sign); }
      add(g, 0, y, s);
    };
    course.checkpoints.slice(1).filter((c) => c.z < (course.laps > 1 ? track.length - 6 : Infinity)).forEach((c) => arch(c.z, c.y, 11.4, '#06d6a0'));
    if (course.laps > 1) arch(4, 0, 11.4, '#ffd23f', `${course.laps} GIRI`);
    else arch(course.finishZ, course.finishY, 11.4, '#ffd23f', 'ARRIVO');
    // Nuvole tutto attorno, sempre lontane dalla strada.
    for (let k = 0; k < 44; k++) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(2 + (k % 3), 8, 6), mat('#ffffff'));
      c.scale.y = 0.5;
      const q = track.point((k % 2 ? 1 : -1) * (24 + ((k * 7) % 25)), (k * 8) % track.length);
      c.position.set(q.x, course.laps > 1 ? -12 - (k % 5) : -10 + ((k * 5) % 14), q.z);
      // Nelle curve un punto «di lato» può finire sopra un altro tratto: in quel caso la nuvola va in basso.
      for (let at = 0; at < track.length; at += 8) {
        const r = track.point(0, at);
        if (Math.hypot(r.x - q.x, r.z - q.z) < 16) { c.position.y = -14; break; }
      }
      world.add(c);
    }
  }

  const bananas = new Map();
  function banana(b) {
    const g = new THREE.Group();
    const peel = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.16, 8, 14, Math.PI), mat('#ffe135'));
    peel.rotation.x = -Math.PI / 2; peel.position.y = 0.2;
    g.add(peel);
    place(g, b.x, b.y, b.z);
    return g;
  }
  load(0);

  // Particelle: scia del turbo e polvere agli atterraggi.
  const puffs = [];
  const puffShape = new THREE.SphereGeometry(0.14, 6, 4);
  function puff(x, y, z, color, spread, life) {
    if (puffs.length > 140) return;
    const m = new THREE.Mesh(puffShape, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    const q = track.point(x + (Math.random() - 0.5) * 0.4, z);
    m.position.set(q.x, y, q.z);
    scene.add(m);
    puffs.push({ m, life, max: life, v: [(Math.random() - 0.5) * spread, Math.random() * spread * 0.4, (Math.random() - 0.5) * spread] });
  }
  function dropPuff(i) { const [p] = puffs.splice(i, 1); scene.remove(p.m); p.m.material.dispose(); }
  function movePuffs(dt) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.life -= dt;
      if (p.life <= 0) { dropPuff(i); continue; }
      p.m.position.x += p.v[0] * dt; p.m.position.y += p.v[1] * dt; p.m.position.z += p.v[2] * dt;
      p.m.material.opacity = p.life / p.max;
      p.m.scale.setScalar(1 + (1 - p.life / p.max));
    }
  }
  let clock = null;

  const bots = new Map();
  const removeBot = (id) => {
    const b = bots.get(id);
    if (!b) return;
    scene.remove(b);
    b.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    bots.delete(id);
  };

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 80 : 62;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  return {
    load,
    clear() {
      [...bots.keys()].forEach(removeBot);
      for (const g of bananas.values()) { scene.remove(g); dispose(g); }
      bananas.clear();
      while (puffs.length) dropPuff(0);
    },
    setBananas(list) {
      const ids = new Set(list.map((b) => b.id));
      for (const [id, g] of bananas) if (!ids.has(id)) { scene.remove(g); dispose(g); bananas.delete(id); }
      for (const b of list) if (!bananas.has(b.id)) { const g = banana(b); bananas.set(b.id, g); scene.add(g); }
    },
    squash(id) { const b = bots.get(id); if (b) b.userData.squash = 0.25; },
    stars(s) { for (let n = 0; n < 7; n++) puff(s.x, s.y + 1.4, s.z, n % 2 ? '#ffd23f' : '#ffffff', 4, 0.4); },
    keep(ids) { for (const id of bots.keys()) if (!ids.has(id)) removeBot(id); },
    setPlayer(id, s, { color, name, self, dt, hideTag, ghost }) {
      let b = bots.get(id);
      if (!b) {
        b = robot(COLORS[color] ?? COLORS[0]);
        const tag = label(self ? 'TU' : name, COLORS[color] ?? '#fff');
        tag.position.y = 2.6; tag.scale.multiplyScalar(0.75);
        b.add(tag);
        b.userData.tag = tag;
        if (ghost) {
          b.traverse((o) => { if (o.material && !o.isSprite) { o.material.transparent = true; o.material.opacity = 0.32; o.material.depthWrite = false; } });
        }
        bots.set(id, b);
        scene.add(b);
      }
      const u = b.userData;
      u.tag.visible = !hideTag;
      const fx = s.fx ?? 0;
      u.bubble.visible = (fx & 1) !== 0;
      u.flame.visible = (fx & 2) !== 0;
      u.body.rotation.z = fx & 4 ? 0.7 : 0;
      const moved = u.last ? Math.hypot(s.x - u.last.x, s.z - u.last.z) : 0;
      u.last = { x: s.x, z: s.z };
      u.walk += moved * 3.5;
      const q = track.point(s.x, s.z);
      b.position.set(q.x, s.y, q.z);
      // Il visore guarda verso -z in scena (cioè avanti).
      u.body.rotation.y = -s.yaw - q.h;
      u.feet.forEach((f, i) => { f.position.z = moved > 0.01 * dt * 60 ? Math.sin(u.walk + i * Math.PI) * 0.25 : 0; });
      u.shadow.visible = !ghost && s.y > -0.1 && s.y < 2.5;
      if (!ghost) {
        if (fx & 2) { puff(s.x, s.y + 0.55, s.z - 0.8, '#ffd23f', 1.2, 0.35); puff(s.x, s.y + 0.3, s.z - 1, '#ff5a5f', 1.5, 0.3); }
        // Atterraggio: stava cadendo e ora è fermo in altezza.
        const fall = u.lastY === undefined ? 0 : u.lastY - s.y;
        if (u.falling && Math.abs(fall) < 0.01 && s.y > -0.2) for (let n = 0; n < 8; n++) puff(s.x, s.y + 0.1, s.z, '#ffffff', 3.5, 0.4);
        u.falling = fall > 0.05 && fall < 2;
        u.lastY = s.y;
      }
      u.shadow.position.y = (s.y >= 1.34 ? 1.35 : 0) - s.y + 0.03;
      // Un urto: il robottino si schiaccia un attimo e torna su.
      u.squash = Math.max(0, (u.squash ?? 0) - dt);
      const k = u.squash > 0 ? Math.sin((u.squash / 0.25) * Math.PI) * 0.28 : 0;
      u.body.scale.set(1 + k, 1 - k, 1 + k);
    },
    render(t, focus, cooldown = {}) {
      course.movers.forEach((m, i) => { if (!m.lap) place(movers[i], moverX(m, t), m.top, m.z); });
      course.sweepers.forEach((s, i) => { if (!s.lap) sweepers[i].rotation.y = sweeperAngle(s, t) - track.frame(s.z).h; });
      course.hammers.forEach((h, i) => { if (!h.lap) hammers[i].rotation.z = hammerHead(h, t).angle; });
      course.pushers.forEach((p, i) => { if (!p.lap) place(pushers[i], pusherX(p, t), p.h / 2, p.z); });
      const lap = course.laps > 1 ? Math.min(course.laps - 1, Math.max(0, Math.floor((focus.z + 6) / track.length))) : 0;
      items.forEach((g, i) => { g.visible = !(cooldown[lap * perLap + i] > t); g.rotation.y = t * 1.5; });
      // La telecamera sta dietro il robottino e segue le curve.
      const y = Math.max(0, focus.y);
      const eye = track.point(focus.x * 0.7, focus.z - 8.5), look = track.point(focus.x * 0.85, focus.z + 4);
      camera.position.set(eye.x, y + 5.2, eye.z);
      camera.lookAt(look.x, y + 0.8, look.z);
      movePuffs(clock === null ? 0 : Math.max(0, Math.min(0.1, t - clock)));
      clock = t;
      renderer.render(scene, camera);
    },
  };
}
