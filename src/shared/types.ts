export type SkillName =
  | "combat"
  | "woodcutting"
  | "mining"
  | "fishing"
  | "craftsmanship"
  | "prayer";

export type HighlightInk = "gold" | "crimson" | "sapphire" | "olive";

export interface InkSchoolMeta {
  ink: HighlightInk;
  name: string;
  hex: string;
  uiColor: string;
  effectShort: string;
  effectDetail: string;
  drainPerSecond: number;
}

export const INK_SCHOOLS: Record<HighlightInk, InkSchoolMeta> = {
  gold: {
    ink: "gold",
    name: "Blessing of Provision",
    hex: "e5b83b",
    uiColor: "#e5b83b",
    effectShort: "+30% Gathering Speed & Bonus Yield",
    effectDetail: "Accelerates Woodcutting, Mining, and Fishing with a chance for double resources.",
    drainPerSecond: 0.45,
  },
  crimson: {
    ink: "crimson",
    name: "Blessing of Valor",
    hex: "d94e3f",
    uiColor: "#d94e3f",
    effectShort: "+35% Combat Power & Giant-Slayer",
    effectDetail: "Increases attack accuracy & max hit; empowers the Shepherd's Sling against the Champion of Gath.",
    drainPerSecond: 0.55,
  },
  sapphire: {
    ink: "sapphire",
    name: "Blessing of Wisdom",
    hex: "4a8fe7",
    uiColor: "#4a8fe7",
    effectShort: "+35% Craftsmanship & Scribe XP",
    effectDetail: "Boosts Cooking, Smithing, and Clue Scroll XP while enhancing Bezalel's crafting.",
    drainPerSecond: 0.4,
  },
  olive: {
    ink: "olive",
    name: "Blessing of Restoration",
    hex: "5ca857",
    uiColor: "#5ca857",
    effectShort: "Steady HP Regen & +40% Food Healing",
    effectDetail: "Restores health over time and increases healing from Red Lentil Stew, fish, and Manna.",
    drainPerSecond: 0.4,
  },
};

export function hexToHighlightInk(hex: string): HighlightInk {
  const clean = hex.replace("#", "").toLowerCase();
  if (clean.startsWith("d9") || clean.startsWith("e0") || clean.startsWith("c") || clean.startsWith("f04") || clean.startsWith("ff4")) {
    return "crimson";
  }
  if (clean.startsWith("4") || clean.startsWith("3") || clean.startsWith("2") || clean.startsWith("5b8")) {
    return "sapphire";
  }
  if (clean.startsWith("5c") || clean.startsWith("6") || clean.startsWith("7") || clean.startsWith("8bc")) {
    return "olive";
  }
  return "gold";
}

export interface PrayerScroll {
  id: string;
  usfm: string;
  reference: string;
  text: string;
  bibleId: number;
  versionAbbr: string;
  ink: HighlightInk;
  colorHex: string;
  syncedWithYouVersion: boolean;
  createdAt: number;
}

export type EquipSlot = "weapon" | "shield" | "head" | "body" | "scroll";

export interface ItemDef {
  id: string;
  name: string;
  examine: string;
  icon: string; // short icon key rendered as crisp OSRS sprite SVG
  color: string;
  accentColor?: string;
  stackable?: boolean;
  healAmount?: number;
  prayerRestore?: number;
  equipSlot?: EquipSlot;
  attackBonus?: number;
  defenseBonus?: number;
  prayerBonus?: number;
  isSling?: boolean;
  clueId?: string;
  value: number;
}

export interface InventorySlot {
  itemId: string;
  quantity: number;
}

export interface EquipmentState {
  weapon?: string;
  shield?: string;
  head?: string;
  body?: string;
  scroll?: string;
}

export type ResourceKind =
  | "acacia_tree"
  | "cedar_tree"
  | "copper_rock"
  | "iron_rock"
  | "gold_rock"
  | "fishing_spot"
  | "lentil_patch"
  | "herb_tuft"
  | "smooth_stones";

export interface WorldResourceDef {
  id: string;
  kind: ResourceKind;
  name: string;
  actionVerb: string;
  x: number;
  z: number;
  skill: SkillName;
  levelReq: number;
  xp: number;
  yieldItemId: string;
  respawnMs: number;
  examine: string;
}

export interface WorldResourceState {
  id: string;
  depletedUntil: number;
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  x: number;
  z: number;
  facing: number;
  robeColor: string;
  trimColor: string;
  skinColor: string;
  beardColor?: string;
  hasStaff?: boolean;
  hasCrown?: boolean;
  examine: string;
  questId?: QuestId;
  featuredUsfm: string;
}

export interface MonumentDef {
  id: string;
  name: string;
  kind: "altar" | "manna_pillar" | "stone_tablet" | "hearth" | "furnace" | "sanctuary_lectern" | "jordan_axe_spot";
  actionVerb: string;
  x: number;
  z: number;
  usfm?: string;
  examine: string;
}

export interface MonsterDef {
  id: string;
  species: "jackal" | "lion" | "philistine_scout" | "goliath";
  name: string;
  level: number;
  maxHp: number;
  attackPower: number;
  xpReward: number;
  homeX: number;
  homeZ: number;
  respawnMs: number;
  scale: number;
  examine: string;
  drops: Array<{ itemId: string; chance: number; minQty?: number; maxQty?: number }>;
}

export interface MonsterRuntimeState {
  id: string;
  species: MonsterDef["species"];
  name: string;
  level: number;
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  deadUntil: number;
  targetPlayerId: string | null;
  scale: number;
  inCombat: boolean;
}

export interface GroundItemState {
  id: string;
  itemId: string;
  quantity: number;
  x: number;
  z: number;
  droppedBy?: string;
  expiresAt: number;
}

export type QuestId =
  | "esaus_stew"
  | "bezalels_bronze"
  | "elishas_axehead"
  | "shepherds_sling";

export type QuestStatus = "not_started" | "in_progress" | "completed";

export interface QuestProgress {
  status: QuestStatus;
  stage: number;
}

export interface ClueScrollDef {
  id: string;
  tier: "Novice" | "Scribe" | "Prophet";
  title: string;
  riddle: string;
  hintKeywords: string[];
  acceptedUsfms: string[]; // e.g. ["1SA.17.40", "1SA.17.45"]
  acceptedBookPrefix: string; // e.g. "1SA.17"
  digX: number;
  digZ: number;
  digLocationHint: string;
  rewardShekels: number;
  rewardXp: number;
  rewardItemId: string;
  scriptureRefDisplay: string;
}

export interface ActiveClueState {
  clueId: string;
  solvedVerseUsfm: string | null;
  digRevealed: boolean;
}

export interface PublicPlayerState {
  id: string;
  username: string;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  facing: number;
  hp: number;
  maxHp: number;
  combatLevel: number;
  action: "idle" | "walking" | "woodcutting" | "mining" | "fishing" | "harvesting" | "combat" | "praying" | "cooking";
  activePrayerInks: HighlightInk[];
  equipment: EquipmentState;
  robeColor: string;
  mannaBlessed: boolean;
}

export interface PrivatePlayerProfile {
  id: string;
  username: string;
  robeColor: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  prayerPoints: number;
  maxPrayerPoints: number;
  runEnergy: number;
  skills: Record<SkillName, number>; // XP per skill
  inventory: (InventorySlot | null)[]; // length 28
  equipment: EquipmentState;
  quests: Record<QuestId, QuestProgress>;
  prayers: PrayerScroll[];
  activePrayerIds: string[];
  activeClue: ActiveClueState | null;
  solvedClueIds: string[];
  mannaClaimedDate: string | null; // YYYY-MM-DD
  mannaBuffUntil: number;
  preferredBibleId: number;
  preferredBibleAbbr: string;
  youversionUserId?: string;
}

export interface ChatBroadcast {
  id: string;
  playerId?: string;
  username?: string;
  text: string;
  rawText?: string;
  effect?: "none" | "wave" | "glow" | "shake";
  color: string;
  channel: "public" | "game" | "quest" | "prayer" | "system";
  timestamp: number;
}

export interface HitsplatEvent {
  id: string;
  targetType: "player" | "monster";
  targetId: string;
  x: number;
  z: number;
  amount: number;
  kind: "damage" | "miss" | "heal" | "prayer";
}

export interface XpDropEvent {
  id: string;
  skill: SkillName;
  amount: number;
  leveledUp?: boolean;
  newLevel?: number;
}

export interface NpcDialoguePayload {
  npcId: string;
  npcName: string;
  npcTitle: string;
  lines: string[];
  usfm: string;
  questId?: QuestId;
  actions: Array<{
    id: string;
    label: string;
    style?: "primary" | "secondary" | "scripture";
  }>;
}

export type SoundCue =
  | "chop"
  | "mine"
  | "splash"
  | "hit"
  | "miss"
  | "levelup"
  | "prayer"
  | "manna"
  | "clue"
  | "craft"
  | "pickup"
  | "eat"
  | "quest";

export interface CraftRecipe {
  id: string;
  station: "hearth" | "furnace";
  name: string;
  description: string;
  levelReq: number;
  xp: number;
  ingredients: Array<{ itemId: string; quantity: number }>;
  outputItemId: string;
  outputQty: number;
}

// WebSocket messages: Client -> Server
export type ClientMessage =
  | { type: "join"; username: string; robeColor?: string }
  | { type: "move"; x: number; z: number }
  | { type: "interact_resource"; resourceId: string }
  | { type: "interact_npc"; npcId: string }
  | { type: "interact_monument"; monumentId: string }
  | { type: "attack_monster"; monsterId: string }
  | { type: "pickup_item"; groundItemId: string }
  | { type: "use_item"; slotIndex: number }
  | { type: "drop_item"; slotIndex: number }
  | { type: "unequip_item"; slot: EquipSlot }
  | { type: "craft"; recipeId: string }
  | { type: "chat"; text: string }
  | { type: "toggle_prayer"; prayerId: string }
  | {
      type: "inscribe_prayer";
      usfm: string;
      reference: string;
      text: string;
      bibleId: number;
      versionAbbr: string;
      ink: HighlightInk;
      colorHex: string;
      syncedWithYouVersion: boolean;
    }
  | { type: "remove_prayer"; prayerId: string }
  | { type: "pray_altar" }
  | { type: "claim_manna"; votdReference: string; votdDate: string }
  | { type: "solve_clue"; clueId: string; matchedUsfm: string }
  | { type: "dig" }
  | { type: "npc_action"; npcId: string; actionId: string }
  | { type: "set_bible_version"; bibleId: number; abbr: string };

// WebSocket messages: Server -> Client
export type ServerMessage =
  | {
      type: "welcome";
      playerId: string;
      profile: PrivatePlayerProfile;
      players: PublicPlayerState[];
      monsters: MonsterRuntimeState[];
      resources: WorldResourceState[];
      groundItems: GroundItemState[];
      onlineCount: number;
    }
  | {
      type: "world_tick";
      players: PublicPlayerState[];
      monsters: MonsterRuntimeState[];
      resources: WorldResourceState[];
      groundItems: GroundItemState[];
      onlineCount: number;
    }
  | { type: "player_state"; profile: PrivatePlayerProfile }
  | { type: "chat_broadcast"; message: ChatBroadcast }
  | { type: "hitsplat"; event: HitsplatEvent }
  | { type: "xp_drop"; event: XpDropEvent }
  | { type: "npc_dialogue"; payload: NpcDialoguePayload }
  | { type: "open_ui"; panel: "sanctuary" | "manna" | "hearth" | "furnace" | "tablet"; monumentId?: string; usfm?: string; title?: string }
  | { type: "sound"; cue: SoundCue }
  | { type: "error"; message: string };
