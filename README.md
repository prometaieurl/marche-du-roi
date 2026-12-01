# La Marche du Roi

Un jeu médiéval pour téléphone, à jouer dans le navigateur. Le roi liche Morvaïn a réveillé les
morts du royaume ; le jeune roi marche à leur rencontre, et chaque village traversé grossit son
armée.

## Jouer

Le jeu est en ligne : **https://prometaieurl.github.io/marche-du-roi/**

- L'armée avance toute seule. Glisser le doigt à gauche ou à droite pour la diriger.
- Les portes ajoutent (bleu), retirent (rouge) ou multiplient (or) les soldats : passer du bon
  côté. Les archers tirent devant eux : chaque flèche plantée dans une porte « + » ou « − »
  fait monter son chiffre.
- Les troupes de squelettes se traversent au corps à corps : un soldat tombe pour chaque point
  de vie ennemi. Certaines ne couvrent qu'un côté de la route et peuvent être contournées.
- Piques et tonneaux fauchent quelques soldats : les éviter en passant de l'autre côté.
- Au bout de la route, la horde et son chef gardent la forteresse ennemie.
- L'or gagné achète des améliorations entre deux batailles. Chaque défaite affaiblit l'ennemi
  du niveau : on ne reste jamais bloqué.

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

- `config.js` : tous les réglages (armée, flèches, améliorations, histoire) et le générateur
  de niveaux. `DIFFICULTY` règle la taille des ennemis.
- `main.js` : le jeu lui-même (marche, portes, combats, interface).
- `level.js` : les portes, les pièges, les troupes de squelettes et le chef de fin.
- `world.js` : le décor (chaussée, vallée, châteaux).
- `crowd.js` : l'affichage des foules (des centaines de personnages animés).
- `fx.js` et `audio.js` : les effets visuels et les sons.
- `simulate.js` : un pilote automatique qui joue des niveaux en accéléré pour mesurer la
  difficulté (dans la console du navigateur : `__sim.report(1, 20)`).

## Crédits

- Modèles 3D : packs KayKit « Medieval Hexagon Pack », « Character Pack : Skeletons » et
  « Character Pack : Adventurers » de [Kay Lousberg](https://www.kaylousberg.com), licence CC0.
- Bruitages : créés avec Fish Audio ; certains sont fabriqués par le programme.
- Moteur 3D : [three.js](https://threejs.org).
- Code écrit avec Claude.
