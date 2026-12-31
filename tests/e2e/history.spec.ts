import { test, expect } from "../fixtures";
import { completeGeneratedSession } from "../play-session";

test.describe("History", () => {
  test("completed sessions appear in history and replay", async ({ api, page }) => {
    const sessionId = await completeGeneratedSession(api);

    await page.goto("/history");
    await expect(page.locator("h1")).toHaveText("History");
    await expect(page.locator(`a[href="/history/session/${sessionId}"]`).first()).toBeVisible();

    await page.goto(`/history/session/${sessionId}`);
    await expect(page.locator("h1")).toHaveText("Session Replay");
    await expect(page.getByText("Coaching Explanation")).toBeVisible();
    await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();
  });
});
