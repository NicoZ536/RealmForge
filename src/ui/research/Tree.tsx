import type { CSSProperties, ReactNode } from 'react';
import { Icon } from '../kit';
import { softBreaks } from './icons';
import { TREE, type TreeEdge, type TreeLayout } from './model';
import css from './research.module.css';

/** Aussehen einer Platte; steuert Rahmen, Fläche und Leuchten. */
export type PlateLook = 'done' | 'active' | 'queued' | 'ready' | 'poor' | 'locked';
export interface PlateBadge { icon?: string; text?: string; tone: 'good' | 'bad' | 'blue' | 'dark' | 'gold' }

export function Plate({ icon, look, badge, progress, size = 48 }: { icon: string; look: PlateLook; badge?: PlateBadge | undefined; progress?: number | undefined; size?: number }) {
  return (
    <span className={css.plate} data-look={look} style={{ '--plate': `${size + 12}px` } as CSSProperties}>
      <Icon name={icon} size={size} />
      {progress !== undefined && <span className={css.plateBar}><i style={{ transform: `scaleX(${Math.min(1, progress)})` }} /></span>}
      {badge && <span className={css.badge} data-tone={badge.tone}>{badge.icon ? <Icon name={badge.icon} size={16} /> : badge.text}</span>}
    </span>
  );
}

const CENTER = ['16.6667%', '50%', '83.3333%'];
export type EdgeTone = 'open' | 'on' | 'busy';

/** Baum aus Platten mit rechtwinkligen Pixellinien. Die Anordnung kommt aus layoutTree(). */
export function Tree({ layout, tone, renderNode, renderBeam, label }: {
  layout: TreeLayout; tone: (edge: TreeEdge) => EdgeTone; renderNode: (id: string) => ReactNode; renderBeam?: (section: number) => ReactNode; label: string;
}) {
  const order: Record<EdgeTone, number> = { open: 0, busy: 1, on: 2 };
  const edges = layout.edges.map((edge) => ({ edge, tone: tone(edge) })).sort((a, b) => order[a.tone] - order[b.tone]);
  return (
    <div className={css.tree} style={{ height: layout.height }} role="group" aria-label={label}>
      <div aria-hidden>
        {edges.map(({ edge: e, tone: t }) => {
          const left = Math.min(e.fromCol, e.toCol), right = Math.max(e.fromCol, e.toCol);
          return (
            <span key={`${e.from}-${e.to}`} className={css.edge} data-tone={t}>
              <i style={{ left: CENTER[e.fromCol], top: e.y0, height: e.y1 - e.y0 }} />
              {left !== right && <i className={css.edgeAcross} style={{ left: CENTER[left], width: `${((right - left) * 100) / 3}%`, top: e.y1 }} />}
              <i style={{ left: CENTER[e.toCol], top: e.y1, height: e.y2 - e.y1 }} />
            </span>
          );
        })}
      </div>
      {renderBeam && layout.beams.map((b) => <div key={b.section} className={css.beamSlot} style={{ top: b.y, height: TREE.beam }}>{renderBeam(b.section)}</div>)}
      {layout.nodes.map((n) => <div key={n.id} className={css.nodeSlot} style={{ top: n.y, left: `${(n.col * 100) / 3}%`, height: TREE.node }}>{renderNode(n.id)}</div>)}
    </div>
  );
}

export function TreeButton({ name, look, label, onClick, selected, children }: {
  name: string; look: PlateLook; label: string; onClick: () => void; selected?: boolean; children: ReactNode;
}) {
  return (
    <button type="button" className={css.node} data-look={look} aria-label={label} aria-pressed={selected} onClick={onClick}>
      {children}
      <span className={css.nodeName}>{softBreaks(name)}</span>
    </button>
  );
}
