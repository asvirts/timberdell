"use client";

import React, { useEffect, useRef } from "react";
import { Compass, Heart, Sparkles, Flame } from "lucide-react";
import type { MonsterRuntimeState, PrivatePlayerProfile, PublicPlayerState } from "@/shared/types";
import {
  getTerrainAt,
  WORLD_MONUMENTS,
  WORLD_NPCS,
  WORLD_SIZE,
  WORLD_ZONES,
} from "@/shared/worldData";

interface MinimapPanelProps {
  profile: PrivatePlayerProfile;
  players: PublicPlayerState[];
  monsters: MonsterRuntimeState[];
  digTarget: { x: number; z: number; title: string } | null;
  onMove: (x: number, z: number) => void;
  onResetNorth: () => void;
  onQuickPrayAltar?: () => void;
}

export function MinimapPanel({
  profile,
  players,
  monsters,
  digTarget,
  onMove,
  onResetNorth,
}: MinimapPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const terrainCacheRef = useRef<HTMLCanvasElement | null>(null);

  // Pre-render static 64x64 terrain bitmap once
  useEffect(() => {
    const off = document.createElement("canvas");
    off.width = 160;
    off.height = 160;
    const ctx = off.getContext("2d");
    if (!ctx) return;

    const scale = 160 / WORLD_SIZE;
    for (let z = 0; z < WORLD_SIZE; z++) {
      for (let x = 0; x < WORLD_SIZE; x++) {
        const kind = getTerrainAt(x, z);
        ctx.fillStyle =
          kind === "water"
            ? "#3f878f"
            : kind === "road"
              ? "#ccb386"
              : kind === "stone"
                ? "#c9bc9e"
                : kind === "quarry"
                  ? "#c48e60"
                  : kind === "farmland"
                    ? "#aa8758"
                    : kind === "sand"
                      ? "#dbc291"
                      : "#c7ba80";
        ctx.fillRect(x * scale, z * scale, Math.ceil(scale), Math.ceil(scale));
      }
    }
    terrainCacheRef.current = off;
  }, []);

  // Draw live minimap dots
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !terrainCacheRef.current) return;

    const W = canvas.width;
    const H = canvas.height;
    const scale = W / WORLD_SIZE;

    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(terrainCacheRef.current, 0, 0, W, H);

    // Monuments (altar, pillar, hearth, furnace)
    for (const mon of WORLD_MONUMENTS) {
      ctx.fillStyle =
        mon.kind === "manna_pillar"
          ? "#fde047"
          : mon.kind === "altar"
            ? "#38bdf8"
            : "#f59e0b";
      ctx.fillRect(mon.x * scale - 2, mon.z * scale - 2, 4, 4);
    }

    // NPCs (yellow dots)
    for (const npc of WORLD_NPCS) {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(npc.x * scale, npc.z * scale, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Alive monsters (red dots)
    const now = Date.now();
    for (const m of monsters) {
      if (m.deadUntil > now) continue;
      ctx.fillStyle = m.species === "goliath" ? "#ff1f1f" : "#f97316";
      ctx.beginPath();
      ctx.arc(m.x * scale, m.z * scale, m.species === "goliath" ? 3.5 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Other players (cyan dots)
    for (const pl of players) {
      if (pl.id === profile.id) continue;
      ctx.fillStyle = "#22d3ee";
      ctx.beginPath();
      ctx.arc(pl.x * scale, pl.z * scale, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dig target (gold pulsing ring + X)
    if (digTarget) {
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(digTarget.x * scale, digTarget.z * scale, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Local player (white dot with dark ring)
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(profile.x * scale, profile.z * scale, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [profile.id, profile.x, profile.z, players, monsters, digTarget]);

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const rz = (e.clientY - rect.top) / rect.height;
    onMove(rx * WORLD_SIZE, rz * WORLD_SIZE);
  };

  // Current zone name
  const currentZone =
    WORLD_ZONES.find((z) => Math.hypot(profile.x - z.x, profile.z - z.z) <= z.radius) ?? {
      name: "Wilds of Canaan",
      subtitle: "Click minimap to travel",
      color: "#d4c39d",
    };

  const hpPct = Math.round((profile.hp / Math.max(1, profile.maxHp)) * 100);
  const prayerPct = Math.round((profile.prayerPoints / Math.max(1, profile.maxPrayerPoints)) * 100);
  const mannaActive = profile.mannaBuffUntil > Date.now();

  return (
    <div className="osrs-panel flex flex-col gap-2 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-bold tracking-wide" style={{ color: currentZone.color }}>
            {currentZone.name}
          </div>
          <div className="truncate text-[10px] text-[#b8a98a]">{currentZone.subtitle}</div>
        </div>
        <button
          onClick={onResetNorth}
          title="Snap Camera North"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#8f7852] bg-[#2a2016] text-[#f5d76e] hover:bg-[#3d2f21]"
        >
          <Compass className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center gap-2.5">
        {/* OSRS Status Orbs */}
        <div className="flex flex-col gap-1.5">
          <div
            title={`Health: ${Math.ceil(profile.hp)} / ${profile.maxHp}`}
            className="relative flex h-11 w-11 flex-col items-center justify-center overflow-hidden rounded-full border-2 border-[#7d6a49] bg-[#291715]"
          >
            <div
              className="absolute bottom-0 left-0 right-0 bg-[#b82828]/85 transition-all"
              style={{ height: `${hpPct}%` }}
            />
            <Heart className="relative z-10 h-3.5 w-3.5 text-[#ffd6d6]" />
            <span className="relative z-10 text-[10px] font-extrabold text-white drop-shadow">
              {Math.ceil(profile.hp)}
            </span>
          </div>

          <div
            title={`Prayer Points: ${Math.ceil(profile.prayerPoints)} / ${profile.maxPrayerPoints}`}
            className="relative flex h-11 w-11 flex-col items-center justify-center overflow-hidden rounded-full border-2 border-[#7d6a49] bg-[#13222e]"
          >
            <div
              className="absolute bottom-0 left-0 right-0 bg-[#2589bd]/85 transition-all"
              style={{ height: `${prayerPct}%` }}
            />
            <Sparkles className="relative z-10 h-3.5 w-3.5 text-[#d9f4ff]" />
            <span className="relative z-10 text-[10px] font-extrabold text-white drop-shadow">
              {Math.ceil(profile.prayerPoints)}
            </span>
          </div>

          <div
            title={mannaActive ? "Daily Manna Blessing active (+50% all XP!)" : "Visit the Pillar of Cloud for Daily Manna"}
            className={`relative flex h-9 w-11 flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold ${
              mannaActive
                ? "border-[#f5d76e] bg-[#4a3a14] text-[#fef08a]"
                : "border-[#5c4c33] bg-[#1f1912] text-[#96876d]"
            }`}
          >
            <Flame className="h-3 w-3" />
            <span>{mannaActive ? "+50%" : "VOTD"}</span>
          </div>
        </div>

        {/* Clickable Circular Minimap */}
        <div className="relative mx-auto">
          <canvas
            ref={canvasRef}
            width={160}
            height={160}
            onClick={handleMinimapClick}
            title="Click anywhere on the map to walk there"
            className="h-[148px] w-[148px] cursor-crosshair rounded-full border-[3px] border-[#8c754d] shadow-[inset_0_0_12px_rgba(0,0,0,0.8)]"
          />
          <div className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded bg-black/65 px-1 text-[9px] font-bold text-[#f5d76e]">
            N
          </div>
        </div>
      </div>

      {/* Tiny Legend */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 text-[9px] text-[#b8a98a]">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-white" />You</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#22d3ee]" />Players</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#facc15]" />NPCs</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#f97316]" />Foes</span>
      </div>
    </div>
  );
}
