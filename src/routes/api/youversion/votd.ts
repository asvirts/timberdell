import { createFileRoute } from "@tanstack/react-router";
import { FALLBACK_VOTD_ROTATION, lookupFallbackPassage } from "@/lib/youversion/fallbackCorpus";
import {
  createYouVersionClients,
  getDayOfYear,
  getTodayIsoDate,
  resolveServerAppKey,
} from "@/lib/youversion/serverClient";

export const Route = createFileRoute("/api/youversion/votd")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { searchParams } = new URL(request.url);
        const bibleId = Number(searchParams.get("bibleId") || "3034") || 3034;
        const day = getDayOfYear();
        const dateIso = getTodayIsoDate();
        const appKey = resolveServerAppKey(request);

        if (appKey) {
          try {
            const { bibleClient, imagesClient } = createYouVersionClients(appKey);
            const votd = await bibleClient.getVOTD(day, { language_ranges: ["en"] });
            const passage = await bibleClient.getPassage(
              bibleId,
              votd.passage_id,
              "text",
              false,
              false,
              false
            );

            let imageUrl: string | null = null;
            let imageAttribution: string | null = null;
            if (votd.image_id) {
              try {
                const img = await imagesClient.getImage(votd.image_id);
                imageUrl = img.image_url;
                imageAttribution = img.attribution || null;
              } catch {
                // Artwork is optional
              }
            }

            return Response.json({
              source: "youversion_live",
              day: votd.day,
              dateIso,
              usfm: votd.passage_id,
              reference: passage.reference || votd.passage_id,
              content: passage.content,
              imageUrl,
              imageAttribution,
              bibleId,
            });
          } catch (err) {
            const fallbackUsfm = FALLBACK_VOTD_ROTATION[day % FALLBACK_VOTD_ROTATION.length];
            const fallback = lookupFallbackPassage(fallbackUsfm, bibleId);
            return Response.json({
              source: "demo_fallback",
              liveError: err instanceof Error ? err.message : "Live VOTD unavailable",
              day,
              dateIso,
              usfm: fallback.usfm,
              reference: fallback.reference,
              content: fallback.content,
              imageUrl: null,
              imageAttribution: null,
              bibleId,
            });
          }
        }

        const fallbackUsfm = FALLBACK_VOTD_ROTATION[day % FALLBACK_VOTD_ROTATION.length];
        const fallback = lookupFallbackPassage(fallbackUsfm, bibleId);
        return Response.json({
          source: "demo_fallback",
          day,
          dateIso,
          usfm: fallback.usfm,
          reference: fallback.reference,
          content: fallback.content,
          imageUrl: null,
          imageAttribution: null,
          bibleId,
        });
      },
    },
  },
});
