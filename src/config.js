// Tous les réglages du Dernier Rempart : c'est le fichier à modifier pour équilibrer le jeu.
// Unités : une « case » vaut à peu près un mètre. La route descend de l'horizon (z négatif,
// d'où viennent les ennemis) vers la muraille du château (z positif, en bas de l'écran).

// Champ de bataille. half : demi-largeur de la route. spawn : où apparaissent ennemis et portes.
// front : ligne de l'armée. wall : pied de la muraille.
export const FIELD = { half: 4.2, spawn: -32, front: 0, wall: 8.6 };

// Armée. spacing : écart entre deux soldats. maxCols : soldats de front, au plus (la troupe
// couvre alors à peu près la moitié de la route : l'autre moitié reste ouverte).
// shown : soldats dessinés au plus. steer : sensibilité du doigt. speed : vitesse de
// déplacement en travers de la route.
export const ARMY = { spacing: 0.42, maxCols: 9, shown: 150, steer: 1.6, speed: 9 };

// Soldats. hp : coups encaissés. dps : dégâts par seconde au corps à corps. fire : secondes
// entre deux tirs. damage : dégâts d'un tir. splash : rayon de l'explosion (mages).
// range : portée des tirs. model / hide / tint / scale : apparence.
export const SOLDIERS = {
  chevalier: { name: 'Chevaliers', one: 'chevalier', hp: 3, dps: 1.3, pack: 'heroes', model: 'Knight', hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield', '2H_Sword', 'Knight_Cape'], tint: 0xc9d6ec, scale: 0.44 },
  archer: { name: 'Archers', one: 'archer', hp: 1, fire: 1.1, damage: 1, range: 34, pack: 'heroes', model: 'Rogue_Hooded', hide: ['Knife_Offhand', '1H_Crossbow', 'Knife', 'Throwable'], scale: 0.44 },
  mage: { name: 'Mages', one: 'mage', hp: 1, fire: 2.6, damage: 2.4, splash: 1.15, range: 17, pack: 'heroes', model: 'Mage', hide: ['Spellbook', 'Spellbook_open', '1H_Wand'], scale: 0.44 },
};
export const SOLDIER_TYPES = Object.keys(SOLDIERS);

// Le capitaine, au centre de la ligne : c'est lui que le doigt déplace.
export const CAPTAIN = { pack: 'heroes', model: 'Knight', hide: ['1H_Sword_Offhand', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '2H_Sword'], scale: 0.56 };

// Ennemis. hp : points de vie (multipliés par la difficulté du niveau). speed : vitesse.
// dps : dégâts par seconde contre l'armée au contact. wall : dégâts par seconde contre la
// muraille. cost : poids dans une vague (et charge de sort gagnée quand il tombe).
// Particularités : shield : part des flèches qu'il encaisse quand on lui tire de face.
// ghost : traverse les chevaliers sans s'arrêter. shoot : tire de loin sur l'armée.
// blast : explose au contact (dégâts contre l'armée, contre la muraille). raise : relève un
// squelette tous les `every` secondes en restant à distance (holdAt). lore : bestiaire.
export const ENEMIES = {
  squelette: { name: 'Squelette', model: 'Skeleton_Minion', gear: { r: 'Skeleton_Blade' }, scale: 0.5, hp: 3, speed: 2.21, dps: 1, wall: 2, cost: 1, walk: 'Walking_D_Skeletons', walkSpeed: 1.6, lore: 'Le gros des troupes de Morvaïn : des morts sans nom, sans peur et sans fatigue.' },
  eclaireur: { name: 'Éclaireur', model: 'Skeleton_Rogue', gear: {}, scale: 0.45, hp: 2, speed: 4.29, dps: 0.8, wall: 1.5, cost: 1, walk: 'Running_B', walkSpeed: 1.6, lore: 'Rapide et léger, il file vers la muraille par le côté que tu ne gardes pas.' },
  garde: { name: 'Garde', model: 'Skeleton_Minion', gear: { r: 'Skeleton_Blade', l: 'Skeleton_Shield_Small_A' }, tint: 0xa9c4f2, scale: 0.55, hp: 6, speed: 1.82, dps: 1.3, wall: 2, cost: 2, shield: 0.25, walk: 'Walking_D_Skeletons', walkSpeed: 1.4, lore: 'Son bouclier arrête les flèches qui le frappent de face. Les mages et les chevaliers en viennent à bout.' },
  brute: { name: 'Brute', model: 'Skeleton_Warrior', gear: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Large_A' }, scale: 0.66, hp: 16, speed: 1.43, dps: 3, wall: 5, cost: 4, walk: 'Walking_C', walkSpeed: 1.3, lore: 'Une montagne d’os : il faut beaucoup de coups pour l’abattre, et chacun des siens fauche un homme.' },
  arbaletrier: { name: 'Arbalétrier', model: 'Skeleton_Rogue', gear: { r: 'Skeleton_Crossbow' }, scale: 0.5, hp: 4, speed: 1.95, dps: 0.5, wall: 1.5, cost: 2.5, shoot: { range: 11, every: 1.6, damage: 1 }, walk: 'Walking_A', walkSpeed: 1.6, lore: 'Il s’arrête hors de portée des épées et tire sur tes soldats. Tes archers doivent le faire taire.' },
  sapeur: { name: 'Sapeur', model: 'Skeleton_Minion', gear: {}, tint: 0xffa45c, scale: 0.5, hp: 4, speed: 3.51, dps: 0, wall: 0, cost: 2.5, blast: { army: 6, wall: 22 }, walk: 'Running_A', walkSpeed: 1.2, lore: 'Chargé de poudre, il court vers la muraille et explose. Mieux vaut qu’il saute sur tes soldats que sur tes pierres.' },
  spectre: { name: 'Spectre', model: 'Skeleton_Rogue', gear: {}, tint: 0x9fe8ff, opacity: 0.55, scale: 0.52, hp: 6, speed: 2.47, dps: 0, wall: 2, cost: 2.5, ghost: true, walk: 'Walking_D_Skeletons', walkSpeed: 2, lore: 'Les épées le traversent comme de la brume. Seuls les flèches et les sorts l’atteignent.' },
  necromancien: { name: 'Nécromancien', model: 'Skeleton_Mage', gear: { r: 'Skeleton_Staff' }, tint: 0x9dffb0, scale: 0.56, hp: 9, speed: 1.56, dps: 0.6, wall: 1, cost: 5, raise: { every: 4, holdAt: -21 }, walk: 'Walking_A', walkSpeed: 1.4, lore: 'Il reste en arrière et relève sans cesse de nouveaux squelettes. Abats-le en priorité.' },
};

// Chefs de fin de niveau : ils arrivent avec la dernière vague. hp est multiplié comme celui
// des autres ennemis. cleave : toutes les `every` secondes, un coup qui fauche `kills` soldats.
// fog : son brouillard cache le chiffre des portes. raise : comme le nécromancien.
export const BOSSES = {
  bourreau: { name: 'Le Bourreau', model: 'Skeleton_Warrior', gear: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Large_B' }, tint: 0xff9180, scale: 1.35, hp: 260, speed: 0.98, dps: 5, wall: 18, cost: 40, cleave: { every: 5, kills: 10 }, walk: 'Walking_C', walkSpeed: 0.9, lore: 'Le bras armé de Morvaïn. Chaque coup de sa hache ouvre une brèche dans les rangs.' },
  dame: { name: 'La Dame des Marais', model: 'Skeleton_Mage', gear: { r: 'Skeleton_Staff' }, tint: 0x9fd8b0, scale: 1.3, hp: 320, speed: 0.78, dps: 3, wall: 14, cost: 50, fog: true, raise: { every: 2.6, holdAt: -16 }, walk: 'Walking_A', walkSpeed: 0.9, lore: 'Elle noie le champ de bataille dans la brume : on ne lit plus les portes.' },
};

// Muraille. hp : points de vie. archers : dégâts par seconde des archers des remparts, qui
// tirent sur les ennemis qui frappent la muraille.
export const WALL = { hp: 140, archers: 2.6 };

// Portes : elles descendent la route vers l'armée ; celle sous le capitaine s'applique.
// speed : vitesse de descente. Une flèche qui touche une porte « + » ou « − » fait monter son
// chiffre de `arrowGain` (une porte blindée de `armoredGain` seulement).
export const GATES = { speed: 3.6, arrowGain: 0.3, armoredGain: 0.1 };

// Sorts : chacun a sa jauge, remplie par les ennemis abattus (leur coût). cost : points à
// accumuler, plus growth à chaque usage. damage est multiplié par la résistance des ennemis
// du niveau, pour que les sorts restent utiles jusqu'au bout.
export const SPELLS = {
  pluie: { name: 'Pluie de flèches', short: 'Flèches', cost: 45, growth: 15, damage: 3, hits: 3, text: 'blesse tous les ennemis' },
  foudre: { name: 'Chaîne de foudre', short: 'Foudre', cost: 75, growth: 25, damage: 16, jumps: 6, fade: 0.85, stun: 2.5, text: 'foudroie et paralyse les plus costauds' },
  flammes: { name: 'Mur de flammes', short: 'Flammes', cost: 100, growth: 35, damage: 7, time: 7, slow: 0.45, at: -11, text: 'une ligne de feu en travers de la route' },
};

// Cartes proposées entre deux vagues (on en choisit une parmi trois). Leurs effets durent
// jusqu'à la fin du niveau. needs : condition pour qu'elle puisse sortir.
export const CARDS = {
  flechesFeu: { name: 'Flèches enflammées', text: 'Dégâts des archers +40 %', icon: 'arrow' },
  arcsLongs: { name: 'Arcs longs', text: 'Cadence des archers +30 %', icon: 'arrow' },
  plates: { name: 'Armures de plates', text: 'Chevaliers : +2 points de vie', icon: 'shield' },
  lames: { name: 'Lames bénies', text: 'Dégâts des chevaliers +50 %', icon: 'sword' },
  braises: { name: 'Mages ardents', text: 'Dégâts des mages +50 %', icon: 'fire', needs: 'mage' },
  souffle: { name: 'Grand souffle', text: 'Explosions des mages 40 % plus larges', icon: 'fire', needs: 'mage' },
  renfortsK: { name: 'Renforts de la caserne', text: 'Des chevaliers rejoignent l’armée', icon: 'sword' },
  renfortsA: { name: 'Archers du village', text: 'Des archers rejoignent l’armée', icon: 'arrow' },
  macons: { name: 'Maçons', text: 'Muraille réparée de 30 %, +20 % de vie maximale', icon: 'wall' },
  huile: { name: 'Huile bouillante', text: 'Les ennemis au pied de la muraille brûlent', icon: 'wall' },
  remparts: { name: 'Garde des remparts', text: 'Archers des remparts ×2', icon: 'wall' },
  benediction: { name: 'Bannières bénies', text: 'Portes « + » : +30 % à leur passage', icon: 'gate' },
  contre: { name: 'Contre-malédiction', text: 'Les portes « − » et « ÷ » coûtent moitié moins', icon: 'gate' },
  multi: { name: 'Science des nombres', text: 'Les portes « × » valent un cran de plus', icon: 'gate' },
  echo: { name: 'Écho des runes', text: 'Les sorts se rechargent 35 % plus vite', icon: 'spell' },
  percant: { name: 'Tir perçant', text: 'Chaque flèche traverse un ennemi de plus', icon: 'arrow' },
  butin: { name: 'Butin', text: 'Or gagné à ce niveau +50 %', icon: 'gold' },
};

// Bâtiments du château, améliorés avec l'or entre deux batailles. cost : prix du premier
// niveau, multiplié par growth à chaque niveau.
export const BUILDINGS = {
  caserne: { name: 'Caserne', text: (l) => `${5 + 2 * l} chevaliers au départ`, cost: 40, growth: 1.55, max: 15 },
  archerie: { name: 'Archerie', text: (l) => `${4 + 2 * l} archers au départ, dégâts ×${(1 + 0.08 * l).toLocaleString('fr-FR')}`, cost: 40, growth: 1.55, max: 15 },
  mages: { name: 'Tour des mages', text: (l) => (l === 0 ? 'Débloque les mages' : `${l} mage${l > 1 ? 's' : ''} au départ, dégâts ×${(1 + 0.1 * (l - 1)).toLocaleString('fr-FR')}`), cost: 120, growth: 1.7, max: 12 },
  forge: { name: 'Forge', text: (l) => `Chevaliers : ${3 + Math.floor(l / 2)} PV, dégâts ×${(1 + 0.1 * l).toLocaleString('fr-FR')}`, cost: 60, growth: 1.6, max: 12 },
  muraille: { name: 'Muraille', text: (l) => `${Math.round(WALL.hp * (1 + 0.15 * l))} PV, archers des remparts ×${(1 + 0.35 * l).toLocaleString('fr-FR')}`, cost: 50, growth: 1.55, max: 12 },
  grimoire: { name: 'Grimoire', text: (l) => `Sorts ${Math.round(100 * (1 + 0.12 * l))} % de puissance, recharge −${Math.min(50, 6 * l)} %`, cost: 70, growth: 1.65, max: 10 },
};
export const buildingCost = (id, level) => Math.round(BUILDINGS[id].cost * BUILDINGS[id].growth ** level);

// Récompense d'une victoire : base + perLevel × niveau, plus un quart par étoile au-delà de
// la première. La première victoire à un niveau rapporte le double.
export const REWARD = { base: 40, perLevel: 14 };

// Difficulté générale : multiplie la taille des vagues et la résistance des ennemis.
// Réglée avec les joueurs simulés (src/simulate.js) : un joueur moyen gagne environ trois
// niveaux sur quatre du premier coup, un débutant environ un sur deux.
export const DIFFICULTY = { waves: 1.6, hp: 1.25 };

// ---------- Histoire et campagne ----------

export const STORY = 'Morvaïn, le roi liche, marche sur Hautval, le dernier château libre du royaume. Le roi a rassemblé ce qui reste de ses chevaliers, de ses archers et de ses mages devant la grande porte. Ici, on ne recule plus.';

// Régions de la campagne : cinq niveaux chacune. stars : étoiles nécessaires pour l'ouvrir.
export const REGIONS = [
  { name: 'La Marche de Brumeval', stars: 0, text: 'Les premiers morts sortent du brouillard. Ils sont lents, mais ils sont nombreux.' },
  { name: 'Les Marais de Cendre', stars: 9, text: 'Les soldats d’une guerre oubliée se relèvent de la vase, menés par la Dame des Marais.' },
  { name: 'Le Col du Corbeau', stars: 20, text: 'Morvaïn lance ses troupes d’élite à travers le col. Le Bourreau est de retour.' },
];
export const LEVEL_TEXTS = [
  'Une patrouille de squelettes s’approche de la porte. Montre-leur ce que vaut Hautval.',
  'Des éclaireurs filent sur les côtés : ne laisse pas la muraille sans défense.',
  'Les premiers gardes à bouclier : les flèches glissent dessus.',
  'Des brutes ferment la marche. Garde des chevaliers en première ligne.',
  'Le Bourreau en personne vient tester tes défenses.',
  'Des arbalétriers tirent depuis la brume. Ils ne s’approchent pas : va les chercher avec tes flèches.',
  'Des sapeurs chargés de poudre courent vers la muraille.',
  'Les spectres sortent du marais. Les épées les traversent.',
  'Les nécromanciens relèvent les morts aussi vite que tu les abats.',
  'La Dame des Marais en personne. Dans sa brume, on ne lit plus les portes.',
  'Le col est étroit : les vagues arrivent plus serrées que jamais.',
  'L’élite de Morvaïn : plus rapide, plus résistante.',
  'Toutes les engeances du roi liche marchent ensemble.',
  'La nuit tombe sur le col. Les morts ne dorment pas.',
  'Le Bourreau revient, plus fort. Hautval tient, ou tombe.',
];
export const LEVEL_COUNT = LEVEL_TEXTS.length;
export const regionOf = (n) => Math.floor((n - 1) / 5);

// Ennemis disponibles selon le niveau (ils apparaissent dans cet ordre).
const UNLOCKS = [
  [1, 'squelette'], [2, 'eclaireur'], [3, 'garde'], [4, 'brute'], [6, 'arbaletrier'], [7, 'sapeur'], [8, 'spectre'], [9, 'necromancien'],
];
const BOSS_LEVELS = { 5: 'bourreau', 10: 'dame', 15: 'bourreau' };

// Générateur de nombres pseudo-aléatoires reproductible : un niveau est toujours le même.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (rand, low, high) => low + Math.floor(rand() * (high - low + 1));

// Pression des vagues selon le niveau : les deux premiers niveaux servent d'apprentissage, puis
// l'ennemi arrive en force ; plus tard, c'est surtout sa résistance (hpScale) qui grandit.
const pressure = (n) => (n <= 2 ? 1 : 1.5 - 0.035 * (n - 3));

// Résistance des ennemis au niveau n.
export const hpScale = (n) => (1 + 0.13 * (n - 1)) * DIFFICULTY.hp;

// Fabrique le niveau n : ses vagues (groupes d'ennemis qui arrivent chacun par une voie) et
// les portes qui descendent avant chaque vague. retries : défaites déjà subies ici (chacune
// affaiblit l'ennemi de 10 %, jusqu'à −30 %).
export function makeLevel(n, retries = 0) {
  const rand = seeded(n * 7919 + 101);
  const relief = Math.max(0.7, 1 - 0.1 * retries);
  const kinds = UNLOCKS.filter(([from]) => from <= n).map(([, kind]) => kind);
  const newest = UNLOCKS.filter(([from]) => from === n).map(([, kind]) => kind);
  const waveCount = 3 + Math.floor(n / 4);
  const boss = BOSS_LEVELS[n] ?? null;
  // Taille d'armée qu'on s'attend à avoir à ce niveau, pour régler les portes.
  const expected = 14 + 8 * n + 0.6 * n * n;

  const waves = [];
  for (let w = 0; w < waveCount; w++) {
    let budget = (14 + 5 * n) * (1 + 0.22 * w) * pressure(n) * DIFFICULTY.waves * relief;
    const groups = [];
    let time = 0;
    while (budget > 0.5) {
      // Le dernier ennemi découvert est très présent à son niveau de découverte.
      const kind = newest.length && rand() < 0.45 ? newest[0] : kinds[Math.floor(rand() * kinds.length)];
      const def = ENEMIES[kind];
      const count = Math.max(1, Math.min(Math.round(budget / def.cost), def.cost >= 4 ? between(rand, 1, 3) : def.cost >= 2.5 ? between(rand, 1, 4) : between(rand, 3, 9)));
      groups.push({ kind, count, lane: [-2.8, 0, 2.8][Math.floor(rand() * 3)], at: time, gap: def.speed > 2.5 ? 0.25 : 0.45 });
      budget -= count * def.cost;
      // Les groupes se chevauchent : plusieurs voies sont attaquées en même temps.
      time += 1.2 + rand() * 2.2 + count * 0.15;
    }
    if (boss && w === waveCount - 1) groups.push({ kind: boss, count: 1, lane: 0, at: time * 0.5, gap: 0, boss: true });
    waves.push({ groups, gates: makeGates(rand, n, w, expected) });
  }
  const region = REGIONS[regionOf(n)];
  return { n, waves, boss, retries, relief, region: region.name, text: LEVEL_TEXTS[n - 1] ?? '', newest };
}

// Rangées de portes qui précèdent une vague. Chaque rangée a deux portes : souvent une bonne
// et une moins bonne, mais pas toujours celle qu'on croit.
function makeGates(rand, n, w, expected) {
  const rows = [];
  const count = n === 1 && w === 0 ? 2 : 2 + (rand() < 0.4 ? 1 : 0);
  const unitFor = () => {
    const roll = rand();
    return roll < 0.42 ? 'chevalier' : roll < 0.84 ? 'archer' : 'mage';
  };
  for (let r = 0; r < count; r++) {
    const size = Math.max(3, Math.round(expected * (0.12 + 0.03 * rand())));
    const options = [
      () => ({ op: 'add', unit: unitFor(), value: size + between(rand, -2, 4) }),
      () => ({ op: 'add', unit: unitFor(), value: Math.round(size * 1.6), armored: true }),
      () => ({ op: 'mul', value: n >= 8 && rand() < 0.25 ? 3 : 2 }),
      () => ({ op: 'add', value: -Math.round(size * (0.8 + 0.4 * rand())) }),
      () => ({ op: 'div', value: 2 }),
      () => ({ op: 'gamble' }),
      () => ({ op: 'swap', from: 'chevalier', to: 'archer' }),
      () => ({ op: 'swap', from: 'archer', to: 'chevalier' }),
      () => ({ op: 'sacrifice' }),
      () => ({ op: 'pact' }),
    ];
    // Les portes piégées arrivent peu à peu au fil des niveaux.
    const allowed = [0, 0, 0, 1, 3];
    if (n >= 2) allowed.push(2, 3);
    if (n >= 3) allowed.push(4, 6, 7);
    if (n >= 4) allowed.push(5, 8);
    if (n >= 6) allowed.push(9, 1);
    const pickOne = () => options[allowed[Math.floor(rand() * allowed.length)]]();
    const left = pickOne();
    let right = pickOne();
    // Jamais deux portes identiques, et au début jamais deux portes qui ne font que nuire.
    const harmful = (g) => (g.op === 'add' && g.value < 0) || g.op === 'div';
    if (n <= 3 && harmful(left) && harmful(right)) right = options[0]();
    if (JSON.stringify(left) === JSON.stringify(right)) right = options[0]();
    rows.push({ gates: [left, right], offset: 8 * r });
  }
  return rows;
}
