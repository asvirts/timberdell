"use client";

import React, { useState } from "react";
import {
  Backpack,
  BarChart3,
  BookMarked,
  ScrollText,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  BookOpen,
} from "lucide-react";
import { ITEMS } from "@/shared/items";
import { getNpcPortrait } from "@/lib/art";
import { CLUE_SCROLLS, QUESTS } from "@/shared/quests";
import {
  INK_SCHOOLS,
  type EquipSlot,
  type PrivatePlayerProfile,
  type QuestId,
} from "@/shared/types";
import { ALL_SKILLS, levelForXp, SKILL_META, xpProgress } from "@/shared/xp";
import { ItemSprite } from "./ItemSprite";

export type HudTab = "inventory" | "skills" | "prayers" | "quests" | "equipment" | "codex";

interface BibleVersionOption {
  id: number;
  abbreviation: string;
  title: string;
}

interface RightHudPanelProps {
  profile: PrivatePlayerProfile;
  activeTab: HudTab;
  onTabChange: (tab: HudTab) => void;
  youversionMode: "youversion_live" | "demo_fallback";
  versions: BibleVersionOption[];
  onUseItem: (slotIndex: number) => void;
  onDropItem: (slotIndex: number) => void;
  onUnequip: (slot: EquipSlot) => void;
  onTogglePrayer: (prayerId: string) => void;
  onRemovePrayer: (prayerId: string) => void;
  onOpenSanctuary: () => void;
  onOpenManna: () => void;
  onOpenClueDecoder: () => void;
  onChangeBibleVersion: (bibleId: number, abbr: string) => void;
  onExamine: (text: string) => void;
}

export function RightHudPanel({
  profile,
  activeTab,
  onTabChange,
  youversionMode,
  versions,
  onUseItem,
  onDropItem,
  onUnequip,
  onTogglePrayer,
  onRemovePrayer,
  onOpenSanctuary,
  onOpenManna,
  onOpenClueDecoder,
  onChangeBibleVersion,
  onExamine,
}: RightHudPanelProps) {
  const [invMenuSlot, setInvMenuSlot] = useState<number | null>(null);

  const totalLevel = ALL_SKILLS.reduce((sum, s) => sum + levelForXp(profile.skills[s]), 0);

  const eqStats = (() => {
    let atk = 0;
    let def = 0;
    let pry = 0;
    for (const id of Object.values(profile.equipment)) {
      if (!id) continue;
      const d = ITEMS[id];
      if (!d) continue;
      atk += d.attackBonus ?? 0;
      def += d.defenseBonus ?? 0;
      pry += d.prayerBonus ?? 0;
    }
    return { atk, def, pry };
  })();

  const tabs: Array<{ id: HudTab; icon: React.ReactNode; label: string }> = [
    { id: "inventory", icon: <Backpack className="h-4 w-4" />, label: "Inventory" },
    { id: "skills", icon: <BarChart3 className="h-4 w-4" />, label: "Skills" },
    { id: "prayers", icon: <Sparkles className="h-4 w-4" />, label: "Prayers" },
    { id: "quests", icon: <ScrollText className="h-4 w-4" />, label: "Quests" },
    { id: "equipment", icon: <Shield className="h-4 w-4" />, label: "Gear" },
    { id: "codex", icon: <BookMarked className="h-4 w-4" />, label: "YouVersion" },
  ];

  return (
    <div className="osrs-panel flex flex-1 flex-col overflow-hidden">
      {/* OSRS Tab Strip */}
      <div className="grid grid-cols-6 border-b-2 border-[#5c492d] bg-[#18120c]">
        {tabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => onTabChange(t.id)}
              title={t.label}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[9px] font-bold transition ${
                active
                  ? "border-b-2 border-[#f5d76e] bg-[#36291a] text-[#f5d76e]"
                  : "text-[#a6987e] hover:bg-[#261d14] hover:text-[#e6dec5]"
              }`}
            >
              {t.icon}
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-2.5">
        {/* === INVENTORY (28 OSRS SLOTS) === */}
        {activeTab === "inventory" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[10px] text-[#b8a98a]">
              <span>Click to Use/Equip · Right-click to Drop</span>
              <span>
                {profile.inventory.filter(Boolean).length}/28
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {profile.inventory.map((slot, idx) => {
                const def = slot ? ITEMS[slot.itemId] : null;
                return (
                  <div key={idx} className="relative">
                    <button
                      onClick={() => {
                        setInvMenuSlot(null);
                        if (!slot || !def) return;
                        onUseItem(idx);
                        if (def.clueId) onOpenClueDecoder();
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        if (slot) setInvMenuSlot(invMenuSlot === idx ? null : idx);
                      }}
                      title={
                        def
                          ? `${def.name}${slot && slot.quantity > 1 ? ` (x${slot.quantity})` : ""} — ${def.examine}`
                          : "Empty pouch slot"
                      }
                      className={`relative flex h-12 w-full items-center justify-center rounded border transition ${
                        slot
                          ? "border-[#5c4a30] bg-[#2a2117] hover:border-[#e5b83b] hover:bg-[#3a2d1e]"
                          : "border-[#33281b] bg-[#1a140e]/70"
                      }`}
                    >
                      {slot && <ItemSprite itemId={slot.itemId} size={30} />}
                      {slot && slot.quantity > 1 && (
                        <span className="absolute left-1 top-0.5 text-[10px] font-extrabold text-[#fef08a] drop-shadow-[0_1px_1px_#000]">
                          {slot.quantity}
                        </span>
                      )}
                      {def?.clueId && (
                        <span className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full bg-[#fde047]" />
                      )}
                    </button>

                    {invMenuSlot === idx && slot && def && (
                      <div
                        className="absolute right-0 top-12 z-30 w-32 border border-[#8c7042] bg-[#1b150f] text-left shadow-xl"
                        onMouseLeave={() => setInvMenuSlot(null)}
                      >
                        <button
                          onClick={() => {
                            onUseItem(idx);
                            if (def.clueId) onOpenClueDecoder();
                            setInvMenuSlot(null);
                          }}
                          className="block w-full px-2 py-1 text-[11px] font-bold text-[#f5d76e] hover:bg-[#382b1c]"
                        >
                          {def.equipSlot ? "Equip" : def.healAmount ? "Eat" : def.clueId ? "Decode" : "Use"}
                        </button>
                        <button
                          onClick={() => {
                            onExamine(`${def.name}: ${def.examine}`);
                            setInvMenuSlot(null);
                          }}
                          className="block w-full px-2 py-1 text-[11px] text-[#e6dec5] hover:bg-[#382b1c]"
                        >
                          Examine
                        </button>
                        <button
                          onClick={() => {
                            onDropItem(idx);
                            setInvMenuSlot(null);
                          }}
                          className="block w-full px-2 py-1 text-[11px] text-[#fca5a5] hover:bg-[#382b1c]"
                        >
                          Drop
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* === SKILLS === */}
        {activeTab === "skills" && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              {ALL_SKILLS.map((skill) => {
                const xp = profile.skills[skill];
                const prog = xpProgress(xp);
                const meta = SKILL_META[skill];
                return (
                  <div
                    key={skill}
                    title={`${meta.label}: ${xp} XP (${prog.nextLevelXp - xp} XP to lvl ${prog.level + 1})\n${meta.description}`}
                    className="rounded border border-[#4f3f29] bg-[#1c160f] p-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold" style={{ color: meta.color }}>
                        {meta.label}
                      </span>
                      <span className="text-xs font-extrabold text-[#fef08a]">
                        {prog.level}/99
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#120e09]">
                      <div
                        className="h-full transition-all"
                        style={{ width: `${prog.percent}%`, backgroundColor: meta.color }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[9px] text-[#96876d]">
                      <span>{xp.toLocaleString()} XP</span>
                      <span>{Math.round(prog.percent)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="rounded border border-[#5c4829] bg-[#17120c] px-3 py-2 text-center text-xs font-extrabold text-[#f5d76e]">
              Total Level: {totalLevel}
            </div>
          </div>
        )}

        {/* === LIVING PRAYER BOOK (YOUVERSION HIGHLIGHTS) === */}
        {activeTab === "prayers" && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded border border-[#4f3f29] bg-[#16110c] px-2.5 py-2">
              <div className="text-[11px]">
                <span className="font-bold text-[#7dd3fc]">
                  Prayer: {Math.ceil(profile.prayerPoints)}/{profile.maxPrayerPoints}
                </span>
                <div className="text-[9px] text-[#96876d]">
                  Recharge at Bronze Altar in Shiloh
                </div>
              </div>
              <button
                onClick={onOpenSanctuary}
                className="flex items-center gap-1 rounded border border-[#c99b3c] bg-[#5c4416] px-2.5 py-1 text-[10px] font-extrabold text-[#fef08a] hover:bg-[#75571d]"
              >
                <BookOpen className="h-3 w-3" />
                Inscribe Verse
              </button>
            </div>

            <div className="space-y-1.5">
              {profile.prayers.map((pr) => {
                const school = INK_SCHOOLS[pr.ink];
                const isActive = profile.activePrayerIds.includes(pr.id);
                return (
                  <div
                    key={pr.id}
                    className={`rounded border p-2 transition ${
                      isActive
                        ? "border-[#fde047] bg-[#332712] shadow-[0_0_10px_rgba(250,204,21,0.2)]"
                        : "border-[#4a3b26] bg-[#1b150f] hover:border-[#7d6a49]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        onClick={() => onTogglePrayer(pr.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: school.uiColor }}
                          />
                          <span className="truncate text-xs font-extrabold text-[#f5edd8]">
                            {pr.reference}
                          </span>
                          <span className="rounded bg-black/40 px-1 text-[9px] font-bold text-[#cbbba0]">
                            {pr.versionAbbr}
                          </span>
                          {isActive && (
                            <span className="rounded bg-[#6e5016] px-1 text-[9px] font-extrabold text-[#fef08a]">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] font-bold" style={{ color: school.uiColor }}>
                          {school.name} · {school.effectShort}
                        </div>
                        <p className="mt-1 line-clamp-2 font-serif text-[10px] italic text-[#cbbba0]">
                          &ldquo;{pr.text}&rdquo;
                        </p>
                      </button>
                      <button
                        onClick={() => onRemovePrayer(pr.id)}
                        title="Remove Prayer Scroll"
                        className="p-1 text-[#786b56] hover:text-[#fca5a5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* === QUEST JOURNAL === */}
        {activeTab === "quests" && (
          <div className="space-y-2">
            {profile.activeClue && (
              <div className="rounded border-2 border-[#c99b3c] bg-[#2e2312] p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-[#fde047]">
                    Active Clue Scroll
                  </span>
                  <button
                    onClick={onOpenClueDecoder}
                    className="rounded bg-[#6e5016] px-2 py-0.5 text-[10px] font-bold text-[#fef08a] hover:bg-[#8a651d]"
                  >
                    Open Decoder
                  </button>
                </div>
                <div className="mt-1 text-[10px] text-[#e6d5ad]">
                  {CLUE_SCROLLS[profile.activeClue.clueId]?.title}:{" "}
                  {profile.activeClue.digRevealed
                    ? `Dig spot revealed! ${CLUE_SCROLLS[profile.activeClue.clueId]?.digLocationHint}`
                    : "Search Scripture to reveal dig spot."}
                </div>
              </div>
            )}

            {(Object.keys(QUESTS) as QuestId[]).map((qId) => {
              const def = QUESTS[qId];
              const prog = profile.quests[qId];
              const color =
                prog.status === "completed"
                  ? "#7dff8a"
                  : prog.status === "in_progress"
                    ? "#fde047"
                    : "#f87171";
              const stageText =
                prog.status === "completed"
                  ? def.stages[def.stages.length - 1]
                  : def.stages[Math.min(prog.stage, def.stages.length - 2)];

              return (
                <div key={qId} className="flex gap-2 rounded border border-[#4a3b26] bg-[#1a140e] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getNpcPortrait(def.giverNpcId)}
                    alt={def.giverName}
                    className="h-11 w-11 shrink-0 rounded border border-[#8c7042] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-xs font-extrabold" style={{ color }}>
                        {def.title}
                      </span>
                      <span className="shrink-0 rounded bg-[#2b2116] px-1.5 py-0.5 text-[9px] font-bold text-[#cbbba0]">
                        {def.scriptureRefLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-[#d6cbb3]">{stageText}</p>
                    <div className="mt-1 text-[9px] text-[#96876d]">
                      Reward: {def.rewardSummary}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* === EQUIPMENT === */}
        {activeTab === "equipment" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {(["head", "body", "weapon", "shield"] as EquipSlot[]).map((slot) => {
                const itemId = profile.equipment[slot];
                const def = itemId ? ITEMS[itemId] : null;
                return (
                  <button
                    key={slot}
                    disabled={!def}
                    onClick={() => def && onUnequip(slot)}
                    title={def ? `Click to unequip ${def.name}` : `Empty ${slot} slot`}
                    className="flex items-center gap-2 rounded border border-[#5c4829] bg-[#1a140e] p-2 text-left hover:border-[#e5b83b] disabled:opacity-65"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[#4a3b26] bg-[#292016]">
                      {itemId ? <ItemSprite itemId={itemId} size={28} /> : <span className="text-[9px] uppercase text-[#6e5f4a]">{slot}</span>}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[9px] font-bold uppercase text-[#96876d]">{slot}</div>
                      <div className="truncate text-[11px] font-bold text-[#f5edd8]">
                        {def ? def.name : "None"}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded border border-[#4f3f29] bg-[#17120c] p-2.5 text-center text-[11px]">
              <div>
                <div className="text-[9px] uppercase text-[#96876d]">Attack</div>
                <div className="font-extrabold text-[#fca5a5]">+{eqStats.atk}</div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-[#96876d]">Defense</div>
                <div className="font-extrabold text-[#93c5fd]">+{eqStats.def}</div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-[#96876d]">Prayer</div>
                <div className="font-extrabold text-[#fde047]">+{eqStats.pry}</div>
              </div>
            </div>
          </div>
        )}

        {/* === YOUVERSION CODEX & PLATFORM HUB === */}
        {activeTab === "codex" && (
          <div className="space-y-2.5">
            <div className="rounded border border-[#5c4829] bg-[#18120c] p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#f5d76e]">YouVersion Platform</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                    youversionMode === "youversion_live"
                      ? "bg-[#1a3822] text-[#7dff8a]"
                      : "bg-[#3b2f1c] text-[#fde68a]"
                  }`}
                >
                  {youversionMode === "youversion_live" ? "Live API" : "OT Demo"}
                </span>
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-[#cbbba0]">
                Powers Living Prayer Highlights, Prophetic Clue Search, Daily Manna VOTD, and Stone Tablet Passages.
              </p>

              <div className="mt-2">
                <label className="mb-1 block text-[10px] font-bold text-[#b8a98a]">
                  Active Bible Translation
                </label>
                <select
                  value={profile.preferredBibleId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    const found = versions.find((v) => v.id === id);
                    if (found) onChangeBibleVersion(found.id, found.abbreviation);
                  }}
                  className="w-full rounded border border-[#6e5a3b] bg-[#120e09] px-2 py-1.5 text-xs font-bold text-[#f5d76e]"
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.abbreviation} — {v.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-1.5">
              <button
                onClick={onOpenSanctuary}
                className="flex items-center justify-between rounded border border-[#c99b3c] bg-[#362814] px-3 py-2 text-left text-xs font-bold text-[#fef08a] hover:bg-[#4a371b]"
              >
                <span className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4" />
                  Sanctuary Scroll Reader
                </span>
                <span className="text-[10px] text-[#cbbba0]">Highlights → Prayers</span>
              </button>

              <button
                onClick={onOpenManna}
                className="flex items-center justify-between rounded border border-[#6e5a3b] bg-[#241c13] px-3 py-2 text-left text-xs font-bold text-[#f5edd8] hover:bg-[#33271a]"
              >
                <span className="flex items-center gap-2">
                  <Sun className="h-4 w-4 text-[#f5d76e]" />
                  Daily Manna (VOTD)
                </span>
                <span className="text-[10px] text-[#cbbba0]">+50% XP Buff</span>
              </button>

              <button
                onClick={onOpenClueDecoder}
                disabled={!profile.activeClue}
                className="flex items-center justify-between rounded border border-[#6e5a3b] bg-[#241c13] px-3 py-2 text-left text-xs font-bold text-[#f5edd8] hover:bg-[#33271a] disabled:opacity-45"
              >
                <span className="flex items-center gap-2">
                  <ScrollText className="h-4 w-4 text-[#93c5fd]" />
                  Prophetic Clue Decoder
                </span>
                <span className="text-[10px] text-[#cbbba0]">
                  {profile.activeClue ? "Active Scroll" : "Open Scroll in Bag"}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
