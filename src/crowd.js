// Foules : des centaines de soldats et de squelettes animés, dessinés en lot.
//
// Animer chaque personnage séparément serait bien trop lourd pour un téléphone. À la place,
// chaque animation (la course, l'attente) est précalculée une fois en quelques images figées,
// comme les dessins d'un dessin animé. Un personnage de la foule affiche simplement l'image qui
// correspond à son moment de l'animation, et tous ceux qui montrent la même image sont dessinés
// d'un seul coup. Les modèles sont aussi simplifiés (moins de triangles) : vus de loin, la
// différence ne se voit pas.
import * as THREE from 'three';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const simplifier = new SimplifyModifier();

// Version allégée du corps d'un personnage, calculée une seule fois par personnage.
const lighter = new Map();
async function lightBody(character, triangles) {
  if (lighter.has(character)) return lighter.get(character);
  let body = null;
  character.scene.traverse((node) => {
    if (node.isSkinnedMesh && node.userData.body) body = node;
  });
  const geometry = body.geometry;
  const current = geometry.index.count / 3;
  const remove = Math.max(0, Math.floor(geometry.attributes.position.count * (1 - triangles / current)));
  const light = remove > 0 ? await simplifier.modify(geometry, remove) : geometry;
  lighter.set(character, light);
  return light;
}

// Calcule `frames` images figées de l'animation `clipName` : pour chaque image, la position de
// chaque sommet, après déformation par le squelette (ce que fait d'ordinaire la carte graphique).
function bakeClip(character, geometry, clipName, frames) {
  const root = cloneSkinned(character.scene);
  let body = null;
  root.traverse((node) => {
    if (node.isSkinnedMesh && node.userData.body) body = node;
  });
  const mixer = new THREE.AnimationMixer(root);
  const clip = character.clips[clipName];
  mixer.clipAction(clip).play();

  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const skinIndex = geometry.attributes.skinIndex;
  const skinWeight = geometry.attributes.skinWeight;
  const blend = new THREE.Matrix4();
  const full = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const sum = new Float32Array(16);
  const result = [];

  for (let frame = 0; frame < frames; frame++) {
    mixer.setTime((clip.duration * frame) / frames);
    root.updateMatrixWorld(true);
    body.skeleton.update();
    const bones = body.skeleton.boneMatrices;
    const toRoot = body.matrixWorld.clone().multiply(body.bindMatrixInverse);
    const positions = new Float32Array(position.count * 3);
    const normals = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      sum.fill(0);
      const weights = [skinWeight.getX(i), skinWeight.getY(i), skinWeight.getZ(i), skinWeight.getW(i)];
      const indices = [skinIndex.getX(i), skinIndex.getY(i), skinIndex.getZ(i), skinIndex.getW(i)];
      for (let k = 0; k < 4; k++) {
        const w = weights[k];
        if (w === 0) continue;
        const offset = indices[k] * 16;
        for (let e = 0; e < 16; e++) sum[e] += w * bones[offset + e];
      }
      blend.fromArray(sum);
      full.copy(toRoot).multiply(blend).multiply(body.bindMatrix);
      point.fromBufferAttribute(position, i).applyMatrix4(full);
      direction.fromBufferAttribute(normal, i).transformDirection(full);
      positions.set([point.x, point.y, point.z], i * 3);
      normals.set([direction.x, direction.y, direction.z], i * 3);
    }
    const baked = new THREE.BufferGeometry();
    baked.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    baked.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    baked.setAttribute('uv', geometry.attributes.uv);
    baked.setIndex(geometry.index);
    baked.computeBoundingSphere();
    result.push(baked);
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(root);
  return { frames: result, duration: clip.duration };
}

// specs : type -> { character, capacity, triangles, clips: { nom: [animation, images] } }.
// Renvoie un objet pour dessiner la foule image après image :
//   begin()  avant de placer les personnages,
//   put(type, clip, x, y, z, yaw, time, scale)  pour chacun (time : où il en est de l'animation),
//   end()  une fois tout le monde placé.
export async function createCrowd(scene, specs) {
  const types = {};
  for (const [type, spec] of Object.entries(specs)) {
    const geometry = await lightBody(spec.character, spec.triangles ?? 1100);
    const clips = {};
    for (const [name, [clipName, frames]] of Object.entries(spec.clips)) {
      const { frames: geometries, duration } = bakeClip(spec.character, geometry, clipName, frames);
      const meshes = geometries.map((frame) => {
        const mesh = new THREE.InstancedMesh(frame, spec.character.material, spec.capacity);
        mesh.count = 0;
        mesh.castShadow = true;
        mesh.frustumCulled = false; // les personnages sont répartis sur toute la route
        scene.add(mesh);
        return mesh;
      });
      clips[name] = { meshes, duration, used: new Array(meshes.length).fill(0) };
    }
    types[type] = clips;
  }

  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  return {
    begin() {
      for (const clips of Object.values(types)) for (const clip of Object.values(clips)) clip.used.fill(0);
    },
    put(type, clipName, x, y, z, yaw, time, scale) {
      const clip = types[type][clipName];
      const frames = clip.meshes.length;
      const frame = ((Math.floor((time / clip.duration) * frames) % frames) + frames) % frames;
      const mesh = clip.meshes[frame];
      const slot = clip.used[frame];
      if (slot >= mesh.instanceMatrix.count) return; // plus de place : il n'est pas dessiné
      clip.used[frame] = slot + 1;
      matrix.compose(place.set(x, y, z), turn.setFromAxisAngle(up, yaw), size.setScalar(scale));
      mesh.setMatrixAt(slot, matrix);
    },
    end() {
      for (const clips of Object.values(types)) {
        for (const clip of Object.values(clips)) {
          clip.meshes.forEach((mesh, frame) => {
            mesh.count = clip.used[frame];
            mesh.visible = mesh.count > 0; // rien à dessiner : on ne le demande même pas à la carte graphique
            if (mesh.count > 0) mesh.instanceMatrix.needsUpdate = true;
          });
        }
      }
    },
    // Ombres portées des foules : on peut les couper sur un téléphone lent.
    setShadows(on) {
      for (const clips of Object.values(types)) for (const clip of Object.values(clips)) for (const mesh of clip.meshes) mesh.castShadow = on;
    },
  };
}
