export interface Landmark {
  x: number;
  y: number;
  z: number;
}
export type Gesture =
  | "PINCH"
  | "POINT"
  | "OPEN_PALM"
  | "FIST"
  | "SWIPE_LEFT"
  | "SWIPE_RIGHT"
  | "SWIPE_UP"
  | "SWIPE_DOWN"
  | "NONE";
export interface Classification {
  gesture: Gesture;
  confidence: number;
  phase: "start" | "hold" | "end";
  timestamp: number;
  position: { x: number; y: number };
  motion?: { travel: number; speed: number; pinched: boolean };
}
const distance = (a: Landmark, b: Landmark) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export class LandmarkSmoother {
  private previous: Landmark[] = [];
  smooth(points: Landmark[]) {
    if (this.previous.length !== points.length)
      this.previous = points.map((p) => ({ ...p }));
    else
      this.previous = points.map((p, i) => ({
        x: this.previous[i].x * 0.4 + p.x * 0.6,
        y: this.previous[i].y * 0.4 + p.y * 0.6,
        z: this.previous[i].z * 0.4 + p.z * 0.6,
      }));
    return this.previous;
  }
  reset() {
    this.previous = [];
  }
}
/** Palm-relative distances make classification independent of image scale and handedness. */
export class GestureClassifier {
  private pinched = false;
  private current: Gesture = "NONE";
  private candidate: Gesture = "NONE";
  private frames = 0;
  private candidateSince = 0;
  private trail: { x: number; y: number; t: number }[] = [];
  private swipeAt = -Infinity;
  update(points: Landmark[], timestamp: number): Classification {
    if (points.length !== 21) return this.lost(timestamp);
    const palm = Math.max(distance(points[0], points[9]), 0.02);
    const ratio = distance(points[4], points[8]) / palm;
    this.pinched = ratio < (this.pinched ? 0.48 : 0.3);
    const extended = [8, 12, 16, 20].map(
      (t) =>
        distance(points[t], points[0]) >
        distance(points[t - 2], points[0]) * 1.3,
    );
    let gesture: Gesture = this.pinched
      ? "PINCH"
      : extended.every(Boolean)
        ? "OPEN_PALM"
        : extended[0] && extended.slice(1).every((v) => !v)
          ? "POINT"
          : extended.every((v) => !v)
            ? "FIST"
            : "NONE";
    const position = { x: 1 - points[8].x, y: points[8].y };
    this.trail.push({ x: 1 - points[0].x, y: points[0].y, t: timestamp });
    this.trail = this.trail.filter((p) => timestamp - p.t <= 400);
    const first = this.trail[0],
      last = this.trail[this.trail.length - 1];
    const dx = last.x - first.x,
      dy = last.y - first.y;
    const travel = Math.max(Math.abs(dx), Math.abs(dy));
    // An open hand in transit is not an intentional stationary release.
    if (gesture === "OPEN_PALM" && travel > 0.04) gesture = "NONE";
    if (
      !this.pinched &&
      timestamp - this.swipeAt > 650 &&
      last.t - first.t > 100
    ) {
      if (
        travel >= 0.14 &&
        travel / ((last.t - first.t) / 1000) >= 0.35 &&
        Math.max(Math.abs(dx), Math.abs(dy)) >=
          Math.min(Math.abs(dx), Math.abs(dy)) * 1.15
      ) {
        gesture =
          Math.abs(dx) > Math.abs(dy)
            ? dx > 0
              ? "SWIPE_RIGHT"
              : "SWIPE_LEFT"
            : dy > 0
              ? "SWIPE_DOWN"
              : "SWIPE_UP";
        this.swipeAt = timestamp;
        this.trail = [];
      }
    }
    if (gesture === this.candidate) this.frames++;
    else {
      this.candidate = gesture;
      this.frames = 1;
      this.candidateSince = timestamp;
    }
    const previous = this.current;
    if (
      (this.frames >= 2 &&
        (gesture !== "OPEN_PALM" || timestamp - this.candidateSince >= 250)) ||
      gesture.startsWith("SWIPE")
    )
      this.current = gesture;
    else if (this.current === "PINCH" && !this.pinched && this.frames >= 2)
      this.current = "NONE";
    return {
      gesture: this.current,
      confidence:
        this.current === "NONE" ? 0 : Math.min(0.98, 0.72 + this.frames * 0.04),
      phase: previous === this.current ? "hold" : "start",
      timestamp,
      position,
      motion: {
        travel,
        speed: last.t > first.t ? travel / ((last.t - first.t) / 1000) : 0,
        pinched: this.pinched,
      },
    };
  }
  lost(timestamp: number): Classification {
    const phase = this.current !== "NONE" ? "end" : "hold";
    this.current = "NONE";
    this.candidate = "NONE";
    this.frames = 0;
    this.candidateSince = 0;
    this.pinched = false;
    this.trail = [];
    return {
      gesture: "NONE",
      confidence: 0,
      phase,
      timestamp,
      position: { x: 0.5, y: 0.5 },
    };
  }
}
export const connections = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];
