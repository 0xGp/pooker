import { expect, test } from "@playwright/test";
import fixture from "@skill-arena/engine/fixtures/tetris-vectors.json" with { type: "json" };

test("browser replays every golden vector exactly like Node", async ({ page }) => {
  await page.goto("/selftest");
  const summary = page.getByTestId("selftest-summary");
  await expect(summary).not.toHaveAttribute("data-status", "running", { timeout: 60_000 });
  await expect(summary).toHaveAttribute("data-status", "pass");
  await expect(summary).toContainText(`${fixture.vectors.length} of ${fixture.vectors.length}`);
  for (const v of fixture.vectors) {
    await expect(page.locator("code", { hasText: v.expected.hash })).toBeVisible();
  }
});

test("a played run is recorded, replay-verified and saved", async ({ page }) => {
  await page.goto("/play/blockfall?seed=random");
  await page.getByRole("button", { name: "Start (Enter)" }).click();
  // Hard drop repeatedly in place until the stack tops out.
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Space");
    await page.waitForTimeout(30);
    if (await page.getByTestId("replay-verdict").isVisible()) break;
  }
  const verdict = page.getByTestId("replay-verdict");
  await expect(verdict).toBeVisible({ timeout: 30_000 });
  await expect(verdict).toContainText("Replay verified");

  await page.getByLabel("Name for the leaderboard").fill("E2E Player");
  await page.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByText(/^Saved\. You are #\d+/)).toBeVisible();

  await page.goto("/leaderboard");
  await page.getByRole("button", { name: "Random seeds" }).click();
  await expect(page.locator("tr.is-me").first()).toContainText("E2E Player");
});
