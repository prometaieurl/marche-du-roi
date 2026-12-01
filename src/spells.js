// Les trois sorts : pluie de flèches, chaîne de foudre, mur de flammes. Leurs réglages sont
// dans config.js (SPELLS) ; main.js gère les jauges et les boutons.
import * as THREE from 'three';
import { FIELD, SPELLS } from './config.js';

const H = FIELD.half;
const MAX_ARROWS = 140;
const ARROW_FLIGHT = 0.35; // secondes de chute d'une flèche
const ARROW_STAY = 0.8; // secondes pendant lesquelles elle reste plantée
const TIP = new THREE.Vector3(0, 0, 1);

// enemies : la liste des ennemis vivants (main.js). hurt(ennemi, dégâts) : blesse un ennemi.
// flash() : éclair blanc sur tout l'écran.
export function createSpells({ scene, fx, enemies, hurt, play, flash, viewDir, arrowGeometry, arrowMaterial }) {
  const timers = [];
  const later = (delay, run) => timers.push({ delay, run });
  const spot = new THREE.Vector3();

  // ---------- Pluie de flèches ----------

  const rain = new THREE.InstancedMesh(arrowGeometry, arrowMaterial, MAX_ARROWS);
  rain.count = 0;
  rain.frustumCulled = false;
  scene.add(rain);
  const arrows = [];
  const arrowSize = new THREE.Vector3(2, 2, 2);
  const matrix = new THREE.Matrix4();

  function dropArrow(x, z) {
    if (arrows.length >= MAX_ARROWS) return;
    const to = new THREE.Vector3(x, 0.12, z);
    const from = new THREE.Vector3(x + (Math.random() - 0.5) * 0.6, 8, z + 4); // elles partent des remparts
    arrows.push({ from, to, quaternion: new THREE.Quaternion().setFromUnitVectors(TIP, to.clone().sub(from).normalize()), t: 0, stay: ARROW_STAY });
  }

  function castRain(power) {
    const { damage, hits } = SPELLS.pluie;
    for (let i = 0; i < hits; i++) {
      const start = 0.1 + i * 0.4;
      later(start, () => {
        play('arrow', { volume: 1.6, rate: 0.85 });
        for (const e of enemies.slice(0, 50)) dropArrow(e.x + (Math.random() - 0.5) * 0.3, e.z + e.speedNow * ARROW_FLIGHT);
        for (let stray = 0; stray < 14; stray++) dropArrow((Math.random() - 0.5) * 2 * H, FIELD.spawn * Math.random() * 0.8);
      });
      later(start + ARROW_FLIGHT, () => {
        for (const e of [...enemies]) hurt(e, (damage * power) / hits, { magic: true });
        fx.shake(0.12);
      });
    }
  }

  // ---------- Chaîne de foudre ----------

  const bolts = [];
  const boltMaterial = (color) =>
    new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const side = new THREE.Vector3();
  const along = new THREE.Vector3();

  function jagged(from, to, into) {
    const steps = Math.max(2, Math.round(from.distanceTo(to) / 0.45));
    for (let i = 0; i < steps; i++) {
      const point = from.clone().lerp(to, i / steps);
      if (i > 0) point.add(spot.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.5, Math.random() - 0.5).multiplyScalar(0.4));
      into.push(point);
    }
  }

  // Ruban plat tourné vers la caméra qui suit une suite de points.
  function ribbon(points, half) {
    const positions = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      side.crossVectors(along.subVectors(b, a), viewDir).normalize().multiplyScalar(half);
      positions.push(
        a.x - side.x, a.y - side.y, a.z - side.z, a.x + side.x, a.y + side.y, a.z + side.z, b.x + side.x, b.y + side.y, b.z + side.z,
        a.x - side.x, a.y - side.y, a.z - side.z, b.x + side.x, b.y + side.y, b.z + side.z, b.x - side.x, b.y - side.y, b.z - side.z,
      );
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return geometry;
  }

  function drawBolt(path) {
    const points = [];
    for (let i = 0; i < path.length - 1; i++) jagged(path[i], path[i + 1], points);
    points.push(path[path.length - 1]);
    const meshes = [new THREE.Mesh(ribbon(points, 0.2), boltMaterial(0x6fb0ff)), new THREE.Mesh(ribbon(points, 0.06), boltMaterial(0xffffff))];
    for (const mesh of meshes) {
      mesh.frustumCulled = false;
      mesh.renderOrder = 20;
      scene.add(mesh);
    }
    bolts.push({ meshes, life: 0.4 });
  }

  function removeBolt(bolt) {
    for (const mesh of bolt.meshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  function castBolt(power) {
    const { damage, jumps, fade, stun } = SPELLS.foudre;
    const strongest = [...enemies].sort((a, b) => b.hp - a.hp).slice(0, jumps);
    if (strongest.length === 0) return;
    const chain = [strongest.shift()];
    while (strongest.length > 0) {
      const last = chain[chain.length - 1];
      strongest.sort((a, b) => (a.x - last.x) ** 2 + (a.z - last.z) ** 2 - ((b.x - last.x) ** 2 + (b.z - last.z) ** 2));
      chain.push(strongest.shift());
    }
    const path = chain.map((e) => new THREE.Vector3(e.x, e.height * 0.6, e.z));
    path.unshift(new THREE.Vector3(path[0].x - 1, 12, path[0].z - 3));
    let force = damage * power;
    chain.forEach((e, i) => {
      e.stun = Math.max(e.stun, e.boss ? stun / 2 : stun);
      hurt(e, force, { magic: true });
      force *= fade;
      fx.burst(path[i + 1], 10, { hue: 0xcfe6ff, from: 0.2, to: 0.03, life: 0.45, speed: 2.4, up: 1.2, lit: 1, spread: 0.2 });
    });
    drawBolt(path);
    later(0.1, () => drawBolt(path));
    later(0.22, () => drawBolt(path));
    flash();
    fx.shake(0.6);
    play('thunder');
  }

  // ---------- Mur de flammes ----------

  const flameMaterial = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const flameStrip = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, 1.6).rotateX(-Math.PI / 2), flameMaterial);
  flameStrip.position.set(0, 0.05, SPELLS.flammes.at);
  scene.add(flameStrip);
  const wall = { time: 0, power: 0, spark: 0 };

  function castFlames(power) {
    wall.time = SPELLS.flammes.time;
    wall.power = power;
    play('fire', { volume: 2, rate: 0.7 });
    fx.shake(0.2);
  }

  const CAST = { pluie: castRain, foudre: castBolt, flammes: castFlames };

  return {
    // Déclenche un sort ; power multiplie ses dégâts (résistance des ennemis, grimoire).
    cast: (id, power) => CAST[id](power),
    // Le mur de flammes est-il allumé à cet endroit ? (main.js ralentit les ennemis qui y sont)
    burning: (z) => wall.time > 0 && Math.abs(z - SPELLS.flammes.at) < 0.9,

    update(dt) {
      for (const timer of [...timers]) {
        timer.delay -= dt;
        if (timer.delay > 0) continue;
        timers.splice(timers.indexOf(timer), 1);
        timer.run();
      }
      if (wall.time > 0) {
        wall.time -= dt;
        for (const e of [...enemies]) if (Math.abs(e.z - SPELLS.flammes.at) < 0.9) hurt(e, SPELLS.flammes.damage * wall.power * dt, { magic: true, quiet: true });
      }
    },

    // Partie visible, une fois par image.
    animate(dt) {
      for (let i = arrows.length - 1; i >= 0; i--) {
        const arrow = arrows[i];
        if (arrow.t < 1) {
          arrow.t = Math.min(1, arrow.t + dt / ARROW_FLIGHT);
          if (arrow.t === 1) fx.emit({ x: arrow.to.x, y: 0.1, z: arrow.to.z, vy: 0.5, life: 0.4, from: 0.14, to: 0.36, hue: 0xd8c8a0, alpha: 0.45 });
        } else if ((arrow.stay -= dt) <= 0) arrows.splice(i, 1);
      }
      rain.count = arrows.length;
      arrows.forEach((arrow, i) => rain.setMatrixAt(i, matrix.compose(spot.lerpVectors(arrow.from, arrow.to, arrow.t), arrow.quaternion, arrowSize)));
      rain.instanceMatrix.needsUpdate = true;

      for (let i = bolts.length - 1; i >= 0; i--) {
        const bolt = bolts[i];
        bolt.life -= dt;
        if (bolt.life <= 0) {
          removeBolt(bolt);
          bolts.splice(i, 1);
          continue;
        }
        const glow = bolt.life > 0.2 ? 0.55 + Math.random() * 0.45 : bolt.life / 0.2;
        bolt.meshes[0].material.opacity = glow * 0.55;
        bolt.meshes[1].material.opacity = glow;
      }

      const lit = wall.time > 0 ? Math.min(1, wall.time / 0.6, (SPELLS.flammes.time - wall.time) / 0.3) : 0;
      flameMaterial.opacity = lit * (0.45 + 0.15 * Math.random());
      wall.spark -= dt;
      if (lit > 0 && wall.spark <= 0) {
        wall.spark = 0.03;
        for (let i = 0; i < 3; i++) {
          fx.emit({ x: (Math.random() - 0.5) * 2 * H, y: 0.15, z: SPELLS.flammes.at + (Math.random() - 0.5) * 1.2, vy: 1.6 + Math.random(), life: 0.7, from: 0.45, to: 0.1, hue: Math.random() < 0.5 ? 0xff7a2a : 0xffc04a, alpha: 0.9, lit: 1 });
        }
      }
    },

    clear() {
      timers.length = 0;
      arrows.length = 0;
      rain.count = 0;
      for (const bolt of bolts) removeBolt(bolt);
      bolts.length = 0;
      wall.time = 0;
    },
  };
}
