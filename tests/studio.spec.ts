import { test, expect } from "@playwright/test";
test("studio renders and edits a scene without credentials", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Interaction playground" }),
  ).toBeVisible();
  await expect(page.locator("canvas").last()).toBeVisible();
  await page.getByRole("button", { name: "Cube 01", exact: true }).click();
  const command = page.getByRole("textbox", { name: "Command", exact: true });
  await command.fill("move it left and make it twice as big");
  await page.getByRole("button", { name: "Run command" }).click();
  await expect(
    page.getByRole("status", { name: "Command status" }),
  ).toContainText("2 operations completed");
  await expect(
    page.getByRole("spinbutton", { name: "position X", exact: true }),
  ).toHaveValue("-3");
  await expect(
    page.getByRole("spinbutton", { name: "scale X", exact: true }),
  ).toHaveValue("2");
  await command.fill("create a red sphere");
  await command.press("Enter");
  await expect(
    page.getByRole("button", { name: "Sphere 02", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("log", { name: "SDK events" })).toContainText(
    "actionCompleted",
  );
  await command.fill("delete it");
  await command.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Sphere 02", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Delete selected object" }).click();
  await page.getByRole("button", { name: "Confirm action" }).click();
  await expect(
    page.getByRole("button", { name: "Sphere 02", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Sphere 02", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "docs/studio-desktop.png", fullPage: true });
  expect(errors).toEqual([]);
});
test("provider errors fall back locally and ambiguity does not mutate", async ({
  page,
}) => {
  await page.route("**/api/interpret", (route) =>
    route.fulfill({ status: 503, body: "Unavailable" }),
  );
  await page.goto("/");
  await page
    .getByRole("combobox", { name: "Processing mode" })
    .selectOption("openai");
  const command = page.getByRole("textbox", { name: "Command", exact: true });
  await command.fill("create a blue cube");
  await command.press("Enter");
  await expect(
    page.getByRole("button", { name: "Cube 02", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Local engine", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Select (V)", exact: true }).click();
  await command.fill("fly to the moon");
  await command.press("Enter");
  await expect(
    page.getByRole("status", { name: "Command status" }),
  ).toContainText("couldn't interpret");
});
test("denied camera permissions show a usable error; mobile stays within viewport", async ({
  page,
  context,
}) => {
  await context.clearPermissions();
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        throw new DOMException("Permission denied", "NotAllowedError");
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Permission denied");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "docs/studio-mobile.png", fullPage: true });
});
test("real MediaPipe worker loads and processes synthetic webcam frames", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["camera"]);
  await page.goto("/");
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await expect(page.getByText("Loading hand model…")).toBeHidden({
    timeout: 45000,
  });
  await expect(
    page.getByRole("button", { name: "Disable camera", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByTestId("inference-time")).toContainText("ms", {
    timeout: 30000,
  });
  await page
    .getByRole("button", { name: "Disable camera", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Enable camera", exact: true }),
  ).toBeVisible();
});
test("OpenAI result is validated, executed and labeled accurately", async ({
  page,
}) => {
  await page.route("**/api/interpret", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        operations: [{ type: "color", targetId: "cube-1", color: "#739bc9" }],
        confidence: 0.95,
        clarification: null,
        requiresConfirmation: false,
        engine: "openai",
      }),
    }),
  );
  await page.goto("/");
  await page
    .getByRole("combobox", { name: "Processing mode" })
    .selectOption("openai");
  const command = page.getByRole("textbox", { name: "Command", exact: true });
  await command.fill("paint the cube the color of a clear sky");
  await command.press("Enter");
  await expect(page.getByText("OpenAI engine", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("status", { name: "Command status" }),
  ).toContainText("1 operation completed");
  await page.getByRole("button", { name: "Cube 01", exact: true }).click();
  await expect(page.getByLabel("Object color", { exact: true })).toHaveValue(
    "#739bc9",
  );
});
test("XR enters a stereo emulated session, renders frames and exits cleanly", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?xr=emulated");
  await expect(
    page.getByRole("button", { name: "Enter VR (emulated)", exact: true }),
  ).toBeEnabled({ timeout: 30000 });
  await page
    .getByRole("button", { name: "Enter VR (emulated)", exact: true })
    .click();
  await expect(page.getByRole("status", { name: "XR status" })).toContainText(
    "XR session active",
  );
  await expect(page.locator('canvas[data-xr-frames="2"]')).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByRole("log", { name: "SDK events" })).toContainText(
    "xrRendering",
  );
  await expect(page.getByRole("log", { name: "SDK events" })).toContainText(
    '"views":2',
  );
  await page.screenshot({ path: "docs/xr-emulated.png", fullPage: true });
  await page.getByRole("button", { name: "Exit VR", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Enter VR (emulated)", exact: true }),
  ).toBeEnabled();
  expect(errors).toEqual([]);
});
