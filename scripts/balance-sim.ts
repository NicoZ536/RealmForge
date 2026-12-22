/**
 * Balancing-Messlauf: Ein Spielerbot spielt REALMFORGE im Zeitraffer und berichtet über Tempo und Engpässe.
 *
 *   npm run balance -- [--profil aktiv|gelegentlich|passiv] [--seed 1] [--tage 12] [--bis 1..6]
 *                      [--strategie ohneHand|vielHand|ohneFeldzug]
 *                      [--dynastie 4|5|6]   nach diesem Zeitalter neu gründen und den zweiten Lauf messen
 *                      [--vergleich]        Ertrag von Sammeln, Dauerverkauf und Feldzügen je Zeitalter
 *                      [--schritt 10]       Schrittweite bei Abwesenheit (1 = exakt wie im Spiel)
 *                      [--protokoll]        jede Handlung ausgeben
 *                      [--json datei]       Messwerte zusätzlich als JSON ablegen
 *
 * Mehrere Läufe am besten als parallele Prozesse starten. Auswertung: docs/BALANCING.md.
 */
import { writeFileSync } from 'node:fs';
import { AGES } from '../src/game/data/ages';
import { GATHERS } from '../src/game/data/gathering';
import { capacity, costValue } from '../src/game/engine/resources';
import { simulate } from '../src/game/engine/simulate';
import { goldFlow } from '../src/game/systems/economy';
import * as M from '../src/game/systems/military';
import { mainQuest } from '../src/game/systems/quests';
import * as T from '../src/game/systems/trade';
import type { GameState } from '../src/game/types';
import { clockText, prestigeNow, productionValue, PROFILES, runBot, tapValuePerMinute, type ProfileId, type RunResult, type Strategy } from './lib/bot';

const args = process.argv.slice(2);
const flag = (name: string): boolean => args.includes(`--${name}`);
const option = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const STRATEGIES: Record<string, Strategy> = {
  '': {}, ohneHand: { noTaps: true }, vielHand: { heavyTaps: true }, ohneFeldzug: { noExpeditions: true },
};
const num = (n: number, digits = 0): string => n.toLocaleString('de-DE', { maximumFractionDigits: digits });
const table = (head: string[], rows: string[][]): void => {
  const width = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]?.length ?? 0)));
  const line = (r: string[]): string => `| ${r.map((c, i) => c.padEnd(width[i] ?? 0)).join(' | ')} |`;
  console.log([line(head), `|${width.map((w) => '-'.repeat(w + 2)).join('|')}|`, ...rows.map(line)].join('\n'));
};

function report(run: RunResult): void {
  console.log(`\nProfil ${run.profile}, Seed ${run.seed}: ${clockText(run.wall)} Gesamtzeit, ${clockText(run.play)} in Sitzungen`);
  table(['Zeitalter', 'Gesamtzeit', 'Sitzungszeit', 'Level', 'Einwohner', 'Technologien'], run.ages.map((a) => [AGES[a.age]?.name ?? '', clockText(a.wall), clockText(a.play), String(a.level), num(a.pop), String(a.techs)]));

  console.log('\nEngpässe (Sitzungszeit, in der eine Ware oder Bedingung das nächste Ziel aufhielt)');
  table(['Zeitalter', 'Wichtigste Engpässe'], run.bottlenecks.flatMap((b, i) => {
    const top = Object.entries(b).sort((x, y) => y[1] - x[1]).slice(0, 5);
    return top.length > 0 ? [[AGES[i]?.name ?? '', top.map(([name, s]) => `${name} ${clockText(s)}`).join(', ')]] : [];
  }));

  console.log('\nLängste Phase einer Sitzung ohne sinnvolle Verwaltungshandlung');
  table(['Zeitalter', 'Dauer', 'Zeitpunkt', 'Es fehlte'], AGES.flatMap(({ index, name }) => {
    const worst = run.idles.filter((i) => i.age === index).sort((a, b) => b.seconds - a.seconds)[0];
    return worst ? [[name, `${worst.seconds} s`, clockText(worst.from), worst.blocker]] : [];
  }));

  const early = run.actions.filter((a) => a.play < 900);
  const gaps = early.map((a, i) => a.play - (early[i - 1]?.play ?? 0)).sort((a, b) => a - b);
  console.log(`\nErste 15 min: ${early.length} Handlungen, Abstand im Mittel ${num(900 / Math.max(1, early.length), 1)} s, Median ${gaps[gaps.length >> 1] ?? 0} s, höchstens ${gaps.at(-1) ?? 0} s; erstes Gebäude nach ${run.actions.find((a) => a.what.startsWith('build'))?.play ?? '–'} s`);

  console.log('\nVerlauf');
  const step = Math.max(1, Math.ceil(run.samples.length / 24));
  table(['Zeit', 'ZA', 'Lvl', 'Einw.', 'Zufr.', 'Gold', 'Goldlager', 'Gold/min', 'Bestand (Wert)', 'Produktion/min (Wert)', 'Heer', 'Engpass'],
    run.samples.filter((_, i) => i % step === 0 || i === run.samples.length - 1).map((s) => [
      clockText(s.wall), String(s.age), String(s.level), num(s.pop), String(s.happiness), num(s.gold), num(s.goldCap), num(s.goldNet), num(s.stockValue), num(s.prodValue), num(s.army), s.bottleneck,
    ]));
  const quest = mainQuest(run.state);
  console.log(`\nAktuelle Hauptquest: ${quest?.def.name ?? 'keine'}${quest ? ` (${quest.progress.objectives.filter((o) => !o.done).map((o) => o.label).join(', ')})` : ''}`);
  if (run.open.waits.length > 0) console.log(`Wartet auf: ${run.open.waits.join(', ')}`);
  console.log(run.problems.length > 0 ? `FEHLER: ${run.problems.slice(0, 10).join('; ')}` : 'Keine negativen oder ungültigen Werte.');
}

// ───────────────────────────── Vergleich einzelner Strategien ─────────────────────────────

/** Gold je Minute, wenn eine Stunde lang jede Minute so viel wie möglich von nur einer Ware verkauft wird. */
function dumping(source: GameState): { name: string; perMinute: number } {
  let best = { name: '–', perMinute: 0 };
  if (!T.hasMarket(source)) return best;
  for (const def of T.tradableGoods(source)) {
    if (!source.seen[def.id]) continue;
    const s = structuredClone(source);
    let gold = 0;
    for (let minute = 0; minute < 60; minute++) {
      s.resources[def.id] = capacity(s, def.id);
      s.resources.gold = 0;
      const n = Math.min(T.maxSell(s, def.id), Math.floor(T.marketDepth(s) / def.baseValue));
      if (n >= 1) { gold += T.previewSell(s, def.id, n).gold; T.sell(s, def.id, n); }
      simulate(s, 60);
    }
    if (gold / 60 > best.perMinute) best = { name: def.name, perMinute: gold / 60 };
  }
  return best;
}

/** Warenwert je Minute des besten wiederholbaren Feldzugs mit mindestens 90 % Siegeschance. */
function raiding(s: GameState): { name: string; perMinute: number } {
  let best = { name: '–', perMinute: 0 };
  for (const e of M.availableExpeditions(s)) {
    const p = M.battlePreview(s, e.id, s.military.troops);
    if (!e.repeatable || p.chance < 0.9) continue;
    const value = (costValue(M.expeditionReward(s, e.reward).resources) - costValue(e.supplies)) / (M.expeditionDuration(s, e) / 60);
    if (value > best.perMinute) best = { name: e.name, perMinute: value };
  }
  return best;
}

function compare(snapshots: Map<number, GameState>, tapsPerSecond: number): void {
  console.log('\nVergleich je Zeitalter (Goldwert je Minute, Momentaufnahme gegen Ende des Zeitalters)');
  table(['Zeitalter', 'Produktion', 'Goldfluss', `Sammeln (${tapsPerSecond}/s, beste Ware)`, 'Dauerverkauf einer Ware', 'Bester Feldzug'], [...snapshots].map(([age, s]) => {
    const total = productionValue(s);
    const share = (n: number): string => `${num(n)} (${num((n / Math.max(1, total)) * 100)} %)`;
    const tap = Math.max(...GATHERS.filter((g) => g.age <= s.age).map((g) => tapValuePerMinute(s, g.id, tapsPerSecond)));
    const sale = dumping(s), raid = raiding(s);
    return [AGES[age]?.name ?? '', num(total), num(goldFlow(s).net), share(tap), `${share(sale.perMinute)} ${sale.name}`, `${share(raid.perMinute)} ${raid.name}`];
  }));
}

// ───────────────────────────── Ablauf ─────────────────────────────

const profile = option('profil', 'aktiv') as ProfileId;
if (!(profile in PROFILES)) throw new Error(`Unbekanntes Profil: ${profile}`);
const strategy = STRATEGIES[option('strategie', '')];
if (!strategy) throw new Error(`Unbekannte Strategie: ${option('strategie', '')}`);
const seed = Number(option('seed', '1'));
const until = Number(option('tage', '12')) * 86400;
const dynasty = Number(option('dynastie', '0'));
const stopAge = dynasty || Number(option('bis', '0')) || undefined;
const common = { profile, seed, until, strategy, offlineStep: Number(option('schritt', '10')), ...(flag('protokoll') ? { log: console.log } : {}) };

const snapshots = new Map<number, GameState>();
const started = performance.now();
const first = runBot({ ...common, ...(stopAge ? { stopAge } : {}), ...(flag('vergleich') ? { onSample: (s) => void snapshots.set(s.age, structuredClone(s)), sampleEvery: 1800 } : { sampleEvery: 3600 }) });
report(first);
if (flag('vergleich')) compare(snapshots, PROFILES[profile].tapsPerSecond);

if (dynasty) {
  if (first.state.age < dynasty) throw new Error(`Zeitalter ${dynasty} wurde nicht erreicht`);
  const points = prestigeNow(first.state, seed + 1000);
  console.log(`\nDynastiewechsel nach ${clockText(first.wall)}: ${points} Vermächtnispunkte, Vermächtnisse ${Object.entries(first.state.prestige.perks).filter(([, n]) => n > 0).map(([id, n]) => `${id} ${n}`).join(', ')}`);
  const second = runBot({ ...common, state: first.state, seed: seed + 1000, stopAge: dynasty });
  report(second);
  table(['Zeitalter', '1. Dynastie', '2. Dynastie', 'Faktor Gesamtzeit', 'Faktor Sitzungszeit'], second.ages.map((b) => {
    const a = first.ages.find((x) => x.age === b.age);
    return [AGES[b.age]?.name ?? '', clockText(a?.wall ?? 0), clockText(b.wall), num((a?.wall ?? 0) / b.wall, 2), num((a?.play ?? 0) / b.play, 2)];
  }));
}
const file = option('json', '');
if (file) {
  const { state: _state, actions: _actions, ...rest } = first;
  writeFileSync(file, JSON.stringify(rest));
}
console.log(`\nRechenzeit ${num((performance.now() - started) / 1000, 1)} s`);
