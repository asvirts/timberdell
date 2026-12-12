import handler from "@tanstack/react-start/server-entry";

export { WorldRealm } from "./durable-objects/WorldRealm";

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/ws") {
      const rawWorld = url.searchParams.get("world") || "shiloh-1";
      const worldId = rawWorld.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "shiloh-1";
      const stub = env.WORLD_REALM.getByName(worldId);
      return stub.fetch(request);
    }

    return handler.fetch(request);
  },
} satisfies ExportedHandler<Env>;
