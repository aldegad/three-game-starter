import { defineConfig } from "vite";

export default defineConfig({
  optimizeDeps: {
    exclude: ["@aldegad/three-game-starter"]
  },
  resolve: {
    preserveSymlinks: true,
    dedupe: ["three"]
  }
});
