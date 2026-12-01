// Chargement des modèles 3D : packs KayKit de Kay Lousberg (licence CC0), dans public/models.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { SOLDIERS, CAPTAIN, ENEMIES, MINIBOSSES, BOSSES } from './config.js';

// Tous les personnages du jeu : le capitaine, les soldats, les ennemis et les chefs.
const UNITS = { capitaine: CAPTAIN, ...SOLDIERS, ...ENEMIES, ...MINIBOSSES, ...BOSSES };

const BASE = `${import.meta.env.BASE_URL}models/`;
const loader = new GLTFLoader();

export const models = {}; // nom -> objet 3D à cloner (décor, armes)
export const characters = {}; // type de personnage (capitaine, soldat, ennemi) -> { scene, clips, material }

// Chaque pack n'utilise qu'une image de texture, sauf les héros (une image par personnage).
// Le jeu la charge une fois et tous les modèles qui s'en servent partagent le même matériau.
const PACKS = ['medieval', 'skeletons', 'heroes'];
const TEXTURES = {
  medieval: 'medieval/hexagons_medieval.png',
  skeletons: 'skeletons/skeleton_texture.png',
  'heroes:Knight': 'heroes/knight_texture.png',
  'heroes:Rogue_Hooded': 'heroes/rogue_texture.png',
  'heroes:Mage': 'heroes/mage_texture.png',
  'heroes:Rogue': 'heroes/rogue_texture.png',
  'heroes:Barbarian': 'heroes/barbarian_texture.png',
};
const materials = {};
export const packMaterial = (name) => materials[name];
export const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffe65c });

async function loadMaterial(name) {
  const map = await new THREE.TextureLoader().loadAsync(`${BASE}${TEXTURES[name]}`);
  map.flipY = false; // les modèles glTF attendent l'image dans ce sens
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  materials[name] = new THREE.MeshLambertMaterial({ map });
}

function shareMaterial(material, root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    const original = node.material;
    node.material = original.name === 'Glow' ? eyeMaterial : materials[material]; // Glow : yeux luisants
    original.map?.dispose();
    original.dispose();
  });
}

// Les modèles de chaque pack arrivent regroupés dans un seul fichier de données, fabriqué par
// tools/paquets.mjs à partir du dossier « modeles/ ».
const packs = {};
async function loadPack(pack) {
  const response = await fetch(`${BASE}${pack}.json`);
  if (!response.ok) throw new Error(`Paquet de modèles « ${pack} » introuvable`);
  packs[pack] = await response.json();
}

function toBytes(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function loadModel(pack, name, material = pack) {
  const data = packs[pack][name];
  if (!data) throw new Error(`Modèle « ${name} » absent du paquet « ${pack} » : relancer « npm run paquets »`);
  const gltf = await loader.parseAsync(toBytes(data), '');
  shareMaterial(material, gltf.scene);
  return gltf;
}

// ---------- Personnages : tout fusionner en un seul maillage animé ----------

const SKIN_ATTRIBUTES = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'];

function keepOnly(geometry, names) {
  for (const name of Object.keys(geometry.attributes)) if (!names.includes(name)) geometry.deleteAttribute(name);
  if (!geometry.index) geometry.setIndex([...Array(geometry.attributes.position.count).keys()]);
  return geometry;
}

// Transforme un objet rigide (casque, arme) en morceau « collé » à un os du squelette.
function rigidToSkinned(mesh, toBone, boneIndex, skeleton, like) {
  const geometry = keepOnly(mesh.geometry.clone(), ['position', 'normal', 'uv']);
  const boneBind = skeleton.boneInverses[boneIndex].clone().invert();
  geometry.applyMatrix4(boneBind.multiply(toBone));
  const count = geometry.attributes.position.count;
  const index = new like.skinIndex.array.constructor(count * 4);
  const weight = new like.skinWeight.array.constructor(count * 4);
  const full = like.skinWeight.normalized ? 2 ** (weight.BYTES_PER_ELEMENT * 8) - 1 : 1;
  for (let i = 0; i < count; i++) {
    index[i * 4] = boneIndex;
    weight[i * 4] = full;
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4, like.skinIndex.normalized));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, like.skinWeight.normalized));
  return geometry;
}

// Un personnage KayKit est fait d'une dizaine de morceaux : on les fusionne en un corps (et
// une paire d'yeux), bien moins coûteux à dessiner.
// opacity : transparence du corps (les spectres).
// library : animations de tout le pack (les personnages d'un même pack partagent le même
// squelette, ils peuvent donc s'emprunter leurs gestes).
function bakeCharacter(gltf, { gear = {}, tint, opacity = 1, hide = [], material, library = {} }) {
  const root = cloneSkinned(gltf.scene);
  for (const name of hide) root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name))?.removeFromParent();
  root.updateMatrixWorld(true);

  const skinned = [];
  const rigid = [];
  root.traverse((node) => {
    if (node.isSkinnedMesh) skinned.push(node);
    else if (node.isMesh) rigid.push(node);
  });
  const skeleton = skinned[0].skeleton;
  const rig = skinned[0].parent;
  const like = skinned.find((m) => m.material !== eyeMaterial).geometry.attributes;
  const boneNamed = (name) => skeleton.bones.findIndex((bone) => bone.name === THREE.PropertyBinding.sanitizeNodeName(name));

  const body = [];
  const eyes = [];
  for (const mesh of skinned) {
    const isEye = mesh.material === eyeMaterial;
    const geometry = keepOnly(mesh.geometry.clone(), isEye ? SKIN_ATTRIBUTES.filter((n) => n !== 'uv') : SKIN_ATTRIBUTES);
    (isEye ? eyes : body).push(geometry);
    mesh.removeFromParent();
  }
  for (const mesh of rigid) {
    let bone = mesh.parent;
    const toBone = mesh.matrix.clone();
    while (bone && !bone.isBone) {
      toBone.premultiply(bone.matrix);
      bone = bone.parent;
    }
    body.push(rigidToSkinned(mesh, toBone, skeleton.bones.indexOf(bone), skeleton, like));
    mesh.removeFromParent();
  }
  for (const [hand, name] of Object.entries(gear)) {
    const boneIndex = boneNamed(`handslot.${hand}`);
    models[name].updateMatrixWorld(true);
    models[name].traverse((node) => {
      if (node.isMesh) body.push(rigidToSkinned(node, node.matrixWorld, boneIndex, skeleton, like));
    });
  }

  const identity = new THREE.Matrix4();
  const addSkinned = (geometries, skin, castShadow) => {
    if (geometries.length === 0) return;
    const mesh = new THREE.SkinnedMesh(mergeGeometries(geometries), skin);
    mesh.frustumCulled = false;
    mesh.castShadow = castShadow;
    mesh.userData.body = skin !== eyeMaterial;
    rig.add(mesh);
    mesh.bind(skeleton, identity);
    for (const geometry of geometries) geometry.dispose();
  };
  let bodyMaterial = materials[material];
  if (tint !== undefined || opacity < 1) {
    bodyMaterial = materials[material].clone();
    if (tint !== undefined) bodyMaterial.color.set(tint);
    bodyMaterial.transparent = opacity < 1;
    bodyMaterial.opacity = opacity;
    bodyMaterial.depthWrite = opacity === 1;
  }
  addSkinned(body, bodyMaterial, opacity === 1);
  addSkinned(eyes, eyeMaterial, false);
  return { scene: root, clips: { ...library, ...Object.fromEntries(gltf.animations.map((clip) => [clip.name, clip])) }, material: bodyMaterial };
}

// ---------- Chargement ----------

// decor : noms des modèles du pack médiéval utilisés par le décor et la route.
export async function loadAssets(decor) {
  const defs = Object.values(UNITS);
  const gear = [...new Set(defs.flatMap((def) => Object.values(def.gear ?? {})))];
  const files = [...new Set(defs.map((def) => `${def.pack}/${def.model}`))];

  await Promise.all([...Object.keys(TEXTURES).map(loadMaterial), ...PACKS.map(loadPack)]);
  const loadInto = async (pack, name) => (models[name] = (await loadModel(pack, name)).scene);
  const [, , ...characterFiles] = await Promise.all([
    Promise.all(decor.map((name) => loadInto('medieval', name))),
    Promise.all(gear.map((name) => loadInto('skeletons', name))),
    ...files.map((file) => {
      const [pack, model] = file.split('/');
      return loadModel(pack, model, pack === 'heroes' ? `heroes:${model}` : pack);
    }),
  ]);
  for (const pack of Object.keys(packs)) delete packs[pack]; // les paquets ne servent plus

  // Toutes les animations de chaque pack : le mage peut emprunter le coup d'épée du chevalier.
  const library = {};
  files.forEach((file, i) => {
    const pack = file.split('/')[0];
    library[pack] ??= {};
    for (const clip of characterFiles[i].animations) library[pack][clip.name] ??= clip;
  });
  for (const [id, def] of Object.entries(UNITS)) {
    const gltf = characterFiles[files.indexOf(`${def.pack}/${def.model}`)];
    characters[id] = bakeCharacter(gltf, { ...def, material: def.pack === 'heroes' ? `heroes:${def.model}` : def.pack, library: library[def.pack] });
  }
}
