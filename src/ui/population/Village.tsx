import { memo, useEffect, useState, type CSSProperties } from 'react';
import { BUILDING_MAP } from '../../game/data/buildings';
import { PROFESSION_MAP } from '../../game/data/professions';
import type { BuildingTypeId, GameState, ProfessionId } from '../../game/types';
import { noise } from '../../gfx/pixel';
import { rasterUrl } from '../../gfx/icons/url';
import { audio, game } from '../../store';
import { BACKDROP_HEIGHT, BACKDROP_WIDTH, backdropRaster, type Weather } from './backdrop';
import { Figure } from './Figure';
import type { FigureKind } from './figures';
import { crowd, festival, homes, voice } from './insight';
import s from './population.module.css';

const MAX_FIGURES = 14;
/** Zeigt so lange, was eine angetippte Figur sagt. */
const TALK_MS = 4200;

const NAMES: Partial<Record<FigureKind, string>> = { citizen: 'Bewohner ohne Arbeit', citizen2: 'Bewohnerin ohne Arbeit', citizen3: 'Bewohnerin ohne Arbeit', child: 'Kind', troop: 'Krieger' };
const nameOf = (kind: FigureKind): string => NAMES[kind] ?? PROFESSION_MAP[kind as ProfessionId].name;

let drawn: { key: string; url: string } | null = null;
function backdrop(types: BuildingTypeId[], weather: Weather, festive: boolean): string {
  const key = `${types.join()}|${weather}|${festive}`;
  if (drawn?.key !== key) drawn = { key, url: rasterUrl(backdropRaster(types, weather, festive)) };
  return drawn.url;
}

/** Dorfplatz mit Figuren in den Anteilen des echten Volkes. Antippen lässt sie sprechen. */
export function Village({ state }: { state: GameState }) {
  const [talk, setTalk] = useState<{ index: number; text: string } | null>(null);
  useEffect(() => {
    if (!talk) return undefined;
    const timer = setTimeout(() => setTalk(null), TALK_MS);
    return () => clearTimeout(timer);
  }, [talk]);

  const kinds = crowd(state, MAX_FIGURES);
  const { happiness } = state.population;
  const festive = festival(state).active > 0;
  const types = homes(state).list.filter((h) => h.count > 0).map((h) => h.type);
  const url = backdrop(types, happiness < 30 ? 'gloomy' : happiness < 55 ? 'mild' : 'bright', festive);
  const speaker = talk && talk.index < kinds.length ? talk : null;
  const say = (index: number) => {
    audio.play('tap');
    setTalk({ index, text: voice(game.getState(), index + Math.floor(game.getState().time / 5)) });
  };
  return (
    <section className={s.village} aria-label={`Dorfplatz mit ${types.map((t) => BUILDING_MAP[t].name).join(', ') || 'Zelten'}`}>
      <img src={url} className={s.backdrop} width={BACKDROP_WIDTH * 2} height={BACKDROP_HEIGHT * 2} alt="" draggable={false} />
      {kinds.map((kind, i) => <Villager key={i} kind={kind} index={i} count={kinds.length} festive={festive} talking={speaker?.index === i} onTalk={say} />)}
      <p className={s.bubble} role="status" data-open={speaker !== null}>
        {speaker ? <><b>{nameOf(kinds[speaker.index]!)}</b> {speaker.text}</> : null}
      </p>
    </section>
  );
}

const Villager = memo(function Villager({ kind, index, count, festive, talking, onTalk }: {
  kind: FigureKind; index: number; count: number; festive: boolean; talking: boolean; onTalk: (index: number) => void;
}) {
  // Der goldene Schnitt verteilt beliebig viele Figuren gleichmäßig über die Breite.
  const across = count <= 3 ? 0.3 + index * 0.2 : (index * 0.618 + 0.12) % 1;
  const depth = noise(index, 3, 7);
  const walks = !talking && index % 3 !== 1;
  const style = {
    left: `calc(${(4 + across * 92).toFixed(1)}% - 22px)`, top: 80 + Math.round(depth * 26) * 2, zIndex: 1 + Math.round(depth * 26),
    '--walk': `${(across > 0.6 ? -1 : 1) * (24 + Math.round(noise(index, 1, 2) * 26))}px`, '--face': across > 0.6 ? -1 : 1,
    '--time': `${(9 + noise(index, 2, 4) * 8).toFixed(1)}s`, '--delay': `${(-noise(index, 5, 1) * 12).toFixed(1)}s`,
  } as CSSProperties;
  return (
    <button type="button" className={`${s.villager} ${walks ? s.walking : ''} ${festive ? s.dancing : ''}`} style={style} data-talking={talking} aria-label={`${nameOf(kind)} ansprechen`} onClick={() => onTalk(index)}>
      <Figure kind={kind} scale={2} walk={walks} />
    </button>
  );
});
