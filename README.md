# aldegad/three-game-starter

Reusable Three.js game pack for fast Kuma dispatch demos.

It owns the repeated code path that kept slowing Hermes runs:

- Kuma Studio boot screen component with shared logo/background, light sweep, click-to-unlock audio, and phase transition.
- Title screen, sound toggle, Start flow, and debug state.
- Three.js island scene, `InputManager`-owned movement/actions, Space jump with landing effect, F interaction, dialogue box, primitive prop survival layer.
- Sprite billboard runtime that consumes `sprite-sheet-alpha.png` atlas manifests when present and marks static fallback as degraded.
- Sprite left/right facing support: the runtime mirrors run/idle/talk billboards from `facingX` so workers do not need separate left-facing sheets for a timed demo.
- Tripo GLB prop loading from shard manifests, with primitive props only as observable failover and starter-owned stylized material dressing for untextured `live-prop` GLBs.
- `SoundManager`-owned audio path: one active voice at a time, generated title/game BGM, generated footstep loop while moving, generated jump pop on Space, and generated campfire loop near the central campfire.
- `SpriteManager` debug ownership for visible/static/animated actor state.
- Prop link interactions, including the Kumafire campfire Threads CTA with a centered QR overlay from a bundled static SVG asset.
- Vite template plus `verify:artifacts` / `verify:all` script contract, including Playwright screenshots and video output.

Hermes is a preset, not the core. Other games can reuse the boot component and runtime while replacing character manifests, dialogue, props, and copy.

## Fast Path

```bash
node /Users/soohongkim/Documents/workspace/personal/alex-extensions/three-game-starter/scripts/create-three-game.mjs /path/to/demo
cd /path/to/demo
npm install
npm run dev -- --port 5173
```

In live dispatch, workers should import this pack and provide config/assets. They should not rewrite the boot flow, input action loop, sprite frame loop, sound toggle/SoundManager, generated SFX hooks, Water2 sea preset, prop link/QR overlay, or Tripo GLB loader from scratch.

## Managers

- `InputManager` canonicalizes browser keyboard events into actions such as `moveUp`, `moveDown`, `moveLeft`, `moveRight`, `jump`, `interact`, and `cancel`. Physical `KeyboardEvent.code` bindings are primary so WASD keeps working across case and IME/Hangul states; `KeyboardEvent.key` exists only as a non-composing fallback.
- `SoundManager` owns all runtime audio elements, mute propagation, one-active-voice behavior, and observable audio failovers in debug state.
- `SpriteManager` owns actor sprite debug projection so game code does not duplicate visible/static/animated truth.
