// Le décor d'un niveau : la chaussée de pierre, ses murets, la vallée boisée de chaque côté,
// le château du roi au départ et la forteresse ennemie à l'arrivée.
//
// Pour qu'un téléphone n'ait pas à dessiner toute la route d'un coup, le décor est découpé en
// tronçons : chaque tronçon est fusionné en un seul objet, et ceux qui sortent du champ de la
// caméra ne sont pas dessinés.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD } from './config.js';
import { models, packMaterial } from './assets.js';

// Modèles du pack médiéval dont le décor a besoin (chargés au lancement du jeu).
export const DECOR_MODELS = [
  'wall_straight', 'building_castle_blue', 'building_tower_A_blue', 'building_tower_B_blue', 'building_tower_base_blue',
  'building_destroyed', 'building_home_A_blue', 'building_home_B_blue', 'building_windmill_blue', 'building_tavern_blue',
  'building_church_blue', 'building_market_blue', 'building_well_blue', 'tent', 'flag_blue', 'flag_red', 'barrel',
  'crate_A_big', 'sack', 'weaponrack', 'resource_lumber', 'fence_wood_straight', 'tree_single_A', 'tree_single_B',
  'trees_A_large', 'trees_A_medium', 'trees_A_small', 'trees_B_large', 'trees_B_medium', 'trees_B_small',
  'hills_A_trees', 'hills_B_trees', 'hills_C_trees', 'mountain_A_grass_trees', 'mountain_B_grass_trees',
  'mountain_C_grass_trees', 'rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_E', 'projectile_catapult',
];

const CHUNK = 30; // longueur d'un tronçon de décor
const VALLEY = -1.4; // hauteur de la vallée, sous la chaussée
const H = ROAD.half;

// Géométrie d'un modèle, toutes pièces réunies, prête à être copiée dans un tronçon.
const shapes = new Map();
function shapeOf(name) {
  if (shapes.has(name)) return shapes.get(name);
  const model = models[name];
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse((node) => {
    if (!node.isMesh) return;
    const part = node.geometry.clone().applyMatrix4(node.matrixWorld);
    for (const attribute of Object.keys(part.attributes)) if (!['position', 'normal', 'uv'].includes(attribute)) part.deleteAttribute(attribute);
    // Toutes les pièces doivent avoir une liste de triangles pour pouvoir être fusionnées.
    if (!part.index) part.setIndex([...Array(part.attributes.position.count).keys()]);
    parts.push(part);
  });
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts);
  shapes.set(name, merged);
  return merged;
}

// Générateur reproductible : le décor d'un niveau est toujours le même.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Textures peintes ----------

function canvasTexture(size, paint, repeat = [1, 1]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 4;
  return texture;
}

// Pavés de la chaussée : des pierres arrondies, de teintes un peu différentes.
function cobbles(ctx, size) {
  const random = seeded(7);
  ctx.fillStyle = '#6f6556';
  ctx.fillRect(0, 0, size, size);
  const rows = 8;
  const h = size / rows;
  for (let row = 0; row < rows; row++) {
    let x = row % 2 ? -h * 0.5 : 0;
    while (x < size) {
      const w = h * (0.8 + random() * 0.6);
      const tone = 150 + Math.floor(random() * 40);
      ctx.fillStyle = `rgb(${tone}, ${tone - 10}, ${tone - 26})`;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x + 3, row * h + 3, w - 6, h - 6, 9) : ctx.rect(x + 3, row * h + 3, w - 6, h - 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(x + 8, row * h + 6, w - 18, 4);
      x += w;
    }
  }
}

// Herbe de la vallée : un vert nuancé, semé de touffes plus sombres et de fleurs.
function grass(ctx, size) {
  const random = seeded(11);
  ctx.fillStyle = '#5d8a3a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = random() * size;
    const y = random() * size;
    ctx.fillStyle = random() < 0.5 ? 'rgba(40, 80, 25, 0.35)' : 'rgba(150, 190, 80, 0.3)';
    ctx.fillRect(x, y, 2 + random() * 5, 2 + random() * 3);
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = ['#f3e6a0', '#f2f2f2', '#d9a4e8'][i % 3];
    ctx.beginPath();
    ctx.arc(random() * size, random() * size, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Pierres de taille du flanc de la chaussée.
function blocks(ctx, size) {
  ctx.fillStyle = '#5b544a';
  ctx.fillRect(0, 0, size, size);
  const rows = 4;
  const h = size / rows;
  for (let row = 0; row < rows; row++) {
    for (let x = row % 2 ? -h : 0; x < size; x += h * 2) {
      ctx.fillStyle = row % 2 ? '#8a8172' : '#958b7b';
      ctx.fillRect(x + 3, row * h + 3, h * 2 - 6, h - 6);
    }
  }
}

// ---------- Construction ----------

// Ajoute un modèle à un tronçon : position, rotation (degrés), taille, et teinte éventuelle.
function stamp(list, name, x, y, z, angle = 0, scale = 1) {
  const geometry = shapeOf(name).clone();
  geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(angle)), new THREE.Vector3(scale, scale, scale)));
  list.push(geometry);
}

// level : le niveau (makeLevel). Renvoie { group, dispose }.
export function buildWorld(scene, level) {
  const group = new THREE.Group();
  scene.add(group);
  const random = seeded(level.n * 131 + 5);
  const material = packMaterial('medieval');
  const start = 24; // le décor commence derrière le château du roi
  const finish = -level.length - 40; // et finit derrière la forteresse ennemie

  // Chaussée : la surface pavée, puis ses deux flancs de pierre qui descendent vers la vallée.
  const roadLength = start - finish;
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(H * 2 + 0.7, roadLength).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: canvasTexture(512, cobbles, [2.2, roadLength / 3.6]) }),
  );
  road.position.set(0, 0, (start + finish) / 2);
  road.receiveShadow = true;
  group.add(road);
  const sideMaterial = new THREE.MeshLambertMaterial({ map: canvasTexture(256, blocks, [roadLength / 2.4, 1]) });
  for (const side of [-1, 1]) {
    const flank = new THREE.Mesh(new THREE.PlaneGeometry(roadLength, -VALLEY + 0.05), sideMaterial);
    flank.rotation.y = side * Math.PI / 2;
    flank.position.set(side * (H + 0.35), VALLEY / 2, (start + finish) / 2);
    group.add(flank);
  }

  // Vallée : une grande prairie, plus bas que la route.
  const valley = new THREE.Mesh(
    new THREE.PlaneGeometry(220, roadLength + 160).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: canvasTexture(256, grass, [40, (roadLength + 160) / 5.5]) }),
  );
  valley.position.set(0, VALLEY, (start + finish) / 2);
  valley.receiveShadow = true;
  group.add(valley);

  // Tronçons de décor : murets, forêts, collines, montagnes.
  const TREES = ['trees_A_large', 'trees_A_medium', 'trees_A_small', 'trees_B_large', 'trees_B_medium', 'trees_B_small', 'tree_single_A', 'tree_single_B'];
  const FAR = ['hills_A_trees', 'hills_B_trees', 'hills_C_trees', 'mountain_A_grass_trees', 'mountain_B_grass_trees', 'mountain_C_grass_trees'];
  const wallStep = 2 * ROAD.wallScale;
  for (let top = start; top > finish; top -= CHUNK) {
    const parts = [];
    const bottom = Math.max(finish, top - CHUNK);
    // Murets des deux côtés, avec une bannière bleue de loin en loin.
    for (let z = top - wallStep / 2; z > bottom; z -= wallStep) {
      for (const side of [-1, 1]) stamp(parts, 'wall_straight', side * (H + 0.2), 0, z, 90, ROAD.wallScale);
    }
    for (let z = top - 6; z > bottom; z -= 15) {
      for (const side of [-1, 1]) stamp(parts, z < -level.length + 30 ? 'flag_red' : 'flag_blue', side * (H + 0.2), 0.78, z, side > 0 ? 180 : 0, 3.2);
    }
    // Forêt au pied de la chaussée, puis collines et montagnes au loin.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 16; i++) {
        const x = side * (H + 2.2 + random() ** 1.6 * 22);
        stamp(parts, TREES[Math.floor(random() * TREES.length)], x, VALLEY, top - random() * (top - bottom), random() * 360, 1.6 + random() * 1.4);
      }
      for (let i = 0; i < 5; i++) stamp(parts, `rock_single_${'ABCE'[Math.floor(random() * 4)]}`, side * (H + 1.2 + random() * 8), VALLEY, top - random() * (top - bottom), random() * 360, 2 + random() * 2);
      for (let i = 0; i < 2; i++) {
        const far = random() < 0.5;
        stamp(parts, FAR[Math.floor(random() * FAR.length)], side * (far ? 34 + random() * 30 : 22 + random() * 10), VALLEY, top - random() * (top - bottom), random() * 360, far ? 9 + random() * 8 : 4 + random() * 3);
      }
    }
    // Hameau au bord de la route, de temps en temps : ses habitants rejoignent l'armée.
    if (random() < 0.45 && top < start - 10 && bottom > -level.length + 40) {
      const side = random() < 0.5 ? -1 : 1;
      const z = top - CHUNK / 2;
      stamp(parts, ['building_home_A_blue', 'building_home_B_blue', 'building_tavern_blue'][Math.floor(random() * 3)], side * (H + 3.2), VALLEY, z, side > 0 ? -90 : 90, 2.2);
      stamp(parts, 'building_home_A_blue', side * (H + 5.6), VALLEY, z - 3, side > 0 ? -60 : 120, 2);
      stamp(parts, 'building_well_blue', side * (H + 3.4), VALLEY, z + 3.4, 0, 1.8);
      stamp(parts, 'fence_wood_straight', side * (H + 2), VALLEY, z - 5, 0, 1.6);
    }
    if (parts.length === 0) continue;
    const chunk = new THREE.Mesh(mergeGeometries(parts), material);
    chunk.castShadow = true;
    chunk.receiveShadow = true;
    group.add(chunk);
    for (const part of parts) part.dispose();
  }

  // Château du roi, derrière le point de départ, et son village.
  const home = [];
  stamp(home, 'building_castle_blue', 0, VALLEY, 16, 180, 3.4);
  stamp(home, 'building_tower_B_blue', -6.5, VALLEY, 14, 0, 2.6);
  stamp(home, 'building_tower_B_blue', 6.5, VALLEY, 14, 0, 2.6);
  stamp(home, 'building_windmill_blue', -11, VALLEY, 9, 30, 2.6);
  stamp(home, 'building_church_blue', 11, VALLEY, 9, -20, 2.4);
  stamp(home, 'building_market_blue', -9, VALLEY, 2, 90, 2.2);
  stamp(home, 'tent', 7.5, VALLEY, 2, 0, 2.4);
  stamp(home, 'weaponrack', 6.4, VALLEY, 0.6, 30, 3);
  const homeMesh = new THREE.Mesh(mergeGeometries(home), material);
  homeMesh.castShadow = homeMesh.receiveShadow = true;
  group.add(homeMesh);

  // Forteresse ennemie à l'arrivée : la même pierre, assombrie, et des ruines autour.
  const end = -level.length;
  const fortress = [];
  stamp(fortress, 'building_castle_blue', 0, VALLEY, end - 12, 0, 3.6);
  stamp(fortress, 'building_tower_A_blue', -6, VALLEY, end - 8, 0, 2.8);
  stamp(fortress, 'building_tower_A_blue', 6, VALLEY, end - 8, 0, 2.8);
  stamp(fortress, 'building_destroyed', -9, VALLEY, end - 2, 40, 2.4);
  stamp(fortress, 'building_destroyed', 9.5, VALLEY, end - 3, -30, 2.4);
  stamp(fortress, 'building_destroyed', -10, VALLEY, end + 8, 10, 2);
  const darkMaterial = material.clone();
  darkMaterial.color.set(0x8c86a6);
  const fortressMesh = new THREE.Mesh(mergeGeometries(fortress), darkMaterial);
  fortressMesh.castShadow = fortressMesh.receiveShadow = true;
  group.add(fortressMesh);
  for (const part of [...home, ...fortress]) part.dispose();

  return {
    group,
    dispose() {
      scene.remove(group);
      group.traverse((node) => {
        if (!node.isMesh) return;
        node.geometry.dispose();
        if (node.material !== material) {
          node.material.map?.dispose();
          node.material.dispose();
        }
      });
    },
  };
}
