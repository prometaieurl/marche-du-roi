// Le Dernier Rempart : l'armée du roi tient la route devant la muraille de Hautval. Le joueur
// la déplace du doigt pour barrer le passage aux morts, franchir les bonnes portes et
// protéger la muraille, vague après vague.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import './style.css';
import { FIELD, ARMY, SOLDIERS, SOLDIER_TYPES, CAPTAIN, ENEMIES, BOSSES, WALL, GATES, SPELLS, CARDS, BUILDINGS, buildingCost, REWARD, STORY, REGIONS, LEVEL_COUNT, regionOf, makeLevel, hpScale } from './config.js';
import { loadAssets, characters } from './assets.js';
import { createCrowd } from './crowd.js';
import { buildWorld, DECOR_MODELS } from './world.js';
import { buildGateRow, buildBoss, gateLook } from './level.js';
import { createSpells } from './spells.js';
import { createFx } from './fx.js';
import { play, blip, tickAudio, isMuted, setMuted, setSilent } from './audio.js';

const H = FIELD.half;
const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries(
  [
    'game', 'level-label', 'wave-label', 'wall-fill', 'wall-value', 'gold', 'mute', 'speed', 'preview', 'badges', 'hint', 'toast', 'banner', 'banner-title',
    'banner-sub', 'flash', 'dock', 'army-chevalier', 'army-archer', 'army-mage', 'spells', 'cards', 'card-list', 'menu', 'regions', 'detail-title', 'detail-text',
    'detail-note', 'go', 'buildings', 'story', 'menu-gold', 'end', 'end-title', 'end-stars', 'end-text', 'end-gold', 'next', 'loading',
  ].map((id) => [id.replace(/-(\w)/g, (_, c) => c.toUpperCase()), $(id)]),
);

// ---------- Sauvegarde : niveau atteint, étoiles, or, bâtiments ----------

const SAVE_KEY = 'dernier-rempart';
const save = { level: 1, gold: 0, stars: {}, retries: {}, buildings: Object.fromEntries(Object.keys(BUILDINGS).map((id) => [id, 0])) };
try {
  const stored = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (stored?.level) Object.assign(save, stored, { buildings: { ...save.buildings, ...stored.buildings } });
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
const built = (id) => save.buildings[id];
const totalStars = () => Object.values(save.stars).reduce((sum, s) => sum + s, 0);
const regionOpen = (r) => totalStars() >= REGIONS[r].stars;
const levelOpen = (n) => n <= save.level && n <= LEVEL_COUNT && regionOpen(regionOf(n));

// ---------- Scène, caméra, lumières ----------

const SKY = 0xbcd6e0;
const renderer = new THREE.WebGLRenderer({ canvas: ui.game, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 40, 78);

const FOV = 48;
const PITCH = THREE.MathUtils.degToRad(40);
const viewDir = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120);
const cameraTarget = new THREE.Vector3(0, 0, -10);
const cameraBase = new THREE.Vector3();

scene.add(new THREE.HemisphereLight(0xdcebff, 0x6f7c48, 1.35));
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

const world = buildWorld(scene);
const fx = createFx(scene, camera);

// Foules : les soldats et chaque sorte d'ennemi, animés et dessinés en lot.
const crowdSpecs = {
  chevalier: { character: characters.chevalier, capacity: ARMY.shown, triangles: 1100, clips: { idle: ['Idle', 6], run: ['Running_A', 8], fight: ['1H_Melee_Attack_Chop', 6] } },
  archer: { character: characters.archer, capacity: ARMY.shown, triangles: 1000, clips: { idle: ['Idle', 6], run: ['Running_A', 8], fight: ['2H_Ranged_Shoot', 6] } },
  mage: { character: characters.mage, capacity: ARMY.shown, triangles: 1000, clips: { idle: ['Idle', 6], run: ['Running_A', 8], fight: ['Spellcast_Shoot', 6] } },
};
for (const [kind, def] of Object.entries(ENEMIES)) {
  crowdSpecs[kind] = { character: characters[kind], capacity: 90, triangles: 900, clips: { walk: [def.walk, 8], fight: ['1H_Melee_Attack_Chop', 6], idle: ['Idle', 6] } };
}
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

// ---------- État de la partie ----------

// phase : 'menu', 'intro', 'prep' (les portes descendent avant une vague), 'wave', 'cards'
// (choix d'une faveur), 'won', 'lost'. army : nombre de soldats de chaque sorte.
// wounds : coups déjà encaissés par le chevalier en première ligne. mods : effets des cartes.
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
};
const enemies = [];
const fallen = []; // chefs abattus, le temps de leur chute : { model, life }
const queue = []; // ennemis à faire apparaître : { kind, x, at, boss }
const rows = []; // rangées de portes sur la route
const arrows = []; // { x, y, z, start, damage, pierce, gain, hit: Set }
const fireballs = []; // { from, to, t, duration, damage, splash }
const units = { chevalier: [], archer: [], mage: [] }; // soldats dessinés

const fighting = () => game.phase === 'prep' || game.phase === 'wave';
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

// Composition d'une vague, pour l'annoncer : « 12 squelettes · 4 gardes · Le Bourreau »
function describeWave(wave) {
  const counts = new Map();
  for (const g of wave.groups) {
    if (g.boss) continue;
    counts.set(g.kind, (counts.get(g.kind) ?? 0) + g.count);
  }
  const parts = [...counts].sort((a, b) => b[1] - a[1]).map(([kind, n]) => plural(n, ENEMIES[kind].name.toLowerCase()));
  const boss = wave.groups.find((g) => g.boss);
  if (boss) parts.push(BOSSES[boss.kind].name);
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
  let damage = game.armyDamage;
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

function spawnEnemy(kind, x, z, { raised = false } = {}) {
  const boss = Boolean(BOSSES[kind]);
  const def = boss ? BOSSES[kind] : ENEMIES[kind];
  const hp = def.hp * hpScale(game.level.n) * (boss ? game.level.relief : 1);
  const enemy = {
    kind,
    def,
    boss,
    x: Math.max(-H + 0.4, Math.min(H - 0.4, x)),
    z,
    hp,
    maxHp: hp,
    state: 'walk',
    stun: 0,
    flash: 0,
    phase: Math.random() * 3,
    rank: Math.random() * 1.3, // pour qu'ils ne s'empilent pas tous au même endroit
    cooldown: 1 + Math.random(),
    raised,
    speedNow: def.speed,
    height: 2.3 * def.scale,
    alive: true,
  };
  if (boss) {
    enemy.model = buildBoss(scene, kind);
    if (!game.quiet) {
      banner(def.name, 'entre dans la bataille');
      play('horn', { rate: 0.7, vary: 0 });
      fx.shake(0.45);
    }
  }
  enemies.push(enemy);
  return enemy;
}

function killEnemy(enemy) {
  enemy.alive = false;
  enemies.splice(enemies.indexOf(enemy), 1);
  game.kills += 1;
  // Chaque ennemi abattu recharge les sorts.
  for (const id of Object.keys(SPELLS)) {
    const gauge = game.spells[id];
    gauge.charge = Math.min(spellNeed(id), gauge.charge + enemy.def.cost * (enemy.raised ? 0.3 : 1));
  }
  if (enemy.boss) {
    enemy.model.show('death');
    fallen.push({ model: enemy.model, life: 2.5 });
  }
  if (game.quiet) return;
  fx.burst({ x: enemy.x, y: enemy.height * 0.5, z: enemy.z }, enemy.boss ? 30 : 6, { hue: 0xefe8d4, from: 0.14, to: enemy.boss ? 1 : 0.4, life: 0.55, speed: enemy.boss ? 2.6 : 1.3, up: 1, drag: 2.5, alpha: 0.7, spread: 0.3 });
  play('bones', { vary: 0.18, volume: 0.6 });
  if (enemy.boss) {
    fx.shake(0.8);
    play('impact', { rate: 0.7, vary: 0 });
  }
}

// Blesse un ennemi. front : coup reçu de face (le bouclier du garde arrête les flèches).
// magic : sort ou boule de feu (atteint les spectres, ignore les boucliers).
function hurt(enemy, damage, { arrow = false, magic = false, quiet = false } = {}) {
  if (!enemy.alive) return;
  if (arrow && enemy.def.shield) damage *= enemy.def.shield;
  enemy.hp -= damage;
  if (!quiet) enemy.flash = 1;
  if (enemy.hp <= 0) killEnemy(enemy);
}

function moveEnemies(dt) {
  const power = enemyPower();
  for (const e of [...enemies]) {
    if (!e.alive) continue;
    e.stun = Math.max(0, e.stun - dt);
    e.flash = Math.max(0, e.flash - dt * 6);
    const slowed = spells.burning(e.z) ? SPELLS.flammes.slow : 1;
    e.speedNow = e.stun > 0 ? 0 : e.def.speed * game.speedFactor * slowed;
    const def = e.def;
    const stopAtArmy = FIELD.front - 0.6 - e.rank;
    const stopAtWall = FIELD.wall - 0.8 - e.rank * 0.5;

    // Ceux qui restent à distance : nécromanciens, Dame des Marais, arbalétriers.
    const holdAt = def.raise ? def.raise.holdAt : def.shoot && blocks(e.x) ? FIELD.front - def.shoot.range : null;
    if (holdAt !== null && e.z >= holdAt - 0.05) {
      e.state = 'hold';
      e.cooldown -= dt;
      if (e.cooldown <= 0 && e.stun === 0) {
        if (def.raise) {
          e.cooldown = def.raise.every;
          raiseDead(e);
        } else {
          e.cooldown = def.shoot.every;
          shootAtArmy(e, def.shoot.damage * power);
        }
      }
      continue;
    }

    // Le sapeur explose au premier contact : contre l'armée ou contre la muraille.
    if (def.blast) {
      e.z += e.speedNow * dt;
      if (blocks(e.x) && e.z >= stopAtArmy + e.rank) explode(e, 'army');
      else if (e.z >= FIELD.wall - 0.8) explode(e, 'wall');
      continue;
    }

    // Au contact de l'armée (sauf les spectres, qui la traversent).
    if (!def.ghost && blocks(e.x) && e.z >= stopAtArmy - 0.05) {
      e.state = 'fight';
      e.z = Math.min(e.z, stopAtArmy);
      if (e.stun === 0) game.armyDamage += def.dps * power * dt;
      if (def.cleave && e.stun === 0) {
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
      if (e.stun === 0) damageWall(def.wall * power * dt);
      if (game.mods.oil > 0) hurt(e, game.mods.oil * hpScale(game.level.n) * dt, { magic: true, quiet: true });
    }
  }
}

function raiseDead(caster) {
  if (enemies.length > 80) return;
  const x = caster.x + (Math.random() - 0.5) * 2;
  const z = caster.z + 0.8 + Math.random();
  spawnEnemy('squelette', x, z, { raised: true });
  if (game.quiet) return;
  fx.burst({ x, y: 0.3, z }, 10, { hue: 0x9dffb0, from: 0.2, to: 0.04, life: 0.7, speed: 1.2, up: 1.4, lit: 1, spread: 0.4 });
  play('summon', { volume: 0.6 });
}

// Carreau d'arbalète : il part vers l'armée et blesse un soldat à l'arrivée.
function shootAtArmy(enemy, damage) {
  arrows.push({ x: enemy.x, y: 1, z: enemy.z + 0.3, start: enemy.z, enemy: true, damage, toX: game.x + (Math.random() - 0.5) * halfWidth });
  if (!game.quiet) play('arrow', { rate: 0.7, volume: 0.5 });
}

function explode(enemy, target) {
  const { blast } = enemy.def;
  const power = enemyPower();
  if (target === 'army') game.armyDamage += blast.army * power;
  else damageWall(blast.wall * power);
  enemy.hp = 0;
  killEnemy(enemy);
  if (game.quiet) return;
  fx.burst({ x: enemy.x, y: 0.4, z: enemy.z }, 22, { hue: 0xffa04a, from: 0.3, to: 0.05, life: 0.6, speed: 3, up: 2, lit: 1, spread: 0.4 });
  fx.burst({ x: enemy.x, y: 0.3, z: enemy.z }, 12, { hue: 0x5c5248, from: 0.4, to: 1.2, life: 1, speed: 1.6, up: 1, drag: 2, alpha: 0.6, spread: 0.5 });
  fx.shake(target === 'wall' ? 0.5 : 0.3);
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

// ---------- Tirs de l'armée ----------

const archerRate = () => SOLDIERS.archer.fire / game.mods.archerRate;

// Chaque archer dessiné tire à son rythme ; sa flèche vaut autant que les archers qu'il
// représente. Les mages lancent des boules de feu sur l'ennemi le plus proche.
// Volées de flèches : au plus ARROWS_PER_SECOND flèches par seconde, tirées par des archers pris
// au hasard ; chacune porte une part des dégâts de toute la compagnie. Une flèche plantée dans
// une porte n'ajoute que 1 : une grande armée ne fait pas exploser les portes.
const ARROWS_PER_SECOND = 12;
const ARROW_SPEED = 26;
let volley = 0;
function shoot(dt) {
  const anyTarget = enemies.length > 0 || rows.some((row) => !row.passed);
  const archers = units.archer;
  const shots = game.army.archer / archerRate(); // flèches par seconde de toute la compagnie
  const rate = Math.min(ARROWS_PER_SECOND, shots);
  volley = anyTarget && archers.length ? volley + rate * dt : 0;
  while (volley >= 1) {
    volley -= 1;
    const unit = archers[Math.floor(Math.random() * archers.length)];
    unit.shooting = 0.5;
    if (arrows.length >= MAX_ARROWS) continue;
    // Les archers visent en priorité ce qui menace la muraille : les sapeurs, puis ceux qui
    // débordent l'armée, puis les plus avancés. Sans cible, ils tirent droit devant (sur les portes).
    let target = null;
    let best = -Infinity;
    for (const e of enemies) {
      const distance = Math.hypot(e.x - unit.x, e.z - unit.z);
      if (distance > SOLDIERS.archer.range) continue;
      const leaking = e.state === 'wall' || (!blocks(e.x) && e.z > FIELD.spawn + 6) || e.def.ghost;
      const score = e.z + (leaking ? 18 : 0) + (e.def.blast ? 14 : 0) + Math.random() * 6;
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
    arrows.push({ x: unit.x + (Math.random() - 0.5) * 0.1, y: 1, z: unit.z - 0.4, vx: vx * ARROW_SPEED, vz: vz * ARROW_SPEED, travelled: 0, damage: (archerDamage() * shots) / rate, pierce: game.mods.pierce, hit: null });
    if (!game.quiet) play('arrow', { volume: 0.3 });
  }
  const mages = units.mage;
  const mageWeight = mages.length ? game.army.mage / mages.length : 0;
  for (const unit of mages) {
    unit.cooldown -= dt;
    if (unit.cooldown > 0) continue;
    // L'ennemi le plus proche de la ligne, à portée et pas trop sur le côté.
    let target = null;
    for (const e of enemies) {
      if (e.z < FIELD.front - SOLDIERS.mage.range || Math.abs(e.x - unit.x) > 4.5) continue;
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
  arrows.push({ x: target.x + (Math.random() - 0.5) * 0.4, y: 2.2, z: FIELD.wall + 0.2, start: FIELD.wall + 0.2, down: true, target, damage });
}

function flyArrows(dt) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const arrow = arrows[i];
    // Carreau d'un arbalétrier ennemi : il vole vers l'armée.
    if (arrow.enemy) {
      arrow.z += 18 * dt;
      arrow.x += (arrow.toX - arrow.x) * Math.min(1, dt * 3);
      if (arrow.z >= FIELD.front + 0.6) {
        if (blocks(arrow.x)) game.armyDamage += arrow.damage;
        arrows.splice(i, 1);
      }
      continue;
    }
    // Flèche des remparts : elle plonge sur sa cible.
    if (arrow.down) {
      arrow.z -= 20 * dt;
      arrow.y = Math.max(0.6, arrow.y - 3 * dt);
      if (!arrow.target.alive || arrow.z <= arrow.target.z) {
        if (arrow.target.alive) hurt(arrow.target, arrow.damage);
        arrows.splice(i, 1);
      }
      continue;
    }
    const before = arrow.z;
    arrow.x += arrow.vx * dt;
    arrow.z += arrow.vz * dt;
    arrow.travelled += ARROW_SPEED * dt;
    let done = Math.abs(arrow.x) > H + 0.5;
    // Une porte sur sa route : la flèche s'y plante (et fait monter son chiffre).
    for (const row of rows) {
      if (done || row.passed || row.z > before || row.z < arrow.z) continue;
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
    if (done || arrow.travelled > SOLDIERS.archer.range) arrows.splice(i, 1);
  }
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const ball = fireballs[i];
    ball.t += dt / ball.duration;
    if (ball.t < 1) continue;
    for (const e of [...enemies]) if ((e.x - ball.to.x) ** 2 + (e.z - ball.to.z) ** 2 <= ball.splash ** 2) hurt(e, ball.damage, { magic: true });
    if (!game.quiet) {
      fx.burst({ x: ball.to.x, y: 0.3, z: ball.to.z }, 12, { hue: 0xff8a3a, from: 0.3, to: 0.05, life: 0.5, speed: 2.2, up: 1.4, lit: 1, spread: 0.3 });
      play('impact', { volume: 0.3, rate: 1.3 });
    }
    fireballs.splice(i, 1);
  }
}

// Mêlée : les chevaliers frappent les ennemis au contact, le plus proche du capitaine d'abord.
// Sans chevaliers, archers et mages se défendent comme ils peuvent.
function melee(dt) {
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
  const all = (factor) => {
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
      all(factor);
      text = `×${factor} !`;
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
      all(good ? 3 + game.mods.multi : 1 / (1 + game.mods.malus));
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
      const emptiest = Object.keys(SPELLS).reduce((a, b) => (game.spells[a].charge / spellNeed(a) <= game.spells[b].charge / spellNeed(b) ? a : b));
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
  }
  const at = { x: (index === 0 ? -1 : 1) * H * 0.5, z: FIELD.front };
  syncUnits({ x: at.x, z: at.z - 1 });
  if (game.quiet) return text;
  fx.floatText({ x: at.x, y: 2.8, z: at.z - 1 }, text, good ? '#bfe0ff' : '#ffb9a3');
  fx.burst({ x: at.x, y: 1, z: at.z }, 18, { hue: good ? 0x8fc4ff : 0xff7a5c, from: 0.2, to: 0.05, life: 0.7, speed: 2.2, up: 1.6, lit: 1, spread: 1.2 });
  play(good ? 'ready' : 'fall');
  if (!good && soldierCount() < SOLDIER_TYPES.reduce((s, t) => s + before[t], 0)) flash('red');
  return text;
}

// ---------- Sorts ----------

const spells = createSpells({ scene, fx, enemies, hurt, play: (...args) => !game.quiet && play(...args), flash: () => flash('bolt'), viewDir, arrowGeometry, arrowMaterial });
const spellNeed = (id) => SPELLS[id].cost * (1 - Math.min(0.5, 0.06 * built('grimoire'))) * game.mods.recharge + SPELLS[id].growth * game.spells[id].casts;
const spellReady = (id) => game.spells[id].charge >= spellNeed(id) - 1e-6;

function castSpell(id) {
  if (!fighting()) return false;
  if (!spellReady(id)) return toast(`${SPELLS[id].name} : ${Math.floor((game.spells[id].charge / spellNeed(id)) * 100)} %`), false;
  if (enemies.length === 0) return toast('Aucun ennemi en vue'), false;
  spells.cast(id, spellPower());
  game.spells[id].charge = 0;
  game.spells[id].casts += 1;
  return true;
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
  startPrep(game.wave + 1);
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
  spells.clear();
  fx.clear();
}

// withScreens : false pour les parties simulées (pas d'écrans ni d'annonces).
function startLevel(n, withScreens = true) {
  clearBattle();
  level = makeLevel(n, save.retries[n] ?? 0);
  const wallMax = WALL.hp * (1 + 0.15 * built('muraille'));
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
    spells: Object.fromEntries(Object.keys(SPELLS).map((id) => [id, { charge: 0, casts: 0 }])),
    speedFactor: 1,
    goldFactor: 1,
    armyDamage: 0,
    kills: 0,
    phase: 'intro',
    timer: withScreens ? 2 : 0,
    reward: 0,
  });
  for (const type of SOLDIER_TYPES) units[type].length = 0;
  syncUnits({ x: 0, z: FIELD.front + 4 });
  captain.show('idle');
  if (!withScreens) return;
  ui.menu.hidden = true;
  ui.end.hidden = true;
  ui.dock.hidden = false;
  ui.levelLabel.textContent = `Niveau ${n}`;
  ui.hint.hidden = n > 1;
  banner(`Niveau ${n}`, level.region);
  play('horn', { vary: 0.02 });
}

// Les portes descendent ; la vague suivante est annoncée.
function startPrep(w) {
  game.wave = w;
  game.phase = 'prep';
  game.speedFactor = 1;
  const wave = level.waves[w];
  wave.gates.forEach((row, i) => {
    // La troisième rangée arrive pendant la vague : il faudra choisir entre elle et l'ennemi.
    const delay = i < 2 ? row.offset : 26;
    rows.push(buildGateRow(scene, row.gates.map((g) => ({ ...g })), FIELD.spawn - delay));
  });
  game.timer = (FIELD.front - FIELD.spawn + 8) / GATES.speed + 0.5;
  if (game.quiet) return;
  ui.waveLabel.textContent = `Vague ${w + 1}/${level.waves.length}`;
  ui.preview.innerHTML = `<b>Vague ${w + 1}</b> · ${describeWave(wave)}`;
  ui.preview.hidden = false;
}

function startWave() {
  const wave = level.waves[game.wave];
  game.phase = 'wave';
  game.waveClock = 0;
  queue.length = 0;
  for (const group of wave.groups) {
    for (let i = 0; i < group.count; i++) queue.push({ kind: group.kind, x: group.lane + (Math.random() - 0.5) * 1.6, at: group.at + i * group.gap });
  }
  queue.sort((a, b) => a.at - b.at);
  if (game.quiet) return;
  banner(game.wave === level.waves.length - 1 ? 'Dernière vague' : `Vague ${game.wave + 1}`);
  play('horn', { vary: 0.02 });
}

function updatePhase(dt) {
  if (game.phase === 'intro') {
    game.timer -= dt;
    if (game.timer <= 0) startPrep(0);
    return;
  }
  if (game.phase === 'prep') {
    game.timer -= dt;
    if (game.timer <= 0) startWave();
    return;
  }
  if (game.phase === 'wave') {
    game.waveClock += dt;
    while (queue.length > 0 && queue[0].at <= game.waveClock) {
      const next = queue.shift();
      spawnEnemy(next.kind, next.x, FIELD.spawn - Math.random() * 2);
    }
    if (queue.length === 0 && enemies.length === 0) {
      if (game.wave >= level.waves.length - 1) victory();
      else offerCards();
    }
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
  store();
  captain.show('cheer');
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
  const step = ARMY.speed * dt;
  game.x += Math.max(-step, Math.min(step, game.target - game.x));
  formation(dt); // les soldats prennent place dès l'annonce du niveau
  if (!fighting()) return;
  for (const row of rows) row.update(dt, GATES.speed);
  crossGates();
  moveEnemies(dt);
  melee(dt);
  shoot(dt);
  rampartArchers(dt);
  flyArrows(dt);
  spells.update(dt);
  if (game.armyDamage > 0) resolveArmyDamage();
}

// ---------- Dessin ----------

const matrix = new THREE.Matrix4();
const spot = new THREE.Vector3();
const forward = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const backward = new THREE.Quaternion();
const aim = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);
const arrowScale = new THREE.Vector3(1.6, 1.6, 1.6);
const ballScale = new THREE.Vector3(1, 1, 1);

function draw(dt) {
  crowd.begin();
  const battle = enemies.some((e) => e.state === 'fight');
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
    const time = e.stun > 0 ? e.phase : game.clock * (clip === 'walk' ? e.def.walkSpeed * game.speedFactor : 1) + e.phase;
    crowd.put(e.kind, clip, e.x, 0, e.z, 0, time, e.def.scale * (1 + 0.16 * e.flash));
  }
  crowd.end();
  for (const e of enemies) if (e.boss) e.model.update(dt * game.speed);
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
    arrowMesh.setMatrixAt(i, matrix.compose(spot.set(a.x, a.y, a.z), facing, arrowScale));
  }
  arrowMesh.instanceMatrix.needsUpdate = true;
  fireMesh.count = Math.min(60, fireballs.length);
  for (let i = 0; i < fireMesh.count; i++) {
    const b = fireballs[i];
    spot.lerpVectors(b.from, b.to, b.t);
    spot.y += Math.sin(Math.PI * b.t) * 2.2;
    fireMesh.setMatrixAt(i, matrix.compose(spot, backward, ballScale));
    if (!game.quiet && Math.random() < 0.6) fx.emit({ x: spot.x, y: spot.y, z: spot.z, life: 0.3, from: 0.3, to: 0.05, hue: 0xff8a3a, alpha: 0.8, lit: 1 });
  }
  fireMesh.instanceMatrix.needsUpdate = true;

  captain.model.position.set(game.x, 0, FIELD.front + 0.15);
  const moving = Math.abs(game.target - game.x) > 0.1;
  if (fighting()) captain.show(moving ? 'run' : battle ? 'fight' : 'idle');
  captain.update(dt);
  spells.animate(dt * game.speed);

  // La muraille rougit quand on la frappe.
  wallHit = Math.max(0, wallHit - dt * 3);
  world.rampart.material.color.setRGB(1, 1 - 0.45 * wallHit, 1 - 0.45 * wallHit);

  camera.position.copy(cameraBase).add(fx.cameraOffset());
  fx.update(dt);
  showBadges();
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

function showBadges() {
  let used = 0;
  if (level && game.phase !== 'menu') {
    placeBadge(used++, game.x, 2.3, FIELD.front + 0.5, String(Math.round(soldierCount())), '');
    for (const e of enemies) {
      if (!e.boss) continue;
      const life = Math.max(0, e.hp / e.maxHp) * 100;
      placeBadge(used++, e.x, e.height + 0.5, e.z, `${e.def.name}<span class="boss-bar"><span style="width:${life.toFixed(0)}%"></span></span>`, 'enemy boss');
    }
  }
  for (let i = used; i < badgePool.length; i++) badgePool[i].element.hidden = true;
}

// ---------- Barre du bas : sorts ----------

const SPELL_ICONS = {
  pluie: '<path d="M4 3l7 7M9 3l7 7M14 3l7 7" /><path d="M11 6.5V10H7.5M16 6.5V10h-3.5M21 6.5V10h-3.5" /><path d="M5 15l2 2M10 15l2 2M15 15l2 2M7 20l2 2M12 20l2 2" />',
  foudre: '<path class="solid" d="M13.5 2 5 13.5h5.5L9.5 22 19 9.8h-5.8z" />',
  flammes: '<path class="solid" d="M12 2c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5.5 1 1.5 1.5 2.5 1.5 4C12 8 13 5 12 2z" />',
};
const spellButtons = Object.fromEntries(
  Object.keys(SPELLS).map((id) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'action';
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SPELL_ICONS[id]}</svg><span class="action-name">${SPELLS[id].short}</span>`;
    button.addEventListener('click', () => castSpell(id));
    ui.spells.append(button);
    return [id, { button, shown: -1 }];
  }),
);

function showDock() {
  if (!level || !game.spells.pluie) return;
  for (const [id, slot] of Object.entries(spellButtons)) {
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
  if (preview.boss) notes.push(`<b>Chef : ${BOSSES[preview.boss].name}.</b> ${BOSSES[preview.boss].lore}`);
  if (preview.retries > 0) notes.push('Ta dernière défense a coûté cher à l’ennemi : il est moins nombreux.');
  notes.push(`${preview.waves.length} vagues.`);
  ui.detailNote.innerHTML = notes.join('<br />');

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
  const dt = Math.min(0.05, elapsed);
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

// ---------- Écran et commandes ----------

// Cadre le champ de bataille entre le bandeau du haut et la barre du bas : la muraille en bas,
// toute la largeur de la route à hauteur de l'armée, et le plus loin possible vers l'horizon.
const fitPoints = [
  [0, FIELD.wall + 1],
  [-H - 0.3, FIELD.front],
  [H + 0.3, FIELD.front],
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
  cameraBase.copy(camera.position);
  fx.resize(renderer.domElement.height);
}

// Glisser le doigt déplace l'armée en travers de la route.
let drag = null;
window.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, .scroll, #cards')) return;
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
