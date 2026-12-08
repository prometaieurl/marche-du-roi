// Le champ de bataille : une chaussée de pierre suspendue au-dessus du vide, qui relie la
// forteresse de Morvaïn (au loin) à la grande muraille de Hautval (en bas de l'écran).
// Chaque région a son gouffre : une mer de nuages à Brumeval, un marais noyé de cendre aux
// Marais de Cendre, une rivière de lave au Col du Corbeau. Des îles de roche flottent autour.
// Le décor est fusionné en quelques gros objets, bien moins coûteux à dessiner.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FIELD } from './config.js';
import { models, packMaterial } from './assets.js';

// Modèles du pack médiéval dont le décor a besoin (chargés au lancement du jeu).
export const DECOR_MODELS = [
  'wall_straight', 'building_castle_blue', 'building_tower_A_blue', 'building_tower_B_blue', 'building_tower_base_blue',
  'building_destroyed', 'building_home_A_blue', 'building_home_B_blue', 'building_windmill_blue', 'building_church_blue',
  'tent', 'flag_blue', 'flag_red', 'barrel', 'crate_A_big', 'weaponrack', 'resource_lumber', 'fence_wood_straight',
  'tree_single_A', 'tree_single_B', 'trees_A_large', 'trees_A_medium', 'trees_A_small', 'trees_B_large', 'trees_B_medium',
  'trees_B_small', 'hills_A_trees', 'hills_B_trees', 'hills_C_trees', 'mountain_A_grass_trees', 'mountain_B_grass_trees',
  'mountain_C_grass_trees', 'rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_E', 'projectile_catapult',
  'building_tower_catapult_blue',
];

const H = FIELD.half;
const SLAB = 1.8; // épaisseur de la chaussée
const DEPTH = 34; // les piliers descendent jusque-là, perdus dans la brume
const WALL_SCALE = 0.72; // taille des parapets qui bordent la chaussée

// Les trois lieux de la campagne. haze : couleur du lointain (fond et brouillard). fog :
// distances où le brouillard commence et devient total. hemi / sun : lumières. abyss : ce qu'il
// y a au fond du gouffre, à la hauteur abyssY. decor : teinte des arbres et ruines des îles.
// rock / top : couleurs des îles (roche, dessus). islands : ce qui pousse sur les îles.
// ambient : particules qui flottent dans l'air.
export const THEMES = [
  {
    haze: 0xa9bfd4,
    fog: [44, 135],
    hemi: [0xe8f1ff, 0x8494a6, 1.35],
    sun: [0xffe4bc, 2.8],
    abyss: 'clouds',
    abyssY: -17,
    decor: 0xffffff,
    rock: 0x8a857a,
    top: 0x6b9a46,
    islands: ['trees_A_large', 'trees_B_medium', 'hills_A_trees', 'hills_B_trees', 'tree_single_A', 'building_windmill_blue', 'building_home_A_blue', 'trees_A_medium'],
    ambient: 'mist',
  },
  {
    haze: 0x6f7b68,
    fog: [40, 125],
    hemi: [0xd2dac6, 0x4c5a44, 1.2],
    sun: [0xeee2c0, 2.2],
    abyss: 'swamp',
    abyssY: -12,
    decor: 0x8e9884,
    rock: 0x625f52,
    top: 0x4e5838,
    islands: ['tree_single_B', 'trees_B_small', 'building_destroyed', 'rock_single_A', 'tree_single_A', 'hills_C_trees', 'rock_single_C'],
    ambient: 'ash',
  },
  {
    haze: 0x4d2c2a,
    fog: [40, 125],
    hemi: [0xdcb6ac, 0x9a3a1c, 1.15],
    sun: [0xffb486, 2.5],
    abyss: 'lava',
    abyssY: -18,
    decor: 0x7a6662,
    rock: 0x3b3232,
    top: 0x4a3832,
    islands: ['rock_single_A', 'rock_single_B', 'building_destroyed', 'rock_single_E', 'mountain_C_grass_trees', 'rock_single_C'],
    ambient: 'embers',
  },
];

// Géométrie d'un modèle, toutes pièces réunies, prête à être copiée dans le décor.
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
    if (!part.index) part.setIndex([...Array(part.attributes.position.count).keys()]);
    parts.push(part);
  });
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts);
  shapes.set(name, merged);
  return merged;
}

// Ajoute un modèle à une liste de pièces : position, rotation (degrés), taille.
function stamp(list, name, x, y, z, angle = 0, scale = 1) {
  const geometry = shapeOf(name).clone();
  geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(angle)), new THREE.Vector3(scale, scale, scale)));
  list.push(geometry);
}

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

function blocks(ctx, size) {
  ctx.fillStyle = '#4f4840';
  ctx.fillRect(0, 0, size, size);
  const rows = 4;
  const h = size / rows;
  for (let row = 0; row < rows; row++) {
    for (let x = row % 2 ? -h : 0; x < size; x += h * 2) {
      ctx.fillStyle = row % 2 ? '#857c6d' : '#918777';
      ctx.fillRect(x + 3, row * h + 3, h * 2 - 6, h - 6);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
      ctx.fillRect(x + 3, row * h + h - 10, h * 2 - 6, 7);
    }
  }
}

// Tache douce répétée sur les bords, pour que l'image se raccorde sans couture.
function blob(ctx, size, x, y, radius, inner, outer) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      const gradient = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
      gradient.addColorStop(0, inner);
      gradient.addColorStop(1, outer);
      ctx.fillStyle = gradient;
      ctx.fillRect(x + dx - radius, y + dy - radius, radius * 2, radius * 2);
    }
  }
}

// Mer de nuages, vue d'en haut.
function clouds(ctx, size) {
  const random = seeded(31);
  ctx.fillStyle = '#3f5875';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 55; i++) blob(ctx, size, random() * size, random() * size, 35 + random() * 70, 'rgba(250, 252, 255, 0.9)', 'rgba(220, 232, 245, 0)');
  for (let i = 0; i < 30; i++) blob(ctx, size, random() * size, random() * size, 18 + random() * 30, 'rgba(255, 255, 255, 0.8)', 'rgba(255, 255, 255, 0)');
}

// Eau noire du marais, couverte de lentilles et de cendre.
function swamp(ctx, size) {
  const random = seeded(43);
  ctx.fillStyle = '#26301f';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) blob(ctx, size, random() * size, random() * size, 25 + random() * 60, 'rgba(76, 92, 50, 0.7)', 'rgba(76, 92, 50, 0)');
  ctx.strokeStyle = 'rgba(170, 190, 150, 0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 50; i++) {
    ctx.beginPath();
    ctx.ellipse(random() * size, random() * size, 8 + random() * 26, 3 + random() * 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = random() < 0.5 ? 'rgba(200, 196, 180, 0.35)' : 'rgba(30, 36, 24, 0.6)';
    ctx.fillRect(random() * size, random() * size, 2 + random() * 3, 2 + random() * 3);
  }
}

// Lave : une croûte noire fendue de rivières incandescentes.
function lava(ctx, size) {
  const random = seeded(59);
  const glow = ctx.createLinearGradient(0, 0, size, size);
  glow.addColorStop(0, '#ffb02e');
  glow.addColorStop(0.5, '#ff5a14');
  glow.addColorStop(1, '#ffb02e');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 60; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = 18 + random() * 34;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        ctx.fillStyle = random() < 0.5 ? '#2a1814' : '#3a201a';
        ctx.beginPath();
        const corners = 6 + Math.floor(random() * 3);
        for (let c = 0; c < corners; c++) {
          const angle = (c / corners) * Math.PI * 2;
          const reach = r * (0.75 + random() * 0.3);
          const px = x + dx + Math.cos(angle) * reach;
          const py = y + dy + Math.sin(angle) * reach;
          if (c === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  for (let i = 0; i < 30; i++) blob(ctx, size, random() * size, random() * size, 10 + random() * 20, 'rgba(255, 230, 120, 0.5)', 'rgba(255, 230, 120, 0)');
}

const ABYSS = { clouds, swamp, lava };

// ---------- Îles flottantes ----------

// Un rocher en pointe, le dessus coloré d'herbe (ou de cendre), les flancs de roche.
function islandGeometry(random, r, height, top, theme, cap = theme.top) {
  const geometry = new THREE.ConeGeometry(r, height, 8, 3).rotateX(Math.PI);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const grass = new THREE.Color(cap);
  const rock = new THREE.Color(theme.rock);
  const shade = new THREE.Color();
  // Bosses de la roche : un même coin, présent plusieurs fois dans la géométrie, bouge d'autant.
  const bumps = new Map();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const t = (y + height / 2) / height; // 1 en haut, 0 à la pointe
    if (t < 0.99) {
      const key = `${position.getX(i).toFixed(2)},${y.toFixed(2)},${position.getZ(i).toFixed(2)}`;
      if (!bumps.has(key)) bumps.set(key, 0.85 + random() * 0.35);
      position.setX(i, position.getX(i) * bumps.get(key));
      position.setZ(i, position.getZ(i) * bumps.get(key));
    }
    shade.copy(t > 0.97 ? grass : rock).multiplyScalar(t > 0.97 ? 1 : 0.55 + 0.45 * t);
    colors.set([shade.r, shade.g, shade.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  geometry.translate(0, top - height / 2, 0);
  geometry.computeVertexNormals();
  return geometry;
}

// ---------- Construction ----------

// region : 0, 1 ou 2. Règle aussi le fond et le brouillard de la scène. Renvoie { group,
// rampart (la muraille, qu'on fait rougir quand elle est frappée), theme, update, dispose }.
export function buildWorld(scene, region = 0) {
  const theme = THEMES[region] ?? THEMES[0];
  const group = new THREE.Group();
  scene.add(group);
  scene.background = new THREE.Color(theme.haze);
  scene.fog = new THREE.Fog(theme.haze, theme.fog[0], theme.fog[1]);
  const random = seeded(29 + region * 101);
  const material = packMaterial('medieval');
  const owned = []; // matériaux et textures propres à ce décor, libérés avec lui
  const own = (thing) => (owned.push(thing), thing);
  const far = FIELD.spawn - 40;
  const near = FIELD.wall + 16;
  const length = near - far;
  const middle = (near + far) / 2;

  // La chaussée : un tablier pavé, ses flancs de pierre et ses piliers qui plongent dans le vide.
  // Derrière la muraille, la place dallée de Hautval, entre ses deux falaises.
  const gate = FIELD.wall + 0.6;
  const roadMap = own(canvasTexture(512, cobbles, [2.2, (gate - far) / 3.6]));
  const road = new THREE.Mesh(new THREE.PlaneGeometry(H * 2 + 0.7, gate - far).rotateX(-Math.PI / 2), own(new THREE.MeshLambertMaterial({ map: roadMap })));
  road.position.set(0, 0, (gate + far) / 2);
  road.receiveShadow = true;
  group.add(road);
  const plazaMap = own(canvasTexture(512, cobbles, [4, 6]));
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry((H + 1.5) * 2, near - gate).rotateX(-Math.PI / 2), own(new THREE.MeshLambertMaterial({ map: plazaMap, color: 0xbfb4a4 })));
  plaza.position.set(0, 0.01, (near + gate) / 2);
  plaza.receiveShadow = true;
  group.add(plaza);
  const sideMap = own(canvasTexture(256, blocks, [length / 2.4, 1]));
  const sideMaterial = own(new THREE.MeshLambertMaterial({ map: sideMap }));
  for (const side of [-1, 1]) {
    const flank = new THREE.Mesh(new THREE.PlaneGeometry(length, SLAB), sideMaterial);
    flank.rotation.y = (side * Math.PI) / 2;
    flank.position.set(side * (H + 0.35), -SLAB / 2, middle);
    group.add(flank);
  }
  const pierMap = own(canvasTexture(256, blocks, [1, 12]));
  const pierParts = [];
  for (let z = FIELD.wall - 2; z > far; z -= 6) {
    for (const side of [-1, 1]) {
      // Pilier carré qui s'affine en descendant, collé au flanc de la chaussée : depuis la
      // muraille, on le voit plonger dans le gouffre.
      pierParts.push(new THREE.CylinderGeometry(0.85, 0.5, DEPTH, 4, 1, true).rotateY(Math.PI / 4).translate(side * (H + 0.45), -DEPTH / 2, z));
      pierParts.push(new THREE.CylinderGeometry(1.05, 0.8, 0.7, 4).rotateY(Math.PI / 4).translate(side * (H + 0.45), -0.45, z));
    }
  }
  pierParts.push(new THREE.BoxGeometry(H * 2 + 0.7, 0.4, length).translate(0, -SLAB - 0.2, middle));
  const piers = new THREE.Mesh(mergeGeometries(pierParts.map((p) => (p.index ? p.toNonIndexed() : p))), own(new THREE.MeshLambertMaterial({ map: pierMap })));
  group.add(piers);
  for (const part of pierParts) part.dispose();

  // Parapets, bannières et braseros le long de la chaussée.
  const parts = [];
  const step = 2 * WALL_SCALE;
  for (let z = FIELD.wall - 0.2; z > far; z -= step) {
    for (const side of [-1, 1]) stamp(parts, 'wall_straight', side * (H + 0.2), 0, z, 90, WALL_SCALE);
  }
  for (let z = FIELD.wall - 4; z > far; z -= 13) {
    for (const side of [-1, 1]) stamp(parts, z > -20 ? 'flag_blue' : 'flag_red', side * (H + 0.2), 0.78, z, side > 0 ? 180 : 0, 3.2);
  }
  const braziers = [];
  const ironParts = [];
  for (let z = FIELD.wall - 7.5, i = 0; z > FIELD.spawn - 6; z -= 6.5, i++) {
    const x = (i % 2 ? 1 : -1) * (H + 0.25);
    ironParts.push(new THREE.CylinderGeometry(0.08, 0.12, 1.3, 6).translate(x, 0.65, z));
    ironParts.push(new THREE.CylinderGeometry(0.3, 0.14, 0.22, 8).translate(x, 1.38, z));
    braziers.push({ x, y: 1.5, z, timer: random() * 0.1 });
  }
  const iron = new THREE.Mesh(mergeGeometries(ironParts), own(new THREE.MeshLambertMaterial({ color: 0x3a3634 })));
  iron.castShadow = true;
  group.add(iron);
  for (const part of ironParts) part.dispose();

  // La forteresse de Morvaïn, au bout de la chaussée, sur un piton rocheux.
  const fortress = [];
  stamp(fortress, 'building_castle_blue', 0, -0.3, FIELD.spawn - 24, 0, 4.2);
  stamp(fortress, 'building_tower_A_blue', -7, -0.3, FIELD.spawn - 19, 0, 3);
  stamp(fortress, 'building_tower_A_blue', 7, -0.3, FIELD.spawn - 19, 0, 3);
  const dark = own(material.clone());
  dark.color.set(region === 2 ? 0x6a4a52 : 0x7d7896);
  const fortressMesh = new THREE.Mesh(mergeGeometries(fortress), dark);
  group.add(fortressMesh);
  for (const part of fortress) part.dispose();

  // La muraille de Hautval, en travers de la chaussée, entre deux falaises où s'accroche la ville.
  const rampartParts = [];
  for (let x = -H - 1.4; x <= H + 1.5; x += 1.44) stamp(rampartParts, 'wall_straight', x, 0, FIELD.wall + 0.45, 0, 1.05);
  stamp(rampartParts, 'building_tower_B_blue', -H - 2.4, 0, FIELD.wall + 0.8, 0, 1.25);
  stamp(rampartParts, 'building_tower_B_blue', H + 2.4, 0, FIELD.wall + 0.8, 0, 1.25);
  const rampartMaterial = own(material.clone());
  const rampart = new THREE.Mesh(mergeGeometries(rampartParts), rampartMaterial);
  rampart.castShadow = rampart.receiveShadow = true;
  group.add(rampart);
  for (const part of rampartParts) part.dispose();
  const home = [];
  stamp(home, 'building_church_blue', -10, 0, FIELD.wall + 3, 20, 2.4);
  stamp(home, 'building_windmill_blue', 10.5, 0, FIELD.wall + 3, -30, 2.4);
  stamp(home, 'building_home_A_blue', -8.5, 0, FIELD.wall - 1.5, 90, 2);
  stamp(home, 'building_home_B_blue', 8.8, 0, FIELD.wall - 1.5, -90, 2);
  stamp(home, 'tent', 7.5, 0, FIELD.wall + 7, 0, 2.2);
  stamp(home, 'barrel', -6.3, 0, FIELD.wall - 0.5, 0, 2);
  stamp(home, 'crate_A_big', 6.4, 0, FIELD.wall - 0.3, 20, 2);
  const homeMesh = new THREE.Mesh(mergeGeometries(home), material);
  homeMesh.castShadow = homeMesh.receiveShadow = true;
  group.add(homeMesh);
  for (const part of home) part.dispose();

  // Rochers : les falaises de Hautval, le piton de la forteresse et les îles flottantes.
  const rockParts = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const r = 5 + random() * 3;
      rockParts.push(islandGeometry(random, r, 26 + random() * 8, 0.02, theme).translate(side * (H + 1.3 + r + i * 4), 0, FIELD.wall + 1 + r * 0.6 + i * 3.5));
    }
  }
  rockParts.push(islandGeometry(random, 8, 34, -0.35, theme, theme.rock).translate(0, 0, FIELD.spawn - 23));
  const decor = [];
  const spires = region === 2;
  // Les îles flottent bien en dessous de la chaussée et loin d'elle : elles donnent la mesure
  // du vide sans le boucher.
  for (let i = 0; i < 34; i++) {
    const side = i % 2 ? 1 : -1;
    const r = spires ? 1.2 + random() * 1.8 : 1.4 + random() * 2.6;
    const x = side * (H + 9 + random() ** 1.2 * 36 + r);
    const z = near - 14 - random() * (length - 14);
    const top = -3 - random() * 9;
    rockParts.push(islandGeometry(random, r, r * (spires ? 5 : 2.6) + random() * 4, top, theme).translate(x, 0, z));
    const count = 1 + Math.floor(r * 1.2);
    for (let k = 0; k < count; k++) {
      const name = theme.islands[Math.floor(random() * theme.islands.length)];
      const angle = random() * Math.PI * 2;
      const reach = random() * r * 0.55;
      const big = name.startsWith('building') || name.startsWith('hills') || name.startsWith('mountain');
      stamp(decor, name, x + Math.cos(angle) * reach, top, z + Math.sin(angle) * reach, random() * 360, big ? 0.6 + r * 0.25 : 0.8 + r * 0.25);
    }
  }
  const rocks = new THREE.Mesh(mergeGeometries(rockParts), own(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  rocks.castShadow = rocks.receiveShadow = true;
  group.add(rocks);
  for (const part of rockParts) part.dispose();
  const decorMaterial = own(material.clone());
  decorMaterial.color.set(theme.decor);
  const decorMesh = new THREE.Mesh(mergeGeometries(decor), decorMaterial);
  decorMesh.castShadow = true;
  group.add(decorMesh);
  for (const part of decor) part.dispose();

  const scenery = new THREE.Mesh(mergeGeometries(parts), material);
  scenery.castShadow = scenery.receiveShadow = true;
  group.add(scenery);
  for (const part of parts) part.dispose();

  // Le fond du gouffre, et une nappe de brume plus haute qui glisse plus vite.
  const glowing = theme.abyss === 'lava';
  const abyssMap = own(canvasTexture(512, ABYSS[theme.abyss], [14, 10]));
  const abyss = new THREE.Mesh(new THREE.PlaneGeometry(320, 240).rotateX(-Math.PI / 2), own(new THREE.MeshBasicMaterial({ map: abyssMap, toneMapped: !glowing })));
  abyss.position.set(0, theme.abyssY, -20);
  group.add(abyss);
  const mistMap = own(canvasTexture(512, clouds, [6, 5]));
  const mist = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 240).rotateX(-Math.PI / 2),
    own(new THREE.MeshBasicMaterial({ map: mistMap, color: glowing ? 0xff9a6a : theme.abyss === 'swamp' ? 0xb8c4a8 : 0xffffff, transparent: true, opacity: glowing ? 0.18 : theme.abyss === 'swamp' ? 0.22 : 0.4, depthWrite: false })),
  );
  mist.position.set(0, theme.abyssY + (glowing ? 6 : 4), -20);
  mist.renderOrder = 1;
  group.add(mist);

  // Particules qui flottent dans l'air : brume, cendre ou braises, et le feu des braseros.
  let airTimer = 0;
  function update(dt, fx, clock) {
    abyssMap.offset.set(clock * 0.004, clock * (glowing ? 0.003 : 0.008));
    mistMap.offset.set(clock * 0.012, clock * 0.006);
    for (const b of braziers) {
      b.timer -= dt;
      if (b.timer > 0) continue;
      b.timer = 0.09;
      fx.emit({ x: b.x + (Math.random() - 0.5) * 0.15, y: b.y, z: b.z + (Math.random() - 0.5) * 0.15, vy: 1 + Math.random() * 0.6, life: 0.45, from: 0.32, to: 0.06, hue: Math.random() < 0.5 ? 0xff8a2a : 0xffc04a, alpha: 0.9, lit: 1 });
    }
    airTimer -= dt;
    if (airTimer > 0) return;
    const side = Math.random() < 0.5 ? -1 : 1;
    if (theme.ambient === 'mist') {
      airTimer = 0.14;
      fx.emit({ x: side * (H + 1 + Math.random() * 9), y: -1.5 + Math.random() * 2, z: -32 + Math.random() * 38, vx: 0.25, vy: 0.15, life: 4, from: 2.2, to: 4.5, hue: 0xffffff, alpha: 0.22 });
    } else if (theme.ambient === 'ash') {
      airTimer = 0.05;
      fx.emit({ x: (Math.random() - 0.5) * 22, y: 5 + Math.random() * 4, z: -32 + Math.random() * 40, vx: 0.3, vy: -0.7, life: 7, from: 0.08, to: 0.06, hue: 0xd4d0c4, alpha: 0.75 });
    } else {
      airTimer = 0.05;
      fx.emit({ x: side * (H + 0.6 + Math.random() * 8), y: -3, z: -32 + Math.random() * 40, vx: (Math.random() - 0.5) * 0.4, vy: 1.4 + Math.random(), life: 3, from: 0.1, to: 0.03, hue: Math.random() < 0.5 ? 0xff7a2a : 0xffc04a, alpha: 0.95, lit: 1 });
    }
  }

  return {
    group,
    rampart,
    theme,
    update,
    dispose() {
      scene.remove(group);
      group.traverse((node) => {
        if (node.isMesh) node.geometry.dispose();
      });
      for (const thing of owned) thing.dispose();
    },
  };
}
