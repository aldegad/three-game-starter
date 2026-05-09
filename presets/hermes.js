export function createHermesPreset({ base = "" } = {}) {
  const asset = (path) => `${base}${path}`;
  const starterAsset = (path) => `${base}${path}`;
  const kumafireTitleStill = starterAsset("/assets/starter/kumafire-title-still.png");
  return {
    title: "KUMA STUDIO",
    subtitle: "dispatch fanout가 게임 월드까지 이어지는 라이브",
    cta: "스레드 @darkest_alex 팔로우!",
    debugKey: "__THREE_GAME_STARTER_DEBUG__",
    compatDebugKey: "__HERMES_DEBUG__",
    boot: {
      logo: asset("/assets/reused/boot/sukuma-logo.webp"),
      background: kumafireTitleStill,
      clickLabel: "CLICK SCREEN"
    },
    audio: {
      titleBgm: asset("/assets/generated/media/title-bgm.mp3"),
      gameBgm: asset("/assets/generated/media/game-bgm.mp3"),
      click: asset("/assets/reused/audio/se-click.mp3"),
      footstep: asset("/assets/generated/media/footstep-soft-grass.mp3"),
      jump: asset("/assets/generated/media/jump-soft-pop.mp3"),
      campfire: asset("/assets/generated/media/campfire-loop.mp3"),
      voiceover: asset("/assets/generated/voices/title/voiceover-ja.mp3"),
      voiceoverLanguage: "ja"
    },
    titleMedia: {
      still: kumafireTitleStill,
      video: asset("/assets/generated/media/kuma-studio-title.mp4")
    },
    manifests: {
      media: asset("/assets/generated/media/manifest.json"),
      dialogueKo: asset("/assets/generated/dialogue/dialogue-ko.json"),
      voices: asset("/assets/generated/voices/manifest.json"),
      props: [
        asset("/assets/generated/props/manifest.json"),
        asset("/assets/generated/props/tripo/manifest-shard-a.json"),
        asset("/assets/generated/props/tripo/manifest-shard-b.json"),
        asset("/assets/generated/props/tripo/manifest-shard-c.json"),
        asset("/assets/generated/props/tripo/manifest-shard-d.json"),
        asset("/assets/generated/props/tripo/manifest-shard-e.json"),
        asset("/assets/generated/props/tripo/manifest-shard-f.json")
      ]
    }
  };
}
