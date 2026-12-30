import * as THREE from "three";
import { createBatch } from "./visuals.js";

// Forme delle armi in vista. Ogni arma è un solo oggetto: un solo draw call.
// Assi: -z avanti, +y in alto. La bocca di fuoco sta in muzzle [y, z].

const BLACK = 0x1d1f22;
const STEEL = 0x70767c;
const DARK = 0x35393c;
const WOOD = 0x8a5a30;
const GLASS = 0x3f6f8c;
const BRASS = 0xb08a3c;

function shade(hex, k) {
  const c = (n) => Math.min(255, Math.round(((hex >> n) & 255) * k));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

// light: versione con meno triangoli, per le armi in mano ai soldati.
function tools(batch, hex, light) {
  // Pezzo squadrato con gli spigoli arrotondati, disteso lungo z.
  const body = (y, z0, z1, w, h, color = hex, { x = 0, corner = 6, front = 1 } = {}) => {
    const e = Math.min(0.012, Math.abs(z1 - z0) * 0.2);
    batch.loft(
      [
        [[x, y, z0], w / 2 - 0.005, h / 2 - 0.005],
        [[x, y, z0 - e], w / 2, h / 2],
        [[x, y, z1 + e], (w / 2) * front, (h / 2) * front],
        [[x, y, z1], (w / 2) * front - 0.005, (h / 2) * front - 0.005],
      ],
      { hex: color, corner, segments: light ? 8 : 16 }
    );
  };
  // Tubo lungo z.
  const tube = (y, z0, z1, r, color = STEEL, { x = 0, r1 = r, segments = 14 } = {}) =>
    batch.loft([[[x, y, z0], r, r], [[x, y, z1], r1, r1]], { hex: color, segments: light ? 6 : segments });
  // Pezzo che segue una linea nel piano verticale: caricatori, impugnature, calci. Punti [y, z, mezza larghezza, mezza profondità].
  const bar = (points, color = hex, { x = 0, corner = 5 } = {}) =>
    batch.loft(points.map(([y, z, a, b]) => [[x, y, z], a, b]), { hex: color, corner, segments: light ? 6 : 14 });
  const box = (x, y, z, w, h, d, color = hex) =>
    batch.box(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, { hex: color });
  const grip = (z, color = BLACK, length = 0.13) =>
    bar([[-0.03, z, 0.021, 0.03], [-0.03 - length * 0.5, z + 0.02, 0.022, 0.028], [-0.03 - length, z + 0.045, 0.024, 0.032]], color);
  const guard = (z) => {
    box(0, -0.075, z, 0.012, 0.008, 0.08, BLACK);
    box(0, -0.058, z - 0.04, 0.012, 0.036, 0.008, BLACK);
  };
  const rail = (y, z0, z1) => {
    box(0, y, (z0 + z1) / 2, 0.03, 0.01, z0 - z1, BLACK);
    if (light) return;
    for (let z = z0 - 0.015; z > z1; z -= 0.03) box(0, y + 0.008, z, 0.032, 0.008, 0.014, DARK);
  };
  const sights = (y, back, front) => {
    for (const x of [-0.014, 0.014]) box(x, y, back, 0.008, 0.026, 0.014, BLACK);
    box(0, y, front, 0.007, 0.028, 0.01, BLACK);
  };
  return { hex, body, tube, bar, box, grip, guard, rail, sights };
}

const SHAPES = {
  // Carabina moderna: astina tonda, guida sopra, caricatore curvo.
  tempesta: {
    muzzle: [0.012, -0.56],
    draw({ hex, body, tube, bar, box, grip, guard, rail, sights }) {
      body(0.005, 0.15, -0.13, 0.062, 0.09);
      tube(0.012, -0.13, -0.36, 0.037, shade(hex, 0.8), { r1: 0.034 });
      for (const z of [-0.17, -0.22, -0.27, -0.32]) tube(0.012, z, z - 0.012, 0.039, BLACK);
      tube(0.012, -0.36, -0.5, 0.013);
      tube(0.012, -0.5, -0.56, 0.02, BLACK);
      bar([[-0.03, -0.05, 0.017, 0.036], [-0.11, -0.058, 0.017, 0.035], [-0.19, -0.082, 0.017, 0.033]], DARK);
      grip(0.09);
      guard(0.045);
      tube(0.01, 0.15, 0.25, 0.018, DARK);
      bar([[0.035, 0.265, 0.022, 0.035], [-0.03, 0.265, 0.022, 0.04], [-0.09, 0.275, 0.02, 0.025]], shade(hex, 0.75));
      rail(0.054, 0.13, -0.13);
      sights(0.077, 0.11, -0.115);
      box(0.034, 0.012, 0.0, 0.006, 0.028, 0.08, BLACK);
    },
  },
  // Fucile robusto con astina e calcio in legno e caricatore molto curvo.
  falco: {
    muzzle: [0.0, -0.6],
    draw({ body, tube, bar, box, grip, guard, sights }) {
      body(0.0, 0.14, -0.14, 0.06, 0.08);
      tube(0.036, 0.13, -0.13, 0.028, DARK);
      body(-0.004, -0.14, -0.34, 0.066, 0.064, WOOD, { corner: 3, front: 0.86 });
      tube(0.042, -0.14, -0.38, 0.015, WOOD, { r1: 0.012 });
      tube(0.0, -0.34, -0.57, 0.013);
      tube(0.0, -0.57, -0.6, 0.019, BLACK, { r1: 0.014 });
      box(0, 0.024, -0.385, 0.022, 0.05, 0.03, DARK);
      box(0, 0.03, -0.53, 0.018, 0.046, 0.016, DARK);
      bar([[-0.03, -0.055, 0.016, 0.038], [-0.09, -0.066, 0.016, 0.038], [-0.15, -0.095, 0.016, 0.036], [-0.2, -0.138, 0.016, 0.034]], BLACK);
      grip(0.09, WOOD);
      guard(0.045);
      bar([[-0.005, 0.13, 0.02, 0.026], [-0.02, 0.2, 0.022, 0.035]], WOOD);
      body(-0.03, 0.29, 0.15, 0.044, 0.1, WOOD, { corner: 3, front: 0.72 });
      sights(0.074, 0.02, -0.53);
    },
  },
  // Mitraglietta corta: canna forata, caricatore dritto davanti, calcio a filo.
  vespa: {
    muzzle: [0.01, -0.37],
    draw({ hex, body, tube, bar, box, grip, guard, sights }) {
      tube(0.01, 0.13, -0.17, 0.038, 0x555b5f);
      body(-0.022, 0.12, -0.13, 0.05, 0.05, shade(hex, 0.8));
      tube(0.01, -0.17, -0.31, 0.027, DARK);
      for (const z of [-0.19, -0.225, -0.26, -0.295]) tube(0.01, z, z - 0.014, 0.0285, BLACK);
      tube(0.01, -0.31, -0.37, 0.014);
      bar([[-0.03, -0.1, 0.014, 0.022], [-0.24, -0.115, 0.014, 0.021]], DARK);
      body(-0.045, -0.07, -0.13, 0.04, 0.05, shade(hex, 0.7));
      grip(0.075);
      guard(0.03);
      for (const x of [-0.028, 0.028]) tube(0.005, 0.13, 0.27, 0.006, STEEL, { x });
      bar([[0.02, 0.275, 0.034, 0.008], [-0.09, 0.275, 0.03, 0.008]], BLACK);
      box(0.042, 0.02, -0.02, 0.03, 0.012, 0.014, STEEL);
      sights(0.056, 0.09, -0.15);
    },
  },
  // Mitraglietta squadrata: il caricatore passa dentro l'impugnatura.
  scirocco: {
    muzzle: [0.005, -0.42],
    draw({ hex, body, tube, bar, box, sights }) {
      body(0.005, 0.17, -0.17, 0.07, 0.085, hex, { corner: 10 });
      body(-0.03, -0.14, -0.3, 0.056, 0.044, shade(hex, 0.75));
      tube(0.012, -0.17, -0.42, 0.031, BLACK, { r1: 0.031 });
      tube(0.012, -0.415, -0.421, 0.018, STEEL);
      bar([[-0.03, 0.02, 0.026, 0.038], [-0.13, 0.03, 0.026, 0.038]], shade(hex, 0.7));
      bar([[-0.13, 0.03, 0.018, 0.028], [-0.23, 0.04, 0.018, 0.028]], STEEL);
      box(0, -0.08, -0.055, 0.012, 0.008, 0.09, BLACK);
      box(0, -0.06, -0.1, 0.012, 0.045, 0.008, BLACK);
      bar([[0.03, 0.18, 0.02, 0.012], [0.03, 0.26, 0.02, 0.012]], DARK);
      bar([[0.04, 0.27, 0.026, 0.014], [-0.07, 0.275, 0.026, 0.014]], BLACK);
      box(0, 0.055, 0.02, 0.022, 0.018, 0.03, STEEL);
      sights(0.062, 0.14, -0.15);
    },
  },
  // Mitragliatrice: canna pesante con anelli, cassetta del nastro, bipiede, maniglia.
  muro: {
    muzzle: [0.01, -0.68],
    draw({ hex, body, tube, bar, box, grip, guard, sights }) {
      body(0.0, 0.17, -0.2, 0.09, 0.105);
      body(0.06, 0.1, -0.11, 0.076, 0.024, shade(hex, 0.8));
      tube(0.01, -0.2, -0.62, 0.021);
      for (let z = -0.23; z > -0.45; z -= 0.032) tube(0.01, z, z - 0.016, 0.034, DARK);
      tube(-0.028, -0.2, -0.46, 0.012, DARK);
      tube(0.01, -0.62, -0.68, 0.028, BLACK, { r1: 0.032 });
      body(-0.115, 0.03, -0.12, 0.13, 0.12, shade(hex, 0.7), { x: -0.03, corner: 8 });
      for (let i = 0; i < 6; i++) tube(0.045 - i * 0.016, -0.02, -0.075, 0.0075, BRASS, { x: -0.05 - i * 0.004, segments: 8 });
      for (const x of [-1, 1]) {
        batchLeg(tube, x);
      }
      bar([[0.075, -0.13, 0.008, 0.01], [0.115, -0.15, 0.008, 0.01]], BLACK);
      tube(0.118, -0.1, -0.21, 0.013, BLACK);
      grip(0.1);
      guard(0.055);
      body(-0.015, 0.3, 0.16, 0.05, 0.1, shade(hex, 0.75), { front: 0.8 });
      sights(0.085, 0.08, -0.6);
    },
  },
  // Fucile a pompa: due tubi sovrapposti, pompa rigata e calcio in legno.
  tuono: {
    muzzle: [0.022, -0.62],
    draw({ body, tube, bar, box, guard }) {
      body(0.0, 0.13, -0.13, 0.058, 0.088);
      tube(0.022, -0.13, -0.62, 0.021, DARK);
      tube(0.022, -0.617, -0.622, 0.015, BLACK);
      tube(-0.022, -0.13, -0.55, 0.019, STEEL);
      tube(-0.022, -0.55, -0.565, 0.022, BLACK);
      tube(-0.022, -0.24, -0.42, 0.034, WOOD, { r1: 0.032 });
      for (let z = -0.255; z > -0.41; z -= 0.022) tube(-0.022, z, z - 0.008, 0.036, 0x5e3b1e);
      box(0.031, 0.012, -0.01, 0.006, 0.03, 0.09, STEEL);
      guard(0.055);
      bar([[-0.005, 0.12, 0.02, 0.03], [-0.04, 0.18, 0.02, 0.028]], WOOD);
      body(-0.05, 0.3, 0.15, 0.046, 0.1, WOOD, { corner: 3, front: 0.62 });
      box(0, -0.05, 0.302, 0.044, 0.095, 0.012, BLACK);
      tube(0.047, -0.602, -0.612, 0.006, BRASS, { segments: 8 });
    },
  },
  // Fucile di precisione: canna lunga, ottica, otturatore, poggiaguancia.
  lince: {
    muzzle: [0.012, -0.76],
    draw({ hex, body, tube, bar, box, grip, guard }) {
      body(-0.012, 0.14, -0.3, 0.056, 0.062, hex, { corner: 4, front: 0.8 });
      tube(0.016, 0.12, -0.16, 0.024, STEEL);
      tube(0.012, -0.16, -0.68, 0.015, DARK, { r1: 0.012 });
      tube(0.012, -0.68, -0.76, 0.022, BLACK);
      tube(0.088, 0.09, -0.13, 0.019, BLACK);
      tube(0.088, -0.13, -0.2, 0.02, BLACK, { r1: 0.032 });
      tube(0.088, -0.2, -0.235, 0.032, BLACK);
      tube(0.088, -0.2345, -0.2355, 0.027, GLASS);
      tube(0.088, 0.15, 0.09, 0.027, BLACK, { r1: 0.02 });
      tube(0.088, 0.1512, 0.15, 0.021, GLASS);
      box(0, 0.115, -0.03, 0.02, 0.024, 0.024, DARK);
      box(0.022, 0.088, -0.03, 0.02, 0.02, 0.02, DARK);
      for (const z of [0.05, -0.09]) box(0, 0.052, z, 0.022, 0.04, 0.02, DARK);
      box(0.042, 0.012, 0.075, 0.045, 0.01, 0.01, STEEL);
      tube(0.0, 0.088, 0.062, 0.013, STEEL, { x: 0.068, segments: 10 });
      bar([[-0.03, -0.05, 0.016, 0.034], [-0.09, -0.054, 0.016, 0.033]], BLACK);
      grip(0.095, shade(hex, 0.8));
      guard(0.045);
      body(-0.02, 0.3, 0.13, 0.044, 0.085, hex, { corner: 4, front: 0.7 });
      body(0.03, 0.26, 0.16, 0.036, 0.026, BLACK, { corner: 3 });
    },
  },
  // Pistola compatta a carrello.
  p9: {
    muzzle: [0.022, -0.29],
    draw({ body, tube, bar, box, guard, sights }) {
      body(0.022, 0.04, -0.28, 0.05, 0.052, 0x43474b, { corner: 8 });
      tube(0.022, -0.27, -0.29, 0.014);
      body(-0.014, 0.03, -0.25, 0.042, 0.028, BLACK);
      for (let i = 0; i < 5; i++) box(0, 0.022, 0.028 - i * 0.013, 0.053, 0.04, 0.005, BLACK);
      bar([[-0.02, -0.01, 0.021, 0.034], [-0.09, 0.012, 0.022, 0.033], [-0.16, 0.034, 0.023, 0.036]], BLACK);
      guard(-0.08);
      box(0.026, 0.028, -0.11, 0.004, 0.024, 0.05, STEEL);
      sights(0.056, 0.02, -0.262);
    },
  },
  // Revolver pesante: tamburo, canna lunga, impugnatura in legno.
  duna: {
    muzzle: [0.03, -0.42],
    draw({ hex, body, tube, bar, box, guard }) {
      tube(0.03, -0.12, -0.42, 0.02, 0x4b5054);
      tube(0.03, -0.419, -0.421, 0.012, BLACK);
      body(0.0, -0.12, -0.37, 0.026, 0.026, 0x3b3f43);
      box(0, 0.055, -0.26, 0.014, 0.01, 0.28, DARK);
      box(0, 0.068, -0.395, 0.007, 0.022, 0.026, BLACK);
      box(0, 0.052, -0.06, 0.034, 0.016, 0.16, hex);
      body(-0.005, 0.03, -0.01, 0.042, 0.1, hex);
      body(-0.03, -0.01, -0.13, 0.036, 0.03, hex);
      tube(0.008, -0.015, -0.115, 0.042, STEEL, { segments: 18 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        tube(0.008 + Math.cos(a) * 0.028, -0.012, -0.0135, 0.0085, BRASS, { x: Math.sin(a) * 0.028, segments: 8 });
        tube(0.008 + Math.cos(a + 0.45) * 0.04, -0.045, -0.117, 0.0055, DARK, { x: Math.sin(a + 0.45) * 0.04, segments: 6 });
      }
      bar([[0.05, 0.035, 0.008, 0.01], [0.075, 0.055, 0.009, 0.012]], DARK);
      bar([[-0.03, 0.02, 0.02, 0.028], [-0.09, 0.045, 0.024, 0.032], [-0.16, 0.085, 0.026, 0.036]], WOOD);
      guard(-0.05);
    },
  },
  // Lanciarazzi: tubo largo, razzo che sporge, scudo e mirino laterale.
  lancia: {
    muzzle: [0.0, -0.66],
    draw({ hex, tube, body, bar, box, grip }) {
      tube(0.0, 0.2, -0.42, 0.052, hex);
      tube(0.0, 0.29, 0.2, 0.07, shade(hex, 0.7), { r1: 0.052 });
      for (const z of [0.12, -0.12, -0.38]) tube(0.0, z, z - 0.03, 0.057, BLACK);
      tube(0.0, -0.42, -0.47, 0.03, STEEL);
      tube(0.0, -0.47, -0.53, 0.035, shade(hex, 1.25), { r1: 0.062 });
      tube(0.0, -0.53, -0.65, 0.062, shade(hex, 1.25), { r1: 0.012 });
      tube(0.0, -0.65, -0.66, 0.012, BRASS);
      body(-0.055, 0.02, -0.26, 0.036, 0.03, BLACK);
      grip(0.0, BLACK, 0.16);
      bar([[-0.05, -0.2, 0.02, 0.024], [-0.17, -0.19, 0.02, 0.024]], WOOD);
      box(-0.062, 0.05, -0.12, 0.03, 0.045, 0.09, DARK);
      tube(0.075, -0.06, -0.19, 0.018, BLACK, { x: -0.068 });
      tube(0.075, -0.0585, -0.06, 0.014, GLASS, { x: -0.068 });
    },
  },
};

function batchLeg(tube, side) {
  tube(-0.04, -0.44, -0.24, 0.007, STEEL, { x: side * 0.032, segments: 8 });
  tube(-0.04, -0.24, -0.22, 0.012, BLACK, { x: side * 0.032, segments: 8 });
}

export const WEAPON_SHAPES = Object.keys(SHAPES);

export function weaponGeometry(id, hex, light = false) {
  const batch = createBatch();
  SHAPES[id].draw(tools(batch, hex, light));
  return batch.build();
}

// Arma in vista: un oggetto solo, che cambia forma quando cambia l'arma impugnata.
export function createViewGun() {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  // Disegnata per prima: copre molti pixel della mappa.
  mesh.renderOrder = -2;
  // Sempre davanti alla camera: niente controllo di visibilità.
  mesh.frustumCulled = false;
  const muzzle = new THREE.Object3D();
  g.add(mesh, muzzle);
  g.position.set(0.22, -0.2, -0.45);
  g.scale.setScalar(0.82);
  g.userData.muzzle = muzzle;

  const ready = new Map();
  let shown = null;
  g.userData.show = (def) => {
    if (shown === def.id) return;
    shown = def.id;
    if (!ready.has(def.id)) ready.set(def.id, weaponGeometry(def.id, def.color));
    mesh.geometry = ready.get(def.id);
    const [y, z] = SHAPES[def.id].muzzle;
    muzzle.position.set(0, y, z);
  };
  g.userData.shown = () => shown;
  g.userData.dispose = () => ready.forEach((geo) => geo.dispose());
  return g;
}
