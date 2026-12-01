// Outil de réglage, chargé uniquement en développement. Un pilote automatique défend des
// niveaux en accéléré pour mesurer la difficulté après un changement dans config.js.
// Dans la console du navigateur :  __sim.report(1, 15)
import { FIELD, DIFFICULTY, SPELLS, SPELL_SLOTS } from './config.js';

// Sorts qu'emporte le joueur simulé : les plus utiles parmi ceux débloqués au niveau n.
const PREFERRED = ['meteore', 'foudre', 'gel', 'flammes', 'pluie', 'benediction', 'renforts', 'reparation'];
const typicalLoadout = (n) => PREFERRED.filter((id) => SPELLS[id].level <= n).slice(0, SPELL_SLOTS);
// Ordre dans lequel il bâtit ses tours.
const TOWER_PLAN = ['archers', 'trebuchet', 'givre', 'baliste', 'archers', 'trebuchet'];

const H = FIELD.half;

// Bâtiments qu'un joueur a pu améliorer, en moyenne, en arrivant au niveau n.
export const typicalBuildings = (n) => ({
  caserne: Math.floor(n * 0.7),
  archerie: Math.floor(n * 0.7),
  mages: n >= 4 ? Math.floor((n - 2) * 0.4) : 0,
  forge: Math.floor(n * 0.4),
  muraille: Math.floor(n * 0.5),
  grimoire: Math.floor(n * 0.3),
});

export function installSimulator(api) {
  const trace = [];
  // Ce qu'une porte rapporte, en soldats, à une armée de `total` soldats (estimation).
  function worth(gate, total) {
    switch (gate.op) {
      case 'add':
        return gate.value;
      case 'mul':
        return Math.min(total * (gate.value - 1), gate.cap ?? Infinity);
      case 'div':
        return -total / 2;
      case 'gamble':
        return Math.min(total * 2, gate.cap ?? Infinity) / 2 - total / 4;
      case 'sacrifice':
        return -total * 0.25 + 8;
      case 'pact':
        return 4;
      case 'loot':
        return gate.value / 6;
      case 'swap':
        // Changer tous ses archers en chevaliers (ou l'inverse) déséquilibre l'armée.
        return -Math.min(api.game.army[gate.from], total / 3) * 0.5;
      default:
        return 1;
    }
  }

  // skill : 'debutant' (se place mal, choisit les portes un peu au hasard), 'moyen', 'expert'.
  function pilot(skill) {
    const accuracy = { debutant: 0.6, moyen: 0.85, expert: 1 }[skill];
    const choices = new Map();
    let buildTimer = 0;
    let lastWave = -2;
    trace.length = 0;
    return () => {
      const g = api.game;
      // Taille de l'armée au début de chaque vague (pour comprendre une partie après coup).
      if (g.wave !== lastWave) {
        lastWave = g.wave;
        trace.push(Math.round(g.army.chevalier + g.army.archer + g.army.mage));
      }
      if (g.phase === 'cards') {
        api.chooseCard(Math.floor(Math.random() * 3));
        return;
      }
      // Tours : il bâtit dès que le butin le permet, puis améliore (le débutant y pense moins).
      buildTimer -= 0.05;
      if (buildTimer <= 0 && g.phase === 'wave') {
        buildTimer = skill === 'debutant' ? 8 : 1;
        const slots = api.towers.slots;
        const free = slots.findIndex((s) => !s.tower);
        if (free >= 0) api.buildTower(free, TOWER_PLAN[slots.filter((s) => s.tower).length % TOWER_PLAN.length]);
        else {
          let cheapest = -1;
          for (const s of slots) {
            const cost = api.towers.nextCost(s.index);
            if (cost !== null && (cheapest < 0 || cost < api.towers.nextCost(cheapest))) cheapest = s.index;
          }
          if (cheapest >= 0) api.upgradeTower(cheapest);
        }
      }
      const half = api.halfWidth();
      const total = g.army.chevalier + g.army.archer + g.army.mage;
      // Une rangée de portes va passer : on choisit son côté.
      const row = api.rows.find((r) => !r.passed && r.z > -8);
      if (row) {
        if (!choices.has(row)) {
          const values = row.halves.map((h) => worth(h.gate, total));
          const best = values[0] >= values[1] ? 0 : 1;
          choices.set(row, Math.random() < accuracy ? best : 1 - best);
        }
        g.target = (choices.get(row) === 0 ? -1 : 1) * Math.min(H - half, Math.max(half, H / 2));
      } else {
        // Sinon, on barre la route là où la menace est la plus forte (le débutant réagit moins bien).
        let bestX = g.target;
        let bestScore = -Infinity;
        for (let x = -H + half; x <= H - half + 1e-6; x += 0.35) {
          let score = 0;
          for (const e of api.enemies) {
            if (e.z < -30 || Math.abs(e.x - x) > half + 0.2) continue;
            score += e.hp * (e.def.blast ? 3 : 1) * (1 + (e.z + 30) / 15);
          }
          if (score > bestScore) {
            bestScore = score;
            bestX = x;
          }
        }
        if (skill !== 'debutant' || Math.random() < 0.05) g.target = bestX;
      }
      // Sorts : dès qu'ils sont prêts face à un groupe ou un chef (le débutant y pense moins).
      if (skill !== 'debutant' || Math.random() < 0.01) {
        const visible = api.enemies.filter(api.inSight);
        const threat = visible.length >= 6 || visible.some((e) => e.boss);
        for (const id of g.loadout) {
          if (!api.spellReady(id)) continue;
          if (id === 'reparation' ? g.wallHp < g.wallMax * 0.6 : threat) api.castSpell(id);
        }
      }
    };
  }

  function playLevel(n, skill = 'moyen', buildings = typicalBuildings(n)) {
    const kept = JSON.parse(JSON.stringify(api.save));
    Object.assign(api.save.buildings, buildings);
    api.save.retries = {};
    api.save.loadout = typicalLoadout(n);
    api.startLevel(n, false);
    api.step(900, pilot(skill));
    const g = api.game;
    const result = { won: g.phase === 'won', wall: Math.round((100 * Math.max(0, g.wallHp)) / g.wallMax), stars: g.phase === 'won' ? g.stars : 0, wave: g.wave + 1, army: Math.round(g.army.chevalier + g.army.archer + g.army.mage), trace: trace.join(' ') };
    Object.assign(api.save, kept, { buildings: { ...kept.buildings } });
    return result;
  }

  // Joue `games` fois chaque niveau de `from` à `to` et résume.
  function report(from = 1, to = 15, games = 4, skill = 'moyen') {
    const lines = [];
    for (let n = from; n <= to; n++) {
      const results = Array.from({ length: games }, () => playLevel(n, skill));
      const wins = results.filter((r) => r.won);
      const wall = wins.length ? Math.round(wins.reduce((s, r) => s + r.wall, 0) / wins.length) : 0;
      const lostAt = results.filter((r) => !r.won).map((r) => r.wave);
      lines.push(`niveau ${n} : ${wins.length}/${games} victoires, muraille ${wall} %${lostAt.length ? `, défaites aux vagues ${lostAt.join(' ')}` : ''}, armée finale ${Math.round(results.reduce((s, r) => s + r.army, 0) / games)}`);
    }
    api.showMenu();
    return lines;
  }

  // Déroulé d'une partie, toutes les `every` secondes : pour comprendre une défaite.
  function watch(n, skill = 'moyen', every = 3) {
    const kept = JSON.parse(JSON.stringify(api.save));
    Object.assign(api.save.buildings, typicalBuildings(n));
    api.save.retries = {};
    api.save.loadout = typicalLoadout(n);
    api.startLevel(n, false);
    const drive = pilot(skill);
    const lines = [];
    for (let t = 0; t < 600 && api.game.phase !== 'won' && api.game.phase !== 'lost'; t += every) {
      api.step(every, drive);
      const g = api.game;
      const states = {};
      for (const e of api.enemies) states[e.state] = (states[e.state] ?? 0) + 1;
      const chiefs = api.enemies.filter((e) => e.boss).map((e) => `${e.kind} ${Math.round(e.hp)}/${Math.round(e.maxHp)} z${Math.round(e.z)}`);
      lines.push(`${t + every}s v${g.wave + 1} armée ${Math.round(g.army.chevalier)}/${Math.round(g.army.archer)}/${Math.round(g.army.mage)} mur ${Math.round(g.wallHp)} ${JSON.stringify(states)} ${chiefs.join(' ')} butin ${Math.round(g.loot)}`);
    }
    Object.assign(api.save, kept, { buildings: { ...kept.buildings } });
    return lines;
  }

  // DIFFICULTY se modifie ici pour essayer une valeur sans recharger la page.
  window.__sim = { playLevel, report, watch, typicalBuildings, DIFFICULTY };
}
