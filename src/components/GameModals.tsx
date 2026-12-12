"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, Flame, Hammer, Sparkles, X } from "lucide-react";
import { getNpcPortrait } from "@/lib/art";
import { CRAFT_RECIPES, ITEMS } from "@/shared/items";
import {
  INK_SCHOOLS,
  type HighlightInk,
  type NpcDialoguePayload,
  type PrivatePlayerProfile,
} from "@/shared/types";
import { levelForXp } from "@/shared/xp";
import { ItemSprite } from "./ItemSprite";

interface PassagePreview {
  reference: string;
  content: string;
  versionAbbr: string;
  source: string;
  usfm: string;
}

function useLivePassage(usfm: string | null, bibleId: number, overrideAppKey: string) {
  const [data, setData] = useState<PassagePreview | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!usfm) return;
    let active = true;
    setLoading(true);
    const headers: Record<string, string> = {};
    if (overrideAppKey.trim()) headers["x-yvp-override-key"] = overrideAppKey.trim();

    fetch(`/api/youversion/passage?usfm=${encodeURIComponent(usfm)}&bibleId=${bibleId}`, { headers })
      .then((r) => r.json() as Promise<Partial<PassagePreview>>)
      .then((json) => {
        if (!active) return;
        setData({
          reference: json.reference || usfm,
          content: json.content || "",
          versionAbbr: json.versionAbbr || "BSB",
          source: json.source || "demo_fallback",
          usfm: json.usfm || usfm,
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [usfm, bibleId, overrideAppKey]);

  return { data, loading };
}

export function NpcDialogueModal({
  dialogue,
  bibleId,
  overrideAppKey,
  onAction,
  onClose,
}: {
  dialogue: NpcDialoguePayload;
  bibleId: number;
  overrideAppKey: string;
  onAction: (npcId: string, actionId: string) => void;
  onClose: () => void;
}) {
  const { data: passage, loading } = useLivePassage(dialogue.usfm, bibleId, overrideAppKey);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-10 sm:items-center sm:pb-4">
      <div className="w-full max-w-xl overflow-hidden rounded-md border-[3px] border-[#8c7042] bg-[#efe1bf] text-[#291d11] shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[#a88a56] bg-[#362819] px-4 py-2.5 text-[#f5edd8]">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={getNpcPortrait(dialogue.npcId)}
              alt={dialogue.npcName}
              className="h-12 w-12 rounded-full border-2 border-[#e5b83b] object-cover shadow-md"
            />
            <div>
              <div className="text-sm font-extrabold text-[#f5d76e]">{dialogue.npcName}</div>
              <div className="text-[11px] text-[#cbbba0]">{dialogue.npcTitle}</div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded border border-[#6e5a3b] p-1 text-[#cbbba0] hover:bg-[#4d3924]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div className="flex gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={getNpcPortrait(dialogue.npcId)}
              alt={dialogue.npcName}
              className="hidden h-24 w-24 shrink-0 rounded border-2 border-[#9e7d45] object-cover shadow-md sm:block"
            />
            <div className="space-y-2 text-sm leading-relaxed font-medium">
              {dialogue.lines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          </div>

          {/* Live YouVersion Scripture Anchor */}
          <div className="rounded border border-[#b39562] bg-[#e3d1a6] p-3">
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#6e5218]">
              <span className="flex items-center gap-1">
                <BookOpen className="h-3.5 w-3.5" />
                Scripture Chronicle · {passage?.reference || dialogue.usfm}
              </span>
              <span>
                {passage?.source === "youversion_live" ? "YouVersion Live" : passage?.versionAbbr || "BSB"}
              </span>
            </div>
            <p className="font-serif text-xs leading-relaxed text-[#382815]">
              {loading ? "Unrolling scroll..." : passage?.content}
            </p>
          </div>

          {/* Dialogue Actions */}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {dialogue.actions.map((act) => (
              <button
                key={act.id}
                onClick={() => {
                  onAction(dialogue.npcId, act.id);
                  onClose();
                }}
                className={`rounded border px-3.5 py-2 text-xs font-extrabold transition ${
                  act.style === "primary"
                    ? "border-[#8c6419] bg-[#5c4012] text-[#fef08a] hover:bg-[#755218]"
                    : act.style === "scripture"
                      ? "border-[#366091] bg-[#213e61] text-[#dbeafe] hover:bg-[#2c5280]"
                      : "border-[#8c754d] bg-[#d6c296] text-[#291d11] hover:bg-[#c9b17e]"
                }`}
              >
                {act.label}
              </button>
            ))}
            <button
              onClick={onClose}
              className="rounded border border-[#8c754d] bg-[#d6c296] px-3.5 py-2 text-xs font-bold text-[#291d11] hover:bg-[#c9b17e]"
            >
              Farewell
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StoneTabletModal({
  title,
  usfm,
  bibleId,
  overrideAppKey,
  onInscribePrayer,
  onClose,
}: {
  title: string;
  usfm: string;
  bibleId: number;
  overrideAppKey: string;
  onInscribePrayer: (payload: {
    usfm: string;
    reference: string;
    text: string;
    bibleId: number;
    versionAbbr: string;
    ink: HighlightInk;
    colorHex: string;
    syncedWithYouVersion: boolean;
  }) => void;
  onClose: () => void;
}) {
  const { data: passage, loading } = useLivePassage(usfm, bibleId, overrideAppKey);
  const [ink, setInk] = useState<HighlightInk>("sapphire");
  const [done, setDone] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-md border-[3px] border-[#8c816d] bg-[#24211c] text-[#f2ece0] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#575044] bg-[#171512] px-4 py-3">
          <div>
            <h2 className="text-base font-extrabold text-[#f5d76e]">{title}</h2>
            <p className="text-[11px] text-[#b8ae9c]">
              Inscribed Memorial Stone · Live YouVersion Passage ({usfm})
            </p>
          </div>
          <button onClick={onClose} className="rounded border border-[#575044] p-1 hover:bg-[#332e27]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded border border-[#736a5a] bg-[#302c25] p-4 text-center shadow-inner">
            <div className="mb-2 text-xs font-extrabold tracking-widest text-[#e5c158] uppercase">
              {passage?.reference || usfm} ({passage?.versionAbbr || "BSB"})
            </div>
            <p className="font-serif text-base leading-relaxed text-[#f7f2e6]">
              {loading ? "Deciphering limestone carving..." : `“${passage?.content}”`}
            </p>
          </div>

          {passage && (
            <div className="rounded border border-[#4f473a] bg-[#1a1814] p-3">
              <div className="mb-2 text-[11px] font-bold text-[#d4c39d]">
                Copy this carving into your Living Prayer Book:
              </div>
              <div className="mb-3 grid grid-cols-4 gap-1.5">
                {(Object.keys(INK_SCHOOLS) as HighlightInk[]).map((k) => {
                  const s = INK_SCHOOLS[k];
                  return (
                    <button
                      key={k}
                      onClick={() => setInk(k)}
                      className={`rounded border px-2 py-1.5 text-[10px] font-bold transition ${
                        ink === k
                          ? "border-white bg-[#332b20] text-white"
                          : "border-[#4a4134] bg-[#211d18] text-[#b8a98a]"
                      }`}
                    >
                      <span
                        className="mb-0.5 inline-block h-2.5 w-2.5 rounded-full align-middle mr-1"
                        style={{ backgroundColor: s.uiColor }}
                      />
                      {k.toUpperCase()}
                    </button>
                  );
                })}
              </div>
              <button
                disabled={done}
                onClick={() => {
                  onInscribePrayer({
                    usfm: passage.usfm,
                    reference: passage.reference,
                    text: passage.content,
                    bibleId,
                    versionAbbr: passage.versionAbbr,
                    ink,
                    colorHex: INK_SCHOOLS[ink].hex,
                    syncedWithYouVersion: passage.source === "youversion_live",
                  });
                  setDone(true);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded border border-[#c99b3c] bg-[#5c4416] py-2 text-xs font-extrabold text-[#fef08a] hover:bg-[#75571d] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {done ? "Inscribed into Prayer Book!" : `Inscribe as ${INK_SCHOOLS[ink].name}`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CraftingStationModal({
  station,
  profile,
  onCraft,
  onClose,
}: {
  station: "hearth" | "furnace";
  profile: PrivatePlayerProfile;
  onCraft: (recipeId: string) => void;
  onClose: () => void;
}) {
  const recipes = CRAFT_RECIPES.filter((r) => r.station === station);
  const craftLvl = levelForXp(profile.skills.craftsmanship);

  const countInInv = (itemId: string) =>
    profile.inventory.reduce((acc, s) => (s && s.itemId === itemId ? acc + s.quantity : acc), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-md border-[3px] border-[#8c7042] bg-[#211a12] text-[#f2e8d0] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#5c4829] bg-[#17120c] px-4 py-3">
          <div className="flex items-center gap-2">
            {station === "hearth" ? (
              <Flame className="h-5 w-5 text-[#f97316]" />
            ) : (
              <Hammer className="h-5 w-5 text-[#eab308]" />
            )}
            <div>
              <h2 className="text-base font-extrabold text-[#f5d76e]">
                {station === "hearth" ? "Jacob's Cooking Hearth" : "Bezalel's Bronze Furnace & Anvil"}
              </h2>
              <p className="text-[11px] text-[#b8a98a]">Your Craftsmanship Level: {craftLvl}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded border border-[#5c4829] p-1 hover:bg-[#36291a]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[68vh] space-y-2.5 overflow-y-auto p-4">
          {recipes.map((rec) => {
            const hasLvl = craftLvl >= rec.levelReq;
            const hasIngs = rec.ingredients.every((i) => countInInv(i.itemId) >= i.quantity);
            const canCraft = hasLvl && hasIngs;

            return (
              <div
                key={rec.id}
                className="flex items-center justify-between gap-3 rounded border border-[#4f402b] bg-[#18120c] p-3"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#5c4c33] bg-[#2a2117]">
                    <ItemSprite itemId={rec.outputItemId} size={32} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-[#f5d76e]">{rec.name}</span>
                      <span className="text-[10px] text-[#a6987e]">
                        Lvl {rec.levelReq} · +{rec.xp} XP
                      </span>
                    </div>
                    <p className="text-[11px] text-[#cbbba0]">{rec.description}</p>
                    <div className="mt-1 flex flex-wrap gap-2 text-[10px]">
                      {rec.ingredients.map((ing) => {
                        const have = countInInv(ing.itemId);
                        const ok = have >= ing.quantity;
                        return (
                          <span
                            key={ing.itemId}
                            className={`rounded px-1.5 py-0.5 font-semibold ${
                              ok ? "bg-[#1a331d] text-[#86efac]" : "bg-[#381b18] text-[#fca5a5]"
                            }`}
                          >
                            {ITEMS[ing.itemId]?.name}: {have}/{ing.quantity}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <button
                  disabled={!canCraft}
                  onClick={() => onCraft(rec.id)}
                  className="shrink-0 rounded border border-[#c99b3c] bg-[#5c4416] px-3 py-1.5 text-xs font-extrabold text-[#fef08a] hover:bg-[#75571d] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {station === "hearth" ? "Cook" : "Forge"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
