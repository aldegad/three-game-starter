export function createKumaStudioBoot(options = {}) {
  const root = typeof options.root === "string" ? document.querySelector(options.root) : options.root;
  if (!root) throw new Error("createKumaStudioBoot requires a root element");

  const config = {
    title: options.title || "KUMA STUDIO",
    clickLabel: options.clickLabel || "CLICK SCREEN",
    logoUrl: options.logoUrl || "",
    backgroundUrl: options.backgroundUrl || "",
    muted: Boolean(options.muted),
    audio: options.audio || {},
    onEnter: options.onEnter || (() => {}),
    debug: options.debug || {}
  };

  const state = {
    phase: "boot",
    muted: config.muted,
    unlocked: false,
    bgmPlaying: false,
    clickPlayed: false,
    failovers: []
  };
  config.debug.boot = state;

  const api = {
    root,
    state,
    render,
    destroy,
    setMuted
  };

  render();
  return api;

  function render() {
    root.innerHTML = `
      <main class="ksb" data-kuma-studio-boot data-phase="boot">
        ${config.backgroundUrl ? `<img class="ksb-bg" src="${escapeHtml(config.backgroundUrl)}" alt="" />` : ""}
        <div class="ksb-vignette"></div>
        <div class="ksb-light" aria-hidden="true"></div>
        <section class="ksb-center">
          ${config.logoUrl ? `<img class="ksb-logo" src="${escapeHtml(config.logoUrl)}" alt="${escapeHtml(config.title)}" />` : ""}
          <h1>${escapeHtml(config.title)}</h1>
          <p>${escapeHtml(config.clickLabel)}</p>
        </section>
      </main>
    `;
    root.querySelector("[data-kuma-studio-boot]").addEventListener("click", enter, { once: true });
  }

  async function enter() {
    state.unlocked = true;
    const bgm = makeAudio(config.audio.bgm, true);
    const click = makeAudio(config.audio.click, false);
    try {
      if (bgm) {
        await bgm.play();
        state.bgmPlaying = true;
      }
    } catch {
      state.failovers.push("boot-bgm-play-blocked");
    }
    try {
      if (click) {
        click.currentTime = 0;
        await click.play();
        state.clickPlayed = true;
      }
    } catch {
      state.failovers.push("boot-click-se-play-blocked");
    }
    await config.onEnter({ state, bgm, click, setMuted });
  }

  function makeAudio(src, loop) {
    if (!src) return null;
    const audio = new Audio(src);
    audio.loop = loop;
    audio.preload = "auto";
    audio.volume = loop ? 0.32 : 0.76;
    audio.muted = state.muted;
    return audio;
  }

  function setMuted(next) {
    state.muted = Boolean(next);
  }

  function destroy() {
    root.innerHTML = "";
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
