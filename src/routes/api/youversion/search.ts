import { createFileRoute } from "@tanstack/react-router";
import { searchFallbackCorpus } from "@/lib/youversion/fallbackCorpus";
import { createYouVersionClients, resolveServerAppKey } from "@/lib/youversion/serverClient";

export const Route = createFileRoute("/api/youversion/search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { searchParams } = new URL(request.url);
        const query = (searchParams.get("q") || "").trim();
        const bibleId = Number(searchParams.get("bibleId") || "3034") || 3034;

        if (!query) {
          return Response.json({
            source: "demo_fallback",
            query: "",
            results: [],
          });
        }

        const appKey = resolveServerAppKey(request);

        if (appKey) {
          try {
            const { searchClient, bibleClient } = createYouVersionClients(appKey);
            const searchRes = await searchClient.searchVerses(query, bibleId, { pageSize: 6 });
            const topHits = searchRes.verses.slice(0, 6);

            const hydrated = await Promise.all(
              topHits.map(async (hit) => {
                try {
                  const p = await bibleClient.getPassage(bibleId, hit.id, "text", false, false, false);
                  return {
                    usfm: p.id || hit.id,
                    reference: p.reference || hit.id,
                    text: p.content,
                  };
                } catch {
                  return {
                    usfm: hit.id,
                    reference: hit.id,
                    text: "Tap to inspect passage via YouVersion.",
                  };
                }
              })
            );

            return Response.json({
              source: "youversion_live",
              query,
              didYouMean: searchRes.didYouMean,
              results: hydrated,
            });
          } catch (err) {
            const fallback = searchFallbackCorpus(query, bibleId);
            return Response.json({
              source: "demo_fallback",
              liveError: err instanceof Error ? err.message : "Live search unavailable",
              query,
              results: fallback,
            });
          }
        }

        const fallback = searchFallbackCorpus(query, bibleId);
        return Response.json({
          source: "demo_fallback",
          query,
          results: fallback,
        });
      },
    },
  },
});
