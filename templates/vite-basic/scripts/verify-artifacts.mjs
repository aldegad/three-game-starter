#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const gate = process.argv.includes("--gate") ? process.argv[process.argv.indexOf("--gate") + 1] : "all";
const root = process.cwd();
const characterIds = [
  "sukuma",
  "howl",
  "tookdaki",
  "darami",
  "saemi",
  "koon",
  "bamdori",
  "kongkongi",
  "buri",
  "lumi",
  "moongchi",
  "shuksshuki"
];
const requiredProps = ["tree", "house", "boat", "dock", "flower", "campfire"];
const requiredAnimatedSprites = ["sukuma"];
const expectedSourceBasenames = {
  sukuma: "sukuma.png",
  howl: "howl.jpg",
  tookdaki: "ttukddak.jpg",
  darami: "darami.jpg",
  saemi: "saemi.jpg",
  koon: "koon.jpg",
  bamdori: "bamdori.jpg",
  kongkongi: "kongkong.jpg",
  buri: "buri.jpg",
  lumi: "lumi.jpg",
  moongchi: "mungchi.jpg",
  shuksshuki: "shuksshuki.jpg"
};
const failures = [];

const runtimeRequired = ["index.html", "package.json", "src/main.js"];
for (const file of runtimeRequired) {
  if (!exists(file)) failures.push(`runtime-missing:${file}`);
}

const media = readJson("assets/generated/media/manifest.json");
if (!media) {
  failures.push("media-manifest-missing");
} else {
  const titleStill = resolveManifestPath(media.titleStill, "assets/generated/media/manifest.json");
  requireExisting(titleStill || "assets/starter/kumafire-title-still.png", "media:titleStill");
  const titleVideo = resolveManifestPath(media.titleVideo, "assets/generated/media/manifest.json");
  if (titleVideo) {
    requireExisting(titleVideo, "media:titleVideo");
  } else if (!media.seedanceTaskId && !media.seedanceStatus) {
    failures.push("media:titleVideo-or-seedance-task-missing");
  }
  requireExisting(resolveManifestPath(media.titleBgm, "assets/generated/media/manifest.json"), "media:titleBgm");
  requireExisting(resolveManifestPath(media.gameBgm, "assets/generated/media/manifest.json"), "media:gameBgm");
  requireExisting(resolveManifestPath(media.themeSong, "assets/generated/media/manifest.json"), "media:themeSong");
  requireExisting(resolveManifestPath(media.introCatch, "assets/generated/media/manifest.json"), "media:introCatch");
  requireExisting(resolveManifestPath(media.footstep, "assets/generated/media/manifest.json"), "media:footstep");
  requireExisting(resolveManifestPath(media.jump, "assets/generated/media/manifest.json"), "media:jump");
  requireExisting(resolveManifestPath(media.campfire, "assets/generated/media/manifest.json"), "media:campfire");
  if (media.voiceoverLanguage !== "ja") failures.push("media:voiceoverLanguage-not-ja");
}

const voices = readJson("assets/generated/voices/manifest.json") || readJson("assets/generated/audio/manifest.json");
if (media?.voiceoverJa) {
  requireExisting(media.voiceoverJa, "media:voiceoverJa");
} else if (voices?.title?.file || voices?.title?.path) {
  requireExisting(voices.title.file || voices.title.path, "voices:title");
} else {
  failures.push("voiceover-ja-missing");
}
const interactionVoices = collectInteractionVoices(voices);
if (interactionVoices.length < 12) {
  failures.push(`voices:interaction-count-${interactionVoices.length}/12`);
}
for (const voice of interactionVoices) {
  requireExisting(voice.file || voice.path, `voices:${voice.id || voice.characterId || "unknown"}`);
}

let animatedSpriteCount = 0;
let staticSpriteCount = 0;
const animatedSpriteIds = [];
for (const id of characterIds) {
  const manifestPath = `assets/generated/sprites/${id}/manifest.json`;
  const manifest = readJson(manifestPath);
  if (!manifest) {
    failures.push(`sprite:${id}:manifest-missing`);
    continue;
  }
  const gameInput =
    manifest.game_input ||
    manifest.gameInput ||
    manifest.spriteSheetAlpha ||
    manifest.sprite_sheet_alpha ||
    manifest.spriteSheet ||
    manifest.sprite_sheet ||
    manifest.base_source ||
    manifest.baseSource;
  if (!gameInput || !exists(path.posix.join(path.posix.dirname(manifestPath), gameInput))) {
    failures.push(`sprite:${id}:game-input-missing`);
  }
  const expectedSource = expectedSourceBasenames[id];
  const sourceOrigin = manifest.source_image_origin || manifest.sourceImageOrigin || "";
  if (!sourceOrigin || !sourceOrigin.endsWith(expectedSource)) {
    failures.push(`sprite:${id}:source-origin-mismatch:${sourceOrigin || "<missing>"}:expected-${expectedSource}`);
  }
  const sheet = manifest.sprite_sheet_alpha || manifest.spriteSheetAlpha;
  const sheetPath = sheet ? path.posix.join(path.posix.dirname(manifestPath), sheet) : null;
  const reportPath = resolveSpriteReportPath(manifest, manifestPath, sheet);
  const report = reportPath ? readJson(reportPath) : null;
  const isAnimated = Boolean(sheet && !manifest.degraded_static_fallback && manifest.animation);
  const reportStrictOk = isStrictSpriteReport(report);
  if (isAnimated && exists(sheetPath) && reportStrictOk) {
    animatedSpriteCount += 1;
    animatedSpriteIds.push(id);
  } else {
    if (isAnimated && !exists(sheetPath)) failures.push(`sprite:${id}:sheet-missing`);
    if (isAnimated && !reportPath) failures.push(`sprite:${id}:validator-report-missing`);
    if (isAnimated && reportPath && !report) failures.push(`sprite:${id}:validator-report-unreadable`);
    if (isAnimated && report && report.ok !== true) failures.push(`sprite:${id}:validator-report-failed`);
    if (isAnimated && report?.ok === true && !reportStrictOk) failures.push(`sprite:${id}:validator-report-not-strict`);
    staticSpriteCount += 1;
  }
}
if (animatedSpriteCount < 4) failures.push(`sprites:animated-count-${animatedSpriteCount}/4`);
for (const id of requiredAnimatedSprites) {
  if (!animatedSpriteIds.includes(id)) failures.push(`sprite:${id}:required-player-atlas-missing`);
}

const propAssets = collectPropAssets();
const observableProps = new Set();
const generatedProps = new Set();
for (const asset of propAssets) {
  if (!asset.assetName) continue;
  observableProps.add(asset.assetName);
  if (asset.model && exists(asset.model)) generatedProps.add(asset.assetName);
}
for (const prop of requiredProps) {
  if (!observableProps.has(prop)) failures.push(`props:${prop}:no-glb-or-job`);
}
if (generatedProps.size < 3) failures.push(`props:generated-glb-count-${generatedProps.size}/3`);

writeReport();
if (failures.length) {
  console.error(`[three-game-starter] artifact gate FAIL (${gate}): ${failures.join(", ")}`);
  process.exit(1);
}
console.log(`[three-game-starter] artifact gate PASS (${gate})`);

function exists(relPath) {
  if (!relPath) return false;
  if (/^(https?:|data:|blob:)/.test(relPath)) return true;
  const normalized = relPath.replace(/^\//, "");
  return (
    fs.existsSync(path.join(root, normalized)) ||
    fs.existsSync(path.join(root, "public", normalized))
  );
}

function readJson(relPath) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, relPath), "utf8"));
  } catch {
    return null;
  }
}

function requireExisting(relPath, label) {
  if (!exists(relPath)) failures.push(`${label}:missing`);
}

function resolveManifestPath(value, manifestPath) {
  if (!value || /^(https?:|data:|blob:|\/|assets\/)/.test(value)) return value;
  return path.posix.join(path.posix.dirname(manifestPath), value);
}

function collectInteractionVoices(voices) {
  if (!voices) return [];
  if (Array.isArray(voices.interactionVoices)) return voices.interactionVoices;
  if (Array.isArray(voices.interactions)) return voices.interactions;
  if (voices.characters && typeof voices.characters === "object") {
    return Object.entries(voices.characters).map(([id, value]) => ({ id, ...value }));
  }
  return [];
}

function collectPropAssets() {
  const assets = [];
  const integration = readJson("assets/generated/props/manifest.json");
  if (Array.isArray(integration?.assets)) assets.push(...integration.assets);
  for (const shard of ["a", "b", "c", "d", "e", "f"]) {
    const manifest = readJson(`assets/generated/props/tripo/manifest-shard-${shard}.json`);
    if (Array.isArray(manifest?.assets)) assets.push(...manifest.assets);
  }
  return assets.map((asset) => ({
    assetName: asset.assetName || asset.asset_name || asset.name,
    model: asset.model || asset.glb || asset.files?.model,
    taskId: asset.taskId || asset.task_id
  }));
}

function resolveSpriteReportPath(manifest, manifestPath, sheet) {
  const explicit =
    manifest.sprite_sheet_alpha_report ||
    manifest.spriteSheetAlphaReport ||
    manifest.validator_report ||
    manifest.validatorReport ||
    manifest.report;
  if (explicit) return resolveManifestPath(explicit, manifestPath);
  if (!sheet) return null;
  return path.posix.join(path.posix.dirname(manifestPath), "sprite-sheet-alpha.report.json");
}

function isStrictSpriteReport(report) {
  if (!report || report.ok !== true) return false;
  if (!report.rules || typeof report.rules !== "object") return false;
  if (!("max_filled_ratio" in report.rules)) return false;
  if (!("max_bbox_area_ratio" in report.rules)) return false;
  if (!("motion_threshold" in report.rules)) return false;
  const rows = report.row_motion;
  if (!rows || typeof rows !== "object") return false;
  for (const state of ["idle", "run", "jump", "talk"]) {
    const row = rows[state];
    if (!row || typeof row !== "object") return false;
    if (!Array.isArray(row.adjacent_deltas)) return false;
    if (typeof row.distinct_adjacent !== "number") return false;
    if (typeof row.min_distinct_adjacent !== "number") return false;
    if (row.distinct_adjacent < row.min_distinct_adjacent) return false;
  }
  return true;
}

function writeReport() {
  fs.mkdirSync(path.join(root, "docs/qa"), { recursive: true });
  const lines = [
    "# Hermes Runtime Artifact Gate",
    "",
    `- gate: ${gate}`,
    `- status: ${failures.length ? "FAIL" : "PASS"}`,
    `- animatedSprites: ${animatedSpriteCount}/12`,
    `- animatedSpriteIds: ${animatedSpriteIds.join(", ") || "none"}`,
    `- staticSprites: ${staticSpriteCount}/12`,
    `- interactionVoices: ${interactionVoices.length}/12`,
    `- generatedGlbProps: ${generatedProps.size}/8`,
    `- observableProps: ${observableProps.size}/8`,
    "",
    "## Failures",
    ...(failures.length ? failures.map((failure) => `- ${failure}`) : ["- none"])
  ];
  fs.writeFileSync(path.join(root, "docs/qa/hermes-artifact-report.md"), `${lines.join("\n")}\n`);
}
