import { createFileRoute } from "@tanstack/react-router";
import { lookupFallbackPassage } from "@/lib/youversion/fallbackCorpus";
import { createYouVersionClients, resolveServerAppKey } from "@/lib/youversion/serverClient";

export const Route = createFileRoute("/api/youversion/passage")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { searchParams } = new URL(request.url);
        const usfm = (searchParams.get("usfm") || "PSA.23.1-4").trim().toUpperCase();
        const bibleId = Number(searchParams.get("bibleId") || "3034") || 3034;
        const appKey = resolveServerAppKey(request);

        if (appKey) {
          try {
            const { bibleClient } = createYouVersionClients(appKey);
            const passage = await bibleClient.getPassage(bibleId, usfm, "text", false, false, false);
            let versionAbbr = "YVP";
            let copyright = "Scripture via YouVersion Platform";
            try {
              const ver = await bibleClient.getVersion(bibleId);
              versionAbbr = ver.localized_abbreviation || ver.abbreviation;
              copyright = ver.copyright || copyright;
            } catch {
              // Optional attribution metadata fallback
            }
            return Response.json({
              source: "youversion_live",
              bibleId,
              usfm: passage.id || usfm,
              reference: passage.reference || usfm,
              content: passage.content,
              versionAbbr,
              copyright,
              verses: [
                {
                  usfm: passage.id || usfm,
                  verse: 1,
                  reference: passage.reference || usfm,
                  text: passage.content,
                },
              ],
            });
          } catch (err) {
            const fallback = lookupFallbackPassage(usfm, bibleId);
            return Response.json({
              source: "demo_fallback",
              liveError: err instanceof Error ? err.message : "Failed to load live passage",
              bibleId,
              ...fallback,
            });
          }
        }

        const fallback = lookupFallbackPassage(usfm, bibleId);
        return Response.json({
          source: "demo_fallback",
          bibleId,
          ...fallback,
        });
      },
    },
  },
});
