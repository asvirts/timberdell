"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, Feather, KeyRound, Sparkles, X } from "lucide-react";
import {
  BibleReader,
  YouVersionAuthButton,
  YouVersionProvider,
  type BibleReaderVerseActionItem,
  type BibleReaderVerseSelection,
} from "@youversion/platform-react-ui";
import {
  FALLBACK_VERSIONS,
  SANCTUARY_CHAPTERS,
} from "@/lib/youversion/fallbackCorpus";
import {
  INK_SCHOOLS,
  type HighlightInk,
  type PrayerScroll,
} from "@/shared/types";

interface SanctuaryScrollModalProps {
  bibleId: number;
  versionAbbr: string;
  prayers: PrayerScroll[];
  liveAppKey: string | null;
  authRedirectUrl: string;
  overrideAppKey: string;
  onSetOverrideKey: (key: string) => void;
  onChangeBibleVersion: (bibleId: number, abbr: string) => void;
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
}

interface DemoChapterVerse {
  usfm: string;
  verse: number;
  reference: string;
  text: string;
}

function LiveYouVersionReaderInner({
  bibleId,
  versionAbbr,
  onInscribePrayer,
}: {
  bibleId: number;
  versionAbbr: string;
  onInscribePrayer: SanctuaryScrollModalProps["onInscribePrayer"];
}) {
  const [selectedBook, setSelectedBook] = useState("PSA");
  const [selectedChapter, setSelectedChapter] = useState("23");
  const [lastSelection, setLastSelection] = useState<BibleReaderVerseSelection | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const inscribeFromSelection = (selection: BibleReaderVerseSelection, ink: HighlightInk) => {
    const usfm = selection.passageIds[0] || `${selection.book}.${selection.chapter}.${selection.verses[0] || 1}`;
    const reference = selection.reference || usfm;
    const text = selection.shareData?.verseText || `${reference} (Highlighted via YouVersion)`;
    onInscribePrayer({
      usfm,
      reference,
      text,
      bibleId: selection.versionId || bibleId,
      versionAbbr,
      ink,
      colorHex: INK_SCHOOLS[ink].hex,
      syncedWithYouVersion: true,
    });
    setStatusBanner(`Inscribed ${reference} as ${INK_SCHOOLS[ink].name}!`);
  };

  const verseActionItems = useMemo<BibleReaderVerseActionItem[]>(
    () => [
      "highlights",
      {
        id: "inscribe-gold",
        label: "Gold: Provision",
        icon: <span className="inline-block h-3 w-3 rounded-full bg-[#e5b83b]" />,
        onSelect: (sel) => inscribeFromSelection(sel, "gold"),
      },
      {
        id: "inscribe-crimson",
        label: "Crimson: Valor",
        icon: <span className="inline-block h-3 w-3 rounded-full bg-[#d94e3f]" />,
        onSelect: (sel) => inscribeFromSelection(sel, "crimson"),
      },
      {
        id: "inscribe-sapphire",
        label: "Sapphire: Wisdom",
        icon: <span className="inline-block h-3 w-3 rounded-full bg-[#4a8fe7]" />,
        onSelect: (sel) => inscribeFromSelection(sel, "sapphire"),
      },
      {
        id: "inscribe-olive",
        label: "Olive: Restore",
        icon: <span className="inline-block h-3 w-3 rounded-full bg-[#5ca857]" />,
        onSelect: (sel) => inscribeFromSelection(sel, "olive"),
      },
      "copy",
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bibleId, versionAbbr]
  );

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#5c4829] bg-[#18120c] px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-[#e6dec5]">
          <Sparkles className="h-4 w-4 text-[#f5d76e]" />
          <span>
            Tap any verse in YouVersion&apos;s official <strong>BibleReader</strong> to highlight &amp; inscribe a Living Prayer!
          </span>
        </div>
        <div className="shrink-0">
          <YouVersionAuthButton />
        </div>
      </div>

      {statusBanner && (
        <div className="rounded border border-[#7dff8a]/50 bg-[#172b1b] px-3 py-1.5 text-xs font-bold text-[#86efac]">
          {statusBanner}
        </div>
      )}

      {lastSelection && lastSelection.verses.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#c99b3c] bg-[#2a2114] px-3 py-2 text-xs">
          <span className="font-bold text-[#fef08a]">Selected: {lastSelection.reference}</span>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(INK_SCHOOLS) as HighlightInk[]).map((ink) => (
              <button
                key={ink}
                onClick={() => inscribeFromSelection(lastSelection, ink)}
                className="flex items-center gap-1 rounded border border-[#6e5a3b] bg-[#1a140e] px-2 py-1 text-[11px] font-bold text-[#f5edd8] hover:border-white"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: INK_SCHOOLS[ink].uiColor }}
                />
                {INK_SCHOOLS[ink].name.replace("Blessing of ", "")}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="min-h-[380px] flex-1 overflow-hidden rounded border border-[#8c7042] bg-[#faf6eb] text-[#1c1610]">
        <BibleReader.Root
          defaultVersionId={bibleId}
          book={selectedBook}
          chapter={selectedChapter}
          onBookChange={setSelectedBook}
          onChapterChange={setSelectedChapter}
          background="light"
          showVerseNumbers
          onVerseSelect={setLastSelection}
          verseActionItems={verseActionItems}
        >
          <div className="flex h-[420px] flex-col">
            <BibleReader.Toolbar />
            <div className="flex-1 overflow-y-auto px-4 py-3">
              <BibleReader.Content />
            </div>
          </div>
        </BibleReader.Root>
      </div>
    </div>
  );
}

export function SanctuaryScrollModal({
  bibleId,
  versionAbbr,
  prayers,
  liveAppKey,
  authRedirectUrl,
  overrideAppKey,
  onSetOverrideKey,
  onChangeBibleVersion,
  onInscribePrayer,
  onClose,
}: SanctuaryScrollModalProps) {
  const activeKey = overrideAppKey.trim() || liveAppKey;
  const [selectedChapterIdx, setSelectedChapterIdx] = useState(0);
  const [verses, setVerses] = useState<DemoChapterVerse[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedVerse, setSelectedVerse] = useState<DemoChapterVerse | null>(null);
  const [selectedInk, setSelectedInk] = useState<HighlightInk>("crimson");
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [keyDraft, setKeyDraft] = useState(overrideAppKey);
  const [justInscribed, setJustInscribed] = useState<string | null>(null);

  const chapterMeta = SANCTUARY_CHAPTERS[selectedChapterIdx];

  // Fetch Demo/Proxy chapter verses when not using Live SDK Reader
  useEffect(() => {
    if (activeKey) return;
    let mounted = true;
    const usfm = `${chapterMeta.book}.${chapterMeta.chapter}`;
    setLoading(true);
    setSelectedVerse(null);
    fetch(`/api/youversion/passage?usfm=${encodeURIComponent(usfm)}&bibleId=${bibleId}`)
      .then(
        (r) =>
          r.json() as Promise<{
            verses?: Array<{ usfm: string; verse: number; reference: string; text: string }>;
          }>
      )
      .then((json) => {
        if (!mounted) return;
        setVerses(json.verses || []);
      })
      .catch(() => {
        if (mounted) setVerses([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeKey, chapterMeta.book, chapterMeta.chapter, bibleId]);

  const highlightByUsfm = useMemo(() => {
    const map = new Map<string, HighlightInk>();
    for (const p of prayers) {
      map.set(p.usfm.toUpperCase(), p.ink);
    }
    return map;
  }, [prayers]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-md border-[3px] border-[#9e804c] bg-[#1e1710] text-[#f5edd8] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#5c4829] bg-[#140f0a] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#f5d76e]" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold tracking-wide text-[#f5d76e]">
                  Shiloh Sanctuary — Living Scroll Reader
                </h2>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    activeKey
                      ? "bg-[#1a3822] text-[#7dff8a]"
                      : "bg-[#3b2f1c] text-[#fde68a]"
                  }`}
                >
                  {activeKey ? "YouVersion SDK Live" : "Curated OT Demo Mode"}
                </span>
              </div>
              <p className="text-[11px] text-[#b8a98a]">
                Highlight any verse to inscribe a Living Prayer Scroll — Ink color determines its OSRS blessing!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowKeyConfig((v) => !v)}
              className="flex items-center gap-1 rounded border border-[#6e5a3b] bg-[#2a2117] px-2.5 py-1.5 text-[11px] font-bold text-[#e6d5ad] hover:bg-[#3b2f21]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#f5d76e]" />
              {activeKey ? "API Key Active" : "Connect YouVersion Key"}
            </button>
            <button
              onClick={onClose}
              className="rounded border border-[#5c4829] p-1.5 text-[#cbbba0] hover:bg-[#36291a]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Optional Runtime YouVersion Key Drawer */}
        {showKeyConfig && (
          <div className="border-b border-[#5c4829] bg-[#261d14] px-4 py-3 text-xs">
            <div className="mb-1.5 font-bold text-[#f5d76e]">
              Switch to Live YouVersion Platform SDK (1,500+ Translations &amp; Synced Highlights)
            </div>
            <p className="mb-2 text-[11px] text-[#cbbba0]">
              Paste an App Key from <span className="underline">platform.youversion.com</span> to mount the live{" "}
              <code className="rounded bg-black/40 px-1">@youversion/platform-react-ui</code>{" "}
              <code>BibleReader</code> &amp; Sign in with YouVersion immediately, or set{" "}
              <code className="rounded bg-black/40 px-1">YVP_APP_KEY</code> /{" "}
              <code className="rounded bg-black/40 px-1">VITE_YVP_APP_KEY</code> in{" "}
              <code className="rounded bg-black/40 px-1">.dev.vars</code> (or Cloudflare Workers Secrets).
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="Paste YVP App Key (or clear for Demo Mode)..."
                className="flex-1 rounded border border-[#6e5a3b] bg-[#14100b] px-3 py-1.5 text-xs text-[#f5edd8]"
              />
              <button
                onClick={() => {
                  onSetOverrideKey(keyDraft.trim());
                  setShowKeyConfig(false);
                }}
                className="rounded border border-[#c99b3c] bg-[#5c4416] px-3 py-1.5 text-xs font-bold text-[#fef08a] hover:bg-[#75571d]"
              >
                Apply Key
              </button>
            </div>
          </div>
        )}

        {/* Sacred Ink Legend Bar */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-[#4a3b26] bg-[#17120c] px-4 py-2 sm:grid-cols-4">
          {(Object.keys(INK_SCHOOLS) as HighlightInk[]).map((ink) => {
            const s = INK_SCHOOLS[ink];
            return (
              <div
                key={ink}
                className="flex items-center gap-2 rounded border border-[#3d3121] bg-[#211a12] px-2 py-1 text-[10px]"
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-full border border-black/50"
                  style={{ backgroundColor: s.uiColor }}
                />
                <div className="min-w-0">
                  <div className="truncate font-bold text-[#f5edd8]">{s.name.replace("Blessing of ", "")}</div>
                  <div className="truncate text-[9px] text-[#a6987e]">{s.effectShort}</div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Body: Live Official YouVersion BibleReader OR Curated OT Parchment Reader */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeKey ? (
            <YouVersionProvider
              appKey={activeKey}
              includeAuth={true}
              authRedirectUrl={authRedirectUrl}
              theme="light"
              appName="Timberdell"
              signInPromptMessage="Sign in with YouVersion to sync your Scripture highlights into Living Prayer Scrolls!"
            >
              <LiveYouVersionReaderInner
                bibleId={bibleId}
                versionAbbr={versionAbbr}
                onInscribePrayer={onInscribePrayer}
              />
            </YouVersionProvider>
          ) : (
            <div className="grid gap-4 md:grid-cols-[210px_1fr]">
              {/* Left Chapter Shelf */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#b8a98a]">
                    Old Testament Scrolls
                  </span>
                  <select
                    value={bibleId}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      const found = FALLBACK_VERSIONS.find((v) => v.id === nextId);
                      if (found) onChangeBibleVersion(found.id, found.abbreviation);
                    }}
                    className="rounded border border-[#6e5a3b] bg-[#14100b] px-1.5 py-0.5 text-[10px] font-bold text-[#f5d76e]"
                  >
                    {FALLBACK_VERSIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.abbreviation}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="max-h-[380px] space-y-1 overflow-y-auto pr-1">
                  {SANCTUARY_CHAPTERS.map((ch, idx) => (
                    <button
                      key={`${ch.book}.${ch.chapter}`}
                      onClick={() => setSelectedChapterIdx(idx)}
                      className={`w-full rounded border px-2.5 py-2 text-left transition ${
                        idx === selectedChapterIdx
                          ? "border-[#e5b83b] bg-[#362916] text-[#fef08a]"
                          : "border-[#3d3121] bg-[#18120c] text-[#d4c39d] hover:border-[#6e5a3b]"
                      }`}
                    >
                      <div className="text-xs font-extrabold">{ch.title}</div>
                      <div className="truncate text-[10px] text-[#a6987e]">{ch.subtitle}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Right Illuminated Parchment Reader */}
              <div className="flex flex-col gap-3">
                <div className="min-h-[290px] flex-1 rounded border-2 border-[#a88a56] bg-[#f4e8cd] p-4 text-[#291d11] shadow-inner">
                  <div className="mb-3 flex items-center justify-between border-b border-[#cbb487] pb-2">
                    <div>
                      <h3 className="font-serif text-lg font-bold text-[#2b1d0e]">
                        {chapterMeta.title} — {chapterMeta.subtitle}
                      </h3>
                      <p className="text-[11px] text-[#6e5430]">
                        Click any verse below to highlight and inscribe it as an active Living Prayer!
                      </p>
                    </div>
                    <span className="rounded bg-[#dfd0ad] px-2 py-0.5 text-[10px] font-bold text-[#5c431f]">
                      {versionAbbr}
                    </span>
                  </div>

                  {loading ? (
                    <div className="py-8 text-center text-xs text-[#6e5430]">Unrolling scroll...</div>
                  ) : (
                    <div className="space-y-1.5 font-serif text-sm leading-relaxed">
                      {verses.map((v) => {
                        const isSelected = selectedVerse?.usfm === v.usfm;
                        const existingInk = highlightByUsfm.get(v.usfm.toUpperCase());
                        const bgStyle = existingInk
                          ? `${INK_SCHOOLS[existingInk].uiColor}38`
                          : isSelected
                            ? "#fde68a88"
                            : "transparent";

                        return (
                          <button
                            key={v.usfm}
                            onClick={() => {
                              setSelectedVerse(v);
                              setJustInscribed(null);
                            }}
                            style={{ backgroundColor: bgStyle }}
                            className={`block w-full rounded px-2 py-1.5 text-left transition hover:bg-[#e5d2a7]/70 ${
                              isSelected ? "ring-2 ring-[#8c6419]" : ""
                            }`}
                          >
                            <span className="mr-1.5 align-super font-sans text-[10px] font-extrabold text-[#8c5d19]">
                              {v.verse}
                            </span>
                            <span>{v.text}</span>
                            {existingInk && (
                              <span
                                className="ml-2 inline-block rounded px-1.5 py-0.5 font-sans text-[9px] font-extrabold text-white"
                                style={{ backgroundColor: INK_SCHOOLS[existingInk].uiColor }}
                              >
                                {existingInk.toUpperCase()}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Highlight & Inscribe Action Tray */}
                <div className="rounded border border-[#6e5a3b] bg-[#17120c] p-3">
                  {selectedVerse ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-[#f5d76e]">
                          Selected: {selectedVerse.reference}
                        </span>
                        <span className="text-[11px] text-[#b8a98a]">
                          Choose sacred highlight ink color:
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {(Object.keys(INK_SCHOOLS) as HighlightInk[]).map((ink) => {
                          const s = INK_SCHOOLS[ink];
                          return (
                            <button
                              key={ink}
                              onClick={() => setSelectedInk(ink)}
                              className={`flex flex-col items-start rounded border p-2 text-left transition ${
                                selectedInk === ink
                                  ? "border-white bg-[#2e2418]"
                                  : "border-[#4a3b26] bg-[#211a12] hover:border-[#8c754d]"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-white">
                                <span
                                  className="h-3 w-3 rounded-full"
                                  style={{ backgroundColor: s.uiColor }}
                                />
                                {ink.toUpperCase()}
                              </div>
                              <div className="mt-0.5 text-[9px] text-[#cbbba0]">
                                {s.name.replace("Blessing of ", "")}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-[#a6987e]">
                          {INK_SCHOOLS[selectedInk].effectDetail}
                        </span>
                        <button
                          onClick={() => {
                            onInscribePrayer({
                              usfm: selectedVerse.usfm,
                              reference: selectedVerse.reference,
                              text: selectedVerse.text,
                              bibleId,
                              versionAbbr,
                              ink: selectedInk,
                              colorHex: INK_SCHOOLS[selectedInk].hex,
                              syncedWithYouVersion: false,
                            });
                            setJustInscribed(
                              `${selectedVerse.reference} inscribed as ${INK_SCHOOLS[selectedInk].name}! (+45 Prayer XP)`
                            );
                          }}
                          className="flex shrink-0 items-center gap-1.5 rounded border border-[#e5b83b] bg-[#6e5016] px-4 py-2 text-xs font-extrabold text-[#fef08a] hover:bg-[#8a651d]"
                        >
                          <Feather className="h-3.5 w-3.5" />
                          Highlight &amp; Inscribe Prayer
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-xs text-[#b8a98a]">
                      <span>Click any verse on the parchment above to highlight it into a Living Prayer Scroll.</span>
                      {justInscribed && <span className="font-bold text-[#86efac]">{justInscribed}</span>}
                    </div>
                  )}
                  {justInscribed && selectedVerse && (
                    <div className="mt-2 rounded border border-[#7dff8a]/40 bg-[#172b1b] px-2.5 py-1 text-[11px] font-bold text-[#86efac]">
                      {justInscribed}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
