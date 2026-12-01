# Le Dernier Rempart

Un jeu médiéval pour téléphone, à jouer dans le navigateur. Morvaïn, le roi liche, marche sur
Hautval, le dernier château libre du royaume. L'armée du roi tient la route devant la grande
muraille : il faut la placer face aux morts qui descendent, vague après vague.

## Jouer

Le jeu est en ligne : **https://prometaieurl.github.io/marche-du-roi/**

- Glisser le doigt à gauche ou à droite déplace l'armée en travers de la route. Elle ne couvre
  qu'une partie de la largeur : les ennemis qui passent à côté vont frapper la muraille, dont
  la barre de vie est en haut de l'écran. Si elle tombe, la bataille est perdue.
- Trois sortes de soldats : les **chevaliers** tiennent la ligne au corps à corps, les
  **archers** tirent sur tout ce qui déborde (et font monter le chiffre des portes), les
  **mages** lancent des boules de feu sur les groupes.
- Avant chaque vague, des portes descendent la route ; celle sous l'armée s'applique :
  renforts, multiplicateurs, mais aussi pertes, divisions, paris, échanges, sacrifices et
  pactes. La vague suivante est annoncée en haut : choisir les renforts qui conviennent.
- Huit ennemis (squelettes, éclaireurs, gardes à bouclier, brutes, arbalétriers, sapeurs,
  spectres, nécromanciens) et deux chefs : le Bourreau et la Dame des Marais.
- Trois sorts en bas de l'écran (pluie de flèches, chaîne de foudre, mur de flammes) : leurs
  jauges se remplissent à chaque ennemi abattu.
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

- `config.js` : tous les réglages (soldats, ennemis, chefs, portes, sorts, cartes, bâtiments,
  histoire) et le générateur de niveaux. `DIFFICULTY` règle la force de l'ennemi.
- `main.js` : le jeu lui-même (armée, combats, portes, vagues, interface).
- `spells.js` : les trois sorts. `level.js` : les portes et les chefs.
- `world.js` : le décor (route, vallée, muraille).
- `crowd.js` : l'affichage des foules (des centaines de personnages animés).
- `fx.js` et `audio.js` : les effets visuels et les sons.
- `simulate.js` : un pilote automatique qui joue des niveaux en accéléré pour mesurer la
  difficulté (dans la console du navigateur : `__sim.report(1, 15)`).

## Crédits

- Modèles 3D : packs KayKit « Medieval Hexagon Pack », « Character Pack : Skeletons » et
  « Character Pack : Adventurers » de [Kay Lousberg](https://www.kaylousberg.com), licence CC0.
- Bruitages : créés avec Fish Audio ; certains sont fabriqués par le programme.
- Moteur 3D : [three.js](https://threejs.org).
- Code écrit avec Claude.
