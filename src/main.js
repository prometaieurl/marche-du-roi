// La Marche du Roi : l'armée avance seule sur la route ; le joueur la dirige du doigt pour
// franchir les bonnes portes, éviter les pièges et écraser les troupes de squelettes.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import './style.css';
import { ROAD, ARMY, ARROWS, BATTLE, UNITS, UPGRADES, upgradeValue, upgradeCost, REWARD, STORY, makeLevel, applyGate } from './config.js';
import { loadAssets, characters } from './assets.js';
import { createCrowd } from './crowd.js';
import { buildWorld, DECOR_MODELS } from './world.js';
import { buildGates, buildTrap, buildSquad, buildBoss } from './level.js';
import { createFx } from './fx.js';
import { play, blip, tickAudio, isMuted, setMuted, setSilent } from './audio.js';

const H = ROAD.half;
const $ = (id) => document.getElementById(id);
const ui = {
  canvas: $('game'),
  levelLabel: $('level-label'),
  regionLabel: $('region-label'),
  gold: $('gold'),
  mute: $('mute'),
  progress: $('progress'),
  progressFill: $('progress-fill'),
  badges: $('badges'),
  hint: $('hint'),
  toast: $('toast'),
  banner: $('banner'),
  bannerTitle: $('banner-title'),
  bannerSub: $('banner-sub'),
  flash: $('flash'),
  menu: $('menu'),
  menuTitle: $('menu-title'),
  menuText: $('menu-text'),
  go: $('go'),
  upgrades: $('upgrades'),
  story: $('story'),
  end: $('end'),
  endTitle: $('end-title'),
  endText: $('end-text'),
  endGold: $('end-gold'),
  next: $('next'),
  loading: $('loading'),
};

// ---------- Sauvegarde : niveau atteint, or, améliorations ----------

const SAVE_KEY = 'marche-du-roi';
const save = { level: 1, gold: 0, retries: {}, upgrades: Object.fromEntries(Object.keys(UPGRADES).map((id) => [id, 0])) };
try {
  const stored = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (stored?.level) Object.assign(save, stored, { upgrades: { ...save.upgrades, ...stored.upgrades } });
} catch {
  // rien d'enregistré, ou stockage indisponible (navigation privée) : on part de zéro
}
function store() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // stockage indisponible : la progression ne sera simplement pas retenue
  }
}
const power = (id) => upgradeValue(id, save.upgrades[id]);

// ---------- Scène, caméra, lumières ----------

const SKY = 0xbcd6e0;
const renderer = new THREE.WebGLRenderer({ canvas: ui.canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 34, 82);

const FOV = 50;
const PITCH = THREE.MathUtils.degToRad(44); // angle de la caméra au-dessus de l'horizon
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 95);

scene.add(new THREE.HemisphereLight(0xdcebff, 0x6f7c48, 1.35));
const sun = new THREE.DirectionalLight(0xffe2b8, 2.9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 22, bottom: -22, near: 1, far: 70 });
scene.add(sun, sun.target);

try {
  await loadAssets(DECOR_MODELS);
} catch (error) {
  ui.loading.textContent = 'Impossible de charger les modèles du jeu.';
  throw error;
}

// Foules animées : soldats et archères de l'armée, squelettes et brutes ennemis.
const crowd = await createCrowd(scene, {
  soldat: { character: characters.soldat, capacity: ARMY.shown, triangles: 1100, clips: { run: ['Running_A', 8] } },
  archer: { character: characters.archer, capacity: ARMY.shown, triangles: 1000, clips: { run: ['Running_A', 8] } },
  squelette: { character: characters.squelette, capacity: 420, triangles: 900, clips: { idle: ['Idle', 6], run: ['Running_A', 8] } },
  brute: { character: characters.brute, capacity: 140, triangles: 1100, clips: { idle: ['Idle', 6], run: ['Running_A', 8] } },
});
const fx = createFx(scene, camera);

// ---------- Le capitaine (le roi à la tête de son armée) ----------

const captain = (() => {
  const model = cloneSkinned(characters.capitaine.scene);
  model.scale.setScalar(UNITS.capitaine.scale);
  scene.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const clip = (name, once) => {
    const action = mixer.clipAction(characters.capitaine.clips[name]);
    if (once) {
      action.setLoop(THREE.LoopOnce);
      action.clampWhenFinished = true;
    }
    return action;
  };
  const clips = { idle: clip('Idle'), run: clip('Running_A'), fight: clip('1H_Melee_Attack_Chop'), cheer: clip('Cheer'), death: clip('Death_A', true) };
  let shown = clips.idle;
  shown.play();
  return {
    model,
    show(name) {
      const next = clips[name];
      if (next === shown) return;
      next.reset().fadeIn(0.15).play();
      shown.fadeOut(0.15);
      shown = next;
    },
    update: (dt) => mixer.update(dt),
  };
})();

// ---------- Flèches ----------

const arrowGeometry = mergeGeometries([
  new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5).rotateX(Math.PI / 2),
  new THREE.ConeGeometry(0.055, 0.15, 6).rotateX(Math.PI / 2).translate(0, 0, 0.31),
  new THREE.BoxGeometry(0.13, 0.01, 0.14).translate(0, 0, -0.22),
  new THREE.BoxGeometry(0.01, 0.13, 0.14).translate(0, 0, -0.22),
]);
const MAX_ARROWS = 90;
const arrowMesh = new THREE.InstancedMesh(arrowGeometry, new THREE.MeshLambertMaterial({ color: 0xf6ead0 }), MAX_ARROWS);
arrowMesh.count = 0;
arrowMesh.frustumCulled = false;
scene.add(arrowMesh);
const arrows = [];

// ---------- État de la partie ----------

// phase : 'menu', 'intro' (annonce du niveau), 'run' (la marche), 'won', 'lost'.
// count : taille de l'armée, capitaine compris. x / target : position du capitaine en travers
// de la route et l'endroit où le doigt l'envoie. z : position de la tête de l'armée.
// battle : la troupe ou le chef qu'on affronte en ce moment (null hors combat).
const game = { phase: 'menu', count: 1, x: 0, target: 0, z: 0, speed: 0, battle: null, kills: 0, arrowBank: 0, killBank: 0, lossBank: 0, timer: 0, clock: 0, quiet: false };
let run = null; // tout ce qui est propre au niveau en cours (décor, portes, ennemis)
const units = []; // soldats dessinés : { kind, x, z, phase, grow }

// Places des soldats dans la troupe : en spirale autour du centre, comme les graines d'un
// tournesol, ce qui donne un groupe serré et naturel.
const SLOTS = Array.from({ length: ARMY.shown }, (_, i) => {
  const r = ARMY.spacing * Math.sqrt(i + 0.6);
  const angle = i * 2.399963;
  return { x: r * Math.cos(angle), z: r * Math.sin(angle) };
});

const playing = () => game.phase === 'run';
const shownTarget = () => Math.max(0, Math.min(game.count - 1, ARMY.shown));

// ---------- Interface ----------

function setGold() {
  ui.gold.textContent = save.gold.toLocaleString('fr-FR');
}

let toastTimer = 0;
function toast(text) {
  ui.toast.textContent = text;
  ui.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (ui.toast.hidden = true), 1600);
}

function banner(title, sub = '') {
  ui.bannerTitle.textContent = title;
  ui.bannerSub.textContent = sub;
  ui.banner.classList.remove('show');
  void ui.banner.offsetWidth; // relance l'animation
  ui.banner.classList.add('show');
}

function flashRed() {
  ui.flash.classList.remove('show');
  void ui.flash.offsetWidth;
  ui.flash.classList.add('show');
}

// Écran entre deux batailles : le prochain niveau et les améliorations.
function showMenu() {
  game.phase = 'menu';
  const level = makeLevel(save.level, save.retries[save.level] ?? 0);
  ui.menuTitle.textContent = level.name;
  ui.menuText.textContent = `Niveau ${save.level}. ${level.text}${level.retries > 0 ? ' La dernière bataille a coûté des troupes à l’ennemi : il est moins nombreux.' : ''}`;
  ui.story.textContent = save.level === 1 ? STORY : '';
  ui.levelLabel.textContent = `Niveau ${save.level}`;
  ui.regionLabel.textContent = level.name;
  ui.upgrades.innerHTML = '';
  for (const [id, def] of Object.entries(UPGRADES)) {
    const levelNow = save.upgrades[id];
    const cost = upgradeCost(id, levelNow);
    const maxed = levelNow >= def.max;
    const card = document.createElement('div');
    card.className = 'upgrade';
    card.innerHTML = `
      <span class="upgrade-name">${def.name}</span>
      <span class="upgrade-level">Niveau ${levelNow}${maxed ? ' (max)' : ''}</span>
      <span class="upgrade-text">${def.text(upgradeValue(id, levelNow))}</span>
      <button type="button" ${maxed || save.gold < cost ? 'disabled' : ''}>${maxed ? 'Max' : `<i class="coin"></i>${cost}`}</button>`;
    card.querySelector('button').addEventListener('click', () => buy(id));
    ui.upgrades.append(card);
  }
  setGold();
  ui.end.hidden = true;
  ui.menu.hidden = false;
  ui.progress.hidden = true;
  ui.hint.hidden = true;
}

function buy(id) {
  const cost = upgradeCost(id, save.upgrades[id]);
  if (save.gold < cost || save.upgrades[id] >= UPGRADES[id].max) return;
  save.gold -= cost;
  save.upgrades[id] += 1;
  store();
  play('coins', { volume: 1.2 });
  showMenu();
}

// ---------- Niveau ----------

function clearLevel() {
  if (!run) return;
  run.world.dispose();
  for (const row of run.rows) row.dispose();
  for (const trap of run.traps) trap.dispose();
  run.boss.dispose();
  run = null;
}

// withWorld : false pour les parties simulées des tests, qui n'ont pas besoin du décor.
function startLevel(withWorld = true) {
  clearLevel();
  const level = makeLevel(save.level, save.retries[save.level] ?? 0);
  const world = withWorld ? buildWorld(scene, level) : { dispose() {} };
  const rows = level.items.filter((item) => item.kind === 'gates').map((item) => buildGates(scene, item));
  const traps = level.items.filter((item) => item.kind === 'trap').map((item) => buildTrap(scene, item));
  const squads = level.items.filter((item) => item.kind === 'squad' || item.kind === 'horde').map((item) => buildSquad(item, item.kind === 'horde' || item.wide));
  const boss = buildBoss(scene, level.items.find((item) => item.kind === 'boss'));
  run = { level, world, rows, traps, squads, boss, horde: squads[squads.length - 1], bossSeen: false, endTimer: 0, reward: 0 };

  Object.assign(game, { phase: 'intro', count: 1 + power('recrues'), x: 0, target: 0, z: 0, speed: 0, battle: null, kills: 0, arrowBank: 0, killBank: 0, lossBank: 0, timer: 1.6 });
  units.length = 0;
  syncUnits({ x: 0, z: 3 }, true);
  for (const p of arrows) p.dead = true;
  arrows.length = 0;
  fx.clear();
  captain.model.visible = true;
  captain.show('idle');
  ui.menu.hidden = true;
  ui.end.hidden = true;
  ui.progress.hidden = false;
  ui.levelLabel.textContent = `Niveau ${level.n}`;
  ui.regionLabel.textContent = level.name;
  ui.hint.hidden = save.level > 2;
  banner(`Niveau ${level.n}`, level.name);
  play('horn', { vary: 0.02 });
}

// ---------- Armée ----------

// Ajuste le nombre de soldats dessinés à la taille de l'armée. Les nouveaux arrivent depuis
// `from` (la porte franchie) ; quand il en faut moins, on retire ceux de devant en combat,
// ceux du fond sinon.
function syncUnits(from = null, instant = false) {
  const wanted = shownTarget();
  while (units.length < wanted) {
    const i = units.length;
    units.push({
      kind: i % 3 === 1 ? 'archer' : 'soldat',
      x: (from?.x ?? game.x) + (Math.random() - 0.5) * 1.2,
      z: (from?.z ?? game.z + 2) + (Math.random() - 0.5) * 1.2,
      phase: Math.random() * 2,
      grow: instant ? 1 : 0,
    });
  }
  while (units.length > wanted) removeUnit(game.battle ? frontUnit() : units.length - 1);
}

// Index du soldat le plus avancé (celui qui tombe le premier au contact).
function frontUnit() {
  let best = 0;
  for (let i = 1; i < units.length; i++) if (units[i].z < units[best].z) best = i;
  return best;
}

function removeUnit(index, effect = true) {
  const unit = units[index];
  units.splice(index, 1);
  if (effect && !game.quiet) fx.burst({ x: unit.x, y: 0.4, z: unit.z }, 4, { hue: 0xd8c8a0, from: 0.2, to: 0.5, life: 0.5, speed: 1.2, up: 0.6, drag: 3, alpha: 0.6, spread: 0.3 });
}

// Pertes : `amount` soldats tombent (le capitaine est le dernier).
function lose(amount) {
  game.count = Math.max(0, game.count - amount);
  syncUnits();
  if (game.count === 0) defeat();
}

// Le soldat dessiné numéro `index` est pris dans un piège : il représente plusieurs soldats
// quand l'armée est plus grande que ce qu'on dessine.
function trapUnit(index) {
  const weight = Math.max(1, (game.count - 1) / Math.max(1, units.length));
  game.lossBank += weight;
  const lost = Math.floor(game.lossBank);
  game.lossBank -= lost;
  const unit = units[index];
  removeUnit(index);
  if (!game.quiet) fx.burst({ x: unit.x, y: 0.5, z: unit.z }, 6, { hue: 0xff6a4a, from: 0.14, to: 0.04, life: 0.4, speed: 1.6, up: 1.2, lit: 1, spread: 0.2 });
  game.count = Math.max(1, game.count - lost);
  syncUnits({ x: game.x, z: game.z + 4 });
}

// Où chaque soldat doit se tenir : la troupe suit le capitaine ; trop large, elle s'allonge
// en colonne derrière lui, et se tasse contre le muret si elle le touche.
function formation(dt) {
  const n = units.length;
  const reach = ARMY.spacing * Math.sqrt(n + 0.6);
  const room = H - 0.4;
  const squeeze = Math.min(1, ARMY.width / Math.max(0.01, reach));
  const stretch = 1 / squeeze;
  const centerZ = game.z + 0.8 + reach * stretch * 0.85;
  const follow = Math.min(1, dt * 7);
  for (let i = 0; i < n; i++) {
    const unit = units[i];
    const slot = SLOTS[i];
    const tx = Math.max(-room, Math.min(room, game.x + slot.x * squeeze));
    const tz = centerZ + slot.z * stretch * 0.85;
    unit.z -= game.speed * dt; // ils marchent au même pas que le capitaine
    unit.x += (tx - unit.x) * follow;
    unit.z += (tz - unit.z) * follow;
    unit.grow = Math.min(1, unit.grow + dt * 3);
  }
}

// Étendue de l'armée en travers de la route.
function armySpan() {
  let low = game.x - 0.35;
  let high = game.x + 0.35;
  for (const unit of units) {
    low = Math.min(low, unit.x - 0.25);
    high = Math.max(high, unit.x + 0.25);
  }
  return [low, high];
}

// ---------- Portes ----------

function crossGates() {
  for (const row of run.rows) {
    if (row.passed || game.z > row.item.z) continue;
    const index = game.x < 0 ? 0 : 1;
    const half = row.halves[index];
    const before = game.count;
    game.count = Math.min(9999, Math.max(1, Math.round(applyGate(half.gate, game.count))));
    row.cross(index);
    const gained = game.count - before;
    const at = { x: (index === 0 ? -1 : 1) * H * 0.5, z: row.item.z };
    if (!game.quiet) {
      fx.floatText({ x: at.x, y: 2.6, z: at.z }, gained >= 0 ? `+${gained}` : `−${-gained}`, gained >= 0 ? '#bfe0ff' : '#ffb9a3');
      fx.burst({ x: at.x, y: 1, z: at.z }, 18, { hue: gained >= 0 ? 0x8fc4ff : 0xff7a5c, from: 0.2, to: 0.05, life: 0.7, speed: 2.2, up: 1.6, lit: 1, spread: 1.2 });
      if (gained < 0) flashRed();
      play(gained >= 0 ? 'ready' : 'fall', { rate: half.gate.op === 'mul' ? 1.25 : 1 });
    }
    syncUnits({ x: at.x, z: at.z });
  }
}

// ---------- Pièges ----------

function springTraps() {
  for (const trap of run.traps) {
    const ahead = trap.item.z - game.z;
    if (trap.item.trap === 'tonneaux') trap.active = ahead > -45 && ahead < 25;
    if (Math.abs(ahead) > 8 && trap.item.trap === 'piques') continue;
    if (trap.item.trap === 'tonneaux' && !trap.active) continue;
    for (let i = units.length - 1; i >= 0; i--) {
      if (!trap.hits(units[i].x, units[i].z)) continue;
      trapUnit(i);
      if (!game.quiet) play('impact', { volume: 0.35, rate: 1.4 });
    }
    // Tonneau éclaté : ses planches volent.
    for (const at of trap.broken.splice(0)) {
      if (game.quiet) continue;
      fx.burst({ x: at.x, y: 0.4, z: at.z }, 14, { hue: 0x8a5a2b, from: 0.12, to: 0.08, life: 0.8, speed: 2.6, up: 2.4, gravity: 9, spread: 0.4 });
      fx.burst({ x: at.x, y: 0.3, z: at.z }, 8, { hue: 0xd8c8a0, from: 0.3, to: 0.8, life: 0.7, speed: 1.4, up: 0.6, drag: 2.5, alpha: 0.6, spread: 0.4 });
      play('impact', { volume: 0.7, rate: 0.9 });
    }
  }
}

// ---------- Squelettes ----------

function aliveIn(squad) {
  return squad.units.filter((unit) => unit.alive);
}

function killEnemy(unit) {
  unit.alive = false;
  game.kills += 1;
  if (game.quiet) return;
  fx.burst({ x: unit.x, y: 0.5, z: unit.z }, 6, { hue: 0xefe8d4, from: 0.14, to: 0.4, life: 0.5, speed: 1.3, up: 1, drag: 2.5, alpha: 0.7, spread: 0.2 });
  play('bones', { vary: 0.18, volume: 0.6 });
}

// Retire des points de vie à un squelette : 1 pour un coup d'épée, moins pour une flèche.
function hurtEnemy(unit, amount = 1) {
  unit.hp -= amount;
  unit.flash = 1;
  if (unit.hp <= 0.001) killEnemy(unit);
}

function moveSquads(dt) {
  for (const squad of run.squads) {
    if (squad.cleared) continue;
    const alive = aliveIn(squad);
    if (alive.length === 0) {
      squad.cleared = true;
      if (game.battle === squad) endBattle();
      continue;
    }
    let front = -Infinity;
    for (const unit of alive) front = Math.max(front, unit.z);
    const gap = game.z - front;
    squad.front = front;
    // L'armée est passée à côté de la troupe : elle ne la rattrapera plus.
    if (gap < -1.5) {
      squad.cleared = true;
      continue;
    }
    // Les squelettes chargent quand l'armée approche, puis tiennent la ligne.
    if (gap < 11) squad.charging = true;
    if (squad.charging && gap > 0.7) {
      const step = Math.min(2.8 * dt, gap - 0.7);
      for (const unit of alive) unit.z += step;
    }
    if (!game.battle && gap <= 1.05) {
      const [low, high] = armySpan();
      if (Math.min(high, squad.right + 0.3) - Math.max(low, squad.left - 0.3) > 0.2) startBattle(squad);
    }
  }
}

function startBattle(foe) {
  game.battle = foe;
  game.killBank = 0;
  captain.show('fight');
  if (!game.quiet) play('sword', { volume: 1.2, rate: 0.8 });
}

function endBattle() {
  game.battle = null;
  if (game.phase === 'run') captain.show('run');
}

// Mêlée : à chaque coup, un soldat tombe et l'ennemi le plus proche perd un point de vie.
function fight(dt) {
  const foe = game.battle;
  if (!foe) return;
  const isBoss = foe === run.boss;
  const enemyHp = isBoss ? foe.hp : aliveIn(foe).reduce((sum, unit) => sum + unit.hp, 0);
  game.killBank += (BATTLE.rate + BATTLE.perUnit * Math.min(game.count, enemyHp)) * dt;
  while (game.killBank >= 1 && game.battle === foe && game.phase === 'run') {
    game.killBank -= 1;
    if (isBoss) {
      foe.hp -= 1;
      if (!game.quiet && Math.random() < 0.3) fx.burst({ x: (Math.random() - 0.5) * 1.6, y: 1.2, z: foe.item.z + 0.6 }, 4, { hue: 0xfff1b8, from: 0.16, to: 0.04, life: 0.3, speed: 2, up: 1, lit: 1 });
      if (foe.hp <= 0) bossDown();
    } else {
      const alive = aliveIn(foe);
      // Le squelette le plus avancé et le plus proche du capitaine encaisse le coup.
      let target = alive[0];
      for (const unit of alive) if (unit.z > target.z + 0.2 || (Math.abs(unit.z - target.z) <= 0.2 && Math.abs(unit.x - game.x) < Math.abs(target.x - game.x))) target = unit;
      hurtEnemy(target);
      if (aliveIn(foe).length === 0) {
        foe.cleared = true;
        endBattle();
      }
    }
    if (!game.quiet) play('sword', { volume: 0.55, vary: 0.2 });
    lose(1);
  }
}

// ---------- Le chef de fin ----------

function approachBoss() {
  const boss = run.boss;
  if (!boss.alive || !run.horde.cleared) return;
  const gap = game.z - boss.item.z;
  if (!run.bossSeen && gap < 14) {
    run.bossSeen = true;
    boss.show('taunt');
    if (!game.quiet) {
      banner(boss.item.name, 'barre la route');
      play('horn', { rate: 0.7, vary: 0 });
      fx.shake(0.4);
    }
  }
  if (!game.battle && gap <= 1.8) {
    boss.show('attack');
    startBattle(boss);
  }
}

function bossDown() {
  const boss = run.boss;
  boss.alive = false;
  boss.hp = 0;
  boss.show('death');
  game.kills += 1;
  endBattle();
  victory();
  if (game.quiet) return;
  fx.shake(0.9);
  fx.burst({ x: 0, y: 0.6, z: boss.item.z }, 30, { hue: 0xefe8d4, from: 0.3, to: 1.1, life: 1, speed: 2.6, up: 1.8, drag: 2, alpha: 0.7, spread: 0.8 });
  play('impact', { rate: 0.7, vary: 0 });
}

// ---------- Flèches ----------

function shoot(dt) {
  const rate = Math.min(ARROWS.maxRate, ARROWS.rate + ARROWS.perSoldier * game.count) * power('archers');
  game.arrowBank += rate * dt;
  while (game.arrowBank >= 1) {
    game.arrowBank -= 1;
    if (arrows.length >= MAX_ARROWS) continue;
    const archers = units.filter((unit) => unit.kind === 'archer');
    const from = archers.length > 0 ? archers[Math.floor(Math.random() * archers.length)] : { x: game.x, z: game.z };
    arrows.push({ x: from.x + (Math.random() - 0.5) * 0.15, y: 1.05, z: from.z - 0.4, start: from.z });
    if (!game.quiet) play('arrow', { volume: 0.35 });
  }
}

function flyArrows(dt) {
  const gain = power('fleches');
  for (let i = arrows.length - 1; i >= 0; i--) {
    const arrow = arrows[i];
    const before = arrow.z;
    arrow.z -= ARROWS.speed * dt;
    let hit = false;

    // Une porte devant l'armée : la flèche s'y plante et fait monter son chiffre.
    for (const row of run.rows) {
      if (row.passed || row.item.z > game.z || row.item.z > before || row.item.z < arrow.z) continue;
      const half = row.halves[arrow.x < 0 ? 0 : 1];
      if (half.gate.op !== 'mul') half.gate.value += gain;
      row.refresh(half);
      if (!game.quiet) fx.burst({ x: arrow.x, y: 1.4, z: row.item.z }, 3, { hue: 0xfff1b8, from: 0.12, to: 0.03, life: 0.25, speed: 1.2, up: 0.6, lit: 1 });
      hit = true;
      break;
    }
    // Sinon, un squelette sur sa trajectoire.
    if (!hit) {
      for (const squad of run.squads) {
        if (squad.cleared || squad.front === undefined || squad.front < arrow.z - 0.4) continue;
        for (const unit of squad.units) {
          if (!unit.alive || unit.z > before + 0.3 || unit.z < arrow.z - 0.3 || Math.abs(unit.x - arrow.x) > 0.42) continue;
          hurtEnemy(unit, ARROWS.damage);
          hit = true;
          break;
        }
        if (hit) break;
      }
    }
    // Ou le chef de fin.
    const boss = run.boss;
    if (!hit && boss.alive && boss.item.z <= before + 0.6 && boss.item.z >= arrow.z - 0.6 && Math.abs(arrow.x) < 1.4) {
      boss.hp -= ARROWS.damage;
      hit = true;
      if (boss.hp <= 0) bossDown();
    }
    if (hit || arrow.start - arrow.z > ARROWS.range) arrows.splice(i, 1);
  }
}

// ---------- Fin de bataille ----------

function victory() {
  if (game.phase !== 'run') return;
  game.phase = 'won';
  game.timer = 2.2;
  const level = run.level;
  run.reward = Math.round((REWARD.base + REWARD.perLevel * level.n + REWARD.perSurvivor * game.count) * power('tresor'));
  save.gold += run.reward;
  save.level = level.n + 1;
  delete save.retries[level.n];
  store();
  captain.show('cheer');
  if (game.quiet) return;
  play('horn', { rate: 1.33, vary: 0 });
  play('coins', { volume: 1.4 });
}

function defeat() {
  if (game.phase !== 'run') return;
  game.phase = 'lost';
  game.timer = 2.2;
  run.reward = Math.round((8 + game.kills * 0.3) * power('tresor'));
  save.gold += run.reward;
  save.retries[run.level.n] = (save.retries[run.level.n] ?? 0) + 1;
  store();
  captain.show('death');
  if (game.quiet) return;
  play('horn', { rate: 0.62, vary: 0 });
  flashRed();
}

function showEnd() {
  const won = game.phase === 'won';
  ui.end.classList.toggle('lost', !won);
  ui.endTitle.textContent = won ? 'Victoire !' : 'L’armée est tombée';
  ui.endText.textContent = won
    ? `${run.level.name} : la route est libre. ${game.count > 1 ? `${game.count} soldats ont survécu` : 'Seul le roi a survécu'} à la bataille.`
    : `${game.kills === 0 ? 'Aucun squelette n’est tombé' : game.kills === 1 ? 'Un squelette est tombé' : `${game.kills} squelettes sont tombés`} avant nous. Améliore tes troupes et retente ta chance.`;
  ui.endGold.innerHTML = `<i class="coin"></i> +${run.reward} or`;
  ui.next.textContent = won ? 'Continuer' : 'Réessayer';
  setGold();
  ui.hint.hidden = true;
  ui.end.hidden = false;
  ui.progress.hidden = true;
}

// ---------- Boucle de jeu ----------

// Fait avancer la partie de `dt` secondes (sans rien dessiner).
function update(dt) {
  game.clock += dt;
  if (game.phase === 'intro') {
    game.timer -= dt;
    if (game.timer <= 0) {
      game.phase = 'run';
      captain.show('run');
    }
  }
  if (game.phase === 'won' || game.phase === 'lost') {
    game.timer -= dt;
    if (game.timer <= 0 && ui.end.hidden && !game.quiet) showEnd();
  }
  if (!run) return;

  if (playing()) {
    game.x += (game.target - game.x) * Math.min(1, dt * 9);
    const wanted = game.battle ? 0 : ARMY.speed;
    game.speed += (wanted - game.speed) * Math.min(1, dt * 7);
    game.z -= game.speed * dt;
    crossGates();
    springTraps();
    moveSquads(dt);
    approachBoss();
    fight(dt);
    shoot(dt);
  } else {
    game.speed = 0;
  }
  formation(dt);
  flyArrows(dt);
  for (const row of run.rows) row.update(dt);
  for (const trap of run.traps) trap.update(dt);
}

// ---------- Dessin ----------

const matrix = new THREE.Matrix4();
const spot = new THREE.Vector3();
const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const one = new THREE.Vector3(1.5, 1.5, 1.5);
const cameraTarget = new THREE.Vector3();
let cameraX = 0;
let cameraDistance = 18;
let armyDepth = 0; // profondeur de la troupe derrière le capitaine, lissée

function draw(dt) {
  crowd.begin();
  const pace = game.speed > 0.5 ? 1.15 : 0.55;
  for (const unit of units) crowd.put(unit.kind, 'run', unit.x, 0, unit.z, Math.PI, game.clock * pace + unit.phase, UNITS[unit.kind].scale * unit.grow);
  if (run) {
    for (const squad of run.squads) {
      if (squad.front !== undefined && squad.front < game.z - 70) continue; // trop loin pour être vue
      for (const unit of squad.units) {
        if (!unit.alive) continue;
        unit.flash = Math.max(0, unit.flash - dt * 6);
        crowd.put(unit.type, squad.charging ? 'run' : 'idle', unit.x, 0, unit.z, 0, game.clock + unit.phase, UNITS[unit.type].scale * (1 + 0.18 * unit.flash));
      }
    }
    run.boss.update(dt);
  }
  crowd.end();

  arrowMesh.count = arrows.length;
  arrows.forEach((arrow, i) => arrowMesh.setMatrixAt(i, matrix.compose(spot.set(arrow.x, arrow.y, arrow.z), turn, one)));
  arrowMesh.instanceMatrix.needsUpdate = true;

  captain.model.position.set(game.x, 0, game.z);
  captain.model.rotation.y = Math.PI + (game.target - game.x) * 0.25; // il penche du côté où il tourne
  captain.update(dt);

  // Caméra derrière l'armée, assez haut pour voir les portes qui approchent ; elle recule
  // quand l'armée grossit, pour que toute la troupe reste à l'écran.
  let depth = 0;
  for (const unit of units) depth = Math.max(depth, unit.z - game.z);
  armyDepth += (depth - armyDepth) * Math.min(1, dt * 2);
  cameraX += (game.x * 0.4 - cameraX) * Math.min(1, dt * 3);
  const lookZ = game.z - 3.2 + armyDepth * 0.45;
  const distance = cameraDistance + armyDepth * 0.55;
  cameraTarget.set(cameraX, 0, lookZ);
  camera.position.set(cameraX, Math.sin(PITCH) * distance, lookZ + Math.cos(PITCH) * distance).add(fx.cameraOffset());
  camera.lookAt(cameraTarget);
  sun.target.position.set(cameraX, 0, game.z - 8);
  sun.position.set(cameraX - 9, 20, game.z - 2);

  fx.update(dt);
  showBadges();
  if (run) ui.progressFill.style.width = `${Math.min(100, (-game.z / run.level.length) * 100)}%`;
  renderer.render(scene, camera);
}

// ---------- Nombres au-dessus des troupes ----------

const badgePool = [];
function badge(index) {
  while (badgePool.length <= index) {
    const element = document.createElement('div');
    element.className = 'badge';
    ui.badges.append(element);
    badgePool.push({ element, text: '', kind: '' });
  }
  return badgePool[index];
}

const projected = new THREE.Vector3();
function placeBadge(slot, x, y, z, text, kind) {
  projected.set(x, y, z).project(camera);
  const visible = projected.z < 1 && Math.abs(projected.x) < 1.2 && Math.abs(projected.y) < 1.2;
  slot.element.hidden = !visible;
  if (!visible) return;
  const px = ((projected.x + 1) / 2) * window.innerWidth;
  const py = ((1 - projected.y) / 2) * window.innerHeight;
  slot.element.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
  if (slot.kind !== kind) {
    slot.kind = kind;
    slot.element.className = `badge ${kind}`;
  }
  if (slot.text !== text) {
    slot.text = text;
    slot.element.innerHTML = text;
    slot.element.classList.remove('bump');
    void slot.element.offsetWidth;
    slot.element.classList.add('bump');
  }
}

function showBadges() {
  let used = 0;
  if (run && game.phase !== 'menu') {
    placeBadge(badge(used++), game.x, 2.35, game.z + 0.4, String(game.count), '');
    for (const squad of run.squads) {
      if (squad.cleared || squad.front === undefined || squad.front < game.z - 45 || used >= 5) continue;
      const alive = aliveIn(squad);
      if (alive.length === 0) continue;
      const hp = Math.ceil(alive.reduce((sum, unit) => sum + unit.hp, 0) - 0.01);
      const x = squad.item.kind === 'horde' || squad.item.wide ? 0 : (squad.left + squad.right) / 2;
      placeBadge(badge(used++), x, 1.7, squad.front, String(hp), 'enemy');
    }
    const boss = run.boss;
    if (boss.alive && run.horde.cleared) {
      const life = Math.max(0, boss.hp / boss.maxHp) * 100;
      placeBadge(badge(used++), 0, boss.height + 0.5, boss.item.z, `${boss.item.name}<span class="boss-bar"><span style="width:${life.toFixed(0)}%"></span></span>`, 'enemy boss');
    }
  }
  for (let i = used; i < badgePool.length; i++) badgePool[i].element.hidden = true;
}

// ---------- Qualité d'image automatique ----------

// Si le téléphone peine, le jeu baisse de lui-même la finesse de l'image, puis les ombres.
const QUALITY = [
  { pixelRatio: 2, shadows: 2048, crowdShadows: true },
  { pixelRatio: 1.5, shadows: 1024, crowdShadows: true },
  { pixelRatio: 1.25, shadows: 1024, crowdShadows: false },
  { pixelRatio: 1, shadows: 0, crowdShadows: false },
];
let quality = 0;
function applyQuality() {
  const level = QUALITY[quality];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, level.pixelRatio));
  sun.castShadow = level.shadows > 0;
  if (level.shadows > 0 && sun.shadow.mapSize.x !== level.shadows) {
    sun.shadow.mapSize.set(level.shadows, level.shadows);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  crowd.setShadows(level.crowdShadows);
  resize();
}

const pace = { frames: 0, time: 0, slowRuns: 0, warmup: 3, before: 0, settled: false };
function watchPace(elapsed) {
  if (pace.settled || elapsed > 0.2 || document.hidden || !playing()) return;
  if (pace.warmup > 0) return void (pace.warmup -= elapsed);
  pace.frames += 1;
  pace.time += elapsed;
  if (pace.time < 1.5) return;
  const rate = pace.frames / pace.time;
  pace.frames = 0;
  pace.time = 0;
  if (pace.before > 0) {
    // Baisser la qualité n'a rien changé : la lenteur vient d'ailleurs, on revient en arrière.
    if (rate < pace.before * 1.15) {
      quality -= 1;
      pace.settled = true;
      return applyQuality();
    }
    pace.before = 0;
  }
  pace.slowRuns = rate < 40 ? pace.slowRuns + 1 : 0;
  if (pace.slowRuns >= 2 && quality < QUALITY.length - 1) {
    pace.before = rate;
    quality += 1;
    pace.slowRuns = 0;
    pace.warmup = 1.5;
    applyQuality();
  }
}

// Compteur de fluidité : ajouter ?fps à la fin de l'adresse du jeu pour l'afficher.
const fpsBox = new URLSearchParams(location.search).has('fps') ? document.createElement('div') : null;
if (fpsBox) {
  Object.assign(fpsBox.style, { position: 'fixed', left: '8px', bottom: '8px', padding: '4px 8px', background: 'rgba(0,0,0,0.7)', font: '12px monospace', pointerEvents: 'none' });
  document.body.append(fpsBox);
}
const fps = { frames: 0, time: 0 };
function trackFps(elapsed) {
  if (!fpsBox) return;
  fps.frames += 1;
  fps.time += elapsed;
  if (fps.time < 0.5) return;
  fpsBox.textContent = `${Math.round(fps.frames / fps.time)} img/s · ${units.length} soldats dessinés · qualité ${QUALITY.length - quality}/${QUALITY.length}`;
  fps.frames = 0;
  fps.time = 0;
}

function advance(elapsed) {
  const dt = Math.min(0.05, elapsed);
  trackFps(elapsed);
  watchPace(elapsed);
  update(dt);
  draw(dt);
  tickAudio();
}

let last = performance.now();
function frame(now) {
  advance((now - last) / 1000);
  last = now;
  requestAnimationFrame(frame);
}

// ---------- Écran et commandes ----------

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // On recule la caméra jusqu'à voir toute la largeur de la route, murets compris.
  const halfWide = Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * camera.aspect);
  cameraDistance = Math.max(11, Math.min(24, (H + 1.3) / Math.tan(halfWide)));
  fx.resize(renderer.domElement.height);
}

// Glisser le doigt déplace l'armée en travers de la route.
let drag = null;
window.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, .scroll')) return;
  drag = { x: e.clientX, target: game.target };
});
window.addEventListener('pointermove', (e) => {
  // Le doigt dirige l'armée dès l'annonce du niveau : le premier geste n'est pas perdu.
  if (!drag || !(playing() || game.phase === 'intro')) return;
  const moved = ((e.clientX - drag.x) / window.innerWidth) * ARMY.steer * 2 * H;
  game.target = Math.max(-H + 0.5, Math.min(H - 0.5, drag.target + moved));
  if (Math.abs(moved) > 0.3) ui.hint.hidden = true;
});
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => (drag = null));
window.addEventListener('keydown', (e) => {
  if (!(playing() || game.phase === 'intro')) return;
  if (e.key === 'ArrowLeft') game.target = Math.max(-H + 0.5, game.target - 1.2);
  if (e.key === 'ArrowRight') game.target = Math.min(H - 0.5, game.target + 1.2);
});

ui.go.addEventListener('click', () => {
  blip();
  startLevel();
});
ui.next.addEventListener('click', () => {
  blip();
  showMenu();
});

function showMuted() {
  ui.mute.setAttribute('aria-pressed', String(isMuted()));
  ui.mute.setAttribute('aria-label', isMuted() ? 'Remettre le son' : 'Couper le son');
}
ui.mute.addEventListener('click', () => {
  setMuted(!isMuted());
  showMuted();
  blip();
});
showMuted();
window.addEventListener('resize', resize);

applyQuality();
showMenu();
// Avant la première bataille, la caméra montre le château du roi et le début de la route.
startPreview();
ui.loading.hidden = true;
requestAnimationFrame(frame);

// Décor affiché derrière le menu : le niveau à venir, l'armée au repos devant le château.
function startPreview() {
  clearLevel();
  const level = makeLevel(save.level, save.retries[save.level] ?? 0);
  run = {
    level,
    world: buildWorld(scene, level),
    rows: level.items.filter((item) => item.kind === 'gates').map((item) => buildGates(scene, item)),
    traps: level.items.filter((item) => item.kind === 'trap').map((item) => buildTrap(scene, item)),
    squads: level.items.filter((item) => item.kind === 'squad' || item.kind === 'horde').map((item) => buildSquad(item, item.kind === 'horde' || item.wide)),
    boss: buildBoss(scene, level.items.find((item) => item.kind === 'boss')),
  };
  run.horde = run.squads[run.squads.length - 1];
  Object.assign(game, { count: 1 + power('recrues'), x: 0, target: 0, z: 0, speed: 0, battle: null });
  units.length = 0;
  syncUnits({ x: 0, z: 3 }, true);
}

// Outils de test, disponibles uniquement en développement (console du navigateur : __run).
if (import.meta.env.DEV) {
  window.__run = {
    game,
    save,
    units,
    get level() {
      return run;
    },
    startLevel,
    showMenu,
    scene,
    camera,
    renderer,
    // Avance la partie de `seconds` secondes d'un coup, sans dessiner ni jouer de son.
    step(seconds, steer = null) {
      setSilent(true);
      game.quiet = true;
      for (let t = 0; t < seconds && (playing() || game.phase === 'intro'); t += 0.05) {
        if (steer) game.target = steer();
        update(0.05);
      }
      game.quiet = false;
      setSilent(false);
    },
    frame: (seconds = 1 / 60) => advance(seconds),
    setCount(n) {
      game.count = n;
      syncUnits();
    },
  };
  import('./simulate.js').then((module) => module.installSimulator(window.__run));
}
