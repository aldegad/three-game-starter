#!/usr/bin/env node
import { chromium } from "playwright";
import fs from "node:fs";

const url = process.env.SMOKE_URL || "http://127.0.0.1:5173/";
fs.mkdirSync("docs/qa/videos", { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: "docs/qa/videos" } });

try {
  await page.goto(url, { waitUntil: "networkidle" });
  if ((await page.title()) !== "쿠마파이어") throw new Error(`browser title mismatch: ${await page.title()}`);
  await page.screenshot({ path: "docs/qa/boot.png", fullPage: true });
  await page.click("[data-phase='boot']");
  await page.waitForSelector("[data-phase='title']");
  await page.screenshot({ path: "docs/qa/title.png", fullPage: true });
  await page.click(".tgs-start");
  await page.waitForSelector("[data-phase='game']");
  await page.keyboard.down("d");
  await page.waitForTimeout(450);
  const footstepDuringRun = await page.evaluate(() => ({
    playing: window.__THREE_GAME_STARTER_DEBUG__.audio?.footstepPlaying,
    source: window.__THREE_GAME_STARTER_DEBUG__.audio?.footstepSource
  }));
  await page.keyboard.up("d");
  const facingRight = await page.evaluate(() => window.__THREE_GAME_STARTER_DEBUG__.sprites?.sukuma?.facingX);
  await page.keyboard.down("a");
  await page.waitForTimeout(450);
  await page.keyboard.up("a");
  const facingLeft = await page.evaluate(() => window.__THREE_GAME_STARTER_DEBUG__.sprites?.sukuma?.facingX);
  const jumpBefore = await page.evaluate(() => ({
    count: window.__THREE_GAME_STARTER_DEBUG__.player?.jumpCount || 0,
    effects: window.__THREE_GAME_STARTER_DEBUG__.player?.jumpEffectCount || 0
  }));
  await page.keyboard.press("Space");
  await page.waitForTimeout(360);
  const jumpDuring = await page.evaluate(() => ({
    y: window.__THREE_GAME_STARTER_DEBUG__.player?.y || 0,
    jumping: window.__THREE_GAME_STARTER_DEBUG__.player?.jumping,
    count: window.__THREE_GAME_STARTER_DEBUG__.player?.jumpCount || 0,
    effects: window.__THREE_GAME_STARTER_DEBUG__.player?.jumpEffectCount || 0,
    played: window.__THREE_GAME_STARTER_DEBUG__.audio?.jumpPlayed,
    requested: window.__THREE_GAME_STARTER_DEBUG__.audio?.jumpPlayRequested,
    source: window.__THREE_GAME_STARTER_DEBUG__.audio?.jumpSource
  }));
  await page.keyboard.press("f");
  await page.waitForTimeout(250);
  const interactionTarget = await page.evaluate(() => window.__THREE_GAME_STARTER_DEBUG__.lastInteraction);
  await page.waitForTimeout(3100);
  const postTalkState = await page.evaluate((id) => window.__THREE_GAME_STARTER_DEBUG__.sprites?.[id]?.state, interactionTarget);
  await page.screenshot({ path: "docs/qa/game-after-f.png", fullPage: true });
  const debug = await page.evaluate(() => window.__THREE_GAME_STARTER_DEBUG__);
  if (!debug || debug.phase !== "game") throw new Error("game debug state missing");
  if (debug.boot?.bgmPlaying) throw new Error("boot splash played reference BGM");
  if (!debug.player || Math.abs(debug.player.x) < 0.01) throw new Error("WASD did not move player");
  if (!(facingRight > 0 && facingLeft < 0)) throw new Error(`sprite facing did not flip left/right: ${facingRight} -> ${facingLeft}`);
  if (jumpDuring.count <= jumpBefore.count || jumpDuring.effects <= jumpBefore.effects || !jumpDuring.jumping || jumpDuring.y <= 1.06) {
    throw new Error(`Space jump did not move/effect: ${JSON.stringify(jumpDuring)}`);
  }
  if ((debug.characters?.visibleIds?.length || 0) !== 12) throw new Error("12 character roster missing");
  if ((debug.characters?.animatedIds?.length || 0) < 4) throw new Error("fewer than 4 animated sprite atlas characters");
  const playerSprite = debug.sprites?.sukuma || {};
  if (!String(playerSprite.source || "").includes("sprite-sheet-alpha.png")) {
    throw new Error("player is not consuming sprite-sheet-alpha.png");
  }
  if (playerSprite.frame?.width !== 256 || playerSprite.frame?.height !== 256) {
    throw new Error(`sprite atlas frame is not 256x256: ${JSON.stringify(playerSprite.frame)}`);
  }
  if ((debug.world?.generatedProps?.length || 0) < 3) throw new Error("fewer than 3 generated GLB props loaded");
  if ((debug.world?.treeInstances || 0) < 5) throw new Error(`fewer than 5 tree instances: ${debug.world?.treeInstances || 0}`);
  if ((debug.world?.flowerInstances || 0) < 8) throw new Error(`fewer than 8 flower instances: ${debug.world?.flowerInstances || 0}`);
  const linkTargets = await page.evaluate(() => ({
    house: window.__THREE_GAME_STARTER_DEBUG__.configInteractions?.house?.url,
    flower: window.__THREE_GAME_STARTER_DEBUG__.configInteractions?.flower?.url,
    boat: window.__THREE_GAME_STARTER_DEBUG__.configInteractions?.boat?.url,
    campfire: window.__THREE_GAME_STARTER_DEBUG__.configInteractions?.campfire?.url,
    campfireQr: window.__THREE_GAME_STARTER_DEBUG__.configInteractions?.campfire?.qrCode
  }));
  if (linkTargets.house !== "https://kumastudio.app/") throw new Error("house interaction link missing");
  if (linkTargets.flower !== "https://bori-farm.kumastudio.app/") throw new Error("flower interaction link missing");
  if (linkTargets.boat !== "https://sailing-sim-rpg.kumastudio.app/") throw new Error("boat interaction link missing");
  if (linkTargets.campfire !== "https://www.threads.com/@darkest_alex") throw new Error("campfire interaction link missing");
  if (!String(linkTargets.campfireQr || "").includes("/assets/starter/threads-darkest-alex-qr.svg")) {
    throw new Error("campfire Threads QR asset missing");
  }
  if (!debug.audio?.voiceoverPlayed || debug.audio?.lastVoiceLanguage !== "ja") {
    throw new Error("Japanese title voiceover was not played");
  }
  if (!debug.audio?.interactionVoicePlayed) throw new Error("F interaction voice was not played");
  if (postTalkState === "talk") throw new Error(`interaction target did not leave talk state: ${interactionTarget}`);
  if (debug.dialogueSource !== "generated") {
    throw new Error(`F interaction dialogue did not use generated dialogue-ko.json: ${debug.dialogueSource}`);
  }
  if (!debug.lastDialogueText || debug.lastDialogueText.includes("dispatch가 연결되면")) {
    throw new Error(`F interaction dialogue text looks like fallback: ${debug.lastDialogueText || ""}`);
  }
  if (!String(debug.audio?.lastInteractionVoiceSrc || "").includes("/assets/generated/voices/interactions/")) {
    throw new Error("F interaction voice did not use generated interaction mp3");
  }
  if (!String(debug.audio?.titleBgmSource || "").includes("/assets/generated/media/")) {
    throw new Error("title BGM did not come from generated media manifest");
  }
  if (!String(debug.audio?.gameBgmSource || "").includes("/assets/generated/media/")) {
    throw new Error("game BGM did not come from generated media manifest");
  }
  if (!footstepDuringRun.playing || !String(footstepDuringRun.source || "").includes("/assets/generated/media/")) {
    throw new Error("footstep SFX did not play from generated media while moving");
  }
  if (!String(jumpDuring.source || "").includes("/assets/generated/media/")) {
    throw new Error("jump SFX source did not come from generated media manifest");
  }
  if (!String(debug.audio?.campfireSource || "").includes("/assets/generated/media/")) {
    throw new Error("campfire SFX source did not come from generated media manifest");
  }
  if (debug.audio?.failovers?.length) {
    throw new Error(`unexpected audio failovers: ${debug.audio.failovers.join(", ")}`);
  }
  console.log("[three-game-starter] smoke PASS");
} finally {
  await browser.close();
}
