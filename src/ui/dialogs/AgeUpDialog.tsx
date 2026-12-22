import { AGES } from '../../game/data/ages';
import { BUILD, MAP } from '../../game/data/balance';
import { BUILDINGS } from '../../game/data/buildings';
import { closeAllSheets, goto, useGame } from '../../store';
import { EffectList } from '../effects';
import { Button, Dialog, Icon, Illustration } from '../kit';
import { BuildingSprite } from '../kingdom/BuildingSprite';
import { AGE_ART } from '../research/icons';
import css from '../menu/dialogs.module.css';
import type { DialogProps } from '../shell/DialogHost';

const newBuildings = (age: number) => BUILDINGS.filter((b) => b.age === age && b.category !== 'regional' && b.category !== 'decor');

/** Der große Augenblick: ein neues Zeitalter mit allem, was es eröffnet. */
export function AgeUpDialog({ age, onClose }: DialogProps<'ageUp'>) {
  const { kingdomName } = useGame();
  const def = AGES[age] ?? AGES[0]!;
  const buildings = newBuildings(age);
  const land = MAP.territory[age], cap = BUILD.levelCapByAge[age];
  const build = (): void => { onClose(); closeAllSheets(); goto('build'); };
  return (
    <Dialog label={`Neues Zeitalter: ${def.name}`} onClose={onClose}
      hero={(
        <div className={`${css.hero} ${css.age}`}>
          <div className={css.picture}><Illustration id={AGE_ART[age] ?? 'castle'} /></div>
          <h2 className={css.banner}><small>{kingdomName} erreicht</small><strong>{def.name}</strong></h2>
        </div>
      )}
      footer={<>
        <Button onClick={onClose} data-testid="age-close">Weiter</Button>
        <Button variant="gold" icon="ui:hammer" onClick={build} data-testid="age-build">Bauen</Button>
      </>}>
      <p className={css.tagline}>{def.tagline}</p>
      <p className={css.lead}>{def.description}</p>
      <h3 className={css.heading}><Icon name="ui:sparkle" size={24} />Ab sofort</h3>
      <EffectList effects={def.effects} />
      <ul className={css.points} style={{ marginTop: 8 }}>
        {def.highlights.map((text) => <li key={text}><Icon name="ui:check" size={20} />{text}</li>)}
        {land !== undefined && <li><Icon name="ui:check" size={20} />Mehr Bauland rund um dein Rathaus</li>}
        {cap !== undefined && <li><Icon name="ui:check" size={20} />Ausbau bis Stufe {cap}</li>}
      </ul>
      {buildings.length > 0 && (
        <>
          <h3 className={css.heading}><Icon name="ui:hammer" size={24} />Neue Gebäude</h3>
          <ul className={css.buildings}>
            {buildings.map((b) => <li key={b.id} className={css.building}><span><BuildingSprite type={b.id} width={92} height={68} /></span>{b.name}</li>)}
          </ul>
        </>
      )}
    </Dialog>
  );
}
