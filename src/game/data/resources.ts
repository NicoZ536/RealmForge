import type { ResourceCategory, ResourceDef, ResourceId } from '../types';

const r = (
  id: ResourceId, name: string, category: ResourceCategory, rarity: ResourceDef['rarity'], age: ResourceDef['age'],
  baseValue: number, storageFactor: number, description: string, uses: string[], tradable = true,
): ResourceDef => ({ id, name, description, category, rarity, baseValue, storageFactor, tradable, uses, age });

export const RESOURCES: readonly ResourceDef[] = [
  // Grundstoffe
  r('gold', 'Gold', 'basic', 'common', 0, 1, 1, 'Die Münze des Reiches. Fließt aus Steuern, Handel und Aufträgen.', ['Bauvorhaben', 'Löhne', 'Forschung', 'Diplomatie'], false),
  r('wood', 'Holz', 'basic', 'common', 0, 1, 1, 'Frisch geschlagenes Rundholz aus den Wäldern des Tals.', ['Bauvorhaben']),
  r('stone', 'Stein', 'basic', 'common', 0, 1.5, 1, 'Grob behauener Bruchstein für Mauern und Fundamente.', ['Bauvorhaben']),
  r('food', 'Nahrung', 'basic', 'common', 0, 1, 1.2, 'Gemüse, Fisch und Wild. Jeder Bewohner isst täglich davon.', ['Versorgung des Volkes', 'Feldzüge']),
  r('water', 'Wasser', 'basic', 'common', 0, 0.5, 1.2, 'Klares Brunnenwasser für Mensch, Vieh und Handwerk.', ['Versorgung des Volkes']),
  r('grain', 'Getreide', 'basic', 'common', 1, 1, 1, 'Goldener Weizen, bereit für die Mühle.', ['Viehfutter']),
  r('clay', 'Lehm', 'basic', 'common', 0, 1.5, 1, 'Schwerer, formbarer Lehm vom Flussufer.', ['Bauvorhaben']),
  r('fiber', 'Fasern', 'basic', 'common', 1, 1.5, 1, 'Flachs und Hanf, geröstet und gehechelt.', ['Textilien']),
  // Rohstoffe
  r('iron_ore', 'Eisenerz', 'raw', 'common', 2, 4, 1, 'Rötliches Erz aus den Stollen am Berghang.', ['Verhüttung']),
  r('copper_ore', 'Kupfererz', 'raw', 'common', 2, 4, 1, 'Grünlich schimmerndes Erz.', ['Verhüttung']),
  r('coal', 'Kohle', 'raw', 'common', 2, 3, 1, 'Brennstoff für jeden Ofen, der heißer als ein Herd sein soll.', ['Brennstoff']),
  r('sand', 'Sand', 'raw', 'common', 3, 2, 1, 'Feiner Quarzsand für die Glashütte.', ['Glasherstellung']),
  r('hides', 'Häute', 'raw', 'common', 2, 4, 0.8, 'Rohe Tierhäute von Jagd und Viehhof.', ['Gerberei']),
  r('silver_ore', 'Silbererz', 'raw', 'uncommon', 4, 12, 0.6, 'Schweres, bleiches Erz aus tiefen Adern.', ['Verhüttung']),
  r('gold_ore', 'Golderz', 'raw', 'rare', 4, 22, 0.5, 'Quarz mit feinen Goldfäden.', ['Verhüttung']),
  // Verarbeitet
  r('planks', 'Bretter', 'processed', 'common', 1, 4, 1.2, 'Gesägte, getrocknete Bretter.', ['Bauvorhaben']),
  r('bricks', 'Ziegel', 'processed', 'common', 1, 5, 1.2, 'Gebrannte Ziegel aus Lehm und Stein.', ['Bauvorhaben']),
  r('flour', 'Mehl', 'processed', 'common', 2, 3, 1, 'Fein gemahlenes Mehl.', ['Backwaren']),
  r('bread', 'Brot', 'processed', 'common', 2, 7, 1, 'Duftendes Brot. Bewohner essen es besonders gern.', ['Bessere Verpflegung']),
  r('meat', 'Fleisch', 'processed', 'common', 2, 6, 1, 'Geräuchert und gepökelt.', ['Bessere Verpflegung']),
  r('ale', 'Bier', 'processed', 'common', 2, 8, 0.8, 'Süffiges Dunkelbier aus dem Gasthaus.', ['Feste', 'Handel']),
  r('cloth', 'Stoff', 'processed', 'common', 2, 10, 0.8, 'Gewebtes Tuch in warmen Farben.', ['Bauvorhaben', 'Truppen']),
  r('leather', 'Leder', 'processed', 'uncommon', 2, 14, 0.8, 'Gegerbtes, robustes Leder.', ['Ausrüstung']),
  r('iron', 'Eisen', 'processed', 'uncommon', 2, 14, 0.8, 'Geschmiedete Eisenbarren.', ['Bauvorhaben', 'Schmiede']),
  r('copper', 'Kupfer', 'processed', 'uncommon', 2, 14, 0.8, 'Rötlich glänzende Kupferbarren.', ['Dächer', 'Instrumente']),
  r('tools', 'Werkzeuge', 'processed', 'uncommon', 2, 40, 0.6, 'Hämmer, Sägen und Zangen. Ohne sie steht jede Baustelle still.', ['Bauvorhaben', 'Ausbildung']),
  r('glass', 'Glas', 'processed', 'uncommon', 3, 16, 0.6, 'Klares Fensterglas aus Sand und Kohlenglut.', ['Bauvorhaben', 'Instrumente']),
  r('weapons', 'Waffen', 'processed', 'uncommon', 3, 75, 0.4, 'Schwerter, Speere und Bögen für die Garnison.', ['Truppen', 'Ausrüstung']),
  r('books', 'Bücher', 'processed', 'rare', 3, 60, 0.4, 'Handgeschriebene Folianten voller Wissen.', ['Forschung']),
  r('medicine', 'Heiltränke', 'processed', 'rare', 3, 50, 0.4, 'Kräuterauszüge gegen Fieber und Wunden.', ['Feldzüge', 'Ereignisse']),
  r('brocade', 'Goldbrokat', 'processed', 'epic', 6, 160, 0.4, 'Tuch aus Gold und Geduld. Ein Umhang wiegt so viel wie ein Kalb.', ['Residenzen', 'Luxushandel']),
  // Selten
  r('marble', 'Marmor', 'rare', 'rare', 3, 42, 1, 'Weiß geäderter Marmor aus dem Gebirge.', ['Prachtbauten']),
  r('silver', 'Silber', 'rare', 'rare', 4, 65, 0.8, 'Barren aus reinem Silber.', ['Schmuck', 'Prachtbauten']),
  r('gold_bars', 'Goldbarren', 'rare', 'epic', 4, 130, 0.6, 'Geprägt mit dem Siegel der Krone.', ['Prachtbauten', 'Schmuck']),
  r('gems', 'Edelsteine', 'rare', 'epic', 4, 150, 0.5, 'Rubine und Saphire aus fernen Minen.', ['Schmuck', 'Magie']),
  r('rare_herbs', 'Seltene Kräuter', 'rare', 'rare', 2, 36, 0.8, 'Mondblatt und Silberfarn, nachts gepflückt.', ['Heilkunst', 'Alchemie']),
  r('jewelry', 'Schmuck', 'rare', 'epic', 5, 340, 0.4, 'Meisterstücke der königlichen Goldschmiede.', ['Luxushandel', 'Diplomatie']),
  r('crystals', 'Kristalle', 'rare', 'epic', 5, 220, 0.5, 'Sie summen leise, wenn man das Ohr anlegt.', ['Magie', 'Weltwunder']),
  r('essence', 'Magische Essenzen', 'rare', 'legendary', 5, 360, 0.4, 'Verdichtetes Licht aus dem Magischen Hochland.', ['Magie', 'Weltwunder']),
  r('artifacts', 'Antike Artefakte', 'rare', 'legendary', 5, 600, 0.3, 'Zeugnisse eines vergessenen Reiches.', ['Forschung', 'Weltwunder']),
  r('regalia', 'Reichsinsignien', 'rare', 'legendary', 6, 1500, 0.2, 'Krone, Zepter und Mantel. Wer sie sieht, senkt von selbst die Stimme.', ['Ruhmesprojekte', 'Luxushandel']),
];

export const RESOURCE_MAP = Object.fromEntries(RESOURCES.map((d) => [d.id, d])) as Record<ResourceId, ResourceDef>;
export const RESOURCE_IDS: readonly ResourceId[] = RESOURCES.map((d) => d.id);

export const CATEGORY_NAMES: Record<ResourceCategory, string> = {
  basic: 'Grundstoffe', raw: 'Rohstoffe', processed: 'Verarbeitete Waren', rare: 'Seltene Güter',
};
export const RARITY_NAMES: Record<ResourceDef['rarity'], string> = {
  common: 'Gewöhnlich', uncommon: 'Ungewöhnlich', rare: 'Selten', epic: 'Episch', legendary: 'Legendär',
};
