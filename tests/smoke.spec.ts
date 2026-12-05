import { test, expect, type Page } from "@playwright/test";

/**
 * Loads the static export and asserts the page renders with zero console
 * errors, then exercises the match form against a mocked API so the test
 * doesn't depend on (or hit) the deployed backend.
 */

// The page pings the API on load to warm it up; mock that so tests stay offline.
test.beforeEach(async ({ page }) => {
  await page.route("**/ping", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ ok: true, timestamp: new Date().toISOString() }),
    });
  });
});

function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });

  page.on("pageerror", (error) => {
    errors.push(error.message);
  });

  return errors;
}

test("/ has no console errors", async ({ page }) => {
  const errors = collectConsoleErrors(page);

  await page.goto("/");
  await page.waitForLoadState("networkidle");

  await expect(
    page.getByRole("heading", { name: "Phone Numbers" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("loading the page warms up the API", async ({ page }) => {
  const ping = page.waitForRequest("**/ping");

  await page.goto("/");

  await ping;
});

test("submitting a phone number shows the match", async ({ page }) => {
  const errors = collectConsoleErrors(page);

  await page.route("**/match?value=*", async (route) => {
    const value = new URL(route.request().url()).searchParams.get("value");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ input: value, match: "1800 test me" }),
    });
  });

  await page.goto("/");
  const input = page.getByLabel("Phone number", { exact: true });
  await input.fill("1800837863");
  await expect(input).toHaveValue("1 (800) 837-863");
  await page.getByRole("button", { name: "Find my words" }).click();

  await expect(page.getByTestId("result")).toHaveText("1800 test me");
  expect(errors).toEqual([]);
});

test("the input formats as you type and accepts letters", async ({ page }) => {
  await page.goto("/");
  const input = page.getByLabel("Phone number", { exact: true });

  await input.pressSequentially("8008378630");
  await expect(input).toHaveValue("(800) 837-8630");

  // Backspace right after a separator deletes the digit before it.
  await input.press("End");
  for (let i = 0; i < 4; i++) {
    await input.press("ArrowLeft");
  }
  await input.press("Backspace");
  await expect(input).toHaveValue("(800) 838-630");

  await input.fill("1-800-FLOWERS");
  await expect(input).toHaveValue("1 (800) 356-9377");
});

test("the keypad enters digits and the request sends only digits", async ({
  page,
}) => {
  let requested: string | null = null;
  await page.route("**/match?value=*", async (route) => {
    requested = new URL(route.request().url()).searchParams.get("value");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ input: requested, match: "test" }),
    });
  });

  await page.goto("/");
  const keypad = page.getByRole("group", { name: "Keypad" });
  for (const key of ["8 TUV", "3 DEF", "7 PQRS", "8 TUV", "9 WXYZ"]) {
    await keypad.getByRole("button", { name: key, exact: true }).click();
  }
  await keypad.getByRole("button", { name: "Delete last digit" }).click();

  const input = page.getByLabel("Phone number", { exact: true });
  await expect(input).toHaveValue("(837) 8");

  await page.getByRole("button", { name: "Find my words" }).click();
  await expect(page.getByTestId("result")).toHaveText("test");
  expect(requested).toBe("8378");
});
