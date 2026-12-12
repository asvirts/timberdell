import type { ClueScrollDef, QuestId } from "./types";

export interface QuestDefinition {
  id: QuestId;
  title: string;
  giverNpcId: string;
  giverName: string;
  difficulty: "Novice" | "Intermediate" | "Heroic";
  summary: string;
  featuredUsfm: string;
  scriptureRefLabel: string;
  rewardSummary: string;
  stages: string[];
}

export const QUESTS: Record<QuestId, QuestDefinition> = {
  esaus_stew: {
    id: "esaus_stew",
    title: "Esau's Red Stew",
    giverNpcId: "npc_jacob",
    giverName: "Jacob",
    difficulty: "Novice",
    summary:
      "Esau is returning famished from the hunt. Harvest fresh Red Lentils and Wild Herbs, simmer a pot of Red Lentil Stew at Jacob's Hearth, and bring it to Esau!",
    featuredUsfm: "GEN.25.29-34",
    scriptureRefLabel: "Genesis 25:29–34",
    rewardSummary: "120 Craftsmanship XP, 60 Prayer XP, 50 Silver Shekels & Prophetic Clue Scroll",
    stages: [
      "Speak with Jacob west of Shiloh Courtyard by his hearth.",
      "Harvest Red Lentils and Wild Herbs, then cook Jacob's Red Lentil Stew at the Hearth.",
      "Deliver the piping hot Red Lentil Stew to Esau.",
      "Quest Complete! Esau devoured the stew and Jacob rewarded your culinary craft.",
    ],
  },
  bezalels_bronze: {
    id: "bezalels_bronze",
    title: "Bezalel's Bronze",
    giverNpcId: "npc_bezalel",
    giverName: "Bezalel",
    difficulty: "Novice",
    summary:
      "Master artisan Bezalel is furnishing the Tabernacle at Shiloh. Mine Timna Copper Ore, chop Acacia Logs, smelt a Bronze Ingot, and craft a Tabernacle Lampstand at his furnace.",
    featuredUsfm: "EXO.31.1-5",
    scriptureRefLabel: "Exodus 31:1–5",
    rewardSummary: "160 Craftsmanship XP, 90 Mining XP, Bronze Buckler & 75 Shekels",
    stages: [
      "Speak with Bezalel at the Timna Furnace in the northeast hills.",
      "Mine Copper Ore, chop Acacia Logs, smelt a Bronze Ingot, and craft a Tabernacle Lampstand.",
      "Return the Tabernacle Lampstand to Bezalel.",
      "Quest Complete! Your Lampstand now shines inside the Shiloh Tabernacle.",
    ],
  },
  elishas_axehead: {
    id: "elishas_axehead",
    title: "Elisha's Floating Axehead",
    giverNpcId: "npc_elisha",
    giverName: "Prophet Elisha",
    difficulty: "Intermediate",
    summary:
      "A disciple felling timber by the Jordan lost a borrowed iron axehead in the deep current. Chop an Acacia branch and cast it into the rippling Jordan spot as Elisha instructs.",
    featuredUsfm: "2KI.6.1-7",
    scriptureRefLabel: "2 Kings 6:1–7",
    rewardSummary: "180 Woodcutting XP, 120 Prayer XP & Elisha's Iron Hatchet",
    stages: [
      "Speak with Prophet Elisha along the northern Jordan bank.",
      "Chop Acacia Logs and cast a cut branch into the Rippling Jordan Spot beside Elisha.",
      "Return to Elisha after witnessing the floating iron.",
      "Quest Complete! Elisha gifted you the miraculous Iron Hatchet.",
    ],
  },
  shepherds_sling: {
    id: "shepherds_sling",
    title: "The Shepherd's Sling",
    giverNpcId: "npc_david",
    giverName: "Young David",
    difficulty: "Heroic",
    summary:
      "The Champion of Gath taunts Israel in the Valley of Elah. Gather 5 Smooth Brook Stones, receive David's Shepherd Sling, inscribe a Crimson Valor Prayer in the Sanctuary, and defeat the Champion!",
    featuredUsfm: "1SA.17.40-49",
    scriptureRefLabel: "1 Samuel 17:40–49",
    rewardSummary: "280 Combat XP, 200 Prayer XP, Bronze Coat of Gath & 200 Shekels",
    stages: [
      "Speak with Young David on the southern road toward the Valley of Elah.",
      "Gather 5 Smooth Brook Stones from the Elah riverbed and report back to David for his Sling.",
      "Equip David's Shepherd Sling (with a Crimson Valor Prayer recommended!) and defeat the Champion of Gath.",
      "Quest Complete! The Valley of Elah celebrates your victory.",
    ],
  },
};

export const CLUE_SCROLLS: Record<string, ClueScrollDef> = {
  clue_elah_stones: {
    id: "clue_elah_stones",
    tier: "Novice",
    title: "Scroll of the Brook",
    riddle:
      "\"Then he took his staff in his hand, chose five smooth stones from the stream, and put them in his shepherd's pouch.\" Search Scripture to identify this exact verse and reveal where the hidden cache lies along the Elah brook.",
    hintKeywords: ["five smooth stones", "shepherd", "sling"],
    acceptedUsfms: ["1SA.17.40", "1SA.17.45", "1SA.17.49"],
    acceptedBookPrefix: "1SA.17",
    digX: 35,
    digZ: 46,
    digLocationHint: "South along the stony Elah Brook, just east of Young David's overlook.",
    rewardShekels: 90,
    rewardXp: 140,
    rewardItemId: "linen_ephod",
    scriptureRefDisplay: "1 Samuel 17:40",
  },
  clue_manna_honey: {
    id: "clue_manna_honey",
    tier: "Novice",
    title: "Scroll of the Wilderness Dew",
    riddle:
      "\"The people of Israel called the bread manna. It was white like coriander seed and tasted like wafers made with honey.\" Search Scripture for the verse naming this heavenly bread to locate the Tabernacle treasury cache.",
    hintKeywords: ["coriander", "wafers made with honey", "manna"],
    acceptedUsfms: ["EXO.16.31", "EXO.16.15", "EXO.16.4"],
    acceptedBookPrefix: "EXO.16",
    digX: 29,
    digZ: 24,
    digLocationHint: "Just northwest of the Shiloh Tabernacle near the Pillar of Cloud.",
    rewardShekels: 110,
    rewardXp: 165,
    rewardItemId: "manna_cake",
    scriptureRefDisplay: "Exodus 16:31",
  },
  clue_bezalel_craft: {
    id: "clue_bezalel_craft",
    tier: "Scribe",
    title: "Scroll of the Master Artisan",
    riddle:
      "\"I have filled him with the Spirit of God, with wisdom, with understanding, with knowledge and with all kinds of skills—to make artistic designs in gold, silver and bronze.\" Search for Bezalel's calling to unseal the quarry stash.",
    hintKeywords: ["Bezalel", "Spirit of God", "gold, silver and bronze"],
    acceptedUsfms: ["EXO.31.2", "EXO.31.3", "EXO.31.4", "EXO.35.31"],
    acceptedBookPrefix: "EXO.31",
    digX: 48,
    digZ: 15,
    digLocationHint: "Between the Timna Copper & Ophir Gold veins in the northeast quarry.",
    rewardShekels: 135,
    rewardXp: 190,
    rewardItemId: "ophir_circlet",
    scriptureRefDisplay: "Exodus 31:3",
  },
  clue_shepherd_waters: {
    id: "clue_shepherd_waters",
    tier: "Prophet",
    title: "Scroll of Still Waters",
    riddle:
      "\"He makes me lie down in green pastures, he leads me beside quiet waters, he refreshes my soul.\" Search the Psalms for the Shepherd's song to reveal the riverside relic.",
    hintKeywords: ["green pastures", "quiet waters", "still waters", "shepherd"],
    acceptedUsfms: ["PSA.23.1", "PSA.23.2", "PSA.23.3", "PSA.23.4"],
    acceptedBookPrefix: "PSA.23",
    digX: 44,
    digZ: 34,
    digLocationHint: "Beside the calm eastern reed bank of the Jordan River.",
    rewardShekels: 150,
    rewardXp: 210,
    rewardItemId: "clue_scroll_bezalel",
    scriptureRefDisplay: "Psalm 23:2",
  },
};
