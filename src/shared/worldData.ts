import type { MonsterDef, MonumentDef, NpcDef, WorldResourceDef } from "./types";

export const WORLD_SIZE = 64;
export const SPAWN_X = 32;
export const SPAWN_Z = 32;

export interface ZoneLabel {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  color: string;
}

export const WORLD_ZONES: ZoneLabel[] = [
  {
    id: "shiloh",
    name: "Shiloh Courtyard",
    subtitle: "Tabernacle Sanctuary & Pillar of Cloud",
    x: 32,
    z: 29,
    radius: 10,
    color: "#e8c456",
  },
  {
    id: "jacobs_hearth",
    name: "Jacob's Hearth & Fields",
    subtitle: "Lentil Patches, Herbs & Cooking Fire",
    x: 16,
    z: 33,
    radius: 9,
    color: "#d48a34",
  },
  {
    id: "acacia_groves",
    name: "Acacia & Cedar Groves",
    subtitle: "Woodcutting & Elisha's Timber Camp",
    x: 18,
    z: 15,
    radius: 10,
    color: "#6ba347",
  },
  {
    id: "timna_quarry",
    name: "Timna Quarry & Furnace",
    subtitle: "Copper, Iron, Ophir Gold & Bezalel's Anvil",
    x: 49,
    z: 15,
    radius: 10,
    color: "#c26d42",
  },
  {
    id: "jordan_banks",
    name: "Jordan River Banks",
    subtitle: "Fishing Spots & Elisha's Crossing",
    x: 45,
    z: 34,
    radius: 9,
    color: "#3f9cc4",
  },
  {
    id: "valley_of_elah",
    name: "Valley of Elah",
    subtitle: "Brook Stones & Philistine Encampment",
    x: 31,
    z: 51,
    radius: 11,
    color: "#d94f3d",
  },
];

// Determine terrain type cleanly for both 3D mesh generation and walkability
export type TerrainKind = "grass" | "sand" | "road" | "stone" | "water" | "quarry" | "farmland";

export function getRiverCenterX(z: number): number {
  return 47.5 + Math.sin(z * 0.14) * 3.2;
}

export function getTerrainAt(x: number, z: number): TerrainKind {
  // Border canyon stone
  if (x <= 2 || x >= WORLD_SIZE - 3 || z <= 2 || z >= WORLD_SIZE - 3) {
    return "stone";
  }

  // Jordan River running north-south on east side (with a ford crossing around z=28..31)
  const riverX = getRiverCenterX(z);
  const distToRiver = Math.abs(x - riverX);
  if (distToRiver < 2.2 && z > 5 && z < 56) {
    if (z >= 27.5 && z <= 31.5) {
      return "road"; // Stepping stone ford!
    }
    return "water";
  }
  if (distToRiver < 3.6 && z > 5 && z < 56) {
    return "sand";
  }

  // Elah Brook running shallow across the southern valley (walkable sandy riverbed)
  const brookZ = 47 + Math.sin(x * 0.2) * 1.4;
  if (Math.abs(z - brookZ) < 1.3 && x > 14 && x < 43) {
    return "sand";
  }

  // Shiloh Courtyard stone plaza
  if (x >= 26 && x <= 38 && z >= 23 && z <= 35) {
    return "stone";
  }

  // Main cobblestone roads connecting Shiloh to all regions
  if (Math.abs(x - 32) <= 1.3 && z >= 18 && z <= 46) return "road";
  if (Math.abs(z - 30) <= 1.3 && x >= 15 && x <= 51) return "road";
  if (Math.abs(x - 20) <= 1.1 && z >= 15 && z <= 30) return "road";
  if (Math.abs(z - 16) <= 1.1 && x >= 32 && x <= 50) return "road";

  // Timna red-ochre quarry plateau (NE)
  if (x >= 40 && z <= 23) {
    return "quarry";
  }

  // Jacob's lentil farmland (West)
  if (x >= 10 && x <= 21 && z >= 29 && z <= 40) {
    return "farmland";
  }

  // Valley of Elah dry desert scrub (South)
  if (z >= 44) {
    return "sand";
  }

  return "grass";
}

export function getTerrainHeight(x: number, z: number): number {
  const kind = getTerrainAt(x, z);
  if (kind === "water") return -0.35;
  if (kind === "stone" && (x <= 2 || x >= WORLD_SIZE - 3 || z <= 2 || z >= WORLD_SIZE - 3)) {
    return 1.8;
  }
  if (kind === "quarry") {
    return 0.45 + Math.sin(x * 0.25) * 0.12 + Math.cos(z * 0.25) * 0.12;
  }
  if (kind === "stone" || kind === "road") return 0.08;
  return (Math.sin(x * 0.18) * Math.cos(z * 0.18)) * 0.14;
}

export function isWalkable(x: number, z: number): boolean {
  if (x < 3 || x > WORLD_SIZE - 4 || z < 3 || z > WORLD_SIZE - 4) return false;
  const t = getTerrainAt(x, z);
  return t !== "water";
}

export const WORLD_RESOURCES: WorldResourceDef[] = [
  // Acacia Trees (NW Grove & Shiloh outskirts)
  { id: "res_acacia_1", kind: "acacia_tree", name: "Acacia Tree", actionVerb: "Chop", x: 22, z: 22, skill: "woodcutting", levelReq: 1, xp: 28, yieldItemId: "acacia_logs", respawnMs: 9000, examine: "Gnarled desert acacia—valued for Tabernacle timber." },
  { id: "res_acacia_2", kind: "acacia_tree", name: "Acacia Tree", actionVerb: "Chop", x: 18, z: 20, skill: "woodcutting", levelReq: 1, xp: 28, yieldItemId: "acacia_logs", respawnMs: 9000, examine: "Dense acacia branches sway in the warm breeze." },
  { id: "res_acacia_3", kind: "acacia_tree", name: "Acacia Tree", actionVerb: "Chop", x: 24, z: 17, skill: "woodcutting", levelReq: 1, xp: 28, yieldItemId: "acacia_logs", respawnMs: 9000, examine: "Ideal timber for Bezalel's furnace charcoal." },
  { id: "res_acacia_4", kind: "acacia_tree", name: "Acacia Tree", actionVerb: "Chop", x: 37, z: 20, skill: "woodcutting", levelReq: 1, xp: 28, yieldItemId: "acacia_logs", respawnMs: 9000, examine: "An acacia tree overlooking the northern road." },
  { id: "res_acacia_5", kind: "acacia_tree", name: "Acacia Tree", actionVerb: "Chop", x: 40, z: 24, skill: "woodcutting", levelReq: 1, xp: 28, yieldItemId: "acacia_logs", respawnMs: 9000, examine: "Close to the Jordan banks where Elisha's students cut beams." },

  // Lebanon Cedar Trees (Lvl 4 Woodcutting, NW Highlands)
  { id: "res_cedar_1", kind: "cedar_tree", name: "Lebanon Cedar", actionVerb: "Chop", x: 13, z: 12, skill: "woodcutting", levelReq: 4, xp: 58, yieldItemId: "cedar_logs", respawnMs: 14000, examine: "Towering fragrant cedar fit for royal beams." },
  { id: "res_cedar_2", kind: "cedar_tree", name: "Lebanon Cedar", actionVerb: "Chop", x: 17, z: 10, skill: "woodcutting", levelReq: 4, xp: 58, yieldItemId: "cedar_logs", respawnMs: 14000, examine: "Tiered emerald boughs scent the hillside air." },
  { id: "res_cedar_3", kind: "cedar_tree", name: "Lebanon Cedar", actionVerb: "Chop", x: 22, z: 11, skill: "woodcutting", levelReq: 4, xp: 58, yieldItemId: "cedar_logs", respawnMs: 14000, examine: "Ancient cedar timber prized across Canaan." },

  // Timna Quarry Ore Veins (NE)
  { id: "res_copper_1", kind: "copper_rock", name: "Timna Copper Vein", actionVerb: "Mine", x: 44, z: 14, skill: "mining", levelReq: 1, xp: 30, yieldItemId: "copper_ore", respawnMs: 9000, examine: "Rich turquoise-and-copper streaks glint in the sandstone." },
  { id: "res_copper_2", kind: "copper_rock", name: "Timna Copper Vein", actionVerb: "Mine", x: 47, z: 11, skill: "mining", levelReq: 1, xp: 30, yieldItemId: "copper_ore", respawnMs: 9000, examine: "Bezalel uses this copper to cast Tabernacle bronze." },
  { id: "res_copper_3", kind: "copper_rock", name: "Timna Copper Vein", actionVerb: "Mine", x: 52, z: 13, skill: "mining", levelReq: 1, xp: 30, yieldItemId: "copper_ore", respawnMs: 9000, examine: "Sturdy Timna copper ore." },
  { id: "res_iron_1", kind: "iron_rock", name: "Hill Iron Vein", actionVerb: "Mine", x: 54, z: 17, skill: "mining", levelReq: 3, xp: 52, yieldItemId: "iron_ore", respawnMs: 12000, examine: "Dark iron seams embedded in the canyon wall." },
  { id: "res_iron_2", kind: "iron_rock", name: "Hill Iron Vein", actionVerb: "Mine", x: 56, z: 12, skill: "mining", levelReq: 3, xp: 52, yieldItemId: "iron_ore", respawnMs: 12000, examine: "Heavy iron ore prized by Israelite smiths." },
  { id: "res_gold_1", kind: "gold_rock", name: "Ophir Gold Vein", actionVerb: "Mine", x: 55, z: 8, skill: "mining", levelReq: 5, xp: 85, yieldItemId: "gold_ore", respawnMs: 18000, examine: "Gleaming gold veins said to rival the riches of Ophir." },
  { id: "res_gold_2", kind: "gold_rock", name: "Ophir Gold Vein", actionVerb: "Mine", x: 50, z: 8, skill: "mining", levelReq: 5, xp: 85, yieldItemId: "gold_ore", respawnMs: 18000, examine: "Pure desert gold ready to be beaten into sacred circlets." },

  // Jordan River Fishing Spots (East Bank)
  { id: "res_fish_1", kind: "fishing_spot", name: "Jordan Tilapia Shoal", actionVerb: "Fish", x: 44, z: 33, skill: "fishing", levelReq: 1, xp: 28, yieldItemId: "raw_tilapia", respawnMs: 6000, examine: "Rippling silver backs flash beneath the clear Jordan water." },
  { id: "res_fish_2", kind: "fishing_spot", name: "Jordan Tilapia Shoal", actionVerb: "Fish", x: 44, z: 38, skill: "fishing", levelReq: 1, xp: 28, yieldItemId: "raw_tilapia", respawnMs: 6000, examine: "A calm reed eddy teeming with Jordan tilapia." },
  { id: "res_fish_3", kind: "fishing_spot", name: "Deep River Trout Eddy", actionVerb: "Fish", x: 45, z: 23, skill: "fishing", levelReq: 3, xp: 52, yieldItemId: "raw_trout", respawnMs: 8000, examine: "Swift-flowing currents favored by large river trout." },

  // Jacob's Lentil Fields & Herbs (West)
  { id: "res_lentil_1", kind: "lentil_patch", name: "Red Lentil Patch", actionVerb: "Harvest", x: 13, z: 33, skill: "craftsmanship", levelReq: 1, xp: 18, yieldItemId: "red_lentils", respawnMs: 7000, examine: "Sun-warmed crimson lentils ready for Jacob's stewpot." },
  { id: "res_lentil_2", kind: "lentil_patch", name: "Red Lentil Patch", actionVerb: "Harvest", x: 13, z: 37, skill: "craftsmanship", levelReq: 1, xp: 18, yieldItemId: "red_lentils", respawnMs: 7000, examine: "Plump red lentils rustling in the breeze." },
  { id: "res_herb_1", kind: "herb_tuft", name: "Wild Hyssop & Thyme", actionVerb: "Pick", x: 18, z: 38, skill: "craftsmanship", levelReq: 1, xp: 18, yieldItemId: "wild_herbs", respawnMs: 7000, examine: "Aromatic hillside thyme and hyssop." },
  { id: "res_herb_2", kind: "herb_tuft", name: "Wild Hyssop & Thyme", actionVerb: "Pick", x: 20, z: 35, skill: "craftsmanship", levelReq: 1, xp: 18, yieldItemId: "wild_herbs", respawnMs: 7000, examine: "Wild spices that give red pottage its famous aroma." },

  // Elah Brook Smooth Stones (South)
  { id: "res_stone_1", kind: "smooth_stones", name: "Elah Brook Stones", actionVerb: "Gather", x: 27, z: 47, skill: "mining", levelReq: 1, xp: 16, yieldItemId: "smooth_stone", respawnMs: 5000, examine: "Stream-polished stones—five would fill a shepherd's sling pouch." },
  { id: "res_stone_2", kind: "smooth_stones", name: "Elah Brook Stones", actionVerb: "Gather", x: 33, z: 47, skill: "mining", levelReq: 1, xp: 16, yieldItemId: "smooth_stone", respawnMs: 5000, examine: "Round river pebbles worn smooth by seasonal rains." },
];

export const WORLD_NPCS: NpcDef[] = [
  {
    id: "npc_eli",
    name: "Scribe Eli",
    title: "Keeper of the Living Scrolls",
    x: 30,
    z: 29,
    facing: 0.4,
    robeColor: "#f0e7d5",
    trimColor: "#3e6fb5",
    skinColor: "#d9a982",
    beardColor: "#e6e2dc",
    hasStaff: true,
    examine: "Guardian of the Shiloh scrolls. Hands out Prophetic Clue Scrolls & teaches the Living Prayer Book.",
    featuredUsfm: "DEU.6.6-9",
  },
  {
    id: "npc_jacob",
    name: "Jacob",
    title: "Hearthmaster of the Tents",
    x: 17,
    z: 32,
    facing: 1.2,
    robeColor: "#8c5738",
    trimColor: "#e0b354",
    skinColor: "#d4a078",
    beardColor: "#4a3322",
    examine: "Tending a simmering cauldron of red lentil stew.",
    questId: "esaus_stew",
    featuredUsfm: "GEN.25.29-34",
  },
  {
    id: "npc_esau",
    name: "Esau",
    title: "Weary Hunter of the Hills",
    x: 21,
    z: 33,
    facing: -1.4,
    robeColor: "#9c3e2c",
    trimColor: "#5e3622",
    skinColor: "#c98b63",
    beardColor: "#8a361e",
    examine: "Just back from the open country, looking famished.",
    questId: "esaus_stew",
    featuredUsfm: "GEN.25.29-34",
  },
  {
    id: "npc_bezalel",
    name: "Bezalel",
    title: "Master Artisan of Judah",
    x: 45,
    z: 18,
    facing: -0.6,
    robeColor: "#3a5678",
    trimColor: "#e6b84c",
    skinColor: "#cf9b72",
    beardColor: "#2e221a",
    examine: "Filled with wisdom and craftsmanship in bronze, gold, and acacia wood.",
    questId: "bezalels_bronze",
    featuredUsfm: "EXO.31.1-5",
  },
  {
    id: "npc_elisha",
    name: "Prophet Elisha",
    title: "Prophet by the Jordan",
    x: 42,
    z: 25,
    facing: 1.5,
    robeColor: "#59483b",
    trimColor: "#a89882",
    skinColor: "#d19d77",
    beardColor: "#8c8277",
    hasStaff: true,
    examine: "Standing watch where the sons of the prophets fell timber by the Jordan.",
    questId: "elishas_axehead",
    featuredUsfm: "2KI.6.1-7",
  },
  {
    id: "npc_david",
    name: "Young David",
    title: "Shepherd of Bethlehem",
    x: 31,
    z: 43,
    facing: 0,
    robeColor: "#4b759e",
    trimColor: "#e8c456",
    skinColor: "#dfb08b",
    hasStaff: true,
    examine: "A courageous shepherd eyeing the Philistine banner across the Valley of Elah.",
    questId: "shepherds_sling",
    featuredUsfm: "1SA.17.40-49",
  },
];

export const WORLD_MONUMENTS: MonumentDef[] = [
  {
    id: "mon_altar",
    name: "Bronze Altar of Shiloh",
    kind: "altar",
    actionVerb: "Pray-at",
    x: 32,
    z: 25,
    usfm: "EXO.27.1-2",
    examine: "Recharges your Prayer points to full and grants peace at the Tabernacle court.",
  },
  {
    id: "mon_sanctuary",
    name: "Sanctuary Scroll Lectern",
    kind: "sanctuary_lectern",
    actionVerb: "Open-Scrolls",
    x: 35,
    z: 25,
    usfm: "PSA.119.105",
    examine: "Open the YouVersion Scroll Reader to study chapters and highlight verses into Living Prayers!",
  },
  {
    id: "mon_manna_pillar",
    name: "Pillar of Cloud (Daily Manna)",
    kind: "manna_pillar",
    actionVerb: "Gather-Manna",
    x: 28,
    z: 25,
    usfm: "EXO.16.31",
    examine: "Radiates today's live YouVersion Verse of the Day! Gather daily Manna for a +50% XP blessing.",
  },
  {
    id: "mon_hearth",
    name: "Jacob's Cooking Hearth",
    kind: "hearth",
    actionVerb: "Cook-at",
    x: 16,
    z: 34,
    usfm: "GEN.25.29",
    examine: "A crackling acacia-wood fire with a bronze stewpot. Cook lentils and fresh Jordan fish here.",
  },
  {
    id: "mon_furnace",
    name: "Bezalel's Bronze Furnace",
    kind: "furnace",
    actionVerb: "Smith-at",
    x: 47,
    z: 18,
    usfm: "EXO.35.30-35",
    examine: "Smelt Timna Copper into Bronze Ingots and forge weapons, bucklers, and Tabernacle lampstands.",
  },
  {
    id: "mon_jordan_axe",
    name: "Rippling Jordan Spot",
    kind: "jordan_axe_spot",
    actionVerb: "Cast-Branch",
    x: 45,
    z: 25,
    usfm: "2KI.6.6",
    examine: "A deep swirl where a borrowed iron axehead sank beneath the reeds.",
  },
  {
    id: "mon_ebenezer",
    name: "Stone of Ebenezer",
    kind: "stone_tablet",
    actionVerb: "Read-Tablet",
    x: 34,
    z: 33,
    usfm: "1SA.7.12",
    examine: "An inscribed memorial stone: 'Thus far the Lord has helped us.' Fetches live YouVersion Scripture.",
  },
  {
    id: "mon_psalm_rock",
    name: "Shepherd's Psalm Pillar",
    kind: "stone_tablet",
    actionVerb: "Read-Tablet",
    x: 41,
    z: 36,
    usfm: "PSA.23.1-4",
    examine: "Carved by wandering Levites beside the quiet waters of the Jordan.",
  },
  {
    id: "mon_elah_marker",
    name: "Valley of Elah Boundary Stone",
    kind: "stone_tablet",
    actionVerb: "Read-Tablet",
    x: 28,
    z: 44,
    usfm: "1SA.17.45-47",
    examine: "Marks the ridge where Israel's line faced the Philistine camp.",
  },
];

export const WORLD_MONSTERS: MonsterDef[] = [
  {
    id: "mob_jackal_1",
    species: "jackal",
    name: "Desert Jackal",
    level: 2,
    maxHp: 14,
    attackPower: 2,
    xpReward: 34,
    homeX: 24,
    homeZ: 49,
    respawnMs: 12000,
    scale: 0.85,
    examine: "A scavenging hillside jackal prowling near the dry brook.",
    drops: [
      { itemId: "shekels", chance: 0.9, minQty: 4, maxQty: 12 },
      { itemId: "jackal_hide", chance: 0.65 },
      { itemId: "smooth_stone", chance: 0.4, minQty: 1, maxQty: 2 },
    ],
  },
  {
    id: "mob_jackal_2",
    species: "jackal",
    name: "Desert Jackal",
    level: 2,
    maxHp: 14,
    attackPower: 2,
    xpReward: 34,
    homeX: 38,
    homeZ: 49,
    respawnMs: 12000,
    scale: 0.85,
    examine: "Sniffing along the sandy Elah banks.",
    drops: [
      { itemId: "shekels", chance: 0.9, minQty: 4, maxQty: 12 },
      { itemId: "jackal_hide", chance: 0.65 },
    ],
  },
  {
    id: "mob_lion_1",
    species: "lion",
    name: "Judean Hill Lion",
    level: 5,
    maxHp: 28,
    attackPower: 4,
    xpReward: 68,
    homeX: 21,
    homeZ: 54,
    respawnMs: 16000,
    scale: 1.15,
    examine: "A fierce tawny lion—the kind young shepherds once fought off to guard their flock.",
    drops: [
      { itemId: "shekels", chance: 1.0, minQty: 12, maxQty: 24 },
      { itemId: "lion_pelt", chance: 0.7 },
      { itemId: "clue_scroll_psalm", chance: 0.25 },
    ],
  },
  {
    id: "mob_scout_1",
    species: "philistine_scout",
    name: "Philistine Scout",
    level: 7,
    maxHp: 38,
    attackPower: 5,
    xpReward: 95,
    homeX: 36,
    homeZ: 54,
    respawnMs: 18000,
    scale: 1.05,
    examine: "Clad in feathered bronze helm, patrolling the Valley of Elah.",
    drops: [
      { itemId: "shekels", chance: 1.0, minQty: 18, maxQty: 35 },
      { itemId: "philistine_spearhead", chance: 0.55 },
      { itemId: "clue_scroll_manna", chance: 0.35 },
    ],
  },
  {
    id: "mob_scout_2",
    species: "philistine_scout",
    name: "Philistine Scout",
    level: 7,
    maxHp: 38,
    attackPower: 5,
    xpReward: 95,
    homeX: 27,
    homeZ: 55,
    respawnMs: 18000,
    scale: 1.05,
    examine: "Carrying a bronze javelin and stolen scroll fragments.",
    drops: [
      { itemId: "shekels", chance: 1.0, minQty: 18, maxQty: 35 },
      { itemId: "philistine_spearhead", chance: 0.55 },
      { itemId: "clue_scroll_bezalel", chance: 0.35 },
    ],
  },
  {
    id: "mob_goliath",
    species: "goliath",
    name: "Champion of Gath",
    level: 14,
    maxHp: 90,
    attackPower: 9,
    xpReward: 260,
    homeX: 32,
    homeZ: 58,
    respawnMs: 32000,
    scale: 1.85,
    examine: "A towering bronze-clad Philistine giant! Bring David's Shepherd Sling, Smooth Stones & a Crimson Valor Prayer.",
    drops: [
      { itemId: "shekels", chance: 1.0, minQty: 75, maxQty: 120 },
      { itemId: "goliath_greaves", chance: 0.85 },
      { itemId: "clue_scroll_psalm", chance: 0.5 },
    ],
  },
];
