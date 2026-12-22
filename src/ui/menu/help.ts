/** Spielhilfe: die Kernmechaniken mit den tatsächlich geltenden Werten. */
import { BUILD, GATHER, MAP, PRODUCTION, TIME } from '../../game/data/balance';
import { PRESTIGE } from '../../game/data/balance-prestige';
import { AGES } from '../../game/data/ages';
import { percent } from '../../utils/format';

export interface HelpTopic { id: string; icon: string; title: string; lines: string[] }

const list = (values: readonly number[]): string => `${values.slice(0, -1).join(', ')} und ${values[values.length - 1]}`;

export const HELP: readonly HelpTopic[] = [
  { id: 'gather', icon: 'gather:wood', title: 'Selbst anpacken', lines: [
    'Tippe im Reich auf Bäume, Felsen und Sträucher. Jeder Handgriff bringt sofort Waren, ab und zu gelingt ein Glückstreffer.',
    'Besseres Werkzeug macht jeden Griff ergiebiger.',
    `Bleibst du dran, füllt sich dein Eifer. Ist er voll, beginnt der Fleißrausch: ${GATHER.rushDuration} Sekunden lang bringt jeder Griff das ${GATHER.rushMultiplier === 2 ? 'Doppelte' : `${GATHER.rushMultiplier}-Fache`}.`,
  ] },
  { id: 'build', icon: 'ui:hammer', title: 'Bauen und ausbauen', lines: [
    `Ein Bautrupp errichtet ein Gebäude nach dem anderen. Weitere Trupps bekommst du mit Rathausstufe ${list(BUILD.slotTownhallLevels)}.`,
    'Tippe auf eine Baustelle, um mitzuhelfen. Das verkürzt die Bauzeit.',
    `Liegt ein Betrieb an einer Straße, arbeitet er ${percent(MAP.roadBonus)} besser. Holzfäller mögen Wald, Steinbrüche Fels: Der Ort zählt.`,
    `Beim Abriss bekommst du ${percent(MAP.demolishRefund)} der Kosten zurück.`,
  ] },
  { id: 'work', icon: 'happy:work', title: 'Arbeit und Waren', lines: [
    'Betriebe brauchen Arbeiter. Verteile freie Bewohner unter „Volk“, sonst steht die Werkstatt still.',
    'Viele Betriebe verarbeiten, was andere liefern: Holz wird zu Brettern, Erz zu Eisen, Mehl zu Brot. Fehlt der Nachschub, wartet die ganze Kette.',
    `Feuere Arbeiter an: ${PRODUCTION.cheerDuration} Sekunden lang schaffen sie ${percent(PRODUCTION.cheerBonus)} mehr.`,
  ] },
  { id: 'storage', icon: 'ui:storage', title: 'Lager', lines: [
    'Jede Ware hat eine Lagergrenze. Ist das Lager voll, ruht die Produktion.',
    'Lagerhäuser und neue Zeitalter schaffen Platz. Überschüsse kannst du ab dem Dorfzeitalter auf dem Markt verkaufen.',
  ] },
  { id: 'people', icon: 'ui:happiness', title: 'Volk und Zufriedenheit', lines: [
    'Wohnhäuser schaffen Platz für Zuzügler. Alle brauchen Nahrung und Wasser.',
    `Zufriedene Leute arbeiten besser: Bei bester Stimmung sind es ${percent(PRODUCTION.happinessMin + PRODUCTION.happinessSpan)} Leistung, bei schlechtester nur ${percent(PRODUCTION.happinessMin)}.`,
    'Steuern füllen die Kasse, drücken aber die Laune. Gasthäuser, Kapellen, Wachtürme und Feste heben sie.',
    'Ab dem Dorfzeitalter wollen Löhne und Unterhalt bezahlt sein.',
  ] },
  { id: 'research', icon: 'nav:research', title: 'Forschung und Talente', lines: [
    'Mit der Bibliothek beginnt die Forschung. Neue Techniken öffnen Gebäude und verbessern dein Reich dauerhaft.',
    'Jedes Königreichslevel bringt einen Talentpunkt. Damit legst du fest, wofür du als Herrscher stehst.',
  ] },
  { id: 'world', icon: 'nav:map', title: 'Die weite Welt', lines: [
    'Ab dem Mittelalter erkundest du fremde Regionen. Erschlossene Regionen liefern seltene Waren und Boni.',
    'Nachbarreiche wollen Geschenke, Verträge und manchmal Tribut. Truppen aus der Kaserne schützen dich vor Überfällen und gehen auf Feldzug.',
  ] },
  { id: 'ages', icon: 'ui:crown', title: 'Zeitalter und Dynastien', lines: [
    'Tippe oben auf die Krone: Dort siehst du, was zum nächsten Zeitalter fehlt.',
    `Ab dem Zeitalter „${AGES[PRESTIGE.minAge]!.name}“ kannst du eine neue Dynastie gründen. Das Reich beginnt von vorn, deine Vermächtnispunkte und Errungenschaften bleiben.`,
  ] },
  { id: 'offline', icon: 'ui:offline', title: 'Wenn du nicht da bist', lines: [
    `Dein Reich arbeitet bis zu ${TIME.offlineCapHours} Stunden ohne dich weiter, mit denselben Regeln wie beim Spielen. Forschung, Talente und Vermächtnisse verlängern diese Zeit.`,
    'Volle Lager bremsen auch dann. Schaffe vor dem Schließen Platz und plane lange Bauten.',
    'Gesichert wird von selbst, direkt auf deinem Gerät. Ein Export schützt dich zusätzlich.',
    'Safari kann Reiche löschen, die du über eine Woche nicht besuchst. Als App auf dem Home-Bildschirm bleiben sie erhalten.',
  ] },
];
