import { DurableObject } from "cloudflare:workers";
import { CRAFT_RECIPES, ITEMS } from "@/shared/items";
import { CLUE_SCROLLS } from "@/shared/quests";
import {
  INK_SCHOOLS,
  type ChatBroadcast,
  type ClientMessage,
  type GroundItemState,
  type HighlightInk,
  type MonsterRuntimeState,
  type NpcDialoguePayload,
  type PrivatePlayerProfile,
  type PublicPlayerState,
  type ServerMessage,
  type SkillName,
  type SoundCue,
  type WorldResourceState,
} from "@/shared/types";
import {
  isWalkable,
  SPAWN_X,
  SPAWN_Z,
  WORLD_MONSTERS,
  WORLD_MONUMENTS,
  WORLD_NPCS,
  WORLD_RESOURCES,
} from "@/shared/worldData";
import { levelForXp, SKILL_META } from "@/shared/xp";

const TICK_MS = 100; // 10 Hz authoritative ticks (paired with 60fps client damp() smoothing)

interface SocketAttachment {
  playerId: string;
  usernameKey: string;
}

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  profile: PrivatePlayerProfile;
  targetX: number;
  targetZ: number;
  facing: number;
  action: PublicPlayerState["action"];
  pendingResourceId: string | null;
  pendingNpcId: string | null;
  pendingMonumentId: string | null;
  pendingPickupId: string | null;
  combatTargetMonsterId: string | null;
  nextActionTick: number;
  lastHpRegenTick: number;
}

type MonsterEntity = MonsterRuntimeState & {
  homeX: number;
  homeZ: number;
  attackPower: number;
  xpReward: number;
  respawnMs: number;
  nextAttackTick: number;
  nextWanderTick: number;
  wanderTargetX: number;
  wanderTargetZ: number;
};

function normalizeUsername(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .slice(0, 18);
  return cleaned || `Pilgrim${Math.floor(100 + Math.random() * 900)}`;
}

function createStarterProfile(id: string, username: string, robeColor?: string): PrivatePlayerProfile {
  const inventory: PrivatePlayerProfile["inventory"] = Array.from({ length: 28 }, () => null);
  inventory[0] = { itemId: "spade", quantity: 1 };
  inventory[1] = { itemId: "shekels", quantity: 25 };
  inventory[2] = { itemId: "manna_cake", quantity: 2 };
  inventory[3] = { itemId: "clue_scroll_elah", quantity: 1 };

  return {
    id,
    username,
    robeColor: robeColor || "#3c6996",
    x: SPAWN_X + (Math.random() - 0.5) * 2.2,
    z: SPAWN_Z + (Math.random() - 0.5) * 2.2,
    hp: 30,
    maxHp: 30,
    prayerPoints: 24,
    maxPrayerPoints: 24,
    runEnergy: 100,
    skills: {
      combat: 0,
      woodcutting: 0,
      mining: 0,
      fishing: 0,
      craftsmanship: 0,
      prayer: 0,
    },
    inventory,
    equipment: {
      weapon: "bronze_hatchet",
      body: "shepherd_tunic",
    },
    quests: {
      esaus_stew: { status: "not_started", stage: 0 },
      bezalels_bronze: { status: "not_started", stage: 0 },
      elishas_axehead: { status: "not_started", stage: 0 },
      shepherds_sling: { status: "not_started", stage: 0 },
    },
    prayers: [
      {
        id: "starter_psa_23_1",
        usfm: "PSA.23.1",
        reference: "Psalm 23:1",
        text: "The LORD is my shepherd; I shall not want.",
        bibleId: 3034,
        versionAbbr: "BSB",
        ink: "olive",
        colorHex: "5ca857",
        syncedWithYouVersion: false,
        createdAt: Date.now(),
      },
    ],
    activePrayerIds: [],
    activeClue: null,
    solvedClueIds: [],
    mannaClaimedDate: null,
    mannaBuffUntil: 0,
    preferredBibleId: 3034,
    preferredBibleAbbr: "BSB",
  };
}

function distance(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

function getActiveInks(profile: PrivatePlayerProfile): Set<HighlightInk> {
  const set = new Set<HighlightInk>();
  for (const pid of profile.activePrayerIds) {
    const p = profile.prayers.find((pr) => pr.id === pid);
    if (p) set.add(p.ink);
  }
  return set;
}

function getEquipmentBonuses(profile: PrivatePlayerProfile) {
  let attack = 0;
  let defense = 0;
  let prayer = 0;
  const slots = [
    profile.equipment.weapon,
    profile.equipment.shield,
    profile.equipment.head,
    profile.equipment.body,
    profile.equipment.scroll,
  ];
  for (const itemId of slots) {
    if (!itemId) continue;
    const def = ITEMS[itemId];
    if (!def) continue;
    attack += def.attackBonus ?? 0;
    defense += def.defenseBonus ?? 0;
    prayer += def.prayerBonus ?? 0;
  }
  return { attack, defense, prayer };
}

function recomputeDerivedStats(profile: PrivatePlayerProfile) {
  const combatLvl = levelForXp(profile.skills.combat);
  const prayerLvl = levelForXp(profile.skills.prayer);
  const bonuses = getEquipmentBonuses(profile);
  profile.maxHp = 26 + combatLvl * 4;
  profile.maxPrayerPoints = 20 + prayerLvl * 3 + bonuses.prayer;
  profile.hp = Math.min(profile.hp, profile.maxHp);
  profile.prayerPoints = Math.min(profile.prayerPoints, profile.maxPrayerPoints);
}

function countItem(profile: PrivatePlayerProfile, itemId: string): number {
  let total = 0;
  for (const slot of profile.inventory) {
    if (slot && slot.itemId === itemId) total += slot.quantity;
  }
  return total;
}

function addItem(profile: PrivatePlayerProfile, itemId: string, qty = 1): boolean {
  const def = ITEMS[itemId];
  if (!def || qty <= 0) return false;

  if (def.stackable) {
    const existing = profile.inventory.find((s) => s && s.itemId === itemId);
    if (existing) {
      existing.quantity += qty;
      return true;
    }
    const emptyIdx = profile.inventory.findIndex((s) => s === null);
    if (emptyIdx === -1) return false;
    profile.inventory[emptyIdx] = { itemId, quantity: qty };
    return true;
  }

  let added = 0;
  for (let i = 0; i < qty; i++) {
    const emptyIdx = profile.inventory.findIndex((s) => s === null);
    if (emptyIdx === -1) break;
    profile.inventory[emptyIdx] = { itemId, quantity: 1 };
    added++;
  }
  return added === qty;
}

function removeItem(profile: PrivatePlayerProfile, itemId: string, qty = 1): boolean {
  if (countItem(profile, itemId) < qty) return false;
  let remaining = qty;
  for (let i = 0; i < profile.inventory.length && remaining > 0; i++) {
    const slot = profile.inventory[i];
    if (!slot || slot.itemId !== itemId) continue;
    if (slot.quantity <= remaining) {
      remaining -= slot.quantity;
      profile.inventory[i] = null;
    } else {
      slot.quantity -= remaining;
      remaining = 0;
    }
  }
  return true;
}

function parseChatMessage(raw: string): {
  text: string;
  effect: ChatBroadcast["effect"];
  color: string;
} {
  let text = raw.trim().slice(0, 140);
  let effect: ChatBroadcast["effect"] = "none";
  let color = "#ffff00";

  const effectMatch = text.match(/^(wave|glow|shake):/i);
  if (effectMatch) {
    effect = effectMatch[1].toLowerCase() as ChatBroadcast["effect"];
    text = text.slice(effectMatch[0].length).trim();
  }

  const colorMap: Record<string, string> = {
    "yellow:": "#ffff00",
    "cyan:": "#4cf2ff",
    "red:": "#ff5c4d",
    "green:": "#5cff75",
    "purple:": "#d580ff",
    "white:": "#ffffff",
  };
  for (const [prefix, hex] of Object.entries(colorMap)) {
    if (text.toLowerCase().startsWith(prefix)) {
      color = hex;
      text = text.slice(prefix.length).trim();
      break;
    }
  }

  return { text: text || "...", effect, color };
}

/**
 * Authoritative multiplayer Realm Durable Object for Timberdell.
 * - Uses WebSocket Hibernation API so empty realms sleep at $0 duration cost.
 * - Persists all player profiles synchronously in Durable Object SQLite storage.
 * - Runs a smooth 10 Hz authoritative game tick loop strictly while >= 1 player is online.
 */
export class WorldRealm extends DurableObject<Env> {
  private clients = new Map<string, ConnectedClient>();
  private socketToPlayerId = new Map<WebSocket, string>();
  private resourceStates = new Map<string, WorldResourceState>();
  private monsters = new Map<string, MonsterEntity>();
  private groundItems = new Map<string, GroundItemState>();
  private tickCount = 0;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS players (
          username_key TEXT PRIMARY KEY,
          profile_json TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
    });

    for (const res of WORLD_RESOURCES) {
      this.resourceStates.set(res.id, { id: res.id, depletedUntil: 0 });
    }

    for (const m of WORLD_MONSTERS) {
      this.monsters.set(m.id, {
        id: m.id,
        species: m.species,
        name: m.name,
        level: m.level,
        x: m.homeX,
        z: m.homeZ,
        facing: 0,
        hp: m.maxHp,
        maxHp: m.maxHp,
        deadUntil: 0,
        targetPlayerId: null,
        scale: m.scale,
        inCombat: false,
        homeX: m.homeX,
        homeZ: m.homeZ,
        attackPower: m.attackPower,
        xpReward: m.xpReward,
        respawnMs: m.respawnMs,
        nextAttackTick: 0,
        nextWanderTick: 0,
        wanderTargetX: m.homeX,
        wanderTargetZ: m.homeZ,
      });
    }

    // Rehydrate any hibernated WebSocket clients seamlessly
    for (const ws of this.ctx.getWebSockets()) {
      this.restoreClientFromAttachment(ws);
    }
    this.ensureTickLoop();
  }

  async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get("Upgrade");
    if (upgradeHeader?.toLowerCase() === "websocket") {
      const pair = new WebSocketPair();
      const [clientSock, serverSock] = Object.values(pair);
      this.ctx.acceptWebSocket(serverSock);
      return new Response(null, { status: 101, webSocket: clientSock });
    }

    return Response.json({
      realm: "Timberdell — Lands of Shiloh",
      onlineCount: this.clients.size,
    });
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    const text = typeof rawMessage === "string" ? rawMessage : new TextDecoder().decode(rawMessage);
    let msg: ClientMessage;
    try {
      msg = JSON.parse(text) as ClientMessage;
    } catch {
      return;
    }

    if (msg.type === "join") {
      const playerId = crypto.randomUUID();
      const profile = this.loadOrCreateProfile(playerId, msg.username, msg.robeColor);
      recomputeDerivedStats(profile);
      this.saveProfile(profile);

      const client: ConnectedClient = {
        id: playerId,
        ws,
        profile,
        targetX: profile.x,
        targetZ: profile.z,
        facing: 0,
        action: "idle",
        pendingResourceId: null,
        pendingNpcId: null,
        pendingMonumentId: null,
        pendingPickupId: null,
        combatTargetMonsterId: null,
        nextActionTick: 0,
        lastHpRegenTick: this.tickCount,
      };

      // Clean up any stale client on the same socket
      const oldId = this.socketToPlayerId.get(ws);
      if (oldId) this.clients.delete(oldId);

      this.clients.set(playerId, client);
      this.socketToPlayerId.set(ws, playerId);
      ws.serializeAttachment({
        playerId,
        usernameKey: profile.username.toLowerCase(),
      } satisfies SocketAttachment);

      this.ensureTickLoop();

      this.sendTo(ws, {
        type: "welcome",
        playerId,
        profile,
        ...this.buildWorldSnapshot(),
      });

      this.broadcast({
        type: "chat_broadcast",
        message: {
          id: crypto.randomUUID(),
          text: `${profile.username} arrived in the Lands of Shiloh.`,
          color: "#a7f3d0",
          channel: "system",
          timestamp: Date.now(),
        },
      });
      return;
    }

    let client = this.getClientForSocket(ws);
    if (!client) {
      client = this.restoreClientFromAttachment(ws);
    }
    if (!client) return;

    this.ensureTickLoop();
    this.handleClientMessage(client, msg);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws);
  }

  private getClientForSocket(ws: WebSocket): ConnectedClient | null {
    const id = this.socketToPlayerId.get(ws);
    return id ? (this.clients.get(id) ?? null) : null;
  }

  private restoreClientFromAttachment(ws: WebSocket): ConnectedClient | null {
    try {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (!att?.playerId || !att?.usernameKey) return null;
      const existing = this.readProfileByKey(att.usernameKey);
      if (!existing) return null;
      existing.id = att.playerId;
      recomputeDerivedStats(existing);
      const client: ConnectedClient = {
        id: att.playerId,
        ws,
        profile: existing,
        targetX: existing.x,
        targetZ: existing.z,
        facing: 0,
        action: "idle",
        pendingResourceId: null,
        pendingNpcId: null,
        pendingMonumentId: null,
        pendingPickupId: null,
        combatTargetMonsterId: null,
        nextActionTick: 0,
        lastHpRegenTick: this.tickCount,
      };
      this.clients.set(att.playerId, client);
      this.socketToPlayerId.set(ws, att.playerId);
      return client;
    } catch {
      return null;
    }
  }

  private handleDisconnect(ws: WebSocket) {
    const client = this.getClientForSocket(ws);
    this.socketToPlayerId.delete(ws);
    if (client) {
      this.saveProfile(client.profile);
      this.clients.delete(client.id);
      this.broadcast({
        type: "chat_broadcast",
        message: {
          id: crypto.randomUUID(),
          text: `${client.profile.username} departed from Shiloh.`,
          color: "#94a3b8",
          channel: "system",
          timestamp: Date.now(),
        },
      });
    }
    this.ensureTickLoop();
  }

  private ensureTickLoop() {
    if (this.clients.size > 0 && !this.tickTimer) {
      this.tickTimer = setInterval(() => this.gameTick(), TICK_MS);
    } else if (this.clients.size === 0 && this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  // === SQLITE PLAYER PERSISTENCE ===
  private readProfileByKey(usernameKey: string): PrivatePlayerProfile | null {
    const rows = this.ctx.storage.sql
      .exec<{ profile_json: string }>(
        "SELECT profile_json FROM players WHERE username_key = ?",
        usernameKey
      )
      .toArray();
    if (rows.length === 0) return null;
    try {
      return JSON.parse(rows[0].profile_json) as PrivatePlayerProfile;
    } catch {
      return null;
    }
  }

  private loadOrCreateProfile(
    playerId: string,
    rawUsername: string,
    robeColor?: string
  ): PrivatePlayerProfile {
    const username = normalizeUsername(rawUsername);
    const key = username.toLowerCase();
    const existing = this.readProfileByKey(key);
    if (existing) {
      existing.id = playerId;
      if (robeColor) existing.robeColor = robeColor;
      return existing;
    }
    const fresh = createStarterProfile(playerId, username, robeColor);
    this.saveProfile(fresh);
    return fresh;
  }

  private saveProfile(profile: PrivatePlayerProfile) {
    const key = profile.username.toLowerCase();
    this.ctx.storage.sql.exec(
      `INSERT INTO players (username_key, profile_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(username_key) DO UPDATE SET
         profile_json = excluded.profile_json,
         updated_at = excluded.updated_at`,
      key,
      JSON.stringify(profile),
      Date.now()
    );
  }

  // === NETWORK HELPERS ===
  private sendTo(ws: WebSocket, msg: ServerMessage) {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
      }
    } catch {
      // Closed socket cleaned up on next close/tick
    }
  }

  private broadcast(msg: ServerMessage) {
    const payload = JSON.stringify(msg);
    for (const c of this.clients.values()) {
      try {
        if (c.ws.readyState === WebSocket.OPEN) {
          c.ws.send(payload);
        }
      } catch {
        // Ignore stale socket
      }
    }
  }

  private sendGameMsg(
    client: ConnectedClient,
    text: string,
    channel: ChatBroadcast["channel"] = "game",
    color = "#e6dec5"
  ) {
    this.sendTo(client.ws, {
      type: "chat_broadcast",
      message: {
        id: crypto.randomUUID(),
        text,
        color,
        channel,
        timestamp: Date.now(),
      },
    });
  }

  private sendSound(client: ConnectedClient, cue: SoundCue) {
    this.sendTo(client.ws, { type: "sound", cue });
  }

  private syncProfile(client: ConnectedClient) {
    recomputeDerivedStats(client.profile);
    this.saveProfile(client.profile);
    this.sendTo(client.ws, { type: "player_state", profile: client.profile });
  }

  private awardXp(client: ConnectedClient, skill: SkillName, baseAmount: number) {
    const now = Date.now();
    const activeInks = getActiveInks(client.profile);
    let mult = 1;
    if (client.profile.mannaBuffUntil > now) {
      mult += 0.5;
    }
    if (activeInks.has("sapphire") && (skill === "craftsmanship" || skill === "prayer")) {
      mult += 0.35;
    }
    const amount = Math.max(1, Math.round(baseAmount * mult));
    const oldLvl = levelForXp(client.profile.skills[skill]);
    client.profile.skills[skill] += amount;
    const newLvl = levelForXp(client.profile.skills[skill]);
    const leveledUp = newLvl > oldLvl;

    this.sendTo(client.ws, {
      type: "xp_drop",
      event: {
        id: crypto.randomUUID(),
        skill,
        amount,
        leveledUp,
        newLevel: leveledUp ? newLvl : undefined,
      },
    });

    if (leveledUp) {
      recomputeDerivedStats(client.profile);
      if (skill === "combat") client.profile.hp = client.profile.maxHp;
      if (skill === "prayer") client.profile.prayerPoints = client.profile.maxPrayerPoints;
      this.sendSound(client, "levelup");
      this.sendGameMsg(
        client,
        `Congratulations! Your ${SKILL_META[skill].label} level is now ${newLvl}!`,
        "quest",
        "#f5d76e"
      );
    }
  }

  private dropGroundItem(itemId: string, quantity: number, x: number, z: number, droppedBy?: string) {
    const id = crypto.randomUUID();
    this.groundItems.set(id, {
      id,
      itemId,
      quantity,
      x: Number((x + (Math.random() - 0.5) * 0.7).toFixed(2)),
      z: Number((z + (Math.random() - 0.5) * 0.7).toFixed(2)),
      droppedBy,
      expiresAt: Date.now() + 90_000,
    });
  }

  private clearPending(client: ConnectedClient) {
    client.pendingResourceId = null;
    client.pendingNpcId = null;
    client.pendingMonumentId = null;
    client.pendingPickupId = null;
    client.combatTargetMonsterId = null;
  }

  private toPublicPlayer(client: ConnectedClient): PublicPlayerState {
    const now = Date.now();
    return {
      id: client.id,
      username: client.profile.username,
      x: Number(client.profile.x.toFixed(2)),
      z: Number(client.profile.z.toFixed(2)),
      targetX: Number(client.targetX.toFixed(2)),
      targetZ: Number(client.targetZ.toFixed(2)),
      facing: Number(client.facing.toFixed(2)),
      hp: client.profile.hp,
      maxHp: client.profile.maxHp,
      combatLevel:
        levelForXp(client.profile.skills.combat) + Math.floor(levelForXp(client.profile.skills.prayer) / 2),
      action: client.action,
      activePrayerInks: Array.from(getActiveInks(client.profile)),
      equipment: client.profile.equipment,
      robeColor: client.profile.robeColor,
      mannaBlessed: client.profile.mannaBuffUntil > now,
    };
  }

  private buildWorldSnapshot() {
    return {
      players: Array.from(this.clients.values()).map((c) => this.toPublicPlayer(c)),
      monsters: Array.from(this.monsters.values()).map((m) => ({
        id: m.id,
        species: m.species,
        name: m.name,
        level: m.level,
        x: Number(m.x.toFixed(2)),
        z: Number(m.z.toFixed(2)),
        facing: Number(m.facing.toFixed(2)),
        hp: m.hp,
        maxHp: m.maxHp,
        deadUntil: m.deadUntil,
        targetPlayerId: m.targetPlayerId,
        scale: m.scale,
        inCombat: m.inCombat,
      })),
      resources: Array.from(this.resourceStates.values()),
      groundItems: Array.from(this.groundItems.values()),
      onlineCount: this.clients.size,
    };
  }

  // === DIALOGUE, QUESTS & MONUMENTS ===
  private buildNpcDialogue(client: ConnectedClient, npcId: string): NpcDialoguePayload | null {
    const npc = WORLD_NPCS.find((n) => n.id === npcId);
    if (!npc) return null;
    const p = client.profile;

    if (npcId === "npc_eli") {
      const hasClue = Object.values(CLUE_SCROLLS).some((c) => {
        const scrollItem = Object.values(ITEMS).find((it) => it.clueId === c.id);
        return scrollItem && countItem(p, scrollItem.id) > 0;
      });
      const actions: NpcDialoguePayload["actions"] = [
        { id: "open_sanctuary", label: "Open Sanctuary Scroll Reader", style: "scripture" },
        { id: "open_manna", label: "Visit Daily Manna (VOTD)", style: "secondary" },
      ];
      if (!hasClue) {
        actions.unshift({ id: "give_clue", label: "Receive a Prophetic Clue Scroll", style: "primary" });
      }
      return {
        npcId,
        npcName: npc.name,
        npcTitle: npc.title,
        usfm: npc.featuredUsfm,
        lines: [
          `Peace to you, ${p.username}! Welcome to Shiloh, where the Tabernacle stands.`,
          "Every verse you highlight in our Sanctuary Scroll Reader becomes a Living Prayer in your Prayer Book—Gold for Provision, Crimson for Valor, Sapphire for Wisdom, and Olive for Restoration.",
          hasClue
            ? "I see you already carry a Prophetic Clue Scroll! Open it in your inventory and use the YouVersion Scripture Search to uncover where to dig."
            : "Seeking treasure and wisdom? Take a Prophetic Clue Scroll and decode its Old Testament riddle using Scripture Search!",
        ],
        actions,
      };
    }

    if (npcId === "npc_jacob") {
      const q = p.quests.esaus_stew;
      if (q.status === "not_started") {
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "GEN.25.29-34",
          questId: "esaus_stew",
          lines: [
            "Ah, a traveler! My brother Esau is trudging back from the open country and he will be famished.",
            "My cauldron is empty—could you harvest Red Lentils and Wild Herbs from my fields just south of here, simmer a pot of Red Lentil Stew at my hearth, and deliver it to Esau?",
          ],
          actions: [{ id: "start_esaus_stew", label: "Accept Quest: Esau's Red Stew", style: "primary" }],
        };
      }
      if (q.status === "in_progress") {
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "GEN.25.29-34",
          questId: "esaus_stew",
          lines: [
            "Harvest Red Lentils and Wild Hyssop & Thyme nearby, then click my Cooking Hearth to simmer Jacob's Red Lentil Stew.",
            "Once it's steaming hot, bring it right over to Esau standing east of my hearth!",
          ],
          actions: [{ id: "open_hearth", label: "Use Jacob's Cooking Hearth", style: "primary" }],
        };
      }
      return {
        npcId,
        npcName: npc.name,
        npcTitle: npc.title,
        usfm: "GEN.25.29-34",
        questId: "esaus_stew",
        lines: [
          "Fine cooking, friend! You're welcome to use my hearth anytime to roast Jordan fish or simmer extra lentil stew for the road.",
        ],
        actions: [{ id: "open_hearth", label: "Open Cooking Hearth", style: "secondary" }],
      };
    }

    if (npcId === "npc_esau") {
      const q = p.quests.esaus_stew;
      const hasStew = countItem(p, "red_lentil_stew") > 0;
      if (q.status === "in_progress" && hasStew) {
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "GEN.25.30-34",
          questId: "esaus_stew",
          lines: [
            "Quick! Let me have some of that red stew—I am completely famished from hunting the hills!",
            "Ah, that aroma of wild thyme and crimson lentils... hand over that bowl and take these shekels and a parchment I found in the canyon!",
          ],
          actions: [{ id: "complete_esaus_stew", label: "Give Jacob's Red Lentil Stew", style: "primary" }],
        };
      }
      return {
        npcId,
        npcName: npc.name,
        npcTitle: npc.title,
        usfm: "GEN.25.29-30",
        questId: "esaus_stew",
        lines: [
          q.status === "completed"
            ? "Hah! That lentil stew put strength right back in my knees. Careful down in the Valley of Elah!"
            : "I'm starving from tracking deer all morning! Speak with Jacob by the hearth if you can help cook some of his red lentil stew.",
        ],
        actions: [],
      };
    }

    if (npcId === "npc_bezalel") {
      const q = p.quests.bezalels_bronze;
      const hasLamp = countItem(p, "bronze_lampstand") > 0;
      if (q.status === "not_started") {
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "EXO.31.1-5",
          questId: "bezalels_bronze",
          lines: [
            "Greetings! I am Bezalel, son of Uri. The Lord has given us skill to craft bronze, gold, and acacia furnishings for the Tabernacle.",
            "Could you mine Timna Copper Ore here in the quarry, chop Acacia Logs, smelt a Bronze Ingot at my furnace, and craft a Tabernacle Lampstand?",
          ],
          actions: [{ id: "start_bezalels_bronze", label: "Accept Quest: Bezalel's Bronze", style: "primary" }],
        };
      }
      if (q.status === "in_progress" && hasLamp) {
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "EXO.35.30-35",
          questId: "bezalels_bronze",
          lines: [
            "Magnificent workmanship! The bronze gleams like desert sunlight. Let me place this Lampstand in the Sanctuary—and take this polished Bronze Buckler for your travels!",
          ],
          actions: [{ id: "complete_bezalels_bronze", label: "Deliver Tabernacle Lampstand", style: "primary" }],
        };
      }
      return {
        npcId,
        npcName: npc.name,
        npcTitle: npc.title,
        usfm: "EXO.31.1-5",
        questId: "bezalels_bronze",
        lines: [
          q.status === "completed"
            ? "My furnace is always glowing for a fellow artisan! Bring Ophir Gold Ore if you wish to beat a golden Circlet."
            : "You'll need 1 Timna Copper Ore + 2 Acacia Logs total: first smelt a Bronze Ingot at my furnace, then craft the Tabernacle Lampstand!",
        ],
        actions: [{ id: "open_furnace", label: "Use Bezalel's Bronze Furnace", style: "primary" }],
      };
    }

    if (npcId === "npc_elisha") {
      const q = p.quests.elishas_axehead;
      if (q.status === "not_started") {
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "2KI.6.1-7",
          questId: "elishas_axehead",
          lines: [
            "My disciples were felling beams along the Jordan when a borrowed iron axehead flew off its handle into the deep swirl right beside us!",
            "Bring an Acacia Log and cast a cut branch onto the Rippling Jordan Spot just east of where I stand. Watch what the Lord can do.",
          ],
          actions: [{ id: "start_elishas_axehead", label: "Accept Quest: Elisha's Floating Axehead", style: "primary" }],
        };
      }
      if (q.status === "in_progress" && q.stage >= 2) {
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "2KI.6.6-7",
          questId: "elishas_axehead",
          lines: [
            "Look! The iron floated like cedar wood upon the current! Lift it out—you have faith and steady hands. Keep this blessed Iron Hatchet!",
          ],
          actions: [{ id: "complete_elishas_axehead", label: "Receive Elisha's Iron Hatchet", style: "primary" }],
        };
      }
      return {
        npcId,
        npcName: npc.name,
        npcTitle: npc.title,
        usfm: "2KI.6.1-7",
        questId: "elishas_axehead",
        lines: [
          q.status === "completed"
            ? "May that iron hatchet serve you well among the Lebanon Cedars, friend."
            : "Chop an Acacia Tree nearby so you have Acacia Logs, then click the Rippling Jordan Spot right on the riverbank east of me!",
        ],
        actions: [],
      };
    }

    if (npcId === "npc_david") {
      const q = p.quests.shepherds_sling;
      const stones = countItem(p, "smooth_stone");
      if (q.status === "not_started") {
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "1SA.17.40-49",
          questId: "shepherds_sling",
          lines: [
            "Hear that Philistine champion shouting across the Valley of Elah? He defies the armies of the living God!",
            "I need a brave ally. Gather 5 Smooth Brook Stones from the Elah stream just south of here and bring them to me—I'll craft you a Shepherd's Sling like mine!",
          ],
          actions: [{ id: "start_shepherds_sling", label: "Accept Quest: The Shepherd's Sling", style: "primary" }],
        };
      }
      if (q.status === "in_progress" && q.stage === 1) {
        if (stones >= 5) {
          return {
            npcId,
            npcName: npc.name,
            npcTitle: npc.title,
            usfm: "1SA.17.40",
            questId: "shepherds_sling",
            lines: [
              "Five smooth stones from the brook—perfect weight and balance!",
              "Take this woven Shepherd's Sling! Tip: visit the Shiloh Sanctuary first and highlight a verse in Crimson Ink (Blessing of Valor), activate it in your Living Prayer Book, then face the Champion of Gath at the southern camp!",
            ],
            actions: [{ id: "claim_sling", label: "Receive David's Shepherd Sling", style: "primary" }],
          };
        }
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "1SA.17.40",
          questId: "shepherds_sling",
          lines: [
            `You have ${stones}/5 Smooth Brook Stones. Click the Smooth Brook Stones along the dry Elah stream bed just south of here, then return to me!`,
          ],
          actions: [],
        };
      }
      if (q.status === "in_progress" && q.stage === 2) {
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "1SA.17.45-47",
          questId: "shepherds_sling",
          lines: [
            "Equip David's Shepherd Sling, keep Smooth Stones in your pouch, bring cooked stew or fish, and activate a Crimson Valor Prayer if you have one—then strike down the Champion of Gath south in the valley!",
          ],
          actions:
            countItem(p, "shepherd_sling") === 0 && p.equipment.weapon !== "shepherd_sling"
              ? [{ id: "claim_sling", label: "Replace Lost Shepherd Sling", style: "secondary" }]
              : [],
        };
      }
      if (q.status === "in_progress" && q.stage >= 3) {
        return {
          npcId,
          npcName: npc.name,
          npcTitle: npc.title,
          usfm: "1SA.17.49",
          questId: "shepherds_sling",
          lines: [
            "The giant has fallen! All Israel knows it is not by sword or spear that the Lord saves! Take this Champion's reward and 200 Silver Shekels!",
          ],
          actions: [{ id: "complete_shepherds_sling", label: "Claim Victory Reward!", style: "primary" }],
        };
      }
      return {
        npcId,
        npcName: npc.name,
        npcTitle: npc.title,
        usfm: "PSA.23.1",
        questId: "shepherds_sling",
        lines: [
          "Songs are already being sung in Shiloh about your triumph in the Valley of Elah! Keep your sling handy and your scrolls close.",
        ],
        actions: [],
      };
    }

    return null;
  }

  private handleNpcAction(client: ConnectedClient, npcId: string, actionId: string) {
    const p = client.profile;

    if (actionId === "open_sanctuary") {
      this.sendTo(client.ws, { type: "open_ui", panel: "sanctuary" });
      return;
    }
    if (actionId === "open_manna") {
      this.sendTo(client.ws, { type: "open_ui", panel: "manna" });
      return;
    }
    if (actionId === "open_hearth") {
      this.sendTo(client.ws, { type: "open_ui", panel: "hearth" });
      return;
    }
    if (actionId === "open_furnace") {
      this.sendTo(client.ws, { type: "open_ui", panel: "furnace" });
      return;
    }
    if (actionId === "give_clue") {
      const clueItems = [
        "clue_scroll_elah",
        "clue_scroll_manna",
        "clue_scroll_bezalel",
        "clue_scroll_psalm",
      ];
      const unsolved = clueItems.find((itemId) => {
        const cId = ITEMS[itemId]?.clueId;
        return cId && !p.solvedClueIds.includes(cId);
      });
      const chosen = unsolved ?? clueItems[Math.floor(Math.random() * clueItems.length)];
      if (!addItem(p, chosen, 1)) {
        this.sendGameMsg(client, "Your inventory is full! Make space for a Prophetic Clue Scroll.", "game", "#ff8066");
        return;
      }
      this.sendSound(client, "clue");
      this.sendGameMsg(
        client,
        `Scribe Eli handed you a ${ITEMS[chosen].name}! Click it in your inventory to decode it via YouVersion Search.`,
        "quest",
        "#f5d76e"
      );
      this.syncProfile(client);
      return;
    }

    if (actionId === "start_esaus_stew" && p.quests.esaus_stew.status === "not_started") {
      p.quests.esaus_stew = { status: "in_progress", stage: 1 };
      this.sendSound(client, "quest");
      this.sendGameMsg(client, "Quest Started: Esau's Red Stew (Genesis 25:29–34).", "quest", "#f5d76e");
      this.syncProfile(client);
      return;
    }

    if (actionId === "complete_esaus_stew" && p.quests.esaus_stew.status === "in_progress") {
      if (!removeItem(p, "red_lentil_stew", 1)) {
        this.sendGameMsg(client, "You need Jacob's Red Lentil Stew in your inventory!", "game", "#ff8066");
        return;
      }
      p.quests.esaus_stew = { status: "completed", stage: 3 };
      addItem(p, "shekels", 50);
      addItem(p, "clue_scroll_manna", 1);
      this.awardXp(client, "craftsmanship", 120);
      this.awardXp(client, "prayer", 60);
      this.sendSound(client, "levelup");
      this.sendGameMsg(
        client,
        "Quest Completed: Esau's Red Stew! Received 50 Shekels & Prophetic Clue Scroll (Wilderness).",
        "quest",
        "#7dff8a"
      );
      this.syncProfile(client);
      return;
    }

    if (actionId === "start_bezalels_bronze" && p.quests.bezalels_bronze.status === "not_started") {
      p.quests.bezalels_bronze = { status: "in_progress", stage: 1 };
      this.sendSound(client, "quest");
      this.sendGameMsg(client, "Quest Started: Bezalel's Bronze (Exodus 31:1–5).", "quest", "#f5d76e");
      this.syncProfile(client);
      return;
    }

    if (actionId === "complete_bezalels_bronze" && p.quests.bezalels_bronze.status === "in_progress") {
      if (!removeItem(p, "bronze_lampstand", 1)) {
        this.sendGameMsg(client, "You need a Tabernacle Lampstand to give Bezalel.", "game", "#ff8066");
        return;
      }
      p.quests.bezalels_bronze = { status: "completed", stage: 3 };
      addItem(p, "shekels", 75);
      addItem(p, "bronze_buckler", 1);
      this.awardXp(client, "craftsmanship", 160);
      this.awardXp(client, "mining", 90);
      this.sendSound(client, "levelup");
      this.sendGameMsg(
        client,
        "Quest Completed: Bezalel's Bronze! Received a Bronze Buckler & 75 Shekels.",
        "quest",
        "#7dff8a"
      );
      this.syncProfile(client);
      return;
    }

    if (actionId === "start_elishas_axehead" && p.quests.elishas_axehead.status === "not_started") {
      p.quests.elishas_axehead = { status: "in_progress", stage: 1 };
      this.sendSound(client, "quest");
      this.sendGameMsg(client, "Quest Started: Elisha's Floating Axehead (2 Kings 6:1–7).", "quest", "#f5d76e");
      this.syncProfile(client);
      return;
    }

    if (
      actionId === "complete_elishas_axehead" &&
      p.quests.elishas_axehead.status === "in_progress" &&
      p.quests.elishas_axehead.stage >= 2
    ) {
      p.quests.elishas_axehead = { status: "completed", stage: 3 };
      addItem(p, "elisha_iron_hatchet", 1);
      this.awardXp(client, "woodcutting", 180);
      this.awardXp(client, "prayer", 120);
      this.sendSound(client, "levelup");
      this.sendGameMsg(
        client,
        "Quest Completed: Elisha's Floating Axehead! Received Elisha's Iron Hatchet!",
        "quest",
        "#7dff8a"
      );
      this.syncProfile(client);
      return;
    }

    if (actionId === "start_shepherds_sling" && p.quests.shepherds_sling.status === "not_started") {
      p.quests.shepherds_sling = { status: "in_progress", stage: 1 };
      this.sendSound(client, "quest");
      this.sendGameMsg(
        client,
        "Quest Started: The Shepherd's Sling (1 Samuel 17:40–49). Gather 5 Smooth Brook Stones!",
        "quest",
        "#f5d76e"
      );
      this.syncProfile(client);
      return;
    }

    if (actionId === "claim_sling" && p.quests.shepherds_sling.status === "in_progress") {
      if (p.quests.shepherds_sling.stage === 1 && countItem(p, "smooth_stone") < 5) {
        this.sendGameMsg(client, "Gather 5 Smooth Brook Stones from the Elah riverbed first!", "game", "#ff8066");
        return;
      }
      if (p.quests.shepherds_sling.stage === 1) {
        p.quests.shepherds_sling.stage = 2;
      }
      if (!addItem(p, "shepherd_sling", 1)) {
        this.sendGameMsg(client, "Your inventory is full! Clear a slot for David's Shepherd Sling.", "game", "#ff8066");
        return;
      }
      this.sendSound(client, "quest");
      this.sendGameMsg(
        client,
        "You received David's Shepherd Sling! Equip it and defeat the Champion of Gath in the southern Valley of Elah!",
        "quest",
        "#f5d76e"
      );
      this.syncProfile(client);
      return;
    }

    if (
      actionId === "complete_shepherds_sling" &&
      p.quests.shepherds_sling.status === "in_progress" &&
      p.quests.shepherds_sling.stage >= 3
    ) {
      p.quests.shepherds_sling = { status: "completed", stage: 4 };
      addItem(p, "shekels", 200);
      addItem(p, "goliath_greaves", 1);
      this.awardXp(client, "combat", 280);
      this.awardXp(client, "prayer", 200);
      this.sendSound(client, "levelup");
      this.broadcast({
        type: "chat_broadcast",
        message: {
          id: crypto.randomUUID(),
          text: `${p.username} triumphed over the Champion of Gath and completed The Shepherd's Sling!`,
          color: "#f5d76e",
          channel: "quest",
          timestamp: Date.now(),
        },
      });
      this.syncProfile(client);
      return;
    }

    void npcId;
  }

  private handleMonumentInteraction(client: ConnectedClient, monumentId: string) {
    const mon = WORLD_MONUMENTS.find((m) => m.id === monumentId);
    if (!mon) return;

    if (mon.kind === "altar") {
      client.profile.prayerPoints = client.profile.maxPrayerPoints;
      client.profile.hp = Math.min(client.profile.maxHp, client.profile.hp + 8);
      client.action = "praying";
      this.sendSound(client, "prayer");
      this.sendTo(client.ws, {
        type: "hitsplat",
        event: {
          id: crypto.randomUUID(),
          targetType: "player",
          targetId: client.id,
          x: client.profile.x,
          z: client.profile.z,
          amount: client.profile.maxPrayerPoints,
          kind: "prayer",
        },
      });
      this.sendGameMsg(
        client,
        "You pray at the Bronze Altar of Shiloh. Your Prayer points are fully restored!",
        "prayer",
        "#7dd3fc"
      );
      this.awardXp(client, "prayer", 10);
      this.syncProfile(client);
      return;
    }

    if (mon.kind === "sanctuary_lectern") {
      this.sendTo(client.ws, { type: "open_ui", panel: "sanctuary", monumentId: mon.id, title: mon.name });
      return;
    }

    if (mon.kind === "manna_pillar") {
      this.sendTo(client.ws, { type: "open_ui", panel: "manna", monumentId: mon.id, title: mon.name });
      return;
    }

    if (mon.kind === "hearth") {
      this.sendTo(client.ws, { type: "open_ui", panel: "hearth", monumentId: mon.id, title: mon.name });
      return;
    }

    if (mon.kind === "furnace") {
      this.sendTo(client.ws, { type: "open_ui", panel: "furnace", monumentId: mon.id, title: mon.name });
      return;
    }

    if (mon.kind === "stone_tablet") {
      this.awardXp(client, "prayer", 12);
      this.syncProfile(client);
      this.sendTo(client.ws, {
        type: "open_ui",
        panel: "tablet",
        monumentId: mon.id,
        usfm: mon.usfm,
        title: mon.name,
      });
      return;
    }

    if (mon.kind === "jordan_axe_spot") {
      const q = client.profile.quests.elishas_axehead;
      if (q.status !== "in_progress") {
        this.sendGameMsg(
          client,
          "The Jordan rushes past. Speak with Prophet Elisha nearby to learn what fell here.",
          "game",
          "#cbd5e1"
        );
        return;
      }
      if (q.stage >= 2) {
        this.sendGameMsg(client, "The iron axehead already rose to the surface! Speak with Prophet Elisha.", "quest", "#f5d76e");
        return;
      }
      if (!removeItem(client.profile, "acacia_logs", 1)) {
        this.sendGameMsg(client, "You need an Acacia Log to cut a branch and cast into the Jordan!", "game", "#ff8066");
        return;
      }
      q.stage = 2;
      this.sendSound(client, "splash");
      this.awardXp(client, "prayer", 65);
      this.sendGameMsg(
        client,
        "You cast a cut acacia stick into the swirling water—and miraculously the heavy iron axehead floats to the surface! (2 Kings 6:6) Speak with Elisha!",
        "quest",
        "#7dff8a"
      );
      this.syncProfile(client);
    }
  }

  private handleDig(client: ConnectedClient) {
    const p = client.profile;
    if (!p.activeClue || !p.activeClue.digRevealed) {
      this.sendGameMsg(
        client,
        "You dig into the warm soil, finding only dust. Unseal a Prophetic Clue Scroll first!",
        "game",
        "#cbd5e1"
      );
      return;
    }
    const clue = CLUE_SCROLLS[p.activeClue.clueId];
    if (!clue) return;

    const d = distance(p.x, p.z, clue.digX, clue.digZ);
    if (d > 3.5) {
      const dx = clue.digX - p.x;
      const dz = clue.digZ - p.z;
      const ns = dz < -1.5 ? "north" : dz > 1.5 ? "south" : "";
      const ew = dx > 1.5 ? "east" : dx < -1.5 ? "west" : "";
      const dir = `${ns}${ew}` || "nearby";
      this.sendGameMsg(
        client,
        `Your Bronze Spade strikes dry stone. Your scroll pulls ${dir} (${Math.round(d)} paces away).`,
        "quest",
        "#fde68a"
      );
      return;
    }

    const scrollItem = Object.values(ITEMS).find((it) => it.clueId === clue.id);
    if (scrollItem) removeItem(p, scrollItem.id, 1);

    p.activeClue = null;
    if (!p.solvedClueIds.includes(clue.id)) {
      p.solvedClueIds.push(clue.id);
    }
    addItem(p, "shekels", clue.rewardShekels);
    addItem(p, clue.rewardItemId, 1);
    this.awardXp(client, "prayer", clue.rewardXp);
    this.sendSound(client, "levelup");
    this.broadcast({
      type: "chat_broadcast",
      message: {
        id: crypto.randomUUID(),
        text: `${p.username} unearthed a Prophetic Treasure Casket (${clue.title}) containing ${ITEMS[clue.rewardItemId]?.name} & ${clue.rewardShekels} Shekels!`,
        color: "#f5d76e",
        channel: "quest",
        timestamp: Date.now(),
      },
    });
    this.syncProfile(client);
  }

  private handleClientMessage(client: ConnectedClient, msg: ClientMessage) {
    const now = Date.now();
    const p = client.profile;

    switch (msg.type) {
      case "move": {
        this.clearPending(client);
        const tx = Math.max(3.5, Math.min(60.5, Number(msg.x)));
        const tz = Math.max(3.5, Math.min(60.5, Number(msg.z)));
        if (!isWalkable(tx, tz)) {
          this.sendGameMsg(client, "You cannot walk into deep water. Cross at the Shiloh timber bridge!", "game", "#94a3b8");
          return;
        }
        client.targetX = tx;
        client.targetZ = tz;
        client.action = "walking";
        break;
      }

      case "interact_resource": {
        const res = WORLD_RESOURCES.find((r) => r.id === msg.resourceId);
        if (!res) return;
        this.clearPending(client);
        client.pendingResourceId = res.id;
        client.targetX = res.x;
        client.targetZ = res.z;
        client.action = "walking";
        break;
      }

      case "interact_npc": {
        const npc = WORLD_NPCS.find((n) => n.id === msg.npcId);
        if (!npc) return;
        this.clearPending(client);
        client.pendingNpcId = npc.id;
        client.targetX = npc.x;
        client.targetZ = npc.z;
        client.action = "walking";
        break;
      }

      case "interact_monument": {
        const mon = WORLD_MONUMENTS.find((m) => m.id === msg.monumentId);
        if (!mon) return;
        this.clearPending(client);
        client.pendingMonumentId = mon.id;
        client.targetX = mon.x;
        client.targetZ = mon.z;
        client.action = "walking";
        break;
      }

      case "attack_monster": {
        const m = this.monsters.get(msg.monsterId);
        if (!m || m.deadUntil > now) return;
        this.clearPending(client);
        client.combatTargetMonsterId = m.id;
        client.targetX = m.x;
        client.targetZ = m.z;
        client.action = "walking";
        break;
      }

      case "pickup_item": {
        const gi = this.groundItems.get(msg.groundItemId);
        if (!gi) return;
        this.clearPending(client);
        client.pendingPickupId = gi.id;
        client.targetX = gi.x;
        client.targetZ = gi.z;
        client.action = "walking";
        break;
      }

      case "use_item": {
        const slot = p.inventory[msg.slotIndex];
        if (!slot) return;
        const def = ITEMS[slot.itemId];
        if (!def) return;

        if (def.id === "spade") {
          this.handleDig(client);
          return;
        }

        if (def.clueId && CLUE_SCROLLS[def.clueId]) {
          if (!p.activeClue || p.activeClue.clueId !== def.clueId) {
            p.activeClue = {
              clueId: def.clueId,
              solvedVerseUsfm: null,
              digRevealed: false,
            };
            this.syncProfile(client);
          }
          this.sendGameMsg(
            client,
            `Opened ${def.name}. Use YouVersion Search in the Clue Decoder to reveal the dig spot!`,
            "quest",
            "#f5d76e"
          );
          return;
        }

        if (def.healAmount || def.prayerRestore) {
          const activeInks = getActiveInks(p);
          const healMult = activeInks.has("olive") ? 1.4 : 1;
          const heal = Math.round((def.healAmount ?? 0) * healMult);
          const prayerGain = def.prayerRestore ?? 0;

          if (slot.quantity > 1) {
            slot.quantity -= 1;
          } else {
            p.inventory[msg.slotIndex] = null;
          }

          if (heal > 0) {
            p.hp = Math.min(p.maxHp, p.hp + heal);
            this.broadcast({
              type: "hitsplat",
              event: {
                id: crypto.randomUUID(),
                targetType: "player",
                targetId: client.id,
                x: p.x,
                z: p.z,
                amount: heal,
                kind: "heal",
              },
            });
          }
          if (prayerGain > 0) {
            p.prayerPoints = Math.min(p.maxPrayerPoints, p.prayerPoints + prayerGain);
          }
          this.sendSound(client, "eat");
          this.sendGameMsg(
            client,
            `You consume ${def.name}${heal ? ` (+${heal} HP)` : ""}${prayerGain ? ` (+${prayerGain} Prayer)` : ""}.`,
            "game",
            "#86efac"
          );
          this.syncProfile(client);
          return;
        }

        if (def.equipSlot) {
          const prev = p.equipment[def.equipSlot];
          p.equipment[def.equipSlot] = def.id;
          p.inventory[msg.slotIndex] = prev ? { itemId: prev, quantity: 1 } : null;
          this.sendSound(client, "pickup");
          this.sendGameMsg(client, `Equipped ${def.name}.`, "game", "#fde68a");
          this.syncProfile(client);
          return;
        }

        this.sendGameMsg(client, `${def.name}: ${def.examine}`, "game", "#cbd5e1");
        break;
      }

      case "drop_item": {
        const slot = p.inventory[msg.slotIndex];
        if (!slot) return;
        const def = ITEMS[slot.itemId];
        p.inventory[msg.slotIndex] = null;
        this.dropGroundItem(slot.itemId, slot.quantity, p.x, p.z, p.username);
        this.sendGameMsg(
          client,
          `Dropped ${slot.quantity > 1 ? `${slot.quantity}x ` : ""}${def?.name ?? slot.itemId}.`,
          "game",
          "#cbd5e1"
        );
        this.syncProfile(client);
        break;
      }

      case "unequip_item": {
        const equippedId = p.equipment[msg.slot];
        if (!equippedId) return;
        if (!addItem(p, equippedId, 1)) {
          this.sendGameMsg(client, "Your inventory is full!", "game", "#ff8066");
          return;
        }
        delete p.equipment[msg.slot];
        this.sendGameMsg(client, `Unequipped ${ITEMS[equippedId]?.name ?? equippedId}.`, "game", "#cbd5e1");
        this.syncProfile(client);
        break;
      }

      case "craft": {
        const recipe = CRAFT_RECIPES.find((r) => r.id === msg.recipeId);
        if (!recipe) return;
        const craftLvl = levelForXp(p.skills.craftsmanship);
        if (craftLvl < recipe.levelReq) {
          this.sendGameMsg(
            client,
            `You need Craftsmanship level ${recipe.levelReq} to make ${recipe.name}.`,
            "game",
            "#ff8066"
          );
          return;
        }
        for (const ing of recipe.ingredients) {
          if (countItem(p, ing.itemId) < ing.quantity) {
            this.sendGameMsg(
              client,
              `Missing ${ing.quantity}x ${ITEMS[ing.itemId]?.name ?? ing.itemId}.`,
              "game",
              "#ff8066"
            );
            return;
          }
        }
        for (const ing of recipe.ingredients) {
          removeItem(p, ing.itemId, ing.quantity);
        }
        if (!addItem(p, recipe.outputItemId, recipe.outputQty)) {
          for (const ing of recipe.ingredients) addItem(p, ing.itemId, ing.quantity);
          this.sendGameMsg(client, "Your inventory is full!", "game", "#ff8066");
          return;
        }
        client.action = "cooking";
        this.sendSound(client, "craft");
        this.awardXp(client, "craftsmanship", recipe.xp);
        this.sendGameMsg(client, `Crafted ${recipe.name}!`, "game", "#fde68a");
        this.syncProfile(client);
        break;
      }

      case "chat": {
        const parsed = parseChatMessage(msg.text);
        this.broadcast({
          type: "chat_broadcast",
          message: {
            id: crypto.randomUUID(),
            playerId: client.id,
            username: p.username,
            text: parsed.text,
            rawText: msg.text,
            effect: parsed.effect,
            color: parsed.color,
            channel: "public",
            timestamp: now,
          },
        });
        break;
      }

      case "inscribe_prayer": {
        const existing = p.prayers.find((pr) => pr.usfm === msg.usfm && pr.ink === msg.ink);
        if (existing) {
          this.sendGameMsg(
            client,
            `${msg.reference} is already inscribed in ${INK_SCHOOLS[msg.ink].name}!`,
            "prayer",
            "#fde68a"
          );
          return;
        }
        const newScroll = {
          id: crypto.randomUUID(),
          usfm: msg.usfm.toUpperCase(),
          reference: msg.reference,
          text: msg.text.slice(0, 260),
          bibleId: msg.bibleId,
          versionAbbr: msg.versionAbbr,
          ink: msg.ink,
          colorHex: msg.colorHex || INK_SCHOOLS[msg.ink].hex,
          syncedWithYouVersion: msg.syncedWithYouVersion,
          createdAt: now,
        };
        p.prayers.unshift(newScroll);
        if (p.prayers.length > 16) p.prayers.pop();
        if (p.prayerPoints > 0) {
          p.activePrayerIds = p.activePrayerIds.filter((id) => {
            const pr = p.prayers.find((x) => x.id === id);
            return pr && pr.ink !== msg.ink;
          });
          p.activePrayerIds.push(newScroll.id);
        }
        this.sendSound(client, "prayer");
        this.awardXp(client, "prayer", 45);
        this.sendGameMsg(
          client,
          `Inscribed ${msg.reference} into your Living Prayer Book as ${INK_SCHOOLS[msg.ink].name}!${msg.syncedWithYouVersion ? " (Synced with YouVersion)" : ""}`,
          "prayer",
          INK_SCHOOLS[msg.ink].uiColor
        );
        this.syncProfile(client);
        break;
      }

      case "remove_prayer": {
        p.prayers = p.prayers.filter((pr) => pr.id !== msg.prayerId);
        p.activePrayerIds = p.activePrayerIds.filter((id) => id !== msg.prayerId);
        this.syncProfile(client);
        break;
      }

      case "toggle_prayer": {
        const target = p.prayers.find((pr) => pr.id === msg.prayerId);
        if (!target) return;
        if (p.activePrayerIds.includes(target.id)) {
          p.activePrayerIds = p.activePrayerIds.filter((id) => id !== target.id);
          this.sendGameMsg(
            client,
            `Deactivated ${target.reference} (${INK_SCHOOLS[target.ink].name}).`,
            "prayer",
            "#cbd5e1"
          );
        } else {
          if (p.prayerPoints <= 0) {
            this.sendGameMsg(
              client,
              "Out of Prayer points! Visit the Bronze Altar of Shiloh or eat a Wafer of Manna.",
              "prayer",
              "#ff8066"
            );
            return;
          }
          p.activePrayerIds = p.activePrayerIds.filter((id) => {
            const pr = p.prayers.find((x) => x.id === id);
            return pr && pr.ink !== target.ink;
          });
          p.activePrayerIds.push(target.id);
          this.sendSound(client, "prayer");
          this.sendGameMsg(
            client,
            `Activated ${INK_SCHOOLS[target.ink].name} via ${target.reference}!`,
            "prayer",
            INK_SCHOOLS[target.ink].uiColor
          );
        }
        this.syncProfile(client);
        break;
      }

      case "pray_altar": {
        this.handleMonumentInteraction(client, "mon_altar");
        break;
      }

      case "claim_manna": {
        const today = msg.votdDate || new Date().toISOString().slice(0, 10);
        if (p.mannaClaimedDate === today) {
          this.sendGameMsg(
            client,
            "You have already gathered today's Daily Manna! Your Pillar of Cloud blessing awaits again tomorrow.",
            "prayer",
            "#fde68a"
          );
          return;
        }
        p.mannaClaimedDate = today;
        p.mannaBuffUntil = now + 15 * 60 * 1000;
        p.prayerPoints = p.maxPrayerPoints;
        addItem(p, "manna_cake", 2);
        this.awardXp(client, "prayer", 75);
        this.sendSound(client, "manna");
        this.broadcast({
          type: "chat_broadcast",
          message: {
            id: crypto.randomUUID(),
            text: `${p.username} gathered Daily Manna (${msg.votdReference}) at the Pillar of Cloud! (+50% XP for 15 min)`,
            color: "#f5d76e",
            channel: "prayer",
            timestamp: now,
          },
        });
        this.syncProfile(client);
        break;
      }

      case "solve_clue": {
        const clue = CLUE_SCROLLS[msg.clueId];
        if (!clue) return;
        const candidate = msg.matchedUsfm.trim().toUpperCase();
        const matched =
          clue.acceptedUsfms.includes(candidate) ||
          candidate.startsWith(clue.acceptedBookPrefix);

        if (!matched) {
          this.sendGameMsg(
            client,
            `The wax seal rejects ${candidate}. Try searching keywords from the riddle like "${clue.hintKeywords[0]}"!`,
            "quest",
            "#ff8066"
          );
          return;
        }

        p.activeClue = {
          clueId: clue.id,
          solvedVerseUsfm: candidate,
          digRevealed: true,
        };
        this.sendSound(client, "clue");
        this.awardXp(client, "prayer", 85);
        this.sendGameMsg(
          client,
          `Clue Unsealed via ${candidate}! A golden X now marks the dig site: ${clue.digLocationHint}`,
          "quest",
          "#7dff8a"
        );
        this.syncProfile(client);
        break;
      }

      case "dig": {
        this.handleDig(client);
        break;
      }

      case "npc_action": {
        this.handleNpcAction(client, msg.npcId, msg.actionId);
        break;
      }

      case "set_bible_version": {
        p.preferredBibleId = msg.bibleId;
        p.preferredBibleAbbr = msg.abbr;
        this.syncProfile(client);
        break;
      }
    }
  }

  // === 10 HZ AUTHORITATIVE REALM TICK LOOP (AUTO-STOPS WHEN EMPTY) ===
  private gameTick() {
    if (this.clients.size === 0) {
      this.ensureTickLoop();
      return;
    }

    this.tickCount++;
    const now = Date.now();

    // Clean expired ground items
    for (const [id, gi] of this.groundItems.entries()) {
      if (gi.expiresAt <= now) this.groundItems.delete(id);
    }

    // Process monsters (respawn, smooth patrol wander, chase & retaliation)
    for (const m of this.monsters.values()) {
      if (m.deadUntil > 0) {
        if (now >= m.deadUntil) {
          m.deadUntil = 0;
          m.hp = m.maxHp;
          m.x = m.homeX;
          m.z = m.homeZ;
          m.wanderTargetX = m.homeX;
          m.wanderTargetZ = m.homeZ;
          m.targetPlayerId = null;
          m.inCombat = false;
        }
        continue;
      }

      if (m.targetPlayerId) {
        const target = this.clients.get(m.targetPlayerId);
        if (
          !target ||
          distance(m.x, m.z, m.homeX, m.homeZ) > 14 ||
          distance(m.x, m.z, target.profile.x, target.profile.z) > 11
        ) {
          m.targetPlayerId = null;
          m.inCombat = false;
          m.wanderTargetX = m.homeX;
          m.wanderTargetZ = m.homeZ;
        } else {
          const dist = distance(m.x, m.z, target.profile.x, target.profile.z);
          m.facing = Math.atan2(target.profile.x - m.x, target.profile.z - m.z);
          if (dist > 1.7) {
            const step = Math.min(0.23, dist - 1.55); // ~2.3 tiles/sec smooth chase
            const nx = m.x + ((target.profile.x - m.x) / dist) * step;
            const nz = m.z + ((target.profile.z - m.z) / dist) * step;
            if (isWalkable(nx, nz)) {
              m.x = nx;
              m.z = nz;
            }
          } else if (this.tickCount >= m.nextAttackTick) {
            m.nextAttackTick = this.tickCount + 16; // every 1.6s
            const bonuses = getEquipmentBonuses(target.profile);
            const combatLvl = levelForXp(target.profile.skills.combat);
            const blockChance = Math.min(0.65, 0.16 + (bonuses.defense + combatLvl) * 0.02);
            const hit =
              Math.random() > blockChance ? Math.max(1, Math.ceil(Math.random() * m.attackPower)) : 0;
            if (hit > 0) {
              target.profile.hp = Math.max(0, target.profile.hp - hit);
              this.sendSound(target, "hit");
            } else {
              this.sendSound(target, "miss");
            }
            this.broadcast({
              type: "hitsplat",
              event: {
                id: crypto.randomUUID(),
                targetType: "player",
                targetId: target.id,
                x: target.profile.x,
                z: target.profile.z,
                amount: hit,
                kind: hit > 0 ? "damage" : "miss",
              },
            });

            if (target.profile.hp <= 0) {
              target.profile.hp = target.profile.maxHp;
              target.profile.prayerPoints = target.profile.maxPrayerPoints;
              target.profile.x = SPAWN_X;
              target.profile.z = SPAWN_Z;
              target.targetX = SPAWN_X;
              target.targetZ = SPAWN_Z;
              target.action = "idle";
              this.clearPending(target);
              m.targetPlayerId = null;
              m.inCombat = false;
              this.sendGameMsg(
                target,
                "Oh dear, you fell in battle! Priests of Shiloh carried you safely back to the Tabernacle courtyard.",
                "game",
                "#ff8066"
              );
            }
            this.syncProfile(target);
          }
        }
      } else {
        const wDist = distance(m.x, m.z, m.wanderTargetX, m.wanderTargetZ);
        if (wDist > 0.16) {
          const step = Math.min(0.13, wDist); // ~1.3 tiles/sec smooth patrol stroll
          const nx = m.x + ((m.wanderTargetX - m.x) / wDist) * step;
          const nz = m.z + ((m.wanderTargetZ - m.z) / wDist) * step;
          m.facing = Math.atan2(m.wanderTargetX - m.x, m.wanderTargetZ - m.z);
          if (isWalkable(nx, nz)) {
            m.x = nx;
            m.z = nz;
          } else {
            m.wanderTargetX = m.x;
            m.wanderTargetZ = m.z;
          }
        } else if (this.tickCount >= m.nextWanderTick) {
          m.nextWanderTick = this.tickCount + 35 + Math.floor(Math.random() * 42);
          const angle = Math.random() * Math.PI * 2;
          const radius = 1.4 + Math.random() * 1.8;
          const rx = m.homeX + Math.cos(angle) * radius;
          const rz = m.homeZ + Math.sin(angle) * radius;
          if (isWalkable(rx, rz)) {
            m.wanderTargetX = rx;
            m.wanderTargetZ = rz;
          }
        }
      }
    }

    // Process connected players
    for (const client of this.clients.values()) {
      const p = client.profile;
      const activeInks = getActiveInks(p);

      // Prayer drain
      if (p.activePrayerIds.length > 0) {
        const bonuses = getEquipmentBonuses(p);
        const resist = 1 / (1 + bonuses.prayer * 0.04);
        let totalDrain = 0;
        for (const ink of activeInks) {
          totalDrain += INK_SCHOOLS[ink].drainPerSecond * (TICK_MS / 1000) * resist;
        }
        p.prayerPoints = Math.max(0, p.prayerPoints - totalDrain);
        if (p.prayerPoints <= 0) {
          p.activePrayerIds = [];
          this.sendGameMsg(
            client,
            "Your Prayer points have run dry! Recharge at the Bronze Altar of Shiloh.",
            "prayer",
            "#ff8066"
          );
          this.syncProfile(client);
        } else if (this.tickCount % 10 === 0) {
          this.sendTo(client.ws, { type: "player_state", profile: p });
        }
      }

      // Passive HP regen
      const regenInterval = activeInks.has("olive") ? 24 : 70;
      if (p.hp < p.maxHp && this.tickCount - client.lastHpRegenTick >= regenInterval) {
        client.lastHpRegenTick = this.tickCount;
        p.hp = Math.min(p.maxHp, p.hp + (activeInks.has("olive") ? 2 : 1));
        this.sendTo(client.ws, { type: "player_state", profile: p });
      }

      // Combat engagement
      const weaponDef = p.equipment.weapon ? ITEMS[p.equipment.weapon] : null;
      const usingSling = Boolean(weaponDef?.isSling && countItem(p, "smooth_stone") > 0);

      if (client.combatTargetMonsterId) {
        const m = this.monsters.get(client.combatTargetMonsterId);
        if (!m || m.deadUntil > now) {
          client.combatTargetMonsterId = null;
          client.action = "idle";
        } else {
          const attackRange = usingSling ? 6.5 : 2.1;
          const dist = distance(p.x, p.z, m.x, m.z);
          if (dist > attackRange) {
            client.targetX = m.x;
            client.targetZ = m.z;
          } else {
            client.targetX = p.x;
            client.targetZ = p.z;
            client.facing = Math.atan2(m.x - p.x, m.z - p.z);
            client.action = "combat";
            if (this.tickCount >= client.nextActionTick) {
              client.nextActionTick = this.tickCount + 12; // every 1.2s
              const bonuses = getEquipmentBonuses(p);
              const combatLvl = levelForXp(p.skills.combat);
              let maxHit = 3 + Math.floor(combatLvl * 0.9) + Math.floor(bonuses.attack * 0.55);
              if (activeInks.has("crimson")) {
                maxHit = Math.round(maxHit * 1.38);
              }
              if (usingSling) {
                removeItem(p, "smooth_stone", 1);
                if (m.species === "goliath") {
                  maxHit = Math.round(maxHit * (activeInks.has("crimson") ? 2.1 : 1.55));
                }
              }
              const accuracy = activeInks.has("crimson") ? 0.88 : 0.74;
              const dmg = Math.random() < accuracy ? Math.max(1, Math.ceil(Math.random() * maxHit)) : 0;
              m.hp = Math.max(0, m.hp - dmg);
              m.targetPlayerId = client.id;
              m.inCombat = true;

              this.sendSound(client, dmg > 0 ? "hit" : "miss");
              this.broadcast({
                type: "hitsplat",
                event: {
                  id: crypto.randomUUID(),
                  targetType: "monster",
                  targetId: m.id,
                  x: m.x,
                  z: m.z,
                  amount: dmg,
                  kind: dmg > 0 ? "damage" : "miss",
                },
              });

              if (dmg > 0) {
                this.awardXp(client, "combat", dmg * 3);
              }

              if (m.hp <= 0) {
                m.deadUntil = now + m.respawnMs;
                m.targetPlayerId = null;
                m.inCombat = false;
                client.combatTargetMonsterId = null;
                client.action = "idle";
                this.awardXp(client, "combat", m.xpReward);

                const mDef = WORLD_MONSTERS.find((x) => x.id === m.id);
                if (mDef) {
                  for (const drop of mDef.drops) {
                    if (Math.random() <= drop.chance) {
                      const qty =
                        drop.minQty && drop.maxQty
                          ? drop.minQty + Math.floor(Math.random() * (drop.maxQty - drop.minQty + 1))
                          : 1;
                      this.dropGroundItem(drop.itemId, qty, m.x, m.z, p.username);
                    }
                  }
                }

                this.sendGameMsg(client, `You defeated ${m.name}! Check the ground for loot.`, "game", "#fde68a");

                if (
                  m.species === "goliath" &&
                  p.quests.shepherds_sling.status === "in_progress" &&
                  p.quests.shepherds_sling.stage === 2
                ) {
                  p.quests.shepherds_sling.stage = 3;
                  this.sendSound(client, "quest");
                  this.sendGameMsg(
                    client,
                    "The Champion of Gath falls to the earth! Return to Young David to complete The Shepherd's Sling!",
                    "quest",
                    "#7dff8a"
                  );
                }
              }
              this.syncProfile(client);
            }
          }
        }
      }

      // Locomotion toward destination
      const moveDist = distance(p.x, p.z, client.targetX, client.targetZ);
      if (moveDist > 0.18) {
        const speed = 0.38; // 3.8 tiles/sec at 10 Hz
        const step = Math.min(speed, moveDist);
        const nx = p.x + ((client.targetX - p.x) / moveDist) * step;
        const nz = p.z + ((client.targetZ - p.z) / moveDist) * step;
        client.facing = Math.atan2(client.targetX - p.x, client.targetZ - p.z);
        if (isWalkable(nx, nz)) {
          p.x = nx;
          p.z = nz;
          client.action = "walking";
        } else {
          client.targetX = p.x;
          client.targetZ = p.z;
          client.action = "idle";
        }
      } else if (client.action === "walking") {
        client.action = "idle";
      }

      // NPC arrival
      if (client.pendingNpcId) {
        const npc = WORLD_NPCS.find((n) => n.id === client.pendingNpcId);
        if (npc && distance(p.x, p.z, npc.x, npc.z) <= 2.4) {
          client.pendingNpcId = null;
          client.targetX = p.x;
          client.targetZ = p.z;
          client.facing = Math.atan2(npc.x - p.x, npc.z - p.z);
          client.action = "idle";
          const dialogue = this.buildNpcDialogue(client, npc.id);
          if (dialogue) {
            this.sendTo(client.ws, { type: "npc_dialogue", payload: dialogue });
          }
        }
      }

      // Monument arrival
      if (client.pendingMonumentId) {
        const mon = WORLD_MONUMENTS.find((m) => m.id === client.pendingMonumentId);
        if (mon && distance(p.x, p.z, mon.x, mon.z) <= 2.8) {
          const monId = mon.id;
          client.pendingMonumentId = null;
          client.targetX = p.x;
          client.targetZ = p.z;
          client.facing = Math.atan2(mon.x - p.x, mon.z - p.z);
          this.handleMonumentInteraction(client, monId);
        }
      }

      // Ground item pickup
      if (client.pendingPickupId) {
        const gi = this.groundItems.get(client.pendingPickupId);
        if (!gi) {
          client.pendingPickupId = null;
        } else if (distance(p.x, p.z, gi.x, gi.z) <= 2.2) {
          client.pendingPickupId = null;
          client.targetX = p.x;
          client.targetZ = p.z;
          if (addItem(p, gi.itemId, gi.quantity)) {
            this.groundItems.delete(gi.id);
            this.sendSound(client, "pickup");
            this.sendGameMsg(
              client,
              `Picked up ${gi.quantity > 1 ? `${gi.quantity}x ` : ""}${ITEMS[gi.itemId]?.name ?? gi.itemId}.`,
              "game",
              "#fde68a"
            );
            this.syncProfile(client);
          } else {
            this.sendGameMsg(client, "Your inventory is full!", "game", "#ff8066");
          }
        }
      }

      // Resource gathering
      if (client.pendingResourceId) {
        const res = WORLD_RESOURCES.find((r) => r.id === client.pendingResourceId);
        const state = res ? this.resourceStates.get(res.id) : null;
        if (!res || !state) {
          client.pendingResourceId = null;
        } else if (state.depletedUntil > now) {
          this.sendGameMsg(client, `This ${res.name} is temporarily depleted.`, "game", "#94a3b8");
          client.pendingResourceId = null;
          client.action = "idle";
        } else if (distance(p.x, p.z, res.x, res.z) <= 2.5) {
          client.targetX = p.x;
          client.targetZ = p.z;
          client.facing = Math.atan2(res.x - p.x, res.z - p.z);

          const lvl = levelForXp(p.skills[res.skill]);
          if (lvl < res.levelReq) {
            this.sendGameMsg(
              client,
              `You need ${SKILL_META[res.skill].label} level ${res.levelReq} to gather from ${res.name}.`,
              "game",
              "#ff8066"
            );
            client.pendingResourceId = null;
            client.action = "idle";
            continue;
          }

          client.action =
            res.skill === "woodcutting"
              ? "woodcutting"
              : res.skill === "mining"
                ? "mining"
                : res.skill === "fishing"
                  ? "fishing"
                  : "harvesting";

          if (this.tickCount >= client.nextActionTick) {
            const provisionActive = activeInks.has("gold");
            const hasElishaAxe = res.skill === "woodcutting" && p.equipment.weapon === "elisha_iron_hatchet";
            const interval = provisionActive || hasElishaAxe ? 10 : 14;
            client.nextActionTick = this.tickCount + interval;

            const bonusYield = provisionActive && Math.random() < 0.35 ? 2 : 1;
            if (!addItem(p, res.yieldItemId, bonusYield)) {
              this.sendGameMsg(
                client,
                "Your inventory is full! Eat food, cook at Jacob's Hearth, or smith at Bezalel's Furnace.",
                "game",
                "#ff8066"
              );
              client.pendingResourceId = null;
              client.action = "idle";
              continue;
            }

            this.sendSound(
              client,
              res.skill === "woodcutting"
                ? "chop"
                : res.skill === "mining"
                  ? "mine"
                  : res.skill === "fishing"
                    ? "splash"
                    : "pickup"
            );
            this.awardXp(client, res.skill, res.xp * bonusYield);
            this.sendGameMsg(
              client,
              `You gather ${bonusYield > 1 ? `${bonusYield}x ` : ""}${ITEMS[res.yieldItemId]?.name ?? res.yieldItemId}${bonusYield > 1 ? " (Provision Blessing!)" : ""}.`,
              "game",
              "#e6dec5"
            );

            const depleteChance = res.kind === "fishing_spot" || res.kind === "smooth_stones" ? 0.25 : 0.45;
            if (Math.random() < depleteChance) {
              state.depletedUntil = now + res.respawnMs;
              client.pendingResourceId = null;
              client.action = "idle";
            }
            this.syncProfile(client);
          }
        }
      }
    }

    // Broadcast authoritative world snapshot
    this.broadcast({
      type: "world_tick",
      ...this.buildWorldSnapshot(),
    });
  }
}
