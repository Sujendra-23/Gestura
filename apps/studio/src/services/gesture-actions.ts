import type { GestureEvent, Operation, Vec3 } from "@gestura/sdk";
export type GestureMode = "grab" | "swipe";
/** Explicit modes keep a stationary open hand from clearing a swipe target. */
export function gestureAction(
  event: GestureEvent,
  selectedId: string | null,
  mode: GestureMode,
): Operation | null {
  if (event.phase !== "start") return null;
  if (mode === "grab" && event.gesture === "OPEN_PALM")
    return { type: "select", targetId: null };
  if (mode !== "swipe" || !selectedId || !event.gesture.startsWith("SWIPE_"))
    return null;
  const directions: Record<string, Vec3> = {
    SWIPE_LEFT: [0, -Math.PI / 4, 0],
    SWIPE_RIGHT: [0, Math.PI / 4, 0],
    SWIPE_UP: [-Math.PI / 4, 0, 0],
    SWIPE_DOWN: [Math.PI / 4, 0, 0],
  };
  const delta = directions[event.gesture];
  return delta ? { type: "rotate", targetId: selectedId, delta } : null;
}
