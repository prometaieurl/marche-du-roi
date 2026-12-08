// Le Dernier Rempart : l'armée du roi tient la route devant la muraille de Hautval. Le joueur
// la déplace du doigt pour barrer le passage aux morts, franchir les bonnes portes et
// protéger la muraille, vague après vague.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import './style.css';
import {
  FIELD, SIGHT_MARGIN, ENGAGE, ARMY, SOLDIERS, SOLDIER_TYPES, CAPTAIN, ENEMIES, MINIBOSSES, BOSSES, bossGrowth, WALL, GARRISON, GATES, SPELLS, SPELL_SLOTS, TOWERS, LOOT, lootPerCost, CARDS, BUILDINGS,
  buildingCost, REWARD, STORY, REGIONS, LEVEL_COUNT, regionOf, makeLevel, hpScale,
} from './config.js';
import { loadAssets, characters } from './assets.js';
import { createCrowd } from './crowd.js';
import { buildWorld, DECOR_MODELS } from './world.js';
import { buildGateRow, buildBoss, gateLook } from './level.js';
import { createSpells } from './spells.js';
import { createTowers } from './towers.js';
import { createFx } from './fx.js';
import { play, blip, tickAudio, isMuted, setMuted, setSilent } from './audio.js';

const H = FIELD.half;
const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries(
  [
    'game', 'level-label', 'wave-label', 'wall-fill', 'wall-value', 'gold', 'mute', 'speed', 'preview', 'badges', 'hint', 'toast', 'banner', 'banner-title',
    'banner-sub', 'flash', 'dock', 'army-chevalier', 'army-archer', 'army-mage', 'loot', 'spells', 'cards', 'card-list', 'menu', 'regions', 'detail-title', 'detail-text',
    'detail-note', 'go', 'loadout', 'buildings', 'story', 'menu-gold', 'end', 'end-title', 'end-stars', 'end-text', 'end-gold', 'next', 'loading', 'slots', 'tower-menu', 'streak',
  ].map((id) => [id.replace(/-(\w)/g, (_, c) => c.toUpperCase()), $(id)]),
);

// ---------- Sauvegarde : niveau atteint, étoiles, or, bâtiments, sorts emportés ----------

const SAVE_KEY = 'dernier-rempart';
const save = { level: 1, gold: 0, stars: {}, retries: {}, buildings: Object.fromEntries(Object.keys(BUILDINGS).map((id) => [id, 0])), loadout: ['pluie', 'foudre', 'flammes'] };
try {
  const stored = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (stored?.level) Object.assign(save, stored, { buildings: { ...save.buildings, ...stored.buildings } });
} catch {
  // rien d'enregistré, ou stockage indisponible (navigation privée) : on part de zéro
}
// Sorts débloqués (selon le niveau atteint) et sorts emportés au combat (au plus SPELL_SLOTS).
const spellOpen = (id) => SPELLS[id].level <= save.level;
function fixLoadout() {
  save.loadout = (save.loadout ?? []).filter((id) => SPELLS[id] && spellOpen(id)).slice(0, SPELL_SLOTS);
  for (const id of Object.keys(SPELLS)) if (save.loadout.length < SPELL_SLOTS && spellOpen(id) && !save.loadout.includes(id)) save.loadout.push(id);
}
fixLoadout();
function store() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // stockage indisponible : la progression ne sera simplement pas retenue
  }
}
const built = (id) => save.buildings[id];
const totalStars = () => Object.values(save.stars).reduce((sum, s) => sum + s, 0);
const regionOpen = (r) => totalStars() >= REGIONS[r].stars;
const levelOpen = (n) => n <= save.level && n <= LEVEL_COUNT && regionOpen(regionOf(n));

// ---------- Scène, caméra, lumières ----------

const renderer = new THREE.WebGLRenderer({ canvas: ui.game, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();

// La caméra regarde la chaussée depuis l'arrière de la muraille, assez bas pour qu'on sente
// le vide de chaque côté ; elle suit un peu l'armée et s'anime aux grands moments.
const FOV = 56;
const PITCH = THREE.MathUtils.degToRad(33);
const viewDir = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 220);
const cameraTarget = new THREE.Vector3(0, 0, -10);
const cameraBase = new THREE.Vector3();

const hemi = new THREE.HemisphereLight(0xdcebff, 0x6f7c48, 1.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2b8, 2.9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
sun.position.set(-10, 24, 4);
sun.target.position.set(0, 0, -16);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 34, bottom: -30, near: 1, far: 90 });
scene.add(sun, sun.target);

try {
  await loadAssets(DECOR_MODELS);
} catch (error) {
  ui.loading.textContent = 'Impossible de charger les modèles du jeu.';
  throw error;
}

const fx = createFx(scene, camera);

// Le décor change avec la région : nuages, marais ou lave au fond du gouffre.
let world = null;
let worldRegion = -1;
function setRegion(region) {
  if (region === worldRegion) return;
  world?.dispose();
  world = buildWorld(scene, region);
  worldRegion = region;
  const { hemi: [sky, ground, strength], sun: [light, power] } = world.theme;
  hemi.color.set(sky);
  hemi.groundColor.set(ground);
  hemi.intensity = strength;
  sun.color.set(light);
  sun.intensity = power;
}
setRegion(0);

// Foules : les soldats et chaque sorte d'ennemi, animés et dessinés en lot.
const crowdSpecs = {
  chevalier: { character: characters.chevalier, capacity: ARMY.shown, triangles: 1100, clips: { idle: ['Idle', 6], run: ['Running_A', 8], fight: ['1H_Melee_Attack_Chop', 6] } },
  archer: { character: characters.archer, capacity: ARMY.shown, triangles: 1000, clips: { idle: ['Idle', 6], run: ['Running_A', 8], fight: ['2H_Ranged_Shoot', 6] } },
  mage: { character: characters.mage, capacity: ARMY.shown, triangles: 1000, clips: { idle: ['Idle', 6], run: ['Running_A', 8], fight: ['Spellcast_Shoot', 6] } },
};
// Les ennemis sont dessinés avec bien plus de détails que les soldats (vus de face, de plus près).
for (const [kind, def] of Object.entries(ENEMIES)) {
  crowdSpecs[kind] = { character: characters[kind], capacity: 90, triangles: 1900, clips: { walk: [def.walk, 8], fight: [def.attack, 6], idle: [def.idle, 6] } };
}
const CHIEFS = { ...MINIBOSSES, ...BOSSES }; // petits et grands chefs
const crowd = await createCrowd(scene, crowdSpecs);

// Le capitaine, au milieu de sa ligne.
const captain = (() => {
  const model = cloneSkinned(characters.capitaine.scene);
  model.scale.setScalar(CAPTAIN.scale);
  model.rotation.y = Math.PI;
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

// Flèches et boules de feu.
const arrowGeometry = mergeGeometries([
  new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5).rotateX(Math.PI / 2),
  new THREE.ConeGeometry(0.055, 0.15, 6).rotateX(Math.PI / 2).translate(0, 0, 0.31),
  new THREE.BoxGeometry(0.13, 0.01, 0.14).translate(0, 0, -0.22),
  new THREE.BoxGeometry(0.01, 0.13, 0.14).translate(0, 0, -0.22),
]);
const arrowMaterial = new THREE.MeshLambertMaterial({ color: 0xf6ead0 });
const MAX_ARROWS = 220;
const arrowMesh = new THREE.InstancedMesh(arrowGeometry, arrowMaterial, MAX_ARROWS);
arrowMesh.count = 0;
arrowMesh.frustumCulled = false;
scene.add(arrowMesh);
const fireMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false }), 60);
fireMesh.count = 0;
fireMesh.frustumCulled = false;
scene.add(fireMesh);
// Boules de feu noir des mages ennemis.
const darkFireMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xb36bff, toneMapped: false }), 30);
darkFireMesh.count = 0;
darkFireMesh.frustumCulled = false;
scene.add(darkFireMesh);
// Halo doré de la bénédiction, sous l'armée.
const blessRing = new THREE.Mesh(
  new THREE.RingGeometry(0.6, 1, 48).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
);
blessRing.position.y = 0.06;
scene.add(blessRing);
// Chaînes du Geôlier autour de l'armée.
const chainRing = new THREE.Mesh(
  new THREE.TorusGeometry(1, 0.06, 6, 40).rotateX(Math.PI / 2),
  new THREE.MeshLambertMaterial({ color: 0x5b5f66, transparent: true, opacity: 0 }),
);
chainRing.position.y = 0.5;
scene.add(chainRing);

// ---------- État de la partie ----------

// phase : 'menu', 'intro', 'wave' (les ennemis arrivent, les portes descendent au milieu
// d'eux), 'cards' (choix d'une faveur), 'won', 'lost'. army : nombre de soldats de chaque
// sorte. wounds : coups déjà encaissés par le chevalier en première ligne. mods : effets des
// cartes. loot : butin de la bataille, pour bâtir des tours. sightZ : ligne au-delà de laquelle
// les ennemis ne sont pas encore visibles (ni ciblés). chained, blessed : secondes restantes
// des chaînes du Geôlier et de la bénédiction.
const game = {
  phase: 'menu',
  level: null,
  wave: 0,
  army: { chevalier: 0, archer: 0, mage: 0 },
  wounds: 0,
  x: 0,
  target: 0,
  wallHp: 1,
  wallMax: 1,
  mods: null,
  spells: {},
  loadout: [],
  loot: 0,
  speedFactor: 1, // pacte : ennemis plus rapides pendant la vague
  goldFactor: 1,
  armyDamage: 0,
  kills: 0,
  clock: 0,
  timer: 0,
  waveClock: 0,
  speed: 1,
  quiet: false,
  reward: 0,
  stars: 0,
  sightZ: -24,
  chained: 0,
  blessed: 0,
  streak: 0,
  streakTimer: 0,
};
const enemies = [];
const fallen = []; // chefs abattus, le temps de leur chute : { model, life }
const queue = []; // évènements de la vague en cours : ennemis, chefs, portes { type, at, ... }
const rows = []; // rangées de portes sur la route
const arrows = []; // { x, y, z, vx, vz, travelled, range, damage, pierce, hit: Set, free, bolt }
const fireballs = []; // { from, to, t, duration, damage, splash, enemy }
const units = { chevalier: [], archer: [], mage: [] }; // soldats dessinés

const fighting = () => game.phase === 'wave';
// Un ennemi est-il visible à l'écran ? Personne ne tire sur ce qu'on ne voit pas encore.
const inSight = (e) => e.z >= game.sightZ;
const soldierCount = () => game.army.chevalier + game.army.archer + game.army.mage;
const enemyPower = () => 1 + 0.12 * (game.level.n - 1); // force des coups ennemis
const spellPower = () => hpScale(game.level.n) * (1 + 0.12 * built('grimoire'));

// Effets des bâtiments.
const knightHp = () => SOLDIERS.chevalier.hp + Math.floor(built('forge') / 2) + game.mods.knightHp;
const knightDps = () => SOLDIERS.chevalier.dps * (1 + 0.1 * built('forge')) * game.mods.knightDps;
const archerDamage = () => SOLDIERS.archer.damage * (1 + 0.08 * built('archerie')) * game.mods.archerDamage;
const mageDamage = () => SOLDIERS.mage.damage * (1 + 0.1 * Math.max(0, built('mages') - 1)) * game.mods.mageDamage;
const magesUnlocked = () => built('mages') > 0;

// ---------- Interface ----------

let toastTimer = 0;
function toast(text) {
  ui.toast.textContent = text;
  ui.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (ui.toast.hidden = true), 1700);
}

function banner(title, sub = '') {
  ui.bannerTitle.textContent = title;
  ui.bannerSub.textContent = sub;
  ui.banner.classList.remove('show');
  void ui.banner.offsetWidth;
  ui.banner.classList.add('show');
}

function flash(kind = 'red') {
  ui.flash.className = kind;
  void ui.flash.offsetWidth;
  ui.flash.classList.add('show');
}

const plural = (n, word) => `${n} ${word}${n > 1 && !word.endsWith('s') ? 's' : ''}`;

// Composition d'une vague, pour l'annoncer : « 12 squelettes · 4 gardes · ☠ Le Bourreau »
function describeWave(wave) {
  const counts = new Map();
  for (const event of wave.events) if (event.type === 'group') counts.set(event.kind, (counts.get(event.kind) ?? 0) + event.count);
  // Les quatre sortes les plus nombreuses, pour que l'annonce tienne en deux lignes.
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  const parts = sorted.slice(0, 4).map(([kind, n]) => plural(n, ENEMIES[kind].name.toLowerCase()));
  if (sorted.length > 4) parts.push(`+${sorted.length - 4} autres`);
  for (const event of wave.events) if (event.type === 'boss') parts.push(`<b>☠ ${CHIEFS[event.kind].name}</b>`);
  return parts.join(' · ');
}

function showHud() {
  const ratio = Math.max(0, game.wallHp / game.wallMax);
  ui.wallFill.style.width = `${(ratio * 100).toFixed(1)}%`;
  ui.wallFill.classList.toggle('low', ratio < 0.35);
  ui.wallValue.textContent = Math.max(0, Math.ceil(game.wallHp));
  ui.armyChevalier.textContent = Math.round(game.army.chevalier);
  ui.armyArcher.textContent = Math.round(game.army.archer);
  ui.armyMage.textContent = Math.round(game.army.mage);
  ui.armyMage.parentElement.hidden = !magesUnlocked() && game.army.mage === 0;
  ui.loot.textContent = Math.floor(game.loot);
}

// ---------- Soldats ----------

// Nombre de soldats dessinés de chaque sorte : proportionnel à l'armée, au plus ARMY.shown.
function shownCounts() {
  const total = soldierCount();
  const room = Math.min(Math.round(total), ARMY.shown);
  const counts = {};
  for (const type of SOLDIER_TYPES) {
    const n = game.army[type];
    counts[type] = n <= 0 ? 0 : Math.max(1, Math.round((n / Math.max(1, total)) * room));
  }
  return counts;
}

// Ajuste les soldats dessinés. from : d'où arrivent les nouveaux (une porte).
function syncUnits(from = null) {
  const counts = shownCounts();
  for (const type of SOLDIER_TYPES) {
    const list = units[type];
    while (list.length < counts[type]) {
      list.push({ type, x: from?.x ?? game.x + (Math.random() - 0.5) * 2, z: from?.z ?? FIELD.front + 3, phase: Math.random() * 3, grow: 0, cooldown: Math.random() * 1.5 });
    }
    while (list.length > counts[type]) {
      // Les chevaliers tombent en première ligne, les autres au fond.
      const unit = type === 'chevalier' ? list.shift() : list.pop();
      if (!game.quiet) fx.burst({ x: unit.x, y: 0.4, z: unit.z }, 4, { hue: 0xd8c8a0, from: 0.2, to: 0.5, life: 0.5, speed: 1.2, up: 0.6, drag: 3, alpha: 0.6, spread: 0.3 });
    }
  }
}

// Largeur de la troupe : elle grandit avec l'armée jusqu'à ARMY.maxCols soldats de front.
let halfWidth = 0.5;
function formation(dt) {
  const order = SOLDIER_TYPES.flatMap((type) => units[type]);
  const n = order.length;
  const cols = Math.max(1, Math.min(ARMY.maxCols, Math.round(Math.sqrt(n) * 1.4)));
  halfWidth = n === 0 ? 0 : ((Math.min(cols, n) - 1) / 2) * ARMY.spacing + 0.4;
  const follow = Math.min(1, dt * 8);
  order.forEach((unit, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const tx = game.x + ((i % cols) - (inRow - 1) / 2) * ARMY.spacing;
    const tz = FIELD.front + 0.65 + row * ARMY.spacing;
    unit.moving = Math.abs(tx - unit.x) > 0.15;
    unit.x += (tx - unit.x) * follow;
    unit.z += (tz - unit.z) * follow;
    unit.grow = Math.min(1, unit.grow + dt * 3);
  });
}

// L'armée barre-t-elle la route à cet endroit ?
const blocks = (x) => soldierCount() >= 1 && Math.abs(x - game.x) <= halfWidth + 0.25;

// Pertes : les coups reçus tuent d'abord les chevaliers (qui encaissent plusieurs coups),
// puis les archers et les mages.
function resolveArmyDamage() {
  // Bénie, l'armée ne subit qu'une partie des coups.
  let damage = game.armyDamage * (game.blessed > 0 ? SPELLS.benediction.armor : 1);
  game.armyDamage = 0;
  let lost = 0;
  while (damage > 0 && soldierCount() >= 1) {
    if (game.army.chevalier >= 1) {
      const take = Math.min(damage, knightHp() - game.wounds);
      game.wounds += take;
      damage -= take;
      if (game.wounds >= knightHp() - 1e-6) {
        game.army.chevalier -= 1;
        game.wounds = 0;
        lost += 1;
      }
    } else {
      const type = Math.random() * (game.army.archer + game.army.mage) < game.army.archer ? 'archer' : 'mage';
      if (game.army[type] < 1) break;
      game.army[type] -= 1;
      damage -= 1;
      lost += 1;
    }
  }
  if (lost > 0) syncUnits();
  return lost;
}

// Retire `count` soldats répartis entre les sortes (porte « − », coup du Bourreau...).
// Le tireur d'élite abat des archers et des mages ; s'il n'en reste plus, des chevaliers.
function removeShooters(count) {
  let left = Math.round(count);
  for (const type of ['archer', 'mage']) {
    const take = Math.min(left, Math.floor(game.army[type]));
    game.army[type] -= take;
    left -= take;
  }
  if (left > 0) game.armyDamage += left * knightHp();
  syncUnits();
  if (!game.quiet) flash('red');
}

function removeSoldiers(count, frontFirst = false) {
  let left = Math.min(Math.round(count), Math.floor(soldierCount()));
  if (frontFirst) {
    const knights = Math.min(left, Math.floor(game.army.chevalier));
    game.army.chevalier -= knights;
    left -= knights;
  }
  const total = soldierCount();
  if (left > 0 && total > 0) {
    const share = left / total;
    for (const type of SOLDIER_TYPES) game.army[type] = Math.max(0, Math.round(game.army[type] * (1 - share)));
  }
  syncUnits();
}

// ---------- Ennemis ----------

// chief : 'mini' (petit chef) ou 'big' (grand chef) ; sinon, un soldat de la troupe.
function spawnEnemy(kind, x, z, { raised = false, chief = null } = {}) {
  const boss = Boolean(chief);
  const def = boss ? CHIEFS[kind] : ENEMIES[kind];
  const hp = def.hp * hpScale(game.level.n) * (boss ? bossGrowth(game.level.n, chief === 'big') * game.level.relief : 1);
  const enemy = {
    kind,
    def,
    boss,
    big: chief === 'big',
    x: Math.max(-H + 0.4, Math.min(H - 0.4, x)),
    z,
    hp,
    maxHp: hp,
    state: 'walk',
    stun: 0,
    frozen: 0,
    flash: 0,
    chill: 0, // ralenti par une tour de givre
    chillFactor: 1,
    guarded: 1, // part des flèches encaissée (aura du capitaine)
    haste: 1, // accélération (aura du porte-étendard)
    phase: Math.random() * 3,
    rank: Math.random() * 1.3, // pour qu'ils ne s'empilent pas tous au même endroit
    cooldown: 1 + Math.random(),
    special: 2 + Math.random() * 2, // minuterie des pouvoirs des chefs
    holding: 0,
    raised,
    charged: false,
    enraged: false,
    speedNow: def.speed,
    height: 2.3 * def.scale,
    alive: true,
  };
  if (boss) {
    enemy.model = buildBoss(scene, kind, def);
    enemy.model.model.position.set(enemy.x, 0, enemy.z);
    if (!game.quiet) {
      banner(def.name, enemy.big ? 'Un grand chef de Morvaïn !' : 'Un petit chef mène la troupe');
      play('horn', { rate: enemy.big ? 0.7 : 0.92, vary: 0 });
      fx.shake(enemy.big ? 0.45 : 0.2);
      kick(enemy.big ? 0.9 : 0.45);
    }
  }
  enemies.push(enemy);
  return enemy;
}

function killEnemy(enemy) {
  enemy.alive = false;
  enemies.splice(enemies.indexOf(enemy), 1);
  game.kills += 1;
  // Chaque ennemi abattu recharge les sorts et rapporte du butin pour les tours.
  const worth = enemy.def.cost * (enemy.raised ? 0.3 : 1);
  for (const id of game.loadout) {
    const gauge = game.spells[id];
    gauge.charge = Math.min(spellNeed(id), gauge.charge + worth);
  }
  game.loot += worth * lootPerCost(game.level.n);
  // Le géant d'os se brise en squelettes.
  if (enemy.def.split) {
    for (let i = 0; i < enemy.def.split.count; i++) spawnEnemy('squelette', enemy.x + (Math.random() - 0.5) * 1.6, enemy.z + (Math.random() - 0.5) * 1.2, { raised: true });
  }
  if (enemy.boss) {
    enemy.model.show('death');
    fallen.push({ model: enemy.model, life: 2.5 });
  }
  countStreak();
  if (game.quiet) return;
  if (!enemy.boss) throwBody(enemy);
  fx.burst({ x: enemy.x, y: enemy.height * 0.5, z: enemy.z }, enemy.boss ? 30 : 6, { hue: enemy.def.pack === 'heroes' ? 0xb46a5a : 0xefe8d4, from: 0.14, to: enemy.boss ? 1 : 0.4, life: 0.55, speed: enemy.boss ? 2.6 : 1.3, up: 1, drag: 2.5, alpha: 0.7, spread: 0.3 });
  play(enemy.def.pack === 'heroes' ? 'fall' : 'bones', { vary: 0.18, volume: 0.6 });
  if (enemy.boss) {
    fx.shake(enemy.big ? 0.8 : 0.4);
    kick(enemy.big ? 0.8 : 0.4);
    if (enemy.big) view.slow = 0.9;
    play('impact', { rate: 0.7, vary: 0 });
    play('coins', { volume: 0.8 });
    fx.floatText({ x: enemy.x, y: enemy.height + 0.6, z: enemy.z }, `+${Math.round(worth * lootPerCost(game.level.n))} butin`, '#ffd86a');
  }
}

// Blesse un ennemi. arrow : flèche ou carreau (l'esquive, le bouclier et l'aura du capitaine
// comptent). magic : sort, boule de feu, pierre (atteint les fantômes, ignore les boucliers).
// from : centre d'une explosion, qui projette le corps au loin s'il tombe.
function hurt(enemy, damage, { arrow = false, quiet = false, from = null } = {}) {
  if (!enemy.alive) return;
  if (from) enemy.blown = from;
  if (arrow) {
    if (enemy.def.dodge && Math.random() < enemy.def.dodge) return;
    if (enemy.def.shield) damage *= enemy.def.shield;
    damage *= enemy.guarded;
  }
  enemy.hp -= damage;
  if (!quiet) enemy.flash = 1;
  if (enemy.hp <= 0) killEnemy(enemy);
}

// Auras des chefs : le capitaine protège des flèches, le porte-étendard presse le pas.
function applyAuras() {
  for (const e of enemies) {
    e.guarded = 1;
    e.haste = 1;
  }
  for (const chief of enemies) {
    const aura = chief.def.aura;
    if (!aura) continue;
    for (const e of enemies) {
      if ((e.x - chief.x) ** 2 + (e.z - chief.z) ** 2 > aura.radius * aura.radius) continue;
      if (aura.arrows) e.guarded = Math.min(e.guarded, aura.arrows);
      if (aura.speed) e.haste = Math.max(e.haste, aura.speed);
    }
  }
}

function moveEnemies(dt) {
  const power = enemyPower();
  applyAuras();
  // Ceux qui restent à distance se tiennent toujours là où on les voit.
  const holdLine = game.sightZ + 1.5;
  for (const e of [...enemies]) {
    if (!e.alive) continue;
    const def = e.def;
    e.stun = Math.max(0, e.stun - dt);
    e.frozen = Math.max(0, e.frozen - dt);
    e.flash = Math.max(0, e.flash - dt * 6);
    e.chill = Math.max(0, e.chill - dt);
    if (e.chill === 0) e.chillFactor = 1;
    const slowed = (spells.burning(e.z) ? SPELLS.flammes.slow : 1) * e.chillFactor;
    const rage = def.rage ? 1 + (def.rage - 1) * (1 - e.hp / e.maxHp) : 1;
    const rush = def.charge && !e.charged ? 1.8 : 1;
    const second = e.enraged ? def.phases.speed : 1;
    e.speedNow = e.stun > 0 ? 0 : def.speed * game.speedFactor * slowed * rage * rush * second * e.haste;
    const stopAtArmy = FIELD.front - 0.6 - e.rank - (e.boss ? 0.3 : 0);
    const stopAtWall = FIELD.wall - 0.8 - e.rank * 0.5;
    const active = e.stun === 0;

    if (active) chiefPowers(e, dt);
    if (!e.alive) continue;

    // Ceux qui restent à distance : nécromanciens, chaman, tireur d'élite, Dame des Marais,
    // arbalétriers et mages (tant que l'armée est en face d'eux). Au bout de 25 secondes sur
    // place, ils finissent par avancer : une vague ne s'éternise pas.
    let holdAt = def.raise ? def.raise.holdAt : (def.hold ?? (def.shoot && blocks(e.x) ? FIELD.front - def.shoot.range : null));
    if (holdAt !== null) holdAt = Math.max(holdAt, holdLine);
    if (holdAt !== null && e.holding < 25 && e.z >= holdAt - 0.05) {
      e.state = 'hold';
      e.holding += dt;
      e.cooldown -= dt;
      if (e.cooldown <= 0 && active) {
        if (def.raise) {
          e.cooldown = def.raise.every;
          raiseDead(e);
        } else if (def.snipe) {
          e.cooldown = def.snipe.every;
          snipe(e);
        } else if (def.shoot) {
          e.cooldown = def.shoot.every;
          shootAtArmy(e);
        } else e.cooldown = 1;
      }
      continue;
    }

    // Le sapeur et l'artificier explosent au premier contact : contre l'armée ou la muraille.
    if (def.blast) {
      e.state = 'walk';
      e.z += e.speedNow * dt;
      if (blocks(e.x) && e.z >= stopAtArmy + e.rank) explode(e, 'army');
      else if (e.z >= FIELD.wall - 0.8) explode(e, 'wall');
      continue;
    }

    // Au contact de l'armée (sauf les fantômes, qui la traversent).
    if (!def.ghost && blocks(e.x) && e.z >= stopAtArmy - 0.05) {
      e.state = 'fight';
      e.z = Math.min(e.z, stopAtArmy);
      if (def.charge && !e.charged) charge(e);
      if (active) game.armyDamage += def.dps * power * dt;
      if (def.cleave && active) {
        e.cooldown -= dt;
        if (e.cooldown <= 0) {
          e.cooldown = def.cleave.every;
          cleave(e);
        }
      }
      continue;
    }

    // Sinon, il marche vers la muraille et la frappe sans relâche.
    if (e.z < stopAtWall) {
      e.state = 'walk';
      e.z = Math.min(stopAtWall, e.z + e.speedNow * dt);
    } else {
      e.state = 'wall';
      if (active) damageWall(def.wall * power * dt);
      if (game.mods.oil > 0) hurt(e, game.mods.oil * hpScale(game.level.n) * dt, { quiet: true });
    }
  }
}

// Pouvoirs des chefs qui ne dépendent pas de leur position : soins, chaînes, bonds, rage.
function chiefPowers(e, dt) {
  const def = e.def;
  if (def.phases && !e.enraged && e.hp < e.maxHp / 2) secondPhase(e);
  if (!def.heal && !def.chains && !def.blink) return;
  e.special -= dt;
  if (e.special > 0) return;
  if (def.heal) {
    e.special = def.heal.every;
    heal(e);
  } else if (def.chains) {
    e.special = def.chains.every;
    if (inSight(e)) chain(e);
  } else {
    e.special = def.blink.every;
    if (inSight(e) && e.z < FIELD.wall - 3) blink(e);
  }
}

function raiseDead(caster, count = 1) {
  for (let i = 0; i < count && enemies.length < 90; i++) {
    const x = caster.x + (Math.random() - 0.5) * 2.4;
    const z = caster.z + 0.8 + Math.random();
    spawnEnemy('squelette', x, z, { raised: true });
    if (!game.quiet) fx.burst({ x, y: 0.3, z }, 10, { hue: 0x9dffb0, from: 0.2, to: 0.04, life: 0.7, speed: 1.2, up: 1.4, lit: 1, spread: 0.4 });
  }
  if (!game.quiet) play('summon', { volume: 0.6 });
}

// Le chaman referme les blessures des morts qui l'entourent (pas les siennes).
function heal(chief) {
  const { radius, share } = chief.def.heal;
  let healed = 0;
  for (const e of enemies) {
    if (e === chief || e.hp >= e.maxHp || (e.x - chief.x) ** 2 + (e.z - chief.z) ** 2 > radius * radius) continue;
    e.hp = Math.min(e.maxHp, e.hp + share * e.maxHp);
    healed += 1;
    if (!game.quiet) fx.burst({ x: e.x, y: e.height * 0.6, z: e.z }, 4, { hue: 0x8fe08a, from: 0.2, to: 0.04, life: 0.6, speed: 0.8, up: 1.2, lit: 1, spread: 0.3 });
  }
  if (healed > 0 && !game.quiet) play('heal', { volume: 0.5 });
}

// Les chaînes du Geôlier : l'armée ne bouge plus et ne se bat plus, le temps qu'elles tiennent.
function chain(chief) {
  game.chained = chief.def.chains.time;
  if (game.quiet) return;
  chief.model.show('attack');
  toast('Enchaînés !');
  fx.burst({ x: game.x, y: 0.8, z: FIELD.front + 0.6 }, 20, { hue: 0x9aa0aa, from: 0.25, to: 0.05, life: 0.7, speed: 2, up: 1, lit: 1, spread: halfWidth });
  fx.shake(0.3);
  play('sword', { rate: 0.5, volume: 1.4 });
}

// La sorcière spectrale disparaît et reparaît plus près de la muraille.
function blink(e) {
  const from = { x: e.x, y: 1, z: e.z };
  e.z = Math.min(FIELD.wall - 1.5, e.z + e.def.blink.jump);
  if (game.quiet) return;
  fx.burst(from, 14, { hue: 0x9fe8ff, from: 0.3, to: 0.05, life: 0.6, speed: 2, up: 1, lit: 1, spread: 0.4 });
  fx.burst({ x: e.x, y: 1, z: e.z }, 14, { hue: 0x9fe8ff, from: 0.05, to: 0.4, life: 0.6, speed: 1.5, up: 1, lit: 1, spread: 0.4 });
  play('summon', { rate: 1.4, volume: 0.6 });
}

// Morvaïn à mi-vie : il relève ses morts et presse l'attaque.
function secondPhase(e) {
  e.enraged = true;
  raiseDead(e, e.def.phases.raise);
  if (game.quiet) return;
  banner(e.def.name, 'relève ses morts !');
  flash('red');
  fx.shake(0.6);
}

// Le champion fonce sur l'armée : le premier choc emporte plusieurs soldats.
function charge(e) {
  e.charged = true;
  removeSoldiers(Math.round(e.def.charge.kills * (1 + 0.04 * game.level.n)), true);
  if (game.quiet) return;
  e.model?.show('attack');
  fx.burst({ x: e.x, y: 0.6, z: FIELD.front + 0.4 }, 20, { hue: 0xd8c8a0, from: 0.3, to: 0.9, life: 0.7, speed: 3, up: 1, drag: 2.5, alpha: 0.7, spread: 0.8 });
  fx.shake(0.5);
  flash('red');
  play('impact', { rate: 0.8, vary: 0 });
}

// Carreau d'arbalète (un soldat touché) ou boule de feu noir (plusieurs d'un coup).
function shootAtArmy(enemy) {
  const { damage, splash } = enemy.def.shoot;
  const power = enemyPower();
  const toX = game.x + (Math.random() - 0.5) * halfWidth;
  if (splash) {
    const duration = Math.max(0.6, (FIELD.front - enemy.z) / 14);
    fireballs.push({ from: new THREE.Vector3(enemy.x, 1.2, enemy.z), to: new THREE.Vector3(toX, 0.3, FIELD.front + 0.6), t: 0, duration, damage: damage * splash * power, splash: 1.2, enemy: true });
    if (!game.quiet) {
      enemy.model?.show('attack');
      play('fire', { rate: 0.6, volume: 0.7 });
    }
    return;
  }
  arrows.push({ x: enemy.x, y: 1, z: enemy.z + 0.3, enemy: true, damage: damage * power, toX });
  if (!game.quiet) play('arrow', { rate: 0.7, volume: 0.5 });
}

// Le tireur d'élite vise les archers et les mages, de très loin.
function snipe(enemy) {
  arrows.push({ x: enemy.x, y: 1.2, z: enemy.z + 0.3, enemy: true, snipe: enemy.def.snipe.kills, speed: 30, toX: game.x + (Math.random() - 0.5) * halfWidth });
  if (game.quiet) return;
  enemy.model.show('attack');
  play('arrow', { rate: 0.5, volume: 0.9 });
}

function explode(enemy, target) {
  const { blast } = enemy.def;
  const power = enemyPower();
  if (target === 'army') game.armyDamage += blast.army * power;
  else damageWall(blast.wall * power);
  enemy.hp = 0;
  killEnemy(enemy);
  if (game.quiet) return;
  const big = enemy.boss ? 2 : 1;
  fx.burst({ x: enemy.x, y: 0.4, z: enemy.z }, 22 * big, { hue: 0xffa04a, from: 0.3 * big, to: 0.05, life: 0.6, speed: 3 * big, up: 2, lit: 1, spread: 0.4 * big });
  fx.burst({ x: enemy.x, y: 0.3, z: enemy.z }, 12 * big, { hue: 0x5c5248, from: 0.4 * big, to: 1.2 * big, life: 1, speed: 1.6, up: 1, drag: 2, alpha: 0.6, spread: 0.5 * big });
  fx.shake(target === 'wall' ? 0.5 * big : 0.3 * big);
  play('impact', { rate: 0.8, vary: 0.05 });
}

// Coup du Bourreau : il fauche plusieurs soldats d'un seul geste.
function cleave(boss) {
  removeSoldiers(boss.def.cleave.kills, true);
  if (game.quiet) return;
  boss.model.show('attack');
  fx.burst({ x: boss.x, y: 0.6, z: FIELD.front + 0.5 }, 18, { hue: 0xff8a6a, from: 0.2, to: 0.05, life: 0.5, speed: 3.4, up: 1, lit: 1, spread: 0.8 });
  fx.shake(0.4);
  flash('red');
  play('sword', { volume: 2, rate: 0.6 });
}

function damageWall(amount) {
  game.wallHp -= amount;
  wallHit = 1;
  if (game.wallHp <= 0) defeat();
}

// ---------- Corps projetés, séries ----------

// Un ennemi abattu est projeté en arrière (ou loin d'une explosion) ; s'il quitte la chaussée,
// il tombe dans le vide en tournoyant.
const corpses = []; // { kind, x, y, z, vx, vy, vz, ax, az, angle, spin, landed, life, scale, phase }
const MAX_CORPSES = 70;
const tumble = new THREE.Quaternion();
const tumbleAxis = new THREE.Vector3();

function throwBody(enemy) {
  if (corpses.length >= MAX_CORPSES) corpses.shift();
  let vx = (Math.random() - 0.5) * 2;
  let vz = -1.5 - Math.random() * 2;
  let vy = 2.5 + Math.random() * 1.5;
  if (enemy.blown) {
    const dx = enemy.x - enemy.blown.x;
    const dz = enemy.z - enemy.blown.z;
    const d = Math.hypot(dx, dz) || 1;
    const force = 4 + Math.random() * 3;
    vx = (dx / d) * force + (Math.random() - 0.5);
    vz = (dz / d) * force;
    vy = 4 + Math.random() * 2;
  }
  // Près du bord, ils basculent volontiers par-dessus le parapet.
  if (Math.abs(enemy.x) > H - 1.4) vx += Math.sign(enemy.x) * (1 + Math.random() * 2);
  const length = Math.hypot(vx, vz) || 1;
  corpses.push({ kind: enemy.kind, x: enemy.x, y: 0.05, z: enemy.z, vx, vy, vz, ax: vz / length, az: -vx / length, angle: 0, spin: 5 + Math.random() * 6, landed: false, life: 1, scale: enemy.def.scale, phase: enemy.phase });
}

function moveCorpses(dt) {
  for (let i = corpses.length - 1; i >= 0; i--) {
    const c = corpses[i];
    if (c.landed) {
      // Couché sur les pavés, il s'efface.
      c.life -= dt * 1.4;
      c.y -= dt * 0.4;
      if (c.life <= 0) corpses.splice(i, 1);
      continue;
    }
    c.vy -= 16 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.z += c.vz * dt;
    const onRoad = Math.abs(c.x) < H + 0.3 && c.z < FIELD.wall + 0.3;
    if (onRoad && c.y <= 0 && c.vy < 0) {
      c.y = 0;
      c.landed = true;
      c.angle = Math.PI / 2;
    } else c.angle += c.spin * dt;
    if (c.y < -20) corpses.splice(i, 1);
  }
}

// Série : des ennemis abattus coup sur coup (moins de 2 secondes entre deux). Tous les 25, une
// prime de butin.
const STREAK_NAMES = { 25: 'Carnage !', 50: 'Massacre !', 75: 'Hécatombe !', 100: 'Légende !' };
function countStreak() {
  game.streak = game.streakTimer > 0 ? game.streak + 1 : 1;
  game.streakTimer = 2;
  if (game.streak % 25 !== 0) return;
  const bonus = Math.round(8 + 2 * game.level.n);
  game.loot += bonus;
  if (game.quiet) return;
  toast(`${STREAK_NAMES[game.streak] ?? 'Légende !'} +${bonus} butin`);
  play('coins', { volume: 1.1 });
  kick(0.3);
}

// ---------- Tirs de l'armée ----------

const archerRate = () => SOLDIERS.archer.fire / game.mods.archerRate;

// Volées de flèches : au plus ARROWS_PER_SECOND flèches par seconde, tirées par des archers pris
// au hasard ; chacune porte une part des dégâts de toute la compagnie. Ils ne tirent que sur les
// ennemis visibles. Sans ennemi en vue, ils tirent droit devant, dans les portes : une flèche
// plantée dans une porte n'ajoute que peu, une grande armée ne fait pas exploser les portes.
const ARROWS_PER_SECOND = 12;
const ARROW_SPEED = 26;
let volley = 0;
function shoot(dt) {
  if (game.chained > 0) return;
  const anyEnemy = enemies.some(inSight);
  const anyGate = rows.some((row) => !row.passed && row.z >= game.sightZ);
  const archers = units.archer;
  const shots = game.army.archer / archerRate(); // flèches par seconde de toute la compagnie
  const rate = Math.min(ARROWS_PER_SECOND, shots);
  volley = (anyEnemy || anyGate) && archers.length ? volley + rate * dt : 0;
  while (volley >= 1) {
    volley -= 1;
    const unit = archers[Math.floor(Math.random() * archers.length)];
    unit.shooting = 0.5;
    if (arrows.length >= MAX_ARROWS) continue;
    // Les archers visent en priorité ce qui menace la muraille : les sapeurs, puis ceux qui
    // débordent l'armée, puis les plus avancés.
    let target = null;
    let best = -Infinity;
    for (const e of enemies) {
      if (!inSight(e)) continue;
      const distance = Math.hypot(e.x - unit.x, e.z - unit.z);
      if (distance > SOLDIERS.archer.range) continue;
      const leaking = e.state === 'wall' || (!blocks(e.x) && e.z > FIELD.spawn + 6) || e.def.ghost;
      // Ceux qui tirent de loin sur l'armée (arbalétriers, mages, tireur) passent aussi avant.
      const score = e.z + (leaking ? 18 : 0) + (e.def.blast ? 14 : 0) + (e.state === 'hold' ? 14 : 0) + Math.random() * 6;
      if (score > best) {
        best = score;
        target = e;
      }
    }
    let vx = 0;
    let vz = -1;
    if (target) {
      const lead = Math.hypot(target.x - unit.x, target.z - unit.z) / ARROW_SPEED;
      const dx = target.x - unit.x;
      const dz = Math.min(FIELD.wall, target.z + target.speedNow * lead) - unit.z;
      const length = Math.hypot(dx, dz) || 1;
      vx = dx / length;
      vz = dz / length;
    }
    arrows.push({ x: unit.x + (Math.random() - 0.5) * 0.1, y: 1, z: unit.z - 0.4, vx: vx * ARROW_SPEED, vz: vz * ARROW_SPEED, speed: ARROW_SPEED, travelled: 0, range: SOLDIERS.archer.range, damage: (archerDamage() * shots) / rate, pierce: game.mods.pierce, hit: null, free: !target });
    if (!game.quiet) play('arrow', { volume: 0.3 });
  }
  const mages = units.mage;
  const mageWeight = mages.length ? game.army.mage / mages.length : 0;
  for (const unit of mages) {
    unit.cooldown -= dt;
    if (unit.cooldown > 0) continue;
    // L'ennemi visible le plus proche de la ligne, à portée et pas trop sur le côté.
    let target = null;
    for (const e of enemies) {
      if (!inSight(e) || e.z < FIELD.front - SOLDIERS.mage.range || Math.abs(e.x - unit.x) > 4.5) continue;
      if (!target || e.z > target.z) target = e;
    }
    if (!target) continue;
    unit.cooldown = SOLDIERS.mage.fire * (0.85 + Math.random() * 0.3);
    unit.shooting = 0.8;
    const duration = 0.7;
    const to = new THREE.Vector3(target.x, 0.1, Math.min(target.z + target.speedNow * duration, FIELD.wall));
    fireballs.push({ from: new THREE.Vector3(unit.x, 1.2, unit.z), to, t: 0, duration, damage: mageDamage() * mageWeight, splash: SOLDIERS.mage.splash * game.mods.mageSplash });
    if (!game.quiet) play('fire', { volume: 0.6 });
  }
}

// Flèche tirée d'une tour : elle part du sommet et vise là où sera la cible.
function fireArrow(from, target, damage, { range = 20, pierce = 0, bolt = false, speed = ARROW_SPEED } = {}) {
  if (arrows.length >= MAX_ARROWS) return;
  const lead = Math.hypot(target.x - from.x, target.z - from.z) / speed;
  const dx = target.x - from.x;
  const dz = Math.min(FIELD.wall, target.z + target.speedNow * lead) - from.z;
  const length = Math.hypot(dx, dz) || 1;
  arrows.push({ x: from.x, y: from.y, z: from.z, vx: (dx / length) * speed, vz: (dz / length) * speed, speed, travelled: 0, range, damage, pierce, bolt, hit: null, sink: true });
  if (!game.quiet && !bolt) play('arrow', { volume: 0.25 });
}

// Archers des remparts : ils tirent sur les ennemis au pied de la muraille.
let rampartTimer = 0;
function rampartArchers(dt) {
  rampartTimer -= dt;
  if (rampartTimer > 0) return;
  rampartTimer = 0.5;
  // Ils visent d'abord les sapeurs qui approchent, puis ceux qui frappent la muraille.
  const attackers = enemies.filter((e) => e.state === 'wall' || e.z > FIELD.wall - 7);
  if (attackers.length === 0) return;
  const sappers = attackers.filter((e) => e.def.blast);
  const pool = sappers.length ? sappers : attackers;
  const target = pool.reduce((a, b) => (b.z > a.z ? b : a));
  const damage = WALL.archers * (1 + 0.35 * built('muraille')) * game.mods.wallArchers * hpScale(game.level.n) * 0.5;
  arrows.push({ x: target.x + (Math.random() - 0.5) * 0.4, y: 2.2, z: FIELD.wall + 0.2, down: true, target, damage });
}

function flyArrows(dt) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const arrow = arrows[i];
    // Trait ennemi : il vole vers l'armée.
    if (arrow.enemy) {
      arrow.z += (arrow.speed ?? 18) * dt;
      arrow.x += (arrow.toX - arrow.x) * Math.min(1, dt * 3);
      if (arrow.z >= FIELD.front + 0.6) {
        if (blocks(arrow.x)) {
          if (arrow.snipe) removeShooters(arrow.snipe);
          else game.armyDamage += arrow.damage;
        }
        arrows.splice(i, 1);
      }
      continue;
    }
    // Flèche des remparts : elle plonge sur sa cible.
    if (arrow.down) {
      arrow.z -= 20 * dt;
      arrow.y = Math.max(0.6, arrow.y - 3 * dt);
      if (!arrow.target.alive || arrow.z <= arrow.target.z) {
        if (arrow.target.alive) hurt(arrow.target, arrow.damage, { arrow: true });
        arrows.splice(i, 1);
      }
      continue;
    }
    const before = arrow.z;
    arrow.x += arrow.vx * dt;
    arrow.z += arrow.vz * dt;
    arrow.travelled += arrow.speed * dt;
    if (arrow.sink) arrow.y += (0.9 - arrow.y) * Math.min(1, dt * 2.5); // tirée du haut d'une tour
    let done = Math.abs(arrow.x) > H + 3 || arrow.z < game.sightZ - 2;
    // Une flèche tirée sans cible se plante dans la porte sur sa route (et fait monter son chiffre).
    for (const row of rows) {
      if (!arrow.free || done || row.passed || row.z > before || row.z < arrow.z) continue;
      const half = row.halves[arrow.x < 0 ? 0 : 1];
      if (half.gate.op === 'add') {
        half.gate.value += half.gate.armored ? GATES.armoredGain : GATES.arrowGain;
        row.bump(half);
      }
      done = true;
    }
    if (!done) {
      for (const e of enemies) {
        const reach = 0.42 + (e.boss ? 0.6 : 0);
        if ((e.x - arrow.x) ** 2 + (e.z - arrow.z) ** 2 > reach * reach || arrow.hit?.has(e)) continue;
        hurt(e, arrow.damage, { arrow: true });
        if (arrow.pierce > 0) {
          arrow.pierce -= 1;
          (arrow.hit ??= new Set()).add(e);
          continue;
        }
        done = true;
        break;
      }
    }
    if (done || arrow.travelled > arrow.range) arrows.splice(i, 1);
  }
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const ball = fireballs[i];
    ball.t += dt / ball.duration;
    if (ball.t < 1) continue;
    fireballs.splice(i, 1);
    if (ball.enemy) {
      // Boule de feu noir d'un mage ennemi : elle emporte plusieurs soldats si l'armée est là.
      if (blocks(ball.to.x)) game.armyDamage += ball.damage;
      if (!game.quiet) fx.burst({ x: ball.to.x, y: 0.4, z: ball.to.z }, 16, { hue: 0xb36bff, from: 0.35, to: 0.05, life: 0.6, speed: 2.6, up: 1.4, lit: 1, spread: 0.5 });
      continue;
    }
    for (const e of [...enemies]) if (inSight(e) && (e.x - ball.to.x) ** 2 + (e.z - ball.to.z) ** 2 <= ball.splash ** 2) hurt(e, ball.damage, { from: ball.to });
    if (!game.quiet) {
      fx.burst({ x: ball.to.x, y: 0.3, z: ball.to.z }, 12, { hue: 0xff8a3a, from: 0.3, to: 0.05, life: 0.5, speed: 2.2, up: 1.4, lit: 1, spread: 0.3 });
      play('impact', { volume: 0.3, rate: 1.3 });
    }
  }
}

// Mêlée : les chevaliers frappent les ennemis au contact, le plus proche du capitaine d'abord.
// Sans chevaliers, archers et mages se défendent comme ils peuvent. Enchaînés, ils ne font rien.
function melee(dt) {
  if (game.chained > 0) return;
  const engaged = enemies.filter((e) => e.state === 'fight');
  if (engaged.length === 0) return;
  engaged.sort((a, b) => Math.abs(a.x - game.x) - Math.abs(b.x - game.x));
  let damage = (game.army.chevalier * knightDps() + (game.army.archer + game.army.mage) * 0.25) * dt;
  for (const e of engaged) {
    if (damage <= 0) break;
    const take = Math.min(damage, e.hp);
    hurt(e, take, { quiet: Math.random() > 0.15 });
    damage -= take;
  }
  if (!game.quiet && Math.random() < dt * 8) play('sword', { volume: 0.4, vary: 0.2 });
}

// ---------- Portes ----------

function crossGates() {
  const fog = enemies.some((e) => e.def.fog);
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    row.refresh(fog);
    if (!row.passed && row.z >= FIELD.front - 0.1) {
      const index = game.x < 0 ? 0 : 1;
      row.cross(index);
      applyGate(row.halves[index].gate, index);
    }
    if (row.z > FIELD.wall + 4) {
      row.dispose();
      rows.splice(i, 1);
    }
  }
}

// Effet d'une porte franchie. Renvoie le texte à afficher.
function applyGate(gate, index) {
  const before = { ...game.army };
  // Multiplie toute l'armée ; cap : soldats gagnés au plus (inscrit sur la porte).
  const all = (factor, cap = Infinity) => {
    const total = soldierCount();
    if (factor > 1 && total > 0) factor = 1 + Math.min(total * (factor - 1), cap) / total;
    for (const type of SOLDIER_TYPES) game.army[type] = Math.max(0, Math.round(game.army[type] * factor));
  };
  let text = '';
  let good = true;
  switch (gate.op) {
    case 'add': {
      let value = Math.round(gate.value);
      if (value >= 0) {
        value = Math.round(value * (1 + game.mods.gateBonus));
        if (gate.unit) {
          const unit = gate.unit === 'mage' && !magesUnlocked() ? 'archer' : gate.unit;
          game.army[unit] += value;
          text = `+${value} ${SOLDIERS[unit].name.toLowerCase()}`;
        } else {
          // Une porte « − » que les flèches ont fait passer en positif : des renforts de tout type.
          const total = Math.max(1, soldierCount());
          for (const type of SOLDIER_TYPES) game.army[type] += Math.round((value * (game.army[type] || (type === 'chevalier' ? 1 : 0))) / total);
          text = `+${value} soldats`;
        }
      } else {
        const loss = Math.round(-value * game.mods.malus);
        removeSoldiers(loss);
        text = `−${loss} soldats`;
        good = false;
      }
      break;
    }
    case 'mul': {
      const factor = gate.value + game.mods.multi;
      const before = soldierCount();
      all(factor, gate.cap);
      text = soldierCount() - before < before * (factor - 1) - 1 ? `+${Math.round(soldierCount() - before)} soldats` : `×${factor} !`;
      break;
    }
    case 'div': {
      all(1 / (1 + (gate.value - 1) * game.mods.malus));
      text = `÷${gate.value}`;
      good = false;
      break;
    }
    case 'gamble': {
      good = Math.random() < 0.5;
      all(good ? 3 + game.mods.multi : 1 / (1 + game.mods.malus), gate.cap);
      text = good ? 'Pari gagné : ×3 !' : 'Pari perdu : ÷2';
      break;
    }
    case 'swap': {
      const moved = game.army[gate.from];
      game.army[gate.to] += moved;
      game.army[gate.from] = 0;
      if (gate.from === 'chevalier') game.wounds = 0;
      text = `${moved} ${SOLDIERS[gate.from].name.toLowerCase()} → ${SOLDIERS[gate.to].name.toLowerCase()}`;
      break;
    }
    case 'sacrifice': {
      const loss = Math.round(soldierCount() * 0.25 * game.mods.malus);
      removeSoldiers(loss);
      const emptiest = game.loadout.reduce((a, b) => (game.spells[a].charge / spellNeed(a) <= game.spells[b].charge / spellNeed(b) ? a : b));
      game.spells[emptiest].charge = spellNeed(emptiest);
      text = `−${loss} soldats, ${SPELLS[emptiest].short} prêt`;
      good = false;
      break;
    }
    case 'pact': {
      game.speedFactor = 1.3;
      game.goldFactor *= 2;
      text = 'Pacte : or ×2';
      break;
    }
    case 'loot': {
      game.loot += gate.value;
      text = `+${gate.value} butin`;
      if (!game.quiet) play('coins', { volume: 0.8 });
      break;
    }
  }
  const at = { x: (index === 0 ? -1 : 1) * H * 0.5, z: FIELD.front };
  syncUnits({ x: at.x, z: at.z - 1 });
  if (game.quiet) return text;
  fx.floatText({ x: at.x, y: 2.8, z: at.z - 1 }, text, good ? '#bfe0ff' : '#ffb9a3');
  fx.burst({ x: at.x, y: 1, z: at.z }, 18, { hue: good ? 0x8fc4ff : 0xff7a5c, from: 0.2, to: 0.05, life: 0.7, speed: 2.2, up: 1.6, lit: 1, spread: 1.2 });
  fx.burst({ x: at.x, y: 2, z: at.z }, 14, { hue: 0x8a5a30, from: 0.16, to: 0.1, life: 0.9, speed: 3, up: 2.2, gravity: 9, alpha: 1, spread: 1.4 });
  kick(0.25);
  bumpArmy = good;
  play(good ? 'ready' : 'fall');
  if (!good && soldierCount() < SOLDIER_TYPES.reduce((s, t) => s + before[t], 0)) flash('red');
  return text;
}

// ---------- Sorts ----------

const spells = createSpells({ scene, fx, enemies, hurt, play: (...args) => !game.quiet && play(...args), flash: () => flash('bolt'), viewDir, arrowGeometry, arrowMaterial, inSight });
const spellNeed = (id) => SPELLS[id].cost * (1 - Math.min(0.5, 0.06 * built('grimoire'))) * game.mods.recharge + SPELLS[id].growth * game.spells[id].casts;
const spellReady = (id) => Boolean(game.spells[id]) && game.spells[id].charge >= spellNeed(id) - 1e-6;
const grimoire = () => 1 + 0.12 * built('grimoire');

function castSpell(id) {
  if (!fighting() || !game.spells[id]) return false;
  if (!spellReady(id)) return toast(`${SPELLS[id].name} : ${Math.floor((game.spells[id].charge / spellNeed(id)) * 100)} %`), false;
  let done;
  if (spells.handles(id)) {
    if (!enemies.some(inSight)) return toast('Aucun ennemi en vue'), false;
    done = spells.cast(id, spellPower());
  } else done = castOnArmy(id);
  if (!done) return false;
  game.spells[id].charge = 0;
  game.spells[id].casts += 1;
  return true;
}

// Sorts qui agissent sur l'armée ou la muraille.
function castOnArmy(id) {
  switch (id) {
    case 'renforts': {
      const count = Math.round((SPELLS.renforts.knights + SPELLS.renforts.perLevel * game.level.n) * grimoire());
      game.army.chevalier += count;
      syncUnits({ x: game.x, z: FIELD.wall - 1 });
      if (!game.quiet) {
        fx.floatText({ x: game.x, y: 2.8, z: FIELD.front + 1 }, `+${count} chevaliers`, '#bfe0ff');
        play('horn', { rate: 1.2, vary: 0 });
      }
      return true;
    }
    case 'reparation': {
      if (game.wallHp >= game.wallMax - 0.5) return toast('La muraille est intacte'), false;
      game.wallHp = Math.min(game.wallMax, game.wallHp + SPELLS.reparation.share * grimoire() * game.wallMax);
      if (!game.quiet) {
        for (let x = -H; x <= H; x += 1.4) fx.burst({ x, y: 1.4, z: FIELD.wall + 0.3 }, 4, { hue: 0x9fe08a, from: 0.25, to: 0.05, life: 0.8, speed: 1, up: 1.6, lit: 1, spread: 0.5 });
        play('build');
        play('heal', { volume: 0.6 });
      }
      return true;
    }
    case 'benediction':
      game.blessed = SPELLS.benediction.time * grimoire();
      if (!game.quiet) {
        fx.burst({ x: game.x, y: 1.2, z: FIELD.front + 0.8 }, 30, { hue: 0xffe08a, from: 0.3, to: 0.05, life: 1, speed: 1.6, up: 2, lit: 1, spread: halfWidth });
        play('heal');
        play('ready', { volume: 0.6 });
      }
      return true;
    default:
      return false;
  }
}

// ---------- Cartes entre les vagues ----------

function freshMods() {
  return { archerDamage: 1, archerRate: 1, knightHp: 0, knightDps: 1, mageDamage: 1, mageSplash: 1, oil: 0, wallArchers: 1, gateBonus: 0, malus: 1, multi: 0, recharge: 1, pierce: 0, gold: 1 };
}

const CARD_EFFECTS = {
  flechesFeu: (m) => (m.archerDamage *= 1.4),
  arcsLongs: (m) => (m.archerRate *= 1.3),
  plates: (m) => (m.knightHp += 2),
  lames: (m) => (m.knightDps *= 1.5),
  braises: (m) => (m.mageDamage *= 1.5),
  souffle: (m) => (m.mageSplash *= 1.4),
  renfortsK: () => (game.army.chevalier += 6 + 2 * game.level.n),
  renfortsA: () => (game.army.archer += 6 + 2 * game.level.n),
  macons: () => {
    game.wallMax *= 1.2;
    game.wallHp = Math.min(game.wallMax, game.wallHp + 0.3 * game.wallMax);
  },
  huile: (m) => (m.oil += 3),
  remparts: (m) => (m.wallArchers *= 2),
  benediction: (m) => (m.gateBonus += 0.3),
  contre: (m) => (m.malus *= 0.5),
  multi: (m) => (m.multi += 1),
  echo: (m) => (m.recharge *= 0.65),
  percant: (m) => (m.pierce += 1),
  butin: (m) => (m.gold *= 1.5),
};

let offered = [];
function offerCards() {
  const pool = Object.keys(CARDS).filter((id) => CARDS[id].needs !== 'mage' || magesUnlocked() || game.army.mage > 0);
  offered = [];
  while (offered.length < 3 && pool.length > 0) offered.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  game.phase = 'cards';
  if (game.quiet) return;
  ui.hint.hidden = true;
  ui.cardList.innerHTML = '';
  offered.forEach((id, i) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `card ${CARDS[id].icon}`;
    card.innerHTML = `<span class="card-name">${CARDS[id].name}</span><span class="card-text">${CARDS[id].text}</span>`;
    card.addEventListener('click', () => chooseCard(i));
    ui.cardList.append(card);
  });
  ui.cards.hidden = false;
}

function chooseCard(index) {
  if (game.phase !== 'cards') return;
  const id = offered[index];
  CARD_EFFECTS[id](game.mods);
  ui.cards.hidden = true;
  syncUnits();
  if (!game.quiet) {
    blip(780);
    toast(CARDS[id].name);
  }
  startWave(game.wave + 1);
}

// ---------- Déroulé d'un niveau ----------

let level = null;

function clearBattle() {
  for (const e of enemies) e.model?.dispose();
  enemies.length = 0;
  queue.length = 0;
  for (const row of rows) row.dispose();
  rows.length = 0;
  arrows.length = 0;
  fireballs.length = 0;
  corpses.length = 0;
  spells.clear();
  towers.clear();
  closeTowerMenu();
  fx.clear();
}

// withScreens : false pour les parties simulées (pas d'écrans ni d'annonces).
function startLevel(n, withScreens = true) {
  clearBattle();
  setRegion(regionOf(n));
  level = makeLevel(n, save.retries[n] ?? 0);
  const wallMax = WALL.hp * (1 + WALL.perLevel * (n - 1)) * (1 + 0.15 * built('muraille'));
  Object.assign(game, {
    level,
    wave: -1,
    army: { chevalier: 5 + 2 * built('caserne'), archer: 4 + 2 * built('archerie'), mage: built('mages') },
    wounds: 0,
    x: 0,
    target: 0,
    wallHp: wallMax,
    wallMax,
    mods: freshMods(),
    loadout: [...save.loadout],
    spells: Object.fromEntries(save.loadout.map((id) => [id, { charge: 0, casts: 0 }])),
    loot: LOOT.start,
    speedFactor: 1,
    goldFactor: 1,
    armyDamage: 0,
    kills: 0,
    chained: 0,
    blessed: 0,
    streak: 0,
    streakTimer: 0,
    garrisonTimer: GARRISON.every,
    phase: 'intro',
    timer: withScreens ? 2.6 : 0,
    reward: 0,
  });
  for (const type of SOLDIER_TYPES) units[type].length = 0;
  syncUnits({ x: 0, z: FIELD.front + 4 });
  captain.show('idle');
  if (!withScreens) return;
  buildSpellDock();
  ui.menu.hidden = true;
  ui.end.hidden = true;
  ui.dock.hidden = false;
  ui.levelLabel.textContent = `Niveau ${n}`;
  ui.waveLabel.textContent = `${level.waves.length} vagues`;
  ui.hint.hidden = n > 1;
  banner(`Niveau ${n}`, level.region);
  play('horn', { vary: 0.02 });
  view.intro = 1;
  view.outro = 0;
}

// Une vague : ses ennemis, ses chefs et ses rangées de portes arrivent chacun à son heure.
function startWave(w) {
  game.wave = w;
  game.phase = 'wave';
  game.speedFactor = 1;
  game.waveClock = 0;
  queue.length = 0;
  const wave = level.waves[w];
  for (const event of wave.events) {
    if (event.type === 'group') {
      for (let i = 0; i < event.count; i++) queue.push({ type: 'enemy', kind: event.kind, x: event.lane + (Math.random() - 0.5) * 1.6, at: event.at + i * event.gap });
    } else queue.push({ ...event });
  }
  queue.sort((a, b) => a.at - b.at);
  if (game.quiet) return;
  ui.waveLabel.textContent = `Vague ${w + 1}/${level.waves.length}`;
  ui.preview.innerHTML = `<b>Vague ${w + 1}</b> · ${describeWave(wave)}`;
  ui.preview.hidden = false;
  banner(w === level.waves.length - 1 ? 'Dernière vague' : `Vague ${w + 1}`);
  play('horn', { vary: 0.02 });
  kick(0.35);
}

function updatePhase(dt) {
  if (game.phase === 'intro') {
    game.timer -= dt;
    if (game.timer <= 0) startWave(0);
    return;
  }
  if (game.phase !== 'wave') return;
  game.waveClock += dt;
  while (queue.length > 0 && queue[0].at <= game.waveClock) {
    const next = queue.shift();
    if (next.type === 'enemy') spawnEnemy(next.kind, next.x, FIELD.spawn - Math.random() * 2);
    else if (next.type === 'boss') spawnEnemy(next.kind, next.lane, FIELD.spawn - 1, { chief: next.big ? 'big' : 'mini' });
    else if (next.type === 'gates') rows.push(buildGateRow(scene, next.gates.map((g) => ({ ...g })), FIELD.spawn - 2));
  }
  if (queue.length === 0 && enemies.length === 0 && !rows.some((row) => !row.passed)) {
    if (game.wave >= level.waves.length - 1) victory();
    else offerCards();
  }
}

function victory() {
  if (!fighting()) return;
  game.phase = 'won';
  game.timer = 2.4;
  const ratio = game.wallHp / game.wallMax;
  game.stars = ratio >= 0.7 ? 3 : ratio >= 0.35 ? 2 : 1;
  const n = level.n;
  const first = !save.stars[n];
  game.reward = Math.round((REWARD.base + REWARD.perLevel * n) * (1 + 0.25 * (game.stars - 1)) * game.mods.gold * game.goldFactor * (first ? 2 : 1));
  save.gold += game.reward;
  save.stars[n] = Math.max(save.stars[n] ?? 0, game.stars);
  save.level = Math.max(save.level, n + 1);
  delete save.retries[n];
  fixLoadout();
  store();
  captain.show('cheer');
  closeTowerMenu();
  if (game.quiet) return;
  play('horn', { rate: 1.33, vary: 0 });
  play('coins', { volume: 1.4 });
}

function defeat() {
  if (!fighting()) return;
  game.phase = 'lost';
  game.timer = 2.4;
  game.wallHp = 0;
  game.reward = Math.round(10 + game.kills * 0.4);
  save.gold += game.reward;
  save.retries[level.n] = (save.retries[level.n] ?? 0) + 1;
  store();
  captain.show('death');
  closeTowerMenu();
  if (game.quiet) return;
  play('horn', { rate: 0.62, vary: 0 });
  flash('red');
  fx.shake(0.8);
}

function showEnd() {
  const won = game.phase === 'won';
  ui.end.classList.toggle('lost', !won);
  ui.endTitle.textContent = won ? 'Hautval tient bon !' : 'La muraille est tombée';
  ui.endStars.innerHTML = won ? [1, 2, 3].map((s) => `<span class="${s <= game.stars ? 'on' : ''}">★</span>`).join('') : '';
  ui.endText.textContent = won
    ? `Muraille à ${Math.round((100 * game.wallHp) / game.wallMax)} %, ${game.kills} morts renvoyés à la poussière.`
    : `${game.kills} morts sont tombés avant la brèche. Renforce le château et reviens : l'ennemi a laissé des plumes, il sera moins nombreux.`;
  ui.endGold.innerHTML = `<i class="coin"></i> +${game.reward} or`;
  ui.next.textContent = won ? 'Continuer' : 'Réessayer';
  ui.gold.textContent = save.gold.toLocaleString('fr-FR');
  ui.end.hidden = false;
  ui.dock.hidden = true;
  ui.preview.hidden = true;
  ui.hint.hidden = true;
}

// ---------- Boucle de jeu ----------

let wallHit = 0;

// Fait avancer la partie de `dt` secondes (sans rien dessiner).
function update(dt) {
  game.clock += dt;
  if (game.phase === 'won' || game.phase === 'lost') {
    game.timer -= dt;
    if (game.timer <= 0 && ui.end.hidden && !game.quiet) showEnd();
  }
  if (!level || game.phase === 'menu' || game.phase === 'cards') return;
  updatePhase(dt);
  game.chained = Math.max(0, game.chained - dt);
  game.blessed = Math.max(0, game.blessed - dt);
  const step = ARMY.speed * dt;
  if (game.chained === 0) game.x += Math.max(-step, Math.min(step, game.target - game.x));
  formation(dt); // les soldats prennent place dès l'annonce du niveau
  if (!fighting()) return;
  // Plus d'ennemi à repousser : les portes restantes descendent plus vite.
  const rowSpeed = queue.length === 0 && enemies.length === 0 ? GATES.speed * 3 : GATES.speed;
  for (const row of rows) row.update(dt, rowSpeed);
  crossGates();
  moveEnemies(dt);
  melee(dt);
  shoot(dt);
  rampartArchers(dt);
  towers.update(dt);
  flyArrows(dt);
  spells.update(dt);
  moveCorpses(dt);
  game.streakTimer = Math.max(0, game.streakTimer - dt);
  if (game.streakTimer === 0) game.streak = 0;
  if (game.armyDamage > 0) resolveArmyDamage();
  garrison(dt);
}

// La garnison du château : quand l'armée est presque anéantie, des chevaliers sortent tenir la route.
function garrison(dt) {
  game.garrisonTimer -= dt;
  if (game.garrisonTimer > 0) return;
  game.garrisonTimer = GARRISON.every;
  const floor = GARRISON.base + GARRISON.perLevel * game.level.n;
  const missing = Math.floor(floor - soldierCount());
  if (missing <= 0) return;
  game.army.chevalier += missing;
  syncUnits({ x: game.x, z: FIELD.wall - 1 });
  if (game.quiet) return;
  toast(`La garnison sort : +${missing} chevaliers`);
  play('horn', { rate: 1.1, vary: 0 });
}

// ---------- Dessin ----------

const matrix = new THREE.Matrix4();
const spot = new THREE.Vector3();
const forward = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const backward = new THREE.Quaternion();
const aim = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);
const arrowScale = new THREE.Vector3(1.6, 1.6, 1.6);
const boltScale = new THREE.Vector3(3.2, 3.2, 3.2);
const ballScale = new THREE.Vector3(1, 1, 1);
// Teintes des ennemis : gelés, ralentis par le givre, frappés.
const TINT = { plain: new THREE.Color(1, 1, 1), frozen: new THREE.Color(0.55, 0.85, 1.7), chilled: new THREE.Color(0.75, 0.92, 1.3), hit: new THREE.Color(1.7, 1.35, 1.25) };

function draw(dt) {
  crowd.begin();
  const battle = enemies.some((e) => e.state === 'fight') && game.chained === 0;
  for (const type of SOLDIER_TYPES) {
    for (const unit of units[type]) {
      unit.shooting = Math.max(0, (unit.shooting ?? 0) - dt);
      const clip = unit.moving ? 'run' : (type === 'chevalier' ? battle : unit.shooting > 0) ? 'fight' : 'idle';
      crowd.put(type, clip, unit.x, 0, unit.z, Math.PI, game.clock + unit.phase, SOLDIERS[type].scale * unit.grow);
    }
  }
  for (const e of enemies) {
    if (e.boss) {
      e.model.model.position.set(e.x, 0, e.z);
      e.model.show(e.state === 'fight' || e.state === 'wall' ? 'attack' : e.state === 'hold' ? 'taunt' : 'walk');
      continue;
    }
    const clip = e.state === 'walk' ? 'walk' : e.state === 'hold' ? 'idle' : 'fight';
    const time = e.stun > 0 ? e.phase : game.clock * (clip === 'walk' ? e.def.walkSpeed * game.speedFactor * e.haste : 1) + e.phase;
    const tint = e.frozen > 0 ? TINT.frozen : e.flash > 0.3 ? TINT.hit : e.chill > 0 ? TINT.chilled : TINT.plain;
    crowd.put(e.kind, clip, e.x, 0, e.z, 0, time, e.def.scale * (1 + 0.12 * e.flash), tint);
  }
  for (const c of corpses) {
    tumble.setFromAxisAngle(tumbleAxis.set(c.ax, 0, c.az), c.angle);
    crowd.put(c.kind, 'idle', c.x, c.y, c.z, tumble, c.phase, c.scale * (c.landed ? 0.4 + 0.6 * c.life : 1), TINT.plain);
  }
  crowd.end();
  for (const e of enemies) if (e.boss && e.stun === 0) e.model.update(dt * game.speed);
  for (let i = fallen.length - 1; i >= 0; i--) {
    fallen[i].model.update(dt);
    if ((fallen[i].life -= dt) > 0) continue;
    fallen[i].model.dispose();
    fallen.splice(i, 1);
  }

  arrowMesh.count = Math.min(MAX_ARROWS, arrows.length);
  for (let i = 0; i < arrowMesh.count; i++) {
    const a = arrows[i];
    // La flèche pointe dans le sens où elle vole.
    const facing = a.vx !== undefined ? aim.setFromAxisAngle(up, Math.atan2(a.vx, a.vz)) : a.enemy ? backward : forward;
    arrowMesh.setMatrixAt(i, matrix.compose(spot.set(a.x, a.y, a.z), facing, a.bolt ? boltScale : arrowScale));
  }
  arrowMesh.instanceMatrix.needsUpdate = true;
  let ours = 0;
  let theirs = 0;
  for (const b of fireballs) {
    spot.lerpVectors(b.from, b.to, b.t);
    spot.y += Math.sin(Math.PI * b.t) * (b.enemy ? 1.4 : 2.2);
    const mesh = b.enemy ? darkFireMesh : fireMesh;
    const index = b.enemy ? theirs++ : ours++;
    if (index >= mesh.instanceMatrix.count) continue;
    mesh.setMatrixAt(index, matrix.compose(spot, backward, ballScale));
    if (!game.quiet && Math.random() < 0.6) fx.emit({ x: spot.x, y: spot.y, z: spot.z, life: 0.3, from: 0.3, to: 0.05, hue: b.enemy ? 0x9b5bff : 0xff8a3a, alpha: 0.8, lit: 1 });
  }
  fireMesh.count = Math.min(ours, fireMesh.instanceMatrix.count);
  darkFireMesh.count = Math.min(theirs, darkFireMesh.instanceMatrix.count);
  fireMesh.instanceMatrix.needsUpdate = true;
  darkFireMesh.instanceMatrix.needsUpdate = true;

  captain.model.position.set(game.x, 0, FIELD.front + 0.15);
  const moving = Math.abs(game.target - game.x) > 0.1 && game.chained === 0;
  if (fighting()) captain.show(moving ? 'run' : battle ? 'fight' : 'idle');
  captain.update(dt);
  spells.animate(dt * game.speed);
  towers.animate(dt, game.clock, (index) => !towers.slots[index].tower && game.loot >= cheapestTower);

  // Halo de la bénédiction et chaînes du Geôlier, autour de l'armée.
  const around = halfWidth + 0.7;
  blessRing.position.set(game.x, 0.06, FIELD.front + 1.2);
  blessRing.scale.set(around, 1, around * 0.8);
  blessRing.material.opacity = game.blessed > 0 ? Math.min(1, game.blessed) * (0.55 + 0.2 * Math.sin(game.clock * 6)) : 0;
  chainRing.position.set(game.x, 0.5, FIELD.front + 1.2);
  chainRing.scale.set(around, 1, around * 0.8);
  chainRing.material.opacity = Math.min(1, game.chained * 2);
  chainRing.visible = game.chained > 0;

  // La muraille rougit quand on la frappe.
  wallHit = Math.max(0, wallHit - dt * 3);
  world.rampart.material.color.setRGB(1, 1 - 0.45 * wallHit, 1 - 0.45 * wallHit);

  world.update(dt, fx, game.clock);
  placeCamera(dt);
  fx.update(dt);
  showBadges();
  showStreak();
  showSlots();
  showDock();
  if (level) showHud();
  renderer.render(scene, camera);
}

// ---------- Nombres au-dessus des troupes ----------

const badgePool = [];
const projected = new THREE.Vector3();
function placeBadge(index, x, y, z, html, kind) {
  while (badgePool.length <= index) {
    const element = document.createElement('div');
    element.className = 'badge';
    ui.badges.append(element);
    badgePool.push({ element, html: '', kind: '' });
  }
  const slot = badgePool[index];
  projected.set(x, y, z).project(camera);
  const visible = projected.z < 1 && Math.abs(projected.x) < 1.2 && Math.abs(projected.y) < 1.2;
  slot.element.hidden = !visible;
  if (!visible) return;
  slot.element.style.transform = `translate(${((projected.x + 1) / 2) * window.innerWidth}px, ${((1 - projected.y) / 2) * window.innerHeight}px) translate(-50%, -100%)`;
  if (slot.kind !== kind) {
    slot.kind = kind;
    slot.element.className = `badge ${kind}`;
  }
  if (slot.html !== html) {
    slot.html = html;
    slot.element.innerHTML = html;
  }
}

let bumpArmy = false;
let streakShown = 0;
function showStreak() {
  const streak = fighting() ? game.streak : 0;
  if (streak === streakShown) return;
  ui.streak.hidden = streak < 8;
  if (streak >= 8) {
    ui.streak.innerHTML = `Série <b>×${streak}</b>`;
    if (streak % 5 === 0 || streak < streakShown) ui.streak.animate([{ scale: 1.35 }, { scale: 1 }], { duration: 300, easing: 'ease-out' });
  }
  streakShown = streak;
}

function showBadges() {
  let used = 0;
  if (level && game.phase !== 'menu') {
    placeBadge(used++, game.x, 2.3, FIELD.front + 0.5, String(Math.round(soldierCount())), '');
    if (bumpArmy) {
      bumpArmy = false;
      badgePool[0].element.animate([{ scale: 1.7 }, { scale: 1 }], { duration: 380, easing: 'ease-out' });
    }
    for (const e of enemies) {
      if (!e.boss || !inSight(e)) continue;
      const life = Math.max(0, e.hp / e.maxHp) * 100;
      placeBadge(used++, e.x, e.height + 0.5, e.z, `${e.def.name}<span class="boss-bar"><span style="width:${life.toFixed(0)}%"></span></span>`, `enemy boss${e.big ? ' big' : ''}`);
    }
  }
  for (let i = used; i < badgePool.length; i++) badgePool[i].element.hidden = true;
}

// ---------- Bastions : bâtir des tours pendant la bataille ----------

const towers = createTowers({
  scene,
  fx,
  enemies,
  hurt,
  inSight,
  power: () => hpScale(game.level.n),
  fireArrow,
  play: (...args) => !game.quiet && play(...args),
  quiet: () => game.quiet,
});
const cheapestTower = Math.min(...Object.values(TOWERS).map((def) => def.levels[0].cost));
const ROMAN = ['I', 'II', 'III'];

// Un bouton rond au-dessus de chaque bastion : « + » s'il est libre, le niveau de la tour sinon.
const slotButtons = towers.slots.map((slot) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'slot';
  button.setAttribute('aria-label', 'Bastion');
  button.addEventListener('click', () => openTowerMenu(slot.index));
  ui.slots.append(button);
  return { button, html: '', kind: '' };
});

function showSlots() {
  const shown = Boolean(level) && (fighting() || game.phase === 'intro');
  ui.slots.hidden = !shown;
  if (!shown) return;
  towers.slots.forEach((slot, i) => {
    const view = slotButtons[i];
    const tower = slot.tower;
    projected.set(slot.x, tower ? tower.top + 0.5 : 0.9, slot.z).project(camera);
    const top = ((1 - projected.y) / 2) * window.innerHeight;
    const visible = projected.z < 1 && Math.abs(projected.x) < 1.05 && top > 130 && top < window.innerHeight - 130;
    view.button.hidden = !visible;
    if (!visible) return;
    // Le bouton reste entier à l'écran, même si le bastion est un peu coupé sur le bord.
    const left = Math.max(22, Math.min(window.innerWidth - 22, ((projected.x + 1) / 2) * window.innerWidth));
    view.button.style.transform = `translate(${left}px, ${top}px) translate(-50%, -50%)`;
    const next = towers.nextCost(i);
    const html = tower ? ROMAN[tower.level] : '+';
    const kind = `slot${tower ? ' built' : ''}${(tower ? next !== null && game.loot >= next : game.loot >= cheapestTower) ? ' can' : ''}${menuSlot === i ? ' open' : ''}`;
    if (view.html !== html) view.button.textContent = view.html = html;
    if (view.kind !== kind) view.button.className = view.kind = kind;
  });
  // Le menu ouvert suit le butin (boutons grisés ou non).
  if (menuSlot >= 0 && Math.floor(game.loot) !== menuLoot) renderTowerMenu();
}

let menuSlot = -1;
let menuLoot = -1;
function openTowerMenu(index) {
  if (!(fighting() || game.phase === 'intro')) return;
  blip();
  if (menuSlot === index) return closeTowerMenu();
  menuSlot = index;
  renderTowerMenu();
}

function closeTowerMenu() {
  menuSlot = -1;
  ui.towerMenu.hidden = true;
}

function renderTowerMenu() {
  const slot = towers.slots[menuSlot];
  const loot = Math.floor(game.loot);
  menuLoot = loot;
  const cost = (n) => `<span class="tm-cost"><i class="loot-icon"></i>${n}</span>`;
  let html;
  if (!slot.tower) {
    html = `<p class="tm-title">Bâtir une tour · butin ${loot}</p><div class="tm-grid">${Object.entries(TOWERS)
      .map(([id, def]) => `<button type="button" data-build="${id}" ${loot < def.levels[0].cost ? 'disabled' : ''}><span class="tm-name">${def.name}</span><span class="tm-text">${def.text}</span>${cost(def.levels[0].cost)}</button>`)
      .join('')}</div>`;
  } else {
    const def = TOWERS[slot.tower.type];
    const next = towers.nextCost(menuSlot);
    html = `<p class="tm-title">${def.name} · niveau ${slot.tower.level + 1} · butin ${loot}</p><div class="tm-grid">${
      next !== null ? `<button type="button" data-action="upgrade" ${loot < next ? 'disabled' : ''}><span class="tm-name">Améliorer</span><span class="tm-text">Plus de dégâts et de portée</span>${cost(next)}</button>` : '<button type="button" disabled><span class="tm-name">Niveau maximal</span></button>'
    }<button type="button" data-action="sell" class="sell"><span class="tm-name">Démolir</span><span class="tm-text">Rend une partie du butin</span>${cost(`+${towers.refund(menuSlot)}`)}</button></div>`;
  }
  ui.towerMenu.innerHTML = `${html}<button type="button" class="tm-close" aria-label="Fermer">×</button>`;
  ui.towerMenu.hidden = false;
}

ui.towerMenu.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button || button.disabled || menuSlot < 0) return;
  if (button.dataset.build) buildTower(menuSlot, button.dataset.build);
  else if (button.dataset.action === 'upgrade') upgradeTower(menuSlot);
  else if (button.dataset.action === 'sell') sellTower(menuSlot);
  else blip();
  closeTowerMenu();
});

function buildTower(index, type) {
  const cost = TOWERS[type].levels[0].cost;
  if (towers.slots[index].tower || game.loot < cost) return false;
  game.loot -= cost;
  towers.build(index, type);
  return true;
}

function upgradeTower(index) {
  const cost = towers.nextCost(index);
  if (cost === null || game.loot < cost) return false;
  game.loot -= cost;
  towers.upgrade(index);
  return true;
}

function sellTower(index) {
  if (!towers.slots[index].tower) return false;
  game.loot += towers.sell(index);
  if (!game.quiet) play('coins', { volume: 0.6 });
  return true;
}

// ---------- Barre du bas : sorts ----------

const SPELL_ICONS = {
  pluie: '<path d="M4 3l7 7M9 3l7 7M14 3l7 7" /><path d="M11 6.5V10H7.5M16 6.5V10h-3.5M21 6.5V10h-3.5" /><path d="M5 15l2 2M10 15l2 2M15 15l2 2M7 20l2 2M12 20l2 2" />',
  foudre: '<path class="solid" d="M13.5 2 5 13.5h5.5L9.5 22 19 9.8h-5.8z" />',
  flammes: '<path class="solid" d="M12 2c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5.5 1 1.5 1.5 2.5 1.5 4C12 8 13 5 12 2z" />',
  gel: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" /><path d="M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5M3 10.5l3.4-.9-.9-3.4M21 13.5l-3.4.9.9 3.4M3 13.5l3.4.9-.9 3.4M21 10.5l-3.4-.9.9-3.4" />',
  renforts: '<path d="M5 19 15 9M12 6l6 6M4 20l2-2" /><path d="M14 19l5-5M17 21l4-4" /><circle cx="17" cy="5" r="2.2" />',
  reparation: '<path d="M3 21V10h3V7h3v3h2V7h2v3h2V7h3v3h3v11z" /><path d="M9 15h6M12 12v6" />',
  meteore: '<circle class="solid" cx="15" cy="15" r="5" /><path d="M3 3l7 7M7 2l5 5M2 7l5 5" />',
  benediction: '<path d="M12 21s-7-4.5-7-10V5l7-3 7 3v6c0 5.5-7 10-7 10z" /><path d="M12 7v8M8.5 10.5h7" />',
};
let spellButtons = {};

// Les boutons des sorts emportés pour cette bataille.
function buildSpellDock() {
  ui.spells.innerHTML = '';
  spellButtons = Object.fromEntries(
    game.loadout.map((id) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'action';
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SPELL_ICONS[id]}</svg><span class="action-name">${SPELLS[id].short}</span>`;
      button.addEventListener('click', () => castSpell(id));
      ui.spells.append(button);
      return [id, { button, shown: -1 }];
    }),
  );
}

function showDock() {
  if (!level) return;
  for (const [id, slot] of Object.entries(spellButtons)) {
    if (!game.spells[id]) continue;
    const fill = Math.min(100, Math.floor((game.spells[id].charge / spellNeed(id)) * 25) * 4);
    if (fill === slot.shown) continue;
    slot.shown = fill;
    slot.button.style.setProperty('--fill', fill);
    slot.button.classList.toggle('ready', fill >= 100);
  }
}

// ---------- Menu : campagne et château ----------

let selected = 1;

function showMenu() {
  game.phase = 'menu';
  clearBattle();
  level = null;
  for (const type of SOLDIER_TYPES) units[type].length = 0;
  selected = Math.min(selected, LEVEL_COUNT);
  if (!levelOpen(selected)) selected = Math.max(1, Math.min(save.level, LEVEL_COUNT));
  while (selected > 1 && !levelOpen(selected)) selected -= 1;
  setRegion(regionOf(selected));
  ui.story.textContent = STORY;
  ui.menuGold.innerHTML = `<i class="coin"></i> ${save.gold.toLocaleString('fr-FR')} or · ${totalStars()} ★`;
  ui.gold.textContent = save.gold.toLocaleString('fr-FR');

  ui.regions.innerHTML = '';
  REGIONS.forEach((region, r) => {
    const open = regionOpen(r);
    const section = document.createElement('div');
    section.className = `region${open ? '' : ' locked'}`;
    section.innerHTML = `<p class="region-name">${region.name}${open ? '' : ` · ${region.stars} ★ requises`}</p>`;
    const grid = document.createElement('div');
    grid.className = 'levels';
    for (let i = 1; i <= 5; i++) {
      const n = r * 5 + i;
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `level${n === selected ? ' selected' : ''}`;
      tile.disabled = !levelOpen(n);
      const stars = save.stars[n] ?? 0;
      tile.innerHTML = `<span class="level-number">${n}</span><span class="level-stars">${[1, 2, 3].map((s) => `<i class="${s <= stars ? 'on' : ''}">★</i>`).join('')}</span>`;
      tile.addEventListener('click', () => {
        blip();
        selected = n;
        showMenu();
      });
      grid.append(tile);
    }
    section.append(grid);
    ui.regions.append(section);
  });

  const preview = makeLevel(selected, save.retries[selected] ?? 0);
  ui.detailTitle.textContent = `Niveau ${selected} · ${preview.region}`;
  ui.detailText.textContent = preview.text;
  const notes = [];
  for (const kind of preview.newest) notes.push(`<b>Nouvel ennemi : ${ENEMIES[kind].name}.</b> ${ENEMIES[kind].lore}`);
  for (const kind of preview.bosses) notes.push(`<b>Grand chef : ${BOSSES[kind].name}.</b> ${BOSSES[kind].lore}`);
  if (preview.chiefs.length) notes.push(`<b>Petits chefs :</b> ${preview.chiefs.map((kind) => MINIBOSSES[kind].name).join(', ')}.`);
  for (const [id, def] of Object.entries(SPELLS)) if (def.level === selected && def.level > 1) notes.push(`<b>Nouveau sort : ${def.name}.</b> ${def.text}`);
  if (preview.retries > 0) notes.push('Ta dernière défense a coûté cher à l’ennemi : il est moins nombreux.');
  notes.push(`${preview.waves.length} vagues.`);
  ui.detailNote.innerHTML = notes.join('<br />');
  showLoadout();

  ui.buildings.innerHTML = '';
  for (const [id, def] of Object.entries(BUILDINGS)) {
    const now = built(id);
    const cost = buildingCost(id, now);
    const maxed = now >= def.max;
    const card = document.createElement('div');
    card.className = 'building';
    card.innerHTML = `
      <span class="building-name">${def.name} <small>niv. ${now}</small></span>
      <span class="building-text">${def.text(now)}</span>
      <span class="building-next">${maxed ? 'Niveau maximal' : `→ ${def.text(now + 1)}`}</span>
      <button type="button" ${maxed || save.gold < cost ? 'disabled' : ''}>${maxed ? 'Max' : `<i class="coin"></i>${cost}`}</button>`;
    card.querySelector('button').addEventListener('click', () => build(id));
    ui.buildings.append(card);
  }
  ui.menu.hidden = false;
  ui.end.hidden = true;
  ui.cards.hidden = true;
  ui.dock.hidden = true;
  ui.preview.hidden = true;
  ui.hint.hidden = true;
  ui.levelLabel.textContent = 'Hautval';
  ui.waveLabel.textContent = `${totalStars()} ★`;
}

// Choix des sorts emportés : on touche un sort pour le prendre ou le laisser (trois au plus).
let lastSpell = null;
function showLoadout() {
  ui.loadout.innerHTML = `<p class="loadout-title">Sorts emportés · ${save.loadout.length}/${SPELL_SLOTS}</p>`;
  const grid = document.createElement('div');
  grid.className = 'spell-picks';
  for (const [id, def] of Object.entries(SPELLS)) {
    const open = spellOpen(id);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `spell-pick${save.loadout.includes(id) ? ' chosen' : ''}`;
    chip.disabled = !open;
    chip.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SPELL_ICONS[id]}</svg><span>${open ? def.short : `niv. ${def.level}`}</span>`;
    chip.addEventListener('click', () => toggleSpell(id));
    grid.append(chip);
  }
  ui.loadout.append(grid);
  const about = document.createElement('p');
  about.className = 'loadout-text';
  const shown = lastSpell ?? save.loadout[0];
  about.innerHTML = shown ? `<b>${SPELLS[shown].name}</b> : ${SPELLS[shown].text}` : '';
  ui.loadout.append(about);
}

function toggleSpell(id) {
  blip();
  lastSpell = id;
  if (save.loadout.includes(id)) {
    if (save.loadout.length > 1) save.loadout = save.loadout.filter((other) => other !== id);
  } else {
    // Déjà trois sorts : le plus ancien choisi laisse sa place.
    if (save.loadout.length >= SPELL_SLOTS) save.loadout.shift();
    save.loadout.push(id);
  }
  store();
  showLoadout();
}

function build(id) {
  const cost = buildingCost(id, built(id));
  if (save.gold < cost || built(id) >= BUILDINGS[id].max) return;
  save.gold -= cost;
  save.buildings[id] += 1;
  store();
  play('build', { volume: 0.8 });
  showMenu();
}

// ---------- Qualité d'image automatique ----------

const QUALITY = [
  { pixelRatio: 2, shadows: 2048, crowdShadows: true },
  { pixelRatio: 1.5, shadows: 1024, crowdShadows: true },
  { pixelRatio: 1.25, shadows: 1024, crowdShadows: false },
  { pixelRatio: 1, shadows: 0, crowdShadows: false },
];
let quality = 0;
function applyQuality() {
  const q = QUALITY[quality];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelRatio));
  sun.castShadow = q.shadows > 0;
  if (q.shadows > 0 && sun.shadow.mapSize.x !== q.shadows) {
    sun.shadow.mapSize.set(q.shadows, q.shadows);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  crowd.setShadows(q.crowdShadows);
  resize();
}

const pace = { frames: 0, time: 0, slowRuns: 0, warmup: 3, before: 0, settled: false };
function watchPace(elapsed) {
  if (pace.settled || elapsed > 0.2 || document.hidden || !fighting()) return;
  if (pace.warmup > 0) return void (pace.warmup -= elapsed);
  pace.frames += 1;
  pace.time += elapsed;
  if (pace.time < 1.5) return;
  const rate = pace.frames / pace.time;
  pace.frames = 0;
  pace.time = 0;
  if (pace.before > 0) {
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

const fpsBox = new URLSearchParams(location.search).has('fps') ? document.createElement('div') : null;
if (fpsBox) {
  Object.assign(fpsBox.style, { position: 'fixed', left: '8px', bottom: '130px', padding: '4px 8px', background: 'rgba(0,0,0,0.7)', font: '12px monospace', pointerEvents: 'none' });
  document.body.append(fpsBox);
}
const fps = { frames: 0, time: 0 };
function trackFps(elapsed) {
  if (!fpsBox) return;
  fps.frames += 1;
  fps.time += elapsed;
  if (fps.time < 0.5) return;
  fpsBox.textContent = `${Math.round(fps.frames / fps.time)} img/s · ${enemies.length} ennemis · qualité ${QUALITY.length - quality}/${QUALITY.length}`;
  fps.frames = 0;
  fps.time = 0;
}

function advance(elapsed) {
  // Ralenti : quelques instants au ralenti quand un grand chef tombe.
  view.slow = Math.max(0, view.slow - elapsed);
  const dt = Math.min(0.05, elapsed) * (view.slow > 0 ? 0.3 : 1);
  trackFps(elapsed);
  watchPace(elapsed);
  for (let turn = 0; turn < game.speed; turn++) update(dt);
  draw(dt);
  tickAudio();
}

let last = performance.now();
function frame(now) {
  advance((now - last) / 1000);
  last = now;
  requestAnimationFrame(frame);
}

// ---------- Caméra vivante ----------

// follow : décalage pour suivre l'armée. intro : 1 au début d'un niveau (la caméra plonge vers
// la chaussée), 0 ensuite. kick : petit coup de zoom aux grands moments. slow : secondes de
// ralenti restantes. outro : la caméra s'élève à la fin de la bataille.
const view = { follow: 0, intro: 0, kick: 0, slow: 0, outro: 0 };
const cameraLook = new THREE.Vector3();
const lookAt = new THREE.Vector3();
const smooth = (t) => t * t * (3 - 2 * t);
function kick(amount) {
  view.kick = Math.min(1, Math.max(view.kick, amount));
}

function placeCamera(dt) {
  const fightingNow = fighting() || game.phase === 'intro';
  view.follow += ((fightingNow ? game.x * 0.15 : 0) - view.follow) * Math.min(1, dt * 3);
  view.intro = Math.max(0, view.intro - dt / 2.4);
  view.kick = Math.max(0, view.kick - dt * 2.2);
  view.outro = game.phase === 'won' || game.phase === 'lost' ? Math.min(1, view.outro + dt / 2.4) : 0;
  const swoop = smooth(view.intro);
  const rise = smooth(view.outro);
  camera.position.copy(cameraBase);
  lookAt.copy(cameraLook);
  camera.position.x += view.follow + swoop * 7;
  lookAt.x += view.follow;
  // L'arrivée : de haut et de loin, la caméra plonge vers la muraille.
  camera.position.y += swoop * 16 + rise * 5;
  camera.position.z += swoop * 12 + rise * 4;
  lookAt.z -= swoop * 10;
  camera.position.lerp(lookAt, 0.1 * smooth(view.kick));
  camera.position.add(fx.cameraOffset());
  camera.lookAt(lookAt);
}

// ---------- Écran et commandes ----------

// Cadre le champ de bataille entre le bandeau du haut et la barre du bas : la muraille en bas,
// toute la largeur de la route à hauteur de l'armée, et le plus loin possible vers l'horizon.
const fitPoints = [
  [0, FIELD.wall + 0.4],
  // On laisse voir le vide de chaque côté de la chaussée.
  [-H - 1.7, FIELD.front],
  [H + 1.7, FIELD.front],
  [0, -24],
];
const probe = new THREE.Vector3();
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const top = 1 - (2 * 96) / h;
  const bottom = -1 + (2 * 118) / h;
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
  let dist = 30;
  cameraTarget.set(0, 0, -10);
  for (let i = 0; i < 16; i++) {
    camera.position.copy(cameraTarget).addScaledVector(viewDir, dist);
    camera.lookAt(cameraTarget);
    camera.updateMatrixWorld();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, z] of fitPoints) {
      probe.set(x, 0, z).project(camera);
      minX = Math.min(minX, probe.x);
      maxX = Math.max(maxX, probe.x);
      minY = Math.min(minY, probe.y);
      maxY = Math.max(maxY, probe.y);
    }
    const grow = Math.max((maxX - minX) / 2, (maxY - minY) / (top - bottom));
    dist *= grow;
    cameraTarget.z += (((top + bottom) / 2 - (minY + maxY) / 2 / grow) * dist * tanHalf) / Math.cos(PITCH);
  }
  camera.position.copy(cameraTarget).addScaledVector(viewDir, dist);
  camera.lookAt(cameraTarget);
  camera.updateMatrixWorld();
  cameraBase.copy(camera.position);
  cameraLook.copy(cameraTarget);
  fx.resize(renderer.domElement.height);
  // Ligne de vue : le point de la route visible tout en haut de l'écran, sous le bandeau et
  // l'annonce de la vague. Les ennemis plus loin que cette ligne (plus SIGHT_MARGIN) ne sont
  // pas encore visés : on les voit toujours arriver.
  probe.set(0, 1 - (2 * 122) / h, 0.5).unproject(camera).sub(camera.position);
  if (probe.y < 0) game.sightZ = Math.max(ENGAGE, camera.position.z + (probe.z * -camera.position.y) / probe.y + SIGHT_MARGIN);
}

// Glisser le doigt déplace l'armée en travers de la route.
let drag = null;
window.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, .scroll, #cards, #tower-menu')) return;
  closeTowerMenu();
  drag = { x: e.clientX, target: game.target };
});
window.addEventListener('pointermove', (e) => {
  if (!drag || !(fighting() || game.phase === 'intro')) return;
  const moved = ((e.clientX - drag.x) / window.innerWidth) * ARMY.steer * 2 * H;
  game.target = Math.max(-H + halfWidth, Math.min(H - halfWidth, drag.target + moved));
  if (Math.abs(moved) > 0.3) ui.hint.hidden = true;
});
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => (drag = null));
window.addEventListener('keydown', (e) => {
  if (!(fighting() || game.phase === 'intro')) return;
  if (e.key === 'ArrowLeft') game.target = Math.max(-H + halfWidth, game.target - 1.2);
  if (e.key === 'ArrowRight') game.target = Math.min(H - halfWidth, game.target + 1.2);
});

ui.go.addEventListener('click', () => {
  blip();
  startLevel(selected);
});
ui.next.addEventListener('click', () => {
  blip();
  if (game.phase === 'won') selected = Math.min(LEVEL_COUNT, level.n + 1);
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
ui.speed.addEventListener('click', () => {
  game.speed = game.speed === 1 ? 2 : 1;
  ui.speed.textContent = `×${game.speed}`;
  ui.speed.setAttribute('aria-pressed', String(game.speed > 1));
  blip(game.speed > 1 ? 780 : 520);
});
window.addEventListener('resize', resize);

applyQuality();
showMenu();
ui.loading.hidden = true;
requestAnimationFrame(frame);

// Outils de test, disponibles uniquement en développement (console du navigateur : __run).
if (import.meta.env.DEV) {
  window.__run = {
    game,
    save,
    enemies,
    units,
    rows,
    get level() {
      return level;
    },
    startLevel,
    showMenu,
    chooseCard,
    castSpell,
    spellReady,
    towers,
    buildTower,
    upgradeTower,
    inSight,
    spawnEnemy,
    // Hauteur à l'écran (en pixels) d'un point de la route à la profondeur z.
    screenY: (z) => ((1 - new THREE.Vector3(0, 0, z).project(camera).y) / 2) * window.innerHeight,
    halfWidth: () => halfWidth,
    // Avance la partie de `seconds` secondes d'un coup, sans dessiner ni jouer de son.
    // pilot(game) est appelé à chaque pas : il peut déplacer l'armée, choisir une carte...
    step(seconds, pilot = null) {
      setSilent(true);
      const wasQuiet = game.quiet;
      game.quiet = true;
      for (let t = 0; t < seconds && game.phase !== 'won' && game.phase !== 'lost' && game.phase !== 'menu'; t += 0.05) {
        if (pilot) pilot();
        update(0.05);
      }
      game.quiet = wasQuiet;
      setSilent(false);
    },
    frame: (seconds = 1 / 60) => advance(seconds),
    gateLook,
  };
  import('./simulate.js').then((module) => module.installSimulator(window.__run));
}
