// @vitest-environment jsdom
import { afterEach, it, expect, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  act,
} from "@testing-library/react";
import { Inspector } from "./Inspector";
import { sdk } from "../state/studio";
afterEach(cleanup);
it("reflects SDK selection and edits vector properties through the real reducer", async () => {
  await sdk.execute([{ type: "reset" }], { confirmed: true });
  render(<Inspector onDestructive={vi.fn()} onAdd={vi.fn()} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Cube 01" }));
  });
  const x = screen.getByRole("spinbutton", { name: "position X" });
  fireEvent.change(x, { target: { value: "-4" } });
  await act(async () => {
    fireEvent.blur(x);
  });
  expect(sdk.getState().scene.objects[0].position[0]).toBe(-4);
});
it("routes deletion to confirmation without directly mutating state", async () => {
  const confirmation = vi.fn();
  render(<Inspector onDestructive={confirmation} onAdd={vi.fn()} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Delete selected object" }),
  );
  expect(confirmation).toHaveBeenCalledWith([
    { type: "delete", targetId: "cube-1" },
  ]);
  expect(sdk.getState().scene.objects).toHaveLength(3);
});
