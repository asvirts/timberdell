"use client";

import React, { useEffect, useState } from "react";
import { Flame, Sparkles, Sun, X, CheckCircle2 } from "lucide-react";
import { ART_ASSETS } from "@/lib/art";
import { INK_SCHOOLS, type HighlightInk } from "@/shared/types";

interface VotdData {
  source: "youversion_live" | "demo_fallback";
  day: number;
  dateIso: string;
  usfm: string;
  reference: string;
  content: string;
  imageUrl: string | null;
  imageAttribution: string | null;
  bibleId: number;
}

interface DailyMannaModalProps {
  bibleId: number;
  versionAbbr: string;
  mannaClaimedDate: string | null;
  overrideAppKey: string;
  onClose: () => void;
  onClaimManna: (votdReference: string, votdDate: string) => void;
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
}

export function DailyMannaModal({
  bibleId,
  versionAbbr,
  mannaClaimedDate,
  overrideAppKey,
  onClose,
  onClaimManna,
  onInscribePrayer,
}: DailyMannaModalProps) {
  const [votd, setVotd] = useState<VotdData | null>(null);
  const [loading, setLoading] = useState(true);
  const [inscribed, setInscribed] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const headers: Record<string, string> = {};
        if (overrideAppKey.trim()) headers["x-yvp-override-key"] = overrideAppKey.trim();
        const res = await fetch(`/api/youversion/votd?bibleId=${bibleId}`, { headers });
        const data = (await res.json()) as VotdData;
        if (active) setVotd(data);
      } catch {
        // Ignore transient network errors
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [bibleId, overrideAppKey]);

  const alreadyClaimed = Boolean(votd && mannaClaimedDate === votd.dateIso);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-xl overflow-hidden rounded-md border-[3px] border-[#c99b3c] bg-[#1d1710] text-[#f5edd8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#5c4829] bg-[#14100a] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Sun className="h-5 w-5 text-[#f5d76e]" />
            <div>
              <h2 className="text-base font-extrabold tracking-wide text-[#f5d76e]">
                Pillar of Cloud — Daily Manna
              </h2>
              <p className="text-[11px] text-[#b8a98a]">
                Powered by YouVersion Verse of the Day API
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded border border-[#5c4829] p-1 text-[#cbbba0] hover:bg-[#36291a]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          {loading || !votd ? (
            <div className="py-10 text-center text-xs text-[#cbbba0]">
              Consulting the Pillar of Cloud for today&apos;s Verse of the Day...
            </div>
          ) : (
            <div className="space-y-4">
              {/* Visual Verse Art Banner */}
              <div className="relative overflow-hidden rounded border border-[#a8823c] bg-gradient-to-br from-[#3b2b14] via-[#2b1f10] to-[#1a1824] p-6 text-center shadow-inner">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={votd.imageUrl || ART_ASSETS.shilohHero}
                  alt={votd.reference}
                  className="absolute inset-0 h-full w-full object-cover opacity-42"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#17110a]/85 via-[#17110a]/45 to-[#17110a]/60" />
                <div className="relative z-10">
                  <div className="mb-2 flex items-center justify-center gap-2">
                    <span className="rounded bg-black/55 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#f5d76e]">
                      Day {votd.day} · {votd.dateIso}
                    </span>
                    <span className="rounded bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-[#93c5fd]">
                      {votd.source === "youversion_live" ? "YouVersion Live VOTD" : "Curated OT VOTD"}
                    </span>
                  </div>
                  <p className="font-serif text-base leading-relaxed text-[#fff7e2] drop-shadow">
                    &ldquo;{votd.content}&rdquo;
                  </p>
                  <div className="mt-2 text-xs font-extrabold tracking-wide text-[#f5d76e]">
                    — {votd.reference} ({versionAbbr})
                  </div>
                  {votd.imageAttribution && (
                    <div className="mt-1 text-[10px] text-[#cbbba0]/80">{votd.imageAttribution}</div>
                  )}
                </div>
              </div>

              {/* Reward Breakdown */}
              <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className="rounded border border-[#4f402b] bg-[#16110c] p-2">
                  <div className="font-bold text-[#fde047]">+50% All XP</div>
                  <div className="text-[10px] text-[#a6987e]">15-Min Manna Buff</div>
                </div>
                <div className="rounded border border-[#4f402b] bg-[#16110c] p-2">
                  <div className="font-bold text-[#fef3c7]">2x Manna Wafers</div>
                  <div className="text-[10px] text-[#a6987e]">+15 HP & +15 Prayer</div>
                </div>
                <div className="rounded border border-[#4f402b] bg-[#16110c] p-2">
                  <div className="font-bold text-[#7dd3fc]">+75 Prayer XP</div>
                  <div className="text-[10px] text-[#a6987e]">Full Prayer Refill</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  disabled={alreadyClaimed}
                  onClick={() => onClaimManna(votd.reference, votd.dateIso)}
                  className={`flex flex-1 items-center justify-center gap-2 rounded border px-4 py-2.5 text-xs font-extrabold transition ${
                    alreadyClaimed
                      ? "cursor-default border-[#4a5c3a] bg-[#1c2b1a] text-[#86efac]"
                      : "border-[#e5b83b] bg-gradient-to-b from-[#7a5819] to-[#573d0f] text-[#fef08a] hover:brightness-110"
                  }`}
                >
                  {alreadyClaimed ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Today&apos;s Manna Gathered!
                    </>
                  ) : (
                    <>
                      <Flame className="h-4 w-4" />
                      Gather Daily Manna
                    </>
                  )}
                </button>

                <button
                  disabled={inscribed}
                  onClick={() => {
                    onInscribePrayer({
                      usfm: votd.usfm,
                      reference: votd.reference,
                      text: votd.content,
                      bibleId,
                      versionAbbr,
                      ink: "gold",
                      colorHex: INK_SCHOOLS.gold.hex,
                      syncedWithYouVersion: votd.source === "youversion_live",
                    });
                    setInscribed(true);
                  }}
                  className="flex items-center gap-1.5 rounded border border-[#7d6a49] bg-[#2a2117] px-3 py-2.5 text-xs font-bold text-[#f5d76e] hover:bg-[#3b2f21] disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {inscribed ? "Inscribed!" : "Inscribe as Gold Prayer"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
