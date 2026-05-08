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
const requiredProps = ["tree", "house", "grass", "flower", "boat", "dock", "log"];
const failures = [];

const runtimeRequired = ["index.html", "package.json", "src/main.js"];
for (const file of runtimeRequired) {
  if (!exists(file)) failures.push(`runtime-missing:${file}`);
}

const media = readJson("assets/generated/media/manifest.json");
if (!media) {
  failures.push("media-manifest-missing");
} else {
  requireExisting(resolveManifestPath(media.titleStill, "assets/generated/media/manifest.json"), "media:titleStill");
  requireExisting(resolveManifestPath(media.titleVideo, "assets/generated/media/manifest.json"), "media:titleVideo");
  requireExisting(resolveManifestPath(media.titleBgm, "assets/generated/media/manifest.json"), "media:titleBgm");
  requireExisting(resolveManifestPath(media.gameBgm, "assets/generated/media/manifest.json"), "media:gameBgm");
  requireExisting(resolveManifestPath(media.themeSong, "assets/generated/media/manifest.json"), "media:themeSong");
  requireExisting(resolveManifestPath(media.introCatch, "assets/generated/media/manifest.json"), "media:introCatch");
  requireExisting(resolveManifestPath(media.footstep, "assets/generated/media/manifest.json"), "media:footstep");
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
  const sheet = manifest.sprite_sheet_alpha || manifest.spriteSheetAlpha;
  const isAnimated = Boolean(sheet && !manifest.degraded_static_fallback && manifest.animation);
  if (isAnimated && exists(path.posix.join(path.posix.dirname(manifestPath), sheet))) {
    animatedSpriteCount += 1;
  } else {
    staticSpriteCount += 1;
  }
}
if (animatedSpriteCount < 4) failures.push(`sprites:animated-count-${animatedSpriteCount}/4`);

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
  return fs.existsSync(path.join(root, relPath.replace(/^\//, "")));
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
  for (const shard of ["a", "b", "c"]) {
    const manifest = readJson(`assets/generated/props/tripo/manifest-shard-${shard}.json`);
    if (Array.isArray(manifest?.assets)) assets.push(...manifest.assets);
  }
  return assets.map((asset) => ({
    assetName: asset.assetName || asset.asset_name || asset.name,
    model: asset.model || asset.glb || asset.files?.model,
    taskId: asset.taskId || asset.task_id
  }));
}

function writeReport() {
  fs.mkdirSync(path.join(root, "docs/qa"), { recursive: true });
  const lines = [
    "# Hermes Runtime Artifact Gate",
    "",
    `- gate: ${gate}`,
    `- status: ${failures.length ? "FAIL" : "PASS"}`,
    `- animatedSprites: ${animatedSpriteCount}/12`,
    `- staticSprites: ${staticSpriteCount}/12`,
    `- interactionVoices: ${interactionVoices.length}/12`,
    `- generatedGlbProps: ${generatedProps.size}/7`,
    `- observableProps: ${observableProps.size}/7`,
    "",
    "## Failures",
    ...(failures.length ? failures.map((failure) => `- ${failure}`) : ["- none"])
  ];
  fs.writeFileSync(path.join(root, "docs/qa/hermes-artifact-report.md"), `${lines.join("\n")}\n`);
}
