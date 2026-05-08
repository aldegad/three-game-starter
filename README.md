# Three Game Starter

Reusable Three.js game pack for fast Kuma dispatch demos.

It owns the repeated code path that kept slowing Hermes runs:

- Kuma Studio boot screen component with shared logo/background, light sweep, click-to-unlock audio, and phase transition.
- Title screen, sound toggle, Start flow, and debug state.
- Three.js island scene, WASD player movement, F interaction, dialogue box, primitive prop survival layer.
- Sprite billboard runtime that consumes `sprite-sheet-alpha.png` atlas manifests when present and marks static fallback as degraded.
- Tripo GLB prop loading from shard manifests, with primitive props only as observable failover.
- Vite template plus `verify:artifacts` / `verify:all` script contract, including Playwright screenshots and video output.

Hermes is a preset, not the core. Other games can reuse the boot component and runtime while replacing character manifests, dialogue, props, and copy.

## Fast Path

```bash
node /Users/soohongkim/Documents/workspace/personal/alex-extensions/three-game-starter/scripts/create-three-game.mjs /path/to/demo
cd /path/to/demo
npm install
npm run dev -- --port 5173
```

In live dispatch, workers should import this pack and provide config/assets. They should not rewrite the boot flow, WASD/F loop, sprite frame loop, sound toggle, or Tripo GLB loader from scratch.
