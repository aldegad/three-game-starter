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
  console.log("[three-game-starter] smoke PASS");
} finally {
  await browser.close();
}
