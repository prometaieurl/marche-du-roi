// Tous les réglages du Dernier Rempart : c'est le fichier à modifier pour équilibrer le jeu.
// Unités : une « case » vaut à peu près un mètre. La route descend de l'horizon (z négatif,
// d'où viennent les ennemis) vers la muraille du château (z positif, en bas de l'écran).

// Champ de bataille. half : demi-largeur de la route. spawn : où apparaissent ennemis et portes.
// front : ligne de l'armée. wall : pied de la muraille.
export const FIELD = { half: 3.7, spawn: -32, front: 0, wall: 8.6 };

// Les tirs (soldats, tours) ne visent que les ennemis déjà visibles à l'écran, au moins à
// SIGHT_MARGIN cases sous le haut de la vue : on les voit toujours arriver.
// ENGAGE : de toute façon, personne ne tire plus loin que cette ligne (on voit les ennemis
// arriver de loin, la bataille commence à mi-chemin).
export const SIGHT_MARGIN = 3;
export const ENGAGE = -21;

// Armée. spacing : écart entre deux soldats. maxCols : soldats de front, au plus (la troupe
// couvre alors à peu près la moitié de la route : l'autre moitié reste ouverte).
// shown : soldats dessinés au plus. steer : sensibilité du doigt. speed : vitesse de
// déplacement en travers de la route.
export const ARMY = { spacing: 0.42, maxCols: 8, shown: 150, steer: 1.6, speed: 9 };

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
// muraille. cost : poids dans une vague, charge de sort et butin gagnés quand il tombe.
// pack / model / hide / gear / tint / opacity / scale : apparence. walk / attack / idle :
// animations. Particularités :
//   shield : part des flèches qu'il encaisse (bouclier, armure). dodge : chance d'esquiver une flèche.
//   ghost : traverse l'armée sans s'arrêter (les épées ne l'atteignent pas).
//   shoot : s'arrête à distance et tire sur l'armée (splash : soldats emportés par tir).
//   blast : explose au contact (dégâts contre l'armée, contre la muraille).
//   raise : relève un squelette tous les `every` secondes en restant à distance (holdAt).
//   rage : accélère quand il est blessé, jusqu'à `rage` fois sa vitesse.
const SKELETON = { pack: 'skeletons', attack: '1H_Melee_Attack_Chop', idle: 'Idle', death: 'Death_A', taunt: 'Taunt' };
const HUMAN = { pack: 'heroes', attack: '1H_Melee_Attack_Chop', idle: 'Idle', death: 'Death_A', taunt: 'Cheer' };
const KNIGHT_GEAR = ['1H_Sword_Offhand', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '2H_Sword'];
const BARBARIAN_GEAR = ['1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', 'Mug'];
const ROGUE_GEAR = ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Throwable'];
const MAGE_GEAR = ['Spellbook', 'Spellbook_open', '1H_Wand'];
export const ENEMIES = {
  squelette: { ...SKELETON, name: 'Squelette', model: 'Skeleton_Minion', gear: { r: 'Skeleton_Blade' }, scale: 0.52, hp: 3, speed: 2.2, dps: 1, wall: 2, cost: 1, walk: 'Walking_D_Skeletons', walkSpeed: 1.6, lore: 'Le gros des troupes de Morvaïn : des morts sans nom, sans peur et sans fatigue.' },
  eclaireur: { ...SKELETON, name: 'Éclaireur', model: 'Skeleton_Rogue', gear: { r: 'Skeleton_Blade' }, scale: 0.47, hp: 2, speed: 4.3, dps: 0.8, wall: 1.5, cost: 1, walk: 'Running_B', walkSpeed: 1.6, lore: 'Rapide et léger, il file vers la muraille par le côté que tu ne gardes pas.' },
  bandit: { ...HUMAN, name: 'Bandit', model: 'Rogue', hide: ROGUE_GEAR, tint: 0xb8a890, scale: 0.46, hp: 4, speed: 3.4, dps: 1.4, wall: 2, cost: 1.5, dodge: 0.3, walk: 'Running_A', walkSpeed: 1.2, lore: 'Un hors-la-loi qui a vendu son âme à Morvaïn. Il esquive une flèche sur trois.' },
  garde: { ...SKELETON, name: 'Garde', model: 'Skeleton_Minion', gear: { r: 'Skeleton_Blade', l: 'Skeleton_Shield_Small_A' }, tint: 0xa9c4f2, scale: 0.56, hp: 6, speed: 1.8, dps: 1.3, wall: 2, cost: 2, shield: 0.25, walk: 'Walking_D_Skeletons', walkSpeed: 1.4, lore: 'Son bouclier arrête les flèches qui le frappent de face. Les mages et les chevaliers en viennent à bout.' },
  brute: { ...SKELETON, name: 'Brute', model: 'Skeleton_Warrior', gear: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Large_A' }, scale: 0.68, hp: 16, speed: 1.45, dps: 3, wall: 5, cost: 4, walk: 'Walking_C', walkSpeed: 1.3, lore: 'Une montagne d’os : il faut beaucoup de coups pour l’abattre, et chacun des siens fauche un homme.' },
  arbaletrier: { ...SKELETON, name: 'Arbalétrier', model: 'Skeleton_Rogue', gear: { r: 'Skeleton_Crossbow' }, scale: 0.52, hp: 4, speed: 1.95, dps: 0.5, wall: 1.5, cost: 2.5, shoot: { range: 11, every: 1.6, damage: 1 }, walk: 'Walking_A', walkSpeed: 1.6, lore: 'Il s’arrête hors de portée des épées et tire sur tes soldats. Tes archers doivent le faire taire.' },
  sapeur: { ...SKELETON, name: 'Sapeur', model: 'Skeleton_Minion', gear: {}, tint: 0xffa45c, scale: 0.52, hp: 4, speed: 3.5, dps: 0, wall: 0, cost: 2.5, blast: { army: 6, wall: 22 }, walk: 'Running_A', walkSpeed: 1.2, lore: 'Chargé de poudre, il court vers la muraille et explose. Mieux vaut qu’il saute sur tes soldats que sur tes pierres.' },
  damne: { ...HUMAN, name: 'Chevalier déchu', model: 'Knight', hide: KNIGHT_GEAR, tint: 0x8d7aa6, scale: 0.5, hp: 12, speed: 1.6, dps: 2.2, wall: 3, cost: 3.5, shield: 0.5, walk: 'Running_A', walkSpeed: 0.7, lore: 'Un chevalier de Hautval tombé au combat, relevé par Morvaïn. Son armure arrête la moitié des flèches.' },
  spectre: { ...SKELETON, name: 'Spectre', model: 'Skeleton_Rogue', gear: {}, tint: 0x9fe8ff, opacity: 0.55, scale: 0.54, hp: 6, speed: 2.5, dps: 0, wall: 2, cost: 2.5, ghost: true, walk: 'Walking_D_Skeletons', walkSpeed: 2, lore: 'Les épées le traversent comme de la brume. Seuls les flèches et les sorts l’atteignent.' },
  necromancien: { ...SKELETON, name: 'Nécromancien', model: 'Skeleton_Mage', gear: { r: 'Skeleton_Staff' }, tint: 0x9dffb0, scale: 0.58, hp: 9, speed: 1.55, dps: 0.6, wall: 1, cost: 5, raise: { every: 4, holdAt: -21 }, walk: 'Walking_A', walkSpeed: 1.4, lore: 'Il reste en arrière et relève sans cesse de nouveaux squelettes. Abats-le en priorité.' },
  barbare: { ...HUMAN, name: 'Barbare damné', model: 'Barbarian', hide: BARBARIAN_GEAR, tint: 0xb0c09a, scale: 0.56, hp: 18, speed: 1.7, dps: 4, wall: 6, cost: 4.5, rage: 2.2, walk: 'Walking_C', walkSpeed: 1.2, attack: '2H_Melee_Attack_Chop', lore: 'Plus il saigne, plus il court. Abats-le avant qu’il n’atteigne tes rangs.' },
  mageNoir: { ...HUMAN, name: 'Mage noir', model: 'Mage', hide: MAGE_GEAR, tint: 0x8a70b0, scale: 0.5, hp: 7, speed: 1.6, dps: 0.6, wall: 1.5, cost: 4, shoot: { range: 13, every: 4, damage: 1, splash: 2 }, walk: 'Running_A', walkSpeed: 0.75, attack: 'Spellcast_Shoot', taunt: 'Spellcast_Raise', lore: 'Il lance des boules de feu noir qui emportent plusieurs soldats à la fois.' },
  assassin: { ...HUMAN, name: 'Assassin', model: 'Rogue_Hooded', hide: ROGUE_GEAR, tint: 0x55556a, scale: 0.48, hp: 5, speed: 3.2, dps: 0, wall: 4, cost: 3, ghost: true, walk: 'Running_A', walkSpeed: 1.3, lore: 'Il se faufile entre tes soldats sans combattre et file droit sur la muraille.' },
};

// Chefs. Ils sont dessinés en entier, plus détaillés que la troupe. Un petit chef accompagne
// presque chaque vague ; un grand chef arrive toutes les trois vagues et à la dernière.
// hp est multiplié par la résistance du niveau et par la croissance des chefs (bossGrowth).
// Particularités, en plus de celles des ennemis :
//   aura : les ennemis à moins de `radius` cases encaissent `arrows` des flèches, ou vont
//     `speed` fois plus vite.
//   heal : soigne les ennemis proches de `share` de leur vie tous les `every` secondes.
//   split : se brise en `count` squelettes à sa mort.
//   charge : fonce sur l'armée et emporte `kills` soldats au premier contact.
//   blink : bondit de `jump` cases vers la muraille tous les `every` secondes.
//   snipe : tire de loin sur les archers et les mages (`kills` par tir).
//   cleave : un coup qui fauche des soldats tous les `every` secondes.
//   chains : enchaîne l'armée (ni déplacement, ni combat) `time` secondes tous les `every`.
//   fog : son brouillard cache le chiffre des portes.
//   phases : à mi-vie, relève `raise` squelettes et devient plus rapide.
export const MINIBOSSES = {
  capitaine: { ...SKELETON, name: 'Capitaine d’os', model: 'Skeleton_Warrior', gear: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Large_A' }, tint: 0xe6cf86, scale: 0.92, hp: 70, speed: 1.4, dps: 2, wall: 8, cost: 14, aura: { radius: 3, arrows: 0.5 }, walk: 'Walking_C', walkSpeed: 1.1, lore: 'Ses squelettes lèvent le bouclier autour de lui : les flèches perdent la moitié de leur force.' },
  chaman: { ...SKELETON, name: 'Chaman d’os', model: 'Skeleton_Mage', gear: { r: 'Skeleton_Staff' }, tint: 0x8fe08a, scale: 0.86, hp: 55, speed: 1.4, dps: 1, wall: 4, cost: 14, heal: { radius: 4, share: 0.2, every: 3 }, hold: -15, walk: 'Walking_A', walkSpeed: 1.2, lore: 'Il reste en retrait et referme les blessures de ses troupes.' },
  etendard: { ...SKELETON, name: 'Porte-étendard', model: 'Skeleton_Minion', gear: { r: 'Skeleton_Staff' }, tint: 0xffd36a, scale: 0.86, hp: 60, speed: 1.6, dps: 1.5, wall: 5, cost: 14, aura: { radius: 3.2, speed: 1.45 }, walk: 'Walking_D_Skeletons', walkSpeed: 1.2, lore: 'Sa bannière pousse les morts en avant : tout ce qui l’entoure presse le pas.' },
  geant: { ...SKELETON, name: 'Géant d’os', model: 'Skeleton_Warrior', gear: { r: 'Skeleton_Axe' }, tint: 0xf3ecd9, scale: 1.08, hp: 110, speed: 1.1, dps: 3, wall: 10, cost: 16, split: { count: 5 }, walk: 'Walking_C', walkSpeed: 0.9, lore: 'Abattu, il se brise en une poignée de squelettes qui reprennent la marche.' },
  champion: { ...HUMAN, name: 'Champion damné', model: 'Barbarian', hide: BARBARIAN_GEAR, tint: 0xd08070, scale: 0.82, hp: 95, speed: 1.6, dps: 3.5, wall: 9, cost: 16, charge: { kills: 7 }, rage: 1.8, walk: 'Walking_C', walkSpeed: 1.1, attack: '2H_Melee_Attack_Chop', lore: 'Il fonce sur tes lignes et emporte plusieurs soldats au premier choc.' },
  tireur: { ...HUMAN, name: 'Tireur d’élite', model: 'Rogue', hide: ['Knife_Offhand', '1H_Crossbow', 'Knife', 'Throwable'], tint: 0x7a7a8e, scale: 0.78, hp: 55, speed: 1.6, dps: 1, wall: 3, cost: 14, snipe: { every: 2.2, kills: 2 }, hold: -17, walk: 'Running_A', walkSpeed: 0.8, attack: '2H_Ranged_Shoot', lore: 'Caché loin derrière, il abat tes archers et tes mages un par un.' },
  sorciere: { ...HUMAN, name: 'Sorcière spectrale', model: 'Mage', hide: MAGE_GEAR, tint: 0x9fe8ff, opacity: 0.6, scale: 0.78, hp: 60, speed: 1.4, dps: 0, wall: 9, cost: 15, ghost: true, blink: { every: 4, jump: 5 }, walk: 'Running_A', walkSpeed: 0.7, attack: 'Spellcast_Shoot', taunt: 'Spellcast_Raise', lore: 'Elle traverse tes rangs comme un fantôme et bondit vers la muraille.' },
  artificier: { ...SKELETON, name: 'Maître artificier', model: 'Skeleton_Minion', gear: {}, tint: 0xff6a3a, scale: 0.86, hp: 65, speed: 1.3, dps: 0, wall: 0, cost: 15, blast: { army: 16, wall: 60 }, walk: 'Walking_D_Skeletons', walkSpeed: 1.1, lore: 'Une montagne de poudre sur deux jambes. Ne le laisse surtout pas toucher la muraille.' },
};

export const BOSSES = {
  bourreau: { ...SKELETON, name: 'Le Bourreau', model: 'Skeleton_Warrior', gear: { r: 'Skeleton_Axe', l: 'Skeleton_Shield_Large_B' }, tint: 0xff9180, scale: 1.35, hp: 260, speed: 1, dps: 4, wall: 18, cost: 40, cleave: { every: 5, kills: 6 }, walk: 'Walking_C', walkSpeed: 0.9, lore: 'Le bras armé de Morvaïn. Chaque coup de sa hache ouvre une brèche dans les rangs.' },
  geolier: { ...HUMAN, name: 'Le Geôlier', model: 'Knight', hide: KNIGHT_GEAR, tint: 0x6e6680, scale: 1.25, hp: 280, speed: 1, dps: 3, wall: 16, cost: 40, shield: 0.6, chains: { every: 9, time: 2.2 }, walk: 'Running_A', walkSpeed: 0.55, lore: 'Ses chaînes immobilisent ton armée : plus de déplacement, plus de combat, le temps qu’elles tiennent.' },
  dame: { ...SKELETON, name: 'La Dame des Marais', model: 'Skeleton_Mage', gear: { r: 'Skeleton_Staff' }, tint: 0x9fd8b0, scale: 1.3, hp: 300, speed: 0.8, dps: 2.5, wall: 14, cost: 50, fog: true, raise: { every: 2.6, holdAt: -16 }, walk: 'Walking_A', walkSpeed: 0.9, lore: 'Elle noie le champ de bataille dans la brume : on ne lit plus les portes.' },
  faucheur: { ...HUMAN, name: 'Le Faucheur', model: 'Rogue_Hooded', hide: ROGUE_GEAR, tint: 0x3d3d4d, scale: 1.2, hp: 200, speed: 1.6, dps: 0, wall: 18, cost: 45, ghost: true, walk: 'Running_A', walkSpeed: 0.8, lore: 'Il passe à travers ton armée et fauche la muraille. Seuls flèches, tours et sorts l’arrêtent.' },
  morvain: { ...HUMAN, name: 'Morvaïn, le roi liche', model: 'Mage', hide: MAGE_GEAR, tint: 0xb07ae0, scale: 1.35, hp: 420, speed: 0.8, dps: 3.5, wall: 20, cost: 80, shoot: { range: 15, every: 3, damage: 2, splash: 5 }, phases: { raise: 8, speed: 1.6 }, walk: 'Running_A', walkSpeed: 0.5, attack: 'Spellcast_Shoot', taunt: 'Spellcast_Raise', lore: 'Le roi liche en personne. À mi-vie, il relève ses morts et presse l’attaque.' },
};

// Croissance des chefs avec le niveau : petits chefs, grands chefs.
export const bossGrowth = (n, big) => (big ? 0.55 + 0.05 * n : 0.6 + 0.03 * n);

// Muraille. hp : points de vie (+perLevel par niveau de la campagne : plus loin, les remparts
// sont plus épais). archers : dégâts par seconde des archers des remparts, qui
// tirent sur les ennemis qui frappent la muraille.
export const WALL = { hp: 200, perLevel: 0.1, archers: 4 };

// Garnison : quand l'armée est presque anéantie, le château envoie des chevaliers pour tenir la
// route (toutes les `every` secondes, de quoi remonter à base + perLevel × niveau soldats).
export const GARRISON = { every: 12, base: 4, perLevel: 1 };

// Portes : elles descendent la route vers l'armée ; celle sous le capitaine s'applique.
// speed : vitesse de descente. Une flèche qui touche une porte « + » ou « − » fait monter son
// chiffre de `arrowGain` (une porte blindée de `armoredGain` seulement).
export const GATES = { speed: 3.6, arrowGain: 0.3, armoredGain: 0.1 };

// Sorts : on en emporte trois au combat (choisis avant la bataille, parmi ceux débloqués).
// Chacun a sa jauge, remplie par les ennemis abattus (leur coût). cost : points à accumuler,
// plus growth à chaque usage. damage est multiplié par la résistance des ennemis du niveau.
// level : niveau de la campagne à partir duquel le sort est débloqué.
export const SPELLS = {
  pluie: { name: 'Pluie de flèches', short: 'Flèches', level: 1, cost: 45, growth: 15, damage: 3, hits: 3, text: 'Blesse tous les ennemis.' },
  foudre: { name: 'Chaîne de foudre', short: 'Foudre', level: 1, cost: 75, growth: 25, damage: 16, jumps: 6, fade: 0.85, stun: 2.5, text: 'Foudroie et paralyse les plus costauds.' },
  flammes: { name: 'Mur de flammes', short: 'Flammes', level: 1, cost: 100, growth: 35, damage: 7, time: 7, slow: 0.45, at: -11, text: 'Une ligne de feu en travers de la route.' },
  gel: { name: 'Grand gel', short: 'Gel', level: 3, cost: 90, growth: 30, time: 3.5, text: 'Gèle tous les ennemis sur place.' },
  renforts: { name: 'Renforts', short: 'Renforts', level: 5, cost: 80, growth: 30, knights: 8, perLevel: 3, text: 'Des chevaliers sortent du château.' },
  reparation: { name: 'Maçons du roi', short: 'Réparer', level: 7, cost: 90, growth: 35, share: 0.3, text: 'Répare 30 % de la muraille.' },
  meteore: { name: 'Météore', short: 'Météore', level: 9, cost: 120, growth: 40, damage: 40, splash: 3, text: 'Écrase le plus gros groupe d’ennemis.' },
  benediction: { name: 'Bénédiction', short: 'Bénir', level: 11, cost: 100, growth: 35, time: 8, armor: 0.35, text: 'L’armée ne subit qu’un tiers des coups pendant 8 s.' },
};
export const SPELL_SLOTS = 3;

// Tours, construites pendant la bataille sur les bastions au bord de la route, avec le butin
// (l'or gagné en abattant des ennemis). levels : coût et caractéristiques de chaque niveau.
// range : portée. fire : secondes entre deux tirs. damage : multiplié par la résistance des
// ennemis du niveau. splash : rayon d'explosion. slow : ralentissement (givre). pierce : le
// carreau traverse tout ce qu'il rencontre. minRange : distance en dessous de laquelle elle ne
// peut pas tirer (trébuchet).
export const TOWERS = {
  archers: { name: 'Archers', text: 'Tir rapide', model: 'building_tower_A_blue', upgraded: 'building_tower_B_blue', levels: [{ cost: 50, damage: 1.2, fire: 0.7, range: 13 }, { cost: 65, damage: 2, fire: 0.6, range: 14 }, { cost: 110, damage: 3, fire: 0.5, range: 15 }] },
  givre: { name: 'Givre', text: 'Ralentit autour d’elle', model: 'building_tower_base_blue', crystal: 1.85, tint: 0xb4d8ff, levels: [{ cost: 60, damage: 0.3, fire: 1.4, range: 5, slow: 0.55 }, { cost: 70, damage: 0.5, fire: 1.3, range: 5.8, slow: 0.45 }, { cost: 120, damage: 0.8, fire: 1.2, range: 6.5, slow: 0.35 }] },
  trebuchet: { name: 'Trébuchet', text: 'Pierres de très loin', model: 'building_tower_catapult_blue', levels: [{ cost: 90, damage: 6, fire: 3.2, range: 26, minRange: 7, splash: 1.7 }, { cost: 95, damage: 10, fire: 3, range: 28, minRange: 7, splash: 1.9 }, { cost: 160, damage: 16, fire: 2.6, range: 30, minRange: 7, splash: 2.2 }] },
  baliste: { name: 'Baliste', text: 'Transperce, vise les chefs', model: 'building_tower_base_blue', crossbow: true, levels: [{ cost: 80, damage: 9, fire: 2.2, range: 20, pierce: true }, { cost: 85, damage: 15, fire: 2, range: 22, pierce: true }, { cost: 150, damage: 24, fire: 1.8, range: 24, pierce: true }] },
};
export const TOWER_SELL = 0.6; // part du butin dépensé rendue quand on démolit une tour
// Bastions où l'on peut bâtir : de chaque côté de la route, à trois hauteurs.
export const SLOTS = [-1.5, -8, -14.5].flatMap((z) => [[-1, z], [1, z]]);
// Butin de bataille : de quoi bâtir au départ, puis le butin gagné par ennemi abattu (× son
// coût). Plus loin dans la campagne les ennemis sont bien plus nombreux : chacun rapporte
// moins (divisé par 1 + fade × (niveau − 1)), pour qu'on ne couvre pas la route de tours.
export const LOOT = { start: 55, perCost: 1.2, fade: 0.2 };
export const lootPerCost = (n) => LOOT.perCost / (1 + LOOT.fade * (n - 1));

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
  muraille: { name: 'Muraille', text: (l) => `Muraille +${15 * l} % de PV, archers des remparts ×${(1 + 0.35 * l).toLocaleString('fr-FR')}`, cost: 50, growth: 1.55, max: 12 },
  grimoire: { name: 'Grimoire', text: (l) => `Sorts ${Math.round(100 * (1 + 0.12 * l))} % de puissance, recharge −${Math.min(50, 6 * l)} %`, cost: 70, growth: 1.65, max: 10 },
};
export const buildingCost = (id, level) => Math.round(BUILDINGS[id].cost * BUILDINGS[id].growth ** level);

// Récompense d'une victoire : base + perLevel × niveau, plus un quart par étoile au-delà de
// la première. La première victoire à un niveau rapporte le double.
export const REWARD = { base: 40, perLevel: 14 };

// Difficulté générale : multiplie la taille des vagues et la résistance des ennemis.
// Réglée avec les joueurs simulés (src/simulate.js) : un joueur moyen gagne environ trois
// niveaux sur quatre du premier coup, un débutant environ deux sur trois (avec les tours).
export const DIFFICULTY = { waves: 2.85, hp: 1.65 };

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
  [1, 'squelette'], [2, 'eclaireur'], [2, 'bandit'], [3, 'garde'], [4, 'brute'], [5, 'arbaletrier'], [6, 'sapeur'], [6, 'damne'],
  [7, 'spectre'], [8, 'necromancien'], [8, 'barbare'], [9, 'mageNoir'], [10, 'assassin'],
];
const MINI_UNLOCKS = [[1, 'capitaine'], [2, 'chaman'], [3, 'etendard'], [4, 'geant'], [5, 'champion'], [6, 'tireur'], [7, 'sorciere'], [8, 'artificier']];
const BOSS_UNLOCKS = [[1, 'bourreau'], [3, 'geolier'], [6, 'dame'], [9, 'faucheur'], [12, 'morvain']];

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
const pressure = (n) => (n <= 2 ? 1 : Math.min(1.5, 1 + 0.08 * (n - 2)) - (n > 8 ? 0.012 * (n - 8) : 0));

// Résistance des ennemis au niveau n.
export const hpScale = (n) => (1 + 0.15 * (n - 1) + 0.004 * (n - 1) ** 2) * DIFFICULTY.hp;

// Fabrique le niveau n. Chaque vague est une suite d'évènements datés (en secondes) :
// groupes d'ennemis qui arrivent chacun par une voie, rangées de portes qui descendent en même
// temps, un petit chef presque à chaque vague et un grand chef toutes les trois vagues.
// retries : défaites déjà subies ici (chacune affaiblit l'ennemi de 10 %, jusqu'à −30 %).
export function makeLevel(n, retries = 0) {
  const rand = seeded(n * 7919 + 101);
  const relief = Math.max(0.7, 1 - 0.1 * retries);
  const kinds = UNLOCKS.filter(([from]) => from <= n).map(([, kind]) => kind);
  const newest = UNLOCKS.filter(([from]) => from === n).map(([, kind]) => kind);
  const minis = MINI_UNLOCKS.filter(([from]) => from <= n).map(([, kind]) => kind);
  const bigs = BOSS_UNLOCKS.filter(([from]) => from <= n).map(([, kind]) => kind);
  const waveCount = 3 + Math.floor(n / 4);
  // Taille d'armée qu'on s'attend à avoir à ce niveau, pour régler les portes.
  const expected = 14 + 8 * n + 0.6 * n * n;
  const bosses = []; // grands chefs du niveau
  const chiefs = []; // petits chefs du niveau

  const waves = [];
  for (let w = 0; w < waveCount; w++) {
    // La première vague est plus légère : l'armée n'a pas encore franchi de portes.
    let budget = (14 + 5 * n) * (w === 0 ? 0.7 : 1 + 0.22 * w) * pressure(n) * DIFFICULTY.waves * relief;
    const events = [];
    let time = 2;
    while (budget > 0.5) {
      // Le dernier ennemi découvert est très présent à son niveau de découverte.
      const kind = newest.length && rand() < 0.3 ? newest[Math.floor(rand() * newest.length)] : kinds[Math.floor(rand() * kinds.length)];
      const def = ENEMIES[kind];
      const count = Math.max(1, Math.min(Math.round(budget / def.cost), def.cost >= 4 ? between(rand, 1, 3) : def.cost >= 2.5 ? between(rand, 1, 4) : between(rand, 3, 9)));
      events.push({ type: 'group', kind, count, lane: [-2.4, 0, 2.4][Math.floor(rand() * 3)], at: time, gap: def.speed > 2.5 ? 0.25 : 0.45 });
      budget -= count * def.cost;
      // Les groupes se chevauchent : plusieurs voies sont attaquées en même temps.
      time += 1.2 + rand() * 2.2 + count * 0.15;
    }
    // Une vague dure moins d'une minute : plus il y a d'ennemis, plus ils arrivent serrés.
    const length = Math.min(time, 26 + 2 * w + 1.5 * n);
    for (const event of events) event.at *= length / time;
    // Grand chef toutes les trois vagues et à la dernière ; sinon un petit chef (sauf à la
    // toute première vague du premier niveau).
    const big = (w + 1) % 3 === 0 || w === waveCount - 1;
    if (big) {
      const kind = n === LEVEL_COUNT && w === waveCount - 1 ? 'morvain' : bigs[(n + w) % bigs.length];
      events.push({ type: 'boss', kind, big: true, lane: 0, at: length * 0.45 });
      bosses.push(kind);
    } else if (!(n === 1 && w === 0)) {
      const kind = minis[(n * 3 + w) % minis.length];
      events.push({ type: 'boss', kind, big: false, lane: [-1.8, 0, 1.8][Math.floor(rand() * 3)], at: length * 0.4 });
      chiefs.push(kind);
    }
    // Rangées de portes pendant la vague : il faut choisir sous la pression de l'ennemi.
    const rows = makeGates(rand, n, w, expected);
    rows.forEach((row, i) => events.push({ type: 'gates', gates: row, at: 1 + i * Math.max(6, (length - 2) / rows.length) }));
    events.sort((a, b) => a.at - b.at);
    waves.push({ events });
  }
  const region = REGIONS[regionOf(n)];
  return { n, waves, retries, relief, region: region.name, text: LEVEL_TEXTS[n - 1] ?? '', newest, bosses: [...new Set(bosses)], chiefs: [...new Set(chiefs)] };
}

// Rangées de portes d'une vague. Chaque rangée a deux portes : souvent une bonne et une moins
// bonne, mais pas toujours celle qu'on croit.
function makeGates(rand, n, w, expected) {
  const rows = [];
  const count = 2 + (w >= 1 && rand() < 0.5 ? 1 : 0);
  // Un multiplicateur ne rapporte pas plus de `cap` soldats : une armée déjà énorme ne double plus.
  const cap = Math.round(expected * 0.7);
  const unitFor = () => {
    const roll = rand();
    return roll < 0.42 ? 'chevalier' : roll < 0.84 ? 'archer' : 'mage';
  };
  for (let r = 0; r < count; r++) {
    const size = Math.max(3, Math.round(expected * (0.1 + 0.03 * rand())));
    const options = [
      () => ({ op: 'add', unit: unitFor(), value: size + between(rand, -2, 4) }),
      () => ({ op: 'add', unit: unitFor(), value: Math.round(size * 1.6), armored: true }),
      () => ({ op: 'mul', value: n >= 8 && rand() < 0.25 ? 3 : 2, cap }),
      () => ({ op: 'add', value: -Math.round(size * (0.8 + 0.4 * rand())) }),
      () => ({ op: 'div', value: 2 }),
      () => ({ op: 'gamble', cap }),
      () => ({ op: 'swap', from: 'chevalier', to: 'archer' }),
      () => ({ op: 'swap', from: 'archer', to: 'chevalier' }),
      () => ({ op: 'sacrifice' }),
      () => ({ op: 'pact' }),
      () => ({ op: 'loot', value: Math.round(20 + 3 * n) }),
    ];
    // Les portes piégées arrivent peu à peu au fil des niveaux.
    const allowed = [0, 0, 0, 1, 3, 10];
    if (n >= 2) allowed.push(2, 3);
    if (n >= 3) allowed.push(4, 6, 7);
    if (n >= 4) allowed.push(5, 8);
    if (n >= 6) allowed.push(9, 1);
    const pickOne = () => options[allowed[Math.floor(rand() * allowed.length)]]();
    // La première rangée du niveau offre toujours des renforts d'un côté.
    const left = w === 0 && r === 0 ? options[0]() : pickOne();
    let right = pickOne();
    // Jamais deux portes identiques, et au début jamais deux portes qui ne font que nuire.
    const harmful = (g) => (g.op === 'add' && g.value < 0) || g.op === 'div';
    if ((n <= 3 || w === 0) && harmful(left) && harmful(right)) right = options[0]();
    if (JSON.stringify(left) === JSON.stringify(right)) right = options[0]();
    rows.push([left, right]);
  }
  return rows;
}
