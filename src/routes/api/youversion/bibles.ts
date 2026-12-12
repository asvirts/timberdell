import { createFileRoute } from "@tanstack/react-router";
import { FALLBACK_VERSIONS } from "@/lib/youversion/fallbackCorpus";
import { createYouVersionClients, resolveServerAppKey } from "@/lib/youversion/serverClient";

export const Route = createFileRoute("/api/youversion/bibles")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { searchParams } = new URL(request.url);
        const lang = searchParams.get("lang") || "en";
        const appKey = resolveServerAppKey(request);

        if (appKey) {
          try {
            const { bibleClient } = createYouVersionClients(appKey);
            const collection = await bibleClient.getVersions(lang, undefined, { page_size: 25 });
            const versions = collection.data.map((v) => ({
              id: v.id,
              abbreviation: v.localized_abbreviation || v.abbreviation,
              title: v.localized_title || v.title,
              languageTag: v.language_tag,
              copyright: v.copyright || "",
            }));
            if (versions.length > 0) {
              return Response.json({
                source: "youversion_live",
                versions,
              });
            }
          } catch (err) {
            return Response.json({
              source: "demo_fallback",
              liveError: err instanceof Error ? err.message : "Failed to reach YouVersion Bibles API",
              versions: FALLBACK_VERSIONS,
            });
          }
        }

        return Response.json({
          source: "demo_fallback",
          versions: FALLBACK_VERSIONS,
        });
      },
    },
  },
});
