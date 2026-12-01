// Outil de réglage, chargé uniquement en développement. Un pilote automatique joue des niveaux
// en accéléré pour mesurer la difficulté après un changement dans config.js.
// Dans la console du navigateur :  __sim.report(1, 10)   (niveaux 1 à 10)
import { ROAD, UPGRADES, DIFFICULTY, applyGate, typicalUpgrades } from './config.js';

const H = ROAD.half;

export function installSimulator(api) {
  // skill : 'debutant' (se trompe souvent de porte, ne contourne rien), 'moyen', 'expert'.
  const GOOD = { debutant: 0.6, moyen: 0.85, expert: 1 };

  function pilot(skill) {
    return () => {
      const { game } = api;
      const run = api.level;
      const row = run.rows.find((r) => !r.passed && r.item.z < game.z);
      const trap = run.traps.find((t) => t.item.z < game.z + 2.5 && t.item.z > game.z - 16);
      const squad = run.squads.find((s) => !s.cleared && s.item.kind === 'squad' && !s.item.wide && s.front !== undefined && game.z - s.front < 16);
      // Un piège ou une troupe qu'on peut contourner, avant la prochaine porte : on l'évite.
      if (skill !== 'debutant' && trap && (!row || trap.item.z > row.item.z)) return -trap.item.side * H * 0.55;
      if (skill !== 'debutant' && squad && (!row || squad.front > row.item.z)) return -squad.item.side * H * 0.55;
      if (row && game.z - row.item.z < 30) {
        if (row.choice === undefined) {
          const values = row.halves.map((half) => applyGate(half.gate, game.count));
          const best = values[0] >= values[1] ? 0 : 1;
          row.choice = Math.random() < GOOD[skill] ? best : 1 - best;
        }
        // L'expert revoit son choix au dernier moment, quand ses flèches ont fait monter un chiffre.
        if (skill === 'expert' && game.z - row.item.z < 4) {
          const values = row.halves.map((half) => applyGate(half.gate, game.count));
          row.choice = values[0] >= values[1] ? 0 : 1;
        }
        return (row.choice === 0 ? -1 : 1) * H * 0.5;
      }
      return game.target;
    };
  }

  function playLevel(n, skill = 'moyen', upgrades = typicalUpgrades(n)) {
    const kept = JSON.parse(JSON.stringify(api.save));
    api.save.level = n;
    Object.assign(api.save.upgrades, upgrades);
    api.startLevel(false);
    api.step(600, pilot(skill));
    const result = { won: api.game.phase === 'won', survivors: api.game.count, kills: api.game.kills, z: Math.round(api.game.z) };
    Object.assign(api.save, kept, { upgrades: { ...kept.upgrades } });
    return result;
  }

  // Joue `games` fois chaque niveau de `from` à `to` et résume : victoires, survivants moyens.
  function report(from = 1, to = 10, games = 4, skill = 'moyen') {
    const lines = [];
    for (let n = from; n <= to; n++) {
      const results = Array.from({ length: games }, () => playLevel(n, skill));
      const wins = results.filter((r) => r.won);
      const average = wins.length ? Math.round(wins.reduce((sum, r) => sum + r.survivors, 0) / wins.length) : 0;
      lines.push(`niveau ${n} : ${wins.length}/${games} victoires, ${average} survivants`);
    }
    api.showMenu();
    return lines;
  }

  // DIFFICULTY se modifie ici pour essayer une valeur sans recharger la page :
  //   __sim.DIFFICULTY.horde = 1.3  puis  __sim.report(1, 20)
  window.__sim = { playLevel, report, typicalUpgrades, UPGRADES, DIFFICULTY };
}
