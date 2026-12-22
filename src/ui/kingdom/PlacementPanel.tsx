import { useState } from 'react';
import { MAP } from '../../game/data/balance';
import { BUILDING_MAP } from '../../game/data/buildings';
import { roadTiles, touchesRoad } from '../../game/engine/derived';
import { canAfford, entries } from '../../game/engine/resources';
import { buildBlocker, buildDuration, buildingCost, placeBuilding } from '../../game/systems/buildings';
import type { Building, Cost } from '../../game/types';
import { act, cancelPlacement, confirmPlacement, rotatePlacement, toast, useGame, type Placement } from '../../store';
import { duration, percent } from '../../utils/format';
import { Button, CostList, Icon } from '../kit';
import { BuildingSprite } from './BuildingSprite';
import { nextDirection, roadLine } from './logic';
import { stage } from './stage';
import css from './kingdom.module.css';

export interface Site { ok: boolean; error: string | null; bonus: number }

const THROUGH = { forest: 'Wald', water: 'Wasser', rock: 'Fels', fertile: 'guten Boden' } as const;
const CLOSE_TO = { forest: 'am Wald', water: 'am Wasser', rock: 'am Fels', fertile: 'an fruchtbarem Boden' } as const;

/** Holt die Vorschau zurück ins Bild, wenn eine Wegreihe aus dem sichtbaren Bereich läuft. */
function follow(uid: number, next: { x: number; y: number }): void {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const { scene } = stage;
    const at = scene?.screenOf(uid);
    const canvas = document.querySelector('canvas');
    if (!scene || !at || !canvas) return;
    if (at.x < 70 || at.x > canvas.clientWidth - 70 || at.y < 90 || at.y > canvas.clientHeight - 270) scene.focusTile(next.x, next.y);
  }));
}

/** Bedienung der Bauplatzwahl in Daumenreichweite: Ort beurteilen, drehen, bestätigen oder abbrechen. */
export function PlacementPanel({ placement: p, site }: { placement: Placement; site: Site | null }) {
  const state = useGame();
  const def = BUILDING_MAP[p.type];
  const isNew = p.mode === 'new';
  const chain = isNew && def.category === 'decor';
  const [last, setLast] = useState<{ x: number; y: number } | null>(null);
  const [dir, setDir] = useState({ x: 1, y: 0 });
  const [placed, setPlaced] = useState(0);

  const cost = isNew ? buildingCost(state, p.type, 1) : {};
  const line = isNew && p.type === 'road' ? roadLine(state, last, p) : null;
  const lineCost: Cost = line ? Object.fromEntries(entries(cost).map(([res, n]) => [res, n * line.tiles.length])) : cost;
  const blocker = isNew ? buildBlocker(state, p.type) : null;
  const lineShort = line !== null && !canAfford(state, lineCost);
  const problem = site?.error ?? blocker ?? (lineShort ? 'Für die ganze Strecke fehlt Stein' : null);
  const unmoved = p.mode === 'move' && state.buildings.some((b) => b.uid === p.uid && b.x === p.x && b.y === p.y && b.rot === p.rot);
  const byRoad = def.recipes !== undefined && touchesRoad({ type: p.type, rot: p.rot, x: p.x, y: p.y, region: null } as Building, roadTiles(state));
  const square = def.size[0] === def.size[1];

  const build = () => {
    const heading = line?.dir ?? nextDirection(last, p, dir);
    let done = 1;
    if (line) {
      for (const tile of line.tiles.slice(0, -1)) {
        if (!act((s) => placeBuilding(s, 'road', tile.x, tile.y, 0)).ok) return;
        done++;
      }
    }
    const result = confirmPlacement(heading);
    if (!result.ok || !chain) return;
    setLast({ x: p.x, y: p.y });
    setDir(heading);
    setPlaced((n) => n + done);
    follow(result.value, { x: p.x + heading.x, y: p.y + heading.y });
    if (buildBlocker(state, p.type)) toast(`Kein Material mehr für ${p.type === 'road' ? 'weitere Wege' : 'das nächste Stück'}`, { icon: 'ui:info' });
  };

  return (
    <div className={css.placing} role="group" aria-label={isNew ? `${def.name}: Bauplatz wählen` : `${def.name} versetzen`} data-testid="placement">
      <div className={css.placingInfo}>
        <BuildingSprite type={p.type} level={p.mode === 'move' ? (state.buildings.find((b) => b.uid === p.uid)?.level ?? 1) : 1} width={72} height={66} />
        <div className={css.placingText}>
          <h2>{isNew ? def.name : `${def.name} versetzen`}{placed > 0 && <small> {placed} gesetzt</small>}</h2>
          {isNew ? (
            <div className={css.placingCost}>
              <CostList cost={lineCost} have={state.resources} />
              {def.buildTime > 0 && <span className="k-cost"><Icon name="ui:time" size={22} />{duration(buildDuration(state, p.type, 1))}</span>}
            </div>
          ) : <p>Versetzen kostet nichts</p>}
        </div>
      </div>
      <p className={css.verdict} data-ok={!problem} role="status">
        <Icon name={problem ? 'ui:warning' : 'ui:check'} size={20} />
        {problem ?? (
          def.adjacency ? (site && site.bonus > 0 ? `Guter Platz: +${percent(site.bonus)} durch ${THROUGH[def.adjacency.terrain]}${byRoad ? `, +${percent(MAP.roadBonus)} am Weg` : ''}`
            : `Näher ${CLOSE_TO[def.adjacency.terrain]} wäre es ergiebiger`)
            : byRoad ? `Am Weg gelegen: +${percent(MAP.roadBonus)} Leistung`
              : line ? `${line.tiles.length} Wegstücke in einem Zug`
                : p.type === 'road' && last ? 'Weiterziehen baut die ganze gerade Strecke' : 'Ziehen oder antippen, um den Platz zu wählen'
        )}
      </p>
      <div className={css.placingKeys}>
        <Button variant={placed > 0 ? 'default' : 'danger'} onClick={cancelPlacement} icon={placed > 0 ? 'ui:check' : 'ui:close'} data-testid="place-cancel">{placed > 0 ? 'Fertig' : 'Abbrechen'}</Button>
        {!(square && def.category === 'decor') && <Button variant="wood" className={css.turn} aria-label="Drehen" onClick={rotatePlacement} icon="ui:rotate" data-testid="place-rotate">Drehen</Button>}
        <Button variant="primary" className={css.placeOk} disabled={problem !== null || unmoved} onClick={build} icon={isNew ? 'ui:hammer' : 'ui:move'} data-testid="place-confirm">
          {isNew ? (line ? `${line.tiles.length} bauen` : 'Bauen') : 'Hierher'}
        </Button>
      </div>
    </div>
  );
}
