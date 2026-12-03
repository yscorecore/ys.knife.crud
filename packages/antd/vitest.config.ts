import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: { alias: {
    "@ys-knife-crud/core": fileURLToPath(new URL("../core/src/index.ts", import.meta.url)),
    "@ys-knife-crud/react": fileURLToPath(new URL("../react/src/index.ts", import.meta.url)),
  } },
  test: { environment: "happy-dom", include: ["src/**/__tests__/**/*.test.tsx"] },
});
