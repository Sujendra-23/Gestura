import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
try {
  const context = await browser.newContext({
    permissions: ["camera"],
    viewport: { width: 1440, height: 1050 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(process.env.GESTURA_URL ?? "http://127.0.0.1:5173");
  await page
    .getByRole("button", { name: "Enable camera", exact: true })
    .click();
  await page
    .getByTestId("inference-time")
    .filter({ hasText: "ms" })
    .waitFor({ timeout: 45000 });
  const result = await page.evaluate(async () => {
    const frames = [];
    let last = performance.now();
    await new Promise((resolve) => {
      function frame(now) {
        frames.push(now - last);
        last = now;
        if (frames.length === 120) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    frames.shift();
    const sorted = [...frames].sort((a, b) => a - b);
    return {
      sampleFrames: frames.length,
      meanFrameIntervalMs: frames.reduce((a, b) => a + b, 0) / frames.length,
      p95FrameIntervalMs: sorted[Math.floor(sorted.length * 0.95)],
      lastVisibleInferenceRoundTrip: document.querySelector(
        '[data-testid="inference-time"]',
      ).textContent,
      userAgent: navigator.userAgent,
      url: location.href,
    };
  });
  await page
    .getByRole("button", { name: "Disable camera", exact: true })
    .click();
  const output = {
    capturedAt: new Date().toISOString(),
    environment:
      process.env.GESTURA_MEASUREMENT_ENV ??
      "Headless Chromium, SwiftShader software WebGL, Vite development server, synthetic browser camera (no human hand)",
    ...result,
    pageErrors: errors,
  };
  await writeFile(
    new URL("../docs/performance.json", import.meta.url),
    JSON.stringify(output, null, 2) + "\n",
  );
  console.log(JSON.stringify(output, null, 2));
} finally {
  await browser.close();
}
