import type { IllustrationId } from '../../game/types';

/** Sinnbilder der Technologien, Talente, Vermächtnisse und Erbschaften (Schlüssel aus gfx/icons.ts). */
export const TECH_ICON: Readonly<Record<string, string>> = {
  flax: 'res:fiber', crop_rotation: 'res:grain', sheep_breeding: 'building:livestock', irrigation: 'res:water', heavy_plow: 'prof:farmer', herbal_medicine: 'res:medicine',
  confectionery: 'res:bread', botanical_gardens: 'res:rare_herbs', terrace_farming: 'building:farm', cornucopia: 'gather:food',
  wedge_and_lever: 'gather:stone', open_pits: 'gather:clay', charcoal: 'res:coal', shaft_timbering: 'prof:miner', copper_mining: 'res:copper_ore', blast_furnace: 'building:smelter',
  marble_cutting: 'res:marble', deep_mining: 'res:silver_ore', gold_veins: 'res:gold_ore', crystal_resonance: 'res:crystals', mountain_heart: 'res:gems',
  saw_blades: 'prof:woodcutter', kiln_firing: 'res:bricks', loom: 'building:weaver', toolmaking: 'res:tools', bookbinding: 'res:books', weaponsmithing: 'res:weapons',
  dyeing: 'res:cloth', master_craftsmen: 'prof:craftsman', goldsmithing: 'res:jewelry', manufactory: 'ui:gear', magnum_opus: 'ui:trophy',
  market_law: 'tech:economy', storekeeping: 'ui:storage', coinage: 'happy:taxes', freight_wagons: 'ui:route', banking: 'building:bank', seafaring: 'building:r_harbor',
  merchant_guilds: 'prof:merchant', double_entry: 'ui:queue', letters_of_credit: 'ui:treaty', grand_depots: 'building:warehouse', golden_roads: 'ui:road',
  village_council: 'ui:chat', town_planning: 'ui:home', cartography: 'nav:map', stewardship: 'prof:steward', master_builders: 'ui:builder', relay_riders: 'ui:offline',
  civic_law: 'tech:administration', sacred_architecture: 'building:cathedral', provincial_administration: 'building:townhall', grand_design: 'building:wonder', golden_bull: 'ui:crown',
  watch_fires: 'building:watchtower', formation_training: 'troop:spearman', archery: 'troop:archer', fortification: 'happy:security', supply_lines: 'res:meat', chivalry: 'troop:knight',
  desert_survival: 'ui:expedition', siegecraft: 'ui:sword', battle_magic: 'troop:battlemage', eternal_guard: 'ui:shield',
  writing: 'ui:scroll', arithmetic: 'ui:sort', monastery_schools: 'prof:priest', optics: 'ui:search', scholasticism: 'prof:scholar', printing_press: 'nav:research',
  astronomy: 'building:observatory', runology: 'res:artifacts', arcane_theory: 'building:magetower', alchemy: 'res:essence', philosophers_stone: 'ui:sparkle',
};

export const TALENT_ICON: Readonly<Record<string, string>> = {
  strong_hands: 'talent:diligence', keen_eye: 'ui:search', wood_and_stone: 'gather:wood', master_strike: 'ui:hammer', golden_touch: 'gather:gold', burning_zeal: 'ui:cheer', shining_example: 'ui:star',
  rich_soil: 'gather:food', skilled_trades: 'prof:craftsman', deep_cellars: 'ui:storage', haggler: 'tech:economy', born_builder: 'ui:builder', open_gates: 'nav:kingdom', golden_harvest: 'talent:prosperity',
  curiosity: 'talent:wisdom', mentor: 'prof:scholar', kind_heart: 'ui:happiness', thrifty_scholar: 'ui:coins', silver_tongue: 'ui:chat', strategist: 'ui:shield', long_memory: 'ui:offline',
};

export const PERK_ICON: Readonly<Record<string, string>> = {
  heir_labour: 'happy:work', full_coffers: 'ui:gift', master_plans: 'ui:treaty', nimble_hands: 'ui:builder', second_crew: 'prof:craftsman', old_library: 'res:books', handed_down: 'ui:scroll',
  loyal_families: 'ui:population', trade_seal: 'tech:economy', night_watch: 'ui:moon', grandfathers_axe: 'gather:wood', deep_cellars: 'ui:storage', fair_wages: 'ui:coins', beloved_house: 'ui:happiness',
  old_friends: 'ui:alliance', veteran_guard: 'troop:knight', stewards_oath: 'prof:steward', eternal_chronicle: 'nav:research',
};

export const HERITAGE_ICON: Readonly<Record<string, string>> = {
  pioneers: 'gather:wood', merchant_princes: 'prof:merchant', scholars: 'prof:scholar', master_builders: 'ui:builder', smith_kings: 'prof:smith', peoples_crown: 'ui:crown',
  dragon_banner: 'ui:priority', moonborn: 'ui:moon',
};

/** Szenenbild je Zeitalter. */
export const AGE_ART: readonly IllustrationId[] = ['settlers', 'harvest', 'craftsmen', 'caravan', 'castle', 'magic', 'feast'];
/** Wahrzeichen je Zeitalter für die Zeitleiste. */
export const AGE_ICON: readonly string[] = ['building:tent', 'building:townhall', 'building:smithy', 'building:tradehouse', 'building:castle', 'building:magetower', 'building:wonder'];

/** Weiche Trennstellen, damit lange Namen in schmalen Spalten sauber umbrechen. */
const BREAKS: readonly [string, string][] = [
  ['Dreifelderwirtschaft', 'Dreifelder|wirtschaft'], ['Bewässerungsgräben', 'Bewässerungs|gräben'], ['Heilkräuterkunde', 'Heilkräuter|kunde'], ['Stollenzimmerung', 'Stollen|zimmerung'],
  ['Werkzeugmacherei', 'Werkzeug|macherei'], ['Goldschmiedekunst', 'Goldschmiede|kunst'], ['Provinzverwaltung', 'Provinz|verwaltung'], ['Belagerungskunst', 'Belagerungs|kunst'],
  ['Formationsdrill', 'Formations|drill'], ['Zuckerbäckerei', 'Zucker|bäckerei'], ['Meisterprüfung', 'Meister|prüfung'], ['Terrassenfelder', 'Terrassen|felder'], ['Kupferbergbau', 'Kupfer|bergbau'],
  ['Händlergilden', 'Händler|gilden'], ['Wechselbriefe', 'Wechsel|briefe'], ['Reichsspeicher', 'Reichs|speicher'], ['Sakralbaukunst', 'Sakralbau|kunst'], ['Vorratshaltung', 'Vorrats|haltung'],
  ['Waffenschmiede', 'Waffen|schmiede'], ['Trittwebstuhl', 'Trittweb|stuhl'], ['Klosterschulen', 'Kloster|schulen'], ['Nachschubwege', 'Nachschub|wege'], ['Ritterlichkeit', 'Ritterlich|keit'],
  ['Dorfzeitalter', 'Dorf|zeitalter'], ['Handelszeitalter', 'Handels|zeitalter'], ['Baumeisterblut', 'Baumeister|blut'], ['Feldherrnkunst', 'Feldherrn|kunst'], ['Freundschaften', 'Freund|schaften'], ['Herrscherhaus', 'Herrscher|haus'], ['Buchführung', 'Buch|führung'],
];
export const softBreaks = (name: string): string =>
  BREAKS.reduce((text, [word, split]) => text.replace(word, split.replace('|', '\u00AD')), name);
