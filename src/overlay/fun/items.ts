/**
 * What a `!loot` drop *is*: bases, affixes and uniques, rolled the way Path of
 * Exile 2 rolls them. A magic item gets at most one prefix and one suffix and
 * is named after them; a rare gets three to six with at most three of each and
 * a random two-word name. Item level gates which tiers can roll, and the best
 * tier drives the level requirement, so a high roll reads as a better item.
 *
 * Every string here is author-written. Affix names and stat lines are made up
 * in the game's style, not copied from its tables; the few joke mods keep it
 * from passing for a real drop.
 */

export type Tag =
  | "weapon"
  | "caster"
  | "armour"
  | "jewellery"
  | "ar"
  | "ev"
  | "es"
  | "boots"
  | "gloves"
  | "helmet";

/** [lowest item level it can roll at, affix name, stat line with {lo-hi} ranges] — worst first */
export type Tier = readonly [ilvl: number, name: string, text: string];

export type ModGroup = {
  id: string;
  affix: "prefix" | "suffix";
  /** rolls on a base that has any of these */
  tags: readonly Tag[];
  /** relative weight; 10 is ordinary, the joke lines are rarer */
  weight?: number;
  tiers: readonly Tier[];
};

type PropValue = string | number | readonly [number, number];
/** [label, value, quality scales it] */
type PropDef = readonly [label: string, value: PropValue, scales?: boolean];

export type Base = {
  name: string;
  cls: string;
  tags: readonly Tag[];
  level: number;
  attr?: "Str" | "Dex" | "Int";
  props: readonly PropDef[];
  implicit?: string;
};

export const BASES: readonly Base[] = [
  { name: "Rusted Sword", cls: "One Hand Sword", tags: ["weapon"], level: 1, attr: "Str", props: [["Physical Damage", [6, 10], true], ["Critical Hit Chance", "5.00%"], ["Attacks per Second", "1.55"]] },
  { name: "Crude Bow", cls: "Bow", tags: ["weapon"], level: 1, attr: "Dex", props: [["Physical Damage", [7, 13], true], ["Critical Hit Chance", "5.00%"], ["Attacks per Second", "1.20"]] },
  { name: "Stone Hammer", cls: "Two Hand Mace", tags: ["weapon"], level: 4, attr: "Str", props: [["Physical Damage", [13, 20], true], ["Critical Hit Chance", "5.00%"], ["Attacks per Second", "1.10"]] },
  { name: "Driftwood Wand", cls: "Wand", tags: ["caster"], level: 1, attr: "Int", props: [], implicit: "Grants Skill: Level {1-4} Spark of Doubt" },
  { name: "Twig Focus", cls: "Focus", tags: ["caster", "es"], level: 3, attr: "Int", props: [["Energy Shield", 12, true]] },
  { name: "Plate Vest", cls: "Body Armour", tags: ["armour", "ar"], level: 1, attr: "Str", props: [["Armour", 45, true]] },
  { name: "Simple Robe", cls: "Body Armour", tags: ["armour", "es"], level: 1, attr: "Int", props: [["Energy Shield", 28, true]] },
  { name: "Wooden Buckler", cls: "Buckler", tags: ["armour", "ev"], level: 2, attr: "Dex", props: [["Block Chance", "20%"], ["Evasion Rating", 16, true]] },
  { name: "Rawhide Boots", cls: "Boots", tags: ["armour", "ev", "boots"], level: 1, attr: "Dex", props: [["Evasion Rating", 20, true]] },
  { name: "Goathide Gloves", cls: "Gloves", tags: ["armour", "ev", "gloves"], level: 1, attr: "Dex", props: [["Evasion Rating", 15, true]] },
  { name: "Linen Hood", cls: "Helmet", tags: ["armour", "es", "helmet"], level: 1, attr: "Int", props: [["Energy Shield", 14, true]] },
  { name: "Iron Ring", cls: "Ring", tags: ["jewellery"], level: 1, props: [], implicit: "Adds 1 to {3-4} Physical Damage to Attacks" },
  { name: "Coral Amulet", cls: "Amulet", tags: ["jewellery"], level: 1, props: [], implicit: "+{2-4} Life Regeneration per second" },
  { name: "Leather Belt", cls: "Belt", tags: ["jewellery"], level: 1, props: [["Charm Slots", 1]], implicit: "+{25-40} to maximum Life" },
];

export const MOD_GROUPS: readonly ModGroup[] = [
  // ── prefixes ──
  { id: "physPct", affix: "prefix", tags: ["weapon"], tiers: [[1, "Heavy", "{15-24}% increased Physical Damage"], [22, "Serrated", "{25-39}% increased Physical Damage"], [46, "Vicious", "{40-59}% increased Physical Damage"], [72, "Merciless", "{60-79}% increased Physical Damage"]] },
  { id: "physFlat", affix: "prefix", tags: ["weapon"], tiers: [[1, "Glinting", "Adds {1-2} to {3-5} Physical Damage"], [28, "Burnished", "Adds {4-6} to {8-11} Physical Damage"], [58, "Tempered", "Adds {8-11} to {14-19} Physical Damage"]] },
  { id: "fireFlat", affix: "prefix", tags: ["weapon"], tiers: [[1, "Heated", "Adds {2-3} to {4-6} Fire Damage"], [30, "Smouldering", "Adds {7-10} to {12-17} Fire Damage"], [62, "Blistering", "Adds {14-19} to {24-32} Fire Damage"]] },
  { id: "lightFlat", affix: "prefix", tags: ["weapon"], tiers: [[1, "Humming", "Adds 1 to {6-9} Lightning Damage"], [32, "Crackling", "Adds {1-3} to {20-28} Lightning Damage"], [64, "Arcing", "Adds {2-4} to {40-54} Lightning Damage"]] },
  { id: "spellPct", affix: "prefix", tags: ["caster"], tiers: [[1, "Apprentice's", "{10-19}% increased Spell Damage"], [24, "Adept's", "{20-34}% increased Spell Damage"], [50, "Mage's", "{35-54}% increased Spell Damage"], [76, "Archmage's", "{55-74}% increased Spell Damage"]] },
  { id: "spellLvl", affix: "prefix", tags: ["caster"], weight: 4, tiers: [[40, "Sage's", "+1 to Level of all Spell Skills"], [78, "Exalter's", "+2 to Level of all Spell Skills"]] },
  { id: "life", affix: "prefix", tags: ["armour", "jewellery"], tiers: [[1, "Hale", "+{10-19} to maximum Life"], [18, "Healthy", "+{20-34} to maximum Life"], [44, "Sanguine", "+{35-59} to maximum Life"], [70, "Stalwart", "+{60-84} to maximum Life"]] },
  { id: "mana", affix: "prefix", tags: ["caster", "jewellery", "es"], tiers: [[1, "Beryl", "+{10-19} to maximum Mana"], [22, "Cobalt", "+{20-39} to maximum Mana"], [52, "Azure", "+{40-64} to maximum Mana"]] },
  { id: "arPct", affix: "prefix", tags: ["ar"], tiers: [[1, "Reinforced", "{15-26}% increased Armour"], [30, "Layered", "{27-42}% increased Armour"], [60, "Bastion's", "{43-64}% increased Armour"]] },
  { id: "evPct", affix: "prefix", tags: ["ev"], tiers: [[1, "Shade's", "{15-26}% increased Evasion Rating"], [30, "Ghost's", "{27-42}% increased Evasion Rating"], [60, "Phantom's", "{43-64}% increased Evasion Rating"]] },
  { id: "esPct", affix: "prefix", tags: ["es"], tiers: [[1, "Shimmering", "{15-26}% increased Energy Shield"], [30, "Glimmering", "{27-42}% increased Energy Shield"], [60, "Radiant", "{43-64}% increased Energy Shield"]] },
  { id: "move", affix: "prefix", tags: ["boots"], tiers: [[1, "Runner's", "10% increased Movement Speed"], [33, "Sprinter's", "20% increased Movement Speed"], [65, "Gale's", "30% increased Movement Speed"]] },
  { id: "lurkers", affix: "prefix", tags: ["weapon", "caster", "armour", "jewellery"], weight: 2, tiers: [[1, "Lurking", "+{1-3} to maximum Lurkers"], [50, "Unseen", "+{4-9} to maximum Lurkers"]] },
  { id: "chat", affix: "prefix", tags: ["weapon", "caster", "armour", "jewellery"], weight: 2, tiers: [[1, "Chatty", "{10-30}% increased Chat Activity"], [50, "Raucous", "{31-80}% increased Chat Activity"]] },

  // ── suffixes ──
  { id: "str", affix: "suffix", tags: ["weapon", "armour", "jewellery"], tiers: [[1, "of the Brute", "+{5-12} to Strength"], [26, "of the Wrestler", "+{13-22} to Strength"], [54, "of the Titan", "+{23-33} to Strength"]] },
  { id: "dex", affix: "suffix", tags: ["weapon", "armour", "jewellery"], tiers: [[1, "of the Mongoose", "+{5-12} to Dexterity"], [26, "of the Falcon", "+{13-22} to Dexterity"], [54, "of the Panther", "+{23-33} to Dexterity"]] },
  { id: "int", affix: "suffix", tags: ["caster", "armour", "jewellery"], tiers: [[1, "of the Pupil", "+{5-12} to Intelligence"], [26, "of the Scholar", "+{13-22} to Intelligence"], [54, "of the Sage", "+{23-33} to Intelligence"]] },
  { id: "fireRes", affix: "suffix", tags: ["armour", "jewellery"], tiers: [[1, "of Embers", "+{6-15}% to Fire Resistance"], [24, "of Cinders", "+{16-25}% to Fire Resistance"], [56, "of the Kiln", "+{26-35}% to Fire Resistance"]] },
  { id: "coldRes", affix: "suffix", tags: ["armour", "jewellery"], tiers: [[1, "of Frost", "+{6-15}% to Cold Resistance"], [24, "of Rime", "+{16-25}% to Cold Resistance"], [56, "of the Glacier", "+{26-35}% to Cold Resistance"]] },
  { id: "lightRes", affix: "suffix", tags: ["armour", "jewellery"], tiers: [[1, "of Sparks", "+{6-15}% to Lightning Resistance"], [24, "of Static", "+{16-25}% to Lightning Resistance"], [56, "of the Storm", "+{26-35}% to Lightning Resistance"]] },
  { id: "chaosRes", affix: "suffix", tags: ["armour", "jewellery"], weight: 5, tiers: [[16, "of the Swamp", "+{4-11}% to Chaos Resistance"], [48, "of Ruin", "+{12-19}% to Chaos Resistance"]] },
  { id: "atkSpeed", affix: "suffix", tags: ["weapon", "gloves"], tiers: [[1, "of Skill", "{5-7}% increased Attack Speed"], [30, "of Ease", "{8-10}% increased Attack Speed"], [60, "of Mastery", "{11-13}% increased Attack Speed"]] },
  { id: "crit", affix: "suffix", tags: ["weapon"], tiers: [[1, "of Needling", "+{1.0-1.5}% to Critical Hit Chance"], [36, "of Piercing", "+{1.6-2.5}% to Critical Hit Chance"], [66, "of Rupturing", "+{2.6-3.5}% to Critical Hit Chance"]] },
  { id: "castSpeed", affix: "suffix", tags: ["caster", "jewellery"], tiers: [[1, "of Talent", "{9-12}% increased Cast Speed"], [34, "of Nimbleness", "{13-18}% increased Cast Speed"], [64, "of Expertise", "{19-24}% increased Cast Speed"]] },
  { id: "regen", affix: "suffix", tags: ["armour", "jewellery"], tiers: [[1, "of the Newt", "{1.0-2.0} Life Regeneration per second"], [30, "of the Lizard", "{2.1-4.0} Life Regeneration per second"], [60, "of the Troll", "{4.1-7.0} Life Regeneration per second"]] },
  { id: "manaRegen", affix: "suffix", tags: ["caster", "jewellery"], tiers: [[1, "of Excitement", "{10-19}% increased Mana Regeneration Rate"], [40, "of Joy", "{20-39}% increased Mana Regeneration Rate"]] },
  { id: "rarity", affix: "suffix", tags: ["jewellery", "boots", "gloves", "helmet"], weight: 6, tiers: [[1, "of Plunder", "{6-10}% increased Rarity of Items found"], [38, "of Raiding", "{11-17}% increased Rarity of Items found"], [70, "of Archaeology", "{18-25}% increased Rarity of Items found"]] },
  { id: "backseat", affix: "suffix", tags: ["weapon", "caster", "armour", "jewellery"], weight: 2, tiers: [[1, "of the Backseat", "{10-25}% reduced Backseating taken"], [50, "of the Couch", "{26-50}% reduced Backseating taken"]] },
  { id: "maps", affix: "suffix", tags: ["weapon", "caster", "armour", "jewellery"], weight: 2, tiers: [[1, "of One More Map", "+1 to One More Map"], [60, "of Sunrise", "+{2-3} to One More Map"]] },
];

export type Unique = {
  name: string;
  base: string;
  level: number;
  mods: readonly string[];
  flavour: readonly string[];
};

/** Made up — real uniques would read as a real drop and start a "did he get that?!" in chat. */
export const UNIQUES: readonly Unique[] = [
  { name: "The Streamer's Regret", base: "Leather Belt", level: 24, mods: ["+{30-45} to maximum Life", "+{10-20}% to Fire Resistance", "Your stream runs {2-4} hours over"], flavour: ["\"Just one more map,\"", "he said, at midnight."] },
  { name: "Lurker's Embrace", base: "Simple Robe", level: 18, mods: ["+{40-60} to maximum Energy Shield", "{20-30}% increased Stealth", "You cannot be Seen by Chat", "+{3-9} to maximum Lurkers"], flavour: ["Always watching.", "Never typing."] },
  { name: "Chat's Favourite Mistake", base: "Iron Ring", level: 30, mods: ["Adds {2-4} to {8-12} Fire Damage to Attacks", "+{10-16}% to all Elemental Resistances", "Chat chooses your passive points"], flavour: ["Twelve people said \"trust me\"."] },
  { name: "The Backseat Driver", base: "Rawhide Boots", level: 22, mods: ["{20-25}% increased Movement Speed", "+{15-25} to Dexterity", "Takes directions from {20-50} strangers"], flavour: ["Left. No, the other left."] },
  { name: "Last Portal Home", base: "Coral Amulet", level: 40, mods: ["+{20-30} to Intelligence", "{8-12}% increased Cast Speed", "Your last Portal always opens"], flavour: ["Some promises are kept", "at one health."] },
  { name: "Moonlit Promise", base: "Twig Focus", level: 35, mods: ["{40-60}% increased Spell Damage", "+1 to Level of all Spell Skills", "{10-15}% increased Light Radius at night"], flavour: ["Under a full moon,", "chat grows bold."] },
  { name: "Six Hours Unslept", base: "Linen Hood", level: 28, mods: ["+{30-50} to maximum Energy Shield", "{20-30}% increased Cast Speed", "{30-40}% reduced Sleep"], flavour: ["The sun rose.", "The run did not end."] },
  { name: "Hydrate or Perish", base: "Goathide Gloves", level: 20, mods: ["{10-15}% increased Attack Speed", "+{5-10}% to Cold Resistance", "Regenerate {2-4}% Life/s while Hydrated"], flavour: ["Drink water.", "The boss will wait."] },
];

/** Normal drops that aren't gear. */
export const ODDITIES: readonly { name: string; cls: string; props: readonly PropDef[]; desc: readonly string[] }[] = [
  { name: "Slightly Damp Boots", cls: "Boots", props: [["Evasion Rating", 4]], desc: ["Squelch."] },
  { name: "Half a Sandwich", cls: "Consumable", props: [], desc: ["Someone took a bite.", "It was you."] },
  { name: "Someone Else's Flask", cls: "Life Flask", props: [["Recovers 12 Life over", "3.00 Seconds"], ["Consumes 10 of 60", "Charges"]], desc: ["Finders keepers."] },
  { name: "Broken Waystone", cls: "Waystone", props: [["Waystone Tier", 0]], desc: ["It goes nowhere. Slowly."] },
  { name: "Vendor Trash", cls: "Miscellaneous", props: [], desc: ["Sells for one shard of nothing."] },
  { name: "A Very Normal Stick", cls: "Quarterstaff", props: [["Physical Damage", "1-2"], ["Attacks per Second", "1.00"]], desc: ["It is a stick."] },
];

/** [name, stack size, what it does] — the help text is ours, not the game's. */
export const CURRENCY: readonly (readonly [string, number, string])[] = [
  ["Scroll of Wisdom", 40, "Reveals what an item really is"],
  ["Scroll of Wisdom", 40, "Reveals what an item really is"],
  ["Orb of Transmutation", 40, "Turns a normal item magic"],
  ["Orb of Augmentation", 30, "Adds a modifier to a magic item"],
  ["Regal Orb", 20, "Turns a magic item rare"],
  ["Exalted Orb", 20, "Adds a modifier to a rare item"],
  ["Chaos Orb", 20, "Swaps a modifier on a rare item"],
  ["Orb of Annulment", 20, "Removes a modifier. Any of them."],
  ["Vaal Orb", 20, "Corrupts an item. Good luck."],
  ["Divine Orb", 20, "Rerolls the numbers on an item"],
  ["Artificer's Orb", 20, "Adds a socket to an item"],
];

export const RARE_A = [
  "Doom", "Gale", "Rune", "Woe", "Storm", "Grim", "Moon", "Dusk", "Hate", "Pandemonium",
  "Behemoth", "Corpse", "Dread", "Eagle", "Empyrean", "Hypnotic", "Vortex",
];
export const RARE_B = [
  "Grasp", "Spiral", "Coil", "Bane", "Song", "Veil", "Knuckle", "Whorl", "Mark", "Shroud",
  "Hold", "Clutch", "Trail", "Stride", "Circle", "Loop", "Cord",
];
