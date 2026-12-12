"use client";

import React, { useState } from "react";
import { Compass, ScrollText, Search, Shovel, Sparkles, X } from "lucide-react";
import { CLUE_SCROLLS } from "@/shared/quests";
import type { ActiveClueState } from "@/shared/types";

interface SearchHit {
  usfm: string;
  reference: string;
  text: string;
}

interface ClueDecoderModalProps {
  activeClue: ActiveClueState;
  bibleId: number;
  overrideAppKey: string;
  onClose: () => void;
  onSolveClue: (clueId: string, matchedUsfm: string) => void;
  onDigNow: () => void;
}

export function ClueDecoderModal({
  activeClue,
  bibleId,
  overrideAppKey,
  onClose,
  onSolveClue,
  onDigNow,
}: ClueDecoderModalProps) {
  const clue = CLUE_SCROLLS[activeClue.clueId];
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchHit[]>([]);
  const [source, setSource] = useState<string>("");
  const [searchedOnce, setSearchedOnce] = useState(false);

  if (!clue) return null;

  const runSearch = async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setLoading(true);
    setSearchedOnce(true);
    try {
      const headers: Record<string, string> = {};
      if (overrideAppKey.trim()) headers["x-yvp-override-key"] = overrideAppKey.trim();
      const res = await fetch(
        `/api/youversion/search?q=${encodeURIComponent(clean)}&bibleId=${bibleId}`,
        { headers }
      );
      const data = (await res.json()) as {
        results?: SearchHit[];
        source?: string;
      };
      setResults(data.results || []);
      setSource(data.source || "demo_fallback");
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="osrs-parchment-modal relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-md border-[3px] border-[#8c7042] bg-[#211a12] text-[#f2e8d0] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#5c4829] bg-[#17120c] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <ScrollText className="h-5 w-5 text-[#f5d76e]" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold tracking-wide text-[#f5d76e]">
                  Prophetic Clue Scroll: {clue.title}
                </h2>
                <span className="rounded bg-[#4a391e] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#fde68a]">
                  {clue.tier}
                </span>
              </div>
              <p className="text-[11px] text-[#b8a98a]">
                Powered by YouVersion Platform Bible Search API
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

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Riddle Parchment Box */}
          <div className="rounded border border-[#9e804c] bg-[#efe2c2] p-4 text-[#2b1f12] shadow-inner">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-widest text-[#7a5a26]">
              Ancient Scroll Riddle
            </div>
            <p className="font-serif text-sm leading-relaxed italic">{clue.riddle}</p>
          </div>

          {activeClue.digRevealed ? (
            <div className="rounded border-2 border-[#7dff8a]/60 bg-[#172b1b] p-4">
              <div className="mb-1 flex items-center gap-2 text-sm font-extrabold text-[#7dff8a]">
                <Compass className="h-4 w-4" />
                Scroll Unsealed via {activeClue.solvedVerseUsfm}!
              </div>
              <p className="text-xs text-[#d6f5db]">{clue.digLocationHint}</p>
              <p className="mt-1.5 text-[11px] text-[#9ecfa6]">
                A glowing golden <strong className="text-[#fde047]">X Beacon</strong> is now visible in the 3D world and on your Minimap. Walk to it and click your <strong>Bronze Spade</strong> (or click Dig below)!
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => {
                    onDigNow();
                    onClose();
                  }}
                  className="flex items-center gap-1.5 rounded border border-[#e5b83b] bg-[#6e5218] px-3 py-1.5 text-xs font-bold text-[#fef08a] hover:bg-[#8a6820]"
                >
                  <Shovel className="h-3.5 w-3.5" />
                  Dig at Current Spot
                </button>
                <button
                  onClick={onClose}
                  className="rounded border border-[#5c4c33] bg-[#2a2117] px-3 py-1.5 text-xs font-semibold text-[#e6dec5] hover:bg-[#3b2f21]"
                >
                  Return to Map
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* YouVersion Search Form */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#d4c39d]">
                    Search Scripture to Identify the Verse
                  </label>
                  {source && (
                    <span className="rounded bg-[#2b2217] px-2 py-0.5 text-[10px] font-semibold text-[#93c5fd]">
                      {source === "youversion_live" ? "YouVersion Live Search" : "Curated OT Corpus"}
                    </span>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runSearch(query);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Search keywords (e.g., "${clue.hintKeywords[0]}")...`}
                    className="flex-1 rounded border border-[#6e5a3b] bg-[#14100b] px-3 py-2 text-sm text-[#f5edd8] placeholder:text-[#786b56] focus:border-[#e5b83b] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex items-center gap-1.5 rounded border border-[#c99b3c] bg-[#5c4416] px-4 py-2 text-xs font-bold text-[#fef08a] hover:bg-[#75571d] disabled:opacity-50"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {loading ? "Searching..." : "Search"}
                  </button>
                </form>

                {/* Helpful Hint Chips */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[#96876d]">Scribe hints:</span>
                  {clue.hintKeywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => {
                        setQuery(kw);
                        runSearch(kw);
                      }}
                      className="rounded border border-[#4f402b] bg-[#2a2117] px-2 py-0.5 text-[#e6d5ad] hover:border-[#c99b3c] hover:text-[#fef08a]"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>

              {/* Results */}
              <div className="space-y-2">
                {results.map((hit) => (
                  <div
                    key={hit.usfm}
                    className="flex items-start justify-between gap-3 rounded border border-[#4f402b] bg-[#1a140e] p-3 hover:border-[#9e804c]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-[#f5d76e]">{hit.reference}</span>
                        <span className="rounded bg-[#2b2217] px-1.5 py-0.5 font-mono text-[10px] text-[#a6987e]">
                          {hit.usfm}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#e6dec5]">{hit.text}</p>
                    </div>
                    <button
                      onClick={() => onSolveClue(clue.id, hit.usfm)}
                      className="flex shrink-0 items-center gap-1 rounded border border-[#c99b3c] bg-[#4f3a13] px-2.5 py-1.5 text-[11px] font-bold text-[#fef08a] hover:bg-[#6e521b]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Seal Scroll
                    </button>
                  </div>
                ))}
                {searchedOnce && !loading && results.length === 0 && (
                  <div className="rounded border border-[#4f402b] bg-[#1a140e] p-4 text-center text-xs text-[#b8a98a]">
                    No passages matched &ldquo;{query}&rdquo;. Try one of the Scribe hints above!
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
