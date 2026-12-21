import type { AgeIndex, BuildingTypeId, Cost, RecipeDef, RecipeId, Requirement } from '../types';

const tech = (id: string): Requirement[] => [{ metric: `tech.${id}`, min: 1 }];

const c = (
  id: RecipeId, name: string, building: BuildingTypeId, duration: number, inputs: Cost, outputs: Cost,
  age: AgeIndex = 0, requires?: Requirement[],
): RecipeDef => ({ id, name, building, duration, inputs, outputs, age, ...(requires ? { requires } : {}) });

/** Mengen gelten je Durchlauf auf Gebäudestufe 1 bei voller Besetzung. */
export const RECIPES: readonly RecipeDef[] = [
  // ── Rohstoffe ──
  c('wood', 'Holz schlagen', 'lumberjack', 6, {}, { wood: 3 }),
  c('charcoal', 'Holzkohle meilern', 'lumberjack', 15, { wood: 10 }, { coal: 3 }, 2, tech('charcoal')),
  c('stone', 'Stein brechen', 'quarry', 8, {}, { stone: 3 }),
  c('marble_block', 'Marmor schneiden', 'quarry', 40, {}, { marble: 1 }, 3, tech('marble_cutting')),
  c('vegetables', 'Gemüse anbauen', 'farm', 10, { water: 1 }, { food: 6 }),
  c('grain', 'Getreide anbauen', 'farm', 10, { water: 1 }, { grain: 6 }, 1),
  c('flax', 'Flachs anbauen', 'farm', 12, { water: 1 }, { fiber: 4 }, 1, tech('flax')),
  c('hunt', 'Wild jagen', 'hunter', 12, {}, { food: 5 }),
  c('hunt_hides', 'Pelztiere jagen', 'hunter', 14, {}, { hides: 1.5, food: 2 }, 2),
  c('fish', 'Fischen', 'fisher', 10, {}, { food: 5 }),
  c('sand', 'Sand sieben', 'fisher', 12, {}, { sand: 3 }, 3),
  c('iron_ore', 'Eisenerz fördern', 'mine', 12, {}, { iron_ore: 3 }, 2),
  c('coal', 'Kohle fördern', 'mine', 12, {}, { coal: 4 }, 2),
  c('copper_ore', 'Kupfererz fördern', 'mine', 12, {}, { copper_ore: 3 }, 2, tech('copper_mining')),
  c('silver_ore', 'Silbererz fördern', 'mine', 20, { tools: 0.05 }, { silver_ore: 1.5 }, 4, tech('deep_mining')),
  c('gold_ore', 'Golderz fördern', 'mine', 26, { tools: 0.1 }, { gold_ore: 1 }, 4, tech('gold_veins')),
  c('water', 'Wasser schöpfen', 'well', 6, {}, { water: 4 }),
  c('herbs', 'Heilkräuter ziehen', 'herbgarden', 30, { water: 4 }, { rare_herbs: 1 }, 2),
  c('clay', 'Lehm stechen', 'claypit', 8, {}, { clay: 3 }),
  c('cattle', 'Vieh mästen', 'livestock', 20, { grain: 8, water: 4 }, { meat: 5, hides: 2 }, 2),
  c('wool', 'Schafe scheren', 'livestock', 20, { grain: 5, water: 3 }, { fiber: 8, meat: 1 }, 2, tech('sheep_breeding')),
  // ── Verarbeitung ──
  c('planks', 'Bretter sägen', 'sawmill', 10, { wood: 6 }, { planks: 3 }, 1),
  c('bricks', 'Ziegel brennen', 'stonemason', 12, { clay: 6, wood: 2 }, { bricks: 3 }, 1),
  c('stone_blocks', 'Steinziegel hauen', 'stonemason', 12, { stone: 8 }, { bricks: 3 }, 1),
  c('iron', 'Eisen schmelzen', 'smelter', 16, { iron_ore: 6, coal: 3 }, { iron: 3 }, 2),
  c('copper', 'Kupfer schmelzen', 'smelter', 16, { copper_ore: 6, coal: 3 }, { copper: 3 }, 2, tech('copper_mining')),
  c('silver', 'Silber schmelzen', 'smelter', 24, { silver_ore: 4, coal: 4 }, { silver: 1.5 }, 4, tech('deep_mining')),
  c('gold_bars', 'Gold schmelzen', 'smelter', 30, { gold_ore: 4, coal: 6 }, { gold_bars: 1.2 }, 4, tech('gold_veins')),
  c('tools', 'Werkzeuge schmieden', 'smithy', 20, { iron: 2, planks: 2 }, { tools: 1.5 }, 2),
  c('weapons', 'Waffen schmieden', 'smithy', 30, { iron: 4, leather: 1, coal: 2 }, { weapons: 1.5 }, 3, tech('weaponsmithing')),
  c('jewelry', 'Schmuck fertigen', 'smithy', 60, { silver: 2, gold_bars: 1, gems: 1 }, { jewelry: 1.5 }, 5, tech('goldsmithing')),
  c('flour', 'Mehl mahlen', 'mill', 10, { grain: 6 }, { flour: 4 }, 2),
  c('bread', 'Brot backen', 'bakery', 14, { flour: 4, water: 2, wood: 1 }, { bread: 4 }, 2),
  c('honey_cakes', 'Festkuchen backen', 'bakery', 20, { flour: 6, meat: 2, water: 3 }, { bread: 9 }, 4, tech('confectionery')),
  c('cloth', 'Stoff weben', 'weaver', 16, { fiber: 6 }, { cloth: 2.5 }, 2),
  c('fine_cloth', 'Feines Tuch weben', 'weaver', 24, { fiber: 8, rare_herbs: 0.3 }, { cloth: 6 }, 4, tech('dyeing')),
  c('leather', 'Leder gerben', 'tannery', 18, { hides: 4, water: 4 }, { leather: 2.5 }, 2),
  c('glass', 'Glas blasen', 'glassworks', 18, { sand: 6, coal: 3 }, { glass: 3 }, 3),
  c('ale', 'Bier brauen', 'tavern', 18, { grain: 5, water: 4 }, { ale: 3 }, 2),
  c('books', 'Bücher kopieren', 'library', 40, { leather: 1, cloth: 1 }, { books: 1 }, 3, tech('bookbinding')),
  c('medicine', 'Tränke brauen', 'healer', 30, { rare_herbs: 1, glass: 0.5, water: 4 }, { medicine: 1.5 }, 3, tech('herbal_medicine')),
  c('transmute_gold', 'Gold transmutieren', 'alchemylab', 60, { copper: 8, essence: 0.2, coal: 6 }, { gold_bars: 4 }, 5),
  c('distill_essence', 'Essenz destillieren', 'alchemylab', 80, { crystals: 1, rare_herbs: 3, glass: 2 }, { essence: 0.8 }, 5, tech('alchemy')),
  c('grow_crystals', 'Kristalle züchten', 'magetower', 80, { gems: 1, essence: 0.2, water: 20 }, { crystals: 1.6 }, 5, tech('arcane_theory')),
  // ── Regionen ──
  c('r_logging', 'Urholz fällen', 'r_deepwood_lodge', 10, {}, { wood: 14, hides: 1 }, 2),
  c('r_herbs', 'Waldkräuter sammeln', 'r_herb_glade', 24, {}, { rare_herbs: 2 }, 2),
  c('r_iron', 'Reiche Eisenader', 'r_iron_mine', 12, {}, { iron_ore: 9, coal: 4 }, 2),
  c('r_marble', 'Marmor brechen', 'r_marble_quarry', 24, {}, { marble: 2 }, 3),
  c('r_harvest', 'Großernte', 'r_grand_farm', 12, {}, { grain: 16, food: 8 }, 2),
  c('r_wine', 'Obst und Fasern', 'r_vineyard', 16, {}, { fiber: 9, ale: 2 }, 3),
  c('r_fishery', 'Hochseefang', 'r_harbor', 12, {}, { food: 18, sand: 4 }, 3),
  c('r_salting', 'Pökelfleisch', 'r_saltworks', 18, { food: 6 }, { meat: 9 }, 3),
  c('r_glass', 'Wüstenglas', 'r_glass_kiln', 18, { coal: 2 }, { glass: 5, sand: 3 }, 4),
  c('r_gems', 'Edelsteine schürfen', 'r_gem_mine', 45, { tools: 0.1 }, { gems: 1 }, 4),
  c('r_dig', 'Artefakte ausgraben', 'r_excavation', 90, { tools: 0.2, food: 10 }, { artifacts: 0.5 }, 5),
  c('r_study', 'Inschriften kopieren', 'r_relic_vault', 50, { leather: 1 }, { books: 2.5 }, 5),
  c('r_furs', 'Pelzhandel', 'r_fur_post', 18, {}, { hides: 7, meat: 3 }, 4),
  c('r_silver', 'Nordsilber fördern', 'r_silver_mine', 20, {}, { silver_ore: 4 }, 4),
  c('r_crystals', 'Kristalle ernten', 'r_crystal_grotto', 60, {}, { crystals: 1 }, 5),
  c('r_essence', 'Essenz schöpfen', 'r_essence_spring', 75, {}, { essence: 0.7 }, 5),
];

export const RECIPE_MAP: Record<RecipeId, RecipeDef> = Object.fromEntries(RECIPES.map((d) => [d.id, d]));
