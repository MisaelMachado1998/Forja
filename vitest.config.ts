import { appUrl } from "./tests/urls.ts";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname,
      // "server-only" só existe para o bundler do Next.
      "server-only": new URL("./tests/server-only.ts", import.meta.url).pathname,
    },
  },
  test: { globalSetup: "./tests/global-setup.ts", fileParallelism: false, env: { DATABASE_URL: appUrl } },
});
