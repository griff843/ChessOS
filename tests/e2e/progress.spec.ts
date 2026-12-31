import { test, expect } from "../fixtures";
import { completeGeneratedSession } from "../play-session";

test.describe("Progress", () => {
  test("dashboard progress surfaces update after a completed session", async ({
    api,
    page,
  }) => {
    const sessionId = await completeGeneratedSession(api);
    // The dashboard reads saved reports, which the "Refresh" button rebuilds.
    await api.call("refreshInsights");

    await page.goto("/");
    await expect(page.locator("h1")).toHaveText("Dashboard");
    await expect(page.getByText("Progress Summary")).toBeVisible();
    await expect(page.getByText("Theme Trends")).toBeVisible();
    await expect(page.getByText("Improvement Report")).toBeVisible();
    await expect(page.locator(`a[href="/history/session/${sessionId}"]`).first()).toBeVisible();
  });
});
