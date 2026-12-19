import { describe, it, expect } from "vitest";
import {
  GestureClassifier,
  LandmarkSmoother,
  type Landmark,
} from "../src/gestures";
function hand(open: number[] = [8, 12, 16, 20]): Landmark[] {
  const p = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7, z: 0 }));
  p[0] = { x: 0.5, y: 0.9, z: 0 };
  p[9] = { x: 0.5, y: 0.6, z: 0 };
  p[4] = { x: 0.2, y: 0.65, z: 0 };
  for (const t of [8, 12, 16, 20]) {
    p[t - 2] = { x: 0.5 + (t - 12) * 0.01, y: 0.6, z: 0 };
    p[t] = {
      x: 0.5 + (t - 12) * 0.01,
      y: open.includes(t) ? 0.25 : 0.75,
      z: 0,
    };
  }
  return p;
}
describe("synthetic landmarks, not camera hardware", () => {
  it.each([
    ["POINT", [8]],
    ["FIST", []],
  ] as const)("detects %s after debounce", (gesture, fingers) => {
    const detector = new GestureClassifier();
    expect(detector.update(hand([...fingers]), 0).gesture).toBe("NONE");
    expect(detector.update(hand([...fingers]), 70).gesture).toBe(gesture);
  });
  it("has pinch hysteresis and release transition", () => {
    const d = new GestureClassifier(),
      p = hand();
    p[4] = { ...p[8], x: p[8].x + 0.04 };
    d.update(p, 0);
    expect(d.update(p, 70)).toMatchObject({ gesture: "PINCH", phase: "start" });
    p[4].x = p[8].x + 0.12;
    expect(d.update(p, 140).gesture).toBe("PINCH");
    p[4].x = p[8].x + 0.2;
    d.update(p, 210);
    expect(d.update(p, 280).gesture).not.toBe("PINCH");
    expect(d.update(p, 490).gesture).toBe("OPEN_PALM");
  });
  it("detects swipes from temporal movement in mirrored coordinates", () => {
    const d = new GestureClassifier();
    for (let i = 0; i < 4; i++) {
      const p = hand();
      p.forEach((point) => (point.x -= i * 0.09));
      const r = d.update(p, i * 60);
      if (i === 3) expect(r.gesture).toBe("SWIPE_RIGHT");
    }
  });

  it("requires a stable open-palm dwell rather than deselecting during a swipe", () => {
    const detector = new GestureClassifier();
    expect(detector.update(hand(), 0).gesture).toBe("NONE");
    expect(detector.update(hand(), 70).gesture).toBe("NONE");
    detector.update(hand(), 140);
    expect(detector.update(hand(), 280)).toMatchObject({
      gesture: "OPEN_PALM",
      phase: "start",
    });
  });
  it.each([
    ["SWIPE_LEFT", 1, 0],
    ["SWIPE_RIGHT", -1, 0],
    ["SWIPE_UP", 0, -1],
    ["SWIPE_DOWN", 0, 1],
  ] as const)(
    "recognizes natural %s trajectories before palm release",
    (gesture, x, y) => {
      const detector = new GestureClassifier();
      let result = detector.update(hand(), 0);
      for (let i = 1; i <= 4; i++) {
        const points = hand();
        points.forEach((p) => {
          p.x += x * i * 0.04;
          p.y += y * i * 0.04;
        });
        result = detector.update(points, i * 70);
        if (i < 4) expect(result.gesture).not.toBe("OPEN_PALM");
      }
      expect(result.gesture).toBe(gesture);
    },
  );
  it("rejects small jitter and slow drift as a swipe", () => {
    const detector = new GestureClassifier();
    for (let i = 0; i < 20; i++) {
      const points = hand();
      points.forEach((p) => (p.x += (i % 2) * 0.01 + i * 0.003));
      expect(detector.update(points, i * 80).gesture).not.toMatch(/^SWIPE/);
    }
  });

  it("emits hand-lost release and clears pinch", () => {
    const d = new GestureClassifier(),
      p = hand();
    p[4] = { ...p[8] };
    d.update(p, 0);
    d.update(p, 80);
    expect(d.lost(100)).toMatchObject({ gesture: "NONE", phase: "end" });
    expect(d.update(hand(), 160).gesture).toBe("NONE");
  });
  it("smooths and resets", () => {
    const s = new LandmarkSmoother();
    s.smooth([{ x: 0, y: 0, z: 0 }]);
    expect(s.smooth([{ x: 1, y: 1, z: 1 }])[0].x).toBe(0.6);
    s.reset();
    expect(s.smooth([{ x: 1, y: 1, z: 1 }])[0].x).toBe(1);
  });
});
