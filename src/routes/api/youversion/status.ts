import { createFileRoute } from "@tanstack/react-router";
import {
  resolveAuthRedirectUrl,
  resolvePublicAppKey,
  resolveServerAppKey,
} from "@/lib/youversion/serverClient";

export const Route = createFileRoute("/api/youversion/status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const serverKey = resolveServerAppKey(request);
        const publicKey = resolvePublicAppKey();
        const redirectUrl = resolveAuthRedirectUrl(request);

        return Response.json({
          mode: serverKey ? "youversion_live" : "demo_fallback",
          hasServerKey: Boolean(serverKey),
          hasClientSdkKey: Boolean(publicKey),
          publicAppKey: publicKey,
          authRedirectUrl: redirectUrl,
          features: {
            passages: true,
            search: true,
            votd: true,
            highlightsSync: Boolean(publicKey),
          },
        });
      },
    },
  },
});
