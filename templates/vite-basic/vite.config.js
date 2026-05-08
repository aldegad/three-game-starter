import { defineConfig } from "vite";

export default defineConfig({
  optimizeDeps: {
    exclude: ["@alex-kuma/three-game-starter"]
  },
  resolve: {
    preserveSymlinks: true,
    dedupe: ["three"]
  }
});
