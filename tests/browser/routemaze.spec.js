import { expect, test } from "@playwright/test";

async function waitForReady(page) {
  await expect(page.locator("#engine-state")).toHaveText("WASM · ready");
  await expect(page.locator("#stat-generation")).toHaveText("Complete", { timeout: 15_000 });
}

test("generates a maze and compares BFS with DFS", async ({ page }) => {
  const consoleErrors = [];
  page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  await page.goto("/");
  await page.locator("#speed").fill("5");
  await waitForReady(page);
  await expect(page.locator("canvas#maze")).toBeVisible();

  await page.locator("#size").selectOption("17x13");
  await waitForReady(page);
  await expect(page.locator("#stat-grid")).toHaveText("17 × 13");

  await page.locator("#algorithm").selectOption("2");
  await page.locator("#solve").click();
  await expect(page.locator("#status")).toContainText("BFS finished");
  const bfsRoute = await page.locator("#stat-route").textContent();
  expect(bfsRoute).toMatch(/^\d+ steps$/);

  await page.locator("#algorithm").selectOption("1");
  await page.locator("#solve").click();
  await expect(page.locator("#status")).toContainText("DFS finished");
  await expect(page.locator("#comparison")).toBeVisible();
  await expect(page.locator("#bfs-route")).toHaveText(bfsRoute);
  await expect(page.locator("#dfs-route")).toHaveText(bfsRoute);
  await expect(page.locator("#comparison")).toContainText("guarantees the shortest path");
  expect(consoleErrors).toEqual([]);
});

test("supports endpoint placement, reset, pause, keyboard controls, and refresh", async ({ page }) => {
  await page.goto("/");
  await page.locator("#speed").fill("5");
  await waitForReady(page);

  await page.getByLabel("Finish", { exact: true }).check();
  const canvas = page.locator("#maze");
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  await canvas.click({ position: { x: box.width * .5, y: box.height * .5 } });
  await expect(page.locator("#status")).toContainText("Finish moved");

  await page.keyboard.press("b");
  await expect(page.locator("#status")).toContainText("BFS finished");
  await page.keyboard.press("r");
  await expect(page.locator("#status")).toContainText("Search cleared");

  await page.locator("#speed").fill("1");
  await page.keyboard.press("g");
  await page.keyboard.press("Space");
  await expect(page.locator("#status")).toHaveText("Animation paused.");
  await page.keyboard.press("Space");
  await page.locator("#speed").fill("5");
  await waitForReady(page);

  await page.reload();
  await waitForReady(page);
});

test("keeps controls and canvas usable on a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#speed").fill("5");
  await waitForReady(page);
  await expect(page.locator("#generate")).toBeVisible();
  await expect(page.locator("#solve")).toBeVisible();
  await page.locator("#maze").scrollIntoViewIfNeeded();
  await expect(page.locator("#maze")).toBeInViewport();
  await page.screenshot({ path: "test-results/routemaze-mobile.png", fullPage: true });
});
