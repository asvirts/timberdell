"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  ScrollText,
  Send,
  Sun,
  Users,
  Volume2,
  VolumeX,
  Sparkles,
} from "lucide-react";
import { retroAudio } from "@/lib/audio";
import { ART_ASSETS } from "@/lib/art";
import { FALLBACK_VERSIONS } from "@/lib/youversion/fallbackCorpus";
import { CLUE_SCROLLS } from "@/shared/quests";
import type {
  ChatBroadcast,
  ClientMessage,
  EquipSlot,
  GroundItemState,
  HighlightInk,
  HitsplatEvent,
  MonsterRuntimeState,
  NpcDialoguePayload,
  PrivatePlayerProfile,
  PublicPlayerState,
  ServerMessage,
  WorldResourceState,
  XpDropEvent,
} from "@/shared/types";
import { levelForXp, SKILL_META } from "@/shared/xp";
import { ClueDecoderModal } from "./ClueDecoderModal";
import { DailyMannaModal } from "./DailyMannaModal";
import { CraftingStationModal, NpcDialogueModal, StoneTabletModal } from "./GameModals";
import { MinimapPanel } from "./MinimapPanel";
import { RightHudPanel, type HudTab } from "./RightHudPanel";
import { SanctuaryScrollModal } from "./SanctuaryScrollModal";
import { WorldCanvas } from "./WorldCanvas";

const ROBE_CHOICES = [
  { label: "Tribe of Judah Blue", hex: "#3c6996" },
  { label: "Tabernacle Crimson", hex: "#8f3229" },
  { label: "Galilee Olive", hex: "#4d7841" },
  { label: "Royal Tyrian Purple", hex: "#6a3d7a" },
  { label: "Desert Ochre", hex: "#9c6b36" },
];

const WORLD_REALMS = [
  { id: "shiloh-1", label: "World 1 — Shiloh" },
  { id: "judea-2", label: "World 2 — Judea" },
  { id: "galilee-3", label: "World 3 — Galilee" },
];

interface OverheadBubble {
  id: string;
  playerId: string;
  text: string;
  color: string;
  effect?: ChatBroadcast["effect"];
  expiresAt: number;
}

interface FloatingHitsplat extends HitsplatEvent {
  createdAt: number;
}

interface FloatingXp extends XpDropEvent {
  createdAt: number;
}

export function TimberdellGame() {
  const [phase, setPhase] = useState<"login" | "playing">("login");
  const [usernameInput, setUsernameInput] = useState("DavidOfBethlehem");
  const [robeColor, setRobeColor] = useState(ROBE_CHOICES[0].hex);
  const [selectedWorld, setSelectedWorld] = useState(WORLD_REALMS[0].id);
  const [connStatus, setConnStatus] = useState<"disconnected" | "connecting" | "connected">("disconnected");
  const [connError, setConnError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const cameraYawRef = useRef<number>(0);

  // World & Player State
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [profile, setProfile] = useState<PrivatePlayerProfile | null>(null);
  const [players, setPlayers] = useState<PublicPlayerState[]>([]);
  const [monsters, setMonsters] = useState<MonsterRuntimeState[]>([]);
  const [resources, setResources] = useState<WorldResourceState[]>([]);
  const [groundItems, setGroundItems] = useState<GroundItemState[]>([]);
  const [onlineCount, setOnlineCount] = useState(0);

  // HUD & Chat State
  const [activeTab, setActiveTab] = useState<HudTab>("inventory");
  const [chatLog, setChatLog] = useState<ChatBroadcast[]>([]);
  const [chatFilter, setChatFilter] = useState<"all" | "public" | "game" | "quest">("all");
  const [chatInput, setChatInput] = useState("");
  const [overheadBubbles, setOverheadBubbles] = useState<OverheadBubble[]>([]);
  const [hitsplats, setHitsplats] = useState<FloatingHitsplat[]>([]);
  const [xpDrops, setXpDrops] = useState<FloatingXp[]>([]);
  const [muted, setMuted] = useState(false);

  // Modals
  const [npcDialogue, setNpcDialogue] = useState<NpcDialoguePayload | null>(null);
  const [showSanctuary, setShowSanctuary] = useState(false);
  const [showManna, setShowManna] = useState(false);
  const [showClueDecoder, setShowClueDecoder] = useState(false);
  const [craftingStation, setCraftingStation] = useState<"hearth" | "furnace" | null>(null);
  const [stoneTablet, setStoneTablet] = useState<{ title: string; usfm: string } | null>(null);

  // YouVersion Platform status & optional runtime key
  const [yvStatus, setYvStatus] = useState<{
    mode: "youversion_live" | "demo_fallback";
    publicAppKey: string | null;
    authRedirectUrl: string;
  }>({
    mode: "demo_fallback",
    publicAppKey: null,
    authRedirectUrl: "http://localhost:3000",
  });
  const [overrideAppKey, setOverrideAppKey] = useState("");
  const [versions, setVersions] = useState(
    FALLBACK_VERSIONS.map((v) => ({ id: v.id, abbreviation: v.abbreviation, title: v.title }))
  );

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Load saved override key + YouVersion status on mount
  useEffect(() => {
    const savedKey = typeof window !== "undefined" ? window.localStorage.getItem("yvp_override_key") || "" : "";
    if (savedKey) setOverrideAppKey(savedKey);

    const savedName =
      typeof window !== "undefined"
        ? window.localStorage.getItem("timberdell_username") ||
          window.localStorage.getItem("covenantscape_username")
        : null;
    if (savedName) setUsernameInput(savedName);

    fetch("/api/youversion/status")
      .then((r) => r.json() as Promise<{ mode?: string; publicAppKey?: string | null; authRedirectUrl?: string }>)
      .then((data) => {
        setYvStatus({
          mode: data.mode === "youversion_live" ? "youversion_live" : "demo_fallback",
          publicAppKey: data.publicAppKey || null,
          authRedirectUrl: data.authRedirectUrl || window.location.origin,
        });
      })
      .catch(() => {});
  }, []);

  // Load available Bible versions when override key changes
  useEffect(() => {
    const headers: Record<string, string> = {};
    if (overrideAppKey.trim()) headers["x-yvp-override-key"] = overrideAppKey.trim();
    fetch("/api/youversion/bibles?lang=en", { headers })
      .then(
        (r) =>
          r.json() as Promise<{
            source?: string;
            versions?: Array<{ id: number; abbreviation: string; title: string }>;
          }>
      )
      .then((data) => {
        if (Array.isArray(data.versions) && data.versions.length > 0) {
          setVersions(data.versions);
        }
        if (data.source === "youversion_live") {
          setYvStatus((prev) => ({ ...prev, mode: "youversion_live" }));
        }
      })
      .catch(() => {});
  }, [overrideAppKey]);

  // Auto-scroll chatbox
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatLog]);

  // Prune old XP drops / hitsplats / bubbles
  useEffect(() => {
    const iv = setInterval(() => {
      const now = Date.now();
      setOverheadBubbles((prev) => prev.filter((b) => b.expiresAt > now));
      setHitsplats((prev) => prev.filter((h) => now - h.createdAt < 1200));
      setXpDrops((prev) => prev.filter((x) => now - x.createdAt < 2100));
    }, 350);
    return () => clearInterval(iv);
  }, []);

  const sendMsg = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const connectAndJoin = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = usernameInput.trim() || "Pilgrim";
    if (typeof window !== "undefined") {
      window.localStorage.setItem("timberdell_username", trimmed);
    }

    setConnStatus("connecting");
    setConnError(null);

    const proto = typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = typeof window !== "undefined" ? window.location.host : "localhost:3000";
    const wsUrl = `${proto}//${host}/ws?world=${encodeURIComponent(selectedWorld)}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnStatus("connected");
      ws.send(JSON.stringify({ type: "join", username: trimmed, robeColor } satisfies ClientMessage));
    };

    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data as string) as ServerMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case "welcome":
          setMyPlayerId(msg.playerId);
          setProfile(msg.profile);
          setPlayers(msg.players);
          setMonsters(msg.monsters);
          setResources(msg.resources);
          setGroundItems(msg.groundItems);
          setOnlineCount(msg.onlineCount);
          setPhase("playing");
          setChatLog((prev) => [
            ...prev,
            {
              id: "welcome_tip",
              text: "Welcome to Timberdell! Click Scribe Eli, open your Prophetic Clue Scroll in your bag, or visit the Tabernacle Sanctuary & Pillar of Cloud.",
              color: "#fde68a",
              channel: "quest",
              timestamp: Date.now(),
            },
          ]);
          break;

        case "world_tick":
          setPlayers(msg.players);
          setMonsters(msg.monsters);
          setResources(msg.resources);
          setGroundItems(msg.groundItems);
          setOnlineCount(msg.onlineCount);
          break;

        case "player_state":
          setProfile(msg.profile);
          break;

        case "chat_broadcast":
          setChatLog((prev) => [...prev.slice(-120), msg.message]);
          if (msg.message.channel === "public" && msg.message.playerId) {
            setOverheadBubbles((prev) => [
              ...prev.filter((b) => b.playerId !== msg.message.playerId),
              {
                id: msg.message.id,
                playerId: msg.message.playerId!,
                text: msg.message.text,
                color: msg.message.color,
                effect: msg.message.effect,
                expiresAt: Date.now() + 4200,
              },
            ]);
          }
          break;

        case "hitsplat":
          setHitsplats((prev) => [...prev.slice(-18), { ...msg.event, createdAt: Date.now() }]);
          break;

        case "xp_drop":
          setXpDrops((prev) => [...prev.slice(-8), { ...msg.event, createdAt: Date.now() }]);
          break;

        case "npc_dialogue":
          setNpcDialogue(msg.payload);
          break;

        case "open_ui":
          if (msg.panel === "sanctuary") setShowSanctuary(true);
          else if (msg.panel === "manna") setShowManna(true);
          else if (msg.panel === "hearth") setCraftingStation("hearth");
          else if (msg.panel === "furnace") setCraftingStation("furnace");
          else if (msg.panel === "tablet" && msg.usfm) {
            setStoneTablet({ title: msg.title || "Inscribed Stone", usfm: msg.usfm });
          }
          break;

        case "sound":
          retroAudio.play(msg.cue);
          break;

        case "error":
          setConnError(msg.message);
          break;
      }
    };

    ws.onerror = () => {
      setConnError("Could not connect to the Timberdell realm server. Please try again.");
      setConnStatus("disconnected");
    };

    ws.onclose = () => {
      setConnStatus("disconnected");
    };
  };

  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  const digTarget = useMemo(() => {
    if (!profile?.activeClue?.digRevealed) return null;
    const clue = CLUE_SCROLLS[profile.activeClue.clueId];
    if (!clue) return null;
    return { x: clue.digX, z: clue.digZ, title: clue.title };
  }, [profile?.activeClue]);

  const filteredChat = useMemo(() => {
    if (chatFilter === "all") return chatLog;
    if (chatFilter === "quest") return chatLog.filter((m) => m.channel === "quest" || m.channel === "prayer");
    return chatLog.filter((m) => m.channel === chatFilter);
  }, [chatLog, chatFilter]);

  const effectiveMode: "youversion_live" | "demo_fallback" =
    overrideAppKey.trim() || yvStatus.mode === "youversion_live" ? "youversion_live" : "demo_fallback";

  const handleInscribePrayer = (payload: {
    usfm: string;
    reference: string;
    text: string;
    bibleId: number;
    versionAbbr: string;
    ink: HighlightInk;
    colorHex: string;
    syncedWithYouVersion: boolean;
  }) => {
    sendMsg({ type: "inscribe_prayer", ...payload });
  };

  const handleExamine = useCallback((text: string) => {
    setChatLog((prev) => [
      ...prev.slice(-120),
      {
        id: `ex_${Date.now()}_${Math.random()}`,
        text,
        color: "#cbd5e1",
        channel: "game",
        timestamp: Date.now(),
      },
    ]);
  }, []);

  const handleSetOverrideKey = (key: string) => {
    setOverrideAppKey(key);
    if (typeof window !== "undefined") {
      if (key) window.localStorage.setItem("yvp_override_key", key);
      else window.localStorage.removeItem("yvp_override_key");
    }
  };

  // === LOGIN SCREEN (Albion Online Golden-Hour Shiloh Key Art) ===
  if (phase === "login" || !profile) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#140e09] p-4 text-[#f5edd8]">
        {/* Full-bleed Nano Banana Shiloh Tabernacle Key Art */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={ART_ASSETS.shilohHero}
          alt="Shiloh Tabernacle at Golden Hour"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#1a120a]/65 via-[#18110b]/50 to-[#110c07]/90" />

        <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-md border-[3px] border-[#a8864c] bg-[#1e1710]/92 shadow-[0_20px_60px_rgba(0,0,0,0.85)] backdrop-blur-xs">
          <div className="border-b-2 border-[#785e34] bg-gradient-to-b from-[#3b2c1a]/90 to-[#241b10]/95 px-6 py-5 text-center">
            <div className="mb-1 text-[10px] font-extrabold uppercase tracking-[0.26em] text-[#e5b83b]">
              Old Testament Multiplayer RPG · Powered by YouVersion Platform
            </div>
            <h1 className="font-serif text-4xl font-black tracking-wide text-[#fef08a] drop-shadow-[0_3px_2px_rgba(0,0,0,0.9)]">
              TIMBERDELL
            </h1>
            <p className="mt-1 text-xs text-[#d4c39d]">
              Lands of Shiloh · The Tabernacle, Jordan River &amp; Valley of Elah
            </p>
          </div>

          <form onSubmit={connectAndJoin} className="space-y-4 p-6">
            <div className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ART_ASSETS.portraits.pilgrim}
                alt="Israelite Pilgrim Portrait"
                className="h-16 w-16 shrink-0 rounded-full border-2 border-[#e5b83b] object-cover shadow-lg"
                style={{ boxShadow: `0 0 0 3px ${robeColor}88` }}
              />
              <div className="flex-1">
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#d4c39d]">
                  Pilgrim Name (Progress Saves Automatically)
                </label>
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  maxLength={18}
                  placeholder="e.g. DavidOfBethlehem"
                  className="w-full rounded border-2 border-[#6e5a3b] bg-[#120e09] px-3 py-2 text-sm font-bold text-[#fef08a] focus:border-[#e5b83b] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#d4c39d]">
                Choose Your Judean Tunic
              </label>
              <div className="flex flex-wrap gap-2">
                {ROBE_CHOICES.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setRobeColor(c.hex)}
                    title={c.label}
                    className={`flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-bold transition ${
                      robeColor === c.hex
                        ? "border-[#fef08a] bg-[#3b2e1b] text-[#fef08a]"
                        : "border-[#4f402b] bg-[#17120c] text-[#cbbba0] hover:border-[#8c7042]"
                    }`}
                  >
                    <span className="h-3 w-3 rounded-full border border-black/60" style={{ backgroundColor: c.hex }} />
                    {c.label.split(" ").pop()}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#d4c39d]">
                Select Realm World (Cloudflare Durable Object)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {WORLD_REALMS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWorld(w.id)}
                    className={`rounded border px-2 py-1.5 text-[11px] font-bold transition ${
                      selectedWorld === w.id
                        ? "border-[#fef08a] bg-[#3b2e1b] text-[#fef08a]"
                        : "border-[#4f402b] bg-[#17120c] text-[#cbbba0] hover:border-[#8c7042]"
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clever YouVersion Platform Feature Preview */}
            <div className="grid grid-cols-2 gap-2 rounded border border-[#4f402b] bg-[#17120c] p-3 text-[11px]">
              <div>
                <span className="font-extrabold text-[#f5d76e]">Highlights → Prayers</span>
                <p className="text-[10px] text-[#b8a98a]">
                  Highlight Scripture at the Sanctuary to unlock Gold/Crimson/Sapphire/Olive buffs.
                </p>
              </div>
              <div>
                <span className="font-extrabold text-[#93c5fd]">Search → Clue Scrolls</span>
                <p className="text-[10px] text-[#b8a98a]">
                  Decode Old Testament riddles with YouVersion Search to reveal treasure dig spots.
                </p>
              </div>
              <div>
                <span className="font-extrabold text-[#fde047]">VOTD → Daily Manna</span>
                <p className="text-[10px] text-[#b8a98a]">
                  Visit the Pillar of Cloud for today&apos;s live Verse of the Day &amp; +50% XP.
                </p>
              </div>
              <div>
                <span className="font-extrabold text-[#86efac]">Live Multiplayer</span>
                <p className="text-[10px] text-[#b8a98a]">
                  Open multiple browser tabs to walk, chat (<code className="text-[#fef08a]">wave:</code>), and battle together!
                </p>
              </div>
            </div>

            {connError && (
              <div className="rounded border border-[#ef4444]/60 bg-[#381614] p-2.5 text-xs text-[#fecaca]">
                {connError}
              </div>
            )}

            <button
              type="submit"
              disabled={connStatus === "connecting"}
              className="w-full rounded border-2 border-[#e5b83b] bg-gradient-to-b from-[#825c18] to-[#593c0d] py-3 text-sm font-black tracking-wider text-[#fef08a] uppercase shadow-lg transition hover:brightness-110 disabled:opacity-60"
            >
              {connStatus === "connecting" ? "Entering Shiloh..." : "Enter the Lands of Shiloh"}
            </button>

            <div className="flex items-center justify-between text-[10px] text-[#a6987e]">
              <span>
                YouVersion Engine:{" "}
                <strong className={effectiveMode === "youversion_live" ? "text-[#7dff8a]" : "text-[#fde68a]"}>
                  {effectiveMode === "youversion_live" ? "Live API Connected" : "Curated OT Demo Ready"}
                </strong>
              </span>
              <span>Add YVP_APP_KEY in .dev.vars or Workers Secrets</span>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // === MAIN MULTIPLAYER GAME SCREEN ===
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#140f0a] text-[#f5edd8]">
      {/* Top Classic Bar */}
      <header className="flex h-10 shrink-0 items-center justify-between border-b-2 border-[#5c4829] bg-[#1b150e] px-3">
        <div className="flex items-center gap-3">
          <span className="font-serif text-sm font-black tracking-wider text-[#f5d76e]">
            TIMBERDELL
          </span>
          <span className="hidden items-center gap-1 rounded border border-[#4a3b26] bg-[#120e09] px-2 py-0.5 text-[10px] font-bold text-[#7dd3fc] sm:flex">
            <Users className="h-3 w-3" />
            {onlineCount} {onlineCount === 1 ? "Pilgrim" : "Pilgrims"} ·{" "}
            {WORLD_REALMS.find((w) => w.id === selectedWorld)?.label ?? "World 1"}
          </span>
          <span
            className={`hidden rounded px-2 py-0.5 text-[10px] font-bold md:inline ${
              effectiveMode === "youversion_live"
                ? "bg-[#1a3822] text-[#7dff8a]"
                : "bg-[#362814] text-[#fde68a]"
            }`}
          >
            YouVersion: {effectiveMode === "youversion_live" ? "Live API" : "OT Demo"} ({profile.preferredBibleAbbr})
          </span>
        </div>

        {/* Quick Living Scroll Shortcuts */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowSanctuary(true)}
            className="flex items-center gap-1 rounded border border-[#9e804c] bg-[#362814] px-2.5 py-1 text-[11px] font-bold text-[#fef08a] hover:bg-[#4c381b]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sanctuary Reader</span>
          </button>
          <button
            onClick={() => setShowManna(true)}
            className="flex items-center gap-1 rounded border border-[#6e5a3b] bg-[#261d14] px-2.5 py-1 text-[11px] font-bold text-[#fde68a] hover:bg-[#382b1c]"
          >
            <Sun className="h-3.5 w-3.5 text-[#f5d76e]" />
            <span className="hidden sm:inline">Daily Manna</span>
          </button>
          {profile.activeClue && (
            <button
              onClick={() => setShowClueDecoder(true)}
              className="flex items-center gap-1 rounded border border-[#60a5fa] bg-[#1a2c47] px-2.5 py-1 text-[11px] font-bold text-[#bfdbfe] hover:bg-[#233c61]"
            >
              <ScrollText className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clue Scroll</span>
            </button>
          )}
          <button
            onClick={() => {
              const next = !muted;
              setMuted(next);
              retroAudio.muted = next;
            }}
            title={muted ? "Unmute Retro Audio" : "Mute Retro Audio"}
            className="rounded border border-[#5c4829] bg-[#211a12] p-1.5 text-[#cbbba0] hover:bg-[#33271a]"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-[#f5d76e]" />}
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Left = 3D Viewport + OSRS Chatbox | Right = Minimap + OSRS Stone HUD */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* 3D Low-Poly Old Testament World */}
          <div className="relative min-h-0 flex-1">
            <WorldCanvas
              myPlayerId={myPlayerId}
              players={players}
              monsters={monsters}
              resources={resources}
              groundItems={groundItems}
              overheadBubbles={overheadBubbles}
              hitsplats={hitsplats}
              digTarget={digTarget}
              cameraYawRef={cameraYawRef}
              onMove={(x, z) => sendMsg({ type: "move", x, z })}
              onInteractResource={(resourceId) => sendMsg({ type: "interact_resource", resourceId })}
              onInteractNpc={(npcId) => sendMsg({ type: "interact_npc", npcId })}
              onInteractMonument={(monumentId) => sendMsg({ type: "interact_monument", monumentId })}
              onAttackMonster={(monsterId) => sendMsg({ type: "attack_monster", monsterId })}
              onPickupItem={(groundItemId) => sendMsg({ type: "pickup_item", groundItemId })}
              onExamine={handleExamine}
            />

            {/* Albion Online Top-Left Hero Portrait & Status Unit Frame */}
            <div className="pointer-events-none absolute left-3 top-12 z-20 flex items-center gap-2 rounded-md border-2 border-[#9e804c] bg-[#1a140e]/88 p-1.5 pr-3 shadow-xl backdrop-blur-xs">
              <div className="relative shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ART_ASSETS.portraits.pilgrim}
                  alt={profile.username}
                  className="h-11 w-11 rounded-full border-2 border-[#e5b83b] object-cover"
                />
                <span className="absolute -bottom-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full border border-[#e5b83b] bg-[#2a1d0f] px-1 text-[9px] font-black text-[#fef08a]">
                  {levelForXp(profile.skills.combat) + Math.floor(levelForXp(profile.skills.prayer) / 2)}
                </span>
              </div>
              <div className="w-32 space-y-1">
                <div className="truncate text-[11px] font-extrabold text-[#fef08a]">{profile.username}</div>
                <div className="relative h-2.5 w-full overflow-hidden rounded-xs border border-black/80 bg-[#3b1514]">
                  <div
                    className="h-full bg-gradient-to-r from-[#b91c1c] to-[#ef4444] transition-all"
                    style={{ width: `${Math.round((profile.hp / Math.max(1, profile.maxHp)) * 100)}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-[8px] font-black text-white drop-shadow">
                    {Math.ceil(profile.hp)}/{profile.maxHp}
                  </span>
                </div>
                <div className="relative h-2 w-full overflow-hidden rounded-xs border border-black/80 bg-[#122638]">
                  <div
                    className="h-full bg-gradient-to-r from-[#0284c7] to-[#38bdf8] transition-all"
                    style={{ width: `${Math.round((profile.prayerPoints / Math.max(1, profile.maxPrayerPoints)) * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Albion Online Top-Center Goliath Boss Frame when near or fighting Champion of Gath */}
            {(() => {
              const goliath = monsters.find((m) => m.species === "goliath" && m.deadUntil <= Date.now());
              if (!goliath) return null;
              const nearGoliath = Math.hypot(profile.x - goliath.x, profile.z - goliath.z) < 18 || goliath.inCombat;
              if (!nearGoliath) return null;
              return (
                <div className="pointer-events-none absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-md border-2 border-[#b91c1c] bg-[#211210]/92 p-1.5 pr-4 shadow-2xl backdrop-blur-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ART_ASSETS.portraits.goliath}
                    alt="Champion of Gath"
                    className="h-12 w-12 rounded-full border-2 border-[#ef4444] object-cover"
                  />
                  <div className="w-44 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-black text-[#fecaca]">
                      <span>Champion of Gath</span>
                      <span className="rounded bg-[#7f1d1d] px-1 text-[9px] text-[#fef08a]">LVL {goliath.level}</span>
                    </div>
                    <div className="relative h-3 w-full overflow-hidden rounded-xs border border-black bg-[#451212]">
                      <div
                        className="h-full bg-gradient-to-r from-[#991b1b] to-[#f87171] transition-all"
                        style={{ width: `${Math.round((goliath.hp / Math.max(1, goliath.maxHp)) * 100)}%` }}
                      />
                      <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-white drop-shadow">
                        {goliath.hp} / {goliath.maxHp}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Floating OSRS XP Drops (Top-Right of Viewport) */}
            <div className="pointer-events-none absolute right-3 top-3 z-20 flex flex-col items-end gap-1">
              {xpDrops.map((drop) => {
                const meta = SKILL_META[drop.skill];
                return (
                  <div
                    key={drop.id}
                    className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-extrabold shadow-lg ${
                      drop.leveledUp
                        ? "border-[#fde047] bg-[#4a3710]/95 text-[#fef08a]"
                        : "border-[#5c4829] bg-[#1a140e]/85 text-white"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" style={{ color: meta.color }} />
                    <span>
                      +{drop.amount} {meta.shortLabel}
                    </span>
                    {drop.leveledUp && (
                      <span className="ml-1 rounded bg-[#f5d76e] px-1 text-[10px] text-[#1a120b]">
                        LVL {drop.newLevel}!
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Classic OSRS Chatbox */}
          <div className="flex h-40 shrink-0 flex-col border-t-2 border-[#6e5630] bg-[#1c160f]">
            <div className="flex items-center justify-between border-b border-[#4a3b26] bg-[#140f0a] px-2 py-1 text-[10px]">
              <div className="flex gap-1">
                {(["all", "public", "game", "quest"] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setChatFilter(tab)}
                    className={`rounded px-2 py-0.5 font-bold uppercase ${
                      chatFilter === tab
                        ? "bg-[#5c4416] text-[#fef08a]"
                        : "text-[#a6987e] hover:bg-[#2a2117]"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <span className="hidden text-[#8c7d65] md:inline">
                Tip: Try <code className="text-[#f5d76e]">wave:Peace to Shiloh!</code> or{" "}
                <code className="text-[#4cf2ff]">glow:cyan:Selling copper!</code>
              </span>
            </div>

            <div className="flex-1 space-y-0.5 overflow-y-auto px-3 py-1.5 font-sans text-xs">
              {filteredChat.map((m) => (
                <div key={m.id} className="leading-snug">
                  {m.username ? (
                    <>
                      <span className="font-extrabold text-[#93c5fd]">{m.username}: </span>
                      <span style={{ color: m.color }}>{m.text}</span>
                    </>
                  ) : (
                    <span style={{ color: m.color }}>{m.text}</span>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatInput.trim()) return;
                sendMsg({ type: "chat", text: chatInput });
                setChatInput("");
              }}
              className="flex border-t border-[#4a3b26] bg-[#140f0a]"
            >
              <span className="flex items-center px-2.5 text-xs font-extrabold text-[#f5d76e]">
                {profile.username}:
              </span>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Say something to nearby pilgrims (try wave:Hello!)..."
                className="flex-1 bg-transparent py-1.5 text-xs text-[#f5edd8] placeholder:text-[#786b56] focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center gap-1 border-l border-[#4a3b26] px-3 text-xs font-bold text-[#f5d76e] hover:bg-[#2a2117]"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>

        {/* Right OSRS Stone HUD Column */}
        <aside className="flex w-[275px] shrink-0 flex-col gap-1.5 border-l-2 border-[#6e5630] bg-[#16110b] p-1.5 sm:w-[300px]">
          <MinimapPanel
            profile={profile}
            players={players}
            monsters={monsters}
            digTarget={digTarget}
            onMove={(x, z) => sendMsg({ type: "move", x, z })}
            onResetNorth={() => {
              cameraYawRef.current = 0;
            }}
          />

          <RightHudPanel
            profile={profile}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            youversionMode={effectiveMode}
            versions={versions}
            onUseItem={(slotIndex) => sendMsg({ type: "use_item", slotIndex })}
            onDropItem={(slotIndex) => sendMsg({ type: "drop_item", slotIndex })}
            onUnequip={(slot: EquipSlot) => sendMsg({ type: "unequip_item", slot })}
            onTogglePrayer={(prayerId) => sendMsg({ type: "toggle_prayer", prayerId })}
            onRemovePrayer={(prayerId) => sendMsg({ type: "remove_prayer", prayerId })}
            onOpenSanctuary={() => setShowSanctuary(true)}
            onOpenManna={() => setShowManna(true)}
            onOpenClueDecoder={() => setShowClueDecoder(true)}
            onChangeBibleVersion={(bibleId, abbr) =>
              sendMsg({ type: "set_bible_version", bibleId, abbr })
            }
            onExamine={handleExamine}
          />
        </aside>
      </div>

      {/* === MODALS === */}
      {showSanctuary && (
        <SanctuaryScrollModal
          bibleId={profile.preferredBibleId}
          versionAbbr={profile.preferredBibleAbbr}
          prayers={profile.prayers}
          liveAppKey={yvStatus.publicAppKey}
          authRedirectUrl={yvStatus.authRedirectUrl}
          overrideAppKey={overrideAppKey}
          onSetOverrideKey={handleSetOverrideKey}
          onChangeBibleVersion={(bibleId, abbr) =>
            sendMsg({ type: "set_bible_version", bibleId, abbr })
          }
          onInscribePrayer={handleInscribePrayer}
          onClose={() => setShowSanctuary(false)}
        />
      )}

      {showManna && (
        <DailyMannaModal
          bibleId={profile.preferredBibleId}
          versionAbbr={profile.preferredBibleAbbr}
          mannaClaimedDate={profile.mannaClaimedDate}
          overrideAppKey={overrideAppKey}
          onClose={() => setShowManna(false)}
          onClaimManna={(votdReference, votdDate) =>
            sendMsg({ type: "claim_manna", votdReference, votdDate })
          }
          onInscribePrayer={handleInscribePrayer}
        />
      )}

      {showClueDecoder && profile.activeClue && (
        <ClueDecoderModal
          activeClue={profile.activeClue}
          bibleId={profile.preferredBibleId}
          overrideAppKey={overrideAppKey}
          onClose={() => setShowClueDecoder(false)}
          onSolveClue={(clueId, matchedUsfm) =>
            sendMsg({ type: "solve_clue", clueId, matchedUsfm })
          }
          onDigNow={() => sendMsg({ type: "dig" })}
        />
      )}

      {npcDialogue && (
        <NpcDialogueModal
          dialogue={npcDialogue}
          bibleId={profile.preferredBibleId}
          overrideAppKey={overrideAppKey}
          onAction={(npcId, actionId) => sendMsg({ type: "npc_action", npcId, actionId })}
          onClose={() => setNpcDialogue(null)}
        />
      )}

      {stoneTablet && (
        <StoneTabletModal
          title={stoneTablet.title}
          usfm={stoneTablet.usfm}
          bibleId={profile.preferredBibleId}
          overrideAppKey={overrideAppKey}
          onInscribePrayer={handleInscribePrayer}
          onClose={() => setStoneTablet(null)}
        />
      )}

      {craftingStation && (
        <CraftingStationModal
          station={craftingStation}
          profile={profile}
          onCraft={(recipeId) => sendMsg({ type: "craft", recipeId })}
          onClose={() => setCraftingStation(null)}
        />
      )}
    </div>
  );
}
