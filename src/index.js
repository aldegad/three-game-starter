import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Water } from "three/examples/jsm/objects/Water2.js";
import { createKumaStudioBoot } from "./kuma-studio-boot.js";
import {
  getSpriteFrame,
  isAtlasSprite,
  normalizeSpriteManifest,
  resolveSpriteSheetUrl
} from "./sprite-runtime.js";

export { createKumaStudioBoot } from "./kuma-studio-boot.js";
export {
  getSpriteFrame,
  isAtlasSprite,
  normalizeSpriteManifest,
  resolveSpriteSheetUrl
} from "./sprite-runtime.js";

const DEFAULT_DEBUG_KEY = "__THREE_GAME_STARTER_DEBUG__";
const SPRITE_CELL_INSET_PX = 3;
const GENERATED_PROP_IDS = new Set(["tree", "house", "grass", "flower", "boat", "dock", "log", "campfire"]);

export const DEFAULT_CHARACTER_IDS = [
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

const PROP_SHADER_PALETTES = {
  house: { low: 0xf6c7ad, high: 0xb59af7, split: 0.92 },
  tree: { low: 0x8b5a2b, high: 0x48b86f, split: 0.36 },
  boat: { low: 0x8f5a2c, high: 0xb8793f, split: 0.48 },
  dock: { low: 0x8f5a2c, high: 0xc69358, split: 0.45 },
  log: { low: 0x744522, high: 0xa86735, split: 0.45 },
  flower: { low: 0x4caf6e, high: 0xffd166, split: 0.36 },
  grass: { low: 0x2f8f55, high: 0x57c879, split: 0.45 },
  campfire: { low: 0x6b3f1f, high: 0xff7a1a, split: 0.42 }
};
const CAMPFIRE_POSITION = new THREE.Vector3(0, 0, 0);

export function createThreeGame(options = {}) {
  const root = typeof options.root === "string" ? document.querySelector(options.root) : options.root;
  if (!root) throw new Error("createThreeGame requires a root element");

  const config = normalizeConfig(options);
  const state = createInitialState(config);
  window[config.debugKey] = state;
  if (config.compatDebugKey) window[config.compatDebugKey] = state;

  const runtime = {
    root,
    config,
    state,
    renderer: null,
    scene: null,
    camera: null,
    clock: null,
    water: { surface: null, boats: new Set() },
    keys: new Set(),
    actors: new Map(),
    interactables: [],
    primitiveProps: new Map(),
    audio: { interactions: new Map(), activeVoice: null },
    effects: [],
    frameHandle: null,
    start,
    destroy
  };

  return runtime;
}

export async function start(runtime) {
  await loadConfiguredManifests(runtime);
  showBoot(runtime);
  return runtime;
}

export function destroy(runtime) {
  if (runtime.frameHandle) cancelAnimationFrame(runtime.frameHandle);
  stopAllAudio(runtime);
  runtime.renderer?.dispose?.();
  runtime.root.innerHTML = "";
}

function normalizeConfig(options) {
  return {
    title: options.title || "KUMA STUDIO",
    subtitle: options.subtitle || "dispatch fanout to playable world",
    cta: options.cta || "스레드 @darkest_alex 팔로우!",
    debugKey: options.debugKey || DEFAULT_DEBUG_KEY,
    compatDebugKey: options.compatDebugKey || null,
    boot: {
      logo: options.boot?.logo || "",
      background: options.boot?.background || "",
      clickLabel: options.boot?.clickLabel || "CLICK SCREEN"
    },
    titleMedia: options.titleMedia || {},
    audio: options.audio || {},
    characters: options.characters || [],
    dialogue: options.dialogue || {},
    interactions: options.interactions || {},
    manifests: options.manifests || {},
    assetBase: options.assetBase || "",
    props: options.props || ["tree", "house", "grass", "flower", "boat", "dock", "log", "campfire"],
    colors: {
      land: options.colors?.land || 0xf6a2ca,
      water: options.colors?.water || 0x38bdf8,
      grass: options.colors?.grass || 0x55c870,
      accent: options.colors?.accent || "#ffd166"
    }
  };
}

function createInitialState(config) {
  return {
    phase: "boot",
    muted: localStorage.getItem("three-game-starter-muted") === "1",
    player: { x: 0, z: 0, y: 0, jumping: false, jumpCount: 0, jumpEffectCount: 0 },
    nearestId: null,
    dialogueOpen: false,
    dialogueTargetId: null,
    dialogueSource: null,
    lastDialogueName: null,
    lastDialogueText: null,
    lastInteractionAction: null,
    lastInteractionLink: null,
    lastInteractionQr: null,
    lastInteraction: null,
    input: { keys: [] },
    audio: {
      unlocked: false,
      bgmPlaying: false,
      voiceoverPlayed: false,
      interactionVoicePlayed: false,
      footstepPlaying: false,
      jumpPlayed: false,
      jumpPlayRequested: false,
      campfirePlaying: false,
      lastVoiceLanguage: null,
      lastInteractionVoiceId: null,
      lastInteractionVoiceSrc: null,
      lastInteractionVoiceError: null,
      titleBgmSource: null,
      gameBgmSource: null,
      footstepSource: null,
      jumpSource: null,
      campfireSource: null,
      usedToneFallback: false,
      failovers: []
    },
    characters: { visibleIds: [], animatedIds: [], staticIds: [] },
    sprites: {},
    manifests: { media: null, dialogueKo: null, voices: null, sprite: {}, props: [] },
    configInteractions: config.interactions,
    world: {
      generatedProps: [],
      primitiveFailovers: [...config.props],
      waterSurface: "none",
      treeInstances: 0,
      flowerInstances: 0,
      boatMotionCount: 0
    }
  };
}

async function loadConfiguredManifests(runtime) {
  const { config, state } = runtime;
  state.manifests.media = normalizeMediaManifest(await fetchJson(config.manifests.media), config.manifests.media);
  state.manifests.dialogueKo = await fetchJson(config.manifests.dialogueKo);
  state.manifests.voices = normalizeVoiceManifest(await fetchJson(config.manifests.voices), config.manifests.voices);
  for (const character of config.characters) {
    if (character.manifest) {
      state.manifests.sprite[character.id] = await fetchJson(character.manifest);
    }
  }
  if (Array.isArray(config.manifests.props)) {
    state.manifests.props = (await Promise.all(config.manifests.props.map(fetchJson))).filter(Boolean);
  }
}

async function fetchJson(url) {
  if (!url) return null;
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function normalizeMediaManifest(media, manifestUrl) {
  if (!media) return null;
  return {
    ...media,
    titleStill: resolveManifestRelativeUrl(media.titleStill, manifestUrl),
    titleVideo: resolveManifestRelativeUrl(media.titleVideo, manifestUrl),
    voiceoverJa: resolveManifestRelativeUrl(media.voiceoverJa, manifestUrl),
    titleBgm: resolveManifestRelativeUrl(media.titleBgm, manifestUrl),
    gameBgm: resolveManifestRelativeUrl(media.gameBgm, manifestUrl),
    themeSong: resolveManifestRelativeUrl(media.themeSong, manifestUrl),
    introCatch: resolveManifestRelativeUrl(media.introCatch, manifestUrl),
    footstep: resolveManifestRelativeUrl(media.footstep, manifestUrl),
    jump: resolveManifestRelativeUrl(media.jump, manifestUrl),
    campfire: resolveManifestRelativeUrl(media.campfire, manifestUrl)
  };
}

function normalizeVoiceManifest(voices, manifestUrl) {
  if (!voices) return null;
  const normalized = { ...voices };
  if (normalized.title?.file) {
    normalized.title = {
      ...normalized.title,
      file: resolveManifestRelativeUrl(normalized.title.file, manifestUrl)
    };
  }
  if (Array.isArray(normalized.interactionVoices) || Array.isArray(normalized.interactions)) {
    const source = normalized.interactionVoices || normalized.interactions;
    normalized.interactionVoices = source.map((voice) => ({
      ...voice,
      file: resolveManifestRelativeUrl(voice.file || voice.path, manifestUrl)
    }));
    normalized.interactions = normalized.interactionVoices;
  }
  if (normalized.characters && typeof normalized.characters === "object") {
    normalized.characters = Object.fromEntries(
      Object.entries(normalized.characters).map(([id, voice]) => [
        id,
        {
          ...voice,
          file: resolveManifestRelativeUrl(voice.file || voice.path, manifestUrl)
        }
      ])
    );
  }
  return normalized;
}

function resolveManifestRelativeUrl(value, manifestUrl) {
  if (!value) return value;
  if (/^(https?:|data:|blob:|\/)/.test(value)) return value;
  if (value.startsWith("assets/")) return `/${value}`;
  if (!manifestUrl) return value;
  const base = manifestUrl.replace(/[^/]+$/, "");
  return `${base}${value}`;
}

function showBoot(runtime) {
  const { root, config, state } = runtime;
  state.phase = "boot";
  createKumaStudioBoot({
    root,
    title: config.title,
    clickLabel: config.boot.clickLabel,
    logoUrl: config.boot.logo,
    backgroundUrl: config.boot.background,
    muted: state.muted,
    audio: {
      bgm: null,
      click: config.audio.click
    },
    debug: state,
    onEnter: async () => {
      await unlockAudio(runtime);
      showTitle(runtime);
    }
  });
}

function showTitle(runtime) {
  const { root, config, state } = runtime;
  state.phase = "title";
  const media = state.manifests.media || {};
  const still = media.titleStill || config.titleMedia.still || config.boot.background || "";
  const video = media.titleVideo || config.titleMedia.video || "";
  root.innerHTML = `
    <main class="tgs-title" data-phase="title">
      ${video ? `<video class="tgs-title-media" src="${video}" autoplay muted loop playsinline></video>` : `<img class="tgs-title-media" src="${still}" alt="" />`}
      <button class="tgs-sound" data-sound-toggle type="button">${state.muted ? "소리 끔" : "소리 켬"}</button>
      <section class="tgs-title-copy">
        <h1>${escapeHtml(config.title)}</h1>
        <p>${escapeHtml(config.subtitle)}</p>
        <button class="tgs-start" type="button">Start</button>
      </section>
      <aside class="tgs-status">
        <strong>${escapeHtml(config.title)}</strong>
        <span>${escapeHtml(config.cta)}</span>
      </aside>
    </main>
  `;
  root.querySelector("[data-sound-toggle]").addEventListener("click", () => toggleMute(runtime));
  root.querySelector(".tgs-start").addEventListener("click", async () => {
    await playVoiceover(runtime);
    startGame(runtime);
  });
}

async function unlockAudio(runtime) {
  const { config, state } = runtime;
  const media = state.manifests.media || {};
  state.audio.unlocked = true;
  const titleBgmSource = media.titleBgm || config.audio.titleBgm;
  const clickSource = media.introCatch || config.audio.click;
  state.audio.titleBgmSource = titleBgmSource || null;
  runtime.audio.titleBgm ||= makeAudio(titleBgmSource, true, state.muted);
  runtime.audio.click ||= makeAudio(clickSource, false, state.muted);
  try {
    if (runtime.audio.titleBgm) {
      await runtime.audio.titleBgm.play();
      state.audio.bgmPlaying = true;
    }
  } catch {
    recordAudioFallback(state, "title-bgm-play-blocked");
  }
  try {
    await runtime.audio.click?.play();
  } catch {
    recordAudioFallback(state, "click-se-play-blocked");
  }
}

async function playVoiceover(runtime) {
  const { config, state } = runtime;
  const media = state.manifests.media || {};
  const voices = state.manifests.voices || {};
  const voiceSrc = media.voiceoverJa || voices.title?.file || config.audio.voiceover;
  runtime.audio.voiceover ||= makeAudio(voiceSrc, { muted: state.muted, volume: 0.72 });
  try {
    stopActiveVoice(runtime);
    runtime.audio.activeVoice = runtime.audio.voiceover;
    await runtime.audio.voiceover?.play();
    state.audio.voiceoverPlayed = true;
    state.audio.lastVoiceLanguage = media.voiceoverLanguage || config.audio.voiceoverLanguage || "ja";
  } catch {
    recordAudioFallback(state, "voiceover-play-blocked");
  }
}

async function startGameBgm(runtime) {
  const { config, state } = runtime;
  const media = state.manifests.media || {};
  const gameBgmSource = media.gameBgm || media.themeSong || config.audio.gameBgm || config.audio.titleBgm;
  state.audio.gameBgmSource = gameBgmSource || null;
  if (!gameBgmSource) return;
  if (runtime.audio.titleBgm && media.gameBgm) {
    runtime.audio.titleBgm.pause();
  }
  runtime.audio.gameBgm ||= makeAudio(gameBgmSource, true, state.muted);
  try {
    await runtime.audio.gameBgm.play();
    state.audio.bgmPlaying = true;
  } catch {
    recordAudioFallback(state, "game-bgm-play-blocked");
  }
}

async function playInteractionVoice(runtime, id) {
  const { state } = runtime;
  const voices = state.manifests.voices || {};
  const voice = resolveInteractionVoice(voices, id);
  const src = voice?.file || voice?.path;
  state.audio.lastInteractionVoiceId = id;
  state.audio.lastInteractionVoiceSrc = src || null;
  state.audio.lastInteractionVoiceError = null;
  if (!src) {
    recordAudioFallback(state, `interaction-voice-missing:${id}`);
    return;
  }
  const audio = getInteractionAudio(runtime, id, src);
  try {
    stopActiveVoice(runtime);
    audio.currentTime = 0;
    runtime.audio.activeVoice = audio;
    await audio.play();
    state.audio.interactionVoicePlayed = true;
    state.audio.lastVoiceLanguage = voice.language || voices.voiceoverLanguage || "ja";
  } catch (error) {
    state.audio.lastInteractionVoiceError = `${error?.name || "AudioError"}: ${error?.message || "play failed"}`;
    recordAudioFallback(state, `interaction-voice-play-blocked:${id}`);
  }
}

function resolveInteractionVoice(voices, id) {
  return (
    voices.characters?.[id] ||
    voices[id] ||
    (Array.isArray(voices.interactionVoices)
      ? voices.interactionVoices.find((entry) => entry.id === id || entry.characterId === id)
      : null)
  );
}

function getInteractionAudio(runtime, id, src) {
  const existing = runtime.audio.interactions.get(id);
  if (existing && existing.src.endsWith(src)) return existing;
  const audio = makeAudio(src, { muted: runtime.state.muted, volume: 0.78 });
  runtime.audio.interactions.set(id, audio);
  return audio;
}

function stopActiveVoice(runtime) {
  const active = runtime.audio.activeVoice;
  if (!active) return;
  active.pause();
  active.currentTime = 0;
  runtime.audio.activeVoice = null;
}

function stopAllAudio(runtime) {
  const seen = new Set();
  for (const audio of Object.values(runtime.audio)) {
    if (audio instanceof Map) {
      for (const item of audio.values()) stopAudioElement(item, seen);
    } else {
      stopAudioElement(audio, seen);
    }
  }
}

function stopAudioElement(audio, seen) {
  if (!audio || typeof audio.pause !== "function" || seen.has(audio)) return;
  seen.add(audio);
  audio.pause();
  try {
    audio.currentTime = 0;
  } catch {
    // Some browsers can reject currentTime reset before metadata is ready.
  }
}

function makeAudio(src, loopOrOptions, mutedArg) {
  if (!src) return null;
  const options = typeof loopOrOptions === "object"
    ? loopOrOptions
    : { loop: Boolean(loopOrOptions), muted: Boolean(mutedArg) };
  const audio = new Audio(src);
  audio.loop = Boolean(options.loop);
  audio.preload = "auto";
  audio.volume = options.volume ?? (audio.loop ? 0.32 : 0.74);
  audio.muted = Boolean(options.muted);
  return audio;
}

function toggleMute(runtime) {
  const { state } = runtime;
  state.muted = !state.muted;
  localStorage.setItem("three-game-starter-muted", state.muted ? "1" : "0");
  for (const audio of Object.values(runtime.audio)) {
    if (audio instanceof Map) {
      for (const item of audio.values()) item.muted = state.muted;
    } else if (audio) {
      audio.muted = state.muted;
    }
  }
  const button = runtime.root.querySelector("[data-sound-toggle]");
  if (button) button.textContent = state.muted ? "소리 끔" : "소리 켬";
}

function recordAudioFallback(state, reason) {
  state.audio.usedToneFallback = true;
  if (!state.audio.failovers.includes(reason)) state.audio.failovers.push(reason);
}

function updateFootstepSound(runtime, moving) {
  const { config, state } = runtime;
  const media = state.manifests.media || {};
  const src = media.footstep || config.audio.footstep;
  state.audio.footstepSource = src || null;
  if (!src) return;
  runtime.audio.footstep ||= makeAudio(src, { loop: true, muted: state.muted, volume: 0.18 });
  const audio = runtime.audio.footstep;
  if (!audio) return;
  if (moving) {
    if (!state.audio.footstepPlaying) {
      audio.play()
        .then(() => {
          state.audio.footstepPlaying = true;
        })
        .catch(() => recordAudioFallback(state, "footstep-play-blocked"));
    }
  } else if (state.audio.footstepPlaying) {
    audio.pause();
    audio.currentTime = 0;
    state.audio.footstepPlaying = false;
  }
}

function playJumpSound(runtime) {
  const { config, state } = runtime;
  const media = state.manifests.media || {};
  const src = media.jump || config.audio.jump;
  state.audio.jumpSource = src || null;
  if (!src) return;
  state.audio.jumpPlayRequested = true;
  const audio = makeAudio(src, { loop: false, muted: state.muted, volume: 0.24 });
  if (!audio) return;
  runtime.audio.jump = audio;
  audio.play()
    .then(() => {
      state.audio.jumpPlayed = true;
    })
    .catch(() => recordAudioFallback(state, "jump-play-blocked"));
}

function updateCampfireSound(runtime) {
  const player = runtime.actors.get("sukuma") || [...runtime.actors.values()][0];
  if (!player) return;
  const { config, state } = runtime;
  const media = state.manifests.media || {};
  const src = media.campfire || config.audio.campfire;
  state.audio.campfireSource = src || null;
  if (!src) return;
  runtime.audio.campfire ||= makeAudio(src, { loop: true, muted: state.muted, volume: 0.22 });
  const audio = runtime.audio.campfire;
  if (!audio) return;
  const distance = player.sprite.position.distanceTo(CAMPFIRE_POSITION);
  const inRange = distance <= 3.1;
  audio.volume = Math.max(0.08, Math.min(0.26, 0.3 - distance * 0.055));
  if (inRange) {
    if (!state.audio.campfirePlaying) {
      audio.play()
        .then(() => {
          state.audio.campfirePlaying = true;
        })
        .catch(() => recordAudioFallback(state, "campfire-play-blocked"));
    }
  } else if (state.audio.campfirePlaying) {
    audio.pause();
    state.audio.campfirePlaying = false;
  }
}

function startGame(runtime) {
  const { root, state } = runtime;
  state.phase = "game";
  root.innerHTML = `
    <main class="tgs-game" data-phase="game" tabindex="0">
      <div class="tgs-canvas"></div>
      <section class="tgs-hud">
        <strong>WASD 이동 / Space 점프 / F 상호작용</strong>
        <span>${escapeHtml(runtime.config.cta)}</span>
      </section>
      <button class="tgs-sound tgs-game-sound" data-sound-toggle type="button">${state.muted ? "소리 끔" : "소리 켬"}</button>
      <div class="tgs-hint" hidden>F</div>
      <div class="tgs-dialogue" hidden><strong></strong><p></p><a class="tgs-dialogue-link" target="_blank" rel="noreferrer noopener" hidden></a></div>
      <div class="tgs-qr-modal" data-qr-modal hidden>
        <button class="tgs-qr-backdrop" data-qr-close type="button" aria-label="QR 닫기"></button>
        <section class="tgs-qr-panel" role="dialog" aria-modal="true" aria-label="QR 코드">
          <button class="tgs-qr-close" data-qr-close type="button" aria-label="QR 닫기">×</button>
          <strong></strong>
          <img alt="Threads QR code" />
          <span></span>
          <a class="tgs-qr-link" target="_blank" rel="noreferrer noopener"></a>
        </section>
      </div>
    </main>
  `;
  root.querySelector("[data-sound-toggle]").addEventListener("click", () => toggleMute(runtime));
  for (const close of root.querySelectorAll("[data-qr-close]")) {
    close.addEventListener("click", () => hideQrOverlay(runtime));
  }
  setupThree(runtime);
  root.querySelector("[data-phase='game']")?.focus();
}

function setupThree(runtime) {
  const container = runtime.root.querySelector(".tgs-canvas");
  runtime.scene = new THREE.Scene();
  runtime.scene.background = new THREE.Color(0x8dd8f8);
  runtime.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 100);
  runtime.camera.position.set(8, 8, 9);
  runtime.camera.lookAt(0, 0, 0);
  runtime.renderer = new THREE.WebGLRenderer({ antialias: true });
  runtime.renderer.setSize(window.innerWidth, window.innerHeight);
  runtime.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.append(runtime.renderer.domElement);
  runtime.clock = new THREE.Clock();

  runtime.scene.add(new THREE.HemisphereLight(0xffffff, 0x6b7280, 2.3));
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.position.set(4, 8, 3);
  runtime.scene.add(sun);

  buildWorld(runtime);
  buildCharacters(runtime);
  bindInput(runtime);
  tick(runtime);
  startGameBgm(runtime);
}

function buildWorld(runtime) {
  const { config, scene } = runtime;
  buildCubeTileMap(scene, config);
  buildWaterSurface(runtime);
  addPrimitiveProps(runtime);
  loadGeneratedProps(runtime);
}

function buildCubeTileMap(scene, config) {
  const landMaterial = new THREE.MeshStandardMaterial({ color: config.colors.land, roughness: 0.78 });
  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.14 });
  const tileGeometry = new THREE.BoxGeometry(1, 1, 1);
  const edgeGeometry = new THREE.EdgesGeometry(tileGeometry);

  for (let x = -6; x <= 6; x += 1) {
    for (let z = -4; z <= 4; z += 1) {
      addTile(scene, tileGeometry, edgeGeometry, landMaterial, edgeMaterial, x, z, 0);
    }
  }
}

function buildWaterSurface(runtime) {
  const normalMap0 = createWaterNormalTexture(0);
  const normalMap1 = createWaterNormalTexture(17);
  const water = new Water(new THREE.PlaneGeometry(30, 22, 1, 1), {
    color: 0x67d8ff,
    textureWidth: 512,
    textureHeight: 512,
    flowDirection: new THREE.Vector2(0.58, 0.22),
    flowSpeed: 0.06,
    reflectivity: 0.34,
    scale: 3.2,
    normalMap0,
    normalMap1
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.18;
  water.userData.waterSurface = "three-water2";
  runtime.scene.add(water);
  runtime.water.surface = water;
  runtime.state.world.waterSurface = "three-water2";
}

function createWaterNormalTexture(seed = 0) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const waveA = Math.sin((x + seed) * 0.32) + Math.cos((y - seed) * 0.24);
      const waveB = Math.sin((x + y + seed) * 0.18) + Math.cos((x - y + seed) * 0.11);
      image.data[i] = 128 + waveA * 46;
      image.data[i + 1] = 128 + waveB * 40;
      image.data[i + 2] = 212;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

function addTile(scene, geometry, edgeGeometry, material, edgeMaterial, x, z, topY) {
  const tile = new THREE.Mesh(geometry, material);
  tile.position.set(x, topY - 0.5, z);
  scene.add(tile);
  const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
  edges.position.copy(tile.position);
  scene.add(edges);
}

function addPrimitiveProps(runtime) {
  const placements = [
    ["tree", -4.7, -2.6],
    ["tree", 4.6, 2.6],
    ["tree", -0.8, 3.8],
    ["tree", 5.2, -1.2],
    ["tree", -5.6, -0.9],
    ["house", -4.0, 1.5],
    ["boat", 4.6, -4.9],
    ["dock", 1.8, -4.2],
    ["campfire", 0, 0],
    ["flower", -5.4, 3.0],
    ["flower", -3.4, 3.6],
    ["flower", -1.7, 3.2],
    ["flower", 1.7, 3.4],
    ["flower", 3.5, 2.8],
    ["flower", 5.1, 1.6],
    ["flower", -5.2, -1.4],
    ["flower", 5.2, -1.2],
    ["grass", 1.6, 2.2]
  ];
  for (const [id, x, z] of placements) {
    const mesh = makePropMesh(id);
    mesh.position.set(x, 0.08, z);
    mesh.userData.propId = id;
    runtime.scene.add(mesh);
    registerPrimitiveProp(runtime, id, mesh);
    runtime.interactables.push({ id, name: propName(id), object: mesh, type: "prop" });
  }
  updatePropInstanceDebug(runtime);
}

function registerPrimitiveProp(runtime, id, mesh) {
  const existing = runtime.primitiveProps.get(id) || [];
  existing.push(mesh);
  runtime.primitiveProps.set(id, existing);
  if (id === "boat") registerBoatMotion(runtime, mesh);
}

function loadGeneratedProps(runtime) {
  const assets = collectPropAssets(runtime.state.manifests.props);
  if (!assets.length) return;
  const loader = new GLTFLoader();
  for (const asset of assets) {
    if (!asset.model) continue;
    const url = resolveRuntimeAssetUrl(asset.model, runtime.config.assetBase);
    loader.load(
      url,
      (gltf) => {
        removePrimitiveProps(runtime, asset.assetName);
        for (const [index, placement] of propPlacements(asset.assetName).entries()) {
          const mesh = index === 0 ? gltf.scene : gltf.scene.clone(true);
          mesh.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = child.receiveShadow = true;
              tintGeneratedPropMaterial(child, asset.assetName);
            }
          });
          normalizeGeneratedProp(mesh, placement);
          runtime.scene.add(mesh);
          if (asset.assetName === "boat") registerBoatMotion(runtime, mesh);
          runtime.interactables.push({ id: asset.assetName, name: propName(asset.assetName), object: mesh, type: "prop" });
        }
        if (!runtime.state.world.generatedProps.includes(asset.assetName)) {
          runtime.state.world.generatedProps.push(asset.assetName);
        }
        runtime.state.world.primitiveFailovers = runtime.state.world.primitiveFailovers.filter((id) => id !== asset.assetName);
        updatePropInstanceDebug(runtime);
      },
      undefined,
      () => {
        if (!runtime.state.world.primitiveFailovers.includes(asset.assetName)) {
          runtime.state.world.primitiveFailovers.push(asset.assetName);
        }
      }
    );
  }
}

function removePrimitiveProps(runtime, assetName) {
  const primitives = runtime.primitiveProps.get(assetName) || [];
  if (!primitives.length) return;
  for (const primitive of primitives) {
    runtime.scene.remove(primitive);
    unregisterBoatMotion(runtime, primitive);
  }
  runtime.primitiveProps.delete(assetName);
  const primitiveSet = new Set(primitives);
  runtime.interactables = runtime.interactables.filter((item) => !primitiveSet.has(item.object));
  updatePropInstanceDebug(runtime);
}

function updatePropInstanceDebug(runtime) {
  let treeInstances = 0;
  let flowerInstances = 0;
  for (const item of runtime.interactables) {
    if (item.id === "tree") treeInstances += 1;
    if (item.id === "flower") flowerInstances += 1;
  }
  runtime.state.world.treeInstances = treeInstances;
  runtime.state.world.flowerInstances = flowerInstances;
}

function registerBoatMotion(runtime, object) {
  object.userData.boatMotion = {
    baseY: object.position.y,
    baseRotationX: object.rotation.x,
    baseRotationZ: object.rotation.z,
    phase: 0.7 + seededUnit("boat", runtime.water.boats.size + 1) * Math.PI * 2
  };
  runtime.water.boats.add(object);
}

function unregisterBoatMotion(runtime, object) {
  runtime.water.boats.delete(object);
}

function collectPropAssets(manifests) {
  const assets = [];
  for (const manifest of manifests || []) {
    if (!manifest) continue;
    if (Array.isArray(manifest.assets)) {
      for (const asset of manifest.assets) {
        assets.push({
          assetName: asset.assetName || asset.asset_name,
          model: asset.model || asset.files?.model
        });
      }
    } else if (manifest.asset_name || manifest.assetName) {
      assets.push({
        assetName: manifest.asset_name || manifest.assetName,
        model: manifest.model || manifest.files?.model
      });
    }
  }
  return assets.filter((asset) => asset.assetName && asset.model && GENERATED_PROP_IDS.has(asset.assetName));
}

function propPlacement(id) {
  return propPlacements(id)[0];
}

function propPlacements(id) {
  const placements = {
    tree: { x: -4.7, z: -2.6, y: 0, height: 1.85, footprint: 1.45 },
    house: { x: -4.0, z: 1.5, y: 0, height: 1.75, footprint: 1.9 },
    boat: { x: 4.6, z: -5.0, y: -0.08, height: 0.7, footprint: 1.65, rotationY: -0.25 },
    dock: { x: 2.2, z: -4.4, y: 0, height: 0.45, footprint: 1.8, rotationY: Math.PI / 2 },
    log: { x: -1.2, z: -3.0, y: 0, height: 0.45, footprint: 1.1 },
    flower: { x: -5.4, z: 3.0, y: 0, height: 0.55, footprint: 0.55 },
    grass: { x: 1.6, z: 2.2, y: 0, height: 0.36, footprint: 0.5 },
    campfire: { x: 0, z: 0, y: 0, height: 0.9 }
  };
  if (id === "tree") {
    return [
      placements.tree,
      { ...placements.tree, x: 4.6, z: 2.6, rotationY: 0.5 },
      { ...placements.tree, x: -0.8, z: 3.8, height: 1.9, rotationY: -0.35 },
      { ...placements.tree, x: 5.2, z: -1.2, height: 1.7, rotationY: 1.1 },
      { ...placements.tree, x: -5.6, z: -0.9, height: 1.8, rotationY: -1.0 }
    ];
  }
  if (id === "flower") {
    return [
      placements.flower,
      { ...placements.flower, x: -3.4, z: 3.6 },
      { ...placements.flower, x: -1.7, z: 3.2 },
      { ...placements.flower, x: 1.7, z: 3.4 },
      { ...placements.flower, x: 3.5, z: 2.8 },
      { ...placements.flower, x: 5.1, z: 1.6 },
      { ...placements.flower, x: -5.2, z: -1.4 },
      { ...placements.flower, x: 5.2, z: -1.2 }
    ];
  }
  return [placements[id] || { x: 0, z: 0, y: 0, height: 0.8 }];
}

function makePropMesh(id) {
  const group = new THREE.Group();
  if (id === "tree") {
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.8, 0.35), new THREE.MeshStandardMaterial({ color: 0x8b5a2b }));
    trunk.position.y = 0.35;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.5, 4), new THREE.MeshStandardMaterial({ color: 0x38b66b }));
    crown.position.y = 1.35;
    group.add(trunk, crown);
  } else if (id === "house") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.4), new THREE.MeshStandardMaterial({ color: 0xf5e6b2 }));
    body.position.y = 0.55;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.2, 0.75, 4), new THREE.MeshStandardMaterial({ color: 0xf97373 }));
    roof.position.y = 1.35;
    roof.rotation.y = Math.PI / 4;
    group.add(body, roof);
  } else if (id === "campfire") {
    const baseMaterial = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 });
    for (let i = 0; i < 4; i += 1) {
      const log = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.18), baseMaterial);
      log.position.y = 0.12;
      log.rotation.y = (Math.PI / 4) * i;
      group.add(log);
    }
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.82, 5),
      new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff5a00, emissiveIntensity: 0.7 })
    );
    flame.position.y = 0.58;
    const core = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.52, 5),
      new THREE.MeshStandardMaterial({ color: 0xfff1a8, emissive: 0xffc857, emissiveIntensity: 0.9 })
    );
    core.position.y = 0.52;
    group.add(flame, core);
  } else {
    const color = id === "boat" || id === "dock" || id === "log" ? 0xa86735 : id === "flower" ? 0xffd166 : 0x4ade80;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.28, 0.42), new THREE.MeshStandardMaterial({ color }));
    mesh.position.y = 0.18;
    group.add(mesh);
  }
  return group;
}

function normalizeGeneratedProp(mesh, placement) {
  mesh.rotation.y = placement.rotationY || 0;
  const box = new THREE.Box3().setFromObject(mesh);
  const size = box.getSize(new THREE.Vector3());
  const height = size.y || 1;
  const footprint = Math.max(size.x || 1, size.z || 1);
  const heightScale = placement.height / height;
  const footprintScale = placement.footprint ? placement.footprint / footprint : heightScale;
  const scale = Math.min(heightScale, footprintScale);
  mesh.scale.multiplyScalar(scale);
  const scaledBox = new THREE.Box3().setFromObject(mesh);
  mesh.position.set(
    placement.x - (scaledBox.min.x + scaledBox.max.x) / 2,
    placement.y - scaledBox.min.y,
    placement.z - (scaledBox.min.z + scaledBox.max.z) / 2
  );
}

function tintGeneratedPropMaterial(mesh, id) {
  const palette = PROP_SHADER_PALETTES[id];
  if (!palette) return;
  if (hasAuthoredMaterial(mesh.material)) {
    mesh.material = preserveAuthoredMaterial(mesh.material);
    return;
  }
  // Tripo `texture:false/pbr:false` GLB 는 NORMAL attribute 도 빠진 채 export 됨
  // (gltf-transform inspect 로 확인). normal 없으면 PBR lighting 0 → 검정.
  // SSoT: three.js forum — black-GLB 1순위 원인이 missing vertex normals.
  // 1) computeVertexNormals 로 NORMAL attribute 생성 (indexed BufferGeometry OK).
  // 2) 그래도 implementation 차이로 lighting 0 일 수 있어 emissive 로 색 보장.
  if (mesh.geometry && !mesh.geometry.attributes?.normal && mesh.geometry.computeVertexNormals) {
    try { mesh.geometry.computeVertexNormals(); } catch {}
  }
  const material = new THREE.MeshStandardMaterial({
    color: palette.low,
    roughness: 0.86,
    metalness: 0.02,
    emissive: new THREE.Color(palette.low),
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
    flatShading: true
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLowColor = { value: new THREE.Color(palette.low) };
    shader.uniforms.uHighColor = { value: new THREE.Color(palette.high) };
    shader.uniforms.uSplitY = { value: palette.split };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vWorldY;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWorldY = (modelMatrix * vec4(transformed, 1.0)).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec3 uLowColor;\nuniform vec3 uHighColor;\nuniform float uSplitY;\nvarying float vWorldY;"
      )
      .replace(
        "vec4 diffuseColor = vec4( diffuse, opacity );",
        "float propMix = smoothstep(uSplitY - 0.12, uSplitY + 0.12, vWorldY);\nvec3 propColor = mix(uLowColor, uHighColor, propMix);\nvec4 diffuseColor = vec4(propColor, opacity);"
      );
  };
  material.userData.generatedPropShader = { id, ...palette };
  mesh.material = material;
}

function hasAuthoredMaterial(material) {
  if (Array.isArray(material)) return material.some(hasAuthoredMaterial);
  if (!material) return false;
  const hasMap = Boolean(
    material.map || material.normalMap || material.roughnessMap || material.metalnessMap || material.emissiveMap,
  );
  if (!hasMap) return false;
  const c = material.color;
  if (c && c.r + c.g + c.b < 0.15) return false;
  return true;
}

function preserveAuthoredMaterial(material) {
  if (Array.isArray(material)) return material.map(preserveAuthoredMaterial);
  if (!material?.clone) return material;
  const next = material.clone();
  if ("roughness" in next) next.roughness = Math.min(Math.max(next.roughness ?? 0.72, 0.58), 0.88);
  if ("metalness" in next) next.metalness = Math.min(next.metalness ?? 0.04, 0.08);
  next.userData = { ...next.userData, generatedPropMaterial: "preserved-authored-pbr" };
  return next;
}

function buildCharacters(runtime) {
  const { config, state, scene } = runtime;
  const chars = config.characters.length ? config.characters : DEFAULT_CHARACTER_IDS.map((id) => ({ id, name: id }));
  chars.forEach((character, index) => {
    const manifest = state.manifests.sprite[character.id] || {};
    const spriteInfo = normalizeSpriteManifest(manifest, { id: character.id, base: character.image });
    const atlasUrl = resolveSpriteSheetUrl(spriteInfo, character.manifest);
    const baseUrl = resolveRuntimeAssetUrl(spriteInfo.base || character.image, manifestUrlBase(character.manifest));
    const animated = isAtlasSprite(spriteInfo);
    const billboard = makeBillboardTexture(animated ? atlasUrl : baseUrl, character.name || character.id, spriteInfo);
    const texture = billboard.texture;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(material);
    const angle = (index / chars.length) * Math.PI * 2;
    sprite.position.set(Math.cos(angle) * 4.2, 1.05, Math.sin(angle) * 2.8);
    sprite.scale.set(1.25, 1.25, 1);
    scene.add(sprite);
    const startsWalking = index === 2;
    const now = performance.now();
    const actor = {
      id: character.id,
      name: character.name || character.id,
      sprite,
      billboard,
      spriteInfo,
      animated,
      state: index === 0 ? "idle" : "idle",
      frameIndex: 0,
      frameTick: 0,
      facingX: 1,
      baseX: sprite.position.x,
      baseZ: sprite.position.z,
      baseY: sprite.position.y,
      behavior: startsWalking ? "run" : "idle",
      behaviorUntil: startsWalking ? now + 1800 : 0,
      nextBehaviorAt: startsWalking ? now + 2200 : now + 600 + index * 160,
      talkUntil: 0,
      targetX: startsWalking ? sprite.position.x + 0.9 : sprite.position.x,
      targetZ: startsWalking ? sprite.position.z - 0.35 : sprite.position.z,
      wanderPhase: index * 0.53
    };
    runtime.actors.set(character.id, actor);
    runtime.interactables.push({ id: character.id, name: actor.name, object: sprite, type: "npc" });
    state.sprites[character.id] = actorDebug(actor);
    state.characters.visibleIds.push(character.id);
    (animated ? state.characters.animatedIds : state.characters.staticIds).push(character.id);
  });
}

function makeBillboardTexture(src, label, spriteInfo) {
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const state = {
    texture,
    ctx,
    image: null,
    loaded: false,
    lastFrameKey: "",
    lastFrame: null,
    source: src || "",
    frameBounds: new Map(),
    draw
  };
  const drawFallback = () => {
    ctx.clearRect(0, 0, 192, 192);
    ctx.fillStyle = "#e7f0ff";
    ctx.beginPath();
    ctx.ellipse(96, 86, 48, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#253247";
    ctx.font = "700 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label.slice(0, 2).toUpperCase(), 96, 104);
    texture.needsUpdate = true;
  };
  if (!src) {
    drawFallback();
    return state;
  }
  const image = new Image();
  state.image = image;
  image.crossOrigin = "anonymous";
  image.onload = () => {
    state.loaded = true;
    draw("idle", 0, false);
  };
  image.onerror = drawFallback;
  image.src = src;
  drawFallback();
  return state;

  function draw(actorState, elapsedMs, flipX = false) {
    if (!state.loaded) return;
    const frame = isAtlasSprite(spriteInfo) ? getSpriteFrame(spriteInfo, actorState, elapsedMs) : null;
    const key = frame ? `${frame.stateName}:${frame.frameIndex}:${flipX ? "L" : "R"}` : `static:${flipX ? "L" : "R"}`;
    if (key === state.lastFrameKey) return;
    state.lastFrameKey = key;
    state.lastFrame = frame;
    ctx.clearRect(0, 0, 192, 192);
    if (frame) {
      drawFrameContained(ctx, image, frame, spriteInfo, state.frameBounds, flipX);
    } else {
      drawImageContained(ctx, image, 16, 8, 160, 168, null, flipX);
    }
    texture.needsUpdate = true;
  }
}

function drawFrameContained(ctx, image, frame, spriteInfo, boundsCache, flipX = false) {
  const boundsKey = "__absolute_cell__";
  let bounds = boundsCache.get(boundsKey);
  if (!bounds) {
    bounds = insetLocalBounds(frame);
    boundsCache.set(boundsKey, bounds);
  }
  drawImageContained(ctx, image, 14, 8, 164, 172, {
    sx: frame.x + bounds.x,
    sy: frame.y + bounds.y,
    sw: bounds.width,
    sh: bounds.height
  }, flipX);
}

function detectStateLocalAlphaBounds(frame, spriteInfo, image) {
  const state = spriteInfo.states[frame.stateName] || spriteInfo.states.idle || {};
  const frames = Math.max(1, Number(state.frames || 1));
  const row = Number(state.row || 0);
  let union = null;
  for (let frameIndex = 0; frameIndex < frames; frameIndex += 1) {
    const cell = {
      x: frameIndex * spriteInfo.frameWidth,
      y: row * spriteInfo.frameHeight,
      width: spriteInfo.frameWidth,
      height: spriteInfo.frameHeight
    };
    const local = detectCellLocalAlphaBounds(cell, image);
    if (!local) continue;
    union = union
      ? {
          x: Math.min(union.x, local.x),
          y: Math.min(union.y, local.y),
          maxX: Math.max(union.maxX, local.x + local.width),
          maxY: Math.max(union.maxY, local.y + local.height)
        }
      : {
          x: local.x,
          y: local.y,
          maxX: local.x + local.width,
          maxY: local.y + local.height
        };
  }
  if (!union) return null;
  return {
    x: union.x,
    y: union.y,
    width: union.maxX - union.x,
    height: union.maxY - union.y
  };
}

function detectCellLocalAlphaBounds(frame, image) {
  const inset = Math.min(SPRITE_CELL_INSET_PX, Math.floor(frame.width / 4), Math.floor(frame.height / 4));
  const sample = {
    x: frame.x + inset,
    y: frame.y + inset,
    width: frame.width - inset * 2,
    height: frame.height - inset * 2
  };
  const scratch = document.createElement("canvas");
  scratch.width = sample.width;
  scratch.height = sample.height;
  const scratchCtx = scratch.getContext("2d", { willReadFrequently: true });
  scratchCtx.drawImage(image, sample.x, sample.y, sample.width, sample.height, 0, 0, sample.width, sample.height);
  const pixels = scratchCtx.getImageData(0, 0, sample.width, sample.height).data;
  let minX = sample.width;
  let minY = sample.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < sample.height; y += 1) {
    for (let x = 0; x < sample.width; x += 1) {
      if (pixels[(y * sample.width + x) * 4 + 3] > 8) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return {
    x: inset + minX,
    y: inset + minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1
  };
}

function insetLocalBounds(frame) {
  const inset = Math.min(SPRITE_CELL_INSET_PX, Math.floor(frame.width / 4), Math.floor(frame.height / 4));
  return {
    x: inset,
    y: inset,
    width: frame.width - inset * 2,
    height: frame.height - inset * 2
  };
}

function drawImageContained(ctx, image, dx, dy, dw, dh, source = null, flipX = false) {
  const sx = source?.sx ?? 0;
  const sy = source?.sy ?? 0;
  const sw = source?.sw ?? image.naturalWidth ?? image.width;
  const sh = source?.sh ?? image.naturalHeight ?? image.height;
  const scale = Math.min(dw / sw, dh / sh);
  const width = sw * scale;
  const height = sh * scale;
  const x = dx + (dw - width) / 2;
  const y = dy + (dh - height) / 2;
  if (flipX) {
    ctx.save();
    ctx.translate(x + width / 2, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(image, sx, sy, sw, sh, -width / 2, y, width, height);
    ctx.restore();
  } else {
    ctx.drawImage(image, sx, sy, sw, sh, x, y, width, height);
  }
}

function bindInput(runtime) {
  const keydown = (event) => {
    runtime.keys.add(event.key.toLowerCase());
    runtime.state.input.keys = [...runtime.keys];
    if (event.key.toLowerCase() === "f") interact(runtime);
    if (event.code === "Space") {
      event.preventDefault();
      triggerPlayerJump(runtime);
    }
    if (event.key === "Escape") closeDialogue(runtime);
  };
  const keyup = (event) => {
    runtime.keys.delete(event.key.toLowerCase());
    runtime.state.input.keys = [...runtime.keys];
  };
  window.addEventListener("keydown", keydown);
  window.addEventListener("keyup", keyup);
  window.addEventListener("resize", () => {
    runtime.camera.aspect = window.innerWidth / window.innerHeight;
    runtime.camera.updateProjectionMatrix();
    runtime.renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function tick(runtime) {
  const nowMs = performance.now();
  const dt = Math.min(runtime.clock.getDelta(), 0.05);
  updatePlayer(runtime, dt);
  updateActors(runtime, dt, nowMs);
  updateJumpEffects(runtime, dt);
  updateNearest(runtime);
  updateCampfireSound(runtime);
  updateWaterAndBoats(runtime, nowMs / 1000);
  runtime.renderer.render(runtime.scene, runtime.camera);
  runtime.frameHandle = requestAnimationFrame(() => tick(runtime));
}

function updateWaterAndBoats(runtime, time) {
  runtime.state.world.boatMotionCount = runtime.water.boats.size;
  for (const boat of runtime.water.boats) {
    const motion = boat.userData.boatMotion;
    if (!motion) continue;
    boat.position.y = motion.baseY + Math.sin(time * 1.2 + motion.phase) * 0.07;
    boat.rotation.x = motion.baseRotationX + Math.sin(time * 1.65 + motion.phase) * 0.035;
    boat.rotation.z = motion.baseRotationZ + Math.sin(time * 1.05 + motion.phase * 0.7) * 0.06;
  }
}

function updatePlayer(runtime, dt) {
  const actor = runtime.actors.get("sukuma") || [...runtime.actors.values()][0];
  if (!actor) return;
  const now = performance.now();
  const speed = 3.2;
  let dx = 0;
  let dz = 0;
  if (runtime.keys.has("w") || runtime.keys.has("arrowup")) dz -= 1;
  if (runtime.keys.has("s") || runtime.keys.has("arrowdown")) dz += 1;
  if (runtime.keys.has("a") || runtime.keys.has("arrowleft")) dx -= 1;
  if (runtime.keys.has("d") || runtime.keys.has("arrowright")) dx += 1;
  const moving = dx || dz;
  if (moving) {
    const length = Math.hypot(dx, dz) || 1;
    actor.sprite.position.x += (dx / length) * speed * dt;
    actor.sprite.position.z += (dz / length) * speed * dt;
    if (Math.abs(dx) > 0.01) actor.facingX = dx < 0 ? -1 : 1;
    actor.state = "run";
  } else {
    actor.state = "idle";
  }
  const jumping = actor.jumpUntil && now < actor.jumpUntil;
  if (jumping) {
    const progress = 1 - ((actor.jumpUntil - now) / actor.jumpDuration);
    actor.sprite.position.y = actor.baseY + Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI) * 0.58;
    actor.state = "jump";
  } else {
    actor.jumpUntil = 0;
    actor.sprite.position.y = actor.baseY;
  }
  updateFootstepSound(runtime, Boolean(moving));
  runtime.state.player.x = actor.sprite.position.x;
  runtime.state.player.z = actor.sprite.position.z;
  runtime.state.player.y = actor.sprite.position.y;
  runtime.state.player.jumping = Boolean(jumping);
}

function triggerPlayerJump(runtime) {
  if (runtime.state.phase !== "game") return;
  const actor = runtime.actors.get("sukuma") || [...runtime.actors.values()][0];
  if (!actor) return;
  const now = performance.now();
  if (actor.jumpUntil && now < actor.jumpUntil - 160) return;
  actor.jumpDuration = 620;
  actor.jumpUntil = now + actor.jumpDuration;
  actor.state = "jump";
  runtime.state.player.jumpCount += 1;
  spawnJumpEffect(runtime, actor.sprite.position);
  playJumpSound(runtime);
}

function spawnJumpEffect(runtime, position) {
  const geometry = new THREE.RingGeometry(0.18, 0.34, 24);
  const material = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.5,
    depthWrite: false
  });
  const ring = new THREE.Mesh(geometry, material);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(position.x, 0.08, position.z);
  ring.userData.life = 0;
  ring.userData.maxLife = 0.42;
  runtime.scene.add(ring);
  runtime.effects.push(ring);
  runtime.state.player.jumpEffectCount += 1;
}

function updateJumpEffects(runtime, dt) {
  runtime.effects = runtime.effects.filter((effect) => {
    effect.userData.life += dt;
    const progress = Math.min(1, effect.userData.life / effect.userData.maxLife);
    effect.scale.setScalar(1 + progress * 1.7);
    effect.material.opacity = Math.max(0, 0.5 * (1 - progress));
    if (progress >= 1) {
      runtime.scene.remove(effect);
      effect.geometry?.dispose?.();
      effect.material?.dispose?.();
      return false;
    }
    return true;
  });
}

function updateActors(runtime, dt, nowMs) {
  const time = nowMs / 1000;
  for (const actor of runtime.actors.values()) {
    if (actor.id !== "sukuma") {
      updateNpcBehavior(actor, dt, nowMs, time);
    }
    actor.frameTick += 1;
    const maxFrame = actor.state === "run" ? 6 : 4;
    actor.frameIndex = Math.floor(actor.frameTick / 10) % maxFrame;
    actor.billboard?.draw?.(actor.state, performance.now(), actor.facingX < 0);
    runtime.state.sprites[actor.id] = actorDebug(actor);
  }
}

function updateNpcBehavior(actor, dt, nowMs, time) {
  if (actor.talkUntil && nowMs < actor.talkUntil) {
    actor.state = "talk";
    actor.sprite.position.y = actor.baseY;
    return;
  }
  if (actor.talkUntil && nowMs >= actor.talkUntil) {
    actor.talkUntil = 0;
    actor.behavior = "idle";
    actor.behaviorUntil = nowMs + 700;
    actor.nextBehaviorAt = nowMs + 900 + seededUnit(actor.id, 7) * 900;
  }
  if (nowMs >= actor.nextBehaviorAt || nowMs >= actor.behaviorUntil) {
    chooseNpcBehavior(actor, nowMs);
  }

  if (actor.behavior === "run") {
    const previousX = actor.sprite.position.x;
    const dx = actor.targetX - actor.sprite.position.x;
    const dz = actor.targetZ - actor.sprite.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.04) {
      actor.behaviorUntil = 0;
      actor.state = "idle";
    } else {
      const speed = 0.75;
      actor.sprite.position.x += (dx / distance) * speed * dt;
      actor.sprite.position.z += (dz / distance) * speed * dt;
      const deltaX = actor.sprite.position.x - previousX;
      if (Math.abs(deltaX) > 0.002) actor.facingX = deltaX < 0 ? -1 : 1;
      actor.state = "run";
    }
    actor.sprite.position.y = actor.baseY;
    return;
  }

  if (actor.behavior === "jump") {
    actor.state = "jump";
    actor.sprite.position.y = actor.baseY + Math.abs(Math.sin(time * 7 + actor.wanderPhase)) * 0.28;
    return;
  }

  if (actor.behavior === "talk") {
    actor.state = "talk";
    actor.sprite.position.y = actor.baseY;
    return;
  }

  actor.state = "idle";
  actor.sprite.position.y = actor.baseY;
}

function chooseNpcBehavior(actor, nowMs) {
  const seed = seededUnit(actor.id, Math.floor(nowMs / 1000));
  if (seed > 0.72) {
    actor.behavior = "run";
    actor.targetX = actor.baseX + (seededUnit(actor.id, Math.floor(nowMs / 1300) + 11) - 0.5) * 1.8;
    actor.targetZ = actor.baseZ + (seededUnit(actor.id, Math.floor(nowMs / 1500) + 17) - 0.5) * 1.2;
    actor.behaviorUntil = nowMs + 1800;
  } else if (seed > 0.5) {
    actor.behavior = "jump";
    actor.behaviorUntil = nowMs + 900;
  } else if (seed > 0.38) {
    actor.behavior = "talk";
    actor.behaviorUntil = nowMs + 1200;
  } else {
    actor.behavior = "idle";
    actor.behaviorUntil = nowMs + 1500;
  }
  actor.nextBehaviorAt = actor.behaviorUntil + 400 + seededUnit(actor.id, Math.floor(nowMs / 777) + 23) * 1200;
}

function seededUnit(id, salt) {
  let hash = 2166136261;
  const text = `${id}:${salt}`;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10000) / 10000;
}

function updateNearest(runtime) {
  const player = runtime.actors.get("sukuma") || [...runtime.actors.values()][0];
  if (!player) return;
  let nearest = null;
  let dist = Infinity;
  let nearestPriority = null;
  let priorityDist = Infinity;
  for (const item of runtime.interactables) {
    if (item.object === player.sprite) continue;
    const d = player.sprite.position.distanceTo(item.object.position);
    const action = runtime.config.interactions?.[item.id];
    if (action?.qrCode && d < priorityDist) {
      nearestPriority = item;
      priorityDist = d;
    }
    if (d < dist) {
      nearest = item;
      dist = d;
    }
  }
  if (nearestPriority) {
    nearest = nearestPriority;
    dist = priorityDist;
  }
  runtime.state.nearestId = nearest?.id || null;
  const hint = runtime.root.querySelector(".tgs-hint");
  if (hint) {
    hint.hidden = !nearest || dist > 3.2;
    hint.textContent = nearest ? `F ${nearest.name}` : "F";
  }
}

function interact(runtime) {
  const nearest = runtime.interactables.find((item) => item.id === runtime.state.nearestId);
  if (!nearest) return;
  const action = resolveInteraction(runtime, nearest);
  const { name, text, source } = resolveDialogue(runtime, nearest, action);
  runtime.state.dialogueOpen = true;
  runtime.state.dialogueTargetId = nearest.id;
  runtime.state.dialogueSource = source;
  runtime.state.lastDialogueName = name;
  runtime.state.lastDialogueText = text;
  runtime.state.lastInteractionAction = action?.url ? "link" : "dialogue";
  runtime.state.lastInteractionLink = action?.url || null;
  runtime.state.lastInteractionQr = action?.qrCode || null;
  runtime.state.lastInteraction = nearest.id;
  const actor = runtime.actors.get(nearest.id);
  if (actor) {
    actor.state = "talk";
    actor.behavior = "talk";
    actor.talkUntil = performance.now() + 2800;
  }
  playInteractionVoice(runtime, nearest.id);
  const box = runtime.root.querySelector(".tgs-dialogue");
  if (box) {
    box.hidden = false;
    box.querySelector("strong").textContent = name;
    box.querySelector("p").textContent = text;
    const link = box.querySelector(".tgs-dialogue-link");
    if (link) {
      link.hidden = !action?.url;
      link.href = action?.url || "#";
      link.textContent = action?.label ? `${action.label} 열기` : "링크 열기";
    }
  }
  updateQrOverlay(runtime, action);
}

function closeDialogue(runtime) {
  runtime.state.dialogueOpen = false;
  runtime.state.dialogueTargetId = null;
  runtime.state.dialogueSource = null;
  runtime.state.lastInteractionAction = null;
  runtime.state.lastInteractionLink = null;
  runtime.state.lastInteractionQr = null;
  for (const actor of runtime.actors.values()) {
    if (actor.state === "talk") {
      actor.talkUntil = 0;
      actor.behavior = "idle";
      actor.behaviorUntil = 0;
    }
  }
  const box = runtime.root.querySelector(".tgs-dialogue");
  if (box) {
    box.hidden = true;
    const link = box.querySelector(".tgs-dialogue-link");
    if (link) link.hidden = true;
  }
  hideQrOverlay(runtime);
}

function updateQrOverlay(runtime, action) {
  const modal = runtime.root.querySelector("[data-qr-modal]");
  if (!modal) return;
  const qrCode = action?.qrCode || null;
  if (!qrCode) {
    hideQrOverlay(runtime);
    return;
  }
  const img = modal.querySelector("img");
  const title = modal.querySelector("strong");
  const caption = modal.querySelector("span");
  const link = modal.querySelector("a");
  if (img) {
    img.src = qrCode;
    img.alt = action?.qrAlt || `${action?.label || "link"} QR code`;
  }
  if (title) title.textContent = action?.qrTitle || action?.label || "QR 코드";
  if (caption) caption.textContent = action?.qrCaption || action?.url || "";
  if (link) {
    link.href = action?.url || qrCode;
    link.textContent = action?.label || action?.url || "열기";
  }
  modal.hidden = false;
  runtime.state.lastInteractionQr = qrCode;
}

function hideQrOverlay(runtime) {
  const modal = runtime.root.querySelector("[data-qr-modal]");
  if (modal) modal.hidden = true;
}

function resolveInteraction(runtime, item) {
  return runtime.config.interactions?.[item.id] || null;
}

function resolveDialogue(runtime, item, action = null) {
  const generated = runtime.state.manifests.dialogueKo?.[item.id];
  const fallback = runtime.config.dialogue[item.id];
  const dialogue = generated || fallback;
  const source = generated ? "generated" : fallback ? "config-fallback" : "built-in-fallback";
  if (action?.text || action?.name) {
    return { name: action.name || item.name, text: action.text || "", source: action.source || "interaction-link" };
  }
  if (Array.isArray(dialogue)) return { name: dialogue[0] || item.name, text: dialogue[1] || "", source };
  if (dialogue?.name || dialogue?.text) return { name: dialogue.name || item.name, text: dialogue.text || "", source };
  if (item.type === "prop") return { name: item.name, text: `${item.name}도 generated asset과 runtime failover를 분리해서 보고합니다.`, source };
  return { name: item.name, text: "dispatch가 연결되면 나는 바로 대화할 수 있어.", source };
}

function actorDebug(actor) {
  return {
    state: actor.state,
    frameIndex: actor.frameIndex,
    frameTick: actor.frameTick,
    facingX: actor.facingX,
    flipX: actor.facingX < 0,
    behavior: actor.behavior,
    talkUntil: actor.talkUntil,
    x: actor.sprite.position.x,
    z: actor.sprite.position.z,
    degradedStatic: !actor.animated,
    animated: actor.animated,
    source: actor.billboard?.source || "",
    frame: actor.billboard?.lastFrame || null
  };
}

function resolveRuntimeAssetUrl(value, base = "") {
  if (!value) return "";
  if (/^(https?:|data:|blob:|\/)/.test(value)) return value;
  const generatedIndex = value.indexOf("/assets/generated/");
  if (generatedIndex >= 0) return value.slice(generatedIndex);
  if (base) {
    try {
      return new URL(value, base).toString();
    } catch {
      return `${base.replace(/\/?$/, "/")}${value.replace(/^\/+/, "")}`;
    }
  }
  return `/${value.replace(/^\/+/, "")}`;
}

function manifestUrlBase(manifestUrl) {
  if (!manifestUrl) return "";
  try {
    return new URL(".", manifestUrl).toString();
  } catch {
    return manifestUrl.replace(/[^/]+$/, "");
  }
}

function propName(id) {
  return {
    tree: "나무",
    house: "집",
    grass: "풀",
    flower: "꽃",
    boat: "배",
    dock: "부두",
    log: "통나무",
    campfire: "모닥불"
  }[id] || id;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
