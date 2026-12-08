// Tours de défense : on les bâtit pendant la bataille, avec le butin, sur les bastions de
// pierre au bord de la route. Leurs réglages sont dans config.js (TOWERS, SLOTS) ; main.js
// gère le butin et les boutons.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FIELD, TOWERS, SLOTS, TOWER_SELL } from './config.js';
import { models } from './assets.js';

const H = FIELD.half;
const DEPTH = 34; // les bastions sont des tours qui montent du fond du gouffre (voir world.js)
export const BASTION_X = H + 1.3; // distance des bastions au milieu de la route
const SCALE = 0.95;
const MAX_STONES = 24;

// ---------- Pièces communes ----------

const stone = new THREE.MeshLambertMaterial({ color: 0x9a907e });
const wood = new THREE.MeshLambertMaterial({ color: 0x7a5230 });
const darkWood = new THREE.MeshLambertMaterial({ color: 0x4e3420 });
const iron = new THREE.MeshLambertMaterial({ color: 0x5b5f66 });

// Bastion : une haute colonne de pierre crénelée qui monte du gouffre jusqu'au niveau de la
// chaussée, reliée au parapet par une petite passerelle (côté -1 : à gauche, 1 : à droite).
function bastionGeometry(side) {
  const parts = [
    new THREE.CylinderGeometry(1.08, 0.8, DEPTH, 10, 1, true).translate(0, 0.14 - DEPTH / 2, 0),
    new THREE.CylinderGeometry(1.08, 1.08, 0.01, 10).translate(0, 0.14, 0),
    new THREE.CylinderGeometry(1.22, 1.05, 0.5, 10).translate(0, -0.2, 0),
    new THREE.BoxGeometry(BASTION_X - H, 0.3, 0.9).translate((-side * (BASTION_X - H)) / 2, -0.01, 0),
  ];
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    if (Math.cos(angle) * -side > 0.8) continue; // l'entrée, du côté de la passerelle
    parts.push(new THREE.BoxGeometry(0.26, 0.22, 0.2).rotateY(-angle).translate(Math.cos(angle) * 0.98, 0.25, Math.sin(angle) * 0.98));
  }
  return mergeGeometries(parts.map((p) => p.toNonIndexed()));
}
const bastionShapes = { [-1]: bastionGeometry(-1), 1: bastionGeometry(1) };
const ringGeometry = new THREE.RingGeometry(0.5, 0.7, 32).rotateX(-Math.PI / 2);
const frostGeometry = new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2);

// Baliste : une grande arbalète sur pivot, faite de quelques poutres.
function ballista() {
  const pivot = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.5, 8).translate(0, 0.25, 0), darkWood);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 1.3).translate(0, 0.55, 0.05), wood);
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.12).translate(side * 0.37, 0, 0), darkWood);
    arm.position.set(0, 0.6, -0.5);
    arm.rotation.y = side * 0.35;
    return arm;
  });
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 6).rotateX(Math.PI / 2).translate(0, 0.66, -0.05), iron);
  for (const mesh of [post, stock, ...arms, bolt]) mesh.castShadow = true;
  pivot.add(post, stock, ...arms, bolt);
  return pivot;
}

// Une tour, d'après sa sorte et son niveau (0, 1, 2).
function makeTower(type, level) {
  const def = TOWERS[type];
  const group = new THREE.Group();
  const body = models[level >= 1 && def.upgraded ? def.upgraded : def.model].clone();
  body.traverse((node) => {
    if (node.isMesh) node.castShadow = node.receiveShadow = true;
  });
  group.add(body);
  const top = new THREE.Box3().setFromObject(body).max.y;
  let crystal = null;
  let aim = null;
  if (def.crystal) {
    crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshLambertMaterial({ color: def.tint, emissive: 0x4f8fd8, emissiveIntensity: 0.6 + 0.3 * level, transparent: true, opacity: 0.92 }),
    );
    crystal.scale.set(1, 1.6, 1);
    crystal.position.y = top + 0.55;
    crystal.castShadow = true;
    group.add(crystal);
  }
  if (def.crossbow) {
    aim = ballista();
    aim.position.y = top - 0.05;
    group.add(aim);
  }
  if (level >= 1) {
    for (let i = 0; i < level; i++) {
      const flag = models.flag_blue.clone();
      flag.scale.setScalar(1.6);
      flag.position.set((i === 0 ? -1 : 1) * 0.42, top - 0.25, 0.25);
      group.add(flag);
    }
  }
  group.scale.setScalar(SCALE * (1 + 0.08 * level));
  return { group, crystal, aim, top: top * SCALE * (1 + 0.08 * level) };
}

// inSight(e) : l'ennemi est-il visible à l'écran ? power() : résistance des ennemis du niveau
// (les dégâts des tours suivent). fireArrow(from, target, damage, options) : tire une flèche
// (main.js la fait voler). quiet() : partie simulée, sans effets.
export function createTowers({ scene, fx, enemies, hurt, inSight, power, fireArrow, play, quiet }) {
  const slots = SLOTS.map(([side, z], index) => {
    const x = side * BASTION_X;
    const bastion = new THREE.Mesh(bastionShapes[side], stone);
    bastion.position.set(x, 0, z);
    bastion.castShadow = bastion.receiveShadow = true;
    const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ color: 0xffd86a, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
    ring.position.set(x, 0.16, z);
    scene.add(bastion, ring);
    return { index, side, x, z, ring, tower: null };
  });

  const stoneMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.24, 0), new THREE.MeshLambertMaterial({ color: 0x8b8378 }), MAX_STONES);
  stoneMesh.count = 0;
  stoneMesh.frustumCulled = false;
  stoneMesh.castShadow = true;
  scene.add(stoneMesh);
  const stones = []; // pierres de trébuchet en vol : { from, to, t, duration, damage, splash }
  const frosts = []; // anneaux de givre : { mesh, life, range }

  const distance2 = (slot, e) => (e.x - slot.x) ** 2 + (e.z - slot.z) ** 2;
  const stats = (tower) => TOWERS[tower.type].levels[tower.level];

  function place(slot, type, level) {
    if (slot.tower) scene.remove(slot.tower.group);
    const made = makeTower(type, level);
    made.group.position.set(slot.x, 0.14, slot.z);
    made.group.rotation.y = slot.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(made.group);
    const previous = slot.tower;
    slot.tower = { type, level, spent: (previous?.spent ?? 0) + TOWERS[type].levels[level].cost, cooldown: previous?.cooldown ?? 0.5, ...made };
    // La baliste vise elle-même : son pivot ne doit pas tourner avec la tour.
    if (made.aim) made.aim.rotation.y = -made.group.rotation.y;
    slot.ring.visible = false;
    if (!quiet()) {
      fx.burst({ x: slot.x, y: 0.6, z: slot.z }, 18, { hue: 0xd8c8a0, from: 0.3, to: 0.8, life: 0.8, speed: 1.6, up: 1.2, drag: 2.5, alpha: 0.6, spread: 0.8 });
      play('build', { volume: 0.8 });
    }
  }

  // ---------- Choix des cibles ----------

  function pick(slot, tower, s) {
    let target = null;
    let best = -Infinity;
    for (const e of enemies) {
      if (!inSight(e)) continue;
      const d2 = distance2(slot, e);
      if (d2 > s.range * s.range || (s.minRange && d2 < s.minRange * s.minRange)) continue;
      let score;
      if (tower.type === 'baliste') score = (e.boss ? 1000 : 0) + e.hp;
      else if (tower.type === 'trebuchet') {
        score = 0;
        for (const o of enemies) if ((o.x - e.x) ** 2 + (o.z - e.z) ** 2 <= s.splash * s.splash) score += o.boss ? 3 : 1;
      } else score = e.z + (e.state === 'wall' ? 18 : 0) + (e.def.blast ? 14 : 0) + (e.def.ghost ? 8 : 0);
      if (score > best) {
        best = score;
        target = e;
      }
    }
    return target;
  }

  function fire(slot, tower, s, target) {
    const damage = s.damage * power();
    const top = { x: slot.x, y: tower.top + 0.3, z: slot.z };
    switch (tower.type) {
      case 'archers':
        fireArrow(top, target, damage, { range: s.range + 4 });
        break;
      case 'baliste':
        fireArrow(top, target, damage, { range: s.range + 6, pierce: 99, bolt: true, speed: 34 });
        if (tower.aim) tower.aim.rotation.y = Math.atan2(-(target.x - slot.x), -(target.z - slot.z)) - tower.group.rotation.y;
        if (!quiet()) play('arrow', { rate: 0.55, volume: 1.2 });
        break;
      case 'trebuchet': {
        const duration = 1.3;
        const to = new THREE.Vector3(target.x, 0.2, Math.min(FIELD.wall - 0.5, target.z + target.speedNow * duration));
        if (stones.length < MAX_STONES) stones.push({ from: new THREE.Vector3(slot.x, tower.top + 0.2, slot.z), to, t: 0, duration, damage, splash: s.splash });
        if (!quiet()) play('catapult', { volume: 0.9 });
        break;
      }
      case 'givre': {
        for (const e of enemies) {
          if (distance2(slot, e) > s.range * s.range) continue;
          e.chill = 1.6;
          e.chillFactor = Math.min(e.chillFactor ?? 1, s.slow);
          if (inSight(e)) hurt(e, damage, { magic: true, quiet: true });
        }
        if (!quiet()) {
          const mesh = new THREE.Mesh(frostGeometry, new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false }));
          mesh.position.set(slot.x, 0.12, slot.z);
          scene.add(mesh);
          frosts.push({ mesh, life: 1, range: s.range });
          play('frost', { volume: 0.35 });
        }
        break;
      }
    }
  }

  return {
    slots,
    // Coût du prochain niveau de la tour d'un bastion (null : niveau maximal ou bastion vide).
    nextCost(index) {
      const tower = slots[index].tower;
      if (!tower) return null;
      const next = TOWERS[tower.type].levels[tower.level + 1];
      return next ? next.cost : null;
    },
    refund: (index) => Math.round((slots[index].tower?.spent ?? 0) * TOWER_SELL),
    build(index, type) {
      place(slots[index], type, 0);
    },
    upgrade(index) {
      const tower = slots[index].tower;
      place(slots[index], tower.type, tower.level + 1);
    },
    sell(index) {
      const slot = slots[index];
      const back = this.refund(index);
      scene.remove(slot.tower.group);
      slot.tower = null;
      slot.ring.visible = true;
      if (!quiet()) fx.burst({ x: slot.x, y: 0.6, z: slot.z }, 14, { hue: 0x8a8070, from: 0.3, to: 0.9, life: 0.8, speed: 1.4, up: 1, drag: 2.5, alpha: 0.6, spread: 0.8 });
      return back;
    },

    update(dt) {
      for (const slot of slots) {
        const tower = slot.tower;
        if (!tower) continue;
        tower.cooldown -= dt;
        if (tower.cooldown > 0) continue;
        const s = stats(tower);
        const target = pick(slot, tower, s);
        if (!target) {
          tower.cooldown = 0.2;
          continue;
        }
        tower.cooldown = s.fire;
        fire(slot, tower, s, target);
      }
      for (let i = stones.length - 1; i >= 0; i--) {
        const stoneShot = stones[i];
        stoneShot.t += dt / stoneShot.duration;
        if (stoneShot.t < 1) continue;
        stones.splice(i, 1);
        for (const e of [...enemies]) if ((e.x - stoneShot.to.x) ** 2 + (e.z - stoneShot.to.z) ** 2 <= stoneShot.splash ** 2) hurt(e, stoneShot.damage, { magic: true, from: stoneShot.to });
        if (!quiet()) {
          fx.burst(stoneShot.to, 16, { hue: 0x7d7468, from: 0.3, to: 0.9, life: 0.8, speed: 2.4, up: 1.6, drag: 2.5, alpha: 0.7, spread: 0.6 });
          fx.shake(0.15);
          play('impact', { volume: 0.5, rate: 0.9 });
        }
      }
    },

    // Partie visible, une fois par image. clock : heure du jeu. affordable(index) : le butin
    // suffit-il pour bâtir ici ?
    animate(dt, clock, affordable) {
      const matrix = new THREE.Matrix4();
      const spot = new THREE.Vector3();
      const turn = new THREE.Quaternion();
      const size = new THREE.Vector3(1, 1, 1);
      stoneMesh.count = stones.length;
      stones.forEach((s, i) => {
        spot.lerpVectors(s.from, s.to, s.t);
        spot.y += Math.sin(Math.PI * s.t) * 6;
        stoneMesh.setMatrixAt(i, matrix.compose(spot, turn, size));
      });
      stoneMesh.instanceMatrix.needsUpdate = true;
      for (let i = frosts.length - 1; i >= 0; i--) {
        const frost = frosts[i];
        frost.life -= dt * 1.6;
        if (frost.life <= 0) {
          scene.remove(frost.mesh);
          frost.mesh.material.dispose();
          frosts.splice(i, 1);
          continue;
        }
        frost.mesh.scale.setScalar(frost.range * (1 - frost.life * 0.8));
        frost.mesh.material.opacity = 0.7 * frost.life;
      }
      for (const slot of slots) {
        if (slot.tower?.crystal) {
          slot.tower.crystal.rotation.y += dt * 1.5;
          slot.tower.crystal.position.y = slot.tower.top / (SCALE * (1 + 0.08 * slot.tower.level)) + 0.55 + Math.sin(clock * 2 + slot.index) * 0.08;
        }
        if (!slot.tower) slot.ring.material.opacity = affordable(slot.index) ? 0.45 + 0.35 * Math.sin(clock * 4) : 0.18;
      }
    },

    clear() {
      for (const slot of slots) {
        if (slot.tower) scene.remove(slot.tower.group);
        slot.tower = null;
        slot.ring.visible = true;
      }
      stones.length = 0;
      stoneMesh.count = 0;
      for (const frost of frosts) {
        scene.remove(frost.mesh);
        frost.mesh.material.dispose();
      }
      frosts.length = 0;
    },
  };
}
