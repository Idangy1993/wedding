import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    globalSetup: [path.join(root, "tests/global-setup.ts")],
    setupFiles: [path.join(root, "tests/setup.ts")],
    fileParallelism: false,
    sequence: {
      concurrent: false,
    },
    testTimeout: 30000,
  },
});
