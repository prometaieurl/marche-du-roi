// Les épreuves posées sur la route : portes, pièges, troupes de squelettes, chef de fin.
// Ce fichier fabrique leurs objets 3D ; leurs règles sont appliquées dans main.js.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD, UNITS } from './config.js';
import { models, characters } from './assets.js';

const H = ROAD.half;

// ---------- Portes ----------

// Texte et couleur d'une porte : bleu si elle ajoute, rouge si elle retire, or si elle multiplie.
export function gateLook(gate) {
  if (gate.op === 'mul') return { text: `×${gate.value}`, color: '#d9a52b', edge: '#7a5510' };
  if (gate.value >= 0) return { text: `+${gate.value}`, color: '#2f72d8', edge: '#123a78' };
  return { text: `−${-gate.value}`, color: '#cc3a2c', edge: '#6b130b' };
}

function paintPanel(ctx, gate) {
  const { text, color, edge } = gateLook(gate);
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = edge;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(4, 4, width - 8, height - 8, 22) : ctx.rect(4, 4, width - 8, height - 8);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(12, 12, width - 24, height - 24, 16) : ctx.rect(12, 12, width - 24, height - 24);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(18, 16, width - 36, height * 0.22);
  ctx.font = `900 ${Math.round(height * 0.62)}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(20, 12, 4, 0.85)';
  ctx.strokeText(text, width / 2, height / 2 + 6);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, width / 2, height / 2 + 6);
}

const wood = new THREE.MeshLambertMaterial({ color: 0x7a5230 });
const postGeometry = new THREE.BoxGeometry(0.26, 2.8, 0.26).translate(0, 1.4, 0);
const capGeometry = new THREE.ConeGeometry(0.24, 0.35, 4).rotateY(Math.PI / 4).translate(0, 2.97, 0);
const beamGeometry = new THREE.BoxGeometry(H * 2 + 0.3, 0.22, 0.22).translate(0, 2.68, 0);

// Une rangée de deux portes (gauche, droite) à la position z de l'élément du niveau.
export function buildGates(scene, item) {
  const group = new THREE.Group();
  group.position.z = item.z;
  for (const x of [-H + 0.05, 0, H - 0.05]) {
    const post = new THREE.Mesh(postGeometry, wood);
    const cap = new THREE.Mesh(capGeometry, wood);
    post.position.x = cap.position.x = x;
    post.castShadow = true;
    group.add(post, cap);
  }
  const beam = new THREE.Mesh(beamGeometry, wood);
  beam.castShadow = true;
  group.add(beam);

  const halves = item.gates.map((gate, i) => {
    const x = (i === 0 ? -1 : 1) * H * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 112;
    const ctx = canvas.getContext('2d');
    paintPanel(ctx, gate);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.27), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }));
    panel.position.set(x, 2.05, 0.16);
    // Rideau de lumière qu'on traverse : il prend la couleur de la porte.
    const curtain = new THREE.Mesh(
      new THREE.PlaneGeometry(H - 0.3, 1.6),
      new THREE.MeshBasicMaterial({ color: gateLook(gate).color, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    );
    curtain.position.set(x, 0.82, 0);
    group.add(panel, curtain);
    return { gate, panel, curtain, ctx, texture, pop: 0, shown: gateLook(gate).text, glow: 0 };
  });
  scene.add(group);

  return {
    item,
    group,
    halves,
    passed: false,
    // La porte a changé de chiffre (flèche reçue) : on repeint son panneau.
    refresh(half) {
      const look = gateLook(half.gate);
      half.pop = 1;
      if (look.text === half.shown) return;
      half.shown = look.text;
      paintPanel(half.ctx, half.gate);
      half.texture.needsUpdate = true;
      half.curtain.material.color.set(look.color);
    },
    // L'armée vient de passer : la porte franchie s'illumine, les deux s'effacent.
    cross(index) {
      this.passed = true;
      this.halves[index].glow = 1;
    },
    update(dt) {
      for (const half of this.halves) {
        half.pop = Math.max(0, half.pop - dt * 5);
        half.panel.scale.setScalar(1 + 0.12 * half.pop);
        if (this.passed) {
          half.glow = Math.max(0, half.glow - dt * 1.6);
          half.curtain.material.opacity = Math.max(0, half.curtain.material.opacity - dt * 0.5) + 0.4 * half.glow;
          half.panel.material.opacity = Math.max(0.35, half.panel.material.opacity - dt * 0.8);
        }
      }
    },
    dispose() {
      scene.remove(group);
      for (const half of this.halves) {
        half.texture.dispose();
        half.panel.geometry.dispose();
        half.panel.material.dispose();
        half.curtain.geometry.dispose();
        half.curtain.material.dispose();
      }
    },
  };
}

// ---------- Pièges ----------

const ironMaterial = new THREE.MeshLambertMaterial({ color: 0x3b3633 });
const spikeMaterial = new THREE.MeshLambertMaterial({ color: 0xc9c2b8 });
const SPIKE_CYCLE = 2.2; // secondes : piques sorties la moitié du temps
const BARREL_SPEED = 6.5;
const TRAP_VICTIMS = 7; // soldats dessinés qu'un tonneau, ou une sortie des piques, peut faucher

// Piques qui sortent du sol par intermittence, sur une moitié de la route. Ou tonneaux qui
// dévalent un côté de la route.
export function buildTrap(scene, item) {
  const group = new THREE.Group();
  const side = item.side;
  const width = H - 0.35;
  const centerX = side * (H / 2 + 0.05);
  scene.add(group);

  if (item.trap === 'piques') {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(width, 0.05, 3.4), ironMaterial.clone());
    plate.position.set(centerX, 0.025, item.z);
    plate.receiveShadow = true;
    const cones = [];
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 5; j++) {
        cones.push(new THREE.ConeGeometry(0.09, 0.55, 6).translate(centerX - width / 2 + (i + 0.5) * (width / 6), 0.27, item.z - 1.45 + j * 0.72));
      }
    }
    const spikes = new THREE.Mesh(mergeGeometries(cones), spikeMaterial);
    spikes.castShadow = true;
    for (const cone of cones) cone.dispose();
    group.add(plate, spikes);
    let clock = Math.random() * SPIKE_CYCLE;
    return {
      item,
      dangerous: false,
      budget: 0, // soldats que les piques peuvent encore blesser avant de redescendre
      broken: [],
      update(dt) {
        clock += dt;
        const phase = (clock % SPIKE_CYCLE) / SPIKE_CYCLE;
        // Montée rapide, descente rapide, et un temps de repos entre les deux.
        const out = phase < 0.45 ? Math.min(1, phase * 12) : Math.max(0, 1 - (phase - 0.45) * 12);
        spikes.position.y = -0.58 * (1 - out);
        const rising = out > 0.6 && !this.dangerous;
        this.dangerous = out > 0.6;
        if (rising) this.budget = TRAP_VICTIMS;
        plate.material.color.setRGB(0.23 + 0.35 * out, 0.21, 0.2);
      },
      // Vrai si le soldat à cet endroit se fait transpercer. Chaque sortie des piques ne blesse
      // que les premiers soldats qui passent.
      hits(x, z) {
        if (!this.dangerous || this.budget <= 0 || Math.abs(z - item.z) > 1.7 || Math.abs(x - centerX) > width / 2) return false;
        this.budget -= 1;
        return true;
      },
      dispose() {
        scene.remove(group);
        plate.geometry.dispose();
        plate.material.dispose();
        spikes.geometry.dispose();
      },
    };
  }

  // Tonneaux : trois tonneaux lâchés l'un après l'autre, qui dévalent vers l'armée. Chacun
  // écrase quelques soldats puis éclate.
  const barrels = [0, 1, 2].map((i) => {
    const barrel = models.barrel.clone();
    barrel.scale.setScalar(4.2);
    barrel.traverse((node) => node.isMesh && (node.castShadow = true));
    const holder = new THREE.Group();
    holder.add(barrel);
    barrel.rotation.z = Math.PI / 2; // couché sur le flanc
    barrel.position.set(0.44, 0, 0); // le modèle est debout, centré : on le recentre couché
    holder.position.set(centerX, 0.44, item.z - 12);
    group.add(holder);
    return { holder, barrel, delay: i * 1.1, x: centerX + (i - 1) * 0.85, z: item.z - 12, budget: TRAP_VICTIMS, alive: true };
  });
  let clock = 0;
  return {
    item,
    barrels,
    active: false,
    broken: [], // tonneaux qui viennent d'éclater : main.js en fait voler les éclats
    update(dt) {
      if (!this.active) return;
      clock += dt;
      for (const b of barrels) {
        if (!b.alive) continue;
        const along = Math.max(0, clock - b.delay) * BARREL_SPEED;
        b.z = item.z - 12 + along;
        b.holder.position.set(b.x, 0.44, b.z);
        b.barrel.rotation.x = along / 0.44; // il roule vers l'armée
        if (along > 34) b.alive = b.holder.visible = false; // il a dépassé l'armée
      }
    },
    hits(x, z) {
      if (!this.active) return false;
      const b = barrels.find((barrel) => barrel.alive && clock > barrel.delay && (barrel.x - x) ** 2 + (barrel.z - z) ** 2 < 0.36);
      if (!b) return false;
      b.budget -= 1;
      if (b.budget <= 0) {
        b.alive = b.holder.visible = false;
        this.broken.push({ x: b.x, z: b.z });
      }
      return true;
    },
    dispose() {
      scene.remove(group);
    },
  };
}

// ---------- Troupes de squelettes ----------

const MAX_SHOWN = 260; // squelettes dessinés au plus dans une troupe

// Range une troupe en lignes face à l'armée. wide : toute la largeur, sinon un côté.
export function buildSquad(item, wideRoad = item.wide ?? true) {
  const cols = wideRoad ? (item.kind === 'horde' ? 11 : 9) : 4;
  const left = wideRoad ? -H + 0.45 : item.side > 0 ? 0.45 : -H + 0.45;
  const right = wideRoad ? H - 0.45 : item.side > 0 ? H - 0.45 : -0.45;
  const step = (right - left) / (cols - 1);
  const rowGap = item.kind === 'horde' ? 0.62 : 0.72;
  const units = [];
  // Une très grande horde n'est pas dessinée squelette par squelette : au-delà de MAX_SHOWN,
  // chaque squelette dessiné en vaut plusieurs (il a d'autant plus de points de vie).
  const weight = Math.max(1, item.count / MAX_SHOWN);
  const shown = Math.min(item.count, MAX_SHOWN);
  const brutes = Math.round((item.brute / item.count) * shown);
  // Les brutes marchent en tête, réparties dans les premiers rangs.
  const types = [...Array(brutes).fill('brute'), ...Array(shown - brutes).fill('squelette')];
  types.forEach((type, i) => {
    const row = Math.floor(i / cols);
    const col = i % cols;
    // Un rang incomplet (le dernier, ou une petite troupe) est centré sur sa moitié de route.
    const inRow = Math.min(cols, types.length - row * cols);
    const shift = ((cols - inRow) * step) / 2;
    const jitter = () => (Math.random() - 0.5) * 0.14;
    const hp = UNITS[type].hp * weight;
    units.push({ type, x: left + shift + col * step + jitter(), z: item.z - row * rowGap + jitter(), hp, maxHp: hp, phase: Math.random() * 3, alive: true, flash: 0 });
  });
  return { item, units, left, right, engaged: false, cleared: false, charging: false };
}

// ---------- Chef de fin de niveau ----------

export function buildBoss(scene, item) {
  const character = characters[item.unit];
  const model = cloneSkinned(character.scene);
  const scale = UNITS[item.unit].scale;
  model.scale.setScalar(scale);
  model.position.set(0, 0, item.z);
  scene.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const action = (name, once) => {
    const made = mixer.clipAction(character.clips[name]);
    if (once) {
      made.setLoop(THREE.LoopOnce);
      made.clampWhenFinished = true;
    }
    return made;
  };
  const clips = { idle: action('Idle'), taunt: action('Taunt'), attack: action('1H_Melee_Attack_Chop'), death: action('Death_A', true) };
  clips.idle.play();
  let shown = clips.idle;
  return {
    item,
    model,
    hp: item.hp,
    maxHp: item.hp,
    alive: true,
    engaged: false,
    height: 2.3 * scale,
    show(name) {
      const next = clips[name];
      if (next === shown) return;
      next.reset().fadeIn(0.15).play();
      shown.fadeOut(0.15);
      shown = next;
    },
    update(dt) {
      mixer.update(dt);
    },
    dispose() {
      scene.remove(model);
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    },
  };
}
