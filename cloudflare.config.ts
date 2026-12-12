import { bindings, defineConfig, exports } from "cf/config";

export default defineConfig({
  worker: {
    name: "timberdell",
    compatibilityDate: "2026-12-12",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/server.ts",
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    env: {
      WORLD_REALM: bindings.durableObject({
        worker: "timberdell",
        exportName: "WorldRealm",
      }),
    },
    exports: {
      WorldRealm: exports.durableObject({
        storage: "sqlite",
      }),
    },
  },
});
