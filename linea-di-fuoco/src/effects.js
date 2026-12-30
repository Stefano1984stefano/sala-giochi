import * as THREE from "three";
import { FX } from "./config.js";

const _pos = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 0, 1);
const _color = new THREE.Color();
const _hidden = new THREE.Matrix4().makeScale(0, 0, 0);

function hideInstance(mesh, index) {
  mesh.setMatrixAt(index, _hidden);
}

export function createEffects(scene, { mobile, playerId }) {
  const tracerCap = mobile ? FX.tracersPhone : FX.tracersPc;
  const particleCap = mobile ? FX.particlesMaxPhone : FX.particlesMaxPc;
  const holeCap = mobile ? FX.holesPhone : FX.holesPc;
  const flashCap = mobile ? FX.flashesPhone : FX.flashesPc;
  const particleBurst = mobile ? FX.particlesPhone : FX.particlesPc;

  const tracerMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: FX.tracerColor, fog: false, depthWrite: false }),
    tracerCap
  );
  const particleMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, depthWrite: false }),
    particleCap
  );
  const holeMesh = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.5, 8),
    new THREE.MeshBasicMaterial({ color: 0x1a140e, fog: false, side: THREE.DoubleSide, depthWrite: false }),
    holeCap
  );
  const flashMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xffe2a0,
      fog: false,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    flashCap * 2
  );

  for (const mesh of [tracerMesh, particleMesh, holeMesh, flashMesh]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = mesh.instanceMatrix.count;
    for (let i = 0; i < mesh.count; i++) hideInstance(mesh, i);
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
  }
  particleMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(particleCap * 3), 3);

  const flashGeo = new THREE.BufferGeometry();
  const flashVerts = new Float32Array([
    -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
    0, -0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, -0.5,
  ]);
  flashGeo.setAttribute("position", new THREE.BufferAttribute(flashVerts, 3));
  const playerFlash = new THREE.Mesh(
    flashGeo,
    new THREE.MeshBasicMaterial({ color: 0xffe2a0, fog: false, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })
  );
  playerFlash.frustumCulled = false;
  playerFlash.visible = false;
  scene.add(playerFlash);

  let playerLight = null;
  if (!mobile) {
    playerLight = new THREE.PointLight(0xffd089, 0, 7, 2);
    scene.add(playerLight);
  }

  const tracers = Array.from({ length: tracerCap }, () => ({ active: false }));
  const particles = Array.from({ length: particleCap }, () => ({ active: false }));
  const holes = Array.from({ length: holeCap }, () => ({ active: false }));
  const flashes = Array.from({ length: flashCap }, () => ({ active: false }));
  let holeCursor = 0;
  let playerFlashLife = 0;

  function alloc(pool) {
    for (let i = 0; i < pool.length; i++) if (!pool[i].active) return i;
    return 0;
  }

  function spawnTracer(from, to, thin) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.05) return;
    const i = alloc(tracers);
    const slot = tracers[i];
    slot.active = true;
    slot.ox = from.x;
    slot.oy = from.y;
    slot.oz = from.z;
    slot.dx = dx / dist;
    slot.dy = dy / dist;
    slot.dz = dz / dist;
    slot.dist = dist;
    slot.age = 0;
    slot.life = Math.max(dist / FX.tracerSpeed, FX.tracerMinVisible);
    slot.thin = thin;
  }

  function spawnFlash(at, player) {
    if (player) {
      playerFlash.visible = true;
      playerFlash.position.set(at.x, at.y, at.z);
      playerFlash.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const s = 0.12 + Math.random() * 0.06;
      playerFlash.userData.baseScale = s;
      playerFlash.scale.setScalar(s);
      playerFlashLife = FX.muzzleSeconds;
      if (playerLight) {
        playerLight.position.set(at.x, at.y, at.z);
        playerLight.intensity = FX.muzzleLight;
      }
      return;
    }
    const i = alloc(flashes);
    const slot = flashes[i];
    slot.active = true;
    slot.x = at.x;
    slot.y = at.y;
    slot.z = at.z;
    slot.life = FX.muzzleSeconds;
    slot.scale = 0.1 + Math.random() * 0.05;
    slot.rx = Math.random() * Math.PI;
    slot.ry = Math.random() * Math.PI;
    slot.rz = Math.random() * Math.PI;
  }

  function spawnParticles(impact) {
    const palette = {
      metal: 0xffe08a,
      wood: 0xc4a06a,
      wall: 0xefe6d6,
      earth: 0xc2a36a,
      flesh: 0xf2efe6,
    };
    _color.setHex(palette[impact.surface] || palette.wall);
    for (let n = 0; n < particleBurst; n++) {
      const i = alloc(particles);
      const slot = particles[i];
      slot.active = true;
      slot.x = impact.x + impact.nx * 0.02;
      slot.y = impact.y + impact.ny * 0.02;
      slot.z = impact.z + impact.nz * 0.02;
      const spread = impact.surface === "metal" ? 2.4 : 1.3;
      slot.vx = impact.nx * 0.8 + (Math.random() - 0.5) * spread;
      slot.vy = impact.ny * 0.8 + Math.random() * spread;
      slot.vz = impact.nz * 0.8 + (Math.random() - 0.5) * spread;
      slot.life = FX.particleLife * (0.7 + Math.random() * 0.3);
      slot.max = slot.life;
      slot.size = impact.surface === "metal" ? 0.025 : 0.04;
      particleMesh.setColorAt(i, _color);
    }
    if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
  }

  function spawnHole(impact) {
    if (impact.surface !== "wall" && impact.surface !== "wood" && impact.surface !== "metal") return;
    const i = holeCursor % holeCap;
    holeCursor += 1;
    const slot = holes[i];
    slot.active = true;
    slot.x = impact.x + impact.nx * FX.holeOffset;
    slot.y = impact.y + impact.ny * FX.holeOffset;
    slot.z = impact.z + impact.nz * FX.holeOffset;
    slot.nx = impact.nx;
    slot.ny = impact.ny;
    slot.nz = impact.nz;
  }

  function playShot(event) {
    const thin = event.weaponType === "Fucile a pompa";
    const player = event.shooterId === playerId;
    spawnFlash(event.muzzle, player);
    for (const end of event.ends) spawnTracer(event.muzzle, end, thin);
    for (const impact of event.impacts) {
      spawnParticles(impact);
      spawnHole(impact);
    }
  }

  function writeTracer(index, slot, camera) {
    const traveled = Math.min(slot.dist, slot.age * FX.tracerSpeed);
    const head = Math.max(traveled, Math.min(slot.dist, 0.35));
    const length = Math.min(FX.tracerMaxLength, head);
    const tail = Math.max(0, head - length);
    _mid.set(
      slot.ox + slot.dx * (tail + length * 0.5),
      slot.oy + slot.dy * (tail + length * 0.5),
      slot.oz + slot.dz * (tail + length * 0.5)
    );
    _dir.set(slot.dx, slot.dy, slot.dz);
    _quat.setFromUnitVectors(_up, _dir);
    const dist = camera.position.distanceTo(_mid);
    const fov = (camera.fov * Math.PI) / 180;
    const worldPerPixel = (2 * Math.tan(fov / 2) * dist) / Math.max(1, window.innerHeight);
    const pixels = slot.thin ? FX.tracerPixelsShotgun : FX.tracerPixels;
    const thickness = Math.max(0.004, worldPerPixel * pixels * (1 + dist * FX.tracerDistanceGrow));
    const fade = slot.age > slot.life - 0.02 ? Math.max(0.15, (slot.life - slot.age) / 0.02) : 1;
    _scale.set(thickness, thickness, Math.max(0.05, length) * fade);
    _mat.compose(_mid, _quat, _scale);
    tracerMesh.setMatrixAt(index, _mat);
  }

  function update(dt, camera) {
    let tracersOn = false;
    for (let i = 0; i < tracers.length; i++) {
      const slot = tracers[i];
      if (!slot.active) {
        hideInstance(tracerMesh, i);
        continue;
      }
      if (slot.age > slot.life) {
        slot.active = false;
        hideInstance(tracerMesh, i);
        continue;
      }
      tracersOn = true;
      writeTracer(i, slot, camera);
      slot.age += dt;
    }
    tracerMesh.instanceMatrix.needsUpdate = true;
    tracerMesh.visible = tracersOn;

    let particlesOn = false;
    for (let i = 0; i < particles.length; i++) {
      const slot = particles[i];
      if (!slot.active) {
        hideInstance(particleMesh, i);
        continue;
      }
      if (slot.life <= 0) {
        slot.active = false;
        hideInstance(particleMesh, i);
        continue;
      }
      slot.life -= dt;
      slot.vy -= 4 * dt;
      slot.x += slot.vx * dt;
      slot.y += slot.vy * dt;
      slot.z += slot.vz * dt;
      const fade = Math.max(0.05, slot.life / slot.max);
      _pos.set(slot.x, slot.y, slot.z);
      _quat.identity();
      _scale.setScalar(slot.size * fade);
      _mat.compose(_pos, _quat, _scale);
      particleMesh.setMatrixAt(i, _mat);
      particlesOn = true;
    }
    particleMesh.instanceMatrix.needsUpdate = true;
    particleMesh.visible = particlesOn;

    let holesOn = false;
    for (let i = 0; i < holes.length; i++) {
      const slot = holes[i];
      if (!slot.active) {
        hideInstance(holeMesh, i);
        continue;
      }
      _pos.set(slot.x, slot.y, slot.z);
      _dir.set(slot.nx, slot.ny, slot.nz);
      if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, 1);
      else _dir.normalize();
      _quat.setFromUnitVectors(_up, _dir);
      _scale.set(FX.holeSize, FX.holeSize, 1);
      _mat.compose(_pos, _quat, _scale);
      holeMesh.setMatrixAt(i, _mat);
      holesOn = true;
    }
    holeMesh.instanceMatrix.needsUpdate = true;
    holeMesh.visible = holesOn;

    let flashesOn = false;
    for (let i = 0; i < flashes.length; i++) {
      const slot = flashes[i];
      const a = i * 2;
      const b = a + 1;
      if (!slot.active) {
        hideInstance(flashMesh, a);
        hideInstance(flashMesh, b);
        continue;
      }
      if (slot.life <= 0) {
        slot.active = false;
        hideInstance(flashMesh, a);
        hideInstance(flashMesh, b);
        continue;
      }
      const fade = Math.max(0.05, slot.life / FX.muzzleSeconds);
      slot.life -= dt;
      _pos.set(slot.x, slot.y, slot.z);
      _scale.setScalar(slot.scale * fade);
      _quat.setFromEuler(new THREE.Euler(slot.rx, slot.ry, slot.rz));
      _mat.compose(_pos, _quat, _scale);
      flashMesh.setMatrixAt(a, _mat);
      _quat.setFromEuler(new THREE.Euler(slot.rx + Math.PI / 2, slot.ry, slot.rz));
      _mat.compose(_pos, _quat, _scale);
      flashMesh.setMatrixAt(b, _mat);
      flashesOn = true;
    }
    flashMesh.instanceMatrix.needsUpdate = true;
    flashMesh.visible = flashesOn;

    if (playerFlashLife > 0) {
      const fade = Math.max(0.05, playerFlashLife / FX.muzzleSeconds);
      playerFlash.scale.setScalar(playerFlash.userData.baseScale * fade);
      playerFlash.visible = true;
      if (playerLight) playerLight.intensity = FX.muzzleLight * fade;
      playerFlashLife -= dt;
    } else {
      playerFlash.visible = false;
      if (playerLight) playerLight.intensity = 0;
    }
  }

  function stats() {
    return {
      tracers: tracers.filter((s) => s.active).length,
      particles: particles.filter((s) => s.active).length,
      holes: holes.filter((s) => s.active).length,
      flashes: flashes.filter((s) => s.active).length + (playerFlash.visible ? 1 : 0),
    };
  }

  function clear() {
    for (const slot of tracers) slot.active = false;
    for (const slot of particles) slot.active = false;
    for (const slot of holes) slot.active = false;
    for (const slot of flashes) slot.active = false;
    playerFlashLife = 0;
    playerFlash.visible = false;
    if (playerLight) playerLight.intensity = 0;
    holeCursor = 0;
  }

  function dispose() {
    clear();
    for (const mesh of [tracerMesh, particleMesh, holeMesh, flashMesh, playerFlash]) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    if (playerLight) scene.remove(playerLight);
  }

  return { light: playerLight, playShot, update, stats, clear, dispose };
}
