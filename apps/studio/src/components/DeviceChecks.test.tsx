// @vitest-environment jsdom
import { afterEach, it, expect, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { DeviceChecks } from "./DeviceChecks";
import { sdk } from "../state/studio";
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("requires both the matching gesture and correct scene action in a fresh window", async () => {
  await sdk.execute([{ type: "reset" }], { confirmed: true });
  render(<DeviceChecks />);
  fireEvent.click(screen.getByRole("button", { name: "Device checks" }));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Start swipe left" }));
  });
  await act(async () => {
    await sdk.execute([
      { type: "rotate", targetId: "cube-1", delta: [0, -Math.PI / 4, 0] },
    ]);
  });
  expect(screen.queryByLabelText("Swipe left result")).toBeNull();
  act(() =>
    sdk.events.emit("gesture", {
      gesture: "SWIPE_LEFT",
      confidence: 0.9,
      timestamp: Date.now(),
      phase: "start",
      position: { x: 0.3, y: 0.5 },
    }),
  );
  await act(async () => {
    await sdk.execute([
      { type: "rotate", targetId: "cube-1", delta: [0, Math.PI / 4, 0] },
    ]);
  });
  expect(screen.queryByLabelText("Swipe left result")).toBeNull();
  await act(async () => {
    await sdk.execute([
      { type: "rotate", targetId: "cube-1", delta: [0, -Math.PI / 4, 0] },
    ]);
  });
  expect(screen.getByLabelText("Swipe left result").textContent).toContain(
    "PASSED",
  );
});
it("does not pass a lighting check with no camera samples", async () => {
  vi.useFakeTimers();
  await sdk.execute([{ type: "reset" }], { confirmed: true });
  render(<DeviceChecks />);
  fireEvent.click(screen.getByRole("button", { name: "Device checks" }));
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Start dimmer lighting" }),
    );
  });
  act(() => vi.advanceTimersByTime(8000));
  expect(screen.getByLabelText("Dimmer lighting result").textContent).toContain(
    "FAILED",
  );
});
