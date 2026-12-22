import type { IllustrationId } from '../game/types';
import { COURT_SCENES } from './illustrations/court';
import { releaseSprites } from './illustrations/kit';
import { LAND_SCENES } from './illustrations/land';
import { type PixelRaster, Pix } from './pixel';

export const ILLUSTRATION_WIDTH = 176;
export const ILLUSTRATION_HEIGHT = 96;

/** Bildbeschreibungen, zugleich Verzeichnis aller Motive. */
export const ILLUSTRATION_LABELS: Record<IllustrationId, string> = {
  harvest: 'Bauern mähen im Abendlicht ein goldenes Kornfeld',
  drought: 'Ein Bauer steht mit leerem Eimer auf rissiger, verdorrter Erde',
  merchant: 'Ein fahrender Händler preist an seinem Stand kostbare Waren an',
  craftsmen: 'Handwerker schmieden und sägen im Schein der Esse',
  settlers: 'Siedler ziehen mit einem Planwagen in ein sonniges Tal',
  caravan: 'Eine Kamelkarawane zieht bei Sonnenuntergang durch die Dünen',
  treasure: 'Eine offene Schatztruhe funkelt in einer dunklen Höhle',
  storm: 'Blitz und Regen peitschen über das Dorf',
  festival: 'Das Dorf tanzt unter Lichterketten um ein Freudenfeuer',
  discovery: 'Kundschafter entdecken ein Tal mit einem verfallenen Tempel',
  diplomacy: 'Zwei Gesandte reichen sich unter ihren Bannern die Hand',
  council: 'Der Kronrat berät mit dem Herrscher über einer Landkarte',
  plague: 'Ein Pestdoktor geht mit der Laterne durch eine neblige Gasse',
  feast: 'Eine festliche Tafel voller Speisen in der großen Halle',
  comet: 'Ein leuchtender Komet zieht über den Nachthimmel',
  bandits: 'Vermummte Räuber versperren nachts den Waldweg',
  dragon: 'Ein Drache speit Feuer über den Dächern',
  magic: 'Eine Magierin öffnet im Steinkreis ein leuchtendes Portal',
  ship: 'Ein stolzes Handelsschiff läuft am Leuchtturm vorbei ein',
  castle: 'Eine Burg thront im Morgenlicht auf ihrem Felsen',
  battle: 'Zwei Heere prallen unter wehenden Bannern aufeinander',
  dynasty: 'Ein alternder Herrscher krönt vor dem Thron seine Erbin',
};
export const ILLUSTRATION_IDS = Object.keys(ILLUSTRATION_LABELS) as IllustrationId[];

const SCENES = { ...LAND_SCENES, ...COURT_SCENES };
const cache = new Map<IllustrationId, PixelRaster>();

/** Zeichnet das Motiv (rein rechnerisch, ohne DOM) und merkt es sich. */
export function illustrationRaster(id: IllustrationId): PixelRaster {
  const hit = cache.get(id);
  if (hit) return hit;
  const p = new Pix(ILLUSTRATION_WIDTH, ILLUSTRATION_HEIGHT);
  const scene = SCENES[id] ?? LAND_SCENES.castle!;
  scene(p);
  releaseSprites();
  cache.set(id, p);
  return p;
}
