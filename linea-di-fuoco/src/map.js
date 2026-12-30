import * as THREE from "three";
import { GFX } from "./config.js";
import { buildStreet } from "./street.js";
import { createBatch, createGlow, createGround, createMapLight, surfaceMaterial } from "./visuals.js";

function box(minx, miny, minz, maxx, maxy, maxz, thin = false, surface = "wall") {
  return { minx, miny, minz, maxx, maxy, maxz, thin, surface };
}

// id: una delle mappe elencate in config.js.
export function buildMap(scene, { mobile = false, id = "deserto" } = {}) {
  return id === "via" ? buildStreet(scene, { mobile }) : buildDesert(scene, { mobile });
}

function buildDesert(scene, { mobile }) {
  const group = new THREE.Group();
  scene.add(group);

  const move = [];
  const bullets = [];
  const waypoints = [];
  const covers = [];

  // Ogni stile diventa un solo oggetto da disegnare. Il colore sta nei vertici.
  const batches = { plaster: createBatch(), crate: createBatch(), bag: createBatch(), metal: createBatch() };
  const plaster = { style: "plaster", hex: 0xd8c09a, tile: GFX.plasterTile, surface: "wall" };
  const plasterDark = { style: "plaster", hex: 0xb08968, tile: GFX.plasterTile, surface: "wall" };
  const trim = { style: "plaster", hex: 0x8c5a3c, tile: GFX.plasterTile, surface: "wall" };
  const roof = { style: "plaster", hex: 0x8a6a4a, tile: GFX.plasterTile, surface: "wall" };
  const wood = { style: "crate", hex: 0x8a6238, tile: null, surface: "wood" };
  const crateMat = { style: "crate", hex: 0x9a7040, tile: null, surface: "wood" };
  const bag = { style: "bag", hex: 0xb9a27a, tile: GFX.bagTile, surface: "wall" };
  const metal = { style: "metal", hex: 0x6d675c, tile: GFX.metalTile, surface: "metal" };
  const dark = { style: "metal", hex: 0x5c5348, tile: GFX.metalTile, surface: "metal" };
  const blueMark = { style: "plaster", hex: 0x3d6ea8, tile: GFX.plasterTile, surface: "wall" };
  const redMark = { style: "plaster", hex: 0xa84a3d, tile: GFX.plasterTile, surface: "wall" };

  function addBox(w, h, d, mat, x, y, z) {
    batches[mat.style].box(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, mat);
  }

  function solid(minx, miny, minz, maxx, maxy, maxz, mat, thin = false, collideMove = true) {
    batches[mat.style].box(minx, miny, minz, maxx, maxy, maxz, { ...mat, grounded: miny < 0.01 });
    const b = box(minx, miny, minz, maxx, maxy, maxz, thin, mat.surface);
    bullets.push(b);
    if (collideMove) move.push(b);
    return b;
  }

  function addCover(x, z, w, d, h, mat, thin) {
    solid(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, mat, thin, true);
    covers.push({ x, z });
    waypoints.push({ x: x + w / 2 + 0.8, z });
    waypoints.push({ x: x - w / 2 - 0.8, z });
  }

  function wallX(x0, x1, z, y0, y1, thick, mat, thin = false) {
    solid(x0, y0, z - thick / 2, x1, y1, z + thick / 2, mat, thin, true);
  }

  function wallZ(z0, z1, x, y0, y1, thick, mat, thin = false) {
    solid(x - thick / 2, y0, z0, x + thick / 2, y1, z1, mat, thin, true);
  }

  function building(cx, cz, w, d, h, door) {
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const z0 = cz - d / 2;
    const z1 = cz + d / 2;
    const t = 0.35;
    const sill = 1.05;
    const winTop = 2.15;
    const mat = plaster;
    const doorW = 1.6;

    // floor tint
    addBox(w - 0.2, 0.04, d - 0.2, plasterDark, cx, 0.02, cz);

    function splitWallX(z, doorHere) {
      const gaps = [];
      if (doorHere) gaps.push({ a: cx - doorW / 2, b: cx + doorW / 2, y0: 0, y1: 2.3 });
      const winW = 1.3;
      const leftWin = cx - w * 0.28;
      const rightWin = cx + w * 0.28;
      if (!doorHere || Math.abs(leftWin - cx) > 1.4) gaps.push({ a: leftWin - winW / 2, b: leftWin + winW / 2, y0: sill, y1: winTop });
      if (!doorHere || Math.abs(rightWin - cx) > 1.4) gaps.push({ a: rightWin - winW / 2, b: rightWin + winW / 2, y0: sill, y1: winTop });
      gaps.sort((p, q) => p.a - q.a);
      let cursor = x0;
      for (const gap of gaps) {
        if (gap.a > cursor + 0.05) wallX(cursor, gap.a, z, 0, h, t, mat);
        if (gap.y0 > 0.05) wallX(gap.a, gap.b, z, 0, gap.y0, t, mat);
        if (gap.y1 < h - 0.05) wallX(gap.a, gap.b, z, gap.y1, h, t, mat);
        cursor = gap.b;
      }
      if (cursor < x1 - 0.05) wallX(cursor, x1, z, 0, h, t, mat);
    }

    function splitWallZ(x, doorHere) {
      const gaps = [];
      if (doorHere) gaps.push({ a: cz - doorW / 2, b: cz + doorW / 2, y0: 0, y1: 2.3 });
      const winW = 1.3;
      const near = cz - d * 0.25;
      const far = cz + d * 0.25;
      if (!doorHere || Math.abs(near - cz) > 1.4) gaps.push({ a: near - winW / 2, b: near + winW / 2, y0: sill, y1: winTop });
      if (!doorHere || Math.abs(far - cz) > 1.4) gaps.push({ a: far - winW / 2, b: far + winW / 2, y0: sill, y1: winTop });
      gaps.sort((p, q) => p.a - q.a);
      let cursor = z0;
      for (const gap of gaps) {
        if (gap.a > cursor + 0.05) wallZ(cursor, gap.a, x, 0, h, t, mat);
        if (gap.y0 > 0.05) wallZ(gap.a, gap.b, x, 0, gap.y0, t, mat);
        if (gap.y1 < h - 0.05) wallZ(gap.a, gap.b, x, gap.y1, h, t, mat);
        cursor = gap.b;
      }
      if (cursor < z1 - 0.05) wallZ(cursor, z1, x, 0, h, t, mat);
    }

    splitWallX(z0, door === "south" || door === "bothz");
    splitWallX(z1, door === "north" || door === "bothz");
    splitWallZ(x0, door === "west" || door === "bothx");
    splitWallZ(x1, door === "east" || door === "bothx");

    solid(x0, h, z0, x1, h + 0.28, z1, roof, false, false);
    addBox(w + 0.3, 0.12, 0.18, trim, cx, h + 0.05, z0);
    addBox(w + 0.3, 0.12, 0.18, trim, cx, h + 0.05, z1);

    waypoints.push({ x: cx, z: cz });
    waypoints.push({ x: cx, z: z0 - 1.6 });
    waypoints.push({ x: cx, z: z1 + 1.6 });
    waypoints.push({ x: x0 - 1.6, z: cz });
    waypoints.push({ x: x1 + 1.6, z: cz });
    covers.push({ x: cx + w * 0.2, z: cz });
  }

  // Perimeter walls
  solid(-38, 0, -38, 38, 3.2, -37.2, plasterDark, false, true);
  solid(-38, 0, 37.2, 38, 3.2, 38, plasterDark, false, true);
  solid(-38, 0, -38, -37.2, 3.2, 38, plasterDark, false, true);
  solid(37.2, 0, -38, 38, 3.2, 38, plasterDark, false, true);

  building(0, 0, 14, 12, 3.6, "bothz");
  building(-22, -20, 11, 10, 3.3, "south");
  building(22, -20, 11, 10, 3.3, "south");
  building(-22, 20, 11, 10, 3.3, "north");
  building(22, 20, 11, 10, 3.3, "north");
  building(-26, 0, 9, 12, 3.4, "east");
  building(26, 0, 9, 12, 3.4, "west");

  // Low alley walls
  solid(-12, 0, -14, -8, 1.45, -13.4, bag, true, true);
  solid(8, 0, 13.4, 12, 1.45, 14, bag, true, true);
  solid(-14, 0, 8, -13.4, 1.45, 12, bag, true, true);
  solid(13.4, 0, -12, 14, 1.45, -8, bag, true, true);

  addCover(-6, -10, 1.4, 1.4, 1.42, crateMat, true);
  addCover(6, 10, 1.4, 1.4, 1.42, crateMat, true);
  addCover(-4, 8, 1.6, 1.1, 1.38, wood, true);
  addCover(5, -8, 1.6, 1.1, 1.38, wood, true);
  addCover(-16, -8, 1.3, 1.3, 1.42, crateMat, true);
  addCover(16, 8, 1.3, 1.3, 1.42, crateMat, true);
  addCover(0, -16, 2.2, 1.1, 1.4, bag, true);
  addCover(0, 16, 2.2, 1.1, 1.4, bag, true);
  addCover(-10, 0, 1.2, 2.0, 1.42, crateMat, true);
  addCover(10, 0, 1.2, 2.0, 1.42, crateMat, true);

  // Wrecks
  solid(-8, 0, 22, -4.2, 1.3, 24.2, metal, false, true);
  solid(4.2, 0, -24.2, 8, 1.3, -22, metal, false, true);
  covers.push({ x: -6, z: 21 }, { x: 6, z: -21 });

  // Barrels
  for (const [x, z] of [[-18, 8], [18, -8], [-3, -22], [3, 22]]) {
    batches.metal.cylinder(x, 0, 1.05, z, 0.38, 14, dark);
    const b = box(x - 0.4, 0, z - 0.4, x + 0.4, 1.05, z + 0.4, true, "metal");
    bullets.push(b);
    move.push(b);
    covers.push({ x: x + 0.9, z });
  }

  // Spawn markers, visual only
  addBox(8, 0.05, 3, blueMark, 0, 0.03, 32);
  addBox(8, 0.05, 3, redMark, 0, 0.03, -32);

  // Tutto ciò che ferma i colpi fa anche ombra.
  const light = createMapLight(bullets);
  const glow = mobile ? null : createGlow();
  // Prima gli oggetti piccoli e vicini, poi i muri: ciò che coprono non viene colorato due volte.
  for (const style of ["crate", "bag", "metal", "plaster"]) {
    group.add(new THREE.Mesh(batches[style].build(light), surfaceMaterial(style, mobile, glow)));
  }
  // Il terreno per ultimo: si colorano solo i pixel non coperti dal resto.
  const ground = createGround(90, 0xc2a36a, bullets, mobile, glow);
  group.add(ground);
  group.children.forEach((mesh, i) => {
    mesh.renderOrder = i * 0.1;
    mesh.matrixAutoUpdate = false;
  });

  const lane = [];
  for (let x = -30; x <= 30; x += 6) {
    for (let z = -30; z <= 30; z += 6) lane.push({ x, z });
  }
  for (const p of lane) waypoints.push(p);

  const blueSpawns = [
    { x: -6, z: 32 }, { x: -2, z: 33 }, { x: 2, z: 33 }, { x: 6, z: 32 },
    { x: -10, z: 30 }, { x: 10, z: 30 },
  ];
  const redSpawns = [
    { x: -6, z: -32 }, { x: -2, z: -33 }, { x: 2, z: -33 }, { x: 6, z: -32 },
    { x: -10, z: -30 }, { x: 10, z: -30 },
  ];

  // Edifici da mostrare sulla mini-mappa (radar) e sulla mappa dell'attacco aereo (strike).
  const buildings = [
    [0, 0, 14, 12], [-22, -20, 11, 10], [22, -20, 11, 10], [-22, 20, 11, 10], [22, 20, 11, 10], [-26, 0, 9, 12], [26, 0, 9, 12],
  ];
  const plan = {
    ground: "#c2a36a",
    strike: buildings.map((b) => [...b, "#b08968"]),
    radar: buildings.map((b) => [...b, "rgba(176,137,104,0.8)"]),
  };

  return {
    group,
    plan,
    // Su cosa si cammina: decide il suono dei passi.
    floorAt: (x, z) => (buildings.some(([cx, cz, w, d]) => Math.abs(x - cx) < w / 2 && Math.abs(z - cz) < d / 2) ? "hard" : "sand"),
    glow,
    move,
    bullets,
    waypoints,
    covers,
    blueSpawns,
    redSpawns,
    bounds: { minx: -36.4, maxx: 36.4, minz: -36.4, maxz: 36.4 },
  };
}

export function rayAabb(ox, oy, oz, dx, dy, dz, b) {
  let tmin = 0;
  let tmax = Infinity;
  const axes = [
    [ox, dx, b.minx, b.maxx],
    [oy, dy, b.miny, b.maxy],
    [oz, dz, b.minz, b.maxz],
  ];
  for (const [o, d, min, max] of axes) {
    if (Math.abs(d) < 1e-8) {
      if (o < min || o > max) return null;
    } else {
      let t1 = (min - o) / d;
      let t2 = (max - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

export function rayAabbExit(ox, oy, oz, dx, dy, dz, b) {
  let tmax = Infinity;
  const axes = [
    [ox, dx, b.minx, b.maxx],
    [oy, dy, b.miny, b.maxy],
    [oz, dz, b.minz, b.maxz],
  ];
  for (const [o, d, min, max] of axes) {
    if (Math.abs(d) < 1e-8) continue;
    let t1 = (min - o) / d;
    let t2 = (max - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmax = Math.min(tmax, t2);
  }
  return tmax;
}

export function surfaceNormal(collider, x, y, z) {
  const dxMin = Math.abs(x - collider.minx);
  const dxMax = Math.abs(x - collider.maxx);
  const dyMin = Math.abs(y - collider.miny);
  const dyMax = Math.abs(y - collider.maxy);
  const dzMin = Math.abs(z - collider.minz);
  const dzMax = Math.abs(z - collider.maxz);
  const nearest = Math.min(dxMin, dxMax, dyMin, dyMax, dzMin, dzMax);
  if (nearest === dxMin) return { x: -1, y: 0, z: 0 };
  if (nearest === dxMax) return { x: 1, y: 0, z: 0 };
  if (nearest === dyMin) return { x: 0, y: -1, z: 0 };
  if (nearest === dyMax) return { x: 0, y: 1, z: 0 };
  if (nearest === dzMin) return { x: 0, y: 0, z: -1 };
  return { x: 0, y: 0, z: 1 };
}

export function rayGround(oy, dy, maxDist) {
  if (dy >= -1e-6 || oy <= 0) return null;
  const t = -oy / dy;
  if (t < 0 || t > maxDist) return null;
  return t;
}

export function rayWorld(ox, oy, oz, dx, dy, dz, colliders, maxDist) {
  let best = maxDist;
  let hit = null;
  for (const c of colliders) {
    const t = rayAabb(ox, oy, oz, dx, dy, dz, c);
    if (t !== null && t >= 0 && t < best) {
      best = t;
      hit = c;
    }
  }
  if (!hit) return null;
  return { t: best, collider: hit, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best };
}

export function resolveMove(pos, radius, height, colliders, bounds) {
  pos.x = Math.max(bounds.minx + radius, Math.min(bounds.maxx - radius, pos.x));
  pos.z = Math.max(bounds.minz + radius, Math.min(bounds.maxz - radius, pos.z));
  for (let iter = 0; iter < 3; iter++) {
    for (const c of colliders) {
      if (pos.y + height <= c.miny || pos.y >= c.maxy) continue;
      const nearestX = Math.max(c.minx, Math.min(pos.x, c.maxx));
      const nearestZ = Math.max(c.minz, Math.min(pos.z, c.maxz));
      let dx = pos.x - nearestX;
      let dz = pos.z - nearestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= radius * radius) continue;
      if (distSq < 1e-8) {
        const left = Math.abs(pos.x - c.minx);
        const right = Math.abs(c.maxx - pos.x);
        const near = Math.abs(pos.z - c.minz);
        const far = Math.abs(c.maxz - pos.z);
        const m = Math.min(left, right, near, far);
        if (m === left) pos.x = c.minx - radius;
        else if (m === right) pos.x = c.maxx + radius;
        else if (m === near) pos.z = c.minz - radius;
        else pos.z = c.maxz + radius;
      } else {
        const dist = Math.sqrt(distSq);
        const push = (radius - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }
}

export function hasLineOfSight(ax, ay, az, bx, by, bz, colliders) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.001) return true;
  const hit = rayWorld(ax, ay, az, dx / dist, dy / dist, dz / dist, colliders, dist - 0.15);
  return !hit;
}
