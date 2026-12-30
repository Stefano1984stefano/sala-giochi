import * as THREE from "three";
import { GFX, TEAM_LOOK } from "./config.js";
import { createBatch } from "./visuals.js";
import { weaponGeometry } from "./weapons3d.js";

// --- Soldati: un solo oggetto a istanze per squadra ---
// Le squadre si distinguono per colore, luminosità e sagoma:
// blu = divisa chiara, elmetto con fascia bianca, zaino;
// rossi = divisa rossa e nera, cappuccio a punta, volto coperto, giacca lunga, bandoliera.

function builder() {
  const batch = createBatch();
  return {
    // Pezzi in piedi: [quota, x, z, mezza larghezza, mezza profondità].
    stack: (levels, hex, options = {}) =>
      batch.loft(levels.map(([y, x, z, a, b]) => [[x, y, z], a, b]), { hex, segments: 14, ...options }),
    // Pezzi distesi in avanti: [z, x, y, mezza larghezza, mezza altezza].
    ahead: (levels, hex, options = {}) =>
      batch.loft(levels.map(([z, x, y, a, b]) => [[x, y, z], a, b]), { hex, segments: 10, ...options }),
    tube: (points, hex, options = {}) => batch.loft(points, { hex, segments: 10, ...options }),
    build: () => batch.build(),
  };
}

// Gambe, busto, braccia e viso: uguali per tutti, cambiano i colori.
function commonBody({ stack, ahead, tube }, c) {
  for (const s of [-1, 1]) {
    const leg = s;
    stack(
      [
        [0.88, s * 0.085, 0.005, 0.085, 0.1],
        [0.76, s * 0.095, 0.0, 0.092, 0.108],
        [0.6, s * 0.1, -0.005, 0.08, 0.092],
        [0.46, s * 0.102, -0.008, 0.066, 0.075],
        [0.36, s * 0.103, 0.004, 0.066, 0.078],
        [0.22, s * 0.104, 0.012, 0.056, 0.064],
        [0.13, s * 0.105, 0.012, 0.052, 0.058],
      ],
      c.pants,
      { leg }
    );
    stack([[0.52, s * 0.102, -0.03, 0.05, 0.045], [0.46, s * 0.102, -0.045, 0.058, 0.05], [0.39, s * 0.102, -0.032, 0.048, 0.044]], c.accent, { leg, corner: 3 });
    stack([[0.2, s * 0.105, 0.012, 0.062, 0.07], [0.06, s * 0.105, 0.012, 0.064, 0.074]], c.boots, { leg });
    ahead(
      [
        [0.085, s * 0.106, 0.045, 0.045, 0.04],
        [0.05, s * 0.106, 0.055, 0.058, 0.055],
        [-0.06, s * 0.108, 0.05, 0.06, 0.05],
        [-0.13, s * 0.11, 0.04, 0.056, 0.04],
        [-0.17, s * 0.11, 0.032, 0.035, 0.026],
      ],
      c.boots,
      { leg, corner: 3 }
    );
  }
  stack([[0.78, 0, 0.005, 0.14, 0.1], [0.84, 0, 0.005, 0.185, 0.122], [0.94, 0, 0.005, 0.19, 0.125]], c.pants, { corner: 2.5 });
  stack([[0.96, 0, 0.0, 0.196, 0.134], [0.9, 0, 0.0, 0.196, 0.134]], c.boots, { corner: 2.6 });
  stack(
    [
      [0.92, 0, 0, 0.18, 0.12],
      [1.05, 0, 0, 0.188, 0.126],
      [1.22, 0, 0, 0.205, 0.132],
      [1.33, 0, 0, 0.2, 0.122],
      [1.39, 0, 0.005, 0.14, 0.095],
      [1.42, 0, 0.005, 0.07, 0.065],
    ],
    c.cloth,
    { corner: 2.5 }
  );
  stack([[0.99, 0, 0, 0.18, 0.146], [1.03, 0, 0, 0.196, 0.158], [1.25, 0, 0, 0.196, 0.16], [1.33, 0, 0, 0.155, 0.142]], c.vest, { corner: 3 });
  stack([[1.37, 0, 0.01, 0.06, 0.062], [1.46, 0, 0.005, 0.056, 0.06]], c.face, { segments: 10 });
  stack(
    [
      [1.385, 0, -0.03, 0.03, 0.035],
      [1.41, 0, -0.018, 0.066, 0.08],
      [1.47, 0, -0.008, 0.092, 0.108],
      [1.55, 0, 0, 0.102, 0.118],
      [1.62, 0, 0, 0.09, 0.105],
    ],
    c.face
  );
  // Braccia: la destra all'impugnatura, la sinistra sotto l'astina.
  tube([[[0.196, 1.39, 0.0], 0.018, 0.02], [[0.202, 1.375, 0.0], 0.044, 0.047], [[0.21, 1.33, 0.0], 0.058, 0.062], [[0.216, 1.2, 0.02], 0.052, 0.055], [[0.216, 1.09, 0.02], 0.046, 0.048]], c.cloth);
  tube([[[0.216, 1.115, 0.045], 0.036, 0.038], [[0.216, 1.085, 0.01], 0.046, 0.046], [[0.21, 1.09, -0.12], 0.036, 0.036]], c.cloth);
  tube([[[0.21, 1.09, -0.11], 0.036, 0.036], [[0.205, 1.09, -0.16], 0.04, 0.042], [[0.2, 1.09, -0.2], 0.03, 0.032]], c.boots);
  tube([[[-0.196, 1.39, 0.0], 0.018, 0.02], [[-0.202, 1.375, 0.0], 0.044, 0.047], [[-0.21, 1.33, 0.0], 0.058, 0.062], [[-0.21, 1.2, -0.06], 0.052, 0.054], [[-0.18, 1.1, -0.14], 0.046, 0.046]], c.cloth);
  tube([[[-0.2, 1.12, -0.13], 0.034, 0.036], [[-0.16, 1.09, -0.17], 0.045, 0.044], [[0.08, 1.075, -0.33], 0.034, 0.034]], c.cloth);
  tube([[[0.07, 1.075, -0.325], 0.034, 0.034], [[0.14, 1.075, -0.37], 0.036, 0.036], [[0.19, 1.085, -0.39], 0.028, 0.028]], c.boots);
  // Fasce di squadra sulle braccia.
  tube([[[0.2125, 1.3, 0.004], 0.0605, 0.064], [[0.2155, 1.235, 0.014], 0.057, 0.06]], c.band);
  tube([[[-0.2125, 1.3, -0.014], 0.0605, 0.064], [[-0.2125, 1.235, -0.044], 0.057, 0.06]], c.band);
}

const OUTFITS = {
  blue({ stack }, c) {
    // Zaino squadrato con coperta arrotolata.
    stack([[1.33, 0, 0.165, 0.11, 0.03], [1.29, 0, 0.175, 0.15, 0.055], [1.05, 0, 0.18, 0.155, 0.06], [0.98, 0, 0.17, 0.12, 0.04]], c.pack, { corner: 4 });
    stack([[1.2, 0, 0.19, 0.158, 0.056], [1.15, 0, 0.19, 0.158, 0.056]], c.band, { corner: 4 });
    for (const x of [-0.105, 0, 0.105]) stack([[1.1, x, -0.165, 0.04, 0.022], [1.0, x, -0.168, 0.042, 0.026]], c.pack, { corner: 5, segments: 10 });
    for (const s of [-1, 1]) stack([[0.76, s * 0.186, 0.0, 0.026, 0.055], [0.62, s * 0.18, 0.0, 0.026, 0.05]], c.pack, { leg: s, corner: 5 });
    // Occhiali ed elmetto tondo con fascia bianca.
    stack([[1.575, 0, -0.045, 0.092, 0.082], [1.525, 0, -0.045, 0.092, 0.085]], 0x15181b, { corner: 2.6 });
    stack(
      [
        [1.555, 0, 0.012, 0.148, 0.158],
        [1.6, 0, 0.006, 0.152, 0.162],
        [1.66, 0, 0.004, 0.142, 0.15],
        [1.705, 0, 0.004, 0.108, 0.116],
        [1.732, 0, 0.004, 0.056, 0.062],
        [1.74, 0, 0.004, 0.01, 0.012],
      ],
      c.head
    );
    stack([[1.586, 0, -0.022, 0.15, 0.162], [1.572, 0, -0.022, 0.154, 0.17]], c.head);
    stack([[1.635, 0, 0.005, 0.1505, 0.16], [1.6, 0, 0.006, 0.1545, 0.1645]], c.band);
  },
  red({ stack, tube }, c) {
    // Giacca lunga che si allarga sotto la cintura.
    stack([[0.93, 0, 0.004, 0.192, 0.132], [0.82, 0, 0.004, 0.208, 0.15], [0.7, 0, 0.004, 0.222, 0.176]], c.cloth, { corner: 2.6 });
    // Cappuccio a punta: niente elmetto, testa stretta, spalle coperte.
    stack(
      [
        [1.36, 0, 0.03, 0.17, 0.12],
        [1.42, 0, 0.032, 0.125, 0.112],
        [1.48, 0, 0.034, 0.118, 0.112],
        [1.57, 0, 0.026, 0.124, 0.12],
        [1.645, 0, 0.03, 0.1, 0.106],
        [1.7, 0, 0.055, 0.056, 0.066],
        [1.731, 0, 0.085, 0.012, 0.016],
      ],
      c.head
    );
    // Volto coperto, con fessura chiara per gli occhi.
    stack([[1.62, 0, -0.03, 0.09, 0.088], [1.5, 0, -0.035, 0.096, 0.094], [1.42, 0, -0.03, 0.07, 0.072]], c.face);
    stack([[1.572, 0, -0.06, 0.066, 0.068], [1.545, 0, -0.06, 0.066, 0.068]], c.band, { corner: 3 });
    // Bandoliera incrociata davanti e dietro.
    for (const [z, dir] of [[-0.162, 1], [0.162, 1]]) {
      tube([[[-0.15 * dir, 1.3, z * 0.9], 0.03, 0.012], [[0, 1.16, z * 1.06], 0.03, 0.014], [[0.15 * dir, 1.02, z * 0.95], 0.03, 0.012]], c.band, { corner: 4 });
    }
  },
};

export function soldierGeometry(team) {
  const b = builder();
  commonBody(b, TEAM_LOOK[team]);
  OUTFITS[team](b, TEAM_LOOK[team]);
  return b.build();
}

// L'arma in mano è quella vera, in versione leggera. Le pistole stanno nella mano avanzata.
const HAND_SCALE = 0.85;
const HAND = { rifle: [0.2, 1.155, -0.265], pistol: [0.19, 1.15, -0.41] };

// Unisce soldato e armi in una geometria sola. gun: 0 corpo, 1.. numero dell'arma.
export function armedSoldierGeometry(team, guns) {
  const parts = [{ geo: soldierGeometry(team), id: 0 }];
  guns.forEach((def, i) => {
    const geo = weaponGeometry(def.id, def.color, true);
    geo.scale(HAND_SCALE, HAND_SCALE, HAND_SCALE);
    geo.translate(...HAND[def.slot === "secondary" ? "pistol" : "rifle"]);
    parts.push({ geo, id: i + 1 });
  });
  const data = { position: [], normal: [], color: [], leg: [], gun: [] };
  const index = [];
  for (const { geo, id } of parts) {
    const start = data.gun.length;
    const count = geo.attributes.position.count;
    for (const name of ["position", "normal", "color"]) for (const value of geo.attributes[name].array) data[name].push(value);
    for (let i = 0; i < count; i++) {
      data.leg.push(geo.attributes.leg ? geo.attributes.leg.getX(i) : 0);
      data.gun.push(id);
    }
    for (const i of geo.index.array) index.push(start + i);
  }
  const merged = new THREE.BufferGeometry();
  for (const [name, values] of Object.entries(data)) {
    merged.setAttribute(name, new THREE.Float32BufferAttribute(values, name === "leg" || name === "gun" ? 1 : 3));
  }
  merged.setIndex(index);
  return merged;
}

// --- Passo dei soldati ---

export function strideState() {
  return { phase: 0, forward: 0, side: 0 };
}

// moveX/moveZ: spostamento vero in questo fotogramma, così chi è fermo o bloccato non cammina sul posto.
export function stepStride(state, { moveX, moveZ, yaw, grounded }, dt) {
  if (dt <= 0) return state;
  const dist = Math.hypot(moveX, moveZ);
  // Un salto di posizione è un rientro in gioco, non un passo.
  if (dist > 1) return strideState();
  const speed = dist / dt;
  const swing = Math.min(1, speed / GFX.strideFullSpeed) * GFX.strideSwing;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const ahead = dist > 1e-6 ? (-moveX * sin - moveZ * cos) / dist : 0;
  const right = dist > 1e-6 ? (moveX * cos - moveZ * sin) / dist : 0;
  const ease = 1 - Math.exp(-GFX.strideEase * dt);
  return {
    phase: grounded ? (state.phase + (dist / GFX.strideLength) * Math.PI * 2) % (Math.PI * 2) : state.phase,
    forward: state.forward + (ahead * swing - state.forward) * ease,
    side: state.side + (right * swing * 0.45 - state.side) * ease,
  };
}

// Nella scheda grafica: piega le gambe, mostra solo l'arma impugnata e schiarisce la divisa.
// Così resta un solo draw call per squadra.
function soldierMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float leg;
        attribute float gun;
        attribute vec4 stride;
        vec3 tiltX(vec3 p, float a) { float s = sin(a), c = cos(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
        vec3 tiltZ(vec3 p, float a) { float s = sin(a), c = cos(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }`
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
        float legOn = abs(leg);
        float legPhase = stride.x + (leg < 0.0 ? 3.14159265 : 0.0);
        float hipPart = legOn * (1.0 - smoothstep(0.72, 0.86, position.y));
        float kneePart = legOn * (1.0 - smoothstep(0.4, 0.52, position.y));
        float hipAngle = hipPart * sin(legPhase) * stride.y;
        float sideAngle = hipPart * sin(legPhase) * stride.z;
        float lift = max(0.0, cos(legPhase) * (stride.y < 0.0 ? -1.0 : 1.0));
        float kneeAngle = -kneePart * lift * (abs(stride.y) + abs(stride.z)) * 1.5;
        objectNormal = tiltZ(tiltX(objectNormal, kneeAngle + hipAngle), sideAngle);`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        const vec3 KNEE = vec3(0.0, 0.46, 0.0);
        const vec3 HIP = vec3(0.0, 0.82, 0.0);
        if (legOn > 0.5) {
          transformed = tiltX(transformed - KNEE, kneeAngle) + KNEE;
          transformed = tiltZ(tiltX(transformed - HIP, hipAngle), sideAngle) + HIP;
        }
        // Le armi non impugnate si riducono a un punto: non si vedono.
        if (gun > 0.5 && abs(gun - stride.w) > 0.5) transformed = vec3(0.0);`
      );
    // Colore di squadra leggibile anche sul lato in ombra.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += vColor.rgb * ${GFX.soldierLift.toFixed(3)};`
    );
  };
  return mat;
}

// allGuns: in rete chi entra può portare qualsiasi arma, quindi si preparano tutte.
export function createSoldiers(scene, fighters, allGuns = null) {
  const teams = ["blue", "red"].map((team) => {
    const members = fighters.filter((f) => f.team === team && f.mesh);
    // Solo le armi che questa squadra ha davvero.
    const guns = allGuns || [...new Set(members.flatMap((f) => f.weapons.map((w) => w.def)))];
    const slots = new Map(guns.map((def, i) => [def.id, i + 1]));
    const mesh = new THREE.InstancedMesh(armedSoldierGeometry(team, guns), soldierMaterial(), members.length);
    const stride = new THREE.InstancedBufferAttribute(new Float32Array(members.length * 4), 4);
    stride.setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.setAttribute("stride", stride);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;
    scene.add(mesh);
    return { members, mesh, stride, slots };
  });
  const bots = fighters.filter((f) => f.mesh);
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2), blobMaterial(), bots.length);
  blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  blobs.frustumCulled = false;
  scene.add(blobs);
  const at = new THREE.Matrix4();
  const steps = new Map(bots.map((f) => [f, { x: f.x, z: f.z, stride: strideState() }]));

  // groundAt(f): quota dell'appoggio sotto al soldato.
  // dt: tempo di gioco passato; 0 in pausa.
  function update(groundAt, dt) {
    for (const f of bots) {
      const step = steps.get(f);
      step.stride = stepStride(step.stride, { moveX: f.x - step.x, moveZ: f.z - step.z, yaw: f.yaw, grounded: f.grounded }, dt);
      step.x = f.x;
      step.z = f.z;
    }
    for (const { members, mesh, stride, slots } of teams) {
      let n = 0;
      for (const f of members) {
        if (!f.mesh.visible) continue;
        f.mesh.updateMatrix();
        mesh.setMatrixAt(n, f.mesh.matrix);
        const s = steps.get(f).stride;
        stride.setXYZW(n, s.phase, s.forward, s.side, slots.get(f.weapons[f.slot].def.id));
        n += 1;
      }
      mesh.count = n;
      mesh.visible = n > 0;
      stride.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
    }
    let n = 0;
    for (const f of bots) {
      if (!f.mesh.visible) continue;
      const { x, z } = f.mesh.position;
      at.makeTranslation(x, groundAt(f) + 0.07, z);
      blobs.setMatrixAt(n, at);
      n += 1;
    }
    blobs.count = n;
    blobs.visible = n > 0;
    blobs.instanceMatrix.needsUpdate = true;
  }

  return { update };
}

function blobMaterial() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const fade = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
  fade.addColorStop(0, `rgba(0,0,0,${GFX.soldierShade})`);
  fade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false });
}
