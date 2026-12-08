# Le Dernier Rempart

Un jeu médiéval pour téléphone, à jouer dans le navigateur. Morvaïn, le roi liche, marche sur
Hautval, le dernier château libre du royaume. Une seule chaussée de pierre, suspendue au-dessus
du vide, relie sa forteresse à la grande muraille : l'armée du roi la tient face aux morts qui
descendent, vague après vague. Sous la chaussée, une mer de nuages à Brumeval, un marais noyé
aux Marais de Cendre, une rivière de lave au Col du Corbeau.

## Jouer

Le jeu est en ligne : **https://prometaieurl.github.io/marche-du-roi/**

- Glisser le doigt à gauche ou à droite déplace l'armée en travers de la route. Elle ne couvre
  qu'une partie de la largeur : les ennemis qui passent à côté vont frapper la muraille, dont
  la barre de vie est en haut de l'écran. Si elle tombe, la bataille est perdue.
- Trois sortes de soldats : les **chevaliers** tiennent la ligne au corps à corps, les
  **archers** tirent sur tout ce qui déborde (et, sans ennemi en vue, font monter le chiffre
  des portes), les **mages** lancent des boules de feu sur les groupes. Personne ne tire sur
  un ennemi qui n'est pas encore visible à l'écran : on les voit toujours arriver.
- Pendant les vagues, des rangées de portes descendent la route au milieu des ennemis ; celle
  sous l'armée s'applique : renforts, multiplicateurs (plafonnés), butin, mais aussi pertes,
  divisions, paris, échanges, sacrifices et pactes. Il faut choisir entre la bonne porte et
  la bonne position face à l'ennemi.
- Treize ennemis : squelettes, éclaireurs, bandits (esquivent les flèches), gardes à bouclier,
  brutes, arbalétriers, sapeurs, chevaliers déchus (en armure), spectres, nécromanciens,
  barbares damnés (enragent quand ils saignent), mages noirs (boules de feu sur l'armée) et
  assassins (filent droit sur la muraille).
- Un **petit chef** presque à chaque vague (capitaine d'os, chaman, porte-étendard, géant
  d'os, champion damné, tireur d'élite, sorcière spectrale, maître artificier) et un **grand
  chef** toutes les trois vagues (le Bourreau, le Geôlier, la Dame des Marais, le Faucheur, et
  Morvaïn lui-même), chacun avec son pouvoir : aura, soins, chaînes, bonds, charge...
- Six **bastions** au bord de la route : les toucher pour y bâtir une tour avec le butin de la
  bataille (archers, givre, trébuchet, baliste), puis l'améliorer deux fois ou la démolir.
- Huit **sorts** (pluie de flèches, foudre, flammes, grand gel, renforts, maçons du roi,
  météore, bénédiction), débloqués au fil de la campagne : on en emporte trois, choisis dans
  le menu avant la bataille. Leurs jauges se remplissent à chaque ennemi abattu.
- Si l'armée est presque anéantie, la garnison du château envoie quelques chevaliers.
- Les ennemis abattus sont projetés en arrière, ou par-dessus le parapet dans le vide. Abattre
  des ennemis coup sur coup forme une série ; tous les 25, une prime de butin.
- La caméra plonge vers la chaussée au début de chaque niveau, suit un peu l'armée, zoome à
  l'arrivée des chefs et passe au ralenti quand un grand chef tombe.
- Entre deux vagues, choisir une faveur parmi trois cartes.
- Entre deux batailles, l'or améliore les six bâtiments du château. Les étoiles (selon l'état
  de la muraille) ouvrent les régions suivantes. Chaque défaite affaiblit l'ennemi du niveau.

Sur téléphone, le menu du navigateur propose « Ajouter à l'écran d'accueil » : le jeu
s'ouvre alors en plein écran, comme une application. La progression est enregistrée dans le
navigateur.

## Modifier le jeu

Il faut [Node.js](https://nodejs.org) installé.

| Commande | Effet |
|---|---|
| `npm install` | Télécharge les bibliothèques (une seule fois) |
| `npm run dev` | Lance le jeu sur l'ordinateur, à l'adresse http://localhost:5174 |
| `npm run dev:phone` | Idem, et le rend accessible aux téléphones du même Wi-Fi |
| `npm run paquets` | Regroupe les modèles 3D du dossier `modeles/` (à relancer si on en ajoute) |
| `npm run publier` | Compile le jeu et le met en ligne sur GitHub Pages |

Les fichiers à connaître, dans `src/` :

- `config.js` : tous les réglages (soldats, ennemis, chefs, portes, sorts, tours, cartes,
  bâtiments, histoire) et le générateur de niveaux. `DIFFICULTY` règle la force de l'ennemi.
- `main.js` : le jeu lui-même (armée, combats, pouvoirs des chefs, portes, vagues, interface).
- `spells.js` : les sorts qui frappent l'ennemi. `towers.js` : les bastions et les tours.
  `level.js` : les portes et les chefs.
- `world.js` : le décor de chaque région (chaussée, gouffre, îles flottantes, muraille).
- `crowd.js` : l'affichage des foules (des centaines de personnages animés).
- `fx.js` et `audio.js` : les effets visuels et les sons.
- `simulate.js` : un pilote automatique qui joue des niveaux en accéléré pour mesurer la
  difficulté (dans la console du navigateur : `__sim.report(1, 15)`, et `__sim.watch(9)`
  pour suivre une partie seconde par seconde).

## Crédits

- Modèles 3D : packs KayKit « Medieval Hexagon Pack », « Character Pack : Skeletons » et
  « Character Pack : Adventurers » de [Kay Lousberg](https://www.kaylousberg.com), licence CC0.
- Bruitages : créés avec Fish Audio ; certains sont fabriqués par le programme.
- Moteur 3D : [three.js](https://threejs.org).
- Code écrit avec Claude.
