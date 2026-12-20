import { it, expect } from "vitest";
import { gestureAction } from "../services/gesture-actions";
import { applyOperations, initialScene, type GestureEvent } from "@gestura/sdk";
const event = (gesture: string): GestureEvent => ({
  gesture,
  phase: "start",
  timestamp: Date.now(),
  confidence: 0.9,
  position: { x: 0.5, y: 0.5 },
});
it("keeps selection when preparing an open hand for a swipe, then rotates the selected sphere", () => {
  let scene = initialScene();
  scene.selectedId = "sphere-1";
  expect(
    gestureAction(event("OPEN_PALM"), scene.selectedId, "swipe"),
  ).toBeNull();
  const action = gestureAction(event("SWIPE_LEFT"), scene.selectedId, "swipe");
  expect(action).toMatchObject({ type: "rotate", targetId: "sphere-1" });
  scene = applyOperations(scene, [action]);
  expect(scene.selectedId).toBe("sphere-1");
  expect(scene.objects[1].rotation[1]).toBeCloseTo(-Math.PI / 4);
});
it("preserves open-palm release in grab mode and ignores swipe rotation there", () => {
  expect(gestureAction(event("OPEN_PALM"), "cube-1", "grab")).toEqual({
    type: "select",
    targetId: null,
  });
  expect(gestureAction(event("SWIPE_LEFT"), "cube-1", "grab")).toBeNull();
  expect(gestureAction(event("SWIPE_LEFT"), null, "swipe")).toBeNull();
});
