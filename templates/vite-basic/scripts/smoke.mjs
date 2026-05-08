#!/usr/bin/env node
import { chromium } from "playwright";
import fs from "node:fs";

const url = process.env.SMOKE_URL || "http://127.0.0.1:5173/";
fs.mkdirSync("docs/qa/videos", { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: "docs/qa/videos" } });

try {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.screenshot({ path: "docs/qa/boot.png", fullPage: true });
  await page.click("[data-phase='boot']");
  await page.waitForSelector("[data-phase='title']");
  await page.screenshot({ path: "docs/qa/title.png", fullPage: true });
  await page.click(".tgs-start");
  await page.waitForSelector("[data-phase='game']");
  await page.keyboard.down("d");
  await page.waitForTimeout(450);
  await page.keyboard.up("d");
  await page.keyboard.press("f");
  await page.waitForTimeout(250);
  await page.screenshot({ path: "docs/qa/game-after-f.png", fullPage: true });
  const debug = await page.evaluate(() => window.__THREE_GAME_STARTER_DEBUG__);
  if (!debug || debug.phase !== "game") throw new Error("game debug state missing");
  if (!debug.player || Math.abs(debug.player.x) < 0.01) throw new Error("WASD did not move player");
  if ((debug.characters?.visibleIds?.length || 0) !== 12) throw new Error("12 character roster missing");
  if ((debug.characters?.animatedIds?.length || 0) < 4) throw new Error("fewer than 4 animated sprite atlas characters");
  if ((debug.world?.generatedProps?.length || 0) < 3) throw new Error("fewer than 3 generated GLB props loaded");
  if (!debug.audio?.voiceoverPlayed || debug.audio?.lastVoiceLanguage !== "ja") {
    throw new Error("Japanese title voiceover was not played");
  }
  if (!debug.audio?.interactionVoicePlayed) throw new Error("F interaction voice was not played");
  if (!String(debug.audio?.titleBgmSource || "").includes("/assets/generated/media/")) {
    throw new Error("title BGM did not come from generated media manifest");
  }
  if (!String(debug.audio?.gameBgmSource || "").includes("/assets/generated/media/")) {
    throw new Error("game BGM did not come from generated media manifest");
  }
  console.log("[three-game-starter] smoke PASS");
} finally {
  await browser.close();
}
