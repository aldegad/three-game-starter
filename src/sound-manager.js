export function createSoundManager(runtime) {
  return {
    unlock: () => unlockAudio(runtime),
    playVoiceover: () => playVoiceover(runtime),
    startGameBgm: () => startGameBgm(runtime),
    playInteractionVoice: (id) => playInteractionVoice(runtime, id),
    stopAll: () => stopAllAudio(runtime),
    toggleMute: () => toggleMute(runtime),
    updateFootstep: (moving) => updateFootstepSound(runtime, moving),
    playJump: () => playJumpSound(runtime),
    updateCampfire: (position) => updateCampfireSound(runtime, position)
  };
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

function updateCampfireSound(runtime, campfirePosition) {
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
  const distance = player.sprite.position.distanceTo(campfirePosition);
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
