export const DEFAULT_SPRITE_STATES = {
  idle: { row: 0, frames: 4, fps: 6 },
  run: { row: 1, frames: 6, fps: 10 },
  jump: { row: 2, frames: 4, fps: 8 },
  talk: { row: 3, frames: 4, fps: 7 }
};

export function normalizeSpriteManifest(manifest = {}, fallback = {}) {
  const animation = manifest.animation || {};
  const frameWidth = Number(
    animation.cellWidth ||
      animation.cell_width ||
      animation.frameWidth ||
      animation.frame_width ||
      manifest.cellWidth ||
      manifest.frameWidth ||
      fallback.frameWidth ||
      256
  );
  const frameHeight = Number(
    animation.cellHeight ||
      animation.cell_height ||
      animation.frameHeight ||
      animation.frame_height ||
      manifest.cellHeight ||
      manifest.frameHeight ||
      fallback.frameHeight ||
      256
  );
  const states = normalizeStates(animation.rows || animation.states || manifest.rows || manifest.states || {});
  const sheet =
    manifest.spriteSheetAlpha ||
    manifest.sprite_sheet_alpha ||
    manifest.spriteSheet ||
    manifest.sprite_sheet ||
    manifest.game_input ||
    fallback.sheet ||
    "";

  const frameLayout = manifest.frame_layout || manifest.frameLayout || null;
  return {
    id: manifest.characterId || manifest.character_id || fallback.id || "sprite",
    sheet,
    base: manifest.base_source || manifest.baseSource || fallback.base || "",
    sourceOrigin: manifest.source_image_origin || manifest.sourceImageOrigin || "",
    frameWidth,
    frameHeight,
    columns: Number(animation.columns || manifest.columns || fallback.columns || 6),
    states,
    frameLayout,
    degradedStaticFallback: Boolean(manifest.degraded_static_fallback || fallback.degradedStaticFallback),
    hasAtlas: Boolean(sheet && /sprite-sheet-alpha|sprite-sheet|atlas/i.test(sheet) && !manifest.degraded_static_fallback)
  };
}

function normalizeStates(rows) {
  const states = { ...DEFAULT_SPRITE_STATES };
  for (const [name, row] of Object.entries(rows || {})) {
    states[name] = {
      ...states[name],
      ...row,
      row: Number(row.row ?? states[name]?.row ?? 0),
      frames: Number(row.frames ?? states[name]?.frames ?? 1),
      fps: Number(row.fps ?? states[name]?.fps ?? 6),
      loop: row.loop ?? states[name]?.loop ?? true
    };
  }
  return states;
}

export function getSpriteFrame(sprite, stateName, elapsedMs) {
  const state = sprite.states[stateName] || sprite.states.idle || DEFAULT_SPRITE_STATES.idle;
  const fps = Math.max(1, Number(state.fps || 6));
  const layoutRow = sprite.frameLayout?.rows?.[stateName];
  if (Array.isArray(layoutRow) && layoutRow.length) {
    const frameIndex = Math.floor((elapsedMs / 1000) * fps) % layoutRow.length;
    const f = layoutRow[frameIndex];
    return { x: f.x, y: f.y, width: f.w, height: f.h, frameIndex, stateName };
  }
  const frames = Math.max(1, Number(state.frames || 1));
  const frameIndex = Math.floor((elapsedMs / 1000) * fps) % frames;
  return {
    x: frameIndex * sprite.frameWidth,
    y: Number(state.row || 0) * sprite.frameHeight,
    width: sprite.frameWidth,
    height: sprite.frameHeight,
    frameIndex,
    stateName
  };
}

export function resolveSpriteSheetUrl(sprite, manifestUrl = "") {
  if (!sprite.sheet) return "";
  if (/^(https?:|data:|blob:|\/)/.test(sprite.sheet)) return sprite.sheet;
  if (!manifestUrl) return sprite.sheet;
  if (manifestUrl.startsWith("/")) return `${manifestUrl.replace(/[^/]+$/, "")}${sprite.sheet}`;
  try {
    return new URL(sprite.sheet, manifestUrl).toString();
  } catch {
    return `${String(manifestUrl).replace(/[^/]+$/, "")}${sprite.sheet}`;
  }
}

export function isAtlasSprite(sprite) {
  return Boolean(sprite?.hasAtlas);
}
