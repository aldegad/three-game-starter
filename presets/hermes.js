export function createHermesPreset({ base = "" } = {}) {
  const asset = (path) => `${base}${path}`;
  const starterAsset = (path) => `${base}${path}`;
  const kumafireTitleStill = starterAsset("/assets/starter/kumafire-title-still.png");
  const threadsQr = starterAsset("/assets/starter/threads-darkest-alex-qr.svg");
  return {
    title: "KUMA STUDIO",
    subtitle: "dispatch fanout가 게임 월드까지 이어지는 라이브",
    cta: "스레드 @darkest_alex 팔로우!",
    interactions: {
      house: {
        label: "Kuma Studio",
        url: "https://kumastudio.app/",
        text: "집 문패에는 쿠마스튜디오가 적혀 있어요. 여기서 dispatch가 시작됩니다."
      },
      flower: {
        label: "Bori Farm",
        url: "https://bori-farm.kumastudio.app/",
        text: "꽃밭 너머에는 보리 농장이 있어요. 귀여운 자동화도 여기서 자랍니다."
      },
      boat: {
        label: "Sailing Sim RPG",
        url: "https://sailing-sim-rpg.kumastudio.app/",
        text: "배를 타면 항해 시뮬 RPG로 넘어갑니다. 물결 느낌은 여기서 이어져요."
      },
      campfire: {
        label: "Threads @darkest_alex",
        url: "https://www.threads.com/@darkest_alex",
        qrCode: threadsQr,
        qrTitle: "Threads @darkest_alex",
        qrCaption: "스캔하면 발표자의 제작 로그로 이동합니다.",
        text: "모닥불 앞에서는 오늘의 제작 로그를 스레드로 이어갑니다. QR도 화면 중앙에 띄워둘게요."
      }
    },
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
