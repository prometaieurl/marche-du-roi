// Objets 3D des portes et des chefs. Leurs règles sont appliquées dans main.js.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { FIELD, SOLDIERS } from './config.js';
import { characters } from './assets.js';

const H = FIELD.half;

// ---------- Portes ----------

// Ce qu'affiche une porte : texte principal, sous-titre, couleurs. fog : brouillard de la Dame
// des Marais, qui cache les chiffres.
export function gateLook(gate, fog = false) {
  const hidden = (text) => (fog ? '?' : text);
  switch (gate.op) {
    case 'add': {
      const value = Math.round(gate.value);
      const who = gate.unit ? SOLDIERS[gate.unit].name.toLowerCase() : 'soldats';
      const sub = gate.armored ? `${who} · blindée` : who;
      return value >= 0
        ? { text: hidden(`+${value}`), sub, color: gate.armored ? '#55708f' : '#2f72d8', edge: gate.armored ? '#1f2c3d' : '#123a78' }
        : { text: hidden(`−${-value}`), sub: 'soldats', color: '#cc3a2c', edge: '#6b130b' };
    }
    case 'mul':
      return { text: hidden(`×${gate.value}`), sub: gate.cap ? `jusqu’à +${gate.cap}` : 'toute l’armée', color: '#d9a52b', edge: '#7a5510' };
    case 'div':
      return { text: hidden(`÷${gate.value}`), sub: 'toute l’armée', color: '#8a3bb0', edge: '#3d1250' };
    case 'gamble':
      return { text: '×3 ou ÷2', sub: gate.cap ? `pile ou face · max +${gate.cap}` : 'une chance sur deux', color: '#6b46c1', edge: '#2e1a63', small: true };
    case 'swap':
      return { text: `${SOLDIERS[gate.from].name} →`, sub: `deviennent ${SOLDIERS[gate.to].name.toLowerCase()}`, color: '#1f8f8a', edge: '#0b3d3b', small: true };
    case 'sacrifice':
      return { text: '−25 %', sub: 'mais un sort rechargé', color: '#8c2f39', edge: '#3d0d13' };
    case 'pact':
      return { text: 'Pacte', sub: 'or ×2, ennemis plus rapides', color: '#5c3a8a', edge: '#24123d' };
    case 'loot':
      return { text: hidden(`+${gate.value}`), sub: 'butin pour les tours', color: '#b0782a', edge: '#4d300a' };
    default:
      return { text: '?', sub: '', color: '#555', edge: '#222' };
  }
}

function paintPanel(ctx, look) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  const box = (inset, radius, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(inset, inset, width - inset * 2, height - inset * 2, radius) : ctx.rect(inset, inset, width - inset * 2, height - inset * 2);
    ctx.fill();
  };
  box(4, 22, look.edge);
  box(12, 16, look.color);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(18, 16, width - 36, height * 0.18);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(20, 12, 4, 0.85)';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${look.small ? 40 : 62}px Georgia, "Times New Roman", serif`;
  ctx.lineWidth = 10;
  ctx.strokeText(look.text, width / 2, height * 0.42);
  ctx.fillText(look.text, width / 2, height * 0.42);
  ctx.font = '700 22px Georgia, "Times New Roman", serif';
  ctx.lineWidth = 6;
  ctx.strokeText(look.sub, width / 2, height * 0.79);
  ctx.fillStyle = '#fff3cf';
  ctx.fillText(look.sub, width / 2, height * 0.79);
}

const wood = new THREE.MeshLambertMaterial({ color: 0x7a5230 });
const postGeometry = new THREE.BoxGeometry(0.26, 2.8, 0.26).translate(0, 1.4, 0);
const capGeometry = new THREE.ConeGeometry(0.24, 0.35, 4).rotateY(Math.PI / 4).translate(0, 2.97, 0);
const beamGeometry = new THREE.BoxGeometry(H * 2 + 0.3, 0.22, 0.22).translate(0, 2.68, 0);

// Une rangée de deux portes (gauche, droite) qui descend la route vers l'armée.
export function buildGateRow(scene, gates, z) {
  const group = new THREE.Group();
  group.position.z = z;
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

  const halves = gates.map((gate, i) => {
    const x = (i === 0 ? -1 : 1) * H * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = 288;
    canvas.height = 144;
    const ctx = canvas.getContext('2d');
    const look = gateLook(gate);
    paintPanel(ctx, look);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }));
    panel.position.set(x, 1.95, 0.16);
    // Rideau de lumière qu'on traverse : il prend la couleur de la porte.
    const curtain = new THREE.Mesh(
      new THREE.PlaneGeometry(H - 0.3, 1.4),
      new THREE.MeshBasicMaterial({ color: look.color, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    );
    curtain.position.set(x, 0.7, 0);
    group.add(panel, curtain);
    return { gate, panel, curtain, ctx, texture, pop: 0, shown: '', glow: 0 };
  });
  scene.add(group);

  return {
    group,
    halves,
    z,
    passed: false,
    fade: 1,
    // Repeint les panneaux si leur texte a changé (flèche reçue, brouillard).
    refresh(fog = false) {
      for (const half of this.halves) {
        const look = gateLook(half.gate, fog);
        const shown = `${look.text}|${look.sub}`;
        if (shown === half.shown) continue;
        half.shown = shown;
        paintPanel(half.ctx, look);
        half.texture.needsUpdate = true;
        half.curtain.material.color.set(look.color);
      }
    },
    bump(half) {
      half.pop = 1;
    },
    cross(index) {
      this.passed = true;
      this.halves[index].glow = 1;
    },
    update(dt, speed) {
      this.z += speed * dt;
      group.position.z = this.z;
      for (const half of this.halves) {
        half.pop = Math.max(0, half.pop - dt * 5);
        half.panel.scale.setScalar(1 + 0.12 * half.pop);
      }
      if (this.passed) {
        this.fade = Math.max(0, this.fade - dt * 1.2);
        for (const half of this.halves) {
          half.glow = Math.max(0, half.glow - dt * 1.6);
          half.curtain.material.opacity = 0.26 * this.fade + 0.5 * half.glow;
          half.panel.material.opacity = this.fade;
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

// ---------- Chefs ----------

// Un chef est un personnage entier et animé, plus détaillé que la troupe (il y en a un ou deux
// à la fois). def : ses réglages (MINIBOSSES ou BOSSES).
export function buildBoss(scene, kind, def) {
  const character = characters[kind];
  const model = cloneSkinned(character.scene);
  model.scale.setScalar(def.scale);
  scene.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const action = (name, once) => {
    const made = mixer.clipAction(character.clips[name] ?? character.clips.Idle);
    if (once) {
      made.setLoop(THREE.LoopOnce);
      made.clampWhenFinished = true;
    }
    return made;
  };
  const clips = { walk: action(def.walk), idle: action(def.idle ?? 'Idle'), taunt: action(def.taunt ?? 'Taunt'), attack: action(def.attack ?? '1H_Melee_Attack_Chop'), death: action(def.death ?? 'Death_A', true) };
  clips.walk.timeScale = def.walkSpeed;
  clips.walk.play();
  let shown = clips.walk;
  return {
    model,
    height: 2.3 * def.scale,
    show(name) {
      const next = clips[name];
      if (next === shown) return;
      next.reset().fadeIn(0.2).play();
      shown.fadeOut(0.2);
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
