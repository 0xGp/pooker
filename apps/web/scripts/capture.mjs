// Captures review screenshots of the main screens. Usage: node scripts/capture.mjs <baseURL> <outDir>
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [base = "http://localhost:3100", out = ".impeccable/review"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
// Synthetic review data: names say "Sample" so a capture can never pass for real players.
const seedScores = [
  { id: "a", name: "Sample Mara", score: 48210, lines: 61, seed: `3fa29c01${"0".repeat(56)}`, challenge: "daily", hash: "00000001" },
  { id: "b", name: "Sample Ken", score: 39875, lines: 52, seed: `3fa29c01${"0".repeat(56)}`, challenge: "daily", hash: "00000002" },
  { id: "c", name: "You", score: 31040, lines: 44, seed: `3fa29c01${"0".repeat(56)}`, challenge: "daily", hash: "00000003" },
  { id: "d", name: "Sample Ivo", score: 22100, lines: 31, seed: `3fa29c01${"0".repeat(56)}`, challenge: "daily", hash: "00000004" },
  { id: "e", name: "Sample Ada", score: 17480, lines: 24, seed: `b71e0d55${"0".repeat(56)}`, challenge: "random", hash: "00000005" },
];

for (const [label, viewport] of [
  ["desktop", { width: 1440, height: 900 }],
  ["mobile", { width: 390, height: 844 }],
]) {
  const page = await browser.newPage({ viewport });
  await page.goto(`${base}/`);
  await page.evaluate((scores) => {
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    localStorage.setItem(
      "skill-arena:blockfall:scores:v1",
      JSON.stringify(scores.map((s) => ({ ...s, day, playedAt: d.toISOString() }))),
    );
    localStorage.setItem("skill-arena:player-name", "You");
  }, seedScores);
  for (const [name, path] of [
    ["lobby", "/"],
    ["leaderboard", "/leaderboard"],
    ["game", "/play/blockfall"],
    ["selftest", "/selftest"],
  ]) {
    await page.goto(`${base}${path}`);
    await page.waitForTimeout(700);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    if (scrollWidth > viewport.width) console.warn(`OVERFLOW ${name}-${label}: scrollWidth ${scrollWidth} > ${viewport.width}`);
    await page.screenshot({ path: `${out}/${name}-${label}.png`, fullPage: true });
  }
  if (label === "desktop") {
    await page.goto(`${base}/play/blockfall`);
    await page.getByRole("button", { name: "Start (Enter)" }).click();
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press(i % 3 === 0 ? "ArrowLeft" : i % 3 === 1 ? "ArrowRight" : "Space");
      await page.waitForTimeout(120);
    }
    await page.screenshot({ path: `${out}/game-playing-desktop.png`, fullPage: true });

    await page.goto(`${base}/play/blockfall?seed=random`);
    await page.getByRole("button", { name: "Start (Enter)" }).click();
    for (let i = 0; i < 80 && !(await page.getByTestId("replay-verdict").isVisible()); i++) {
      await page.keyboard.press("Space");
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/game-over-desktop.png`, fullPage: true });
  }
  await page.close();
}
await browser.close();
console.log(`screenshots written to ${out}`);
