// Tous les réglages de La Marche du Roi : c'est le fichier à modifier pour équilibrer le jeu.
// Unités : une « case » vaut à peu près un mètre ; la route avance vers les z négatifs.

// Route : demi-largeur (du milieu au mur) et taille des murets qui la bordent.
export const ROAD = { half: 3.6, wallScale: 0.72 };

// Armée. speed : vitesse de marche. spacing : écart entre deux soldats dans la troupe.
// width : demi-largeur maximale de la troupe ; au-delà, elle s'allonge en colonne, ce qui lui
// permet de tenir sur une moitié de route et d'éviter les pièges de l'autre côté.
// shown : nombre de soldats dessinés au plus (au-delà, c'est le nombre affiché qui compte).
// steer : sensibilité du doigt (largeur de route parcourue pour une largeur d'écran glissée).
export const ARMY = { speed: 5.5, spacing: 0.4, width: 1.55, shown: 140, steer: 1.6 };

// Flèches tirées par l'armée vers l'avant : rate par seconde au départ, plus perSoldier par
// soldat, sans dépasser maxRate. Une flèche qui touche une porte « + » ou « − » fait monter
// son chiffre ; une flèche qui touche un squelette lui retire `damage` point de vie (il en faut
// donc trois pour un simple squelette : la mêlée reste le cœur de la bataille).
export const ARROWS = { rate: 2.2, perSoldier: 0.04, maxRate: 9, speed: 26, range: 30, damage: 0.34 };

// Mêlée : soldats et squelettes tombent un pour un (un soldat contre un point de vie ennemi).
// Plus la mêlée est grande, plus elle va vite : rate + perUnit × taille du plus petit camp.
export const BATTLE = { rate: 6, perUnit: 0.3 };

// Personnages. model : fichier 3D. hide : pièces du fichier qu'on n'affiche pas. gear : objets
// tenus en main droite (r) et gauche (l). tint : teinte. scale : taille. hp : points de vie
// (un soldat tombe pour chaque point de vie retiré au contact).
export const UNITS = {
  capitaine: { pack: 'heroes', model: 'Knight', hide: ['1H_Sword_Offhand', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '2H_Sword'], scale: 0.56 },
  soldat: { pack: 'heroes', model: 'Knight', hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield', '2H_Sword', 'Knight_Cape'], tint: 0xc9d6ec, scale: 0.42 },
  archer: { pack: 'heroes', model: 'Rogue_Hooded', hide: ['Knife_Offhand', '1H_Crossbow', 'Knife', 'Throwable'], scale: 0.42 },
  squelette: { pack: 'skeletons', model: 'Skeleton_Minion', gear: { r: 'Skeleton_Blade' }, scale: 0.5, hp: 1 },
  brute: { pack: 'skeletons', model: 'Skeleton_Warrior', gear: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Large_A' }, scale: 0.62, hp: 4 },
  seigneur: { pack: 'skeletons', model: 'Skeleton_Warrior', gear: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Large_B' }, tint: 0xff9180, scale: 1.35 },
  liche: { pack: 'skeletons', model: 'Skeleton_Mage', gear: { r: 'Skeleton_Staff' }, tint: 0xc9a2ff, scale: 1.35 },
};

// Améliorations achetées entre deux batailles, avec l'or gagné. cost : prix du premier
// niveau, multiplié par growth à chaque niveau. step : ce que rapporte chaque niveau.
export const UPGRADES = {
  recrues: { name: 'Recrues', text: (v) => `${v} soldats au départ`, base: 3, step: 2, cost: 30, growth: 1.5, max: 20 },
  archers: { name: 'Archers', text: (v) => `tir ×${v.toLocaleString('fr-FR')}`, base: 1, step: 0.2, cost: 40, growth: 1.55, max: 12 },
  fleches: { name: 'Flèches bénies', text: (v) => `+${v} par flèche sur une porte`, base: 1, step: 1, cost: 60, growth: 1.7, max: 8 },
  tresor: { name: 'Trésor', text: (v) => `or ×${v.toLocaleString('fr-FR')}`, base: 1, step: 0.25, cost: 50, growth: 1.6, max: 10 },
};
export const upgradeValue = (id, level) => +(UPGRADES[id].base + UPGRADES[id].step * level).toFixed(2);
export const upgradeCost = (id, level) => Math.round(UPGRADES[id].cost * UPGRADES[id].growth ** level);

// Difficulté : multiplie la taille des troupes de squelettes (squads) et celle de la horde
// finale et de son chef (horde), par rapport à ce que prévoit le générateur de niveaux.
// Le premier niveau est épargné ; la difficulté complète est atteinte au niveau 7.
// Réglée avec les joueurs simulés : un joueur moyen gagne environ trois fois sur quatre.
export const DIFFICULTY = { squads: 1.9, horde: 2.8 };

// Récompense d'une victoire : base + perLevel × niveau + perSurvivor × survivants.
export const REWARD = { base: 25, perLevel: 8, perSurvivor: 1 };

// L'histoire : le roi liche Morvaïn a réveillé les morts du royaume. Chaque niveau est une
// étape de la marche du roi vers sa citadelle.
export const STORY = 'Le roi liche Morvaïn a réveillé les morts du royaume. Le jeune roi marche à leur rencontre : chaque village traversé grossit son armée.';
export const REGIONS = [
  ['Le Pont de Brumeval', 'Les morts ont franchi la rivière. Rassemble les hommes en chemin et reprends le pont.'],
  ['La Route des Saules', 'Les villages du bord de route ouvrent leurs portes : chaque bannière franchie, ce sont des bras en plus.'],
  ['Le Col du Corbeau', 'Le col est étroit et les pièges nombreux. Garde ta troupe groupée.'],
  ['Les Marais de Cendre', 'Ici reposaient les soldats d’une guerre oubliée. Ils se sont relevés, et ils ont choisi leur camp.'],
  ['La Forêt Murmurante', 'Le Gardien de la forêt a prêté serment à Morvaïn. Il faudra le faire taire.'],
  ['Les Mines d’Argent', 'Les mineurs se sont barricadés. Libère-les : ils sauront se battre.'],
  ['La Vallée des Rois', 'Les tombeaux des anciens rois sont ouverts. Leurs gardes ne reconnaissent plus personne.'],
  ['Le Gué de Pierre-Grise', 'La rivière charrie des os. La horde est plus nombreuse que jamais.'],
  ['Les Remparts de Hautval', 'La dernière ville libre tient encore. Brise l’encerclement.'],
  ['La Citadelle de Morvaïn', 'Au bout de la route, le roi liche t’attend. Que la marche s’achève ici.'],
];
// Après la citadelle, la marche recommence dans des terres plus hostiles.
export function region(level) {
  const [name, text] = REGIONS[(level - 1) % REGIONS.length];
  const round = Math.floor((level - 1) / REGIONS.length);
  return { name: round > 0 ? `${name} ${['', 'II', 'III', 'IV', 'V'][Math.min(round, 4)]}` : name, text };
}
const BOSSES = ['Le Sergent des Os', 'Le Passeur', 'Le Gardien du Col', 'La Dame des Marais', 'Le Gardien de la Forêt', 'Le Contremaître', 'Le Roi Oublié', 'Le Faucheur', 'Le Geôlier de Hautval', 'Morvaïn, le roi liche'];

// Générateur de nombres pseudo-aléatoires reproductible : un niveau est toujours le même.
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

// Effet d'une porte sur une armée de `count` soldats.
export function applyGate(gate, count) {
  if (gate.op === 'mul') return count * gate.value;
  return Math.max(0, count + gate.value);
}

// Améliorations qu'un joueur a pu acheter, en moyenne, en arrivant au niveau n. Le générateur
// s'en sert pour tailler les ennemis (et l'outil de réglage pour ses joueurs simulés).
export const typicalUpgrades = (n) => ({ recrues: Math.floor((n - 1) / 2), archers: Math.floor((n - 1) / 3), fleches: Math.floor((n - 1) / 4), tresor: Math.floor((n - 1) / 4) });

// Fabrique le niveau `n` : une suite d'épreuves le long de la route, puis la horde finale et
// son chef. Chaque élément a une position z (la route va de 0 vers -length).
//
// Pour régler la difficulté, le générateur suit l'armée d'un joueur ordinaire (army) : il
// choisit la bonne porte trois fois sur quatre, tire sur les portes avec les améliorations
// habituelles à ce niveau, et traverse les troupes. Les ennemis sont taillés d'après elle :
// la horde finale en coûte une part qui grandit avec le niveau.
// retries : défaites déjà subies à ce niveau. Chacune affaiblit l'ennemi (la bataille perdue lui a
// coûté des troupes) : on ne reste jamais bloqué sur un niveau.
export function makeLevel(n, retries = 0) {
  const relief = Math.max(0.6, 0.88 ** retries);
  const ramp = Math.min(1, (n - 1) / 6);
  const hard = (factor) => 1 + (factor - 1) * ramp;
  const rand = seeded(n * 7919 + 13);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const between = (low, high) => low + Math.floor(rand() * (high - low + 1));
  const length = Math.min(330, 175 + n * 11);
  const items = [];
  const usual = typicalUpgrades(n);
  let army = upgradeValue('recrues', usual.recrues) + 1;
  // Ce que les flèches ajoutent, à peu près, à une porte « + » le temps qu'on s'en approche :
  // la moitié des flèches de quelques secondes de tir, chacune valant la force des flèches.
  const arrowGain = (count) =>
    Math.min(ARROWS.maxRate, ARROWS.rate + ARROWS.perSoldier * count) * upgradeValue('archers', usual.archers) * (ARROWS.range / ARMY.speed) * 0.22 * upgradeValue('fleches', usual.fleches);
  let z = -22;
  let multipliers = 0;
  let index = 0;
  // Au-delà de cette taille, plus de porte « × » : l'armée grossit encore, mais moins vite.
  const cap = 60 + n * 30;

  // La route alterne deux rangées de portes et une épreuve : une troupe de squelettes, et une
  // fois sur deux (à partir du niveau 2) un piège à la place.
  while (z > -(length - 44)) {
    const trial = Math.floor(index / 3);
    const kind = index % 3 !== 2 ? 'gates' : n >= 2 && trial % 2 === 1 && rand() < 0.7 ? 'trap' : 'squad';
    if (kind === 'gates') {
      // Une bonne porte et une moins bonne, placées au hasard à gauche ou à droite.
      const add = between(5, 9) + Math.round(n * 1.5 + army * 0.15);
      const canMultiply = multipliers < 1 + Math.floor(n / 5) && army < cap && index > 0;
      const good = canMultiply && rand() < 0.35 ? { op: 'mul', value: 2 } : { op: 'add', value: add };
      if (good.op === 'mul') multipliers += 1;
      const badRoll = rand();
      const bad =
        badRoll < 0.5
          ? { op: 'add', value: -Math.max(3, Math.round(army * (0.25 + 0.01 * n))) }
          : badRoll < 0.8
            ? { op: 'add', value: Math.max(1, Math.round(add * 0.3)) }
            : { op: 'add', value: -between(3, 6) - n };
      const [left, right] = rand() < 0.5 ? [good, bad] : [bad, good];
      items.push({ kind: 'gates', z, gates: [left, right] });
      const gained = (gate) => applyGate(gate, army) + (gate.op === 'add' ? arrowGain(army) : 0);
      const results = [gained(left), gained(right)];
      army = Math.max(1, 0.75 * Math.max(...results) + 0.25 * Math.min(...results));
    } else if (kind === 'squad') {
      // Troupe de squelettes : sur toute la largeur (il faut la traverser) ou sur un côté.
      const wide = n < 3 || rand() < 0.7;
      const brutes = n >= 2 ? Math.min(0.3, 0.035 * n) : 0;
      const cost = Math.max(4, Math.round(army * (0.18 + 0.012 * Math.min(n, 15)) * relief * hard(DIFFICULTY.squads)));
      const count = Math.max(4, Math.round(cost / (1 + (UNITS.brute.hp - 1) * brutes)));
      const brute = Math.round(count * brutes);
      items.push({ kind: 'squad', z, wide, side: pick([-1, 1]), count, brute });
      if (wide) army = Math.max(1, army - cost);
    } else {
      // Piège sur un côté de la route : des piques, ou des tonneaux qui dévalent.
      items.push({ kind: 'trap', z, trap: rand() < 0.5 ? 'piques' : 'tonneaux', side: pick([-1, 1]) });
    }
    index += 1;
    z -= 16 + rand() * 6;
  }

  // Horde finale et son chef : ils coûtent une part de l'armée du joueur ordinaire, de plus en
  // plus grande avec le niveau (jusqu'à toute son armée : il faut alors jouer mieux que lui).
  const budget = army * Math.min(0.88, 0.5 + 0.03 * n) * relief * hard(DIFFICULTY.horde);
  const bossHp = Math.max(6, Math.round(budget * 0.15));
  const brutes = Math.min(0.25, 0.025 * n);
  const hordeCost = Math.max(4, budget - bossHp);
  const hordeCount = Math.max(4, Math.round(hordeCost / (1 + (UNITS.brute.hp - 1) * brutes)));
  const end = -length;
  items.push({ kind: 'horde', z: end + 26, count: hordeCount, brute: Math.round(hordeCount * brutes) });
  items.push({ kind: 'boss', z: end + 9, hp: bossHp, unit: n % 5 === 0 ? 'liche' : 'seigneur', name: BOSSES[(n - 1) % BOSSES.length] });
  return { n, length, items, army: Math.round(army), retries, ...region(n) };
}
